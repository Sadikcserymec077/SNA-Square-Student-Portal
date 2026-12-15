import {
  AttendanceStatus,
  DoubtStatus,
  LeaveStatus,
  Prisma,
  Role,
  SubmissionStatus,
} from "@prisma/client";
import { prisma } from "../config/prisma";
import { logAuditEvent, RequestMeta } from "../utils/audit";
import { AppError } from "../utils/errors";
import {
  CreateAnnouncementInput,
  CreateDoubtInput,
  CreateLeaveInput,
  GradeSubmissionInput,
  MarkAttendanceInput,
  ReviewLeaveInput,
  UpdateDoubtInput,
} from "../validators/wave2.validators";
import { assertStaffBatchAccess } from "./curriculum.service";
import {
  getPrimaryPortalBaseUrl,
  notifyBatchMentorsAsync,
  sendAlertEmailAsync,
} from "./email.service";

function enumerateDateRangeYmd(fromYmd: string, toYmd: string): string[] {
  const start = new Date(`${fromYmd}T00:00:00.000Z`);
  const end = new Date(`${toYmd}T00:00:00.000Z`);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new AppError(400, "Invalid date range", "INVALID_DATE_RANGE");
  }

  const diffDays = Math.floor((end.getTime() - start.getTime()) / 86_400_000);
  if (diffDays < 0 || diffDays > 30) {
    throw new AppError(
      400,
      "Leave request range must be between 1 and 31 days",
      "INVALID_DATE_RANGE"
    );
  }

  const dates: string[] = [];
  for (let i = 0; i <= diffDays; i += 1) {
    const d = new Date(start.getTime() + i * 86_400_000);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

// ==========================================
// 1. Rubric Grading & Student Gradebook
// ==========================================

export async function gradeSubmission(
  submissionId: string,
  input: GradeSubmissionInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    select: {
      id: true,
      assignment: {
        select: {
          id: true,
          batchId: true,
          title: true,
          maxMarks: true,
        },
      },
      student: {
        select: {
          id: true,
          email: true,
          fullName: true,
        },
      },
    },
  });

  if (!submission) {
    throw new AppError(404, "Submission not found", "NOT_FOUND");
  }

  await assertStaffBatchAccess(submission.assignment.batchId, actor, meta);

  let marksObtained: number | null = null;
  let rubricBreakdown: Prisma.InputJsonValue | typeof Prisma.JsonNull =
    Prisma.JsonNull;

  if (input.action === "GRADE" && input.rubricScores) {
    const rawTotal =
      input.rubricScores.functionality +
      input.rubricScores.quality +
      input.rubricScores.gitHygiene +
      input.rubricScores.timeliness;
    marksObtained = Math.round(
      (rawTotal / 100) * submission.assignment.maxMarks
    );
    rubricBreakdown = {
      ...input.rubricScores,
      rawTotal,
      maxMarks: submission.assignment.maxMarks,
      scaledMarks: marksObtained,
    };
  }

  const nextStatus =
    input.action === "GRADE"
      ? SubmissionStatus.GRADED
      : SubmissionStatus.CHANGES_REQUESTED;

  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.submission.update({
      where: { id: submissionId },
      data: {
        status: nextStatus,
        marksObtained,
        rubricBreakdown,
        mentorFeedback: input.mentorFeedback,
        gradedById: actor.id,
        gradedAt: now,
      },
      select: {
        id: true,
        status: true,
        marksObtained: true,
        rubricBreakdown: true,
        mentorFeedback: true,
        gradedAt: true,
      },
    });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action:
          input.action === "GRADE"
            ? "SUBMISSION_GRADED"
            : "SUBMISSION_CHANGES_REQUESTED",
        targetType: "Submission",
        targetId: submissionId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          assignmentId: submission.assignment.id,
          studentId: submission.student.id,
          marksObtained,
        },
      },
      tx
    );

    return row;
  });

  sendAlertEmailAsync({
    to: submission.student.email,
    toName: submission.student.fullName,
    subject:
      input.action === "GRADE"
        ? `Grade Published: ${submission.assignment.title}`
        : `Changes Requested: ${submission.assignment.title}`,
    textContent:
      input.action === "GRADE"
        ? `Hi ${submission.student.fullName},\n\nYour submission for "${submission.assignment.title}" has been graded: ${marksObtained}/${submission.assignment.maxMarks}.\n\nFeedback: ${input.mentorFeedback}`
        : `Hi ${submission.student.fullName},\n\nYour mentor requested updates on "${submission.assignment.title}".\n\nFeedback: ${input.mentorFeedback}`,
  });

  return updated;
}

