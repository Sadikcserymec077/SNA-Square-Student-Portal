import { NextFunction, Request, Response } from "express";
import * as storageService from "../services/storage.service";
import { getRequestMeta } from "../utils/audit";
import { AppError } from "../utils/errors";
import { FileDocType } from "../validators/phase2.validators";

export async function uploadFile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    if (!req.file) {
      throw new AppError(400, "File is required", "FILE_REQUIRED");
    }

    const { docType } = req.body as { docType: FileDocType };
    const meta = getRequestMeta(req);
    const result = await storageService.uploadStudentDocument(
      req.user.id,
      docType,
      req.file,
      meta
    );

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function accessFile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const { docType, studentId, doubtId } = req.query as {
      docType: FileDocType;
      studentId?: string;
      doubtId?: string;
    };
    const meta = getRequestMeta(req);
    const result = await storageService.generateSignedFileAccess(
      { id: req.user.id, role: req.user.role, batchId: req.user.batchId },
      docType,
      studentId,
      meta,
      doubtId
    );

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function localDownload(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const { token } = req.params as { token: string };
    const meta = getRequestMeta(req);
    const file = await storageService.readLocalSignedFile(
      token,
      { id: req.user.id, role: req.user.role },
      meta
    );

    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Disposition",
      `inline; filename="document.${file.ext}"`
    );
    res.setHeader("Content-Type", file.contentType);
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(file.buffer);
  } catch (err) {
    next(err);
  }
}
