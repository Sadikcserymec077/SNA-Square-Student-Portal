import { Role } from "@prisma/client";
import { Router } from "express";
import * as wave3Controller from "../controllers/wave3.controller";
import {
  requireAuth,
  requireOnboardingCompleted,
  requirePasswordChanged,
  requireRole,
} from "../middlewares/auth";
import { validateRequest } from "../middlewares/validate";
import {
  slotIdParamSchema,
  toggleSquadMilestoneBodySchema,
} from "../validators/wave3.validators";

const router = Router();

router.use(
  requireAuth,
  requirePasswordChanged,
  requireRole(Role.STUDENT),
  requireOnboardingCompleted
);

router.get("/practical-tests", wave3Controller.getStudentPracticalTests);

router.get("/viva-slots", wave3Controller.getStudentVivaSlots);
router.post(
  "/viva-slots/:slotId/book",
  validateRequest({ params: slotIdParamSchema }),
  wave3Controller.bookStudentVivaSlot
);

router.get("/squad", wave3Controller.getStudentSquad);
router.patch(
  "/squad/milestones",
  validateRequest({ body: toggleSquadMilestoneBodySchema }),
  wave3Controller.toggleStudentSquadMilestone
);

router.get("/certificate", wave3Controller.getStudentCertificate);
router.get(
  "/certificate/download",
  wave3Controller.downloadStudentCertificatePdf
);

export default router;
