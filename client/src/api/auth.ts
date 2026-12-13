import { AuthUser } from "../types/auth";
import { apiClient } from "./client";

export async function loginRequest(
  email: string,
  password: string
): Promise<AuthUser> {
  const { data } = await apiClient.post<{ user: AuthUser }>("/auth/login", {
    email,
    password,
  });
  return data.user;
}

export async function fetchMeRequest(): Promise<AuthUser> {
  const { data } = await apiClient.get<{ user: AuthUser }>("/auth/me");
  return data.user;
}

export async function logoutRequest(): Promise<void> {
  await apiClient.post("/auth/logout");
}

export async function changePasswordRequest(
  currentPassword: string,
  newPassword: string
): Promise<AuthUser> {
  const { data } = await apiClient.post<{ user: AuthUser }>(
    "/auth/change-password",
    {
      currentPassword,
      newPassword,
    }
  );
  return data.user;
}