export async function getStudentGradebook(
  studentId: string,
  batchId: string | null
) {
  if (!batchId) {
    return {
      items: [],
      summary: {
        gradedCount: 0,
        totalAssignments: 0,
        totalEarnedMarks: 0,
        totalPossibleMarks: 0,
        averagePercent: 0,
      },
    };
  }

  const assignments = await prisma.assignment.findMany({
    where: { batchId, isPublished: true },
    orderBy: { dueAt: "asc" },
    select: {
      id: true,
      title: true,
      type: true,
      maxMarks: true,
      dueAt: true,
      module: {
        select: { weekNumber: true, title: true },
      },
      submissions: {
        where: { studentId },
        take: 1,
        select: {
          id: true,
          prUrl: true,
          status: true,
          marksObtained: true,
          rubricBreakdown: true,
          mentorFeedback: true,
          submittedAt: true,
          gradedAt: true,
          gradedBy: {
            select: { fullName: true },
          },
        },
      },
    },
  });

  let gradedCount = 0;
  let totalEarnedMarks = 0;
  let totalPossibleMarks = 0;

  const items = assignments.map((a) => {
    const sub = a.submissions[0] ?? null;
    if (sub?.status === SubmissionStatus.GRADED && sub.marksObtained !== null) {
      gradedCount += 1;
      totalEarnedMarks += sub.marksObtained;
      totalPossibleMarks += a.maxMarks;
    }

    return {
      assignmentId: a.id,
      title: a.title,
      type: a.type,
      maxMarks: a.maxMarks,
      dueAt: a.dueAt,
      module: a.module,
      submission: sub
        ? {
            id: sub.id,
            prUrl: sub.prUrl,
            status: sub.status,
            marksObtained: sub.marksObtained,
            rubricBreakdown: sub.rubricBreakdown,
            mentorFeedback: sub.mentorFeedback,
            submittedAt: sub.submittedAt,
            gradedAt: sub.gradedAt,
            gradedByName: sub.gradedBy?.fullName ?? null,
          }
        : null,
    };
  });

  const averagePercent =
    totalPossibleMarks > 0
      ? Math.round((totalEarnedMarks / totalPossibleMarks) * 100)
      : 0;

  return {
    items,
    summary: {
      gradedCount,
      totalAssignments: assignments.length,
      totalEarnedMarks,
      totalPossibleMarks,
      averagePercent,
    },
  };
}

// ==========================================
// 2. Attendance, Leaves & Eligibility
// ==========================================

export async function getStaffBatchAttendance(
  batchId: string,
  sessionDate: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  const [students, records] = await Promise.all([
    prisma.user.findMany({
      where: { batchId, role: Role.STUDENT, isActive: true },
      orderBy: [{ internId: "asc" }, { fullName: "asc" }],
      select: {
        id: true,
        internId: true,
        fullName: true,
      },
    }),
    prisma.attendanceRecord.findMany({
      where: { batchId, sessionDate },
      select: {
        studentId: true,
        status: true,
        updatedAt: true,
      },
    }),
  ]);

  const recordMap = new Map(records.map((r) => [r.studentId, r]));

  return {
    sessionDate,
    students: students.map((s) => {
      const rec = recordMap.get(s.id);
      return {
        studentId: s.id,
        internId: s.internId,
        fullName: s.fullName,
        status: rec?.status ?? null,
        marked: Boolean(rec),
        updatedAt: rec?.updatedAt ?? null,
      };
    }),
  };
}

