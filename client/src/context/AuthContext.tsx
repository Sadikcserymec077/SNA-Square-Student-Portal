import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  changePasswordRequest,
  fetchMeRequest,
  loginRequest,
  logoutRequest,
} from "../api/auth";
import { registerSessionExpiredHandler } from "../api/client";
import { AuthUser, Role } from "../types/auth";

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isWakingServer: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  changePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<AuthUser>;
  refreshUser: () => Promise<AuthUser | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function getRoleHomePath(role: Role): string {
  switch (role) {
    case "ADMIN":
      return "/admin/batches";
    case "MENTOR":
      return "/mentor";
    case "STUDENT":
      return "/student";
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isWakingServer, setIsWakingServer] = useState(false);

  useEffect(() => {
    const unregister = registerSessionExpiredHandler(() => {
      setUser(null);
    });
    return unregister;
  }, []);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const me = await fetchMeRequest();
      setUser(me);
      return me;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    const wakeTimer = window.setTimeout(() => {
      if (active) setIsWakingServer(true);
    }, 4000);

    fetchMeRequest()
      .then((me) => {
        if (active) setUser(me);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        window.clearTimeout(wakeTimer);
        if (active) {
          setIsWakingServer(false);
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
      window.clearTimeout(wakeTimer);
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string): Promise<AuthUser> => {
      const loggedInUser = await loginRequest(email, password);
      setUser(loggedInUser);
      return loggedInUser;
    },
    []
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await logoutRequest();
    } finally {
      setUser(null);
    }
  }, []);

  const changePassword = useCallback(
    async (
      currentPassword: string,
      newPassword: string
    ): Promise<AuthUser> => {
      const updatedUser = await changePasswordRequest(
        currentPassword,
        newPassword
      );
      setUser(updatedUser);
      return updatedUser;
    },
    []
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isWakingServer,
      login,
      logout,
      changePassword,
      refreshUser,
    }),
    [user, isLoading, isWakingServer, login, logout, changePassword, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
