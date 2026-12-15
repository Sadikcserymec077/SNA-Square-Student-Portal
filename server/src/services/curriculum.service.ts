import { LiveSessionStatus, Prisma, Role } from "@prisma/client";
import { prisma } from "../config/prisma";
import { logAuditEvent, RequestMeta } from "../utils/audit";
import { AppError } from "../utils/errors";
import { notifyBatchLiveSession } from "./liveReminder.service";
import {
  CreateLessonInput,
  CreateLiveSessionInput,
  CreateModuleInput,
  UpdateLessonInput,
  UpdateLiveSessionInput,
  UpdateModuleInput,
} from "../validators/phase3.validators";

function getIstDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export async function assertStaffBatchAccess(
  batchId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
): Promise<void> {
  const batch = await prisma.batch.findUnique({
    where: { id: batchId },
    select: { id: true },
  });

  if (!batch) {
    throw new AppError(404, "Batch not found", "NOT_FOUND");
  }

  if (actor.role === Role.ADMIN) {
    return;
  }

  const assignment = await prisma.batchMentor.findUnique({
    where: {
      batchId_mentorId: {
        batchId,
        mentorId: actor.id,
      },
    },
    select: { id: true },
  });

  if (!assignment) {
    await logAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: "FORBIDDEN_CURRICULUM_ACCESS",
      targetType: "Batch",
      targetId: batchId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    throw new AppError(403, "You are not assigned to this batch", "FORBIDDEN");
  }
}

async function computeStudentLessonSummary(userId: string, batchId: string) {
  const [totalPublishedLessons, completedLessons] = await Promise.all([
    prisma.lesson.count({
      where: {
        isPublished: true,
        module: { batchId, isPublished: true },
      },
    }),
    prisma.lessonProgress.count({
      where: {
        userId,
        lesson: {
          isPublished: true,
          module: { batchId, isPublished: true },
        },
      },
    }),
  ]);

  const progressPercent =
    totalPublishedLessons > 0
      ? Math.round((completedLessons / totalPublishedLessons) * 100)
      : 0;

  return { totalPublishedLessons, completedLessons, progressPercent };
}

export async function getStudentCurriculum(
  userId: string,
  batchId: string | null
) {
  if (!batchId) {
    return {
      modules: [],
      summary: {
        totalPublishedLessons: 0,
        completedLessons: 0,
        progressPercent: 0,
      },
    };
  }

  const [modules, progressRows] = await Promise.all([
    prisma.curriculumModule.findMany({
      where: { batchId, isPublished: true },
      orderBy: [{ weekNumber: "asc" }, { sortOrder: "asc" }],
      select: {
        id: true,
        monthNumber: true,
        weekNumber: true,
        title: true,
        description: true,
        sortOrder: true,
        lessons: {
          where: { isPublished: true },
          orderBy: [{ dayNumber: "asc" }, { sortOrder: "asc" }],
          select: {
            id: true,
            dayNumber: true,
            title: true,
            summary: true,
            recordingUrl: true,
            slidesUrl: true,
            starterRepoUrl: true,
            resourceLinks: true,
            sortOrder: true,
          },
        },
      },
    }),
    prisma.lessonProgress.findMany({
      where: {
        userId,
        lesson: {
          isPublished: true,
          module: { batchId, isPublished: true },
        },
      },
      select: {
        lessonId: true,
        completedAt: true,
      },
    }),
  ]);

  const progressMap = new Map(
    progressRows.map((p) => [p.lessonId, p.completedAt])
  );

  let totalPublishedLessons = 0;
  let completedLessons = 0;

  const formattedModules = modules.map((mod) => {
    const lessons = mod.lessons.map((lesson) => {
      totalPublishedLessons += 1;
      const completedAt = progressMap.get(lesson.id) ?? null;
      const isCompleted = completedAt !== null;
      if (isCompleted) completedLessons += 1;

      return {
        ...lesson,
        isCompleted,
        completedAt,
      };
    });

    const modCompleted = lessons.filter((l) => l.isCompleted).length;

    return {
      ...mod,
      lessons,
      completedCount: modCompleted,
      totalCount: lessons.length,
    };
  });

  const progressPercent =
    totalPublishedLessons > 0
      ? Math.round((completedLessons / totalPublishedLessons) * 100)
      : 0;

  return {
    modules: formattedModules,
    summary: {
      totalPublishedLessons,
      completedLessons,
      progressPercent,
    },
  };
}

