import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { v2 as cloudinary } from "cloudinary";
import { Role } from "@prisma/client";
import { env } from "../config/env";
import { logger } from "../config/logger";
import { prisma } from "../config/prisma";
import { logAuditEvent, RequestMeta } from "../utils/audit";
import { AppError } from "../utils/errors";
import { FileDocType } from "../validators/phase2.validators";

const LOCAL_UPLOAD_ROOT = path.resolve(__dirname, "../../private_uploads");
const SIGNED_URL_EXPIRY_SECONDS = 60;

type AllowedExt = "pdf" | "png" | "jpg";

const MIME_BY_EXT: Record<AllowedExt, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
};

interface DetectedFileType {
  ext: AllowedExt;
  contentType: string;
}

interface LocalDownloadTokenPayload {
  key: string;
  uid: string;
  exp: number;
  ext: AllowedExt;
  contentType: string;
}

let cachedS3Client: S3Client | null = null;
let configuredCloudinaryKey: string | null = null;

function getR2Client(): S3Client {
  if (!cachedS3Client) {
    cachedS3Client = new S3Client({
      region: "auto",
      endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: env.R2_ACCESS_KEY_ID,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      },
    });
  }
  return cachedS3Client;
}

export function ensureCloudinaryConfigured(): void {
  const cloudName = env.CLOUDINARY_CLOUD_NAME.trim();
  const apiKey = env.CLOUDINARY_API_KEY.trim();
  const apiSecret = env.CLOUDINARY_API_SECRET.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    throw new AppError(
      500,
      "Cloudinary storage is misconfigured: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are required.",
      "CLOUDINARY_CONFIG_ERROR"
    );
  }

  const cacheKey = `${cloudName}:${apiKey}:${apiSecret}`;
  if (configuredCloudinaryKey !== cacheKey) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    configuredCloudinaryKey = cacheKey;
  }
}

export function parseCloudinaryObjectKey(
  objectKey: string
): { publicId: string; format: AllowedExt } | null {
  const match = /^cloudinary:(.+):(pdf|png|jpg)$/.exec(objectKey);
  if (!match) {
    return null;
  }
  return {
    publicId: match[1],
    format: match[2] as AllowedExt,
  };
}

function isPdfBuffer(buf: Buffer): boolean {
  return (
    buf.length >= 5 &&
    buf[0] === 0x25 && // %
    buf[1] === 0x50 && // P
    buf[2] === 0x44 && // D
    buf[3] === 0x46 && // F
    buf[4] === 0x2d // -
  );
}

function isPngBuffer(buf: Buffer): boolean {
  return (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  );
}

function isJpegBuffer(buf: Buffer): boolean {
  return (
    buf.length >= 3 &&
    buf[0] === 0xff &&
    buf[1] === 0xd8 &&
    buf[2] === 0xff
  );
}

export function detectAllowedMagicType(
  buffer: Buffer,
  docType: FileDocType
): DetectedFileType {
  if (docType === "resume") {
    if (isPdfBuffer(buffer)) {
      return { ext: "pdf", contentType: MIME_BY_EXT.pdf };
    }
    throw new AppError(
      400,
      "Please upload a valid PDF file",
      "INVALID_FILE_SIGNATURE"
    );
  }

  if (isPdfBuffer(buffer)) {
    return { ext: "pdf", contentType: MIME_BY_EXT.pdf };
  }
  if (isPngBuffer(buffer)) {
    return { ext: "png", contentType: MIME_BY_EXT.png };
  }
  if (isJpegBuffer(buffer)) {
    return { ext: "jpg", contentType: MIME_BY_EXT.jpg };
  }

  throw new AppError(
    400,
    "Please upload a valid PDF, PNG, or JPEG file",
    "INVALID_FILE_SIGNATURE"
  );
}

function resolveSafeLocalPath(objectKey: string): string {
  const normalized = objectKey.replace(/^\/+/, "");
  const resolved = path.resolve(LOCAL_UPLOAD_ROOT, normalized);
  if (!resolved.startsWith(LOCAL_UPLOAD_ROOT + path.sep)) {
    throw new AppError(400, "Invalid storage key", "INVALID_STORAGE_KEY");
  }
  return resolved;
}

