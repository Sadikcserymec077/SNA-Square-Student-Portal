import { Role } from "@prisma/client";
import { Router } from "express";
import multer from "multer";
import * as adminController from "../controllers/admin.controller";
import {
  requireAuth,
  requirePasswordChanged,
  requireRole,
} from "../middlewares/auth";
import { validateRequest } from "../middlewares/validate";
import {
  auditLogsQuerySchema,
  createBatchSchema,
} from "../validators/admin.validators";
import {
  assignMentorBodySchema,
  batchIdParamSchema,
  batchMentorParamsSchema,
  batchStudentsQuerySchema,
  updateUserStatusBodySchema,
  userIdParamSchema,
} from "../validators/phase2.validators";

const router = Router();

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 1024 * 1024, // 1 MB max CSV size
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const isCsvMime =
      file.mimetype === "text/csv" ||
      file.mimetype === "application/csv" ||
      file.mimetype === "application/vnd.ms-excel" ||
      file.mimetype === "text/plain";
    const isCsvExt = file.originalname.toLowerCase().endsWith(".csv");

    if (isCsvMime || isCsvExt) {
      cb(null, true);
    } else {
      cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", file.fieldname));
    }
  },
});

router.use(requireAuth, requirePasswordChanged, requireRole(Role.ADMIN));

router.post(
  "/batches",
  validateRequest({ body: createBatchSchema }),
  adminController.createBatch
);

router.get("/batches", adminController.getBatches);

router.post(
  "/students/bulk-import",
  csvUpload.single("file"),
  adminController.bulkImportStudents
);

router.get(
  "/audit-logs",
  validateRequest({ query: auditLogsQuerySchema }),
  adminController.getAuditLogs
);

router.get("/mentors", adminController.getMentors);

router.get(
  "/batches/:batchId/mentors",
  validateRequest({ params: batchIdParamSchema }),
  adminController.getBatchMentors
);

router.post(
  "/batches/:batchId/mentors",
  validateRequest({
    params: batchIdParamSchema,
    body: assignMentorBodySchema,
  }),
  adminController.assignBatchMentor
);

router.delete(
  "/batches/:batchId/mentors/:mentorId",
  validateRequest({ params: batchMentorParamsSchema }),
  adminController.removeBatchMentor
);

router.get(
  "/batches/:batchId/students",
  validateRequest({
    params: batchIdParamSchema,
    query: batchStudentsQuerySchema,
  }),
  adminController.getBatchStudents
);

router.patch(
  "/users/:userId/status",
  validateRequest({
    params: userIdParamSchema,
    body: updateUserStatusBodySchema,
  }),
  adminController.updateUserStatus
);

export default router;
