import React, { useMemo, useState } from "react";
import axios from "axios";
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  KeyRound,
  LogOut,
  ShieldAlert,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getRoleHomePath, useAuth } from "../context/AuthContext";

export function ForceChangePasswordPage() {
  const { user, changePassword, logout } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const policyChecks = useMemo(
    () => [
      {
        label: "At least 10 characters",
        met: newPassword.length >= 10,
      },
      {
        label: "Contains an uppercase letter (A-Z)",
        met: /[A-Z]/.test(newPassword),
      },
      {
        label: "Contains a lowercase letter (a-z)",
        met: /[a-z]/.test(newPassword),
      },
      {
        label: "Contains a number (0-9)",
        met: /[0-9]/.test(newPassword),
      },
      {
        label: "Contains a symbol (!@#$%^&*...)",
        met: /[^A-Za-z0-9]/.test(newPassword),
      },
      {
        label: "Matches confirmation password",
        met: newPassword.length > 0 && newPassword === confirmPassword,
      },
    ],
    [newPassword, confirmPassword]
  );

  const allMet = policyChecks.every((c) => c.met);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!allMet) {
      setErrorMessage("Please satisfy all password policy requirements.");
      return;
    }

    setSubmitting(true);
    try {
      const updatedUser = await changePassword(currentPassword, newPassword);
      setSuccessMessage("Password updated. Redirecting to your dashboard...");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      if (updatedUser.role === "STUDENT" && !updatedUser.onboardingCompleted) {
        navigate("/onboarding", { replace: true });
      } else {
        navigate(getRoleHomePath(updatedUser.role), { replace: true });
      }
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setErrorMessage(
          err.response?.data?.error ||
            "Unable to change password. Check your current password."
        );
      } else {
        setErrorMessage("Unable to change password.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const isForced = user?.mustChangePassword ?? false;

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-lg">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#1D4ED8] text-white shadow-md">
          <KeyRound className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-center text-2xl font-bold tracking-tight text-slate-900">
          {isForced ? "Password Change Required" : "Update Your Password"}
        </h1>
        <p className="mt-1.5 text-center text-sm text-slate-600">
          Signed in as <span className="font-medium">{user?.email}</span>
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-lg">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          {isForced && (
            <div className="mb-5 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <div className="font-semibold">Set Your Personal Password</div>
                <p className="mt-0.5 text-xs text-amber-800">
                  You signed in with a temporary password. Please create a new
                  password to unlock your portal.
                </p>
              </div>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 flex items-center gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="mb-5 flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{successMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="currentPassword"
                className="block text-sm font-medium text-slate-700"
              >
                Current / Temporary Password
              </label>
              <input
                id="currentPassword"
                type="password"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="newPassword"
                className="block text-sm font-medium text-slate-700"
              >
                New Password
              </label>
              <input
                id="newPassword"
                type="password"
                required
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="confirmPassword"
                className="block text-sm font-medium text-slate-700"
              >
                Confirm New Password
              </label>
              <input
                id="confirmPassword"
                type="password"
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
              />
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Password Requirements
              </div>
              <ul className="space-y-1.5">
                {policyChecks.map((check) => (
                  <li
                    key={check.label}
                    className={`flex items-center gap-2 text-xs ${
                      check.met ? "text-emerald-700" : "text-slate-600"
                    }`}
                  >
                    {check.met ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    ) : (
                      <Circle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    )}
                    <span>{check.label}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
              <button
                type="submit"
                disabled={submitting || !allMet}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Updating Password..." : "Update Password"}
              </button>
              {!isForced && user ? (
                <button
                  type="button"
                  onClick={() => navigate(getRoleHomePath(user.role))}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Back to Dashboard
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
