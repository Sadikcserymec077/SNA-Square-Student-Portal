import {
  AttendanceStatus,
  Prisma,
  Role,
  SubmissionStatus,
  VivaStatus,
} from "@prisma/client";
import { env } from "../config/env";
import { prisma } from "../config/prisma";
import { logAuditEvent, RequestMeta } from "../utils/audit";
import { AppError } from "../utils/errors";
import {
  BulkPracticalScoresInput,
  CreatePracticalTestInput,
  CreateSquadInput,
  CreateVivaSlotInput,
  EvaluateVivaInput,
  UpdateSquadInput,
} from "../validators/wave3.validators";
import { assertStaffBatchAccess } from "./curriculum.service";
import { sendAlertEmailAsync } from "./email.service";
import { generateCertificatePdfBuffer } from "./pdf.service";

// ==========================================
// 1. Practical Tests
// ==========================================

export async function listStaffPracticalTests(
  batchId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  const tests = await prisma.practicalTest.findMany({
    where: { batchId },
    orderBy: [{ weekNumber: "asc" }, { scheduledDate: "asc" }],
    select: {
      id: true,
      batchId: true,
      weekNumber: true,
      title: true,
      maxMarks: true,
      scheduledDate: true,
      isPublished: true,
      createdAt: true,
      _count: { select: { scores: true } },
    },
  });

  return tests.map((t) => ({
    id: t.id,
    batchId: t.batchId,
    weekNumber: t.weekNumber,
    title: t.title,
    maxMarks: t.maxMarks,
    scheduledDate: t.scheduledDate,
    isPublished: t.isPublished,
    createdAt: t.createdAt,
    scoredCount: t._count.scores,
  }));
}

export async function createPracticalTest(
  batchId: string,
  input: CreatePracticalTestInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  return prisma.$transaction(async (tx) => {
    const test = await tx.practicalTest.create({
      data: {
        batchId,
        weekNumber: input.weekNumber,
        title: input.title,
        maxMarks: input.maxMarks,
        scheduledDate: input.scheduledDate,
        isPublished: input.isPublished ?? false,
        createdById: actor.id,
      },
      select: {
        id: true,
        batchId: true,
        weekNumber: true,
        title: true,
        maxMarks: true,
        scheduledDate: true,
        isPublished: true,
        createdAt: true,
      },
    });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "PRACTICAL_TEST_CREATED",
        targetType: "PracticalTest",
        targetId: test.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { batchId, title: test.title },
      },
      tx
    );

    return { ...test, scoredCount: 0 };
  });
}

export async function getPracticalTestScores(
  testId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const test = await prisma.practicalTest.findUnique({
    where: { id: testId },
    select: {
      id: true,
      batchId: true,
      weekNumber: true,
      title: true,
      maxMarks: true,
      scheduledDate: true,
      isPublished: true,
    },
  });

  if (!test) {
    throw new AppError(404, "Practical test not found", "NOT_FOUND");
  }

  await assertStaffBatchAccess(test.batchId, actor, meta);

  const [students, scores] = await Promise.all([
    prisma.user.findMany({
      where: { batchId: test.batchId, role: Role.STUDENT, isActive: true },
      orderBy: [{ internId: "asc" }, { fullName: "asc" }],
      select: { id: true, internId: true, fullName: true },
    }),
    prisma.practicalTestScore.findMany({
      where: { testId },
      select: {
        studentId: true,
        marksObtained: true,
        remarks: true,
        gradedAt: true,
      },
    }),
  ]);

  const scoreMap = new Map(scores.map((s) => [s.studentId, s]));

  return {
    test,
    students: students.map((st) => {
      const sc = scoreMap.get(st.id);
      return {
        studentId: st.id,
        internId: st.internId,
        fullName: st.fullName,
        marksObtained: sc?.marksObtained ?? null,
        remarks: sc?.remarks ?? null,
        gradedAt: sc?.gradedAt ?? null,
      };
    }),
  };
}

export async function savePracticalTestScores(
  testId: string,
  input: BulkPracticalScoresInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const test = await prisma.practicalTest.findUnique({
    where: { id: testId },
    select: { id: true, batchId: true, maxMarks: true },
  });

  if (!test) {
    throw new AppError(404, "Practical test not found", "NOT_FOUND");
  }

  await assertStaffBatchAccess(test.batchId, actor, meta);

  for (const row of input.scores) {
    if (row.marksObtained > test.maxMarks) {
      throw new AppError(
        400,
        `Marks obtained cannot exceed test maximum (${test.maxMarks})`,
        "MARKS_EXCEED_MAX"
      );
    }
  }

  const studentIds = Array.from(new Set(input.scores.map((s) => s.studentId)));
  const validStudents = await prisma.user.findMany({
    where: { id: { in: studentIds }, batchId: test.batchId, role: Role.STUDENT },
    select: { id: true },
  });
  const validSet = new Set(validStudents.map((s) => s.id));

  for (const id of studentIds) {
    if (!validSet.has(id)) {
      throw new AppError(
        400,
        "One or more students do not belong to this batch",
        "INVALID_STUDENT"
      );
    }
  }

  const now = new Date();

  await prisma.$transaction(async (tx) => {
    for (const row of input.scores) {
      await tx.practicalTestScore.upsert({
        where: {
          testId_studentId: { testId, studentId: row.studentId },
        },
        update: {
          marksObtained: row.marksObtained,
          remarks: row.remarks ?? null,
          gradedById: actor.id,
          gradedAt: now,
        },
        create: {
          testId,
          studentId: row.studentId,
          marksObtained: row.marksObtained,
          remarks: row.remarks ?? null,
          gradedById: actor.id,
          gradedAt: now,
        },
      });
    }

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "PRACTICAL_SCORES_SAVED",
        targetType: "PracticalTest",
        targetId: testId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { count: input.scores.length },
      },
      tx
    );
  });

  return { testId, savedCount: input.scores.length };
}

