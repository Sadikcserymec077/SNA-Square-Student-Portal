import React, { useState } from "react";
import {
  Award,
  BarChart3,
  BookOpen,
  CalendarCheck,
  CheckSquare,
  ClipboardList,
  FileSpreadsheet,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Role } from "../types/auth";

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  ADMIN: [
    { to: "/admin/batches", label: "Batches", icon: Layers },
    { to: "/admin/curriculum", label: "Curriculum", icon: BookOpen },
    { to: "/admin/assignments", label: "Assignments", icon: ClipboardList },
    { to: "/admin/capstone", label: "Capstone & Vivas", icon: Mic },
    { to: "/admin/attendance", label: "Attendance", icon: CalendarCheck },
    { to: "/admin/doubts", label: "Doubts & News", icon: HelpCircle },
    { to: "/admin/analytics", label: "Analytics", icon: BarChart3 },
    {
      to: "/admin/bulk-import",
      label: "Import Students",
      icon: FileSpreadsheet,
    },
    { to: "/admin/audit-logs", label: "Activity Logs", icon: ShieldAlert },
  ],
  MENTOR: [
    { to: "/mentor", label: "Overview", icon: LayoutDashboard },
    { to: "/mentor/curriculum", label: "Curriculum", icon: BookOpen },
    { to: "/mentor/assignments", label: "Assignments", icon: ClipboardList },
    { to: "/mentor/capstone", label: "Capstone & Vivas", icon: Mic },
    { to: "/mentor/attendance", label: "Attendance", icon: CalendarCheck },
    { to: "/mentor/doubts", label: "Doubts & News", icon: HelpCircle },
    { to: "/mentor/analytics", label: "Analytics", icon: BarChart3 },
    { to: "/mentor/readiness", label: "Readiness", icon: CheckSquare },
  ],
  STUDENT: [
    { to: "/student", label: "Dashboard", icon: GraduationCap },
    { to: "/student/curriculum", label: "Curriculum", icon: BookOpen },
    { to: "/student/assignments", label: "Assignments", icon: ClipboardList },
    { to: "/student/gradebook", label: "Gradebook", icon: Award },
    { to: "/student/capstone", label: "Viva & Squad", icon: Mic },
    { to: "/student/attendance", label: "Attendance", icon: CalendarCheck },
    { to: "/student/doubts", label: "Doubt Desk", icon: HelpCircle },
    { to: "/student/certificate", label: "Certificate", icon: Award },
    { to: "/student/setup", label: "Setup Checklist", icon: CheckSquare },
  ],
};

const ROLE_BADGE_STYLES: Record<Role, string> = {
  ADMIN: "bg-blue-100 text-blue-800 border-blue-200",
  MENTOR: "bg-teal-100 text-teal-800 border-teal-200",
  STUDENT: "bg-sky-100 text-sky-800 border-sky-200",
};

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!user) return null;

  const navItems = NAV_BY_ROLE[user.role];

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0F172A] text-slate-100">
      <div>
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-white"
            onClick={() => setMobileOpen(false)}
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1D4ED8] text-xs font-bold tracking-tight text-white shadow-xs">
              SNA
            </div>
            <div>
              <div className="font-display text-sm font-bold leading-tight">
                SNA Square
              </div>
              <div className="text-[11px] text-slate-400">
                Student Portal
              </div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-3 py-4">
          <div className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </div>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/mentor" || item.to === "/student"}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-[#1D4ED8] text-white shadow-xs"
                        : "text-slate-300 hover:bg-[#1E293B] hover:text-white"
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
            <NavLink
              to="/change-password"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-[#1D4ED8] text-white shadow-xs"
                    : "text-slate-300 hover:bg-[#1E293B] hover:text-white"
                }`
              }
            >
              <KeyRound className="h-4 w-4 shrink-0" />
              <span>Change Password</span>
            </NavLink>
          </nav>
        </div>
      </div>

      <div className="border-t border-slate-800 p-4">
        <div className="mb-3 rounded-lg bg-slate-800/70 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-medium text-white">
              {user.fullName}
            </span>
            <span
              className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${ROLE_BADGE_STYLES[user.role]}`}
            >
              {user.role}
            </span>
          </div>
          <div className="mt-1 truncate text-xs text-slate-400">
            {user.email}
          </div>
          {user.internId && (
            <div className="mt-1.5 inline-flex items-center gap-1 rounded bg-[#0F172A] px-2 py-0.5 font-mono text-[11px] text-teal-300">
              <Users className="h-3 w-3" />
              {user.internId}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-700 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:fixed lg:inset-y-0 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold text-slate-800">
            SNA Square Portal
          </span>
          <span
            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${ROLE_BADGE_STYLES[user.role]}`}
          >
            {user.role}
          </span>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
