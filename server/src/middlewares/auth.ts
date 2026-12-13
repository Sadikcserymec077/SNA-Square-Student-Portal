import { Role } from "@prisma/client";
import { NextFunction, Request, Response } from "express";
import { prisma } from "../config/prisma";
import { getRequestMeta, logAuditEvent } from "../utils/audit";
import { ACCESS_COOKIE_NAME } from "../utils/cookies";
import { verifyAccessToken } from "../utils/crypto";
import { AppError } from "../utils/errors";

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = req.cookies?.[ACCESS_COOKIE_NAME] as string | undefined;
    if (!token) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new AppError(401, "Invalid or expired session", "UNAUTHORIZED");
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        role: true,
        internId: true,
        batchId: true,
        mustChangePassword: true,
        isActive: true,
      },
    });

    if (!user || !user.isActive) {
      throw new AppError(401, "Invalid or inactive account", "UNAUTHORIZED");
    }

    req.user = {
      id: user.id,
      role: user.role,
      internId: user.internId,
      batchId: user.batchId,
      mustChangePassword: user.mustChangePassword,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export async function requirePasswordChanged(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    if (req.user.mustChangePassword) {
      const meta = getRequestMeta(req);
      await logAuditEvent({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: "FORBIDDEN_PASSWORD_CHANGE_REQUIRED",
        targetType: "Route",
        targetId: req.originalUrl,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { method: req.method },
      });

      throw new AppError(
        403,
        "Initial password change is required before accessing this resource",
        "PASSWORD_CHANGE_REQUIRED"
      );
    }

    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowedRoles: Role[]) {
  return async (
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError(401, "Authentication required", "UNAUTHORIZED");
      }

      if (!allowedRoles.includes(req.user.role)) {
        const meta = getRequestMeta(req);
        await logAuditEvent({
          actorId: req.user.id,
          actorRole: req.user.role,
          action: "FORBIDDEN_ROLE_ACCESS",
          targetType: "Route",
          targetId: req.originalUrl,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: {
            method: req.method,
            requiredRoles: allowedRoles,
          },
        });

        throw new AppError(403, "Insufficient permissions", "FORBIDDEN");
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

export async function requireOnboardingCompleted(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    if (req.user.role !== Role.STUDENT) {
      next();
      return;
    }

    const profile = await prisma.studentProfile.findUnique({
      where: { userId: req.user.id },
      select: { onboardingCompleted: true },
    });

    if (!profile || !profile.onboardingCompleted) {
      throw new AppError(
        403,
        "Onboarding and NDA acceptance must be completed before accessing this feature",
        "ONBOARDING_REQUIRED"
      );
    }

    next();
  } catch (err) {
    next(err);
  }
}
