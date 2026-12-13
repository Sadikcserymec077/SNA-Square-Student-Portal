import { z } from "zod";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "[::1]",
]);

function isPrivateOrLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (BLOCKED_HOSTNAMES.has(lower)) return true;
  if (lower.endsWith(".local") || lower.endsWith(".internal")) return true;

  // Reject IPv4 private / link-local / loopback ranges
  if (/^127\./.test(lower)) return true;
  if (/^10\./.test(lower)) return true;
  if (/^192\.168\./.test(lower)) return true;
  if (/^169\.254\./.test(lower)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(lower)) return true;

  return false;
}

export function isSafeHttpsUrl(value: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") {
    return false;
  }

  if (!parsed.hostname || isPrivateOrLocalHostname(parsed.hostname)) {
    return false;
  }

  return true;
}

export const safeHttpsUrlSchema = z
  .string()
  .trim()
  .max(2048, "URL is too long")
  .refine(isSafeHttpsUrl, "Please provide a valid public https:// URL");

export const resourceLinkSchema = z
  .object({
    label: z.string().trim().min(1, "Link label is required").max(80),
    url: safeHttpsUrlSchema,
  })
  .strict();

export const resourceLinksArraySchema = z
  .array(resourceLinkSchema)
  .max(10, "Maximum of 10 resource links allowed per lesson");

export type ResourceLinkItem = z.infer<typeof resourceLinkSchema>;
