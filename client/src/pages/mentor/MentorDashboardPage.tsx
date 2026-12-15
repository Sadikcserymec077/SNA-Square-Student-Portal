import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CalendarCheck,
  CheckSquare,
  ClipboardCheck,
  Code2,
  ExternalLink,
  HelpCircle,
  Radio,
  Users,
  Video,
} from "lucide-react";
import { Link } from "react-router-dom";
import { getStaffOverviewRequest } from "../../api/staff";
import { useAuth } from "../../context/AuthContext";
import { useLiveSyncRefresh } from "../../context/LiveSyncContext";
import { StaffOverviewResponse } from "../../types/auth";
import { formatIstDateTime } from "../../utils/videoEmbed";

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function MentorDashboardPage() {
  const { user } = useAuth();
  const firstName = user?.fullName.trim().split(/\s+/)[0] || "Mentor";
  const [overview, setOverview] = useState<StaffOverviewResponse | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const data = await getStaffOverviewRequest();
      setOverview(data);
    } catch {
      // Ignore transient load failures
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useLiveSyncRefresh(
    [
      "liveSessions",
      "assignments",
      "doubts",
      "attendance",
      "checklist",
      "batches",
    ],
    loadOverview
  );

  const nextClass = overview?.upcomingLiveSessions[0] ?? null;

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: EASE_OUT }}
        className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"
      >
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Welcome, {firstName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Review pending submissions, answer student doubts, and run live
            classes for your assigned cohorts.
          </p>
        </div>

        {overview && (
          <div className="inline-flex items-center gap-3 self-start rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs text-slate-600 shadow-2xs">
            <span>
              <strong className="text-slate-900">{overview.batchCount}</strong>{" "}
              {overview.batchCount === 1 ? "cohort" : "cohorts"}
            </span>
            <span className="text-slate-300">•</span>
            <span>
              <strong className="text-slate-900">
                {overview.activeStudentsCount}
              </strong>{" "}
              active interns
            </span>
          </div>
        )}
      </motion.div>

      {/* Live / Next Scheduled Class Card */}
      {nextClass && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, ease: EASE_OUT }}
          className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-[#0F172A] p-5 text-white shadow-sm sm:flex-row sm:items-center"
        >
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-teal-200">
              {nextClass.status === "LIVE" ? (
                <>
                  <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-300" />
                  <span>Live Now • {nextClass.batchCode}</span>
                </>
              ) : (
                <>
                  <Calendar className="h-3.5 w-3.5 text-teal-300" />
                  <span>Next Live Class • {nextClass.batchCode}</span>
                </>
              )}
            </div>
            <h2 className="font-display text-lg font-bold text-white">
              {nextClass.title}
            </h2>
            <p className="text-xs text-slate-300">
              {formatIstDateTime(nextClass.scheduledAt)} (
              {nextClass.durationMinutes} mins)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={nextClass.meetingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
            >
              <Video className="h-4 w-4" />
              <span>Join Class</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <Link
              to="/mentor/curriculum"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/15"
            >
              <span>Manage Session</span>
            </Link>
          </div>
        </motion.div>
      )}

      {/* Actionable Pending Queue KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link
          to="/mentor/assignments"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition-colors hover:border-blue-200"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Pending Grading</span>
            <Code2 className="h-4 w-4 text-[#1D4ED8]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {overview?.pendingGradingCount ?? 0}
          </div>
        </Link>

        <Link
          to="/mentor/doubts"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition-colors hover:border-blue-200"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Open Doubts</span>
            <HelpCircle className="h-4 w-4 text-[#0D9488]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {overview?.openDoubtsCount ?? 0}
          </div>
        </Link>

        <Link
          to="/mentor/attendance"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition-colors hover:border-blue-200"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Leave Requests</span>
            <CalendarCheck className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {overview?.pendingLeavesCount ?? 0}
          </div>
        </Link>

        <Link
          to="/mentor/readiness"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition-colors hover:border-blue-200"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Setup Help Needed</span>
            <CheckSquare className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {overview?.needHelpCount ?? 0}
          </div>
        </Link>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, delay: 0.05, ease: EASE_OUT }}
        className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center"
      >
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-[#0D9488]">
            <CheckSquare className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Cohort Readiness Overview
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              Track onboarding, Day-0 setup blockers, and intern resumes.
            </p>
          </div>
        </div>
        <Link
          to="/mentor/readiness"
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB]"
        >
          <span>View Readiness</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </motion.div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[
          {
            to: "/mentor/curriculum",
            icon: BookOpen,
            iconClass: "bg-blue-50 text-[#1D4ED8]",
            title: "Curriculum & Classes",
            description:
              "Publish weekly lessons and schedule live IST sessions.",
          },
          {
            to: "/mentor/assignments",
            icon: Code2,
            iconClass: "bg-teal-50 text-[#0D9488]",
            title: "PR Reviews & Grading",
            description:
              "Review GitHub pull requests and score assignment rubrics.",
          },
          {
            to: "/mentor/doubts",
            icon: Users,
            iconClass: "bg-emerald-50 text-emerald-700",
            title: "Doubt Desk & Notices",
            description:
              "Reply to student blockers and publish cohort FAQs.",
          },
        ].map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.to}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.28,
                delay: 0.08 + idx * 0.05,
                ease: EASE_OUT,
              }}
              whileHover={{ y: -2 }}
            >
              <Link
                to={card.to}
                className="block h-full rounded-xl border border-slate-200 bg-white p-5 shadow-2xs transition-shadow hover:border-blue-200 hover:shadow-sm"
              >
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-lg ${card.iconClass}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-4 font-display text-base font-bold text-[#0F172A]">
                  {card.title}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  {card.description}
                </p>
                <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8]">
                  <span>Open</span>
                  <ClipboardCheck className="h-3.5 w-3.5" />
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
