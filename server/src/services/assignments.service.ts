import { Role, SubmissionStatus } from "@prisma/client";
import { prisma } from "../config/prisma";
import { logAuditEvent, RequestMeta } from "../utils/audit";
import { AppError } from "../utils/errors";
import { validateGithubPrUrl } from "../utils/githubValidator";
import {
  CreateAssignmentInput,
  StudentSubmitInput,
  UpdateAssignmentInput,
} from "../validators/phase4.validators";
import { assertStaffBatchAccess } from "./curriculum.service";
import {
  formatIstDateTimeForEmail,
  getPrimaryPortalBaseUrl,
  notifyBatchMentorsAsync,
  notifyBatchStudentsAsync,
} from "./email.service";

export async function getStudentAssignments(
  studentId: string,
  batchId: string | null
) {
  if (!batchId) {
    return { githubOrgName: null, assignments: [] };
  }

  const [batch, assignments] = await Promise.all([
    prisma.batch.findUnique({
      where: { id: batchId },
      select: { githubOrgName: true },
    }),
    prisma.assignment.findMany({
      where: { batchId, isPublished: true },
      orderBy: { dueAt: "asc" },
      select: {
        id: true,
        title: true,
        description: true,
        type: true,
        githubClassroomUrl: true,
        requireLiveUrl: true,
        requireDemoVideo: true,
        maxMarks: true,
        dueAt: true,
        allowLateSubmission: true,
        module: {
          select: {
            id: true,
            weekNumber: true,
            title: true,
          },
        },
        submissions: {
          where: { studentId },
          take: 1,
          select: {
            id: true,
            prUrl: true,
            liveUrl: true,
            demoVideoUrl: true,
            studentNotes: true,
            status: true,
            submissionCount: true,
            submittedAt: true,
            lastUpdatedAt: true,
            marksObtained: true,
            mentorFeedback: true,
          },
        },
      },
    }),
  ]);

  return {
    githubOrgName: batch?.githubOrgName ?? null,
    assignments: assignments.map((a) => ({
      id: a.id,
      title: a.title,
      description: a.description,
      type: a.type,
      githubClassroomUrl: a.githubClassroomUrl,
      requireLiveUrl: a.requireLiveUrl,
      requireDemoVideo: a.requireDemoVideo,
      maxMarks: a.maxMarks,
      dueAt: a.dueAt,
      allowLateSubmission: a.allowLateSubmission,
      module: a.module,
      submission: a.submissions[0] ?? null,
    })),
  };
}

export async function getStudentAssignmentDetail(
  studentId: string,
  batchId: string | null,
  assignmentId: string
) {
  if (!batchId) {
    throw new AppError(404, "Assignment not found", "NOT_FOUND");
  }

  const assignment = await prisma.assignment.findFirst({
    where: { id: assignmentId, batchId, isPublished: true },
    select: {
      id: true,
      title: true,
      description: true,
      type: true,
      githubClassroomUrl: true,
      requireLiveUrl: true,
      requireDemoVideo: true,
      maxMarks: true,
      dueAt: true,
      allowLateSubmission: true,
      batch: {
        select: { githubOrgName: true },
      },
      module: {
        select: { id: true, weekNumber: true, title: true },
      },
      submissions: {
        where: { studentId },
        take: 1,
        select: {
          id: true,
          prUrl: true,
          liveUrl: true,
          demoVideoUrl: true,
          studentNotes: true,
          status: true,
          submissionCount: true,
          submittedAt: true,
          lastUpdatedAt: true,
          marksObtained: true,
          mentorFeedback: true,
          revisions: {
            orderBy: { versionNumber: "desc" },
            select: {
              id: true,
              versionNumber: true,
              prUrl: true,
              liveUrl: true,
              demoVideoUrl: true,
              studentNotes: true,
              submittedAt: true,
            },
          },
        },
      },
    },
  });

  if (!assignment) {
    throw new AppError(404, "Assignment not found", "NOT_FOUND");
  }

  const submission = assignment.submissions[0] ?? null;

  return {
    githubOrgName: assignment.batch.githubOrgName,
    assignment: {
      id: assignment.id,
      title: assignment.title,
      description: assignment.description,
      type: assignment.type,
      githubClassroomUrl: assignment.githubClassroomUrl,
      requireLiveUrl: assignment.requireLiveUrl,
      requireDemoVideo: assignment.requireDemoVideo,
      maxMarks: assignment.maxMarks,
      dueAt: assignment.dueAt,
      allowLateSubmission: assignment.allowLateSubmission,
      module: assignment.module,
    },
    submission,
    revisions: submission?.revisions ?? [],
  };
}

