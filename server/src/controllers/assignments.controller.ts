import { NextFunction, Request, Response } from "express";
import * as assignmentsService from "../services/assignments.service";
import { getRequestMeta } from "../utils/audit";
import { AppError } from "../utils/errors";
import {
  CreateAssignmentInput,
  StudentSubmitInput,
  UpdateAssignmentInput,
} from "../validators/phase4.validators";

export async function getStudentAssignments(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }
    const data = await assignmentsService.getStudentAssignments(
      req.user.id,
      req.user.batchId
    );
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function getStudentAssignmentDetail(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }
    const { assignmentId } = req.params as { assignmentId: string };
    const data = await assignmentsService.getStudentAssignmentDetail(
      req.user.id,
      req.user.batchId,
      assignmentId
    );
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function submitStudentAssignment(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }
    const { assignmentId } = req.params as { assignmentId: string };
    const input = req.body as StudentSubmitInput;
    const meta = getRequestMeta(req);
    const result = await assignmentsService.submitStudentAssignment(
      req.user.id,
      req.user.batchId,
      assignmentId,
      input,
      meta
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function updateBatchGithubOrg(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }
    const { batchId } = req.params as { batchId: string };
    const { githubOrgName } = req.body as { githubOrgName: string | null };
    const meta = getRequestMeta(req);
    const batch = await assignmentsService.updateBatchGithubOrg(
      batchId,
      githubOrgName,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json({ batch });
  } catch (err) {
    next(err);
  }
}

export async function listStaffAssignments(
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
    const data = await assignmentsService.listStaffBatchAssignments(
      batchId,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function createAssignment(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }
    const { batchId } = req.params as { batchId: string };
    const input = req.body as CreateAssignmentInput;
    const meta = getRequestMeta(req);
    const assignment = await assignmentsService.createAssignment(
      batchId,
      input,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(201).json({ assignment });
  } catch (err) {
    next(err);
  }
}

export async function updateAssignment(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }
    const { assignmentId } = req.params as { assignmentId: string };
    const input = req.body as UpdateAssignmentInput;
    const meta = getRequestMeta(req);
    const assignment = await assignmentsService.updateAssignment(
      assignmentId,
      input,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json({ assignment });
  } catch (err) {
    next(err);
  }
}

export async function deleteAssignment(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }
    const { assignmentId } = req.params as { assignmentId: string };
    const meta = getRequestMeta(req);
    await assignmentsService.deleteAssignment(
      assignmentId,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json({ message: "Assignment deleted" });
  } catch (err) {
    next(err);
  }
}

export async function getAssignmentSubmissions(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }
    const { assignmentId } = req.params as { assignmentId: string };
    const meta = getRequestMeta(req);
    const data = await assignmentsService.getAssignmentSubmissionsRoster(
      assignmentId,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}