export async function toggleStudentLessonCompletion(
  userId: string,
  batchId: string | null,
  lessonId: string
) {
  if (!batchId) {
    throw new AppError(404, "Lesson not found", "NOT_FOUND");
  }

  const lesson = await prisma.lesson.findFirst({
    where: {
      id: lessonId,
      isPublished: true,
      module: {
        batchId,
        isPublished: true,
      },
    },
    select: { id: true },
  });

  if (!lesson) {
    throw new AppError(404, "Lesson not found", "NOT_FOUND");
  }

  const existing = await prisma.lessonProgress.findUnique({
    where: {
      userId_lessonId: { userId, lessonId },
    },
    select: { id: true },
  });

  let isCompleted: boolean;
  let completedAt: Date | null = null;

  if (existing) {
    await prisma.lessonProgress.delete({
      where: { id: existing.id },
    });
    isCompleted = false;
  } else {
    const created = await prisma.lessonProgress.create({
      data: { userId, lessonId },
      select: { completedAt: true },
    });
    isCompleted = true;
    completedAt = created.completedAt;
  }

  const summary = await computeStudentLessonSummary(userId, batchId);

  return {
    lessonId,
    isCompleted,
    completedAt,
    ...summary,
  };
}

export async function getStudentLiveSessions(batchId: string | null) {
  if (!batchId) {
    return {
      todaySession: null,
      nextUpcomingSession: null,
      recentCompletedSession: null,
      recentRecordings: [],
    };
  }

  const sessions = await prisma.liveSession.findMany({
    where: {
      batchId,
      status: { not: LiveSessionStatus.CANCELLED },
    },
    orderBy: { scheduledAt: "asc" },
    select: {
      id: true,
      lessonId: true,
      title: true,
      description: true,
      scheduledAt: true,
      durationMinutes: true,
      meetingUrl: true,
      recordingUrl: true,
      status: true,
      mentor: {
        select: { fullName: true },
      },
      lesson: {
        select: { id: true, title: true, isPublished: true },
      },
    },
  });

  const mapped = sessions.map((s) => ({
    id: s.id,
    lessonId: s.lesson?.isPublished ? s.lesson.id : null,
    lessonTitle: s.lesson?.isPublished ? s.lesson.title : null,
    title: s.title,
    description: s.description,
    scheduledAt: s.scheduledAt,
    durationMinutes: s.durationMinutes,
    meetingUrl: s.meetingUrl,
    recordingUrl: s.recordingUrl,
    status: s.status,
    mentorName: s.mentor?.fullName ?? null,
  }));

  const todayIstKey = getIstDateKey(new Date());
  const todayCandidates = mapped.filter(
    (s) =>
      getIstDateKey(s.scheduledAt) === todayIstKey &&
      (s.status === LiveSessionStatus.LIVE ||
        s.status === LiveSessionStatus.SCHEDULED)
  );

  // Only show active LIVE or SCHEDULED sessions as Today's Live Class
  const todaySession =
    todayCandidates.find((s) => s.status === LiveSessionStatus.LIVE) ??
    todayCandidates.find((s) => s.status === LiveSessionStatus.SCHEDULED) ??
    null;

  const now = new Date();
  const nextUpcomingSession =
    mapped.find(
      (s) =>
        (s.status === LiveSessionStatus.LIVE ||
          s.status === LiveSessionStatus.SCHEDULED) &&
        s.scheduledAt >= new Date(now.getTime() - 2 * 60 * 60 * 1000) &&
        s.id !== todaySession?.id
    ) ?? null;

  const completedDesc = mapped
    .filter((s) => s.status === LiveSessionStatus.COMPLETED)
    .sort((a, b) => b.scheduledAt.getTime() - a.scheduledAt.getTime());

  const recentCompletedSession = completedDesc[0] ?? null;

  const recentRecordings = completedDesc
    .filter((s) => Boolean(s.recordingUrl))
    .slice(0, 3);

  return {
    todaySession,
    nextUpcomingSession,
    recentCompletedSession,
    recentRecordings,
  };
}

