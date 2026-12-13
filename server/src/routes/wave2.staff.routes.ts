import { Role } from "@prisma/client";
import { Router } from "express";
import * as wave2Controller from "../controllers/wave2.controller";
import {
  requireAuth,
  requirePasswordChanged,
  requireRole,
} from "../middlewares/auth";
import { validateRequest } from "../middlewares/validate";
import { batchIdParamSchema } from "../validators/phase2.validators";
import {
  attendanceDateQuerySchema,
  createAnnouncementBodySchema,
  doubtIdParamSchema,
  gradeSubmissionBodySchema,
  leaveIdParamSchema,
  markAttendanceBodySchema,
  reviewLeaveBodySchema,
  submissionIdParamSchema,
  updateDoubtBodySchema,
} from "../validators/wave2.validators";

const router = Router();

router.use(
  requireAuth,
  requirePasswordChanged,
  requireRole(Role.ADMIN, Role.MENTOR)
);

router.patch(
  "/submissions/:submissionId/grade",
  validateRequest({
    params: submissionIdParamSchema,
    body: gradeSubmissionBodySchema,
  }),
  wave2Controller.gradeSubmission
);

router.get(
  "/batches/:batchId/attendance",
  validateRequest({
    params: batchIdParamSchema,
    query: attendanceDateQuerySchema,
  }),
  wave2Controller.getStaffBatchAttendance
);

router.post(
  "/batches/:batchId/attendance",
  validateRequest({
    params: batchIdParamSchema,
    body: markAttendanceBodySchema,
  }),
  wave2Controller.markStaffBatchAttendance
);

router.get(
  "/batches/:batchId/leaves",
  validateRequest({ params: batchIdParamSchema }),
  wave2Controller.getStaffBatchLeaves
);

router.patch(
  "/leaves/:leaveId",
  validateRequest({
    params: leaveIdParamSchema,
    body: reviewLeaveBodySchema,
  }),
  wave2Controller.reviewLeave
);

router.get(
  "/batches/:batchId/doubts",
  validateRequest({ params: batchIdParamSchema }),
  wave2Controller.getStaffBatchDoubts
);

router.patch(
  "/doubts/:doubtId",
  validateRequest({
    params: doubtIdParamSchema,
    body: updateDoubtBodySchema,
  }),
  wave2Controller.updateStaffDoubt
);

router.get(
  "/batches/:batchId/announcements",
  validateRequest({ params: batchIdParamSchema }),
  wave2Controller.getStaffAnnouncements
);

router.post(
  "/batches/:batchId/announcements",
  validateRequest({
    params: batchIdParamSchema,
    body: createAnnouncementBodySchema,
  }),
  wave2Controller.createAnnouncement
);

export default router;
