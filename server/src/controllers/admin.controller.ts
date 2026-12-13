import { parse } from "csv-parse/sync";
import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import * as adminService from "../services/admin.service";
import { getRequestMeta } from "../utils/audit";
import { AppError } from "../utils/errors";
import {
  AuditLogsQueryInput,
  bulkImportJsonSchema,
  BulkImportRowInput,
  bulkImportRowSchema,
  CreateBatchInput,
} from "../validators/admin.validators";

const bulkImportArraySchema = z
  .array(bulkImportRowSchema)
  .min(1, "At least one student row is required")
  .max(500, "Cannot import more than 500 students at once");

const multipartBatchIdSchema = z
  .object({
    batchId: z.string().trim().uuid("batchId must be a valid UUID").optional(),
  })
  .strict();

export async function createBatch(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const input = req.body as CreateBatchInput;
    const meta = getRequestMeta(req);
    const batch = await adminService.createBatch(
      input,
      { id: req.user.id, role: req.user.role },
      meta
    );

    res.status(201).json({ batch });
  } catch (err) {
    next(err);
  }
}

export async function getBatches(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const batches = await adminService.listBatches();
    res.status(200).json({ batches });
  } catch (err) {
    next(err);
  }
}

export async function bulkImportStudents(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    let validatedRows: BulkImportRowInput[];

    if (req.file) {
      const bodyValidation = multipartBatchIdSchema.safeParse(req.body ?? {});
      if (!bodyValidation.success) {
        throw new AppError(
          400,
          "Invalid multipart fields",
          "VALIDATION_ERROR",
          bodyValidation.error.flatten()
        );
      }
      const fallbackBatchId = bodyValidation.data.batchId;

      let records: Record<string, unknown>[];
      try {
        records = parse(req.file.buffer.toString("utf-8"), {
          columns: true,
          skip_empty_lines: true,
          trim: true,
          bom: true,
        }) as Record<string, unknown>[];
      } catch {
        throw new AppError(
          400,
          "Unable to parse CSV file. Ensure valid CSV formatting with headers: fullName,email,batchId",
          "INVALID_CSV"
        );
      }

      if (records.length === 0) {
        throw new AppError(
          400,
          "CSV file contains no student rows",
          "EMPTY_IMPORT"
        );
      }

      if (records.length > 500) {
        throw new AppError(
          400,
          "Cannot import more than 500 students per batch",
          "IMPORT_LIMIT_EXCEEDED"
        );
      }

      const normalizedRecords = records.map((row) => {
        if (!row.batchId && fallbackBatchId) {
          return { ...row, batchId: fallbackBatchId };
        }
        return row;
      });

      const parsedRows = bulkImportArraySchema.safeParse(normalizedRecords);
      if (!parsedRows.success) {
        throw new AppError(
          400,
          "One or more CSV rows failed validation",
          "VALIDATION_ERROR",
          parsedRows.error.flatten()
        );
      }

      validatedRows = parsedRows.data;
    } else if (Array.isArray(req.body)) {
      const parsed = bulkImportArraySchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(
          400,
          "Invalid student import array",
          "VALIDATION_ERROR",
          parsed.error.flatten()
        );
      }
      validatedRows = parsed.data;
    } else {
      const parsed = bulkImportJsonSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(
          400,
          "Invalid import payload. Provide a CSV file or JSON array of { fullName, email, batchId }.",
          "VALIDATION_ERROR",
          parsed.error.flatten()
        );
      }
      validatedRows = parsed.data.students;
    }

    const meta = getRequestMeta(req);
    const result = await adminService.bulkImportStudents(
      validatedRows,
      { id: req.user.id, role: req.user.role },
      meta
    );

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function getAuditLogs(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = req.query as unknown as AuditLogsQueryInput;
    const data = await adminService.listAuditLogs(query);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function getMentors(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const mentors = await adminService.listActiveMentors();
    res.status(200).json({ mentors });
  } catch (err) {
    next(err);
  }
}

export async function getBatchMentors(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { batchId } = req.params as { batchId: string };
    const mentors = await adminService.listBatchMentors(batchId);
    res.status(200).json({ mentors });
  } catch (err) {
    next(err);
  }
}

export async function assignBatchMentor(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }
    const { batchId } = req.params as { batchId: string };
    const { mentorId } = req.body as { mentorId: string };
    const meta = getRequestMeta(req);

    const assignment = await adminService.assignMentorToBatch(
      batchId,
      mentorId,
      { id: req.user.id, role: req.user.role },
      meta
    );

    res.status(201).json({ mentor: assignment });
  } catch (err) {
    next(err);
  }
}

export async function removeBatchMentor(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }
    const { batchId, mentorId } = req.params as {
      batchId: string;
      mentorId: string;
    };
    const meta = getRequestMeta(req);

    await adminService.removeMentorFromBatch(
      batchId,
      mentorId,
      { id: req.user.id, role: req.user.role },
      meta
    );

    res.status(200).json({ message: "Mentor unassigned from batch" });
  } catch (err) {
    next(err);
  }
}

export async function getBatchStudents(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { batchId } = req.params as { batchId: string };
    const { page, limit } = req.query as unknown as {
      page: number;
      limit: number;
    };
    const data = await adminService.listBatchStudents(batchId, page, limit);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function updateUserStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }
    const { userId } = req.params as { userId: string };
    const { isActive } = req.body as { isActive: boolean };
    const meta = getRequestMeta(req);

    const user = await adminService.updateUserStatus(
      userId,
      isActive,
      { id: req.user.id, role: req.user.role },
      meta
    );

    res.status(200).json({ user });
  } catch (err) {
    next(err);
  }
}
