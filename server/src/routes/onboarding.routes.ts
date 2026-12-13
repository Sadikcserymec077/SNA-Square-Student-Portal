import { Role } from "@prisma/client";
import { Router } from "express";
import * as onboardingController from "../controllers/onboarding.controller";
import {
  requireAuth,
  requirePasswordChanged,
  requireRole,
} from "../middlewares/auth";
import { validateRequest } from "../middlewares/validate";
import {
  checklistItemParamsSchema,
  checklistUpdateBodySchema,
  onboardingUpdateSchema,
} from "../validators/phase2.validators";

const router = Router();

router.use(requireAuth, requirePasswordChanged, requireRole(Role.STUDENT));

router.get("/onboarding", onboardingController.getOnboarding);

router.put(
  "/onboarding",
  validateRequest({ body: onboardingUpdateSchema }),
  onboardingController.updateOnboarding
);

router.get("/checklist", onboardingController.getChecklist);

router.patch(
  "/checklist/:itemId",
  validateRequest({
    params: checklistItemParamsSchema,
    body: checklistUpdateBodySchema,
  }),
  onboardingController.updateChecklistItem
);

export default router;
