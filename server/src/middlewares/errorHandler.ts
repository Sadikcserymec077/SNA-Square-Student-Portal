import { NextFunction, Request, Response } from "express";
import multer from "multer";
import { logger } from "../config/logger";
import { AppError } from "../utils/errors";

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    const payload: Record<string, unknown> = {
      error: err.message,
      code: err.code,
    };

    if (err.details && err.statusCode === 400) {
      payload.details = err.details;
    }

    res.status(err.statusCode).json(payload);
    return;
  }

  if (err instanceof multer.MulterError) {
    res.status(400).json({
      error: "File upload error: check file field name and size limits.",
      code: "FILE_UPLOAD_ERROR",
    });
    return;
  }

  if (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: number }).status === 400
  ) {
    res.status(400).json({
      error: "Malformed JSON request body",
      code: "INVALID_JSON",
    });
    return;
  }

  logger.error(
    {
      err,
      method: req.method,
      path: req.originalUrl,
    },
    "Unhandled server error"
  );

  res.status(500).json({
    error: "An unexpected error occurred",
    code: "INTERNAL_SERVER_ERROR",
  });
}
