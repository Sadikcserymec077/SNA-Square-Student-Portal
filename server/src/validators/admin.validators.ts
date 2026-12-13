import { BatchStatus } from "@prisma/client";
import { z } from "zod";

export const createBatchSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3, "Batch code must be at least 3 characters")
      .max(50, "Batch code must not exceed 50 characters")
      .regex(
        /^[A-Za-z0-9_-]+$/,
        "Batch code may only contain letters, numbers, hyphens, and underscores"
      ),
    name: z
      .string()
      .trim()
      .min(3, "Batch name must be at least 3 characters")
      .max(120, "Batch name must not exceed 120 characters"),
    startDate: z.coerce.date({
      required_error: "Start date is required",
      invalid_type_error: "Invalid start date",
    }),
    endDate: z.coerce.date({
      required_error: "End date is required",
      invalid_type_error: "Invalid end date",
    }),
    status: z.nativeEnum(BatchStatus).optional().default(BatchStatus.UPCOMING),
  })
  .strict()
  .refine((data) => data.endDate > data.startDate, {
    message: "End date must be after start date",
    path: ["endDate"],
  });

export const bulkImportRowSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(120, "Full name must not exceed 120 characters"),
    email: z.string().trim().email("Valid email is required").max(254),
    batchId: z.string().trim().uuid("batchId must be a valid UUID"),
  })
  .strict();

export const bulkImportJsonSchema = z
  .object({
    students: z
      .array(bulkImportRowSchema)
      .min(1, "At least one student row is required")
      .max(500, "Cannot import more than 500 students at once"),
  })
  .strict();

export const auditLogsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    action: z.string().trim().max(80).optional(),
  })
  .strict();

export type CreateBatchInput = z.infer<typeof createBatchSchema>;
export type BulkImportRowInput = z.infer<typeof bulkImportRowSchema>;
export type AuditLogsQueryInput = z.infer<typeof auditLogsQuerySchema>;
