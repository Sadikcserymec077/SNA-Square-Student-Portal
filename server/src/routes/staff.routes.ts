import { Role } from "@prisma/client";
import { Router } from "express";
import * as staffController from "../controllers/staff.controller";
import {
  requireAuth,
  requirePasswordChanged,
  requireRole,
} from "../middlewares/auth";
import { validateRequest } from "../middlewares/validate";
import { batchIdParamSchema } from "../validators/phase2.validators";

const router = Router();

router.use(
  requireAuth,
  requirePasswordChanged,
  requireRole(Role.ADMIN, Role.MENTOR)
);

router.get("/batches", staffController.getStaffBatches);
router.get("/overview", staffController.getStaffOverview);

router.get(
  "/readiness/:batchId",
  validateRequest({ params: batchIdParamSchema }),
  staffController.getBatchReadiness
);

export default router;
