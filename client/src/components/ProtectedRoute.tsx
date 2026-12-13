import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { getRoleHomePath, useAuth } from "../context/AuthContext";
import { Role } from "../types/auth";

interface ProtectedRouteProps {
  allowedRoles?: Role[];
  allowWhenMustChangePassword?: boolean;
  allowWhenOnboardingIncomplete?: boolean;
  children: React.ReactNode;
}

export function ProtectedRoute({
  allowedRoles,
  allowWhenMustChangePassword = false,
  allowWhenOnboardingIncomplete = false,
  children,
}: ProtectedRouteProps) {
  const { user, isLoading, isWakingServer } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#1D4ED8] border-t-transparent" />
        <p className="mt-4 text-sm font-medium text-slate-600">
          Loading your workspace...
        </p>
        {isWakingServer && (
          <div className="mt-4 max-w-md rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm text-amber-800">
            Waking up server, please wait...
          </div>
        )}
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (user.mustChangePassword && !allowWhenMustChangePassword) {
    return <Navigate to="/change-password" replace />;
  }

  if (
    !user.mustChangePassword &&
    user.role === "STUDENT" &&
    !user.onboardingCompleted &&
    !allowWhenOnboardingIncomplete
  ) {
    return <Navigate to="/onboarding" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  return <>{children}</>;
}