export async function getStaffBatchCurriculum(
  batchId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  const [activeStudentCount, modules] = await Promise.all([
    prisma.user.count({
      where: { batchId, role: Role.STUDENT, isActive: true },
    }),
    prisma.curriculumModule.findMany({
      where: { batchId },
      orderBy: [{ weekNumber: "asc" }, { sortOrder: "asc" }],
      select: {
        id: true,
        batchId: true,
        monthNumber: true,
        weekNumber: true,
        title: true,
        description: true,
        sortOrder: true,
        isPublished: true,
        createdAt: true,
        updatedAt: true,
        lessons: {
          orderBy: [{ dayNumber: "asc" }, { sortOrder: "asc" }],
          select: {
            id: true,
            moduleId: true,
            dayNumber: true,
            title: true,
            summary: true,
            recordingUrl: true,
            slidesUrl: true,
            starterRepoUrl: true,
            resourceLinks: true,
            sortOrder: true,
            isPublished: true,
            createdAt: true,
            updatedAt: true,
            _count: {
              select: {
                progress: {
                  where: {
                    user: { batchId, role: Role.STUDENT, isActive: true },
                  },
                },
              },
            },
          },
        },
      },
    }),
  ]);

  return {
    activeStudentCount,
    modules: modules.map((mod) => ({
      ...mod,
      lessons: mod.lessons.map((l) => ({
        id: l.id,
        moduleId: l.moduleId,
        dayNumber: l.dayNumber,
        title: l.title,
        summary: l.summary,
        recordingUrl: l.recordingUrl,
        slidesUrl: l.slidesUrl,
        starterRepoUrl: l.starterRepoUrl,
        resourceLinks: l.resourceLinks,
        sortOrder: l.sortOrder,
        isPublished: l.isPublished,
        createdAt: l.createdAt,
        updatedAt: l.updatedAt,
        completedCount: l._count.progress,
      })),
    })),
  };
}

export async function createCurriculumModule(
  batchId: string,
  input: CreateModuleInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  const duplicate = await prisma.curriculumModule.findUnique({
    where: {
      batchId_weekNumber: {
        batchId,
        weekNumber: input.weekNumber,
      },
    },
    select: { id: true },
  });

  if (duplicate) {
    throw new AppError(
      409,
      `Week ${input.weekNumber} already exists in this batch`,
      "WEEK_EXISTS"
    );
  }

  return prisma.$transaction(async (tx) => {
    const mod = await tx.curriculumModule.create({
      data: {
        batchId,
        monthNumber: input.monthNumber,
        weekNumber: input.weekNumber,
        title: input.title,
        description: input.description ?? null,
        sortOrder: input.sortOrder ?? input.weekNumber,
        isPublished: input.isPublished ?? false,
      },
      select: {
        id: true,
        batchId: true,
        monthNumber: true,
        weekNumber: true,
        title: true,
        description: true,
        sortOrder: true,
        isPublished: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "CURRICULUM_MODULE_CREATED",
        targetType: "CurriculumModule",
        targetId: mod.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          batchId,
          weekNumber: mod.weekNumber,
          isPublished: mod.isPublished,
        },
      },
      tx
    );

    return mod;
  });
}

export async function updateCurriculumModule(
  moduleId: string,
  input: UpdateModuleInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const existing = await prisma.curriculumModule.findUnique({
    where: { id: moduleId },
    select: { id: true, batchId: true, weekNumber: true, isPublished: true },
  });

  if (!existing) {
    throw new AppError(404, "Module not found", "NOT_FOUND");
  }

  await assertStaffBatchAccess(existing.batchId, actor, meta);

  if (
    input.weekNumber !== undefined &&
    input.weekNumber !== existing.weekNumber
  ) {
    const conflict = await prisma.curriculumModule.findUnique({
      where: {
        batchId_weekNumber: {
          batchId: existing.batchId,
          weekNumber: input.weekNumber,
        },
      },
      select: { id: true },
    });
    if (conflict) {
      throw new AppError(
        409,
        `Week ${input.weekNumber} already exists in this batch`,
        "WEEK_EXISTS"
      );
    }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.curriculumModule.update({
      where: { id: moduleId },
      data: {
        ...(input.monthNumber !== undefined
          ? { monthNumber: input.monthNumber }
          : {}),
        ...(input.weekNumber !== undefined
          ? { weekNumber: input.weekNumber }
          : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.sortOrder !== undefined
          ? { sortOrder: input.sortOrder }
          : {}),
        ...(input.isPublished !== undefined
          ? { isPublished: input.isPublished }
          : {}),
      },
      select: {
        id: true,
        batchId: true,
        monthNumber: true,
        weekNumber: true,
        title: true,
        description: true,
        sortOrder: true,
        isPublished: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const action =
      input.isPublished !== undefined &&
      input.isPublished !== existing.isPublished
        ? input.isPublished
          ? "CURRICULUM_MODULE_PUBLISHED"
          : "CURRICULUM_MODULE_UNPUBLISHED"
        : "CURRICULUM_MODULE_UPDATED";

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action,
        targetType: "CurriculumModule",
        targetId: moduleId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { batchId: existing.batchId, isPublished: updated.isPublished },
      },
      tx
    );

    return updated;
  });
}