export async function submitStudentAssignment(
  studentId: string,
  batchId: string | null,
  assignmentId: string,
  input: StudentSubmitInput,
  meta: RequestMeta
) {
  if (!batchId) {
    throw new AppError(404, "Assignment not found", "NOT_FOUND");
  }

  const assignment = await prisma.assignment.findFirst({
    where: { id: assignmentId, batchId, isPublished: true },
    select: {
      id: true,
      title: true,
      requireLiveUrl: true,
      requireDemoVideo: true,
      dueAt: true,
      allowLateSubmission: true,
      batch: {
        select: { githubOrgName: true },
      },
    },
  });

  if (!assignment) {
    throw new AppError(404, "Assignment not found", "NOT_FOUND");
  }

  const normalizedPrUrl = validateGithubPrUrl(
    input.prUrl,
    assignment.batch.githubOrgName
  );

  if (assignment.requireLiveUrl && !input.liveUrl) {
    throw new AppError(
      400,
      "A Live Demo URL is required for this assignment.",
      "LIVE_URL_REQUIRED"
    );
  }

  if (assignment.requireDemoVideo && !input.demoVideoUrl) {
    throw new AppError(
      400,
      "A Walkthrough Video URL is required for this assignment.",
      "DEMO_VIDEO_REQUIRED"
    );
  }

  const existing = await prisma.submission.findUnique({
    where: {
      assignmentId_studentId: { assignmentId, studentId },
    },
    select: {
      id: true,
      status: true,
      submissionCount: true,
    },
  });

  if (existing?.status === SubmissionStatus.GRADED) {
    throw new AppError(
      400,
      "This assignment has already been graded and can no longer be edited.",
      "ALREADY_GRADED"
    );
  }

  const now = new Date();
  const isLate = now > assignment.dueAt;

  if (
    isLate &&
    !assignment.allowLateSubmission &&
    existing?.status !== SubmissionStatus.CHANGES_REQUESTED
  ) {
    throw new AppError(
      400,
      "The deadline for this assignment has passed.",
      "DEADLINE_PASSED"
    );
  }

  const nextStatus = isLate
    ? SubmissionStatus.LATE
    : SubmissionStatus.SUBMITTED;

  const result = await prisma.$transaction(async (tx) => {
    let submission;
    let versionNumber: number;

    if (existing) {
      versionNumber = existing.submissionCount + 1;
      submission = await tx.submission.update({
        where: { id: existing.id },
        data: {
          prUrl: normalizedPrUrl,
          liveUrl: input.liveUrl ?? null,
          demoVideoUrl: input.demoVideoUrl ?? null,
          studentNotes: input.studentNotes ?? null,
          status: nextStatus,
          submissionCount: versionNumber,
        },
        select: {
          id: true,
          prUrl: true,
          liveUrl: true,
          demoVideoUrl: true,
          studentNotes: true,
          status: true,
          submissionCount: true,
          submittedAt: true,
          lastUpdatedAt: true,
          marksObtained: true,
          mentorFeedback: true,
        },
      });
    } else {
      versionNumber = 1;
      submission = await tx.submission.create({
        data: {
          assignmentId,
          studentId,
          prUrl: normalizedPrUrl,
          liveUrl: input.liveUrl ?? null,
          demoVideoUrl: input.demoVideoUrl ?? null,
          studentNotes: input.studentNotes ?? null,
          status: nextStatus,
          submissionCount: 1,
        },
        select: {
          id: true,
          prUrl: true,
          liveUrl: true,
          demoVideoUrl: true,
          studentNotes: true,
          status: true,
          submissionCount: true,
          submittedAt: true,
          lastUpdatedAt: true,
          marksObtained: true,
          mentorFeedback: true,
        },
      });
    }

    const revision = await tx.submissionRevision.create({
      data: {
        submissionId: submission.id,
        versionNumber,
        prUrl: normalizedPrUrl,
        liveUrl: input.liveUrl ?? null,
        demoVideoUrl: input.demoVideoUrl ?? null,
        studentNotes: input.studentNotes ?? null,
      },
      select: {
        id: true,
        versionNumber: true,
        prUrl: true,
        liveUrl: true,
        demoVideoUrl: true,
        studentNotes: true,
        submittedAt: true,
      },
    });

    await logAuditEvent(
      {
        actorId: studentId,
        actorRole: Role.STUDENT,
        action: existing
          ? "ASSIGNMENT_RESUBMITTED"
          : "ASSIGNMENT_SUBMITTED",
        targetType: "Assignment",
        targetId: assignmentId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          submissionId: submission.id,
          versionNumber,
          status: submission.status,
        },
      },
      tx
    );

    return { submission, revision };
  });

  const portalBase = getPrimaryPortalBaseUrl();
  notifyBatchMentorsAsync(batchId, (mentor) => ({
    subject: `Assignment Submitted: ${assignment.title}`,
    textContent: [
      `Hi ${mentor.fullName},`,
      "",
      `A student submitted work for "${assignment.title}" (Attempt #${result.revision.versionNumber}, Status: ${result.submission.status}).`,
      `Pull Request: ${result.submission.prUrl}`,
      `Review Queue: ${portalBase}/mentor/assignments`,
    ].join("\n"),
  }));

  return result;
}

