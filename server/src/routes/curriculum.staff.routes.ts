import { Role } from "@prisma/client";
import { Router } from "express";
import * as curriculumController from "../controllers/curriculum.controller";
import {
  requireAuth,
  requirePasswordChanged,
  requireRole,
} from "../middlewares/auth";
import { validateRequest } from "../middlewares/validate";
import { batchIdParamSchema } from "../validators/phase2.validators";
import {
  createLessonBodySchema,
  createLiveSessionBodySchema,
  createModuleBodySchema,
  lessonIdParamSchema,
  moduleIdParamSchema,
  sessionIdParamSchema,
  updateLessonBodySchema,
  updateLiveSessionBodySchema,
  updateModuleBodySchema,
} from "../validators/phase3.validators";

const router = Router();

router.use(
  requireAuth,
  requirePasswordChanged,
  requireRole(Role.ADMIN, Role.MENTOR)
);

router.get(
  "/batches/:batchId/curriculum",
  validateRequest({ params: batchIdParamSchema }),
  curriculumController.getStaffBatchCurriculum
);

router.post(
  "/batches/:batchId/modules",
  validateRequest({
    params: batchIdParamSchema,
    body: createModuleBodySchema,
  }),
  curriculumController.createModule
);

router.patch(
  "/modules/:moduleId",
  validateRequest({
    params: moduleIdParamSchema,
    body: updateModuleBodySchema,
  }),
  curriculumController.updateModule
);

router.delete(
  "/modules/:moduleId",
  validateRequest({ params: moduleIdParamSchema }),
  curriculumController.deleteModule
);

router.post(
  "/modules/:moduleId/lessons",
  validateRequest({
    params: moduleIdParamSchema,
    body: createLessonBodySchema,
  }),
  curriculumController.createLesson
);

router.patch(
  "/lessons/:lessonId",
  validateRequest({
    params: lessonIdParamSchema,
    body: updateLessonBodySchema,
  }),
  curriculumController.updateLesson
);

router.delete(
  "/lessons/:lessonId",
  validateRequest({ params: lessonIdParamSchema }),
  curriculumController.deleteLesson
);

router.get(
  "/batches/:batchId/live-sessions",
  validateRequest({ params: batchIdParamSchema }),
  curriculumController.getStaffLiveSessions
);

router.post(
  "/batches/:batchId/live-sessions",
  validateRequest({
    params: batchIdParamSchema,
    body: createLiveSessionBodySchema,
  }),
  curriculumController.createLiveSession
);

router.patch(
  "/live-sessions/:sessionId",
  validateRequest({
    params: sessionIdParamSchema,
    body: updateLiveSessionBodySchema,
  }),
  curriculumController.updateLiveSession
);

router.delete(
  "/live-sessions/:sessionId",
  validateRequest({ params: sessionIdParamSchema }),
  curriculumController.deleteLiveSession
);

export default router;
