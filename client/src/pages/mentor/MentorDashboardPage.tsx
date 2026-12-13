import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  CheckSquare,
  ClipboardCheck,
  Code2,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function MentorDashboardPage() {
  const { user } = useAuth();
  const firstName = user?.fullName.trim().split(/\s+/)[0] || "Mentor";

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: EASE_OUT }}
      >
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
          Welcome, {firstName}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Review cohort readiness, assignments, and student questions.
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, delay: 0.05, ease: EASE_OUT }}
        className="flex flex-col justify-between gap-4 rounded-xl border border-teal-200 bg-[#0F172A] p-6 text-white shadow-sm sm:flex-row sm:items-center"
      >
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0D9488] text-white">
            <CheckSquare className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-white">
              Cohort Readiness Overview
            </h2>
            <p className="mt-0.5 text-sm text-slate-300">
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