export async function markStaffBatchAttendance(
  batchId: string,
  input: MarkAttendanceInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  const studentIds = Array.from(
    new Set(input.records.map((r) => r.studentId))
  );
  const validStudents = await prisma.user.findMany({
    where: {
      id: { in: studentIds },
      batchId,
      role: Role.STUDENT,
    },
    select: { id: true },
  });
  const validSet = new Set(validStudents.map((s) => s.id));

  for (const id of studentIds) {
    if (!validSet.has(id)) {
      throw new AppError(
        400,
        "One or more selected students do not belong to this batch",
        "INVALID_STUDENT"
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    for (const rec of input.records) {
      await tx.attendanceRecord.upsert({
        where: {
          batchId_studentId_sessionDate: {
            batchId,
            studentId: rec.studentId,
            sessionDate: input.sessionDate,
          },
        },
        update: {
          status: rec.status,
          markedById: actor.id,
        },
        create: {
          batchId,
          studentId: rec.studentId,
          sessionDate: input.sessionDate,
          status: rec.status,
          markedById: actor.id,
        },
      });
    }

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "ATTENDANCE_MARKED",
        targetType: "Batch",
        targetId: batchId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          sessionDate: input.sessionDate,
          recordCount: input.records.length,
        },
      },
      tx
    );
  });

  return { sessionDate: input.sessionDate, savedCount: input.records.length };
}

export async function getStudentAttendance(
  studentId: string,
  batchId: string | null
) {
  if (!batchId) {
    return {
      records: [],
      summary: {
        totalDays: 0,
        present: 0,
        absent: 0,
        late: 0,
        excused: 0,
        attendancePercent: 0,
      },
    };
  }

  const records = await prisma.attendanceRecord.findMany({
    where: { batchId, studentId },
    orderBy: { sessionDate: "desc" },
    select: {
      id: true,
      sessionDate: true,
      status: true,
      updatedAt: true,
    },
  });

  let present = 0;
  let absent = 0;
  let late = 0;
  let excused = 0;
  for (const r of records) {
    if (r.status === AttendanceStatus.PRESENT) present += 1;
    else if (r.status === AttendanceStatus.ABSENT) absent += 1;
    else if (r.status === AttendanceStatus.LATE) late += 1;
    else if (r.status === AttendanceStatus.EXCUSED) excused += 1;
  }

  const totalDays = records.length;
  const attendedDays = present + late + excused;
  const attendancePercent =
    totalDays > 0 ? Math.round((attendedDays / totalDays) * 100) : 0;

  return {
    records,
    summary: {
      totalDays,
      present,
      absent,
      late,
      excused,
      attendancePercent,
    },
  };
}

export async function createStudentLeaveRequest(
  studentId: string,
  batchId: string | null,
  input: CreateLeaveInput,
  meta: RequestMeta
) {
  if (!batchId) {
    throw new AppError(400, "No batch assigned to account", "NO_BATCH");
  }

  // Validate date span
  enumerateDateRangeYmd(input.fromDate, input.toDate);

  const leave = await prisma.$transaction(async (tx) => {
    const created = await tx.leaveRequest.create({
      data: {
        batchId,
        studentId,
        fromDate: input.fromDate,
        toDate: input.toDate,
        reason: input.reason,
        status: LeaveStatus.PENDING,
      },
      select: {
        id: true,
        fromDate: true,
        toDate: true,
        reason: true,
        status: true,
        reviewNote: true,
        createdAt: true,
      },
    });

    await logAuditEvent(
      {
        actorId: studentId,
        actorRole: Role.STUDENT,
        action: "LEAVE_REQUEST_CREATED",
        targetType: "LeaveRequest",
        targetId: created.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { fromDate: input.fromDate, toDate: input.toDate },
      },
      tx
    );

    return created;
  });

  const portalBase = getPrimaryPortalBaseUrl();
  notifyBatchMentorsAsync(batchId, (mentor) => ({
    subject: `New Leave Request (${leave.fromDate} to ${leave.toDate})`,
    textContent: [
      `Hi ${mentor.fullName},`,
      "",
      `A student submitted a leave request from ${leave.fromDate} to ${leave.toDate}.`,
      `Reason: ${leave.reason}`,
      `Review Leaves: ${portalBase}/mentor/attendance`,
    ].join("\n"),
  }));

  return leave;
}

