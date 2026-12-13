import { Role } from "@prisma/client";
import { Router } from "express";
import * as wave2Controller from "../controllers/wave2.controller";
import {
  requireAuth,
  requireOnboardingCompleted,
  requirePasswordChanged,
  requireRole,
} from "../middlewares/auth";
import { validateRequest } from "../middlewares/validate";
import {
  createDoubtBodySchema,
  createLeaveBodySchema,
} from "../validators/wave2.validators";

const router = Router();

router.use(
  requireAuth,
  requirePasswordChanged,
  requireRole(Role.STUDENT),
  requireOnboardingCompleted
);

router.get("/gradebook", wave2Controller.getStudentGradebook);
router.get("/attendance", wave2Controller.getStudentAttendance);

router.post(
  "/leaves",
  validateRequest({ body: createLeaveBodySchema }),
  wave2Controller.createStudentLeave
);
router.get("/leaves", wave2Controller.getStudentLeaves);

router.get("/eligibility", wave2Controller.getStudentEligibility);

router.post(
  "/doubts",
  validateRequest({ body: createDoubtBodySchema }),
  wave2Controller.createStudentDoubt
);
router.get("/doubts", wave2Controller.getStudentDoubts);
router.get("/faqs", wave2Controller.getStudentFaqs);

router.get("/announcements", wave2Controller.getStudentAnnouncements);

export default router;
