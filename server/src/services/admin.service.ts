import { Prisma, Role } from "@prisma/client";
import { env } from "../config/env";
import { prisma } from "../config/prisma";
import {
  sendStudentWelcomeEmail,
  WelcomeEmailStatus,
} from "./email.service";
import { logAuditEvent, RequestMeta } from "../utils/audit";
import { generateSecurePassword, hashPassword } from "../utils/crypto";
import { AppError } from "../utils/errors";
import {
  AuditLogsQueryInput,
  BulkImportRowInput,
  CreateBatchInput,
} from "../validators/admin.validators";

export async function createBatch(
  input: CreateBatchInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const existing = await prisma.batch.findUnique({
    where: { code: input.code },
    select: { id: true },
  });

  if (existing) {
    throw new AppError(
      409,
      `A batch with code "${input.code}" already exists`,
      "BATCH_CODE_EXISTS"
    );
  }

  const batch = await prisma.$transaction(async (tx) => {
    const created = await tx.batch.create({
      data: {
        code: input.code,
        name: input.name,
        startDate: input.startDate,
        endDate: input.endDate,
        status: input.status,
      },
      select: {
        id: true,
        code: true,
        name: true,
        startDate: true,
        endDate: true,
        status: true,
        createdAt: true,
      },
    });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "BATCH_CREATED",
        targetType: "Batch",
        targetId: created.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          code: created.code,
          name: created.name,
          status: created.status,
        },
      },
      tx
    );

    return created;
  });

  return batch;
}

export async function listBatches() {
  const batches = await prisma.batch.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      code: true,
      name: true,
      startDate: true,
      endDate: true,
      status: true,
      createdAt: true,
      _count: {
        select: { students: true },
      },
    },
  });

  return batches.map((b) => ({
    id: b.id,
    code: b.code,
    name: b.name,
    startDate: b.startDate,
    endDate: b.endDate,
    status: b.status,
    createdAt: b.createdAt,
    studentCount: b._count.students,
  }));
}

export interface CreatedStudentCredential {
  id: string;
  internId: string;
  fullName: string;
  email: string;
  batchId: string;
  temporaryPassword: string;
  emailStatus?: WelcomeEmailStatus;
}

export interface SkippedStudentRow {
  email: string;
  fullName: string;
  reason: string;
}

export interface ImportEmailSummary {
  status: WelcomeEmailStatus;
  queuedCount: number;
}

