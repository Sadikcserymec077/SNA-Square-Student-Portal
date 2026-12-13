import { LiveSessionStatus } from "@prisma/client";
import { z } from "zod";
import {
  resourceLinksArraySchema,
  safeHttpsUrlSchema,
} from "../utils/urlValidator";

export const moduleIdParamSchema = z
  .object({
    moduleId: z.string().trim().uuid("Invalid module ID"),
  })
  .strict();

export const lessonIdParamSchema = z
  .object({
    lessonId: z.string().trim().uuid("Invalid lesson ID"),
  })
  .strict();

export const sessionIdParamSchema = z
  .object({
    sessionId: z.string().trim().uuid("Invalid session ID"),
  })
  .strict();

export const createModuleBodySchema = z
  .object({
    monthNumber: z.coerce.number().int().min(1).max(3),
    weekNumber: z.coerce.number().int().min(1).max(12),
    title: z.string().trim().min(2, "Module title is required").max(160),
    description: z.string().trim().max(1000).nullable().optional(),
    sortOrder: z.coerce.number().int().min(1).max(100).optional(),
    isPublished: z.boolean().optional().default(false),
  })
  .strict();

export const updateModuleBodySchema = z
  .object({
    monthNumber: z.coerce.number().int().min(1).max(3).optional(),
    weekNumber: z.coerce.number().int().min(1).max(12).optional(),
    title: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    sortOrder: z.coerce.number().int().min(1).max(100).optional(),
    isPublished: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

const optionalSafeUrl = z.preprocess(
  (val) => (val === "" ? null : val),
  safeHttpsUrlSchema.nullable().optional()
);

export const createLessonBodySchema = z
  .object({
    dayNumber: z.coerce.number().int().min(1).max(6),
    title: z.string().trim().min(2, "Lesson title is required").max(160),
    summary: z.string().trim().max(2000).nullable().optional(),
    recordingUrl: optionalSafeUrl,
    slidesUrl: optionalSafeUrl,
    starterRepoUrl: optionalSafeUrl,
    resourceLinks: resourceLinksArraySchema.nullable().optional(),
    sortOrder: z.coerce.number().int().min(1).max(100).optional(),
    isPublished: z.boolean().optional().default(false),
  })
  .strict();

export const updateLessonBodySchema = z
  .object({
    dayNumber: z.coerce.number().int().min(1).max(6).optional(),
    title: z.string().trim().min(2).max(160).optional(),
    summary: z.string().trim().max(2000).nullable().optional(),
    recordingUrl: optionalSafeUrl,
    slidesUrl: optionalSafeUrl,
    starterRepoUrl: optionalSafeUrl,
    resourceLinks: resourceLinksArraySchema.nullable().optional(),
    sortOrder: z.coerce.number().int().min(1).max(100).optional(),
    isPublished: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export const createLiveSessionBodySchema = z
  .object({
    title: z.string().trim().min(2, "Session title is required").max(160),
    description: z.string().trim().max(1000).nullable().optional(),
    scheduledAt: z.coerce.date({
      required_error: "Scheduled date and time are required",
      invalid_type_error: "Invalid scheduled date and time",
    }),
    durationMinutes: z.coerce.number().int().min(15).max(480).default(90),
    meetingUrl: safeHttpsUrlSchema,
    lessonId: z.string().trim().uuid().nullable().optional(),
    mentorId: z.string().trim().uuid().nullable().optional(),
    recordingUrl: optionalSafeUrl,
    status: z
      .nativeEnum(LiveSessionStatus)
      .optional()
      .default(LiveSessionStatus.SCHEDULED),
  })
  .strict();

export const updateLiveSessionBodySchema = z
  .object({
    title: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    scheduledAt: z.coerce.date().optional(),
    durationMinutes: z.coerce.number().int().min(15).max(480).optional(),
    meetingUrl: safeHttpsUrlSchema.optional(),
    lessonId: z.string().trim().uuid().nullable().optional(),
    mentorId: z.string().trim().uuid().nullable().optional(),
    recordingUrl: optionalSafeUrl,
    status: z.nativeEnum(LiveSessionStatus).optional(),
    syncToLesson: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export type CreateModuleInput = z.infer<typeof createModuleBodySchema>;
export type UpdateModuleInput = z.infer<typeof updateModuleBodySchema>;
export type CreateLessonInput = z.infer<typeof createLessonBodySchema>;
export type UpdateLessonInput = z.infer<typeof updateLessonBodySchema>;
export type CreateLiveSessionInput = z.infer<
  typeof createLiveSessionBodySchema
>;
export type UpdateLiveSessionInput = z.infer<
  typeof updateLiveSessionBodySchema
>;