export async function updateBatchGithubOrg(
  batchId: string,
  githubOrgName: string | null,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  return prisma.$transaction(async (tx) => {
    const batch = await tx.batch.update({
      where: { id: batchId },
      data: { githubOrgName },
      select: { id: true, code: true, githubOrgName: true },
    });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "BATCH_GITHUB_ORG_UPDATED",
        targetType: "Batch",
        targetId: batchId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { githubOrgName },
      },
      tx
    );

    return batch;
  });
}

export async function listStaffBatchAssignments(
  batchId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  const [batch, totalStudents, assignments] = await Promise.all([
    prisma.batch.findUnique({
      where: { id: batchId },
      select: { id: true, code: true, name: true, githubOrgName: true },
    }),
    prisma.user.count({
      where: { batchId, role: Role.STUDENT, isActive: true },
    }),
    prisma.assignment.findMany({
      where: { batchId },
      orderBy: { dueAt: "asc" },
      select: {
        id: true,
        batchId: true,
        moduleId: true,
        title: true,
        description: true,
        type: true,
        githubClassroomUrl: true,
        requireLiveUrl: true,
        requireDemoVideo: true,
        maxMarks: true,
        dueAt: true,
        allowLateSubmission: true,
        isPublished: true,
        createdAt: true,
        updatedAt: true,
        module: {
          select: { id: true, weekNumber: true, title: true },
        },
        submissions: {
          where: {
            student: { batchId, role: Role.STUDENT, isActive: true },
          },
          select: { status: true },
        },
      },
    }),
  ]);

  return {
    batch,
    totalStudents,
    assignments: assignments.map((a) => {
      let submittedCount = 0;
      let lateCount = 0;
      let changesRequestedCount = 0;
      let gradedCount = 0;

      for (const s of a.submissions) {
        if (s.status === SubmissionStatus.SUBMITTED) submittedCount += 1;
        else if (s.status === SubmissionStatus.LATE) lateCount += 1;
        else if (s.status === SubmissionStatus.CHANGES_REQUESTED)
          changesRequestedCount += 1;
        else if (s.status === SubmissionStatus.GRADED) gradedCount += 1;
      }

      const totalReceived = a.submissions.length;
      const notStartedCount = Math.max(0, totalStudents - totalReceived);

      return {
        id: a.id,
        batchId: a.batchId,
        moduleId: a.moduleId,
        title: a.title,
        description: a.description,
        type: a.type,
        githubClassroomUrl: a.githubClassroomUrl,
        requireLiveUrl: a.requireLiveUrl,
        requireDemoVideo: a.requireDemoVideo,
        maxMarks: a.maxMarks,
        dueAt: a.dueAt,
        allowLateSubmission: a.allowLateSubmission,
        isPublished: a.isPublished,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
        module: a.module,
        counts: {
          totalStudents,
          totalReceived,
          submittedCount,
          lateCount,
          changesRequestedCount,
          gradedCount,
          notStartedCount,
        },
      };
    }),
  };
}

