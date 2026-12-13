import { NextFunction, Request, Response } from "express";
import * as wave2Service from "../services/wave2.service";
import { getRequestMeta } from "../utils/audit";
import { AppError } from "../utils/errors";
import {
  CreateAnnouncementInput,
  CreateDoubtInput,
  CreateLeaveInput,
  GradeSubmissionInput,
  MarkAttendanceInput,
  ReviewLeaveInput,
  UpdateDoubtInput,
} from "../validators/wave2.validators";

export async function gradeSubmission(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { submissionId } = req.params as { submissionId: string };
    const input = req.body as GradeSubmissionInput;
    const meta = getRequestMeta(req);
    const submission = await wave2Service.gradeSubmission(
      submissionId,
      input,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json({ submission });
  } catch (err) {
    next(err);
  }
}

export async function getStudentGradebook(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const data = await wave2Service.getStudentGradebook(
      req.user.id,
      req.user.batchId
    );
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function getStaffBatchAttendance(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { batchId } = req.params as { batchId: string };
    const { date } = req.query as { date: string };
    const meta = getRequestMeta(req);
    const data = await wave2Service.getStaffBatchAttendance(
      batchId,
      date,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function markStaffBatchAttendance(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { batchId } = req.params as { batchId: string };
    const input = req.body as MarkAttendanceInput;
    const meta = getRequestMeta(req);
    const result = await wave2Service.markStaffBatchAttendance(
      batchId,
      input,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function getStudentAttendance(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const data = await wave2Service.getStudentAttendance(
      req.user.id,
      req.user.batchId
    );
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function createStudentLeave(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const input = req.body as CreateLeaveInput;
    const meta = getRequestMeta(req);
    const leave = await wave2Service.createStudentLeaveRequest(
      req.user.id,
      req.user.batchId,
      input,
      meta
    );
    res.status(201).json({ leave });
  } catch (err) {
    next(err);
  }
}

export async function getStudentLeaves(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const leaves = await wave2Service.getStudentLeaveRequests(req.user.id);
    res.status(200).json({ leaves });
  } catch (err) {
    next(err);
  }
}

export async function getStaffBatchLeaves(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { batchId } = req.params as { batchId: string };
    const meta = getRequestMeta(req);
    const leaves = await wave2Service.getStaffBatchLeaves(
      batchId,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json({ leaves });
  } catch (err) {
    next(err);
  }
}

export async function reviewLeave(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { leaveId } = req.params as { leaveId: string };
    const input = req.body as ReviewLeaveInput;
    const meta = getRequestMeta(req);
    const leave = await wave2Service.reviewLeaveRequest(
      leaveId,
      input,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json({ leave });
  } catch (err) {
    next(err);
  }
}

export async function getStudentEligibility(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const data = await wave2Service.getStudentEligibility(
      req.user.id,
      req.user.batchId
    );
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function createStudentDoubt(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const input = req.body as CreateDoubtInput;
    const meta = getRequestMeta(req);
    const doubt = await wave2Service.createStudentDoubt(
      req.user.id,
      req.user.batchId,
      input,
      meta
    );
    res.status(201).json({ doubt });
  } catch (err) {
    next(err);
  }
}

export async function getStudentDoubts(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const doubts = await wave2Service.getStudentDoubts(req.user.id);
    res.status(200).json({ doubts });
  } catch (err) {
    next(err);
  }
}

export async function getStudentFaqs(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const faqs = await wave2Service.getStudentBatchFaqs(req.user.batchId);
    res.status(200).json({ faqs });
  } catch (err) {
    next(err);
  }
}

export async function getStaffBatchDoubts(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { batchId } = req.params as { batchId: string };
    const meta = getRequestMeta(req);
    const doubts = await wave2Service.getStaffBatchDoubts(
      batchId,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json({ doubts });
  } catch (err) {
    next(err);
  }
}

export async function updateStaffDoubt(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { doubtId } = req.params as { doubtId: string };
    const input = req.body as UpdateDoubtInput;
    const meta = getRequestMeta(req);
    const doubt = await wave2Service.updateStaffDoubt(
      doubtId,
      input,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json({ doubt });
  } catch (err) {
    next(err);
  }
}

export async function createAnnouncement(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { batchId } = req.params as { batchId: string };
    const input = req.body as CreateAnnouncementInput;
    const meta = getRequestMeta(req);
    const announcement = await wave2Service.createBatchAnnouncement(
      batchId,
      input,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(201).json({ announcement });
  } catch (err) {
    next(err);
  }
}

export async function getStaffAnnouncements(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { batchId } = req.params as { batchId: string };
    const meta = getRequestMeta(req);
    const announcements = await wave2Service.getStaffBatchAnnouncements(
      batchId,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json({ announcements });
  } catch (err) {
    next(err);
  }
}

export async function getStudentAnnouncements(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const announcements = await wave2Service.getStudentAnnouncements(
      req.user.batchId
    );
    res.status(200).json({ announcements });
  } catch (err) {
    next(err);
  }
}