export async function getStudentPracticalTests(
  studentId: string,
  batchId: string | null
) {
  if (!batchId) return [];

  const tests = await prisma.practicalTest.findMany({
    where: { batchId, isPublished: true },
    orderBy: [{ weekNumber: "asc" }, { scheduledDate: "asc" }],
    select: {
      id: true,
      weekNumber: true,
      title: true,
      maxMarks: true,
      scheduledDate: true,
      scores: {
        where: { studentId },
        take: 1,
        select: {
          marksObtained: true,
          remarks: true,
          gradedAt: true,
          gradedBy: { select: { fullName: true } },
        },
      },
    },
  });

  return tests.map((t) => {
    const score = t.scores[0] ?? null;
    return {
      id: t.id,
      weekNumber: t.weekNumber,
      title: t.title,
      maxMarks: t.maxMarks,
      scheduledDate: t.scheduledDate,
      marksObtained: score?.marksObtained ?? null,
      remarks: score?.remarks ?? null,
      gradedAt: score?.gradedAt ?? null,
      gradedByName: score?.gradedBy?.fullName ?? null,
    };
  });
}

// ==========================================
// 2. Technical Viva Scheduler
// ==========================================

export async function listStaffVivaSlots(
  batchId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  return prisma.vivaSlot.findMany({
    where: { batchId },
    orderBy: { startsAt: "asc" },
    select: {
      id: true,
      batchId: true,
      startsAt: true,
      durationMinutes: true,
      meetingUrl: true,
      bookedAt: true,
      score: true,
      feedback: true,
      status: true,
      mentor: { select: { id: true, fullName: true } },
      student: { select: { id: true, internId: true, fullName: true } },
    },
  });
}

export async function createVivaSlot(
  batchId: string,
  input: CreateVivaSlotInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  const mentorId =
    actor.role === Role.ADMIN && input.mentorId ? input.mentorId : actor.id;

  const mentorUser = await prisma.user.findUnique({
    where: { id: mentorId },
    select: { id: true, role: true, isActive: true },
  });

  if (
    !mentorUser ||
    !mentorUser.isActive ||
    (mentorUser.role !== Role.MENTOR && mentorUser.role !== Role.ADMIN)
  ) {
    throw new AppError(400, "Selected mentor is invalid", "INVALID_MENTOR");
  }

  return prisma.$transaction(async (tx) => {
    const slot = await tx.vivaSlot.create({
      data: {
        batchId,
        mentorId,
        startsAt: input.startsAt,
        durationMinutes: input.durationMinutes,
        meetingUrl: input.meetingUrl,
        status: VivaStatus.OPEN,
      },
      select: {
        id: true,
        batchId: true,
        startsAt: true,
        durationMinutes: true,
        meetingUrl: true,
        status: true,
        mentor: { select: { id: true, fullName: true } },
      },
    });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "VIVA_SLOT_CREATED",
        targetType: "VivaSlot",
        targetId: slot.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { batchId, startsAt: slot.startsAt.toISOString() },
      },
      tx
    );

    return slot;
  });
}

export async function evaluateVivaSlot(
  slotId: string,
  input: EvaluateVivaInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const existing = await prisma.vivaSlot.findUnique({
    where: { id: slotId },
    select: {
      id: true,
      batchId: true,
      studentId: true,
      student: { select: { email: true, fullName: true } },
    },
  });

  if (!existing) {
    throw new AppError(404, "Viva slot not found", "NOT_FOUND");
  }

  await assertStaffBatchAccess(existing.batchId, actor, meta);

  if (input.status === "COMPLETED" && !existing.studentId) {
    throw new AppError(
      400,
      "Cannot evaluate an unbooked viva slot",
      "SLOT_UNBOOKED"
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const slot = await tx.vivaSlot.update({
      where: { id: slotId },
      data: {
        score: input.status === "COMPLETED" ? input.score : null,
        feedback: input.feedback,
        status: input.status as VivaStatus,
      },
      select: {
        id: true,
        status: true,
        score: true,
        feedback: true,
      },
    });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "VIVA_EVALUATED",
        targetType: "VivaSlot",
        targetId: slotId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { status: slot.status, score: slot.score },
      },
      tx
    );

    return slot;
  });

  if (existing.student && updated.status === VivaStatus.COMPLETED) {
    sendAlertEmailAsync({
      to: existing.student.email,
      toName: existing.student.fullName,
      subject: "Technical Viva Evaluation Published",
      textContent: `Hi ${existing.student.fullName},\n\nYour Technical Viva evaluation is ready: ${updated.score}/100.\n\nFeedback: ${updated.feedback}`,
    });
  }

  return updated;
}