function sanitizeOriginalFilename(name: string): string {
  const base = path.basename(name || "document");
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
}

function inferExtFromObjectKey(objectKey: string): AllowedExt {
  const parsedCloudinary = parseCloudinaryObjectKey(objectKey);
  if (parsedCloudinary) {
    return parsedCloudinary.format;
  }

  const lower = objectKey.toLowerCase();
  if (lower.endsWith(".png")) return "png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "jpg";
  return "pdf";
}

async function uploadBufferToCloudinary(
  publicId: string,
  buffer: Buffer
): Promise<string> {
  ensureCloudinaryConfigured();

  return new Promise<string>((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        resource_type: "image",
        type: "private",
        public_id: publicId,
        overwrite: false,
      },
      (error, result) => {
        if (error || !result?.public_id) {
          reject(
            new AppError(
              502,
              "Failed to store file securely. Please try again.",
              "CLOUDINARY_UPLOAD_FAILED"
            )
          );
          return;
        }
        resolve(result.public_id);
      }
    );

    uploadStream.end(buffer);
  });
}

function createCloudinarySignedUrl(
  objectKey: string,
  expiresInSeconds = SIGNED_URL_EXPIRY_SECONDS
): string {
  const parsed = parseCloudinaryObjectKey(objectKey);
  if (!parsed) {
    throw new AppError(400, "Invalid storage key", "INVALID_STORAGE_KEY");
  }

  ensureCloudinaryConfigured();

  return cloudinary.utils.private_download_url(parsed.publicId, parsed.format, {
    resource_type: "image",
    type: "private",
    expires_at: Math.floor(Date.now() / 1000) + expiresInSeconds,
    attachment: false,
  });
}

export async function createSignedAccessUrl(
  objectKey: string,
  actorId: string,
  ext: AllowedExt,
  contentType: string
): Promise<string> {
  if (objectKey.startsWith("cloudinary:")) {
    return createCloudinarySignedUrl(objectKey, SIGNED_URL_EXPIRY_SECONDS);
  }

  if (env.STORAGE_DRIVER === "r2") {
    const client = getR2Client();
    const command = new GetObjectCommand({
      Bucket: env.R2_BUCKET_NAME,
      Key: objectKey,
      ResponseContentDisposition: `inline; filename="document.${ext}"`,
      ResponseContentType: contentType,
    });
    return getSignedUrl(client, command, {
      expiresIn: SIGNED_URL_EXPIRY_SECONDS,
    });
  }

  const token = signLocalDownloadToken({
    key: objectKey,
    uid: actorId,
    exp: Date.now() + SIGNED_URL_EXPIRY_SECONDS * 1000,
    ext,
    contentType,
  });
  return `/api/files/local-download/${token}`;
}

export async function storeValidatedObject(
  studentId: string,
  docType: FileDocType,
  ext: AllowedExt,
  buffer: Buffer,
  contentType: string
): Promise<string> {
  if (env.STORAGE_DRIVER === "cloudinary") {
    // Cloudinary image resources omit the extension in public_id; persist format in the wrapper key.
    const publicId = `private/students/${studentId}/${docType}-${crypto.randomUUID()}`;
    const storedPublicId = await uploadBufferToCloudinary(publicId, buffer);
    return `cloudinary:${storedPublicId}:${ext}`;
  }

  const subDir = docType === "doubt" ? "doubts" : "students";
  const objectKey = `private/${subDir}/${studentId}/${docType}-${crypto.randomUUID()}.${ext}`;
  await putObject(objectKey, buffer, contentType);
  return objectKey;
}

async function putObject(
  objectKey: string,
  buffer: Buffer,
  contentType: string
): Promise<void> {
  if (env.STORAGE_DRIVER === "r2") {
    const client = getR2Client();
    await client.send(
      new PutObjectCommand({
        Bucket: env.R2_BUCKET_NAME,
        Key: objectKey,
        Body: buffer,
        ContentType: contentType,
      })
    );
    return;
  }

  const targetPath = resolveSafeLocalPath(objectKey);
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, buffer);
}

