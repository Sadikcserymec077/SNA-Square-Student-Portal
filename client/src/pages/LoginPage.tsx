import React, { useEffect, useState } from "react";
import axios from "axios";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Mail,
} from "lucide-react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { getRoleHomePath, useAuth } from "../context/AuthContext";

export function LoginPage() {
  const { user, isLoading, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [wakingServer, setWakingServer] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      setWakingServer(false);
    };
  }, []);

  if (!isLoading && user) {
    if (user.mustChangePassword) {
      return <Navigate to="/change-password" replace />;
    }
    if (user.role === "STUDENT" && !user.onboardingCompleted) {
      return <Navigate to="/onboarding" replace />;
    }
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);
    setWakingServer(false);

    const timer = window.setTimeout(() => {
      setWakingServer(true);
    }, 4000);

    try {
      const authenticatedUser = await login(email.trim(), password);
      if (authenticatedUser.mustChangePassword) {
        navigate("/change-password", { replace: true });
      } else if (
        authenticatedUser.role === "STUDENT" &&
        !authenticatedUser.onboardingCompleted
      ) {
        navigate("/onboarding", { replace: true });
      } else {
        navigate(getRoleHomePath(authenticatedUser.role), { replace: true });
      }
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        if (status === 429) {
          setErrorMessage(
            err.response?.data?.error ||
              "Too many failed attempts. Please wait 15 minutes and try again."
          );
        } else if (status === 401 || status === 400) {
          setErrorMessage("Invalid credentials");
        } else {
          setErrorMessage(
            "Unable to sign in right now. Please try again shortly."
          );
        }
      } else {
        setErrorMessage("Unable to sign in right now.");
      }
    } finally {
      window.clearTimeout(timer);
      setWakingServer(false);
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#F8FAFC]">
      {/* Left Branded Panel (Desktop) */}
      <div className="relative hidden overflow-hidden bg-[#0F172A] lg:flex lg:w-[46%] lg:flex-col lg:justify-between lg:p-12">
        <img
          src="/images/login-visual.jpg"
          alt="Software development screen"
          className="absolute inset-0 h-full w-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/95 via-[#0F172A]/85 to-[#0F172A]/75" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1D4ED8] text-sm font-bold text-white shadow-sm">
            SNA
          </div>
          <div className="text-white">
            <div className="font-display text-base font-bold leading-tight">
              SNA Square
            </div>
            <div className="text-xs text-slate-300">
              Learning & Development
            </div>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 max-w-md space-y-6"
        >
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-teal-200">
              <span className="h-1.5 w-1.5 rounded-full bg-[#0D9488]" />
              <span>3-Month Internship Program</span>
            </div>
            <h2 className="mt-4 font-display text-3xl font-bold leading-tight text-white">
              Your Cohort Workspace
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
              Everything for your cohort in one place — classes, code reviews,
              attendance, and project milestones with Bengaluru mentors.
            </p>
          </div>

          <div className="space-y-2.5">
            {[
              {
                tag: "Month 1",
                title: "AI-Based Web Development",
              },
              {
                tag: "Month 2",
                title: "Manual QA & Playwright Automation",
              },
              {
                tag: "Month 3",
                title: "Load Testing & Live Project Sprint",
              },
            ].map((track) => (
              <div
                key={track.tag}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 backdrop-blur-xs"
              >
                <span className="text-xs font-semibold text-teal-300">
                  {track.tag}
                </span>
                <span className="text-sm font-medium text-slate-100">
                  {track.title}
                </span>
              </div>
            ))}
          </div>
        </motion.div>

        <div className="relative z-10 text-xs text-slate-400">
          SNA Square Software Solutions • Bengaluru
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="flex flex-1 flex-col justify-center px-4 py-10 sm:px-8 lg:px-14">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto w-full max-w-md"
        >
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-[#1D4ED8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </Link>

          <div className="mt-6 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-sm font-bold text-white">
              SNA
            </div>
            <div>
              <div className="font-display text-base font-bold text-[#0F172A]">
                SNA Square
              </div>
              <div className="text-xs text-slate-500">Student Portal</div>
            </div>
          </div>

          <h1 className="mt-6 font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Sign in to your account
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Use the email and password provided for your cohort.
          </p>

          <div className="mt-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
            {wakingServer && (
              <div
                role="status"
                className="mb-5 flex items-center gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800"
              >
                <Clock className="h-4 w-4 shrink-0 text-amber-600" />
                <span>Waking up server, please wait...</span>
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

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-slate-700"
                >
                  Email address
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email address"
                    className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-slate-700"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-10 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#1E40AF] focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <span>Sign In</span>
                )}
              </button>
            </form>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
