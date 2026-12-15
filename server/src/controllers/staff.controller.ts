import { NextFunction, Request, Response } from "express";
import * as staffService from "../services/staff.service";
import { getRequestMeta } from "../utils/audit";
import { AppError } from "../utils/errors";

export async function getStaffBatches(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const batches = await staffService.listStaffAccessibleBatches({
      id: req.user.id,
      role: req.user.role,
    });
    res.status(200).json({ batches });
  } catch (err) {
    next(err);
  }
}

export async function getBatchReadiness(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const { batchId } = req.params as { batchId: string };
    const meta = getRequestMeta(req);
    const readiness = await staffService.getBatchReadiness(
      batchId,
      { id: req.user.id, role: req.user.role },
      meta
    );

    res.status(200).json(readiness);
  } catch (err) {
    next(err);
  }
}

export async function getStaffOverview(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const overview = await staffService.getStaffOverview({
      id: req.user.id,
      role: req.user.role,
    });
    res.status(200).json(overview);
  } catch (err) {
    next(err);
  }
}