export async function createAssignment(
  batchId: string,
  input: CreateAssignmentInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  if (input.moduleId) {
    const mod = await prisma.curriculumModule.findFirst({
      where: { id: input.moduleId, batchId },
      select: { id: true },
    });
    if (!mod) {
      throw new AppError(
        400,
        "Selected week module does not belong to this batch",
        "INVALID_MODULE"
      );
    }
  }

  const createdAssignment = await prisma.$transaction(async (tx) => {
    const created = await tx.assignment.create({
      data: {
        batchId,
        moduleId: input.moduleId ?? null,
        title: input.title,
        description: input.description,
        type: input.type,
        githubClassroomUrl: input.githubClassroomUrl ?? null,
        requireLiveUrl: input.requireLiveUrl,
        requireDemoVideo: input.requireDemoVideo,
        maxMarks: input.maxMarks,
        dueAt: input.dueAt,
        allowLateSubmission: input.allowLateSubmission,
        isPublished: input.isPublished,
        createdById: actor.id,
      },
      select: {
        id: true,
        batchId: true,
        moduleId: true,
        title: true,
        description: true,
        type: true,
        githubClassroomUrl: true,
        requireLiveUrl: true,
        requireDemoVideo: true,
        maxMarks: true,
        dueAt: true,
        allowLateSubmission: true,
        isPublished: true,
        createdAt: true,
      },
    });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "ASSIGNMENT_CREATED",
        targetType: "Assignment",
        targetId: created.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          batchId,
          title: created.title,
          isPublished: created.isPublished,
        },
      },
      tx
    );

    return created;
  });

  if (createdAssignment.isPublished) {
    const portalBase = getPrimaryPortalBaseUrl();
    const dueLabel = formatIstDateTimeForEmail(createdAssignment.dueAt);
    notifyBatchStudentsAsync(batchId, (student) => ({
      subject: `New Assignment Published: ${createdAssignment.title}`,
      textContent: [
        `Hi ${student.fullName},`,
        "",
        `A new assignment "${createdAssignment.title}" is now available in your portal.`,
        `Due Date: ${dueLabel}`,
        `Open Assignments: ${portalBase}/student/assignments?id=${createdAssignment.id}`,
      ].join("\n"),
    }));
  }

  return createdAssignment;
}

export async function updateAssignment(
  assignmentId: string,
  input: UpdateAssignmentInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const existing = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    select: { id: true, batchId: true, isPublished: true },
  });

  if (!existing) {
    throw new AppError(404, "Assignment not found", "NOT_FOUND");
  }

  await assertStaffBatchAccess(existing.batchId, actor, meta);

  if (input.moduleId) {
    const mod = await prisma.curriculumModule.findFirst({
      where: { id: input.moduleId, batchId: existing.batchId },
      select: { id: true },
    });
    if (!mod) {
      throw new AppError(
        400,
        "Selected week module does not belong to this batch",
        "INVALID_MODULE"
      );
    }
  }

  const updatedAssignment = await prisma.$transaction(async (tx) => {
    const updated = await tx.assignment.update({
      where: { id: assignmentId },
      data: {
        ...(input.moduleId !== undefined ? { moduleId: input.moduleId } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.githubClassroomUrl !== undefined
          ? { githubClassroomUrl: input.githubClassroomUrl }
          : {}),
        ...(input.requireLiveUrl !== undefined
          ? { requireLiveUrl: input.requireLiveUrl }
          : {}),
        ...(input.requireDemoVideo !== undefined
          ? { requireDemoVideo: input.requireDemoVideo }
          : {}),
        ...(input.maxMarks !== undefined ? { maxMarks: input.maxMarks } : {}),
        ...(input.dueAt !== undefined ? { dueAt: input.dueAt } : {}),
        ...(input.allowLateSubmission !== undefined
          ? { allowLateSubmission: input.allowLateSubmission }
          : {}),
        ...(input.isPublished !== undefined
          ? { isPublished: input.isPublished }
          : {}),
      },
      select: {
        id: true,
        batchId: true,
        moduleId: true,
        title: true,
        description: true,
        type: true,
        githubClassroomUrl: true,
        requireLiveUrl: true,
        requireDemoVideo: true,
        maxMarks: true,
        dueAt: true,
        allowLateSubmission: true,
        isPublished: true,
        updatedAt: true,
      },
    });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "ASSIGNMENT_UPDATED",
        targetType: "Assignment",
        targetId: assignmentId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          batchId: existing.batchId,
          isPublished: updated.isPublished,
        },
      },
      tx
    );

    return updated;
  });

  if (!existing.isPublished && updatedAssignment.isPublished) {
    const portalBase = getPrimaryPortalBaseUrl();
    const dueLabel = formatIstDateTimeForEmail(updatedAssignment.dueAt);
    notifyBatchStudentsAsync(existing.batchId, (student) => ({
      subject: `New Assignment Published: ${updatedAssignment.title}`,
      textContent: [
        `Hi ${student.fullName},`,
        "",
        `An assignment "${updatedAssignment.title}" has been published for your cohort.`,
        `Due Date: ${dueLabel}`,
        `Open Assignments: ${portalBase}/student/assignments?id=${updatedAssignment.id}`,
      ].join("\n"),
    }));
  }

  return updatedAssignment;
}

