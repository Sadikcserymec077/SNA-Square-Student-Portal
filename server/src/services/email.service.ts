import { Role } from "@prisma/client";
import { env } from "../config/env";
import { logger } from "../config/logger";
import { prisma } from "../config/prisma";

export interface AlertEmailPayload {
  to: string;
  toName?: string;
  subject: string;
  textContent: string;
}

export interface StudentWelcomeEmailPayload {
  to: string;
  fullName: string;
  internId: string;
  temporaryPassword: string;
  loginUrl: string;
}

export type WelcomeEmailStatus = "QUEUED" | "LOGGED_ONLY";

export type LiveClassEmailTrigger =
  | "SCHEDULED"
  | "STARTING_SOON"
  | "LIVE_NOW"
  | "RECORDING_READY";

export interface LiveClassEmailPayload {
  to: string;
  recipientName: string;
  trigger: LiveClassEmailTrigger;
  sessionTitle: string;
  batchName: string;
  scheduledAt: Date;
  durationMinutes: number;
  meetingUrl: string;
  recordingUrl?: string | null;
  mentorName?: string | null;
  portalUrl: string;
}

export function formatIstDateTimeForEmail(date: Date): string {
  return (
    new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(date) + " IST"
  );
}

/**
 * Queues a non-blocking email notification when a live class is scheduled,
 * about to start, marked live now, or has a recording uploaded.
 */
export function sendLiveClassEmail(payload: LiveClassEmailPayload): void {
  const firstName =
    payload.recipientName.trim().split(/\s+/)[0] || payload.recipientName;
  const formattedTime = formatIstDateTimeForEmail(payload.scheduledAt);

  const subjectByTrigger: Record<LiveClassEmailTrigger, string> = {
    SCHEDULED: `Live Class Scheduled: ${payload.sessionTitle}`,
    STARTING_SOON: `Class Starting Soon: ${payload.sessionTitle}`,
    LIVE_NOW: `Live Class Starting Now: ${payload.sessionTitle}`,
    RECORDING_READY: `Class Recording Ready: ${payload.sessionTitle}`,
  };

  const headlineByTrigger: Record<LiveClassEmailTrigger, string> = {
    SCHEDULED: "A new live class has been scheduled for your cohort:",
    STARTING_SOON:
      "Reminder — your live class is going to start soon. Please join on time:",
    LIVE_NOW:
      "Your live class is starting now! Click the meeting link below to join:",
    RECORDING_READY:
      "The class recording for your recent live session is now available:",
  };

  const lines = [
    `Hi ${firstName},`,
    "",
    headlineByTrigger[payload.trigger],
    "",
    `Session: ${payload.sessionTitle}`,
    `Cohort: ${payload.batchName}`,
    `Schedule: ${formattedTime} (${payload.durationMinutes} mins)`,
    ...(payload.mentorName ? [`Mentor: ${payload.mentorName}`] : []),
    ...(payload.trigger === "RECORDING_READY" && payload.recordingUrl
      ? [`Recording Link: ${payload.recordingUrl}`]
      : [`Join Link: ${payload.meetingUrl}`]),
    `Student Portal: ${payload.portalUrl}`,
    "",
    "Warm regards,",
    "SNA Square Learning & Development Team",
    "Bengaluru, India",
  ];

  sendAlertEmailAsync({
    to: payload.to,
    toName: payload.recipientName,
    subject: subjectByTrigger[payload.trigger],
    textContent: lines.join("\n"),
  });
}

/**
 * Sends a non-blocking alert email via Brevo API when BREVO_API_KEY is configured,
 * or falls back cleanly to structured server logging in local/unconfigured environments.
 */
export function sendAlertEmailAsync(payload: AlertEmailPayload): void {
  void deliverEmail(payload);
}

/**
 * Queues a student welcome email containing their Intern ID, login link,
 * temporary password, and first-login password change reminder.
 */
