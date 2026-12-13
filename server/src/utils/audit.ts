import { Prisma } from "@prisma/client";
import { Request } from "express";
import { logger } from "../config/logger";
import { prisma } from "../config/prisma";

export interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

export interface AuditEventInput {
  actorId?: string | null;
  actorRole?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Prisma.InputJsonValue;
}

export function getRequestMeta(req: Request): RequestMeta {
  const ipAddress = req.ip || req.socket.remoteAddress || null;
  const rawAgent = req.headers["user-agent"];
  const userAgent =
    typeof rawAgent === "string" ? rawAgent.slice(0, 512) : null;

  return { ipAddress, userAgent };
}

export async function logAuditEvent(
  event: AuditEventInput,
  tx?: Prisma.TransactionClient
): Promise<void> {
  const client = tx ?? prisma;

  try {
    await client.auditLog.create({
      data: {
        actorId: event.actorId ?? null,
        actorRole: event.actorRole ?? null,
        action: event.action,
        targetType: event.targetType ?? null,
        targetId: event.targetId ?? null,
        ipAddress: event.ipAddress ?? null,
        userAgent: event.userAgent ?? null,
        metadata: event.metadata ?? undefined,
      },
    });
  } catch (err) {
    logger.error({ err, action: event.action }, "Failed to persist audit log");
  }
}
