import { NextFunction, Request, Response } from "express";
import * as onboardingService from "../services/onboarding.service";
import { getRequestMeta } from "../utils/audit";
import { AppError } from "../utils/errors";
import {
  ChecklistUpdateInput,
  OnboardingUpdateInput,
} from "../validators/phase2.validators";

export async function getOnboarding(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }
    const profile = await onboardingService.getStudentOnboarding(req.user.id);
    res.status(200).json({ profile });
  } catch (err) {
    next(err);
  }
}

export async function updateOnboarding(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const input = req.body as OnboardingUpdateInput;
    const meta = getRequestMeta(req);
    const profile = await onboardingService.completeStudentOnboarding(
      req.user.id,
      input,
      meta
    );

    res.status(200).json({ profile });
  } catch (err) {
    next(err);
  }
}

export async function getChecklist(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const data = await onboardingService.getStudentChecklist(
      req.user.id,
      req.user.batchId
    );
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function updateChecklistItem(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const { itemId } = req.params as { itemId: string };
    const input = req.body as ChecklistUpdateInput;
    const meta = getRequestMeta(req);

    const progress = await onboardingService.updateStudentChecklistItem(
      req.user.id,
      req.user.batchId,
      itemId,
      input,
      meta
    );

    res.status(200).json({ progress });
  } catch (err) {
    next(err);
  }
}
