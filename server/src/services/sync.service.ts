import crypto from "crypto";
import { LiveSessionStatus, Role } from "@prisma/client";
import { prisma } from "../config/prisma";

export type SyncDomain =
  | "batches"
  | "liveSessions"
  | "curriculum"
  | "assignments"
  | "announcements"
  | "attendance"
  | "doubts"
  | "checklist"
  | "capstone";

export interface SyncHighlightSession {
  id: string;
  title: string;
  batchCode: string;
  scheduledAt: string;
  durationMinutes: number;
  meetingUrl: string;
  status: LiveSessionStatus;
  mentorName: string | null;
}

export interface SyncUpdateItem {
  id: string;
  domain: SyncDomain;
  title: string;
  detail: string;
  at: string;
  href: string;
}

export interface LiveSyncPulseResult {
  revision: string;
  serverTime: string;
  domains: Record<SyncDomain, string>;
  liveClassHighlight: SyncHighlightSession | null;
  recentUpdates: SyncUpdateItem[];
}

function versionStamp(
  count: number,
  ...dates: Array<Date | null | undefined>
): string {
  const maxTs = dates.reduce((max, d) => {
    const t = d ? d.getTime() : 0;
    return t > max ? t : max;
  }, 0);
  return `${count}:${maxTs}`;
}

function buildIstTimeLabel(date: Date): string {
  return (
    new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(date) + " IST"
  );
}

export async function getLiveSyncPulse(actor: {
  id: string;
  role: Role;
  batchId: string | null;
}): Promise<LiveSyncPulseResult> {
  if (actor.role === Role.STUDENT) {
    return getStudentSyncPulse(actor.id, actor.batchId);
  }

  let scopedBatchIds: string[] | null = null;
  if (actor.role === Role.MENTOR) {
    const assignments = await prisma.batchMentor.findMany({
      where: { mentorId: actor.id },
      select: { batchId: true },
    });
    scopedBatchIds = assignments.map((a) => a.batchId);
  }

  return getStaffSyncPulse(actor.role, scopedBatchIds);
}