export async function deleteAssignment(
  assignmentId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const existing = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    select: {
      id: true,
      batchId: true,
      title: true,
      _count: { select: { submissions: true } },
    },
  });

  if (!existing) {
    throw new AppError(404, "Assignment not found", "NOT_FOUND");
  }

  await assertStaffBatchAccess(existing.batchId, actor, meta);

  if (actor.role !== Role.ADMIN && existing._count.submissions > 0) {
    throw new AppError(
      403,
      "Only administrators can delete an assignment that already has student submissions",
      "FORBIDDEN"
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.assignment.delete({ where: { id: assignmentId } });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "ASSIGNMENT_DELETED",
        targetType: "Assignment",
        targetId: assignmentId,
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

export async function getAssignmentSubmissionsRoster(
  assignmentId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    select: {
      id: true,
      batchId: true,
      title: true,
      type: true,
      maxMarks: true,
      dueAt: true,
      isPublished: true,
      module: {
        select: { weekNumber: true, title: true },
      },
    },
  });

  if (!assignment) {
    throw new AppError(404, "Assignment not found", "NOT_FOUND");
  }

  await assertStaffBatchAccess(assignment.batchId, actor, meta);

  const [students, submissions] = await Promise.all([
    prisma.user.findMany({
      where: {
        batchId: assignment.batchId,
        role: Role.STUDENT,
        isActive: true,
      },
      orderBy: [{ internId: "asc" }, { fullName: "asc" }],
      select: {
        id: true,
        internId: true,
        fullName: true,
        studentProfile: {
          select: { githubUsername: true },
        },
      },
    }),
    prisma.submission.findMany({
      where: { assignmentId },
      select: {
        id: true,
        studentId: true,
        prUrl: true,
        liveUrl: true,
        demoVideoUrl: true,
        studentNotes: true,
        status: true,
        submissionCount: true,
        submittedAt: true,
        lastUpdatedAt: true,
        marksObtained: true,
        mentorFeedback: true,
      },
    }),
  ]);

  const submissionMap = new Map(submissions.map((s) => [s.studentId, s]));

  const roster = students.map((student) => {
    const sub = submissionMap.get(student.id);
    return {
      studentId: student.id,
      internId: student.internId,
      fullName: student.fullName,
      githubUsername: student.studentProfile?.githubUsername ?? null,
      submissionId: sub?.id ?? null,
      status: sub?.status ?? ("NOT_STARTED" as const),
      prUrl: sub?.prUrl ?? null,
      liveUrl: sub?.liveUrl ?? null,
      demoVideoUrl: sub?.demoVideoUrl ?? null,
      studentNotes: sub?.studentNotes ?? null,
      submissionCount: sub?.submissionCount ?? 0,
      submittedAt: sub?.submittedAt ?? null,
      lastUpdatedAt: sub?.lastUpdatedAt ?? null,
      marksObtained: sub?.marksObtained ?? null,
      mentorFeedback: sub?.mentorFeedback ?? null,
    };
  });

  return {
    assignment,
    roster,
  };
}