export async function getStudentLeaveRequests(studentId: string) {
  return prisma.leaveRequest.findMany({
    where: { studentId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      fromDate: true,
      toDate: true,
      reason: true,
      status: true,
      reviewNote: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function getStaffBatchLeaves(
  batchId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  return prisma.leaveRequest.findMany({
    where: { batchId },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      fromDate: true,
      toDate: true,
      reason: true,
      status: true,
      reviewNote: true,
      createdAt: true,
      student: {
        select: {
          id: true,
          internId: true,
          fullName: true,
        },
      },
      reviewedBy: {
        select: { fullName: true },
      },
    },
  });
}

export async function reviewLeaveRequest(
  leaveId: string,
  input: ReviewLeaveInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const leave = await prisma.leaveRequest.findUnique({
    where: { id: leaveId },
    select: {
      id: true,
      batchId: true,
      studentId: true,
      fromDate: true,
      toDate: true,
      student: {
        select: { email: true, fullName: true },
      },
    },
  });

  if (!leave) {
    throw new AppError(404, "Leave request not found", "NOT_FOUND");
  }

  await assertStaffBatchAccess(leave.batchId, actor, meta);

  const dates =
    input.status === "APPROVED"
      ? enumerateDateRangeYmd(leave.fromDate, leave.toDate)
      : [];

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.leaveRequest.update({
      where: { id: leaveId },
      data: {
        status: input.status as LeaveStatus,
        reviewedById: actor.id,
        reviewNote: input.reviewNote ?? null,
      },
      select: {
        id: true,
        fromDate: true,
        toDate: true,
        reason: true,
        status: true,
        reviewNote: true,
        updatedAt: true,
      },
    });

    if (input.status === "APPROVED") {
      for (const sessionDate of dates) {
        await tx.attendanceRecord.upsert({
          where: {
            batchId_studentId_sessionDate: {
              batchId: leave.batchId,
              studentId: leave.studentId,
              sessionDate,
            },
          },
          update: {
            status: AttendanceStatus.EXCUSED,
            markedById: actor.id,
          },
          create: {
            batchId: leave.batchId,
            studentId: leave.studentId,
            sessionDate,
            status: AttendanceStatus.EXCUSED,
            markedById: actor.id,
          },
        });
      }
    }

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "LEAVE_REVIEWED",
        targetType: "LeaveRequest",
        targetId: leaveId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          status: input.status,
          excusedDaysMarked: dates.length,
        },
      },
      tx
    );

    return row;
  });

  sendAlertEmailAsync({
    to: leave.student.email,
    toName: leave.student.fullName,
    subject: `Leave Request ${input.status === "APPROVED" ? "Approved" : "Updated"} (${leave.fromDate} to ${leave.toDate})`,
    textContent: `Hi ${leave.student.fullName},\n\nYour leave request (${leave.fromDate} to ${leave.toDate}) was marked ${input.status}.${input.reviewNote ? `\n\nNote: ${input.reviewNote}` : ""}`,
  });

  return updated;
}

