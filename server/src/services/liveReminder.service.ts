import { LiveSessionStatus, Role } from "@prisma/client";
import { env } from "../config/env";
import { logger } from "../config/logger";
import { prisma } from "../config/prisma";
import {
  LiveClassEmailTrigger,
  sendLiveClassEmail,
} from "./email.service";

const REMINDER_LEAD_MS = 20 * 60 * 1000;
const REMINDER_GRACE_PAST_MS = 2 * 60 * 1000;
const SCHEDULER_INTERVAL_MS = 60 * 1000;

export async function notifyBatchLiveSession(
  sessionId: string,
  trigger: LiveClassEmailTrigger
): Promise<void> {
  try {
    const session = await prisma.liveSession.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        batchId: true,
        title: true,
        scheduledAt: true,
        durationMinutes: true,
        meetingUrl: true,
        recordingUrl: true,
        status: true,
        batch: {
          select: {
            code: true,
            name: true,
          },
        },
        mentor: {
          select: {
            id: true,
            email: true,
            fullName: true,
            isActive: true,
          },
        },
      },
    });

    if (!session || session.status === LiveSessionStatus.CANCELLED) {
      return;
    }

    const students = await prisma.user.findMany({
      where: {
        role: Role.STUDENT,
        isActive: true,
        batchId: session.batchId,
      },
      select: {
        email: true,
        fullName: true,
      },
    });

    const portalBase = env.CLIENT_ORIGIN[0] ?? "http://localhost:5173";
    const batchLabel = `${session.batch.name} (${session.batch.code})`;

    for (const student of students) {
      sendLiveClassEmail({
        to: student.email,
        recipientName: student.fullName,
        trigger,
        sessionTitle: session.title,
        batchName: batchLabel,
        scheduledAt: session.scheduledAt,
        durationMinutes: session.durationMinutes,
        meetingUrl: session.meetingUrl,
        recordingUrl: session.recordingUrl,
        mentorName: session.mentor?.fullName ?? null,
        portalUrl: `${portalBase}/student`,
      });
    }

    if (
      trigger === "STARTING_SOON" &&
      session.mentor &&
      session.mentor.isActive
    ) {
      sendLiveClassEmail({
        to: session.mentor.email,
        recipientName: session.mentor.fullName,
        trigger,
        sessionTitle: session.title,
        batchName: batchLabel,
        scheduledAt: session.scheduledAt,
        durationMinutes: session.durationMinutes,
        meetingUrl: session.meetingUrl,
        mentorName: session.mentor.fullName,
        portalUrl: `${portalBase}/mentor/curriculum`,
      });
    }
  } catch (err) {
    logger.warn(
      { err, sessionId, trigger },
      "Failed to queue live class email notifications"
    );
  }
}

export async function processUpcomingLiveSessionReminders(): Promise<void> {
  const now = Date.now();
  const windowStart = new Date(now - REMINDER_GRACE_PAST_MS);
  const windowEnd = new Date(now + REMINDER_LEAD_MS);

  try {
    const dueSessions = await prisma.liveSession.findMany({
      where: {
        status: LiveSessionStatus.SCHEDULED,
        reminderSentAt: null,
        scheduledAt: {
          gte: windowStart,
          lte: windowEnd,
        },
      },
      select: { id: true },
    });

    for (const candidate of dueSessions) {
      const claim = await prisma.liveSession.updateMany({
        where: {
          id: candidate.id,
          reminderSentAt: null,
          status: LiveSessionStatus.SCHEDULED,
        },
        data: {
          reminderSentAt: new Date(),
        },
      });

      if (claim.count === 1) {
        await notifyBatchLiveSession(candidate.id, "STARTING_SOON");
      }
    }
  } catch (err) {
    logger.warn({ err }, "Live class reminder sweep failed");
  }
}

export function startLiveClassReminderScheduler(): () => void {
  if (env.NODE_ENV === "test") {
    return () => undefined;
  }

  void processUpcomingLiveSessionReminders();

  const timer = setInterval(() => {
    void processUpcomingLiveSessionReminders();
  }, SCHEDULER_INTERVAL_MS);

  timer.unref();

  return () => {
    clearInterval(timer);
  };
}
