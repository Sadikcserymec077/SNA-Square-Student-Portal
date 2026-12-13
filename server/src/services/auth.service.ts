import crypto from "crypto";
import { Role } from "@prisma/client";
import { prisma } from "../config/prisma";
import { logAuditEvent, RequestMeta } from "../utils/audit";
import {
  getDummyPasswordHash,
  hashPassword,
  REFRESH_TOKEN_TTL_SECONDS,
  sha256,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from "../utils/crypto";
import { AppError } from "../utils/errors";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes

export interface SafeUserResponse {
  id: string;
  internId: string | null;
  fullName: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
  batchId: string | null;
  onboardingCompleted: boolean;
}

interface UserWithProfileProjection {
  id: string;
  internId: string | null;
  fullName: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
  batchId: string | null;
  studentProfile: { onboardingCompleted: boolean } | null;
}

function toSafeUser(user: UserWithProfileProjection): SafeUserResponse {
  return {
    id: user.id,
    internId: user.internId,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
    batchId: user.batchId,
    onboardingCompleted: user.studentProfile?.onboardingCompleted ?? false,
  };
}

export async function loginUser(
  rawEmail: string,
  password: string,
  meta: RequestMeta
): Promise<{
  user: SafeUserResponse;
  accessToken: string;
  refreshToken: string;
}> {
  const email = rawEmail.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      internId: true,
      fullName: true,
      email: true,
      passwordHash: true,
      role: true,
      isActive: true,
      mustChangePassword: true,
      failedLoginAttempts: true,
      lockedUntil: true,
      batchId: true,
      studentProfile: {
        select: { onboardingCompleted: true },
      },
    },
  });

  if (!user) {
    // Perform dummy verification to prevent timing-based email enumeration
    await verifyPassword(await getDummyPasswordHash(), password);
    await logAuditEvent({
      actorId: null,
      actorRole: "ANONYMOUS",
      action: "LOGIN_FAILED",
      targetType: "User",
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { reason: "invalid_credentials" },
    });
    throw new AppError(401, "Invalid credentials", "INVALID_CREDENTIALS");
  }

  if (!user.isActive) {
    await verifyPassword(await getDummyPasswordHash(), password);
    await logAuditEvent({
      actorId: user.id,
      actorRole: user.role,
      action: "LOGIN_FAILED",
      targetType: "User",
      targetId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { reason: "account_inactive" },
    });
    throw new AppError(401, "Invalid credentials", "INVALID_CREDENTIALS");
  }

  const now = new Date();
  if (user.lockedUntil && user.lockedUntil > now) {
    await logAuditEvent({
      actorId: user.id,
      actorRole: user.role,
      action: "LOGIN_LOCKED_ATTEMPT",
      targetType: "User",
      targetId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { lockedUntil: user.lockedUntil.toISOString() },
    });
    throw new AppError(401, "Invalid credentials", "INVALID_CREDENTIALS");
  }

  const passwordValid = await verifyPassword(user.passwordHash, password);
  if (!passwordValid) {
    const previousLockExpired =
      user.lockedUntil !== null && user.lockedUntil <= now;
    const nextFailedAttempts = previousLockExpired
      ? 1
      : user.failedLoginAttempts + 1;
    const shouldLock = nextFailedAttempts >= MAX_FAILED_ATTEMPTS;
    const nextLockedUntil = shouldLock
      ? new Date(Date.now() + LOCKOUT_DURATION_MS)
      : null;

    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: nextFailedAttempts,
        lockedUntil: nextLockedUntil,
      },
    });

    await logAuditEvent({
      actorId: user.id,
      actorRole: user.role,
      action: "LOGIN_FAILED",
      targetType: "User",
      targetId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: {
        reason: "invalid_password",
        failedAttempts: nextFailedAttempts,
      },
    });

    if (shouldLock && nextLockedUntil) {
      await logAuditEvent({
        actorId: user.id,
        actorRole: user.role,
        action: "ACCOUNT_LOCKED",
        targetType: "User",
        targetId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          lockedUntil: nextLockedUntil.toISOString(),
          failedAttempts: nextFailedAttempts,
        },
      });
    }

    throw new AppError(401, "Invalid credentials", "INVALID_CREDENTIALS");
  }

  const jti = crypto.randomUUID();
  const refreshToken = signRefreshToken(user.id, jti);
  const accessToken = signAccessToken({ sub: user.id, role: user.role });
  const tokenHash = sha256(refreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    await tx.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    await logAuditEvent(
      {
        actorId: user.id,
        actorRole: user.role,
        action: "LOGIN_SUCCESS",
        targetType: "User",
        targetId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );
  });

  return {
    user: toSafeUser(user),
    accessToken,
    refreshToken,
  };
}