export async function bulkImportStudents(
  rows: BulkImportRowInput[],
  actor: { id: string; role: Role },
  meta: RequestMeta
): Promise<{
  created: CreatedStudentCredential[];
  skipped: SkippedStudentRow[];
  emailStatus: ImportEmailSummary;
}> {
  const uniqueBatchIds = Array.from(new Set(rows.map((r) => r.batchId)));
  const existingBatches = await prisma.batch.findMany({
    where: { id: { in: uniqueBatchIds } },
    select: { id: true },
  });
  const validBatchSet = new Set(existingBatches.map((b) => b.id));

  for (const batchId of uniqueBatchIds) {
    if (!validBatchSet.has(batchId)) {
      throw new AppError(
        400,
        `Referenced batchId "${batchId}" does not exist`,
        "BATCH_NOT_FOUND"
      );
    }
  }

  const normalizedRows = rows.map((row) => ({
    fullName: row.fullName.trim(),
    email: row.email.trim().toLowerCase(),
    batchId: row.batchId,
  }));

  const uniqueEmails = Array.from(new Set(normalizedRows.map((r) => r.email)));
  const existingUsers = await prisma.user.findMany({
    where: { email: { in: uniqueEmails } },
    select: { email: true },
  });
  const existingEmailSet = new Set(
    existingUsers.map((u) => u.email.toLowerCase())
  );

  const seenInUpload = new Set<string>();
  const toCreate: Array<{
    fullName: string;
    email: string;
    batchId: string;
  }> = [];
  const skipped: SkippedStudentRow[] = [];

  for (const row of normalizedRows) {
    if (existingEmailSet.has(row.email)) {
      skipped.push({
        email: row.email,
        fullName: row.fullName,
        reason: "Email already exists in system",
      });
      continue;
    }

    if (seenInUpload.has(row.email)) {
      skipped.push({
        email: row.email,
        fullName: row.fullName,
        reason: "Duplicate email within import payload",
      });
      continue;
    }

    seenInUpload.add(row.email);
    toCreate.push(row);
  }

  if (toCreate.length === 0) {
    await logAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: "BULK_STUDENT_IMPORT",
      targetType: "User",
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: {
        createdCount: 0,
        skippedCount: skipped.length,
        batchIds: uniqueBatchIds,
      },
    });
    return {
      created: [],
      skipped,
      emailStatus: {
        status: env.BREVO_API_KEY ? "QUEUED" : "LOGGED_ONLY",
        queuedCount: 0,
      },
    };
  }

  // Generate and hash passwords in small batches before opening DB transaction
  const prepared: Array<{
    fullName: string;
    email: string;
    batchId: string;
    temporaryPassword: string;
    passwordHash: string;
  }> = [];

  const HASH_CONCURRENCY = 8;
  for (let i = 0; i < toCreate.length; i += HASH_CONCURRENCY) {
    const slice = toCreate.slice(i, i + HASH_CONCURRENCY);
    const hashedSlice = await Promise.all(
      slice.map(async (item) => {
        const temporaryPassword = generateSecurePassword(12);
        const passwordHash = await hashPassword(temporaryPassword);
        return { ...item, temporaryPassword, passwordHash };
      })
    );
    prepared.push(...hashedSlice);
  }

  const yearSuffix = new Date().getFullYear().toString().slice(-2);
  const internPrefix = `SNA-${yearSuffix}-`;

  const created = await prisma.$transaction(async (tx) => {
    const existingInternIds = await tx.user.findMany({
      where: { internId: { startsWith: internPrefix } },
      select: { internId: true },
    });

    let maxNumber = 0;
    for (const record of existingInternIds) {
      if (!record.internId) continue;
      const numPart = parseInt(
        record.internId.slice(internPrefix.length),
        10
      );
      if (!Number.isNaN(numPart) && numPart > maxNumber) {
        maxNumber = numPart;
      }
    }

    const createdList: CreatedStudentCredential[] = [];

    for (const item of prepared) {
      maxNumber += 1;
      const internId = `${internPrefix}${String(maxNumber).padStart(3, "0")}`;

      const user = await tx.user.create({
        data: {
          internId,
          fullName: item.fullName,
          email: item.email,
          passwordHash: item.passwordHash,
          role: Role.STUDENT,
          isActive: true,
          mustChangePassword: true,
          batchId: item.batchId,
          studentProfile: {
            create: {
              onboardingCompleted: false,
            },
          },
        },
        select: {
          id: true,
          internId: true,
          fullName: true,
          email: true,
          batchId: true,
        },
      });

      createdList.push({
        id: user.id,
        internId: user.internId ?? internId,
        fullName: user.fullName,
        email: user.email,
        batchId: user.batchId ?? item.batchId,
        temporaryPassword: item.temporaryPassword,
      });
    }

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "BULK_STUDENT_IMPORT",
        targetType: "User",
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          createdCount: createdList.length,
          skippedCount: skipped.length,
          batchIds: uniqueBatchIds,
          internIds: createdList.map((c) => c.internId),
        },
      },
      tx
    );

    return createdList;
  });

  const loginOrigin =
    env.CLIENT_ORIGIN[0] || "http://localhost:5173";
  const loginUrl = `${loginOrigin.replace(/\/+$/, "")}/login`;

  const createdWithEmail = created.map((student) => {
    const emailStatus = sendStudentWelcomeEmail({
      to: student.email,
      fullName: student.fullName,
      internId: student.internId,
      temporaryPassword: student.temporaryPassword,
      loginUrl,
    });
    return {
      ...student,
      emailStatus,
    };
  });

  const summaryStatus: WelcomeEmailStatus = env.BREVO_API_KEY
    ? "QUEUED"
    : "LOGGED_ONLY";

  return {
    created: createdWithEmail,
    skipped,
    emailStatus: {
      status: summaryStatus,
      queuedCount: createdWithEmail.length,
    },
  };
}

