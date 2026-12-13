export type SafeVideoResult =
  | { type: "embed"; embedUrl: string }
  | { type: "external"; externalUrl: string };

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{6,20}$/;
const DRIVE_ID_REGEX = /^[A-Za-z0-9_-]{10,80}$/;

export function getSafeVideoEmbed(
  rawUrl: string | null | undefined
): SafeVideoResult | null {
  if (!rawUrl) return null;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") {
    return null;
  }

  const host = parsed.hostname.toLowerCase();

  // YouTube short link: https://youtu.be/<id>
  if (host === "youtu.be") {
    const id = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
    if (YOUTUBE_ID_REGEX.test(id)) {
      return {
        type: "embed",
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
      };
    }
  }

  // Standard YouTube links: youtube.com/watch?v=<id>, /embed/<id>, /live/<id>
  if (
    host === "youtube.com" ||
    host === "www.youtube.com" ||
    host === "m.youtube.com"
  ) {
    let id = parsed.searchParams.get("v") ?? "";
    if (!id) {
      const segments = parsed.pathname.split("/").filter(Boolean);
      if (
        (segments[0] === "embed" || segments[0] === "live") &&
        segments[1]
      ) {
        id = segments[1];
      }
    }
    if (YOUTUBE_ID_REGEX.test(id)) {
      return {
        type: "embed",
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
      };
    }
  }

  // Google Drive file preview: https://drive.google.com/file/d/<id>/view
  if (host === "drive.google.com") {
    const match = parsed.pathname.match(/^\/file\/d\/([^/]+)/);
    const id = match?.[1] ?? "";
    if (DRIVE_ID_REGEX.test(id)) {
      return {
        type: "embed",
        embedUrl: `https://drive.google.com/file/d/${id}/preview`,
      };
    }
  }

  return {
    type: "external",
    externalUrl: parsed.toString(),
  };
}

export function formatIstDateTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "—";

  const datePart = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);

  const timePart = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);

  return `${datePart} • ${timePart} IST`;
}

export function toIstDatetimeLocalValue(isoDate?: string): string {
  const date = isoDate ? new Date(isoDate) : new Date(Date.now() + 3600_000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }
  const hour = map.hour === "24" ? "00" : map.hour;
  return `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}`;
}

export function istDatetimeLocalToIso(localValue: string): string {
  return new Date(`${localValue}:00+05:30`).toISOString();
}

export function formatRelativeCountdown(isoDate: string): string {
  const target = new Date(isoDate).getTime();
  if (Number.isNaN(target)) return "";

  const diffMs = target - Date.now();
  if (diffMs <= 0) {
    return "Past due";
  }

  const totalMinutes = Math.floor(diffMs / 60_000);
  if (totalMinutes < 60) {
    return `Due in ${Math.max(1, totalMinutes)} min${totalMinutes === 1 ? "" : "s"}`;
  }

  const totalHours = Math.floor(totalMinutes / 60);
  if (totalHours < 48) {
    return `Due in ${totalHours} hour${totalHours === 1 ? "" : "s"}`;
  }

  const totalDays = Math.ceil(totalHours / 24);
  return `Due in ${totalDays} day${totalDays === 1 ? "" : "s"}`;
}
