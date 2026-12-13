import { ChecklistStatus, Role } from "@prisma/client";
import { prisma } from "../config/prisma";
import { logAuditEvent, RequestMeta } from "../utils/audit";
import { AppError } from "../utils/errors";
import {
  ChecklistUpdateInput,
  OnboardingUpdateInput,
} from "../validators/phase2.validators";

const NDA_VERSION = "v1.0";

export async function getStudentOnboarding(userId: string) {
  const profile = await prisma.studentProfile.findUnique({
    where: { userId },
    select: {
      phone: true,
      city: true,
      collegeName: true,
      degreeBranch: true,
      graduationYear: true,
      githubUsername: true,
      linkedinUrl: true,
      primaryOs: true,
      laptopSpecs: true,
      resumeObjectKey: true,
      resumeOriginalName: true,
      collegeIdObjectKey: true,
      collegeIdOriginalName: true,
      ndaAcceptedAt: true,
      ndaVersion: true,
      onboardingCompleted: true,
    },
  });

  if (!profile) {
    return {
      phone: null,
      city: null,
      collegeName: null,
      degreeBranch: null,
      graduationYear: null,
      githubUsername: null,
      linkedinUrl: null,
      primaryOs: null,
      laptopSpecs: null,
      hasResume: false,
      resumeOriginalName: null,
      hasCollegeId: false,
      collegeIdOriginalName: null,
      ndaAcceptedAt: null,
      ndaVersion: null,
      onboardingCompleted: false,
    };
  }

  return {
    phone: profile.phone,
    city: profile.city,
    collegeName: profile.collegeName,
    degreeBranch: profile.degreeBranch,
    graduationYear: profile.graduationYear,
    githubUsername: profile.githubUsername,
    linkedinUrl: profile.linkedinUrl,
    primaryOs: profile.primaryOs,
    laptopSpecs: profile.laptopSpecs,
    hasResume: Boolean(profile.resumeObjectKey),
    resumeOriginalName: profile.resumeOriginalName,
    hasCollegeId: Boolean(profile.collegeIdObjectKey),
    collegeIdOriginalName: profile.collegeIdOriginalName,
    ndaAcceptedAt: profile.ndaAcceptedAt,
    ndaVersion: profile.ndaVersion,
    onboardingCompleted: profile.onboardingCompleted,
  };
}

export async function completeStudentOnboarding(
  userId: string,
  input: OnboardingUpdateInput,
  meta: RequestMeta
) {
  const existing = await prisma.studentProfile.findUnique({
    where: { userId },
    select: {
      id: true,
      resumeObjectKey: true,
      collegeIdObjectKey: true,
    },
  });

  if (!existing?.resumeObjectKey || !existing?.collegeIdObjectKey) {
    throw new AppError(
      400,
      "Both Resume PDF and College ID must be uploaded before completing onboarding",
      "DOCUMENTS_REQUIRED"
    );
  }

  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const profile = await tx.studentProfile.update({
      where: { userId },
      data: {
        phone: input.phone,
        city: input.city,
        collegeName: input.collegeName,
        degreeBranch: input.degreeBranch,
        graduationYear: input.graduationYear,
        githubUsername: input.githubUsername,
        linkedinUrl: input.linkedinUrl,
        ...(input.primaryOs !== undefined ? { primaryOs: input.primaryOs } : {}),
        ...(input.laptopSpecs !== undefined
          ? { laptopSpecs: input.laptopSpecs }
          : {}),
        ndaAcceptedAt: now,
        ndaVersion: NDA_VERSION,
        onboardingCompleted: true,
      },
      select: {
        phone: true,
        city: true,
        collegeName: true,
        degreeBranch: true,
        graduationYear: true,
        githubUsername: true,
        linkedinUrl: true,
        primaryOs: true,
        laptopSpecs: true,
        resumeObjectKey: true,
        resumeOriginalName: true,
        collegeIdObjectKey: true,
        collegeIdOriginalName: true,
        ndaAcceptedAt: true,
        ndaVersion: true,
        onboardingCompleted: true,
      },
    });

    await logAuditEvent(
      {
        actorId: userId,
        actorRole: Role.STUDENT,
        action: "NDA_ACCEPTED",
        targetType: "StudentProfile",
        targetId: userId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          ndaVersion: NDA_VERSION,
          acceptedAt: now.toISOString(),
        },
      },
      tx
    );

    await logAuditEvent(
      {
        actorId: userId,
        actorRole: Role.STUDENT,
        action: "ONBOARDING_COMPLETED",
        targetType: "StudentProfile",
        targetId: userId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          githubUsername: profile.githubUsername,
          primaryOs: profile.primaryOs,
        },
      },
      tx
    );

    return profile;
  });

  return {
    phone: updated.phone,
    city: updated.city,
    collegeName: updated.collegeName,
    degreeBranch: updated.degreeBranch,
    graduationYear: updated.graduationYear,
    githubUsername: updated.githubUsername,
    linkedinUrl: updated.linkedinUrl,
    primaryOs: updated.primaryOs,
    laptopSpecs: updated.laptopSpecs,
    hasResume: Boolean(updated.resumeObjectKey),
    resumeOriginalName: updated.resumeOriginalName,
    hasCollegeId: Boolean(updated.collegeIdObjectKey),
    collegeIdOriginalName: updated.collegeIdOriginalName,
    ndaAcceptedAt: updated.ndaAcceptedAt,
    ndaVersion: updated.ndaVersion,
    onboardingCompleted: updated.onboardingCompleted,
  };
}

