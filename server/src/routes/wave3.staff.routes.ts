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
  bulkPracticalScoresBodySchema,
  createPracticalTestBodySchema,
  createSquadBodySchema,
  createVivaSlotBodySchema,
  evaluateVivaBodySchema,
  slotIdParamSchema,
  squadIdParamSchema,
  testIdParamSchema,
  updateSquadBodySchema,
} from "../validators/wave3.validators";

const router = Router();

router.use(
  requireAuth,
  requirePasswordChanged,
  requireRole(Role.ADMIN, Role.MENTOR)
);

router.get(
  "/batches/:batchId/practical-tests",
  validateRequest({ params: batchIdParamSchema }),
  wave3Controller.listStaffPracticalTests
);
router.post(
  "/batches/:batchId/practical-tests",
  validateRequest({
    params: batchIdParamSchema,
    body: createPracticalTestBodySchema,
  }),
  wave3Controller.createPracticalTest
);
router.get(
  "/practical-tests/:testId/scores",
  validateRequest({ params: testIdParamSchema }),
  wave3Controller.getPracticalTestScores
);
router.post(
  "/practical-tests/:testId/scores",
  validateRequest({
    params: testIdParamSchema,
    body: bulkPracticalScoresBodySchema,
  }),
  wave3Controller.savePracticalTestScores
);

router.get(
  "/batches/:batchId/viva-slots",
  validateRequest({ params: batchIdParamSchema }),
  wave3Controller.listStaffVivaSlots
);
router.post(
  "/batches/:batchId/viva-slots",
  validateRequest({
    params: batchIdParamSchema,
    body: createVivaSlotBodySchema,
  }),
  wave3Controller.createVivaSlot
);
router.patch(
  "/viva-slots/:slotId/evaluate",
  validateRequest({
    params: slotIdParamSchema,
    body: evaluateVivaBodySchema,
  }),
  wave3Controller.evaluateVivaSlot
);

router.get(
  "/batches/:batchId/squads",
  validateRequest({ params: batchIdParamSchema }),
  wave3Controller.listStaffSquads
);
router.post(
  "/batches/:batchId/squads",
  validateRequest({
    params: batchIdParamSchema,
    body: createSquadBodySchema,
  }),
  wave3Controller.createStaffSquad
);
router.patch(
  "/squads/:squadId",
  validateRequest({
    params: squadIdParamSchema,
    body: updateSquadBodySchema,
  }),
  wave3Controller.updateStaffSquad
);

router.get(
  "/batches/:batchId/analytics",
  validateRequest({ params: batchIdParamSchema }),
  wave3Controller.getStaffBatchAnalytics
);

export default router;
