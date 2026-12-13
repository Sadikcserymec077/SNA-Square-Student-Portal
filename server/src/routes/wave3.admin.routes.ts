import { Role } from "@prisma/client";
import { Router } from "express";
import * as wave3Controller from "../controllers/wave3.controller";
import {
  requireAuth,
  requirePasswordChanged,
  requireRole,
} from "../middlewares/auth";
import { validateRequest } from "../middlewares/validate";
import { batchIdParamSchema } from "../validators/phase2.validators";
import {
  exportQuerySchema,
  issueCertificatesBodySchema,
} from "../validators/wave3.validators";

const router = Router();

router.use(requireAuth, requirePasswordChanged, requireRole(Role.ADMIN));

router.get(
  "/batches/:batchId/export",
  validateRequest({
    params: batchIdParamSchema,
    query: exportQuerySchema,
  }),
  wave3Controller.exportBatchCsv
);

router.get(
  "/batches/:batchId/graduation",
  validateRequest({ params: batchIdParamSchema }),
  wave3Controller.getAdminBatchGraduation
);

router.post(
  "/batches/:batchId/certificates/issue",
  validateRequest({
    params: batchIdParamSchema,
    body: issueCertificatesBodySchema,
  }),
  wave3Controller.issueBatchCertificates
);

export default router;
