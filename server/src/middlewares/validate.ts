import { NextFunction, Request, Response } from "express";
import { ZodSchema } from "zod";
import { AppError } from "../utils/errors";

interface ValidationSchemas {
  body?: ZodSchema;
  params?: ZodSchema;
  query?: ZodSchema;
}

export function validateRequest(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.body) {
        const result = schemas.body.safeParse(req.body);
        if (!result.success) {
          throw new AppError(
            400,
            "Invalid request payload",
            "VALIDATION_ERROR",
            result.error.flatten()
          );
        }
        req.body = result.data;
      }

      if (schemas.params) {
        const result = schemas.params.safeParse(req.params);
        if (!result.success) {
          throw new AppError(
            400,
            "Invalid route parameters",
            "VALIDATION_ERROR",
            result.error.flatten()
          );
        }
        req.params = result.data;
      }

      if (schemas.query) {
        const result = schemas.query.safeParse(req.query);
        if (!result.success) {
          throw new AppError(
            400,
            "Invalid query parameters",
            "VALIDATION_ERROR",
            result.error.flatten()
          );
        }
        req.query = result.data;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
