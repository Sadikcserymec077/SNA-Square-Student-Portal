import { SquadRole } from "@prisma/client";
import { z } from "zod";
import { safeHttpsUrlSchema } from "../utils/urlValidator";

const DATE_YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const optionalSafeUrl = z.preprocess(
  (val) => (val === "" ? null : val),
  safeHttpsUrlSchema.nullable().optional()
);

const optionalTrimmedNullable = (maxLen: number) =>
  z.preprocess(
    (val) => (val === "" ? null : val),
    z.string().trim().max(maxLen).nullable().optional()
  );

export const testIdParamSchema = z
  .object({
    testId: z.string().trim().uuid("Invalid test ID"),
  })
  .strict();

export const slotIdParamSchema = z
  .object({
    slotId: z.string().trim().uuid("Invalid slot ID"),
  })
  .strict();

export const squadIdParamSchema = z
  .object({
    squadId: z.string().trim().uuid("Invalid squad ID"),
  })
  .strict();

export const credentialIdParamSchema = z
  .object({
    credentialId: z
      .string()
      .trim()
      .min(5)
      .max(40)
      .regex(/^[A-Za-z0-9-]+$/, "Invalid credential ID format"),
  })
  .strict();

export const createPracticalTestBodySchema = z
  .object({
    weekNumber: z.coerce.number().int().min(1).max(12),
    title: z.string().trim().min(2, "Title is required").max(160),
    maxMarks: z.coerce.number().int().min(1).max(1000).default(100),
    scheduledDate: z
      .string()
      .trim()
      .regex(DATE_YMD_REGEX, "scheduledDate must use YYYY-MM-DD format"),
    isPublished: z.boolean().optional().default(false),
  })
  .strict();

export const bulkPracticalScoresBodySchema = z
  .object({
    scores: z
      .array(
        z
          .object({
            studentId: z.string().trim().uuid("Invalid student ID"),
            marksObtained: z.coerce.number().int().min(0).max(1000),
            remarks: optionalTrimmedNullable(500),
          })
          .strict()
      )
      .min(1, "At least one score entry is required")
      .max(500),
  })
  .strict();

export const createVivaSlotBodySchema = z
  .object({
    mentorId: z.string().trim().uuid("Invalid mentor ID").optional(),
    startsAt: z.coerce.date({
      required_error: "Start date and time are required",
      invalid_type_error: "Invalid start time",
    }),
    durationMinutes: z.coerce.number().int().min(10).max(120).default(15),
    meetingUrl: safeHttpsUrlSchema,
  })
  .strict();

export const evaluateVivaBodySchema = z
  .object({
    score: z.coerce.number().int().min(0).max(100),
    feedback: z.string().trim().min(2, "Feedback is required").max(2000),
    status: z.enum(["COMPLETED", "CANCELLED"]).optional().default("COMPLETED"),
  })
  .strict();

export const squadMilestoneSchema = z
  .object({
    id: z.string().trim().min(1).max(40),
    title: z.string().trim().min(2).max(160),
    done: z.boolean(),
  })
  .strict();

export const squadMemberInputSchema = z
  .object({
    studentId: z.string().trim().uuid("Invalid student ID"),
    squadRole: z.nativeEnum(SquadRole).default(SquadRole.FULL_STACK),
  })
  .strict();

export const createSquadBodySchema = z
  .object({
    name: z.string().trim().min(2, "Squad name is required").max(100),
    projectTitle: z
      .string()
      .trim()
      .min(2, "Project title is required")
      .max(200),
    githubRepoUrl: optionalSafeUrl,
    sprintMilestones: z.array(squadMilestoneSchema).max(30).optional(),
    mentorNotes: optionalTrimmedNullable(2000),
    members: z.array(squadMemberInputSchema).max(20).optional(),
  })
  .strict();

export const updateSquadBodySchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    projectTitle: z.string().trim().min(2).max(200).optional(),
    githubRepoUrl: optionalSafeUrl,
    sprintMilestones: z.array(squadMilestoneSchema).max(30).optional(),
    mentorNotes: optionalTrimmedNullable(2000),
    members: z.array(squadMemberInputSchema).max(20).optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field must be provided",
  });

export const toggleSquadMilestoneBodySchema = z
  .object({
    milestoneId: z.string().trim().min(1).max(40),
    done: z.boolean(),
  })
  .strict();

export const exportQuerySchema = z
  .object({
    type: z.enum(["attendance", "marksheet", "shortlist"]),
  })
  .strict();

export const issueCertificatesBodySchema = z
  .object({
    studentIds: z.array(z.string().trim().uuid()).max(500).optional(),
  })
  .strict();

export type CreatePracticalTestInput = z.infer<
  typeof createPracticalTestBodySchema
>;
export type BulkPracticalScoresInput = z.infer<
  typeof bulkPracticalScoresBodySchema
>;
export type CreateVivaSlotInput = z.infer<typeof createVivaSlotBodySchema>;
export type EvaluateVivaInput = z.infer<typeof evaluateVivaBodySchema>;
export type CreateSquadInput = z.infer<typeof createSquadBodySchema>;
export type UpdateSquadInput = z.infer<typeof updateSquadBodySchema>;
export type ToggleSquadMilestoneInput = z.infer<
  typeof toggleSquadMilestoneBodySchema
>;
