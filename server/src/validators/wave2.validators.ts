import { AttendanceStatus, DoubtStatus } from "@prisma/client";
import { z } from "zod";

const DATE_YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const optionalTrimmedNullable = (maxLen: number) =>
  z.preprocess(
    (val) => (val === "" ? null : val),
    z.string().trim().max(maxLen).nullable().optional()
  );

export const submissionIdParamSchema = z
  .object({
    submissionId: z.string().trim().uuid("Invalid submission ID"),
  })
  .strict();

export const leaveIdParamSchema = z
  .object({
    leaveId: z.string().trim().uuid("Invalid leave request ID"),
  })
  .strict();

export const doubtIdParamSchema = z
  .object({
    doubtId: z.string().trim().uuid("Invalid doubt ID"),
  })
  .strict();

export const rubricScoresSchema = z
  .object({
    functionality: z.coerce.number().int().min(0).max(40),
    quality: z.coerce.number().int().min(0).max(25),
    gitHygiene: z.coerce.number().int().min(0).max(15),
    timeliness: z.coerce.number().int().min(0).max(20),
  })
  .strict();

export const gradeSubmissionBodySchema = z
  .object({
    action: z.enum(["GRADE", "REQUEST_CHANGES"]),
    rubricScores: rubricScoresSchema.optional(),
    mentorFeedback: z
      .string()
      .trim()
      .min(2, "Feedback is required")
      .max(2000, "Feedback must not exceed 2000 characters"),
  })
  .strict()
  .refine(
    (data) => data.action !== "GRADE" || Boolean(data.rubricScores),
    {
      message: "Rubric scores are required when publishing a grade",
      path: ["rubricScores"],
    }
  );

export const attendanceDateQuerySchema = z
  .object({
    date: z
      .string()
      .trim()
      .regex(DATE_YMD_REGEX, "Date must use YYYY-MM-DD format"),
  })
  .strict();

export const markAttendanceBodySchema = z
  .object({
    sessionDate: z
      .string()
      .trim()
      .regex(DATE_YMD_REGEX, "sessionDate must use YYYY-MM-DD format"),
    records: z
      .array(
        z
          .object({
            studentId: z.string().trim().uuid("Invalid student ID"),
            status: z.nativeEnum(AttendanceStatus),
          })
          .strict()
      )
      .min(1, "At least one attendance record is required")
      .max(500),
  })
  .strict();

export const createLeaveBodySchema = z
  .object({
    fromDate: z
      .string()
      .trim()
      .regex(DATE_YMD_REGEX, "fromDate must use YYYY-MM-DD format"),
    toDate: z
      .string()
      .trim()
      .regex(DATE_YMD_REGEX, "toDate must use YYYY-MM-DD format"),
    reason: z
      .string()
      .trim()
      .min(5, "Please provide a brief reason (at least 5 characters)")
      .max(500, "Reason must not exceed 500 characters"),
  })
  .strict()
  .refine((data) => data.toDate >= data.fromDate, {
    message: "End date must be on or after start date",
    path: ["toDate"],
  });

export const reviewLeaveBodySchema = z
  .object({
    status: z.enum(["APPROVED", "REJECTED"]),
    reviewNote: optionalTrimmedNullable(500),
  })
  .strict();

export const createDoubtBodySchema = z
  .object({
    moduleId: z.preprocess(
      (val) => (val === "" ? null : val),
      z.string().trim().uuid("Invalid module ID").nullable().optional()
    ),
    title: z
      .string()
      .trim()
      .min(3, "Title must be at least 3 characters")
      .max(160),
    description: z
      .string()
      .trim()
      .min(5, "Description must be at least 5 characters")
      .max(3000),
    codeSnippet: z.preprocess(
      (val) => (val === "" ? null : val),
      z.string().max(4000).nullable().optional()
    ),
    screenshotObjectKey: optionalTrimmedNullable(512),
  })
  .strict();

export const updateDoubtBodySchema = z
  .object({
    status: z.nativeEnum(DoubtStatus).optional(),
    mentorReply: optionalTrimmedNullable(3000),
    isFaq: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export const createAnnouncementBodySchema = z
  .object({
    title: z.string().trim().min(2, "Title is required").max(160),
    body: z.string().trim().min(2, "Message body is required").max(5000),
    isPinned: z.boolean().optional().default(false),
    isGlobal: z.boolean().optional().default(false),
  })
  .strict();

export type GradeSubmissionInput = z.infer<typeof gradeSubmissionBodySchema>;
export type MarkAttendanceInput = z.infer<typeof markAttendanceBodySchema>;
export type CreateLeaveInput = z.infer<typeof createLeaveBodySchema>;
export type ReviewLeaveInput = z.infer<typeof reviewLeaveBodySchema>;
export type CreateDoubtInput = z.infer<typeof createDoubtBodySchema>;
export type UpdateDoubtInput = z.infer<typeof updateDoubtBodySchema>;
export type CreateAnnouncementInput = z.infer<
  typeof createAnnouncementBodySchema
>;
