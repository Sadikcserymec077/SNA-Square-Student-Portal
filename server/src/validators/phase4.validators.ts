import { AssignmentType } from "@prisma/client";
import { z } from "zod";
import { safeHttpsUrlSchema } from "../utils/urlValidator";

const optionalSafeUrl = z.preprocess(
  (val) => (val === "" ? null : val),
  safeHttpsUrlSchema.nullable().optional()
);

const optionalModuleId = z.preprocess(
  (val) => (val === "" ? null : val),
  z.string().trim().uuid("Invalid module ID").nullable().optional()
);

export const assignmentIdParamSchema = z
  .object({
    assignmentId: z.string().trim().uuid("Invalid assignment ID"),
  })
  .strict();

export const updateBatchGithubOrgBodySchema = z
  .object({
    githubOrgName: z.preprocess(
      (val) => (val === "" ? null : val),
      z
        .string()
        .trim()
        .regex(
          /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/,
          "Invalid GitHub organization name"
        )
        .nullable()
    ),
  })
  .strict();

export const studentSubmitBodySchema = z
  .object({
    prUrl: z
      .string()
      .trim()
      .min(1, "Pull Request URL is required")
      .max(2048, "URL is too long"),
    liveUrl: optionalSafeUrl,
    demoVideoUrl: optionalSafeUrl,
    studentNotes: z.preprocess(
      (val) => (val === "" ? null : val),
      z
        .string()
        .trim()
        .max(1000, "Notes must not exceed 1000 characters")
        .nullable()
        .optional()
    ),
  })
  .strict();

export const createAssignmentBodySchema = z
  .object({
    moduleId: optionalModuleId,
    title: z.string().trim().min(2, "Title is required").max(160),
    description: z
      .string()
      .trim()
      .min(2, "Instructions are required")
      .max(10000),
    type: z
      .nativeEnum(AssignmentType)
      .optional()
      .default(AssignmentType.WEEKLY_TASK),
    githubClassroomUrl: optionalSafeUrl,
    requireLiveUrl: z.boolean().optional().default(false),
    requireDemoVideo: z.boolean().optional().default(false),
    maxMarks: z.coerce.number().int().min(1).max(1000).optional().default(100),
    dueAt: z.coerce.date({
      required_error: "Due date and time are required",
      invalid_type_error: "Invalid due date",
    }),
    allowLateSubmission: z.boolean().optional().default(true),
    isPublished: z.boolean().optional().default(false),
  })
  .strict();

export const updateAssignmentBodySchema = z
  .object({
    moduleId: optionalModuleId,
    title: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().min(2).max(10000).optional(),
    type: z.nativeEnum(AssignmentType).optional(),
    githubClassroomUrl: optionalSafeUrl,
    requireLiveUrl: z.boolean().optional(),
    requireDemoVideo: z.boolean().optional(),
    maxMarks: z.coerce.number().int().min(1).max(1000).optional(),
    dueAt: z.coerce.date().optional(),
    allowLateSubmission: z.boolean().optional(),
    isPublished: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export type StudentSubmitInput = z.infer<typeof studentSubmitBodySchema>;
export type CreateAssignmentInput = z.infer<typeof createAssignmentBodySchema>;
export type UpdateAssignmentInput = z.infer<typeof updateAssignmentBodySchema>;