export function sendStudentWelcomeEmail(
  payload: StudentWelcomeEmailPayload
): WelcomeEmailStatus {
  const firstName = payload.fullName.trim().split(/\s+/)[0] || payload.fullName;

  sendAlertEmailAsync({
    to: payload.to,
    toName: payload.fullName,
    subject: `Welcome to SNA Square Learning & Development — Portal Access (${payload.internId})`,
    textContent: [
      `Hi ${firstName},`,
      "",
      "Welcome to the SNA Square Learning & Development Internship Program!",
      "Your intern portal account is ready. Use the details below to sign in:",
      "",
      `Portal Login: ${payload.loginUrl}`,
      `Intern ID: ${payload.internId}`,
      `Email: ${payload.to}`,
      `Temporary Password: ${payload.temporaryPassword}`,
      "",
      "For your security, you will be asked to set a new personal password on your first login.",
      "Once signed in, complete your profile onboarding and review your Day-0 setup checklist.",
      "",
      "Warm regards,",
      "SNA Square Learning & Development Team",
      "Bengaluru, India",
    ].join("\n"),
  });

  return env.BREVO_API_KEY ? "QUEUED" : "LOGGED_ONLY";
}

export function getPrimaryPortalBaseUrl(): string {
  return env.CLIENT_ORIGIN[0] ?? "http://localhost:5173";
}

/**
 * Non-blocking helper to notify all active students in a batch.
 */
export function notifyBatchStudentsAsync(
  batchId: string,
  buildEmail: (student: { email: string; fullName: string }) => {
    subject: string;
    textContent: string;
  }
): void {
  void (async () => {
    try {
      const students = await prisma.user.findMany({
        where: { role: Role.STUDENT, isActive: true, batchId },
        select: { email: true, fullName: true },
      });
      for (const student of students) {
        const msg = buildEmail(student);
        sendAlertEmailAsync({
          to: student.email,
          toName: student.fullName,
          subject: msg.subject,
          textContent: msg.textContent,
        });
      }
    } catch (err) {
      logger.warn({ err, batchId }, "Failed to notify batch students");
    }
  })();
}

/**
 * Non-blocking helper to notify all active mentors assigned to a batch.
 */
export function notifyBatchMentorsAsync(
  batchId: string,
  buildEmail: (mentor: { email: string; fullName: string }) => {
    subject: string;
    textContent: string;
  }
): void {
  void (async () => {
    try {
      const assignments = await prisma.batchMentor.findMany({
        where: { batchId, mentor: { isActive: true } },
        select: { mentor: { select: { email: true, fullName: true } } },
      });
      for (const row of assignments) {
        const msg = buildEmail(row.mentor);
        sendAlertEmailAsync({
          to: row.mentor.email,
          toName: row.mentor.fullName,
          subject: msg.subject,
          textContent: msg.textContent,
        });
      }
    } catch (err) {
      logger.warn({ err, batchId }, "Failed to notify batch mentors");
    }
  })();
}

async function deliverEmail(payload: AlertEmailPayload): Promise<void> {
  if (!env.BREVO_API_KEY) {
    logger.info(
      {
        emailFallback: true,
        to: payload.to,
        subject: payload.subject,
        preview: payload.textContent.slice(0, 160),
      },
      "Email alert logged (BREVO_API_KEY not configured)"
    );
    return;
  }

  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "api-key": env.BREVO_API_KEY,
      },
      body: JSON.stringify({
        sender: {
          name: "SNA Square Internship Portal",
          email: env.EMAIL_FROM,
        },
        to: [
          {
            email: payload.to,
            ...(payload.toName ? { name: payload.toName } : {}),
          },
        ],
        subject: payload.subject,
        textContent: payload.textContent,
      }),
    });

    if (!response.ok) {
      logger.warn(
        { status: response.status, to: payload.to, subject: payload.subject },
        "Brevo email delivery returned non-OK status"
      );
    }
  } catch (err) {
    logger.warn(
      { err, to: payload.to, subject: payload.subject },
      "Failed to deliver alert email via Brevo"
    );
  }
}
