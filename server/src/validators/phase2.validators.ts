import { ChecklistStatus, OperatingSystem } from "@prisma/client";
import { z } from "zod";

export const fileUploadBodySchema = z
  .object({
    docType: z.enum(["resume", "collegeId", "doubt"]),
  })
  .strict();

export const fileAccessQuerySchema = z
  .object({
    docType: z.enum(["resume", "collegeId", "doubt"]),
    studentId: z.string().trim().uuid("studentId must be a valid UUID").optional(),
    doubtId: z.string().trim().uuid("doubtId must be a valid UUID").optional(),
  })
  .strict();

export const localDownloadParamsSchema = z
  .object({
    token: z
      .string()
      .trim()
      .min(10)
      .max(1024)
      .regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/, "Invalid download token"),
  })
  .strict();

export const onboardingUpdateSchema = z
  .object({
    phone: z
      .string()
      .trim()
      .regex(/^\d{10,15}$/, "Phone number must contain 10 to 15 digits"),
    city: z.string().trim().min(2, "City is required").max(100),
    collegeName: z
      .string()
      .trim()
      .min(2, "College name is required")
      .max(160),
    degreeBranch: z
      .string()
      .trim()
      .min(2, "Degree & branch is required")
      .max(120),
    graduationYear: z.coerce
      .number()
      .int("Graduation year must be a whole number")
      .min(2020, "Graduation year must be 2020 or later")
      .max(2032, "Graduation year must be 2032 or earlier"),
    githubUsername: z
      .string()
      .trim()
      .regex(
        /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/,
        "Invalid GitHub username format"
      ),
    linkedinUrl: z
      .string()
      .trim()
      .url("Valid LinkedIn URL is required")
      .max(255)
      .refine(
        (url) =>
          url.startsWith("https://www.linkedin.com/in/") ||
          url.startsWith("https://linkedin.com/in/"),
        "LinkedIn URL must start with https://www.linkedin.com/in/ or https://linkedin.com/in/"
      ),
    primaryOs: z.nativeEnum(OperatingSystem).optional(),
    laptopSpecs: z
      .string()
      .trim()
      .min(3, "Laptop specifications are required")
      .max(250)
      .optional(),
    ndaAccepted: z.literal(true, {
      errorMap: () => ({
        message: "You must accept the Internship Code of Conduct & NDA",
      }),
    }),
  })
  .strict();

export const checklistItemParamsSchema = z
  .object({
    itemId: z.string().trim().uuid("itemId must be a valid UUID"),
  })
  .strict();

export const checklistUpdateBodySchema = z
  .object({
    status: z.nativeEnum(ChecklistStatus),
    studentNote: z
      .string()
      .trim()
      .max(500, "Note must not exceed 500 characters")
      .nullable()
      .optional(),
  })
  .strict();

export const batchIdParamSchema = z
  .object({
    batchId: z.string().trim().uuid("batchId must be a valid UUID"),
  })
  .strict();

export const assignMentorBodySchema = z
  .object({
    mentorId: z.string().trim().uuid("mentorId must be a valid UUID"),
  })
  .strict();

export const batchMentorParamsSchema = z
  .object({
    batchId: z.string().trim().uuid("batchId must be a valid UUID"),
    mentorId: z.string().trim().uuid("mentorId must be a valid UUID"),
  })
  .strict();

export const batchStudentsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const userIdParamSchema = z
  .object({
    userId: z.string().trim().uuid("userId must be a valid UUID"),
  })
  .strict();

export const updateUserStatusBodySchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict();

export type FileDocType = "resume" | "collegeId" | "doubt";
export type OnboardingUpdateInput = z.infer<typeof onboardingUpdateSchema>;
export type ChecklistUpdateInput = z.infer<typeof checklistUpdateBodySchema>;