export async function getStudentEligibility(
  studentId: string,
  batchId: string | null
) {
  if (!batchId) {
    return {
      attendancePercent: 0,
      attendedDays: 0,
      totalAttendanceDays: 0,
      assignmentCompletionPercent: 0,
      submittedAssignments: 0,
      totalAssignments: 0,
      averageScorePercent: 0,
      gradedAssignments: 0,
      isEligible: false,
    };
  }

  const [attendanceRecords, assignments] = await Promise.all([
    prisma.attendanceRecord.findMany({
      where: { batchId, studentId },
      select: { status: true },
    }),
    prisma.assignment.findMany({
      where: { batchId, isPublished: true },
      select: {
        id: true,
        maxMarks: true,
        submissions: {
          where: { studentId },
          take: 1,
          select: {
            status: true,
            marksObtained: true,
          },
        },
      },
    }),
  ]);

  const totalAttendanceDays = attendanceRecords.length;
  const attendedDays = attendanceRecords.filter(
    (r) =>
      r.status === AttendanceStatus.PRESENT ||
      r.status === AttendanceStatus.LATE ||
      r.status === AttendanceStatus.EXCUSED
  ).length;
  const attendancePercent =
    totalAttendanceDays > 0
      ? Math.round((attendedDays / totalAttendanceDays) * 100)
      : 0;

  const totalAssignments = assignments.length;
  let submittedAssignments = 0;
  let gradedAssignments = 0;
  let totalEarned = 0;
  let totalPossible = 0;

  for (const a of assignments) {
    const sub = a.submissions[0];
    if (sub) {
      submittedAssignments += 1;
      if (
        sub.status === SubmissionStatus.GRADED &&
        sub.marksObtained !== null
      ) {
        gradedAssignments += 1;
        totalEarned += sub.marksObtained;
        totalPossible += a.maxMarks;
      }
    }
  }

  const assignmentCompletionPercent =
    totalAssignments > 0
      ? Math.round((submittedAssignments / totalAssignments) * 100)
      : 0;
  const averageScorePercent =
    totalPossible > 0 ? Math.round((totalEarned / totalPossible) * 100) : 0;

  const isEligible =
    attendancePercent >= 80 &&
    assignmentCompletionPercent >= 70 &&
    averageScorePercent >= 70;

  return {
    attendancePercent,
    attendedDays,
    totalAttendanceDays,
    assignmentCompletionPercent,
    submittedAssignments,
    totalAssignments,
    averageScorePercent,
    gradedAssignments,
    isEligible,
  };
}

// ==========================================
// 3. Doubt Desk, Batch FAQ & Announcements
// ==========================================

