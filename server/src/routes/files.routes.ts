import { Role } from "@prisma/client";
import { Router } from "express";
import multer from "multer";
import * as filesController from "../controllers/files.controller";
import {
  requireAuth,
  requirePasswordChanged,
  requireRole,
} from "../middlewares/auth";
import { validateRequest } from "../middlewares/validate";
import {
  fileAccessQuerySchema,
  fileUploadBodySchema,
  localDownloadParamsSchema,
} from "../validators/phase2.validators";

const router = Router();

const MAX_DOCUMENT_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB hard limit

const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_DOCUMENT_SIZE_BYTES,
    files: 1,
  },
});

router.use(requireAuth, requirePasswordChanged);

router.post(
  "/upload",
  requireRole(Role.STUDENT),
  documentUpload.single("file"),
  validateRequest({ body: fileUploadBodySchema }),
  filesController.uploadFile
);

router.get(
  "/access",
  requireRole(Role.STUDENT, Role.MENTOR, Role.ADMIN),
  validateRequest({ query: fileAccessQuerySchema }),
  filesController.accessFile
);

router.get(
  "/local-download/:token",
  requireRole(Role.STUDENT, Role.MENTOR, Role.ADMIN),
  validateRequest({ params: localDownloadParamsSchema }),
  filesController.localDownload
);

export default router;
