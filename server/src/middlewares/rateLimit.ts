import rateLimit from "express-rate-limit";

export const globalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) =>
    req.path === "/api/health" ||
    req.path.startsWith("/api/sync") ||
    req.originalUrl.startsWith("/api/sync"),
  message: {
    error: "Too many requests from this IP. Please try again later.",
    code: "RATE_LIMIT_EXCEEDED",
  },
});

export const syncRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 2000,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Sync polling rate limit reached. Please wait a moment.",
    code: "SYNC_RATE_LIMIT_EXCEEDED",
  },
});

export const authLoginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too many failed login attempts. Please try again after 15 minutes.",
    code: "AUTH_RATE_LIMIT_EXCEEDED",
  },
});