export async function listAuditLogs(query: AuditLogsQueryInput) {
  const where: Prisma.AuditLogWhereInput = query.action
    ? { action: query.action }
    : {};

  const skip = (query.page - 1) * query.limit;

  const [total, logs] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: query.limit,
      select: {
        id: true,
        actorId: true,
        actorRole: true,
        action: true,
        targetType: true,
        targetId: true,
        ipAddress: true,
        userAgent: true,
        metadata: true,
        createdAt: true,
        actor: {
          select: {
            id: true,
            fullName: true,
            email: true,
            internId: true,
          },
        },
      },
    }),
  ]);

  return {
    logs,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function listActiveMentors() {
  return prisma.user.findMany({
    where: { role: Role.MENTOR, isActive: true },
    orderBy: { fullName: "asc" },
    select: {
      id: true,
      fullName: true,
      email: true,
      isActive: true,
    },
  });
}

export async function listBatchMentors(batchId: string) {
  const batch = await prisma.batch.findUnique({
    where: { id: batchId },
    select: { id: true },
  });
  if (!batch) {
    throw new AppError(404, "Batch not found", "NOT_FOUND");
  }

  const rows = await prisma.batchMentor.findMany({
    where: { batchId },
    orderBy: { assignedAt: "asc" },
    select: {
      id: true,
      assignedAt: true,
      mentor: {
        select: {
          id: true,
          fullName: true,
          email: true,
          isActive: true,
        },
      },
    },
  });

  return rows.map((r) => ({
    assignmentId: r.id,
    assignedAt: r.assignedAt,
    ...r.mentor,
  }));
}

export async function assignMentorToBatch(
  batchId: string,
  mentorId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const [batch, mentor] = await Promise.all([
    prisma.batch.findUnique({
      where: { id: batchId },
      select: { id: true, code: true },
    }),
    prisma.user.findUnique({
      where: { id: mentorId },
      select: { id: true, fullName: true, email: true, role: true, isActive: true },
    }),
  ]);

  if (!batch) {
    throw new AppError(404, "Batch not found", "NOT_FOUND");
  }

  if (!mentor || mentor.role !== Role.MENTOR || !mentor.isActive) {
    throw new AppError(
      400,
      "Target user must be an active mentor",
      "INVALID_MENTOR"
    );
  }

  const assignment = await prisma.$transaction(async (tx) => {
    const row = await tx.batchMentor.upsert({
      where: { batchId_mentorId: { batchId, mentorId } },
      update: {},
      create: { batchId, mentorId },
      select: {
        id: true,
        batchId: true,
        mentorId: true,
        assignedAt: true,
      },
    });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "BATCH_MENTOR_ASSIGNED",
        targetType: "BatchMentor",
        targetId: row.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          batchId,
          batchCode: batch.code,
          mentorId,
          mentorEmail: mentor.email,
        },
      },
      tx
    );

    return row;
  });

  return {
    assignmentId: assignment.id,
    assignedAt: assignment.assignedAt,
    id: mentor.id,
    fullName: mentor.fullName,
    email: mentor.email,
    isActive: mentor.isActive,
  };
}

export async function removeMentorFromBatch(
  batchId: string,
  mentorId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const existing = await prisma.batchMentor.findUnique({
    where: { batchId_mentorId: { batchId, mentorId } },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError(404, "Mentor assignment not found", "NOT_FOUND");
  }

  await prisma.$transaction(async (tx) => {
    await tx.batchMentor.delete({
      where: { id: existing.id },
    });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "BATCH_MENTOR_UNASSIGNED",
        targetType: "BatchMentor",
        targetId: existing.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { batchId, mentorId },
      },
      tx
    );
  });
}

export async function listBatchStudents(
  batchId: string,
  page: number,
  limit: number
) {
  const batch = await prisma.batch.findUnique({
    where: { id: batchId },
    select: { id: true, code: true, name: true },
  });
  if (!batch) {
    throw new AppError(404, "Batch not found", "NOT_FOUND");
  }

  const skip = (page - 1) * limit;

  const [total, students] = await Promise.all([
    prisma.user.count({
      where: { batchId, role: Role.STUDENT },
    }),
    prisma.user.findMany({
      where: { batchId, role: Role.STUDENT },
      orderBy: [{ internId: "asc" }, { fullName: "asc" }],
      skip,
      take: limit,
      select: {
        id: true,
        internId: true,
        fullName: true,
        email: true,
        isActive: true,
        mustChangePassword: true,
        createdAt: true,
        studentProfile: {
          select: {
            onboardingCompleted: true,
            githubUsername: true,
            primaryOs: true,
          },
        },
      },
    }),
  ]);

  return {
    batch,
    students: students.map((s) => ({
      id: s.id,
      internId: s.internId,
      fullName: s.fullName,
      email: s.email,
      isActive: s.isActive,
      mustChangePassword: s.mustChangePassword,
      createdAt: s.createdAt,
      onboardingCompleted: s.studentProfile?.onboardingCompleted ?? false,
      githubUsername: s.studentProfile?.githubUsername ?? null,
      primaryOs: s.studentProfile?.primaryOs ?? null,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function updateUserStatus(
  userId: string,
  isActive: boolean,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  if (userId === actor.id && !isActive) {
    throw new AppError(
      400,
      "Administrators cannot deactivate their own account",
      "SELF_DEACTIVATION_FORBIDDEN"
    );
  }

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, role: true, isActive: true },
  });

  if (!target) {
    throw new AppError(404, "User not found", "NOT_FOUND");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: userId },
      data: { isActive },
      select: {
        id: true,
        internId: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
      },
    });

    if (!isActive) {
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "USER_STATUS_UPDATED",
        targetType: "User",
        targetId: userId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          previousIsActive: target.isActive,
          newIsActive: isActive,
          targetRole: target.role,
          tokensRevoked: !isActive,
        },
      },
      tx
    );

    return user;
  });

  return updated;
}
