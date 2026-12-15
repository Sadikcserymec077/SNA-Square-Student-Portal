import { env } from "../config/env";
import { logger } from "../config/logger";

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

export type LiveClassEmailTrigger = "SCHEDULED" | "STARTING_SOON" | "LIVE_NOW";

export interface LiveClassEmailPayload {
  to: string;
  recipientName: string;
  trigger: LiveClassEmailTrigger;
  sessionTitle: string;
  batchName: string;
  scheduledAt: Date;
  durationMinutes: number;
  meetingUrl: string;
  mentorName?: string | null;
  portalUrl: string;
}

function formatIstDateTimeForEmail(date: Date): string {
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
 * about to start, or marked live now.
 */
export function sendLiveClassEmail(payload: LiveClassEmailPayload): void {
  const firstName =
    payload.recipientName.trim().split(/\s+/)[0] || payload.recipientName;
  const formattedTime = formatIstDateTimeForEmail(payload.scheduledAt);

  const subjectByTrigger: Record<LiveClassEmailTrigger, string> = {
    SCHEDULED: `Live Class Scheduled: ${payload.sessionTitle}`,
    STARTING_SOON: `Class Starting Soon: ${payload.sessionTitle}`,
    LIVE_NOW: `Live Class Starting Now: ${payload.sessionTitle}`,
  };

  const headlineByTrigger: Record<LiveClassEmailTrigger, string> = {
    SCHEDULED: "A new live class has been scheduled for your cohort:",
    STARTING_SOON:
      "Reminder — your live class is going to start soon. Please join on time:",
    LIVE_NOW:
      "Your live class is starting now! Click the meeting link below to join:",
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
    `Join Link: ${payload.meetingUrl}`,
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