export async function createStudentDoubt(
  studentId: string,
  batchId: string | null,
  input: CreateDoubtInput,
  meta: RequestMeta
) {
  if (!batchId) {
    throw new AppError(400, "No batch assigned to account", "NO_BATCH");
  }

  if (input.moduleId) {
    const mod = await prisma.curriculumModule.findFirst({
      where: { id: input.moduleId, batchId },
      select: { id: true },
    });
    if (!mod) {
      throw new AppError(
        400,
        "Selected week module is not part of your batch",
        "INVALID_MODULE"
      );
    }
  }

  if (input.screenshotObjectKey) {
    const expectedPrefix = `private/doubts/${studentId}/`;
    if (!input.screenshotObjectKey.startsWith(expectedPrefix)) {
      throw new AppError(
        403,
        "Invalid attachment reference",
        "INVALID_ATTACHMENT"
      );
    }
  }

  const ticket = await prisma.$transaction(async (tx) => {
    const created = await tx.doubtTicket.create({
      data: {
        batchId,
        studentId,
        moduleId: input.moduleId ?? null,
        title: input.title,
        description: input.description,
        codeSnippet: input.codeSnippet ?? null,
        screenshotObjectKey: input.screenshotObjectKey ?? null,
        status: DoubtStatus.OPEN,
      },
      select: {
        id: true,
        moduleId: true,
        title: true,
        description: true,
        codeSnippet: true,
        screenshotObjectKey: true,
        status: true,
        mentorReply: true,
        isFaq: true,
        resolvedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await logAuditEvent(
      {
        actorId: studentId,
        actorRole: Role.STUDENT,
        action: "DOUBT_CREATED",
        targetType: "DoubtTicket",
        targetId: created.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return created;
  });

  const portalBase = getPrimaryPortalBaseUrl();
  notifyBatchMentorsAsync(batchId, (mentor) => ({
    subject: `New Student Doubt: ${ticket.title}`,
    textContent: [
      `Hi ${mentor.fullName},`,
      "",
      `A student posted a new doubt ticket: "${ticket.title}".`,
      `Reply in Doubt Desk: ${portalBase}/mentor/doubts`,
    ].join("\n"),
  }));

  return {
    id: ticket.id,
    moduleId: ticket.moduleId,
    title: ticket.title,
    description: ticket.description,
    codeSnippet: ticket.codeSnippet,
    hasScreenshot: Boolean(ticket.screenshotObjectKey),
    status: ticket.status,
    mentorReply: ticket.mentorReply,
    isFaq: ticket.isFaq,
    resolvedAt: ticket.resolvedAt,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
  };
}

export async function getStudentDoubts(studentId: string) {
  const rows = await prisma.doubtTicket.findMany({
    where: { studentId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      moduleId: true,
      title: true,
      description: true,
      codeSnippet: true,
      screenshotObjectKey: true,
      status: true,
      mentorReply: true,
      isFaq: true,
      resolvedAt: true,
      createdAt: true,
      updatedAt: true,
      module: {
        select: { weekNumber: true, title: true },
      },
      repliedBy: {
        select: { fullName: true },
      },
    },
  });

  return rows.map((d) => ({
    id: d.id,
    moduleId: d.moduleId,
    module: d.module,
    title: d.title,
    description: d.description,
    codeSnippet: d.codeSnippet,
    hasScreenshot: Boolean(d.screenshotObjectKey),
    status: d.status,
    mentorReply: d.mentorReply,
    repliedByName: d.repliedBy?.fullName ?? null,
    isFaq: d.isFaq,
    resolvedAt: d.resolvedAt,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  }));
}

export async function getStudentBatchFaqs(batchId: string | null) {
  if (!batchId) return [];

  // Strictly omit studentId, student name, internId, and email
  const rows = await prisma.doubtTicket.findMany({
    where: { batchId, isFaq: true },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      moduleId: true,
      title: true,
      description: true,
      codeSnippet: true,
      screenshotObjectKey: true,
      mentorReply: true,
      resolvedAt: true,
      updatedAt: true,
      module: {
        select: { weekNumber: true, title: true },
      },
      repliedBy: {
        select: { fullName: true },
      },
    },
  });

  return rows.map((f) => ({
    id: f.id,
    moduleId: f.moduleId,
    module: f.module,
    title: f.title,
    description: f.description,
    codeSnippet: f.codeSnippet,
    hasScreenshot: Boolean(f.screenshotObjectKey),
    mentorReply: f.mentorReply,
    repliedByName: f.repliedBy?.fullName ?? null,
    resolvedAt: f.resolvedAt,
    updatedAt: f.updatedAt,
  }));
}

export async function getStaffBatchDoubts(
  batchId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  const rows = await prisma.doubtTicket.findMany({
    where: { batchId },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      moduleId: true,
      title: true,
      description: true,
      codeSnippet: true,
      screenshotObjectKey: true,
      status: true,
      mentorReply: true,
      isFaq: true,
      resolvedAt: true,
      createdAt: true,
      updatedAt: true,
      module: {
        select: { weekNumber: true, title: true },
      },
      student: {
        select: { id: true, internId: true, fullName: true },
      },
      repliedBy: {
        select: { fullName: true },
      },
    },
  });

  return rows.map((d) => ({
    id: d.id,
    moduleId: d.moduleId,
    module: d.module,
    title: d.title,
    description: d.description,
    codeSnippet: d.codeSnippet,
    hasScreenshot: Boolean(d.screenshotObjectKey),
    status: d.status,
    mentorReply: d.mentorReply,
    isFaq: d.isFaq,
    resolvedAt: d.resolvedAt,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
    student: d.student,
    repliedByName: d.repliedBy?.fullName ?? null,
  }));
}

export async function updateStaffDoubt(
  doubtId: string,
  input: UpdateDoubtInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  const existing = await prisma.doubtTicket.findUnique({
    where: { id: doubtId },
    select: {
      id: true,
      batchId: true,
      title: true,
      status: true,
      resolvedAt: true,
      student: {
        select: { email: true, fullName: true },
      },
    },
  });

  if (!existing) {
    throw new AppError(404, "Doubt ticket not found", "NOT_FOUND");
  }

  await assertStaffBatchAccess(existing.batchId, actor, meta);

  const nextStatus = input.status ?? existing.status;
  const resolvedAt =
    nextStatus === DoubtStatus.RESOLVED
      ? existing.resolvedAt ?? new Date()
      : null;

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.doubtTicket.update({
      where: { id: doubtId },
      data: {
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.mentorReply !== undefined
          ? { mentorReply: input.mentorReply, repliedById: actor.id }
          : {}),
        ...(input.isFaq !== undefined ? { isFaq: input.isFaq } : {}),
        resolvedAt,
      },
      select: {
        id: true,
        status: true,
        mentorReply: true,
        isFaq: true,
        resolvedAt: true,
        updatedAt: true,
      },
    });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "DOUBT_UPDATED",
        targetType: "DoubtTicket",
        targetId: doubtId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          status: row.status,
          isFaq: row.isFaq,
        },
      },
      tx
    );

    return row;
  });

  if (
    input.status === DoubtStatus.RESOLVED &&
    existing.status !== DoubtStatus.RESOLVED
  ) {
    sendAlertEmailAsync({
      to: existing.student.email,
      toName: existing.student.fullName,
      subject: `Doubt Resolved: ${existing.title}`,
      textContent: `Hi ${existing.student.fullName},\n\nYour doubt "${existing.title}" has been resolved.${updated.mentorReply ? `\n\nMentor Reply: ${updated.mentorReply}` : ""}`,
    });
  }

  return updated;
}

