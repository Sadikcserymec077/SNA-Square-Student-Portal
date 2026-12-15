import { NextFunction, Request, Response, Router } from "express";
import { syncRateLimiter } from "../middlewares/rateLimit";
import { getLiveSyncPulse } from "../services/sync.service";
import { AppError } from "../utils/errors";

const router = Router();

router.use(syncRateLimiter);

router.get(
  "/pulse",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError(401, "Authentication required", "UNAUTHORIZED");
      }

      const pulse = await getLiveSyncPulse({
        id: req.user.id,
        role: req.user.role,
        batchId: req.user.batchId,
      });

      res.setHeader("Cache-Control", "no-store");
      res.status(200).json(pulse);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
