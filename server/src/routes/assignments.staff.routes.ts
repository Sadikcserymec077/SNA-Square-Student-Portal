import { Role } from "@prisma/client";
import { Router } from "express";
import * as assignmentsController from "../controllers/assignments.controller";
import {
  requireAuth,
  requirePasswordChanged,
  requireRole,
} from "../middlewares/auth";
import { validateRequest } from "../middlewares/validate";
import { batchIdParamSchema } from "../validators/phase2.validators";
import {
  assignmentIdParamSchema,
  createAssignmentBodySchema,
  updateAssignmentBodySchema,
  updateBatchGithubOrgBodySchema,
} from "../validators/phase4.validators";

const router = Router();

router.use(
  requireAuth,
  requirePasswordChanged,
  requireRole(Role.ADMIN, Role.MENTOR)
);

router.patch(
  "/batches/:batchId/github-org",
  validateRequest({
    params: batchIdParamSchema,
    body: updateBatchGithubOrgBodySchema,
  }),
  assignmentsController.updateBatchGithubOrg
);

router.get(
  "/batches/:batchId/assignments",
  validateRequest({ params: batchIdParamSchema }),
  assignmentsController.listStaffAssignments
);

router.post(
  "/batches/:batchId/assignments",
  validateRequest({
    params: batchIdParamSchema,
    body: createAssignmentBodySchema,
  }),
  assignmentsController.createAssignment
);

router.patch(
  "/assignments/:assignmentId",
  validateRequest({
    params: assignmentIdParamSchema,
    body: updateAssignmentBodySchema,
  }),
  assignmentsController.updateAssignment
);

router.delete(
  "/assignments/:assignmentId",
  validateRequest({ params: assignmentIdParamSchema }),
  assignmentsController.deleteAssignment
);

router.get(
  "/assignments/:assignmentId/submissions",
  validateRequest({ params: assignmentIdParamSchema }),
  assignmentsController.getAssignmentSubmissions
);

export default router;
