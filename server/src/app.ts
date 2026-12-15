import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { AppError } from "./utils/errors";
import { env } from "./config/env";
import { requireAuth, requirePasswordChanged } from "./middlewares/auth";
import { errorHandler } from "./middlewares/errorHandler";
import { globalRateLimiter } from "./middlewares/rateLimit";
import adminRoutes from "./routes/admin.routes";
import assignmentsStaffRoutes from "./routes/assignments.staff.routes";
import assignmentsStudentRoutes from "./routes/assignments.student.routes";
import authRoutes from "./routes/auth.routes";
import curriculumStaffRoutes from "./routes/curriculum.staff.routes";
import curriculumStudentRoutes from "./routes/curriculum.student.routes";
import filesRoutes from "./routes/files.routes";
import onboardingRoutes from "./routes/onboarding.routes";
import publicRoutes from "./routes/public.routes";
import staffRoutes from "./routes/staff.routes";
import syncRoutes from "./routes/sync.routes";
import wave2StaffRoutes from "./routes/wave2.staff.routes";
import wave2StudentRoutes from "./routes/wave2.student.routes";
import wave3AdminRoutes from "./routes/wave3.admin.routes";
import wave3StaffRoutes from "./routes/wave3.staff.routes";
import wave3StudentRoutes from "./routes/wave3.student.routes";

export function createApp() {
  const app = express();

  // Required behind Render/Vercel/Nginx HTTPS proxies for Secure cookies & rate limiting
  app.set("trust proxy", 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: "same-site" },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow same-origin/server-to-server requests with no Origin header (e.g. Render health checks, curl)
        if (!origin) {
          callback(null, true);
          return;
        }
        if (env.CLIENT_ORIGIN.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, "Origin not allowed by CORS", "CORS_FORBIDDEN"));
      },
      credentials: true,
    })
  );

  app.use(globalRateLimiter);
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  // Unauthenticated lightweight health check for Render
  app.get("/api/health", (_req, res) => {
    res.status(200).json({
      status: "ok",
      timestamp: new Date().toISOString(),
    });
  });

  // Authentication endpoints (exempt from mustChangePassword gate)
  app.use("/api/auth", authRoutes);

  // Public credential verification endpoint (rate-limited, zero PII)
  app.use("/api/public", publicRoutes);

  // Enforce authentication and first-login password change gate globally for all non-auth API routes
  app.use("/api", requireAuth, requirePasswordChanged);

  // Role-protected routes
  app.use("/api/sync", syncRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/admin", wave3AdminRoutes);
  app.use("/api/files", filesRoutes);
  app.use("/api/student", onboardingRoutes);
  app.use("/api/student", curriculumStudentRoutes);
  app.use("/api/student", assignmentsStudentRoutes);
  app.use("/api/student", wave2StudentRoutes);
  app.use("/api/student", wave3StudentRoutes);
  app.use("/api/staff", staffRoutes);
  app.use("/api/staff", curriculumStaffRoutes);
  app.use("/api/staff", assignmentsStaffRoutes);
  app.use("/api/staff", wave2StaffRoutes);
  app.use("/api/staff", wave3StaffRoutes);

  // Catch-all 404 for unknown API routes
  app.use("/api", (_req, res) => {
    res.status(404).json({
      error: "Endpoint not found",
      code: "NOT_FOUND",
    });
  });

  app.use(errorHandler);

  return app;
}