export async function getStudentVivaSlots(
  studentId: string,
  batchId: string | null
) {
  if (!batchId) {
    return { myBooking: null, openSlots: [] };
  }

  const [myBooking, openSlots] = await Promise.all([
    prisma.vivaSlot.findFirst({
      where: {
        batchId,
        studentId,
        status: { in: [VivaStatus.BOOKED, VivaStatus.COMPLETED] },
      },
      orderBy: { startsAt: "desc" },
      select: {
        id: true,
        startsAt: true,
        durationMinutes: true,
        meetingUrl: true,
        bookedAt: true,
        score: true,
        feedback: true,
        status: true,
        mentor: { select: { fullName: true } },
      },
    }),
    prisma.vivaSlot.findMany({
      where: {
        batchId,
        status: VivaStatus.OPEN,
        studentId: null,
        startsAt: { gt: new Date() },
      },
      orderBy: { startsAt: "asc" },
      select: {
        id: true,
        startsAt: true,
        durationMinutes: true,
        mentor: { select: { fullName: true } },
      },
    }),
  ]);

  return {
    myBooking: myBooking
      ? {
          id: myBooking.id,
          startsAt: myBooking.startsAt,
          durationMinutes: myBooking.durationMinutes,
          meetingUrl: myBooking.meetingUrl,
          bookedAt: myBooking.bookedAt,
          score: myBooking.score,
          feedback: myBooking.feedback,
          status: myBooking.status,
          mentorName: myBooking.mentor.fullName,
        }
      : null,
    openSlots: openSlots.map((s) => ({
      id: s.id,
      startsAt: s.startsAt,
      durationMinutes: s.durationMinutes,
      mentorName: s.mentor.fullName,
    })),
  };
}

export async function bookStudentVivaSlot(
  studentId: string,
  batchId: string | null,
  slotId: string,
  meta: RequestMeta
) {
  if (!batchId) {
    throw new AppError(400, "No batch assigned", "NO_BATCH");
  }

  const booked = await prisma.$transaction(async (tx) => {
    const existingBooking = await tx.vivaSlot.findFirst({
      where: {
        batchId,
        studentId,
        status: { in: [VivaStatus.BOOKED, VivaStatus.COMPLETED] },
      },
      select: { id: true },
    });

    if (existingBooking) {
      throw new AppError(
        400,
        "You already have an active or completed viva slot for this batch.",
        "ALREADY_BOOKED"
      );
    }

    const updated = await tx.vivaSlot.updateMany({
      where: {
        id: slotId,
        batchId,
        status: VivaStatus.OPEN,
        studentId: null,
      },
      data: {
        studentId,
        bookedAt: new Date(),
        status: VivaStatus.BOOKED,
      },
    });

    if (updated.count === 0) {
      throw new AppError(
        409,
        "This viva slot is no longer available.",
        "SLOT_UNAVAILABLE"
      );
    }

    const slot = await tx.vivaSlot.findUniqueOrThrow({
      where: { id: slotId },
      select: {
        id: true,
        startsAt: true,
        durationMinutes: true,
        meetingUrl: true,
        bookedAt: true,
        status: true,
        mentor: { select: { fullName: true } },
      },
    });

    await logAuditEvent(
      {
        actorId: studentId,
        actorRole: Role.STUDENT,
        action: "VIVA_SLOT_BOOKED",
        targetType: "VivaSlot",
        targetId: slotId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return slot;
  });

  return {
    id: booked.id,
    startsAt: booked.startsAt,
    durationMinutes: booked.durationMinutes,
    meetingUrl: booked.meetingUrl,
    bookedAt: booked.bookedAt,
    status: booked.status,
    mentorName: booked.mentor.fullName,
  };
}

// ==========================================
// 3. Month 3 Squad Workspace
// ==========================================

export async function listStaffSquads(
  batchId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  return prisma.projectSquad.findMany({
    where: { batchId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      batchId: true,
      name: true,
      projectTitle: true,
      githubRepoUrl: true,
      sprintMilestones: true,
      mentorNotes: true,
      createdAt: true,
      updatedAt: true,
      members: {
        select: {
          id: true,
          squadRole: true,
          student: {
            select: {
              id: true,
              internId: true,
              fullName: true,
              studentProfile: { select: { githubUsername: true } },
            },
          },
        },
      },
    },
  });
}

async function assertBatchStudentsValid(
  batchId: string,
  studentIds: string[]
): Promise<void> {
  if (studentIds.length === 0) return;
  const valid = await prisma.user.findMany({
    where: { id: { in: studentIds }, batchId, role: Role.STUDENT },
    select: { id: true },
  });
  if (valid.length !== studentIds.length) {
    throw new AppError(
      400,
      "One or more selected squad members do not belong to this batch",
      "INVALID_SQUAD_MEMBER"
    );
  }
}

export async function createStaffSquad(
  batchId: string,
  input: CreateSquadInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  const memberIds = Array.from(
    new Set((input.members ?? []).map((m) => m.studentId))
  );
  await assertBatchStudentsValid(batchId, memberIds);

  return prisma.$transaction(async (tx) => {
    const squad = await tx.projectSquad.create({
      data: {
        batchId,
        name: input.name,
        projectTitle: input.projectTitle,
        githubRepoUrl: input.githubRepoUrl ?? null,
        sprintMilestones: input.sprintMilestones
          ? (input.sprintMilestones as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        mentorNotes: input.mentorNotes ?? null,
        members: input.members?.length
          ? {
              create: input.members.map((m) => ({
                studentId: m.studentId,
                squadRole: m.squadRole,
              })),
            }
          : undefined,
      },
      select: {
        id: true,
        name: true,
        projectTitle: true,
      },
    });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "PROJECT_SQUAD_CREATED",
        targetType: "ProjectSquad",
        targetId: squad.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { batchId, name: squad.name },
      },
      tx
    );

    return squad;
  });
}

export async function updateStaffSquad(
  squadId: string,
  input: UpdateSquadInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const existing = await prisma.projectSquad.findUnique({
    where: { id: squadId },
    select: { id: true, batchId: true },
  });

  if (!existing) {
    throw new AppError(404, "Project squad not found", "NOT_FOUND");
  }

  await assertStaffBatchAccess(existing.batchId, actor, meta);

  if (input.members) {
    const memberIds = Array.from(
      new Set(input.members.map((m) => m.studentId))
    );
    await assertBatchStudentsValid(existing.batchId, memberIds);
  }

  return prisma.$transaction(async (tx) => {
    if (input.members) {
      await tx.projectSquadMember.deleteMany({ where: { squadId } });
      if (input.members.length > 0) {
        await tx.projectSquadMember.createMany({
          data: input.members.map((m) => ({
            squadId,
            studentId: m.studentId,
            squadRole: m.squadRole,
          })),
        });
      }
    }

    const updated = await tx.projectSquad.update({
      where: { id: squadId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.projectTitle !== undefined
          ? { projectTitle: input.projectTitle }
          : {}),
        ...(input.githubRepoUrl !== undefined
          ? { githubRepoUrl: input.githubRepoUrl }
          : {}),
        ...(input.sprintMilestones !== undefined
          ? {
              sprintMilestones: input.sprintMilestones as Prisma.InputJsonValue,
            }
          : {}),
        ...(input.mentorNotes !== undefined
          ? { mentorNotes: input.mentorNotes }
          : {}),
      },
      select: {
        id: true,
        name: true,
        projectTitle: true,
        githubRepoUrl: true,
        sprintMilestones: true,
        mentorNotes: true,
      },
    });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "PROJECT_SQUAD_UPDATED",
        targetType: "ProjectSquad",
        targetId: squadId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return updated;
  });
}

