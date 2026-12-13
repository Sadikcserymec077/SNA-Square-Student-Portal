import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Award,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  GitPullRequest,
  MessageSquareText,
  Search,
  Video,
  X,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { getRoleHomePath, useAuth } from "../context/AuthContext";

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

const COMPANY_STATS = [
  {
    value: "15+ Years",
    label: "Enterprise Software Delivery",
    detail: "India & GCC production systems",
  },
  {
    value: "CRM & WFM",
    label: "Connected to BPMSquare",
    detail: "Real product architecture & workflows",
  },
  {
    value: "Real Projects",
    label: "Web, QA & Load Testing",
    detail: "Hands-on delivery across 12 weeks",
  },
  {
    value: "Bengaluru Mentors",
    label: "Active Engineering Leads",
    detail: "Code reviews, vivas & daily guidance",
  },
];

const PORTAL_CAPABILITIES = [
  {
    title: "Live Classes & Recordings",
    description:
      "Join daily Mon–Sat sessions and access organized recordings.",
    icon: Video,
    accent: "bg-blue-50 text-blue-700 border-blue-100",
  },
  {
    title: "GitHub PR Submissions",
    description:
      "Submit weekly tasks and milestone projects directly from your repo.",
    icon: GitPullRequest,
    accent: "bg-teal-50 text-teal-700 border-teal-100",
  },
  {
    title: "Transparent Rubric Grades",
    description:
      "Track weekly assignment marks, practical tests, and mentor feedback.",
    icon: ClipboardCheck,
    accent: "bg-slate-100 text-slate-800 border-slate-200",
  },
  {
    title: "Attendance & Eligibility",
    description:
      "Monitor daily attendance, leave requests, and certification standing.",
    icon: CalendarCheck,
    accent: "bg-emerald-50 text-emerald-700 border-emerald-100",
  },
  {
    title: "Doubt Desk & Squads",
    description:
      "Resolve blockers quickly and collaborate in Month 3 project squads.",
    icon: MessageSquareText,
    accent: "bg-amber-50 text-amber-700 border-amber-100",
  },
  {
    title: "Verifiable Certificates",
    description:
      "Download your official PDF certificate & transcript with public verification.",
    icon: Award,
    accent: "bg-blue-50 text-blue-800 border-blue-100",
  },
];