export async function deleteCurriculumModule(
  moduleId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const existing = await prisma.curriculumModule.findUnique({
    where: { id: moduleId },
    select: { id: true, batchId: true, title: true, weekNumber: true },
  });

  if (!existing) {
    throw new AppError(404, "Module not found", "NOT_FOUND");
  }

  await assertStaffBatchAccess(existing.batchId, actor, meta);

  if (actor.role !== Role.ADMIN) {
    const progressCount = await prisma.lessonProgress.count({
      where: { lesson: { moduleId } },
    });
    if (progressCount > 0) {
      throw new AppError(
        403,
        "Only administrators can delete a module with student progress",
        "FORBIDDEN"
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.curriculumModule.delete({ where: { id: moduleId } });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "CURRICULUM_MODULE_DELETED",
        targetType: "CurriculumModule",
        targetId: moduleId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          batchId: existing.batchId,
          weekNumber: existing.weekNumber,
          title: existing.title,
        },
      },
      tx
    );
  });
}

export async function createLesson(
  moduleId: string,
  input: CreateLessonInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const mod = await prisma.curriculumModule.findUnique({
    where: { id: moduleId },
    select: { id: true, batchId: true },
  });

  if (!mod) {
    throw new AppError(404, "Curriculum module not found", "NOT_FOUND");
  }

  await assertStaffBatchAccess(mod.batchId, actor, meta);

  return prisma.$transaction(async (tx) => {
    const lesson = await tx.lesson.create({
      data: {
        moduleId,
        dayNumber: input.dayNumber,
        title: input.title,
        summary: input.summary ?? null,
        recordingUrl: input.recordingUrl ?? null,
        slidesUrl: input.slidesUrl ?? null,
        starterRepoUrl: input.starterRepoUrl ?? null,
        resourceLinks:
          input.resourceLinks === undefined
            ? Prisma.JsonNull
            : input.resourceLinks === null
              ? Prisma.JsonNull
              : (input.resourceLinks as Prisma.InputJsonValue),
        sortOrder: input.sortOrder ?? input.dayNumber,
        isPublished: input.isPublished ?? false,
      },
      select: {
        id: true,
        moduleId: true,
        dayNumber: true,
        title: true,
        summary: true,
        recordingUrl: true,
        slidesUrl: true,
        starterRepoUrl: true,
        resourceLinks: true,
        sortOrder: true,
        isPublished: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "LESSON_CREATED",
        targetType: "Lesson",
        targetId: lesson.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          batchId: mod.batchId,
          moduleId,
          title: lesson.title,
          isPublished: lesson.isPublished,
        },
      },
      tx
    );

    return lesson;
  });
}

export async function updateLesson(
  lessonId: string,
  input: UpdateLessonInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const existing = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: {
      id: true,
      moduleId: true,
      module: { select: { batchId: true } },
    },
  });

  if (!existing) {
    throw new AppError(404, "Lesson not found", "NOT_FOUND");
  }

  await assertStaffBatchAccess(existing.module.batchId, actor, meta);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.lesson.update({
      where: { id: lessonId },
      data: {
        ...(input.dayNumber !== undefined
          ? { dayNumber: input.dayNumber }
          : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.summary !== undefined ? { summary: input.summary } : {}),
        ...(input.recordingUrl !== undefined
          ? { recordingUrl: input.recordingUrl }
          : {}),
        ...(input.slidesUrl !== undefined
          ? { slidesUrl: input.slidesUrl }
          : {}),
        ...(input.starterRepoUrl !== undefined
          ? { starterRepoUrl: input.starterRepoUrl }
          : {}),
        ...(input.resourceLinks !== undefined
          ? {
              resourceLinks:
                input.resourceLinks === null
                  ? Prisma.JsonNull
                  : (input.resourceLinks as Prisma.InputJsonValue),
            }
          : {}),
        ...(input.sortOrder !== undefined
          ? { sortOrder: input.sortOrder }
          : {}),
        ...(input.isPublished !== undefined
          ? { isPublished: input.isPublished }
          : {}),
      },
      select: {
        id: true,
        moduleId: true,
        dayNumber: true,
        title: true,
        summary: true,
        recordingUrl: true,
        slidesUrl: true,
        starterRepoUrl: true,
        resourceLinks: true,
        sortOrder: true,
        isPublished: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "LESSON_UPDATED",
        targetType: "Lesson",
        targetId: lessonId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          batchId: existing.module.batchId,
          isPublished: updated.isPublished,
        },
      },
      tx
    );

    return updated;
  });
}