export async function deleteObjectQuietly(objectKey: string): Promise<void> {
  try {
    if (objectKey.startsWith("cloudinary:")) {
      const parsed = parseCloudinaryObjectKey(objectKey);
      if (parsed) {
        ensureCloudinaryConfigured();
        await cloudinary.uploader.destroy(parsed.publicId, {
          resource_type: "image",
          type: "private",
          invalidate: true,
        });
      }
      return;
    }

    if (env.STORAGE_DRIVER === "r2") {
      const client = getR2Client();
      await client.send(
        new DeleteObjectCommand({
          Bucket: env.R2_BUCKET_NAME,
          Key: objectKey,
        })
      );
      return;
    }

    const targetPath = resolveSafeLocalPath(objectKey);
    await fs.unlink(targetPath);
  } catch (err) {
    logger.warn({ err, objectKey }, "Failed to delete superseded object");
  }
}

function signLocalDownloadToken(payload: LocalDownloadTokenPayload): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf-8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", env.FILE_SIGNING_SECRET)
    .update(encodedPayload)
    .digest("base64url");
  return `${encodedPayload}.${sig}`;
}

export function verifyLocalDownloadToken(
  token: string
): LocalDownloadTokenPayload {
  const parts = token.split(".");
  if (parts.length !== 2) {
    throw new AppError(403, "Invalid download token", "INVALID_DOWNLOAD_TOKEN");
  }

  const [encodedPayload, providedSig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", env.FILE_SIGNING_SECRET)
    .update(encodedPayload)
    .digest("base64url");

  const providedBuf = Buffer.from(providedSig, "utf-8");
  const expectedBuf = Buffer.from(expectedSig, "utf-8");

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    throw new AppError(403, "Invalid download signature", "INVALID_DOWNLOAD_TOKEN");
  }

  let parsed: LocalDownloadTokenPayload;
  try {
    parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf-8")
    ) as LocalDownloadTokenPayload;
  } catch {
    throw new AppError(403, "Malformed download token", "INVALID_DOWNLOAD_TOKEN");
  }

  if (
    !parsed ||
    typeof parsed.key !== "string" ||
    typeof parsed.uid !== "string" ||
    typeof parsed.exp !== "number" ||
    typeof parsed.ext !== "string" ||
    typeof parsed.contentType !== "string"
  ) {
    throw new AppError(403, "Malformed download token", "INVALID_DOWNLOAD_TOKEN");
  }

  if (parsed.exp <= Date.now()) {
    throw new AppError(403, "Signed download URL has expired", "TOKEN_EXPIRED");
  }

  return parsed;
}

export async function uploadStudentDocument(
  studentId: string,
  docType: FileDocType,
  file: Express.Multer.File,
  meta: RequestMeta
): Promise<{
  docType: FileDocType;
  uploaded: true;
  originalName: string;
  objectKey?: string;
}> {
  const detected = detectAllowedMagicType(file.buffer, docType);
  const sanitizedOriginal = sanitizeOriginalFilename(file.originalname);

  if (docType === "doubt") {
    const objectKey = await storeValidatedObject(
      studentId,
      docType,
      detected.ext,
      file.buffer,
      detected.contentType
    );

    await logAuditEvent({
      actorId: studentId,
      actorRole: Role.STUDENT,
      action: "FILE_UPLOADED",
      targetType: "DoubtAttachment",
      targetId: studentId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: {
        docType,
        ext: detected.ext,
        sizeBytes: file.size,
        storageDriver: env.STORAGE_DRIVER,
      },
    });

    return {
      docType,
      uploaded: true,
      originalName: sanitizedOriginal,
      objectKey,
    };
  }

  const existingProfile = await prisma.studentProfile.findUnique({
    where: { userId: studentId },
    select: {
      resumeObjectKey: true,
      collegeIdObjectKey: true,
    },
  });

  const previousKey =
    docType === "resume"
      ? existingProfile?.resumeObjectKey
      : existingProfile?.collegeIdObjectKey;

  const objectKey = await storeValidatedObject(
    studentId,
    docType,
    detected.ext,
    file.buffer,
    detected.contentType
  );

  await prisma.$transaction(async (tx) => {
    await tx.studentProfile.upsert({
      where: { userId: studentId },
      update:
        docType === "resume"
          ? {
              resumeObjectKey: objectKey,
              resumeOriginalName: sanitizedOriginal,
            }
          : {
              collegeIdObjectKey: objectKey,
              collegeIdOriginalName: sanitizedOriginal,
            },
      create:
        docType === "resume"
          ? {
              userId: studentId,
              resumeObjectKey: objectKey,
              resumeOriginalName: sanitizedOriginal,
              onboardingCompleted: false,
            }
          : {
              userId: studentId,
              collegeIdObjectKey: objectKey,
              collegeIdOriginalName: sanitizedOriginal,
              onboardingCompleted: false,
            },
    });

    await logAuditEvent(
      {
        actorId: studentId,
        actorRole: Role.STUDENT,
        action: "FILE_UPLOADED",
        targetType: "StudentProfile",
        targetId: studentId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          docType,
          ext: detected.ext,
          sizeBytes: file.size,
          storageDriver: env.STORAGE_DRIVER,
        },
      },
      tx
    );
  });

  if (previousKey && previousKey !== objectKey) {
    void deleteObjectQuietly(previousKey);
  }

  return {
    docType,
    uploaded: true,
    originalName: sanitizedOriginal,
  };
}

