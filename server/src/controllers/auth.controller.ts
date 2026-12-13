import { NextFunction, Request, Response } from "express";
import * as authService from "../services/auth.service";
import { getRequestMeta } from "../utils/audit";
import {
  clearAuthCookies,
  REFRESH_COOKIE_NAME,
  setAuthCookies,
} from "../utils/cookies";
import { AppError } from "../utils/errors";
import {
  ChangePasswordInput,
  LoginInput,
} from "../validators/auth.validators";

export async function login(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email, password } = req.body as LoginInput;
    const meta = getRequestMeta(req);
    const result = await authService.loginUser(email, password, meta);

    setAuthCookies(res, result.accessToken, result.refreshToken);
    res.status(200).json({ user: result.user });
  } catch (err) {
    next(err);
  }
}

export async function refresh(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME] as
      | string
      | undefined;
    const meta = getRequestMeta(req);
    const result = await authService.refreshSession(rawRefreshToken, meta);

    setAuthCookies(res, result.accessToken, result.refreshToken);
    res.status(200).json({ user: result.user });
  } catch (err) {
    clearAuthCookies(res);
    next(err);
  }
}

export async function logout(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME] as
      | string
      | undefined;
    const meta = getRequestMeta(req);
    await authService.logoutUser(
      rawRefreshToken,
      req.user ? { id: req.user.id, role: req.user.role } : undefined,
      meta
    );

    clearAuthCookies(res);
    res.status(200).json({ message: "Logged out successfully" });
  } catch (err) {
    next(err);
  }
}

export async function me(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const user = await authService.getAuthenticatedProfile(req.user.id);
    res.status(200).json({ user });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const { currentPassword, newPassword } = req.body as ChangePasswordInput;
    const meta = getRequestMeta(req);
    const result = await authService.changeUserPassword(
      req.user.id,
      currentPassword,
      newPassword,
      meta
    );

    setAuthCookies(res, result.accessToken, result.refreshToken);
    res.status(200).json({
      message: "Password updated successfully",
      user: result.user,
    });
  } catch (err) {
    next(err);
  }
}
