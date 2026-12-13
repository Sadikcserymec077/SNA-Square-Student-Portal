import { Role } from "@prisma/client";
import { Router } from "express";
import * as curriculumController from "../controllers/curriculum.controller";
import {
  requireAuth,
  requireOnboardingCompleted,
  requirePasswordChanged,
  requireRole,
} from "../middlewares/auth";
import { validateRequest } from "../middlewares/validate";
import { lessonIdParamSchema } from "../validators/phase3.validators";

const router = Router();

router.use(
  requireAuth,
  requirePasswordChanged,
  requireRole(Role.STUDENT),
  requireOnboardingCompleted
);

router.get("/curriculum", curriculumController.getStudentCurriculum);

router.post(
  "/lessons/:lessonId/toggle-complete",
  validateRequest({ params: lessonIdParamSchema }),
  curriculumController.toggleLessonComplete
);

router.get("/live-sessions", curriculumController.getStudentLiveSessions);

export default router;