export async function generateSignedFileAccess(
  actor: { id: string; role: Role; batchId?: string | null },
  docType: FileDocType,
  requestedStudentId: string | undefined,
  meta: RequestMeta,
  requestedDoubtId?: string
): Promise<{
  url: string;
  expiresInSeconds: number;
}> {
  if (docType === "doubt") {
    if (!requestedDoubtId) {
      throw new AppError(
        400,
        "doubtId query parameter is required",
        "VALIDATION_ERROR"
      );
    }

    const doubt = await prisma.doubtTicket.findUnique({
      where: { id: requestedDoubtId },
      select: {
        id: true,
        batchId: true,
        studentId: true,
        isFaq: true,
        screenshotObjectKey: true,
      },
    });

    if (!doubt || !doubt.screenshotObjectKey) {
      throw new AppError(404, "Attachment not found", "NOT_FOUND");
    }

    if (actor.role === Role.STUDENT) {
      const canAccess =
        doubt.studentId === actor.id ||
        (doubt.isFaq && actor.batchId && doubt.batchId === actor.batchId);
      if (!canAccess) {
        await logAuditEvent({
          actorId: actor.id,
          actorRole: actor.role,
          action: "FORBIDDEN_FILE_ACCESS",
          targetType: "DoubtAttachment",
          targetId: doubt.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { docType, reason: "student_doubt_access_denied" },
        });
        throw new AppError(403, "Access denied", "FORBIDDEN");
      }
    } else if (actor.role === Role.MENTOR) {
      const assignment = await prisma.batchMentor.findUnique({
        where: {
          batchId_mentorId: { batchId: doubt.batchId, mentorId: actor.id },
        },
        select: { id: true },
      });
      if (!assignment) {
        await logAuditEvent({
          actorId: actor.id,
          actorRole: actor.role,
          action: "FORBIDDEN_FILE_ACCESS",
          targetType: "DoubtAttachment",
          targetId: doubt.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { docType, reason: "mentor_not_assigned_to_batch" },
        });
        throw new AppError(
          403,
          "You are not assigned to this batch",
          "FORBIDDEN"
        );
      }
    }

    const objectKey = doubt.screenshotObjectKey;
    const ext = inferExtFromObjectKey(objectKey);
    const contentType = MIME_BY_EXT[ext];

    const url = await createSignedAccessUrl(objectKey, actor.id, ext, contentType);

    await logAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: "FILE_ACCESS_GRANTED",
      targetType: "DoubtAttachment",
      targetId: doubt.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: {
        docType,
        storageDriver: env.STORAGE_DRIVER,
        expiresInSeconds: SIGNED_URL_EXPIRY_SECONDS,
      },
    });

    return { url, expiresInSeconds: SIGNED_URL_EXPIRY_SECONDS };
  }

  let targetStudentId: string;

  if (actor.role === Role.STUDENT) {
    // Anti-IDOR: students always access only their own documents regardless of query params
    targetStudentId = actor.id;
  } else if (actor.role === Role.MENTOR) {
    if (docType !== "resume") {
      await logAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: "FORBIDDEN_FILE_ACCESS",
        targetType: "StudentDocument",
        targetId: requestedStudentId ?? null,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { docType, reason: "mentor_college_id_denied" },
      });
      throw new AppError(
        403,
        "Mentors are not permitted to access student College ID documents",
        "FORBIDDEN"
      );
    }

    if (!requestedStudentId) {
      throw new AppError(
        400,
        "studentId query parameter is required",
        "VALIDATION_ERROR"
      );
    }

    const targetStudent = await prisma.user.findUnique({
      where: { id: requestedStudentId },
      select: { id: true, role: true, batchId: true },
    });

    if (!targetStudent || targetStudent.role !== Role.STUDENT) {
      throw new AppError(404, "Student not found", "NOT_FOUND");
    }

    const assignment = targetStudent.batchId
      ? await prisma.batchMentor.findUnique({
          where: {
            batchId_mentorId: {
              batchId: targetStudent.batchId,
              mentorId: actor.id,
            },
          },
          select: { id: true },
        })
      : null;

    if (!assignment) {
      await logAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: "FORBIDDEN_FILE_ACCESS",
        targetType: "StudentDocument",
        targetId: requestedStudentId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { docType, reason: "mentor_not_assigned_to_batch" },
      });
      throw new AppError(
        403,
        "You are not assigned to this student's batch",
        "FORBIDDEN"
      );
    }

    targetStudentId = targetStudent.id;
  } else {
    // ADMIN
    if (!requestedStudentId) {
      throw new AppError(
        400,
        "studentId query parameter is required",
        "VALIDATION_ERROR"
      );
    }
    targetStudentId = requestedStudentId;
  }

  const profile = await prisma.studentProfile.findUnique({
    where: { userId: targetStudentId },
    select: {
      resumeObjectKey: true,
      collegeIdObjectKey: true,
    },
  });

  const objectKey =
    docType === "resume"
      ? profile?.resumeObjectKey
      : profile?.collegeIdObjectKey;

  if (!objectKey) {
    throw new AppError(404, "Requested document has not been uploaded", "NOT_FOUND");
  }

  const ext = inferExtFromObjectKey(objectKey);
  const contentType = MIME_BY_EXT[ext];

  const url = await createSignedAccessUrl(objectKey, actor.id, ext, contentType);

  await logAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: "FILE_ACCESS_GRANTED",
    targetType: "StudentDocument",
    targetId: targetStudentId,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    metadata: {
      docType,
      storageDriver: env.STORAGE_DRIVER,
      expiresInSeconds: SIGNED_URL_EXPIRY_SECONDS,
    },
  });

  return {
    url,
    expiresInSeconds: SIGNED_URL_EXPIRY_SECONDS,
  };
}

export async function readLocalSignedFile(
  token: string,
  requester: { id: string; role: Role },
  meta: RequestMeta
): Promise<{
  buffer: Buffer;
  ext: AllowedExt;
  contentType: string;
}> {
  if (env.STORAGE_DRIVER !== "local") {
    throw new AppError(404, "Local download endpoint disabled", "NOT_FOUND");
  }

  const payload = verifyLocalDownloadToken(token);

  if (payload.uid !== requester.id) {
    await logAuditEvent({
      actorId: requester.id,
      actorRole: requester.role,
      action: "FORBIDDEN_LOCAL_FILE_DOWNLOAD",
      targetType: "StudentDocument",
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { tokenOwnerId: payload.uid },
    });
    throw new AppError(
      403,
      "This download token belongs to a different session user",
      "FORBIDDEN"
    );
  }

  const filePath = resolveSafeLocalPath(payload.key);
  let buffer: Buffer;
  try {
    buffer = await fs.readFile(filePath);
  } catch {
    throw new AppError(404, "File not found in private storage", "NOT_FOUND");
  }

  return {
    buffer,
    ext: payload.ext,
    contentType: payload.contentType,
  };
}
