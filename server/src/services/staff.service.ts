import {
  ChecklistStatus,
  DoubtStatus,
  LeaveStatus,
  LiveSessionStatus,
  Role,
  SubmissionStatus,
} from "@prisma/client";
import { prisma } from "../config/prisma";
import { logAuditEvent, RequestMeta } from "../utils/audit";
import { AppError } from "../utils/errors";

export async function listStaffAccessibleBatches(actor: {
  id: string;
  role: Role;
}) {
  if (actor.role === Role.ADMIN) {
    const batches = await prisma.batch.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        code: true,
        name: true,
        startDate: true,
        endDate: true,
        status: true,
        _count: { select: { students: true } },
      },
    });

    return batches.map((b) => ({
      id: b.id,
      code: b.code,
      name: b.name,
      startDate: b.startDate,
      endDate: b.endDate,
      status: b.status,
      studentCount: b._count.students,
    }));
  }

  // MENTOR: strictly only batches assigned via BatchMentor
  const assignments = await prisma.batchMentor.findMany({
    where: { mentorId: actor.id },
    orderBy: { assignedAt: "desc" },
    select: {
      batch: {
        select: {
          id: true,
          code: true,
          name: true,
          startDate: true,
          endDate: true,
          status: true,
          _count: { select: { students: true } },
        },
      },
    },
  });

  return assignments.map((a) => ({
    id: a.batch.id,
    code: a.batch.code,
    name: a.batch.name,
    startDate: a.batch.startDate,
    endDate: a.batch.endDate,
    status: a.batch.status,
    studentCount: a.batch._count.students,
  }));
}

export async function getBatchReadiness(
  batchId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const batch = await prisma.batch.findUnique({
    where: { id: batchId },
    select: {
      id: true,
      code: true,
      name: true,
      startDate: true,
      endDate: true,
      status: true,
    },
  });

  if (!batch) {
    throw new AppError(404, "Batch not found", "NOT_FOUND");
  }

  if (actor.role === Role.MENTOR) {
    const assigned = await prisma.batchMentor.findUnique({
      where: {
        batchId_mentorId: {
          batchId,
          mentorId: actor.id,
        },
      },
      select: { id: true },
    });

    if (!assigned) {
      await logAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: "FORBIDDEN_BATCH_READINESS_ACCESS",
        targetType: "Batch",
        targetId: batchId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      throw new AppError(
        403,
        "You are not assigned to this batch",
        "FORBIDDEN"
      );
    }
  }

  const [checklistItems, students] = await Promise.all([
    prisma.checklistItem.findMany({
      where: { OR: [{ batchId: null }, { batchId }] },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        title: true,
        sortOrder: true,
        isRequired: true,
      },
    }),
    prisma.user.findMany({
      where: {
        batchId,
        role: Role.STUDENT,
      },
      orderBy: [{ internId: "asc" }, { fullName: "asc" }],
      select: {
        id: true,
        internId: true,
        fullName: true,
        isActive: true,
        studentProfile: {
          select: {
            phone: actor.role === Role.ADMIN,
            githubUsername: true,
            primaryOs: true,
            laptopSpecs: true,
            onboardingCompleted: true,
            resumeObjectKey: true,
            collegeIdObjectKey: actor.role === Role.ADMIN,
          },
        },
        checklistProgress: {
          select: {
            itemId: true,
            status: true,
            studentNote: true,
            updatedAt: true,
          },
        },
      },
    }),
  ]);

  const itemById = new Map(checklistItems.map((i) => [i.id, i]));
  const totalChecklistCount = checklistItems.length;

  const formattedStudents = students.map((student) => {
    const progressByItem = new Map(
      student.checklistProgress.map((p) => [p.itemId, p])
    );

    let completedCount = 0;
    const needHelpItems: Array<{
      itemId: string;
      title: string;
      studentNote: string | null;
      updatedAt: Date;
    }> = [];

    for (const item of checklistItems) {
      const progress = progressByItem.get(item.id);
      if (progress?.status === ChecklistStatus.COMPLETED) {
        completedCount += 1;
      } else if (progress?.status === ChecklistStatus.NEED_HELP) {
        needHelpItems.push({
          itemId: item.id,
          title: itemById.get(item.id)?.title ?? "Checklist item",
          studentNote: progress.studentNote,
          updatedAt: progress.updatedAt,
        });
      }
    }

    const base = {
      id: student.id,
      internId: student.internId,
      fullName: student.fullName,
      isActive: student.isActive,
      githubUsername: student.studentProfile?.githubUsername ?? null,
      primaryOs: student.studentProfile?.primaryOs ?? null,
      laptopSpecs: student.studentProfile?.laptopSpecs ?? null,
      onboardingCompleted: student.studentProfile?.onboardingCompleted ?? false,
      checklistCompletedCount: completedCount,
      checklistTotalCount: totalChecklistCount,
      needHelpItems,
      hasResume: Boolean(student.studentProfile?.resumeObjectKey),
    };

    if (actor.role === Role.ADMIN) {
      return {
        ...base,
        phone: student.studentProfile?.phone ?? null,
        hasCollegeId: Boolean(student.studentProfile?.collegeIdObjectKey),
      };
    }

    return base;
  });

  return {
    batch,
    checklistTotalCount: totalChecklistCount,
    students: formattedStudents,
  };
}

