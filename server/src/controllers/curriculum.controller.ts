import { NextFunction, Request, Response } from "express";
import * as curriculumService from "../services/curriculum.service";
import { getRequestMeta } from "../utils/audit";
import { AppError } from "../utils/errors";
import {
  CreateLessonInput,
  CreateLiveSessionInput,
  CreateModuleInput,
  UpdateLessonInput,
  UpdateLiveSessionInput,
  UpdateModuleInput,
} from "../validators/phase3.validators";

export async function getStudentCurriculum(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const data = await curriculumService.getStudentCurriculum(
      req.user.id,
      req.user.batchId
    );
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function toggleLessonComplete(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const { lessonId } = req.params as { lessonId: string };
    const result = await curriculumService.toggleStudentLessonCompletion(
      req.user.id,
      req.user.batchId,
      lessonId
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function getStudentLiveSessions(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const data = await curriculumService.getStudentLiveSessions(
      req.user.batchId
    );
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function getStaffBatchCurriculum(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const { batchId } = req.params as { batchId: string };
    const meta = getRequestMeta(req);
    const data = await curriculumService.getStaffBatchCurriculum(
      batchId,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function createModule(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const { batchId } = req.params as { batchId: string };
    const input = req.body as CreateModuleInput;
    const meta = getRequestMeta(req);
    const mod = await curriculumService.createCurriculumModule(
      batchId,
      input,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(201).json({ module: mod });
  } catch (err) {
    next(err);
  }
}

export async function updateModule(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const { moduleId } = req.params as { moduleId: string };
    const input = req.body as UpdateModuleInput;
    const meta = getRequestMeta(req);
    const mod = await curriculumService.updateCurriculumModule(
      moduleId,
      input,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json({ module: mod });
  } catch (err) {
    next(err);
  }
}

export async function deleteModule(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const { moduleId } = req.params as { moduleId: string };
    const meta = getRequestMeta(req);
    await curriculumService.deleteCurriculumModule(
      moduleId,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json({ message: "Module deleted" });
  } catch (err) {
    next(err);
  }
}

export async function createLesson(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const { moduleId } = req.params as { moduleId: string };
    const input = req.body as CreateLessonInput;
    const meta = getRequestMeta(req);
    const lesson = await curriculumService.createLesson(
      moduleId,
      input,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(201).json({ lesson });
  } catch (err) {
    next(err);
  }
}

export async function updateLesson(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const { lessonId } = req.params as { lessonId: string };
    const input = req.body as UpdateLessonInput;
    const meta = getRequestMeta(req);
    const lesson = await curriculumService.updateLesson(
      lessonId,
      input,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json({ lesson });
  } catch (err) {
    next(err);
  }
}

export async function deleteLesson(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const { lessonId } = req.params as { lessonId: string };
    const meta = getRequestMeta(req);
    await curriculumService.deleteLesson(
      lessonId,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json({ message: "Lesson deleted" });
  } catch (err) {
    next(err);
  }
}

export async function getStaffLiveSessions(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const { batchId } = req.params as { batchId: string };
    const meta = getRequestMeta(req);
    const sessions = await curriculumService.getStaffBatchLiveSessions(
      batchId,
      { id: req.user.id, role: req.user.role },
      meta
    );
    const mentors = await curriculumService.listStaffBatchMentors(batchId);
    res.status(200).json({ sessions, mentors });
  } catch (err) {
    next(err);
  }
}

export async function createLiveSession(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const { batchId } = req.params as { batchId: string };
    const input = req.body as CreateLiveSessionInput;
    const meta = getRequestMeta(req);
    const session = await curriculumService.createLiveSession(
      batchId,
      input,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(201).json({ session });
  } catch (err) {
    next(err);
  }
}

export async function updateLiveSession(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const { sessionId } = req.params as { sessionId: string };
    const input = req.body as UpdateLiveSessionInput;
    const meta = getRequestMeta(req);
    const session = await curriculumService.updateLiveSession(
      sessionId,
      input,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json({ session });
  } catch (err) {
    next(err);
  }
}

export async function deleteLiveSession(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const { sessionId } = req.params as { sessionId: string };
    const meta = getRequestMeta(req);
    await curriculumService.deleteLiveSession(
      sessionId,
      { id: req.user.id, role: req.user.role },
      meta
    );
    res.status(200).json({ message: "Live session deleted" });
  } catch (err) {
    next(err);
  }
}
