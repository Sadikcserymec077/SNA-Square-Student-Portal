import { Router } from "express";
import * as authController from "../controllers/auth.controller";
import { requireAuth } from "../middlewares/auth";
import { authLoginRateLimiter } from "../middlewares/rateLimit";
import { validateRequest } from "../middlewares/validate";
import {
  changePasswordSchema,
  loginSchema,
} from "../validators/auth.validators";

const router = Router();

router.post(
  "/login",
  authLoginRateLimiter,
  validateRequest({ body: loginSchema }),
  authController.login
);

router.post("/refresh", authController.refresh);

router.post("/logout", authController.logout);

router.get("/me", requireAuth, authController.me);

router.post(
  "/change-password",
  requireAuth,
  validateRequest({ body: changePasswordSchema }),
  authController.changePassword
);

export default router;