export async function getStaffOverview(actor: { id: string; role: Role }) {
  const batches = await listStaffAccessibleBatches(actor);
  const batchIds = batches.map((b) => b.id);

  if (batchIds.length === 0) {
    return {
      batchCount: 0,
      activeStudentsCount: 0,
      pendingGradingCount: 0,
      openDoubtsCount: 0,
      pendingLeavesCount: 0,
      needHelpCount: 0,
      upcomingLiveSessions: [],
    };
  }

  const activeCutoff = new Date(Date.now() - 120 * 60 * 1000);

  const [
    activeStudentsCount,
    pendingGradingCount,
    openDoubtsCount,
    pendingLeavesCount,
    needHelpCount,
    upcomingLiveSessions,
  ] = await Promise.all([
    prisma.user.count({
      where: {
        role: Role.STUDENT,
        isActive: true,
        batchId: { in: batchIds },
      },
    }),
    prisma.submission.count({
      where: {
        assignment: { batchId: { in: batchIds } },
        status: { in: [SubmissionStatus.SUBMITTED, SubmissionStatus.LATE] },
      },
    }),
    prisma.doubtTicket.count({
      where: {
        batchId: { in: batchIds },
        status: { in: [DoubtStatus.OPEN, DoubtStatus.IN_PROGRESS] },
      },
    }),
    prisma.leaveRequest.count({
      where: {
        batchId: { in: batchIds },
        status: LeaveStatus.PENDING,
      },
    }),
    prisma.studentChecklistProgress.count({
      where: {
        status: ChecklistStatus.NEED_HELP,
        user: {
          role: Role.STUDENT,
          isActive: true,
          batchId: { in: batchIds },
        },
      },
    }),
    prisma.liveSession.findMany({
      where: {
        batchId: { in: batchIds },
        OR: [
          { status: LiveSessionStatus.LIVE },
          {
            status: LiveSessionStatus.SCHEDULED,
            scheduledAt: { gte: activeCutoff },
          },
        ],
      },
      orderBy: { scheduledAt: "asc" },
      take: 3,
      select: {
        id: true,
        batchId: true,
        title: true,
        scheduledAt: true,
        durationMinutes: true,
        meetingUrl: true,
        status: true,
        batch: { select: { code: true, name: true } },
      },
    }),
  ]);

  return {
    batchCount: batches.length,
    activeStudentsCount,
    pendingGradingCount,
    openDoubtsCount,
    pendingLeavesCount,
    needHelpCount,
    upcomingLiveSessions: upcomingLiveSessions.map((s) => ({
      id: s.id,
      batchId: s.batchId,
      batchCode: s.batch.code,
      batchName: s.batch.name,
      title: s.title,
      scheduledAt: s.scheduledAt.toISOString(),
      durationMinutes: s.durationMinutes,
      meetingUrl: s.meetingUrl,
      status: s.status,
    })),
  };
}
