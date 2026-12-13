import { NextFunction, Request, Response } from "express";
import * as wave3Service from "../services/wave3.service";
import { getRequestMeta } from "../utils/audit";
import { AppError } from "../utils/errors";
import {
  BulkPracticalScoresInput,
  CreatePracticalTestInput,
  CreateSquadInput,
  CreateVivaSlotInput,
  EvaluateVivaInput,
  ToggleSquadMilestoneInput,
  UpdateSquadInput,
} from "../validators/wave3.validators";

export async function listStaffPracticalTests(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { batchId } = req.params as { batchId: string };
    const tests = await wave3Service.listStaffPracticalTests(
      batchId,
      { id: req.user.id, role: req.user.role },
      getRequestMeta(req)
    );
    res.status(200).json({ tests });
  } catch (err) {
    next(err);
  }
}

export async function createPracticalTest(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { batchId } = req.params as { batchId: string };
    const test = await wave3Service.createPracticalTest(
      batchId,
      req.body as CreatePracticalTestInput,
      { id: req.user.id, role: req.user.role },
      getRequestMeta(req)
    );
    res.status(201).json({ test });
  } catch (err) {
    next(err);
  }
}

export async function getPracticalTestScores(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { testId } = req.params as { testId: string };
    const data = await wave3Service.getPracticalTestScores(
      testId,
      { id: req.user.id, role: req.user.role },
      getRequestMeta(req)
    );
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function savePracticalTestScores(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { testId } = req.params as { testId: string };
    const result = await wave3Service.savePracticalTestScores(
      testId,
      req.body as BulkPracticalScoresInput,
      { id: req.user.id, role: req.user.role },
      getRequestMeta(req)
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function getStudentPracticalTests(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const tests = await wave3Service.getStudentPracticalTests(
      req.user.id,
      req.user.batchId
    );
    res.status(200).json({ tests });
  } catch (err) {
    next(err);
  }
}

export async function listStaffVivaSlots(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { batchId } = req.params as { batchId: string };
    const slots = await wave3Service.listStaffVivaSlots(
      batchId,
      { id: req.user.id, role: req.user.role },
      getRequestMeta(req)
    );
    res.status(200).json({ slots });
  } catch (err) {
    next(err);
  }
}

export async function createVivaSlot(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { batchId } = req.params as { batchId: string };
    const slot = await wave3Service.createVivaSlot(
      batchId,
      req.body as CreateVivaSlotInput,
      { id: req.user.id, role: req.user.role },
      getRequestMeta(req)
    );
    res.status(201).json({ slot });
  } catch (err) {
    next(err);
  }
}

export async function evaluateVivaSlot(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { slotId } = req.params as { slotId: string };
    const slot = await wave3Service.evaluateVivaSlot(
      slotId,
      req.body as EvaluateVivaInput,
      { id: req.user.id, role: req.user.role },
      getRequestMeta(req)
    );
    res.status(200).json({ slot });
  } catch (err) {
    next(err);
  }
}

export async function getStudentVivaSlots(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const data = await wave3Service.getStudentVivaSlots(
      req.user.id,
      req.user.batchId
    );
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function bookStudentVivaSlot(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { slotId } = req.params as { slotId: string };
    const booking = await wave3Service.bookStudentVivaSlot(
      req.user.id,
      req.user.batchId,
      slotId,
      getRequestMeta(req)
    );
    res.status(200).json({ booking });
  } catch (err) {
    next(err);
  }
}

export async function listStaffSquads(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { batchId } = req.params as { batchId: string };
    const squads = await wave3Service.listStaffSquads(
      batchId,
      { id: req.user.id, role: req.user.role },
      getRequestMeta(req)
    );
    res.status(200).json({ squads });
  } catch (err) {
    next(err);
  }
}

export async function createStaffSquad(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { batchId } = req.params as { batchId: string };
    const squad = await wave3Service.createStaffSquad(
      batchId,
      req.body as CreateSquadInput,
      { id: req.user.id, role: req.user.role },
      getRequestMeta(req)
    );
    res.status(201).json({ squad });
  } catch (err) {
    next(err);
  }
}

export async function updateStaffSquad(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { squadId } = req.params as { squadId: string };
    const squad = await wave3Service.updateStaffSquad(
      squadId,
      req.body as UpdateSquadInput,
      { id: req.user.id, role: req.user.role },
      getRequestMeta(req)
    );
    res.status(200).json({ squad });
  } catch (err) {
    next(err);
  }
}

export async function getStudentSquad(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const squad = await wave3Service.getStudentSquad(
      req.user.id,
      req.user.batchId
    );
    res.status(200).json({ squad });
  } catch (err) {
    next(err);
  }
}

export async function toggleStudentSquadMilestone(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { milestoneId, done } = req.body as ToggleSquadMilestoneInput;
    const result = await wave3Service.toggleStudentSquadMilestone(
      req.user.id,
      req.user.batchId,
      milestoneId,
      done
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function getStaffBatchAnalytics(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { batchId } = req.params as { batchId: string };
    const data = await wave3Service.getStaffBatchAnalytics(
      batchId,
      { id: req.user.id, role: req.user.role },
      getRequestMeta(req)
    );
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function exportBatchCsv(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { batchId } = req.params as { batchId: string };
    const { type } = req.query as {
      type: "attendance" | "marksheet" | "shortlist";
    };
    const result = await wave3Service.exportBatchCsv(
      batchId,
      type,
      { id: req.user.id, role: req.user.role },
      getRequestMeta(req)
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${result.filename}"`
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.status(200).send(result.csv);
  } catch (err) {
    next(err);
  }
}

export async function getAdminBatchGraduation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { batchId } = req.params as { batchId: string };
    const data = await wave3Service.getAdminBatchGraduation(batchId);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function issueBatchCertificates(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const { batchId } = req.params as { batchId: string };
    const { studentIds } = req.body as { studentIds?: string[] };
    const result = await wave3Service.issueBatchCertificates(
      batchId,
      studentIds,
      { id: req.user.id, role: req.user.role },
      getRequestMeta(req)
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function getStudentCertificate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const data = await wave3Service.getStudentCertificate(
      req.user.id,
      req.user.batchId
    );
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function downloadStudentCertificatePdf(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    const pdf = await wave3Service.downloadStudentCertificatePdf(
      req.user.id,
      req.user.batchId
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${pdf.filename}"`
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(pdf.buffer);
  } catch (err) {
    next(err);
  }
}

export async function verifyPublicCredential(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { credentialId } = req.params as { credentialId: string };
    const credential = await wave3Service.verifyPublicCredential(credentialId);
    res.status(200).json({ credential });
  } catch (err) {
    next(err);
  }
}