export async function createBatchAnnouncement(
  batchId: string,
  input: CreateAnnouncementInput,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  if (input.isGlobal && actor.role !== Role.ADMIN) {
    throw new AppError(
      403,
      "Only administrators can post global announcements across all batches",
      "FORBIDDEN"
    );
  }

  if (!input.isGlobal) {
    await assertStaffBatchAccess(batchId, actor, meta);
  }

  const targetBatchId = input.isGlobal ? null : batchId;

  const announcement = await prisma.$transaction(async (tx) => {
    const created = await tx.announcement.create({
      data: {
        batchId: targetBatchId,
        authorId: actor.id,
        title: input.title,
        body: input.body,
        isPinned: input.isPinned ?? false,
      },
      select: {
        id: true,
        batchId: true,
        title: true,
        body: true,
        isPinned: true,
        createdAt: true,
        author: {
          select: { fullName: true, role: true },
        },
      },
    });

    await logAuditEvent(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: "ANNOUNCEMENT_CREATED",
        targetType: "Announcement",
        targetId: created.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          batchId: targetBatchId,
          isPinned: created.isPinned,
        },
      },
      tx
    );

    return created;
  });

  if (announcement.isPinned) {
    const recipients = await prisma.user.findMany({
      where: {
        role: Role.STUDENT,
        isActive: true,
        ...(targetBatchId ? { batchId: targetBatchId } : {}),
      },
      select: { email: true, fullName: true },
    });

    for (const student of recipients) {
      sendAlertEmailAsync({
        to: student.email,
        toName: student.fullName,
        subject: `[Pinned Announcement] ${announcement.title}`,
        textContent: `Hi ${student.fullName},\n\n${announcement.title}\n\n${announcement.body}`,
      });
    }
  }

  return announcement;
}

export async function getStaffBatchAnnouncements(
  batchId: string,
  actor: { id: string; role: Role },
  meta: RequestMeta
) {
  await assertStaffBatchAccess(batchId, actor, meta);

  return prisma.announcement.findMany({
    where: { OR: [{ batchId }, { batchId: null }] },
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      batchId: true,
      title: true,
      body: true,
      isPinned: true,
      createdAt: true,
      author: {
        select: { fullName: true, role: true },
      },
    },
  });
}

export async function getStudentAnnouncements(batchId: string | null) {
  const where: Prisma.AnnouncementWhereInput = batchId
    ? { OR: [{ batchId }, { batchId: null }] }
    : { batchId: null };

  return prisma.announcement.findMany({
    where,
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
    take: 25,
    select: {
      id: true,
      batchId: true,
      title: true,
      body: true,
      isPinned: true,
      createdAt: true,
      author: {
        select: { fullName: true, role: true },
      },
    },
  });
}