export async function getStudentChecklist(
  userId: string,
  batchId: string | null
) {
  const itemFilter = batchId
    ? { OR: [{ batchId: null }, { batchId }] }
    : { batchId: null };

  const [items, progressRows] = await Promise.all([
    prisma.checklistItem.findMany({
      where: itemFilter,
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        batchId: true,
        title: true,
        description: true,
        helpUrl: true,
        sortOrder: true,
        isRequired: true,
      },
    }),
    prisma.studentChecklistProgress.findMany({
      where: { userId },
      select: {
        itemId: true,
        status: true,
        studentNote: true,
        updatedAt: true,
      },
    }),
  ]);

  const progressMap = new Map(progressRows.map((p) => [p.itemId, p]));

  const merged = items.map((item) => {
    const progress = progressMap.get(item.id);
    return {
      id: item.id,
      batchId: item.batchId,
      title: item.title,
      description: item.description,
      helpUrl: item.helpUrl,
      sortOrder: item.sortOrder,
      isRequired: item.isRequired,
      status: progress?.status ?? ChecklistStatus.NOT_STARTED,
      studentNote: progress?.studentNote ?? null,
      updatedAt: progress?.updatedAt ?? null,
    };
  });

  const requiredItems = merged.filter((i) => i.isRequired);
  const requiredCompletedCount = requiredItems.filter(
    (i) => i.status === ChecklistStatus.COMPLETED
  ).length;
  const completedCount = merged.filter(
    (i) => i.status === ChecklistStatus.COMPLETED
  ).length;

  const completionPercentage =
    requiredItems.length > 0
      ? Math.round((requiredCompletedCount / requiredItems.length) * 100)
      : 100;

  return {
    items: merged,
    summary: {
      totalCount: merged.length,
      completedCount,
      requiredTotalCount: requiredItems.length,
      requiredCompletedCount,
      completionPercentage,
    },
  };
}

export async function updateStudentChecklistItem(
  userId: string,
  batchId: string | null,
  itemId: string,
  input: ChecklistUpdateInput,
  meta: RequestMeta
) {
  const item = await prisma.checklistItem.findUnique({
    where: { id: itemId },
    select: { id: true, batchId: true, title: true },
  });

  if (!item || (item.batchId !== null && item.batchId !== batchId)) {
    throw new AppError(404, "Checklist item not found", "NOT_FOUND");
  }

  const normalizedNote =
    input.status === ChecklistStatus.NEED_HELP
      ? input.studentNote?.trim() || null
      : input.studentNote === undefined
        ? null
        : input.studentNote?.trim() || null;

  const updated = await prisma.$transaction(async (tx) => {
    const record = await tx.studentChecklistProgress.upsert({
      where: {
        userId_itemId: { userId, itemId },
      },
      update: {
        status: input.status,
        studentNote: normalizedNote,
      },
      create: {
        userId,
        itemId,
        status: input.status,
        studentNote: normalizedNote,
      },
      select: {
        itemId: true,
        status: true,
        studentNote: true,
        updatedAt: true,
      },
    });

    await logAuditEvent(
      {
        actorId: userId,
        actorRole: Role.STUDENT,
        action: "CHECKLIST_ITEM_UPDATED",
        targetType: "ChecklistItem",
        targetId: itemId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          title: item.title,
          status: record.status,
          hasNote: Boolean(record.studentNote),
        },
      },
      tx
    );

    return record;
  });

  return updated;
}