export async function refreshSession(
  rawRefreshToken: string | undefined,
  meta: RequestMeta
): Promise<{
  user: SafeUserResponse;
  accessToken: string;
  refreshToken: string;
}> {
  if (!rawRefreshToken) {
    throw new AppError(401, "Refresh token missing", "UNAUTHORIZED");
  }

  try {
    verifyRefreshToken(rawRefreshToken);
  } catch {
    throw new AppError(401, "Invalid or expired refresh token", "UNAUTHORIZED");
  }

  const tokenHash = sha256(rawRefreshToken);
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      revokedAt: true,
      user: {
        select: {
          id: true,
          internId: true,
          fullName: true,
          email: true,
          role: true,
          isActive: true,
          mustChangePassword: true,
          batchId: true,
          studentProfile: {
            select: { onboardingCompleted: true },
          },
        },
      },
    },
  });

  if (!stored) {
    throw new AppError(401, "Invalid refresh session", "UNAUTHORIZED");
  }

  // Reuse detection: if a previously revoked refresh token is presented, revoke all user sessions
  if (stored.revokedAt !== null) {
    const now = new Date();
    await prisma.refreshToken.updateMany({
      where: { userId: stored.userId, revokedAt: null },
      data: { revokedAt: now },
    });

    await logAuditEvent({
      actorId: stored.userId,
      actorRole: stored.user.role,
      action: "REFRESH_TOKEN_REUSE_DETECTED",
      targetType: "User",
      targetId: stored.userId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: {
        reusedTokenId: stored.id,
        severity: "CRITICAL",
      },
    });

    throw new AppError(
      401,
      "Session invalidated due to security alert. Please sign in again.",
      "TOKEN_REUSE_DETECTED"
    );
  }

  if (stored.expiresAt <= new Date() || !stored.user.isActive) {
    throw new AppError(401, "Session expired or inactive", "UNAUTHORIZED");
  }

  const jti = crypto.randomUUID();
  const nextRefreshToken = signRefreshToken(stored.user.id, jti);
  const nextAccessToken = signAccessToken({
    sub: stored.user.id,
    role: stored.user.role,
  });
  const nextTokenHash = sha256(nextRefreshToken);
  const nextExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000);

  const rotated = await prisma.$transaction(async (tx) => {
    const now = new Date();
    const revokeResult = await tx.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: now },
    });

    if (revokeResult.count === 0) {
      // Concurrent reuse race condition detected
      await tx.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: now },
      });

      await logAuditEvent(
        {
          actorId: stored.userId,
          actorRole: stored.user.role,
          action: "REFRESH_TOKEN_REUSE_DETECTED",
          targetType: "User",
          targetId: stored.userId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: {
            reusedTokenId: stored.id,
            reason: "concurrent_refresh_race",
            severity: "CRITICAL",
          },
        },
        tx
      );
      return false;
    }

    await tx.refreshToken.create({
      data: {
        userId: stored.user.id,
        tokenHash: nextTokenHash,
        expiresAt: nextExpiresAt,
      },
    });

    return true;
  });

  if (!rotated) {
    throw new AppError(
      401,
      "Session invalidated due to security alert. Please sign in again.",
      "TOKEN_REUSE_DETECTED"
    );
  }

  return {
    user: toSafeUser(stored.user),
    accessToken: nextAccessToken,
    refreshToken: nextRefreshToken,
  };
}

export async function logoutUser(
  rawRefreshToken: string | undefined,
  actor: { id: string; role: Role } | undefined,
  meta: RequestMeta
): Promise<void> {
  if (rawRefreshToken) {
    const tokenHash = sha256(rawRefreshToken);
    const tokenRecord = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, revokedAt: true },
    });

    if (tokenRecord && tokenRecord.revokedAt === null) {
      await prisma.refreshToken.update({
        where: { id: tokenRecord.id },
        data: { revokedAt: new Date() },
      });
    }

    const actorId = actor?.id ?? tokenRecord?.userId ?? null;
    if (actorId) {
      await logAuditEvent({
        actorId,
        actorRole: actor?.role ?? null,
        action: "LOGOUT",
        targetType: "User",
        targetId: actorId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    }
  } else if (actor) {
    await logAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: "LOGOUT",
      targetType: "User",
      targetId: actor.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  }
}

export async function getAuthenticatedProfile(
  userId: string
): Promise<SafeUserResponse> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      internId: true,
      fullName: true,
      email: true,
      role: true,
      isActive: true,
      mustChangePassword: true,
      batchId: true,
      studentProfile: {
        select: { onboardingCompleted: true },
      },
    },
  });

  if (!user || !user.isActive) {
    throw new AppError(401, "Account not found or inactive", "UNAUTHORIZED");
  }

  return toSafeUser(user);
}

export async function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  meta: RequestMeta
): Promise<{
  user: SafeUserResponse;
  accessToken: string;
  refreshToken: string;
}> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      internId: true,
      fullName: true,
      email: true,
      passwordHash: true,
      role: true,
      isActive: true,
      mustChangePassword: true,
      batchId: true,
      studentProfile: {
        select: { onboardingCompleted: true },
      },
    },
  });

  if (!user || !user.isActive) {
    throw new AppError(401, "Account not found or inactive", "UNAUTHORIZED");
  }

  const currentValid = await verifyPassword(user.passwordHash, currentPassword);
  if (!currentValid) {
    await logAuditEvent({
      actorId: user.id,
      actorRole: user.role,
      action: "PASSWORD_CHANGE_FAILED",
      targetType: "User",
      targetId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { reason: "invalid_current_password" },
    });
    throw new AppError(
      401,
      "Current password is incorrect",
      "INVALID_CURRENT_PASSWORD"
    );
  }

  const sameAsOld = await verifyPassword(user.passwordHash, newPassword);
  if (sameAsOld) {
    throw new AppError(
      400,
      "New password must be different from your current password",
      "PASSWORD_REUSE_NOT_ALLOWED"
    );
  }

  const newPasswordHash = await hashPassword(newPassword);
  const jti = crypto.randomUUID();
  const refreshToken = signRefreshToken(user.id, jti);
  const accessToken = signAccessToken({ sub: user.id, role: user.role });
  const tokenHash = sha256(refreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000);

  await prisma.$transaction(async (tx) => {
    const now = new Date();

    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newPasswordHash,
        mustChangePassword: false,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    await tx.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: now },
    });

    await tx.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    await logAuditEvent(
      {
        actorId: user.id,
        actorRole: user.role,
        action: "PASSWORD_CHANGED",
        targetType: "User",
        targetId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { wasForcedChange: user.mustChangePassword },
      },
      tx
    );
  });

  return {
    user: toSafeUser({ ...user, mustChangePassword: false }),
    accessToken,
    refreshToken,
  };
}
