import { Role } from "@prisma/client";
import { Router } from "express";
import * as assignmentsController from "../controllers/assignments.controller";
import {
  requireAuth,
  requireOnboardingCompleted,
  requirePasswordChanged,
  requireRole,
} from "../middlewares/auth";
import { validateRequest } from "../middlewares/validate";
import {
  assignmentIdParamSchema,
  studentSubmitBodySchema,
} from "../validators/phase4.validators";

const router = Router();

router.use(
  requireAuth,
  requirePasswordChanged,
  requireRole(Role.STUDENT),
  requireOnboardingCompleted
);

router.get("/assignments", assignmentsController.getStudentAssignments);

router.get(
  "/assignments/:assignmentId",
  validateRequest({ params: assignmentIdParamSchema }),
  assignmentsController.getStudentAssignmentDetail
);

router.post(
  "/assignments/:assignmentId/submit",
  validateRequest({
    params: assignmentIdParamSchema,
    body: studentSubmitBodySchema,
  }),
  assignmentsController.submitStudentAssignment
);

export default router;
