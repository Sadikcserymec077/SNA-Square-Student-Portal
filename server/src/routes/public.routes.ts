import { Router } from "express";
import * as wave3Controller from "../controllers/wave3.controller";
import { validateRequest } from "../middlewares/validate";
import { credentialIdParamSchema } from "../validators/wave3.validators";

const router = Router();

router.get(
  "/verify/:credentialId",
  validateRequest({ params: credentialIdParamSchema }),
  wave3Controller.verifyPublicCredential
);

export default router;