export async function getStudentSquad(
  studentId: string,
  batchId: string | null
) {
  if (!batchId) return null;

  const membership = await prisma.projectSquadMember.findFirst({
    where: {
      studentId,
      squad: { batchId },
    },
    select: {
      squadRole: true,
      squad: {
        select: {
          id: true,
          name: true,
          projectTitle: true,
          githubRepoUrl: true,
          sprintMilestones: true,
          mentorNotes: true,
          members: {
            select: {
              squadRole: true,
              student: {
                select: {
                  internId: true,
                  fullName: true,
                  studentProfile: { select: { githubUsername: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!membership) return null;

  return {
    id: membership.squad.id,
    name: membership.squad.name,
    projectTitle: membership.squad.projectTitle,
    githubRepoUrl: membership.squad.githubRepoUrl,
    sprintMilestones:
      (membership.squad.sprintMilestones as Array<{
        id: string;
        title: string;
        done: boolean;
      }> | null) ?? [],
    mentorNotes: membership.squad.mentorNotes,
    myRole: membership.squadRole,
    members: membership.squad.members.map((m) => ({
      internId: m.student.internId,
      fullName: m.student.fullName,
      githubUsername: m.student.studentProfile?.githubUsername ?? null,
      squadRole: m.squadRole,
    })),
  };
}

export async function toggleStudentSquadMilestone(
  studentId: string,
  batchId: string | null,
  milestoneId: string,
  done: boolean
) {
  if (!batchId) {
    throw new AppError(404, "Squad not found", "NOT_FOUND");
  }

  const membership = await prisma.projectSquadMember.findFirst({
    where: {
      studentId,
      squad: { batchId },
    },
    select: {
      squad: {
        select: {
          id: true,
          sprintMilestones: true,
        },
      },
    },
  });

  if (!membership) {
    throw new AppError(404, "You are not assigned to a squad yet", "NOT_FOUND");
  }

  const milestones =
    (membership.squad.sprintMilestones as Array<{
      id: string;
      title: string;
      done: boolean;
    }> | null) ?? [];

  let found = false;
  const updatedMilestones = milestones.map((m) => {
    if (m.id === milestoneId) {
      found = true;
      return { ...m, done };
    }
    return m;
  });

  if (!found) {
    throw new AppError(404, "Milestone not found", "NOT_FOUND");
  }

  await prisma.projectSquad.update({
    where: { id: membership.squad.id },
    data: {
      sprintMilestones: updatedMilestones as Prisma.InputJsonValue,
    },
  });

  return { sprintMilestones: updatedMilestones };
}

// ==========================================
// 4. Weighted Score Engine, Analytics, Exports & Certificates
// ==========================================

export interface ComputedStudentMetrics {
  studentId: string;
  internId: string | null;
  fullName: string;
  email: string;
  githubUsername: string | null;
  primaryOs: string | null;
  presentDays: number;
  lateDays: number;
  excusedDays: number;
  absentDays: number;
  totalAttendanceDays: number;
  attendancePercent: number;
  submittedAssignmentsCount: number;
  overdueUnsubmittedCount: number;
  assignmentPercent: number;
  practicalTestPercent: number;
  vivaPercent: number;
  finalWeightedScore: number;
  gradeLabel: "Distinction" | "Merit" | "Completed";
  isEligible: boolean;
  riskReasons: string[];
  certificate: {
    id: string;
    credentialId: string;
    finalWeightedScore: number;
    gradeLabel: string;
    issuedAt: Date;
    revokedAt: Date | null;
  } | null;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function deriveGradeLabel(score: number): "Distinction" | "Merit" | "Completed" {
  if (score >= 90) return "Distinction";
  if (score >= 80) return "Merit";
  return "Completed";
}

async function computeBatchStudentMetrics(batchId: string) {
  const [
    students,
    attendanceRows,
    publishedAssignments,
    publishedTests,
    completedVivas,
    certificates,
  ] = await Promise.all([
    prisma.user.findMany({
      where: { batchId, role: Role.STUDENT, isActive: true },
      orderBy: [{ internId: "asc" }, { fullName: "asc" }],
      select: {
        id: true,
        internId: true,
        fullName: true,
        email: true,
        studentProfile: {
          select: { githubUsername: true, primaryOs: true },
        },
      },
    }),
    prisma.attendanceRecord.findMany({
      where: { batchId },
      select: { studentId: true, status: true },
    }),
    prisma.assignment.findMany({
      where: { batchId, isPublished: true },
      select: {
        id: true,
        maxMarks: true,
        dueAt: true,
        moduleId: true,
        module: { select: { weekNumber: true, title: true } },
        submissions: {
          select: {
            studentId: true,
            status: true,
            marksObtained: true,
          },
        },
      },
    }),
    prisma.practicalTest.findMany({
      where: { batchId, isPublished: true },
      select: {
        id: true,
        maxMarks: true,
        scores: {
          select: { studentId: true, marksObtained: true },
        },
      },
    }),
    prisma.vivaSlot.findMany({
      where: {
        batchId,
        status: VivaStatus.COMPLETED,
        studentId: { not: null },
        score: { not: null },
      },
      orderBy: { startsAt: "desc" },
      select: { studentId: true, score: true },
    }),
    prisma.certificateRecord.findMany({
      where: { batchId },
      select: {
        id: true,
        studentId: true,
        credentialId: true,
        finalWeightedScore: true,
        gradeLabel: true,
        issuedAt: true,
        revokedAt: true,
      },
    }),
  ]);

  const now = new Date();
  const totalAssignmentMax = publishedAssignments.reduce(
    (sum, a) => sum + a.maxMarks,
    0
  );
  const totalPracticalMax = publishedTests.reduce(
    (sum, t) => sum + t.maxMarks,
    0
  );

  const vivaByStudent = new Map<string, number>();
  for (const v of completedVivas) {
    if (v.studentId && v.score !== null && !vivaByStudent.has(v.studentId)) {
      vivaByStudent.set(v.studentId, v.score);
    }
  }

  const certByStudent = new Map(certificates.map((c) => [c.studentId, c]));

  const metrics: ComputedStudentMetrics[] = students.map((st) => {
    const myAtt = attendanceRows.filter((a) => a.studentId === st.id);
    let presentDays = 0;
    let lateDays = 0;
    let excusedDays = 0;
    let absentDays = 0;
    for (const a of myAtt) {
      if (a.status === AttendanceStatus.PRESENT) presentDays += 1;
      else if (a.status === AttendanceStatus.LATE) lateDays += 1;
      else if (a.status === AttendanceStatus.EXCUSED) excusedDays += 1;
      else if (a.status === AttendanceStatus.ABSENT) absentDays += 1;
    }
    const totalAttendanceDays = myAtt.length;
    const attendancePercent =
      totalAttendanceDays > 0
        ? round1(
            ((presentDays + lateDays + excusedDays) / totalAttendanceDays) * 100
          )
        : 0;

    let submittedAssignmentsCount = 0;
    let overdueUnsubmittedCount = 0;
    let earnedAssignmentMarks = 0;

    for (const a of publishedAssignments) {
      const sub = a.submissions.find((s) => s.studentId === st.id);
      if (sub) {
        submittedAssignmentsCount += 1;
        if (
          sub.status === SubmissionStatus.GRADED &&
          sub.marksObtained !== null
        ) {
          earnedAssignmentMarks += sub.marksObtained;
        }
      } else if (a.dueAt < now) {
        overdueUnsubmittedCount += 1;
      }
    }

    const assignmentPercent =
      totalAssignmentMax > 0
        ? round1((earnedAssignmentMarks / totalAssignmentMax) * 100)
        : 0;

    let earnedPracticalMarks = 0;
    for (const t of publishedTests) {
      const sc = t.scores.find((s) => s.studentId === st.id);
      if (sc) earnedPracticalMarks += sc.marksObtained;
    }
    const practicalTestPercent =
      totalPracticalMax > 0
        ? round1((earnedPracticalMarks / totalPracticalMax) * 100)
        : 0;

    const vivaPercent = round1(vivaByStudent.get(st.id) ?? 0);

    const finalWeightedScore = round1(
      0.2 * attendancePercent +
        0.3 * assignmentPercent +
        0.2 * practicalTestPercent +
        0.3 * vivaPercent
    );

    const gradeLabel = deriveGradeLabel(finalWeightedScore);
    const isEligible = attendancePercent >= 80 && finalWeightedScore >= 70;

    const riskReasons: string[] = [];
    if (totalAttendanceDays > 0 && attendancePercent < 75) {
      riskReasons.push("Low attendance (< 75%)");
    }
    if (overdueUnsubmittedCount >= 2) {
      riskReasons.push(`${overdueUnsubmittedCount} overdue assignments`);
    }
    if (publishedTests.length > 0 && practicalTestPercent < 60) {
      riskReasons.push("Practical test avg < 60%");
    }

    const cert = certByStudent.get(st.id) ?? null;

    return {
      studentId: st.id,
      internId: st.internId,
      fullName: st.fullName,
      email: st.email,
      githubUsername: st.studentProfile?.githubUsername ?? null,
      primaryOs: st.studentProfile?.primaryOs ?? null,
      presentDays,
      lateDays,
      excusedDays,
      absentDays,
      totalAttendanceDays,
      attendancePercent,
      submittedAssignmentsCount,
      overdueUnsubmittedCount,
      assignmentPercent,
      practicalTestPercent,
      vivaPercent,
      finalWeightedScore,
      gradeLabel,
      isEligible,
      riskReasons,
      certificate: cert
        ? {
            id: cert.id,
            credentialId: cert.credentialId,
            finalWeightedScore: cert.finalWeightedScore,
            gradeLabel: cert.gradeLabel,
            issuedAt: cert.issuedAt,
            revokedAt: cert.revokedAt,
          }
        : null,
    };
  });

  return {
    metrics,
    publishedAssignments,
    publishedTestsCount: publishedTests.length,
  };
}

export async function getStaffBatchAnalytics(
  batchId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  const { metrics, publishedAssignments } =
    await computeBatchStudentMetrics(batchId);
  const activeStudentCount = metrics.length;

  const overallAttendancePercent =
    activeStudentCount > 0
      ? round1(
          metrics.reduce((s, m) => s + m.attendancePercent, 0) /
            activeStudentCount
        )
      : 0;

  const totalPossibleSubmissions =
    activeStudentCount * publishedAssignments.length;
  const totalActualSubmissions = metrics.reduce(
    (s, m) => s + m.submittedAssignmentsCount,
    0
  );
  const assignmentSubmissionRatePercent =
    totalPossibleSubmissions > 0
      ? round1((totalActualSubmissions / totalPossibleSubmissions) * 100)
      : 0;

  const averageAssignmentScorePercent =
    activeStudentCount > 0
      ? round1(
          metrics.reduce((s, m) => s + m.assignmentPercent, 0) /
            activeStudentCount
        )
      : 0;

  const averagePracticalTestPercent =
    activeStudentCount > 0
      ? round1(
          metrics.reduce((s, m) => s + m.practicalTestPercent, 0) /
            activeStudentCount
        )
      : 0;

  // Per-week submission trend
  const weekBuckets = new Map<
    number,
    {
      weekNumber: number;
      title: string;
      publishedAssignments: number;
      totalSubmissions: number;
      possibleSubmissions: number;
    }
  >();

  const activeIdSet = new Set(metrics.map((m) => m.studentId));
  for (const a of publishedAssignments) {
    const wk = a.module?.weekNumber ?? 0;
    const title = a.module?.title ?? "General Tasks";
    const bucket = weekBuckets.get(wk) ?? {
      weekNumber: wk,
      title,
      publishedAssignments: 0,
      totalSubmissions: 0,
      possibleSubmissions: 0,
    };
    bucket.publishedAssignments += 1;
    bucket.possibleSubmissions += activeStudentCount;
    bucket.totalSubmissions += a.submissions.filter((s) =>
      activeIdSet.has(s.studentId)
    ).length;
    weekBuckets.set(wk, bucket);
  }

  const weeklyTrend = Array.from(weekBuckets.values())
    .sort((a, b) => a.weekNumber - b.weekNumber)
    .map((w) => ({
      ...w,
      submissionRatePercent:
        w.possibleSubmissions > 0
          ? round1((w.totalSubmissions / w.possibleSubmissions) * 100)
          : 0,
    }));

  const atRiskStudents = metrics
    .filter((m) => m.riskReasons.length > 0)
    .map((m) => ({
      studentId: m.studentId,
      internId: m.internId,
      fullName: m.fullName,
      attendancePercent: m.attendancePercent,
      overdueUnsubmittedCount: m.overdueUnsubmittedCount,
      practicalTestPercent: m.practicalTestPercent,
      riskReasons: m.riskReasons,
    }));

  return {
    kpis: {
      activeStudentCount,
      overallAttendancePercent,
      assignmentSubmissionRatePercent,
      averageAssignmentScorePercent,
      averagePracticalTestPercent,
    },
    weeklyTrend,
    atRiskStudents,
  };
}

function escapeCsvField(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  // Mitigate spreadsheet formula injection if value begins with =, +, -, @
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export async function exportBatchCsv(
  batchId: string,
  type: "attendance" | "marksheet" | "shortlist",
  actor: { id: string; role: Role },
  meta: RequestMeta
): Promise<{ filename: string; csv: string }> {
  const batch = await prisma.batch.findUnique({
    where: { id: batchId },
    select: { id: true, code: true },
  });

  if (!batch) {
    throw new AppError(404, "Batch not found", "NOT_FOUND");
  }

  const { metrics } = await computeBatchStudentMetrics(batchId);
  let header: string;
  let rows: string[];

  if (type === "attendance") {
    header =
      "Intern ID,Full Name,Present,Late,Excused,Absent,Total Sessions,Attendance %";
    rows = metrics.map((m) =>
      [
        escapeCsvField(m.internId),
        escapeCsvField(m.fullName),
        m.presentDays,
        m.lateDays,
        m.excusedDays,
        m.absentDays,
        m.totalAttendanceDays,
        `${m.attendancePercent}%`,
      ].join(",")
    );
  } else if (type === "marksheet") {
    header =
      "Intern ID,Full Name,Attendance %,Assignments %,Practical Tests %,Viva %,Final Weighted Score,Grade,Certificate ID";
    rows = metrics.map((m) =>
      [
        escapeCsvField(m.internId),
        escapeCsvField(m.fullName),
        `${m.attendancePercent}%`,
        `${m.assignmentPercent}%`,
        `${m.practicalTestPercent}%`,
        `${m.vivaPercent}%`,
        `${m.finalWeightedScore}%`,
        escapeCsvField(m.gradeLabel),
        escapeCsvField(m.certificate?.credentialId ?? "Not Issued"),
      ].join(",")
    );
  } else {
    header =
      "Rank,Intern ID,Full Name,GitHub,OS,Final Weighted Score,Attendance %,Standing";
    const sorted = [...metrics].sort(
      (a, b) => b.finalWeightedScore - a.finalWeightedScore
    );
    rows = sorted.map((m, idx) =>
      [
        idx + 1,
        escapeCsvField(m.internId),
        escapeCsvField(m.fullName),
        escapeCsvField(m.githubUsername),
        escapeCsvField(m.primaryOs),
        `${m.finalWeightedScore}%`,
        `${m.attendancePercent}%`,
        escapeCsvField(m.gradeLabel),
      ].join(",")
    );
  }

  await logAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: "ADMIN_CSV_EXPORT",
    targetType: "Batch",
    targetId: batchId,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    metadata: { exportType: type, rowCount: rows.length },
  });

  const dateTag = new Date().toISOString().slice(0, 10);
  return {
    filename: `${batch.code}-${type}-${dateTag}.csv`,
    csv: [header, ...rows].join("\n"),
  };
}

export async function getAdminBatchGraduation(batchId: string) {
  const batch = await prisma.batch.findUnique({
    where: { id: batchId },
    select: { id: true, code: true, name: true },
  });
  if (!batch) {
    throw new AppError(404, "Batch not found", "NOT_FOUND");
  }

  const { metrics } = await computeBatchStudentMetrics(batchId);
  return {
    batch,
    students: metrics.map((m) => ({
      studentId: m.studentId,
      internId: m.internId,
      fullName: m.fullName,
      attendancePercent: m.attendancePercent,
      assignmentPercent: m.assignmentPercent,
      practicalTestPercent: m.practicalTestPercent,
      vivaPercent: m.vivaPercent,
      finalWeightedScore: m.finalWeightedScore,
      gradeLabel: m.gradeLabel,
      isEligible: m.isEligible,
      certificate: m.certificate,
    })),
  };
}

export async function issueBatchCertificates(
  batchId: string,
  requestedStudentIds: string[] | undefined,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const batch = await prisma.batch.findUnique({
    where: { id: batchId },
    select: { id: true, code: true, name: true },
  });
  if (!batch) {
    throw new AppError(404, "Batch not found", "NOT_FOUND");
  }

  const { metrics } = await computeBatchStudentMetrics(batchId);
  const filterSet =
    requestedStudentIds && requestedStudentIds.length > 0
      ? new Set(requestedStudentIds)
      : null;

  const eligibleStudents = metrics.filter(
    (m) => m.isEligible && (!filterSet || filterSet.has(m.studentId))
  );

  if (eligibleStudents.length === 0) {
    throw new AppError(
      400,
      "No eligible students found for certificate issuance (requires >= 80% attendance and >= 70% weighted score).",
      "NO_ELIGIBLE_STUDENTS"
    );
  }

  const year = new Date().getFullYear();
  const certPrefix = `SNA-CERT-${year}-`;

  const issued = await prisma.$transaction(async (tx) => {
    const existingCerts = await tx.certificateRecord.findMany({
      where: { credentialId: { startsWith: certPrefix } },
      select: { credentialId: true },
    });

    let maxNum = 0;
    for (const c of existingCerts) {
      const n = parseInt(c.credentialId.slice(certPrefix.length), 10);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }

    const createdOrUpdated = [];
    for (const st of eligibleStudents) {
      const existingForStudent = await tx.certificateRecord.findUnique({
        where: { batchId_studentId: { batchId, studentId: st.studentId } },
        select: { id: true, credentialId: true },
      });

      const credentialId =
        existingForStudent?.credentialId ??
        `${certPrefix}${String(++maxNum).padStart(3, "0")}`;

      const record = await tx.certificateRecord.upsert({
        where: { batchId_studentId: { batchId, studentId: st.studentId } },
        update: {
          attendancePercent: st.attendancePercent,
          assignmentPercent: st.assignmentPercent,
          practicalTestPercent: st.practicalTestPercent,
          vivaPercent: st.vivaPercent,
          finalWeightedScore: st.finalWeightedScore,
          gradeLabel: st.gradeLabel,
          issuedAt: new Date(),
          issuedById: actor.id,
          revokedAt: null,
        },
        create: {
          credentialId,
          batchId,
          studentId: st.studentId,
          attendancePercent: st.attendancePercent,
          assignmentPercent: st.assignmentPercent,
          practicalTestPercent: st.practicalTestPercent,
          vivaPercent: st.vivaPercent,
          finalWeightedScore: st.finalWeightedScore,
          gradeLabel: st.gradeLabel,
          issuedById: actor.id,
        },
        select: {
          id: true,
          credentialId: true,
          studentId: true,
          finalWeightedScore: true,
          gradeLabel: true,
          issuedAt: true,
        },
      });

      createdOrUpdated.push({
        ...record,
        email: st.email,
        fullName: st.fullName,
      });
    }

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "CERTIFICATES_ISSUED",
        targetType: "Batch",
        targetId: batchId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          issuedCount: createdOrUpdated.length,
          credentialIds: createdOrUpdated.map((c) => c.credentialId),
        },
      },
      tx
    );

    return createdOrUpdated;
  });

  for (const item of issued) {
    sendAlertEmailAsync({
      to: item.email,
      toName: item.fullName,
      subject: `Internship Certificate Issued (${item.credentialId})`,
      textContent: `Congratulations ${item.fullName}!\n\nYour SNA Square Internship Certificate (${item.credentialId}) has been issued with a standing of ${item.gradeLabel} (${item.finalWeightedScore}%). You can download your official PDF certificate and transcript from your portal.`,
    });
  }

  return {
    issuedCount: issued.length,
    certificates: issued.map(({ email: _e, ...rest }) => rest),
  };
}

export async function getStudentCertificate(
  studentId: string,
  batchId: string | null
) {
  if (!batchId) {
    return {
      breakdown: {
        attendancePercent: 0,
        assignmentPercent: 0,
        practicalTestPercent: 0,
        vivaPercent: 0,
        finalWeightedScore: 0,
        gradeLabel: "Completed",
        isEligible: false,
      },
      certificate: null,
    };
  }

  const { metrics } = await computeBatchStudentMetrics(batchId);
  const mine = metrics.find((m) => m.studentId === studentId);

  if (!mine) {
    return {
      breakdown: {
        attendancePercent: 0,
        assignmentPercent: 0,
        practicalTestPercent: 0,
        vivaPercent: 0,
        finalWeightedScore: 0,
        gradeLabel: "Completed",
        isEligible: false,
      },
      certificate: null,
    };
  }

  return {
    breakdown: {
      attendancePercent: mine.attendancePercent,
      assignmentPercent: mine.assignmentPercent,
      practicalTestPercent: mine.practicalTestPercent,
      vivaPercent: mine.vivaPercent,
      finalWeightedScore: mine.finalWeightedScore,
      gradeLabel: mine.gradeLabel,
      isEligible: mine.isEligible,
    },
    certificate: mine.certificate,
  };
}

export async function downloadStudentCertificatePdf(
  studentId: string,
  batchId: string | null
): Promise<{ filename: string; buffer: Buffer }> {
  if (!batchId) {
    throw new AppError(404, "Certificate not issued yet", "NOT_FOUND");
  }

  const cert = await prisma.certificateRecord.findUnique({
    where: {
      batchId_studentId: { batchId, studentId },
    },
    select: {
      credentialId: true,
      attendancePercent: true,
      assignmentPercent: true,
      practicalTestPercent: true,
      vivaPercent: true,
      finalWeightedScore: true,
      gradeLabel: true,
      issuedAt: true,
      revokedAt: true,
      student: { select: { fullName: true, internId: true } },
      batch: {
        select: { name: true, code: true, startDate: true, endDate: true },
      },
    },
  });

  if (!cert || cert.revokedAt) {
    throw new AppError(
      404,
      "Your certificate has not been issued yet.",
      "CERTIFICATE_NOT_ISSUED"
    );
  }

  const primaryOrigin = env.CLIENT_ORIGIN[0] || "http://localhost:5173";
  const verificationUrl = `${primaryOrigin}/verify/${cert.credentialId}`;

  const buffer = await generateCertificatePdfBuffer({
    credentialId: cert.credentialId,
    studentName: cert.student.fullName,
    internId: cert.student.internId ?? "N/A",
    batchName: cert.batch.name,
    batchCode: cert.batch.code,
    startDate: cert.batch.startDate,
    endDate: cert.batch.endDate,
    attendancePercent: cert.attendancePercent,
    assignmentPercent: cert.assignmentPercent,
    practicalTestPercent: cert.practicalTestPercent,
    vivaPercent: cert.vivaPercent,
    finalWeightedScore: cert.finalWeightedScore,
    gradeLabel: cert.gradeLabel,
    issuedAt: cert.issuedAt,
    verificationUrl,
  });

  return {
    filename: `${cert.credentialId}.pdf`,
    buffer,
  };
}

export async function verifyPublicCredential(credentialId: string) {
  const cert = await prisma.certificateRecord.findUnique({
    where: { credentialId },
    select: {
      credentialId: true,
      gradeLabel: true,
      issuedAt: true,
      revokedAt: true,
      student: {
        select: {
          fullName: true,
          internId: true,
        },
      },
      batch: {
        select: {
          name: true,
          startDate: true,
          endDate: true,
        },
      },
    },
  });

  if (!cert) {
    throw new AppError(404, "Credential not found", "CREDENTIAL_NOT_FOUND");
  }

  // Never return email, phone, or private evaluation notes
  return {
    credentialId: cert.credentialId,
    studentName: cert.student.fullName,
    internId: cert.student.internId,
    batchName: cert.batch.name,
    startDate: cert.batch.startDate,
    endDate: cert.batch.endDate,
    gradeLabel: cert.gradeLabel,
    issuedAt: cert.issuedAt,
    isValid: cert.revokedAt === null,
  };
}
