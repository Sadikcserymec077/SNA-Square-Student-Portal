import pino from "pino";
import { env } from "./env";

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      "req.headers.cookie",
      "req.headers.authorization",
      "password",
      "currentPassword",
      "newPassword",
      "passwordHash",
      "tokenHash",
    ],
    censor: "[REDACTED]",
  },
});