export async function deleteLesson(
  lessonId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const existing = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: {
      id: true,
      title: true,
      module: { select: { batchId: true } },
    },
  });

  if (!existing) {
    throw new AppError(404, "Lesson not found", "NOT_FOUND");
  }

  await assertStaffBatchAccess(existing.module.batchId, actor, meta);

  await prisma.$transaction(async (tx) => {
    await tx.lesson.delete({ where: { id: lessonId } });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "LESSON_DELETED",
        targetType: "Lesson",
        targetId: lessonId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          batchId: existing.module.batchId,
          title: existing.title,
        },
      },
      tx
    );
  });
}

export async function getStaffBatchLiveSessions(
  batchId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  const sessions = await prisma.liveSession.findMany({
    where: { batchId },
    orderBy: { scheduledAt: "asc" },
    select: {
      id: true,
      batchId: true,
      lessonId: true,
      mentorId: true,
      title: true,
      description: true,
      scheduledAt: true,
      durationMinutes: true,
      meetingUrl: true,
      recordingUrl: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      mentor: {
        select: { id: true, fullName: true },
      },
      lesson: {
        select: { id: true, title: true },
      },
    },
  });

  return sessions;
}

export async function listStaffBatchMentors(batchId: string) {
  const assignments = await prisma.batchMentor.findMany({
    where: {
      batchId,
      mentor: { isActive: true },
    },
    orderBy: { assignedAt: "asc" },
    select: {
      mentor: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
    },
  });

  return assignments.map((a) => a.mentor);
}

export async function createLiveSession(
  batchId: string,
  input: CreateLiveSessionInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  if (input.lessonId) {
    const lesson = await prisma.lesson.findFirst({
      where: {
        id: input.lessonId,
        module: { batchId },
      },
      select: { id: true },
    });
    if (!lesson) {
      throw new AppError(
        400,
        "Linked lesson does not belong to this batch",
        "INVALID_LESSON"
      );
    }
  }

  const mentorId =
    input.mentorId !== undefined
      ? input.mentorId
      : actor.role === Role.MENTOR
        ? actor.id
        : null;

  if (mentorId) {
    const validMentor = await prisma.user.findFirst({
      where: {
        id: mentorId,
        isActive: true,
        role: { in: [Role.MENTOR, Role.ADMIN] },
      },
      select: { id: true },
    });
    if (!validMentor) {
      throw new AppError(400, "Selected mentor is not valid", "INVALID_MENTOR");
    }
  }

  const requestedStatus = input.status ?? LiveSessionStatus.SCHEDULED;
  const startsWithin20Min =
    input.scheduledAt.getTime() - Date.now() <= 20 * 60 * 1000 &&
    input.scheduledAt.getTime() - Date.now() >= -5 * 60 * 1000;
  const markReminderImmediately =
    requestedStatus === LiveSessionStatus.LIVE ||
    (requestedStatus === LiveSessionStatus.SCHEDULED && startsWithin20Min);

  const createdSession = await prisma.$transaction(async (tx) => {
    const session = await tx.liveSession.create({
      data: {
        batchId,
        lessonId: input.lessonId ?? null,
        mentorId,
        title: input.title,
        description: input.description ?? null,
        scheduledAt: input.scheduledAt,
        durationMinutes: input.durationMinutes,
        meetingUrl: input.meetingUrl,
        recordingUrl: input.recordingUrl ?? null,
        status: requestedStatus,
        reminderSentAt: markReminderImmediately ? new Date() : null,
      },
      select: {
        id: true,
        batchId: true,
        lessonId: true,
        mentorId: true,
        title: true,
        description: true,
        scheduledAt: true,
        durationMinutes: true,
        meetingUrl: true,
        recordingUrl: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        mentor: { select: { id: true, fullName: true } },
        lesson: { select: { id: true, title: true } },
      },
    });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "LIVE_SESSION_CREATED",
        targetType: "LiveSession",
        targetId: session.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          batchId,
          title: session.title,
          scheduledAt: session.scheduledAt.toISOString(),
        },
      },
      tx
    );

    return session;
  });

  if (createdSession.status === LiveSessionStatus.LIVE) {
    void notifyBatchLiveSession(createdSession.id, "LIVE_NOW");
  } else if (createdSession.status === LiveSessionStatus.SCHEDULED) {
    void notifyBatchLiveSession(
      createdSession.id,
      startsWithin20Min ? "STARTING_SOON" : "SCHEDULED"
    );
  }

  return createdSession;
}