async function getStudentSyncPulse(
  userId: string,
  batchId: string | null
): Promise<LiveSyncPulseResult> {
  const emptyDomains: Record<SyncDomain, string> = {
    batches: "0:0",
    liveSessions: "0:0",
    curriculum: "0:0",
    assignments: "0:0",
    announcements: "0:0",
    attendance: "0:0",
    doubts: "0:0",
    checklist: "0:0",
    capstone: "0:0",
  };

  if (!batchId) {
    const revision = crypto
      .createHash("sha256")
      .update(JSON.stringify(emptyDomains))
      .digest("hex")
      .slice(0, 16);

    return {
      revision,
      serverTime: new Date().toISOString(),
      domains: emptyDomains,
      liveClassHighlight: null,
      recentUpdates: [],
    };
  }

  const now = new Date();
  const activeCutoff = new Date(now.getTime() - 120 * 60 * 1000);

  const [
    liveSessionAgg,
    moduleAgg,
    lessonAgg,
    assignmentAgg,
    submissionAgg,
    announcementAgg,
    attendanceAgg,
    leaveAgg,
    doubtAgg,
    faqAgg,
    checklistAgg,
    practicalAgg,
    vivaAgg,
    squadAgg,
    certAgg,
    highlightSessions,
    latestAnnouncement,
    latestGradedSub,
    latestResolvedDoubt,
  ] = await Promise.all([
    prisma.liveSession.aggregate({
      where: { batchId, status: { not: LiveSessionStatus.CANCELLED } },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.curriculumModule.aggregate({
      where: { batchId, isPublished: true },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.lesson.aggregate({
      where: { module: { batchId, isPublished: true }, isPublished: true },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.assignment.aggregate({
      where: { batchId, isPublished: true },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.submission.aggregate({
      where: { studentId: userId },
      _count: { _all: true },
      _max: { lastUpdatedAt: true, gradedAt: true },
    }),
    prisma.announcement.aggregate({
      where: { OR: [{ batchId }, { batchId: null }] },
      _count: { _all: true },
      _max: { createdAt: true },
    }),
    prisma.attendanceRecord.aggregate({
      where: { studentId: userId, batchId },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.leaveRequest.aggregate({
      where: { studentId: userId, batchId },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.doubtTicket.aggregate({
      where: { studentId: userId, batchId },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.doubtTicket.aggregate({
      where: { batchId, isFaq: true },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.studentChecklistProgress.aggregate({
      where: { userId },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.practicalTest.aggregate({
      where: { batchId, isPublished: true },
      _count: { _all: true },
      _max: { createdAt: true },
    }),
    prisma.vivaSlot.aggregate({
      where: { batchId },
      _count: { _all: true },
      _max: { bookedAt: true, createdAt: true },
    }),
    prisma.projectSquad.aggregate({
      where: { batchId, members: { some: { studentId: userId } } },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.certificateRecord.aggregate({
      where: { studentId: userId, batchId },
      _count: { _all: true },
      _max: { issuedAt: true, revokedAt: true },
    }),
    prisma.liveSession.findMany({
      where: {
        batchId,
        OR: [
          { status: LiveSessionStatus.LIVE },
          {
            status: LiveSessionStatus.SCHEDULED,
            scheduledAt: { gte: activeCutoff },
          },
        ],
      },
      orderBy: [{ scheduledAt: "asc" }],
      take: 5,
      select: {
        id: true,
        title: true,
        scheduledAt: true,
        durationMinutes: true,
        meetingUrl: true,
        status: true,
        updatedAt: true,
        batch: { select: { code: true } },
        mentor: { select: { fullName: true } },
      },
    }),
    prisma.announcement.findFirst({
      where: { OR: [{ batchId }, { batchId: null }] },
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, createdAt: true },
    }),
    prisma.submission.findFirst({
      where: { studentId: userId, gradedAt: { not: null } },
      orderBy: { gradedAt: "desc" },
      select: {
        id: true,
        gradedAt: true,
        assignment: { select: { title: true } },
      },
    }),
    prisma.doubtTicket.findFirst({
      where: { studentId: userId, batchId, mentorReply: { not: null } },
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, updatedAt: true },
    }),
  ]);

  const domains: Record<SyncDomain, string> = {
    batches: "1:0",
    liveSessions: versionStamp(
      liveSessionAgg._count._all,
      liveSessionAgg._max.updatedAt
    ),
    curriculum: versionStamp(
      moduleAgg._count._all + lessonAgg._count._all,
      moduleAgg._max.updatedAt,
      lessonAgg._max.updatedAt
    ),
    assignments: versionStamp(
      assignmentAgg._count._all + submissionAgg._count._all,
      assignmentAgg._max.updatedAt,
      submissionAgg._max.lastUpdatedAt,
      submissionAgg._max.gradedAt
    ),
    announcements: versionStamp(
      announcementAgg._count._all,
      announcementAgg._max.createdAt
    ),
    attendance: versionStamp(
      attendanceAgg._count._all + leaveAgg._count._all,
      attendanceAgg._max.updatedAt,
      leaveAgg._max.updatedAt
    ),
    doubts: versionStamp(
      doubtAgg._count._all + faqAgg._count._all,
      doubtAgg._max.updatedAt,
      faqAgg._max.updatedAt
    ),
    checklist: versionStamp(
      checklistAgg._count._all,
      checklistAgg._max.updatedAt
    ),
    capstone: versionStamp(
      practicalAgg._count._all +
        vivaAgg._count._all +
        squadAgg._count._all +
        certAgg._count._all,
      practicalAgg._max.createdAt,
      vivaAgg._max.bookedAt,
      vivaAgg._max.createdAt,
      squadAgg._max.updatedAt,
      certAgg._max.issuedAt,
      certAgg._max.revokedAt
    ),
  };

  const livePriority =
    highlightSessions.find((s) => s.status === LiveSessionStatus.LIVE) ??
    highlightSessions[0] ??
    null;

  const liveClassHighlight: SyncHighlightSession | null = livePriority
    ? {
        id: livePriority.id,
        title: livePriority.title,
        batchCode: livePriority.batch.code,
        scheduledAt: livePriority.scheduledAt.toISOString(),
        durationMinutes: livePriority.durationMinutes,
        meetingUrl: livePriority.meetingUrl,
        status: livePriority.status,
        mentorName: livePriority.mentor?.fullName ?? null,
      }
    : null;

  const recentUpdates: SyncUpdateItem[] = [];
  if (livePriority) {
    recentUpdates.push({
      id: `live-${livePriority.id}`,
      domain: "liveSessions",
      title:
        livePriority.status === LiveSessionStatus.LIVE
          ? `Live Now: ${livePriority.title}`
          : `Live Class: ${livePriority.title}`,
      detail: buildIstTimeLabel(livePriority.scheduledAt),
      at: livePriority.updatedAt.toISOString(),
      href: "/student",
    });
  }
  if (latestAnnouncement) {
    recentUpdates.push({
      id: `ann-${latestAnnouncement.id}`,
      domain: "announcements",
      title: latestAnnouncement.title,
      detail: "Cohort announcement",
      at: latestAnnouncement.createdAt.toISOString(),
      href: "/student",
    });
  }
  if (latestGradedSub?.gradedAt) {
    recentUpdates.push({
      id: `grade-${latestGradedSub.id}`,
      domain: "assignments",
      title: `Feedback ready: ${latestGradedSub.assignment.title}`,
      detail: "Assignment review",
      at: latestGradedSub.gradedAt.toISOString(),
      href: "/student/gradebook",
    });
  }
  if (latestResolvedDoubt) {
    recentUpdates.push({
      id: `doubt-${latestResolvedDoubt.id}`,
      domain: "doubts",
      title: `Mentor reply: ${latestResolvedDoubt.title}`,
      detail: "Doubt desk",
      at: latestResolvedDoubt.updatedAt.toISOString(),
      href: "/student/doubts",
    });
  }

  recentUpdates.sort((a, b) => b.at.localeCompare(a.at));

  const revision = crypto
    .createHash("sha256")
    .update(JSON.stringify(domains))
    .digest("hex")
    .slice(0, 16);

  return {
    revision,
    serverTime: new Date().toISOString(),
    domains,
    liveClassHighlight,
    recentUpdates: recentUpdates.slice(0, 5),
  };
}

async function getStaffSyncPulse(
  role: Role,
  scopedBatchIds: string[] | null
): Promise<LiveSyncPulseResult> {
  const emptyDomains: Record<SyncDomain, string> = {
    batches: "0:0",
    liveSessions: "0:0",
    curriculum: "0:0",
    assignments: "0:0",
    announcements: "0:0",
    attendance: "0:0",
    doubts: "0:0",
    checklist: "0:0",
    capstone: "0:0",
  };

  if (scopedBatchIds && scopedBatchIds.length === 0) {
    const revision = crypto
      .createHash("sha256")
      .update(JSON.stringify(emptyDomains))
      .digest("hex")
      .slice(0, 16);

    return {
      revision,
      serverTime: new Date().toISOString(),
      domains: emptyDomains,
      liveClassHighlight: null,
      recentUpdates: [],
    };
  }

  const batchFilter = scopedBatchIds ? { id: { in: scopedBatchIds } } : {};
  const batchIdFilter = scopedBatchIds
    ? { batchId: { in: scopedBatchIds } }
    : {};
  const moduleBatchFilter = scopedBatchIds
    ? { module: { batchId: { in: scopedBatchIds } } }
    : {};
  const assignmentBatchFilter = scopedBatchIds
    ? { assignment: { batchId: { in: scopedBatchIds } } }
    : {};
  const userBatchFilter = scopedBatchIds
    ? { user: { batchId: { in: scopedBatchIds } } }
    : {};

  const now = new Date();
  const activeCutoff = new Date(now.getTime() - 120 * 60 * 1000);
  const curriculumRoute =
    role === Role.ADMIN ? "/admin/curriculum" : "/mentor/curriculum";
  const assignmentsRoute =
    role === Role.ADMIN ? "/admin/assignments" : "/mentor/assignments";
  const doubtsRoute = role === Role.ADMIN ? "/admin/doubts" : "/mentor/doubts";

  const [
    batchAgg,
    liveSessionAgg,
    moduleAgg,
    lessonAgg,
    assignmentAgg,
    submissionAgg,
    announcementAgg,
    attendanceAgg,
    leaveAgg,
    doubtAgg,
    checklistAgg,
    practicalAgg,
    vivaAgg,
    squadAgg,
    certAgg,
    highlightSessions,
    latestSubmission,
    latestOpenDoubt,
  ] = await Promise.all([
    prisma.batch.aggregate({
      where: batchFilter,
      _count: { _all: true },
      _max: { createdAt: true },
    }),
    prisma.liveSession.aggregate({
      where: { ...batchIdFilter, status: { not: LiveSessionStatus.CANCELLED } },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.curriculumModule.aggregate({
      where: batchIdFilter,
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.lesson.aggregate({
      where: moduleBatchFilter,
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.assignment.aggregate({
      where: batchIdFilter,
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.submission.aggregate({
      where: assignmentBatchFilter,
      _count: { _all: true },
      _max: { lastUpdatedAt: true, gradedAt: true },
    }),
    prisma.announcement.aggregate({
      where: scopedBatchIds
        ? { OR: [{ batchId: { in: scopedBatchIds } }, { batchId: null }] }
        : {},
      _count: { _all: true },
      _max: { createdAt: true },
    }),
    prisma.attendanceRecord.aggregate({
      where: batchIdFilter,
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.leaveRequest.aggregate({
      where: batchIdFilter,
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.doubtTicket.aggregate({
      where: batchIdFilter,
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.studentChecklistProgress.aggregate({
      where: userBatchFilter,
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.practicalTest.aggregate({
      where: batchIdFilter,
      _count: { _all: true },
      _max: { createdAt: true },
    }),
    prisma.vivaSlot.aggregate({
      where: batchIdFilter,
      _count: { _all: true },
      _max: { bookedAt: true, createdAt: true },
    }),
    prisma.projectSquad.aggregate({
      where: batchIdFilter,
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.certificateRecord.aggregate({
      where: batchIdFilter,
      _count: { _all: true },
      _max: { issuedAt: true, revokedAt: true },
    }),
    prisma.liveSession.findMany({
      where: {
        ...batchIdFilter,
        OR: [
          { status: LiveSessionStatus.LIVE },
          {
            status: LiveSessionStatus.SCHEDULED,
            scheduledAt: { gte: activeCutoff },
          },
        ],
      },
      orderBy: [{ scheduledAt: "asc" }],
      take: 5,
      select: {
        id: true,
        title: true,
        scheduledAt: true,
        durationMinutes: true,
        meetingUrl: true,
        status: true,
        updatedAt: true,
        batch: { select: { code: true } },
        mentor: { select: { fullName: true } },
      },
    }),
    prisma.submission.findFirst({
      where: assignmentBatchFilter,
      orderBy: { lastUpdatedAt: "desc" },
      select: {
        id: true,
        lastUpdatedAt: true,
        assignment: { select: { title: true } },
      },
    }),
    prisma.doubtTicket.findFirst({
      where: batchIdFilter,
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, status: true, updatedAt: true },
    }),
  ]);

  const domains: Record<SyncDomain, string> = {
    batches: versionStamp(batchAgg._count._all, batchAgg._max.createdAt),
    liveSessions: versionStamp(
      liveSessionAgg._count._all,
      liveSessionAgg._max.updatedAt
    ),
    curriculum: versionStamp(
      moduleAgg._count._all + lessonAgg._count._all,
      moduleAgg._max.updatedAt,
      lessonAgg._max.updatedAt
    ),
    assignments: versionStamp(
      assignmentAgg._count._all + submissionAgg._count._all,
      assignmentAgg._max.updatedAt,
      submissionAgg._max.lastUpdatedAt,
      submissionAgg._max.gradedAt
    ),
    announcements: versionStamp(
      announcementAgg._count._all,
      announcementAgg._max.createdAt
    ),
    attendance: versionStamp(
      attendanceAgg._count._all + leaveAgg._count._all,
      attendanceAgg._max.updatedAt,
      leaveAgg._max.updatedAt
    ),
    doubts: versionStamp(doubtAgg._count._all, doubtAgg._max.updatedAt),
    checklist: versionStamp(
      checklistAgg._count._all,
      checklistAgg._max.updatedAt
    ),
    capstone: versionStamp(
      practicalAgg._count._all +
        vivaAgg._count._all +
        squadAgg._count._all +
        certAgg._count._all,
      practicalAgg._max.createdAt,
      vivaAgg._max.bookedAt,
      vivaAgg._max.createdAt,
      squadAgg._max.updatedAt,
      certAgg._max.issuedAt,
      certAgg._max.revokedAt
    ),
  };

  const livePriority =
    highlightSessions.find((s) => s.status === LiveSessionStatus.LIVE) ??
    highlightSessions[0] ??
    null;

  const liveClassHighlight: SyncHighlightSession | null = livePriority
    ? {
        id: livePriority.id,
        title: livePriority.title,
        batchCode: livePriority.batch.code,
        scheduledAt: livePriority.scheduledAt.toISOString(),
        durationMinutes: livePriority.durationMinutes,
        meetingUrl: livePriority.meetingUrl,
        status: livePriority.status,
        mentorName: livePriority.mentor?.fullName ?? null,
      }
    : null;

  const recentUpdates: SyncUpdateItem[] = [];
  if (livePriority) {
    recentUpdates.push({
      id: `live-${livePriority.id}`,
      domain: "liveSessions",
      title:
        livePriority.status === LiveSessionStatus.LIVE
          ? `Live Now: ${livePriority.title}`
          : `Scheduled Class: ${livePriority.title}`,
      detail: `${livePriority.batch.code} • ${buildIstTimeLabel(livePriority.scheduledAt)}`,
      at: livePriority.updatedAt.toISOString(),
      href: curriculumRoute,
    });
  }
  if (latestSubmission) {
    recentUpdates.push({
      id: `sub-${latestSubmission.id}`,
      domain: "assignments",
      title: `Submission activity: ${latestSubmission.assignment.title}`,
      detail: "Assignments",
      at: latestSubmission.lastUpdatedAt.toISOString(),
      href: assignmentsRoute,
    });
  }
  if (latestOpenDoubt) {
    recentUpdates.push({
      id: `doubt-${latestOpenDoubt.id}`,
      domain: "doubts",
      title: `Doubt ticket: ${latestOpenDoubt.title}`,
      detail: `Status: ${latestOpenDoubt.status}`,
      at: latestOpenDoubt.updatedAt.toISOString(),
      href: doubtsRoute,
    });
  }

  recentUpdates.sort((a, b) => b.at.localeCompare(a.at));

  const revision = crypto
    .createHash("sha256")
    .update(JSON.stringify(domains))
    .digest("hex")
    .slice(0, 16);

  return {
    revision,
    serverTime: new Date().toISOString(),
    domains,
    liveClassHighlight,
    recentUpdates: recentUpdates.slice(0, 5),
  };
}