export function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [verifyOpen, setVerifyOpen] = useState(false);
  const [credentialInput, setCredentialInput] = useState("");

  const dashboardTarget = user
    ? user.mustChangePassword
      ? "/change-password"
      : user.role === "STUDENT" && !user.onboardingCompleted
        ? "/onboarding"
        : getRoleHomePath(user.role)
    : "/login";

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = credentialInput.trim().toUpperCase();
    if (!cleaned) return;
    setVerifyOpen(false);
    navigate(`/verify/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Sticky Translucent Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F172A] text-sm font-bold tracking-tight text-white shadow-xs">
              SNA
            </div>
            <div className="leading-tight">
              <div className="font-display text-sm font-bold text-[#0F172A]">
                SNA Square
              </div>
              <div className="text-[11px] font-medium text-slate-500">
                Student Portal
              </div>
            </div>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            <a
              href="#overview"
              className="transition-colors hover:text-[#0F172A]"
            >
              Overview
            </a>
            <a
              href="#portal-features"
              className="transition-colors hover:text-[#0F172A]"
            >
              Inside the Portal
            </a>
            <button
              type="button"
              onClick={() => setVerifyOpen(true)}
              className="inline-flex items-center gap-1.5 transition-colors hover:text-[#1D4ED8]"
            >
              <Award className="h-4 w-4 text-[#0D9488]" />
              <span>Verify Certificate</span>
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setVerifyOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 md:hidden"
            >
              <Award className="h-3.5 w-3.5 text-[#0D9488]" />
              <span>Verify</span>
            </button>
            <Link
              to={dashboardTarget}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#1E40AF]"
            >
              <span>{user ? "Go to Dashboard" : "Sign In"}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section
        id="overview"
        className="border-b border-slate-200/80 bg-white pt-12 pb-16 sm:pt-16 sm:pb-24"
      >
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT }}
            className="lg:col-span-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700">
              <span className="h-2 w-2 rounded-full bg-[#0D9488]" />
              <span>SNA Square Software Solutions • Bengaluru</span>
            </div>

            <h1 className="mt-5 font-display text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl lg:text-[2.75rem] lg:leading-[1.15]">
              SNA Square Internship Student Portal
            </h1>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              The central workspace for active interns and Bengaluru engineering
              mentors across our 3-month remote software engineering, QA
              automation, and performance testing cohorts.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                to={dashboardTarget}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#1E40AF]"
              >
                <span>{user ? "Open My Workspace" : "Sign In to Portal"}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <a
                href="https://sna-square-learning-and-development.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
              >
                <span>Program & Admissions Info</span>
                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
              </a>
            </div>
          </motion.div>

          {/* Hero Visual Showcase */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, delay: 0.08, ease: EASE_OUT }}
            className="relative lg:col-span-6"
          >
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-[#0F172A] shadow-lg">
              <img
                src="/images/hero-workspace.jpg"
                alt="Software engineering workspace at SNA Square"
                className="aspect-[16/10] w-full object-cover opacity-90"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0F172A]/75 via-[#0F172A]/15 to-transparent" />

              {/* Floating Preview Cards */}
              <div className="absolute right-4 bottom-4 left-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: 0.18, ease: EASE_OUT }}
                  className="rounded-xl border border-white/15 bg-white/95 p-3 shadow-sm backdrop-blur-sm"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                    <Video className="h-3.5 w-3.5 text-[#1D4ED8]" />
                    <span>Live Sessions</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600">
                    Mon–Sat IST classes & recordings
                  </div>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: 0.25, ease: EASE_OUT }}
                  className="rounded-xl border border-white/15 bg-white/95 p-3 shadow-sm backdrop-blur-sm"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                    <GitPullRequest className="h-3.5 w-3.5 text-[#0D9488]" />
                    <span>PR Reviews</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600">
                    Direct GitHub workflow tracking
                  </div>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: 0.32, ease: EASE_OUT }}
                  className="rounded-xl border border-white/15 bg-white/95 p-3 shadow-sm backdrop-blur-sm"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Rubric Progress</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600">
                    Assignments, tests & viva score
                  </div>
                </motion.div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Compact Company Context Strip */}
      <section className="border-b border-slate-200 bg-[#F8FAFC] py-10">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-4 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          {COMPANY_STATS.map((stat, idx) => (
            <motion.div
              key={stat.value}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{
                duration: 0.3,
                delay: idx * 0.05,
                ease: EASE_OUT,
              }}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
            >
              <div className="font-display text-xl font-bold text-[#0F172A]">
                {stat.value}
              </div>
              <div className="mt-1 text-sm font-semibold text-[#1D4ED8]">
                {stat.label}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">{stat.detail}</div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* What You Can Do Inside This Portal */}
      <section id="portal-features" className="py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#0D9488]">
                Inside the Portal
              </span>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                Built for daily cohort delivery
              </h2>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5 pr-4 shadow-2xs">
              <img
                src="/images/engineering-team.jpg"
                alt="Engineering cohort collaboration"
                className="h-12 w-16 rounded-lg object-cover"
              />
              <div>
                <div className="text-xs font-semibold text-[#0F172A]">
                  Cohort-ready workspace
                </div>
                <div className="text-xs text-slate-500">
                  Dedicated views for Interns, Mentors & Admins
                </div>
              </div>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PORTAL_CAPABILITIES.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{
                    duration: 0.28,
                    delay: idx * 0.04,
                    ease: EASE_OUT,
                  }}
                  whileHover={{ y: -2 }}
                  className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs transition-shadow hover:shadow-md"
                >
                  <div
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border ${item.accent}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold text-[#0F172A]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Compact Footer */}
      <footer className="border-t border-slate-200 bg-white py-10">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="font-display text-sm font-bold text-[#0F172A]">
                SNA Square Learning & Development
              </div>
              <div className="mt-1 text-xs text-slate-600">
                SNA Square Software Solutions, Bengaluru, Karnataka, India
              </div>
              <div className="mt-1.5 text-xs text-slate-500">
                +91 74839 84767 / +91 81476 04850 •{" "}
                <a
                  href="mailto:info@snasquare.com"
                  className="font-medium text-slate-700 hover:text-[#1D4ED8]"
                >
                  info@snasquare.com
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-600">
              <a
                href="https://snasquare.com"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#1D4ED8]"
              >
                snasquare.com
              </a>
              <a
                href="https://bpmsquare.com"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#1D4ED8]"
              >
                bpmsquare.com
              </a>
              <a
                href="https://sna-square-learning-and-development.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-[#1D4ED8]"
              >
                <span>Learning & Development Site</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>

          <div className="mt-6 border-t border-slate-100 pt-5 text-xs text-slate-400">
            © 2026 SNA Square Software Solutions. All rights reserved.
          </div>
        </div>
      </footer>

      {/* Certificate Verification Lookup Modal */}
      <AnimatePresence>
        {verifyOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 p-4 backdrop-blur-xs"
            onClick={() => setVerifyOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#0F172A]">
                    Verify Certificate
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Enter an official credential ID (e.g. SNA-CERT-2026-001).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setVerifyOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleVerifySubmit} className="mt-5 space-y-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={credentialInput}
                    onChange={(e) => setCredentialInput(e.target.value)}
                    placeholder="SNA-CERT-2026-001"
                    className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-3 pl-9 font-mono text-sm uppercase text-slate-900 placeholder:normal-case placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setVerifyOpen(false)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
                  >
                    <span>Verify Credential</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