export async function updateLiveSession(
  sessionId: string,
  input: UpdateLiveSessionInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const existing = await prisma.liveSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      batchId: true,
      lessonId: true,
      recordingUrl: true,
      status: true,
    },
  });

  if (!existing) {
    throw new AppError(404, "Live session not found", "NOT_FOUND");
  }

  await assertStaffBatchAccess(existing.batchId, actor, meta);

  const nextLessonId =
    input.lessonId !== undefined ? input.lessonId : existing.lessonId;

  if (nextLessonId) {
    const lesson = await prisma.lesson.findFirst({
      where: {
        id: nextLessonId,
        module: { batchId: existing.batchId },
      },
      select: { id: true },
    });
    if (!lesson) {
      throw new AppError(
        400,
        "Linked lesson does not belong to this batch",
        "INVALID_LESSON"
      );
    }
  }

  const rescheduledFurtherOut =
    input.scheduledAt !== undefined &&
    input.scheduledAt.getTime() - Date.now() > 25 * 60 * 1000;

  const updatedSession = await prisma.$transaction(async (tx) => {
    const updated = await tx.liveSession.update({
      where: { id: sessionId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.scheduledAt !== undefined
          ? { scheduledAt: input.scheduledAt }
          : {}),
        ...(rescheduledFurtherOut ? { reminderSentAt: null } : {}),
        ...(input.durationMinutes !== undefined
          ? { durationMinutes: input.durationMinutes }
          : {}),
        ...(input.meetingUrl !== undefined
          ? { meetingUrl: input.meetingUrl }
          : {}),
        ...(input.lessonId !== undefined ? { lessonId: input.lessonId } : {}),
        ...(input.mentorId !== undefined ? { mentorId: input.mentorId } : {}),
        ...(input.recordingUrl !== undefined
          ? { recordingUrl: input.recordingUrl }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
      select: {
        id: true,
        batchId: true,
        lessonId: true,
        mentorId: true,
        title: true,
        description: true,
        scheduledAt: true,
        durationMinutes: true,
        meetingUrl: true,
        recordingUrl: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        mentor: { select: { id: true, fullName: true } },
        lesson: { select: { id: true, title: true } },
      },
    });

    const effectiveRecordingUrl =
      input.recordingUrl !== undefined
        ? input.recordingUrl
        : existing.recordingUrl;

    if (input.syncToLesson && nextLessonId && effectiveRecordingUrl) {
      await tx.lesson.update({
        where: { id: nextLessonId },
        data: { recordingUrl: effectiveRecordingUrl },
      });
    }

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "LIVE_SESSION_UPDATED",
        targetType: "LiveSession",
        targetId: sessionId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          batchId: existing.batchId,
          status: updated.status,
          syncedToLesson: Boolean(
            input.syncToLesson && nextLessonId && effectiveRecordingUrl
          ),
        },
      },
      tx
    );

    return updated;
  });

  if (
    existing.status !== LiveSessionStatus.LIVE &&
    updatedSession.status === LiveSessionStatus.LIVE
  ) {
    void notifyBatchLiveSession(updatedSession.id, "LIVE_NOW");
  } else if (
    updatedSession.status === LiveSessionStatus.COMPLETED &&
    updatedSession.recordingUrl &&
    existing.recordingUrl !== updatedSession.recordingUrl
  ) {
    void notifyBatchLiveSession(updatedSession.id, "RECORDING_READY");
  }

  return updatedSession;
}

export async function deleteLiveSession(
  sessionId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const existing = await prisma.liveSession.findUnique({
    where: { id: sessionId },
    select: { id: true, batchId: true, title: true },
  });

  if (!existing) {
    throw new AppError(404, "Live session not found", "NOT_FOUND");
  }

  await assertStaffBatchAccess(existing.batchId, actor, meta);

  await prisma.$transaction(async (tx) => {
    await tx.liveSession.delete({ where: { id: sessionId } });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "LIVE_SESSION_DELETED",
        targetType: "LiveSession",
        targetId: sessionId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          batchId: existing.batchId,
          title: existing.title,
        },
      },
      tx
    );
  });
}
