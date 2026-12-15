import React, { useEffect, useRef, useState } from "react";
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  CalendarCheck,
  CheckSquare,
  ClipboardList,
  ExternalLink,
  FileSpreadsheet,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  Radio,
  RefreshCw,
  ShieldAlert,
  Users,
  Video,
  X,
} from "lucide-react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useLiveSync } from "../context/LiveSyncContext";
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

const WORKSPACE_TITLE: Record<Role, string> = {
  ADMIN: "Admin Workspace",
  MENTOR: "Mentor Workspace",
  STUDENT: "Student Portal",
};

function formatSyncTimeLabel(date: Date | null): string {
  if (!date) return "Connecting...";
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  return `${diffMin}m ago`;
}

function formatSyncClockTime(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(date);
}

function formatIstShort(iso: string): string {
  try {
    return (
      new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }).format(new Date(iso)) + " IST"
    );
  } catch {
    return "";
  }
}

export function AppShell() {
  const { user, logout } = useAuth();
  const {
    enabled: liveSyncEnabled,
    setEnabled: setLiveSyncEnabled,
    status: syncStatus,
    isSyncing,
    lastSyncedAt,
    liveClassHighlight,
    recentUpdates,
    unreadCount,
    markUpdatesRead,
    toast,
    dismissToast,
    syncNow,
  } = useLiveSync();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [syncMenuOpen, setSyncMenuOpen] = useState(false);
  const [fallbackTime] = useState<Date>(() => new Date());
  const syncPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!syncMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        syncPopoverRef.current &&
        !syncPopoverRef.current.contains(event.target as Node)
      ) {
        setSyncMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [syncMenuOpen]);

  if (!user) return null;

  const navItems = NAV_BY_ROLE[user.role];

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const toggleSyncPopover = () => {
    const next = !syncMenuOpen;
    setSyncMenuOpen(next);
    if (next) {
      markUpdatesRead();
    }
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
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="truncate text-sm font-semibold text-slate-800">
              {WORKSPACE_TITLE[user.role]}
            </span>

            {liveClassHighlight && (
              <div className="hidden items-center gap-2 md:flex">
                {user.role === "STUDENT" ? (
                  <a
                    href={liveClassHighlight.meetingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                      liveClassHighlight.status === "LIVE"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                        : "border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100"
                    }`}
                    title={`${liveClassHighlight.title} (${formatIstShort(liveClassHighlight.scheduledAt)})`}
                  >
                    {liveClassHighlight.status === "LIVE" ? (
                      <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-600" />
                    ) : (
                      <Video className="h-3.5 w-3.5 text-blue-600" />
                    )}
                    <span className="max-w-[200px] truncate">
                      {liveClassHighlight.status === "LIVE"
                        ? `Live Now: ${liveClassHighlight.title}`
                        : `Next Class: ${liveClassHighlight.title}`}
                    </span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                ) : (
                  <Link
                    to={
                      user.role === "ADMIN"
                        ? "/admin/curriculum"
                        : "/mentor/curriculum"
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                      liveClassHighlight.status === "LIVE"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                        : "border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100"
                    }`}
                  >
                    {liveClassHighlight.status === "LIVE" ? (
                      <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-600" />
                    ) : (
                      <Video className="h-3.5 w-3.5 text-blue-600" />
                    )}
                    <span className="max-w-[220px] truncate">
                      {liveClassHighlight.status === "LIVE"
                        ? `Live: ${liveClassHighlight.title}`
                        : `Upcoming: ${liveClassHighlight.title}`}
                    </span>
                  </Link>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2" ref={syncPopoverRef}>
            <div className="relative flex items-center">
              <div
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs transition-colors ${
                  syncStatus === "paused"
                    ? "border-slate-200 bg-slate-50 text-slate-600"
                    : syncStatus === "reconnecting"
                      ? "border-amber-200 bg-amber-50/80 text-amber-800"
                      : "border-emerald-200 bg-emerald-50/80 text-emerald-800"
                }`}
              >
                <button
                  type="button"
                  onClick={toggleSyncPopover}
                  aria-expanded={syncMenuOpen}
                  aria-label="Live Sync status and recent updates"
                  className="inline-flex items-center gap-2 focus:outline-none"
                >
                  <span
                    className={`relative flex h-4 w-4 items-center justify-center rounded-full ${
                      syncStatus === "paused"
                        ? "bg-slate-200/80"
                        : syncStatus === "reconnecting"
                          ? "bg-amber-200/80"
                          : "bg-emerald-200/80"
                    }`}
                  >
                    {syncStatus === "live" && (
                      <span className="absolute inline-flex h-2.5 w-2.5 animate-ping rounded-full bg-emerald-400 opacity-60" />
                    )}
                    <span
                      className={`relative inline-flex h-2 w-2 rounded-full ${
                        syncStatus === "paused"
                          ? "bg-slate-400"
                          : syncStatus === "reconnecting"
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      }`}
                    />
                  </span>

                  <span className="font-semibold">
                    {syncStatus === "paused"
                      ? "Paused"
                      : syncStatus === "reconnecting"
                        ? "Offline"
                        : "Live"}
                  </span>

                  <span
                    className={`h-3.5 w-px ${
                      syncStatus === "paused"
                        ? "bg-slate-200"
                        : syncStatus === "reconnecting"
                          ? "bg-amber-200"
                          : "bg-emerald-200"
                    }`}
                  />

                  <span className="font-medium tabular-nums text-slate-600">
                    {formatSyncClockTime(lastSyncedAt ?? fallbackTime)}
                  </span>

                  {unreadCount > 0 && (
                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#1D4ED8] px-1 text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void syncNow()}
                  disabled={isSyncing}
                  title="Sync updates now"
                  aria-label="Sync updates now"
                  className={`ml-2 inline-flex items-center justify-center rounded-full p-0.5 transition-colors disabled:opacity-60 ${
                    syncStatus === "paused"
                      ? "text-slate-500 hover:text-slate-700"
                      : syncStatus === "reconnecting"
                        ? "text-amber-600 hover:text-amber-800"
                        : "text-emerald-600 hover:text-emerald-800"
                  }`}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`}
                  />
                </button>
              </div>

              {syncMenuOpen && (
                <div className="absolute right-0 top-11 z-50 w-80 max-w-[92vw] rounded-xl border border-slate-200 bg-white p-4 shadow-lg">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        <Bell className="h-4 w-4 text-[#1D4ED8]" />
                        <span>Live Sync</span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {liveSyncEnabled
                          ? `Last synced ${formatSyncTimeLabel(lastSyncedAt)}`
                          : "Automatic refresh is paused"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLiveSyncEnabled(!liveSyncEnabled)}
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                        liveSyncEnabled
                          ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {liveSyncEnabled ? "On" : "Off"}
                    </button>
                  </div>

                  <div className="mt-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      <span>Recent Activity</span>
                      <button
                        type="button"
                        onClick={() => void syncNow()}
                        className="font-medium normal-case text-[#1D4ED8] hover:underline"
                      >
                        Refresh now
                      </button>
                    </div>

                    {liveClassHighlight && user.role === "STUDENT" && (
                      <div className="rounded-lg border border-blue-100 bg-blue-50/70 p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-blue-900">
                            {liveClassHighlight.status === "LIVE"
                              ? "Class Live Now"
                              : "Scheduled Live Class"}
                          </span>
                          <span className="text-[11px] text-blue-700">
                            {formatIstShort(liveClassHighlight.scheduledAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-700">
                          {liveClassHighlight.title}
                        </p>
                        <a
                          href={liveClassHighlight.meetingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-1 rounded-md bg-[#1D4ED8] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#2563EB]"
                        >
                          <Video className="h-3 w-3" />
                          <span>Join Live Class</span>
                        </a>
                      </div>
                    )}

                    {recentUpdates.length === 0 ? (
                      <p className="py-3 text-center text-xs text-slate-500">
                        Everything is up to date.
                      </p>
                    ) : (
                      <div className="max-h-56 space-y-1.5 overflow-y-auto">
                        {recentUpdates.map((item) => (
                          <Link
                            key={item.id}
                            to={item.href}
                            onClick={() => setSyncMenuOpen(false)}
                            className="block rounded-lg border border-slate-100 px-2.5 py-2 transition-colors hover:border-slate-200 hover:bg-slate-50"
                          >
                            <div className="truncate text-xs font-medium text-slate-800">
                              {item.title}
                            </div>
                            <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500">
                              <span>{item.detail}</span>
                              <span>{formatIstShort(item.at)}</span>
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold lg:hidden ${ROLE_BADGE_STYLES[user.role]}`}
            >
              {user.role}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>

      {toast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 w-80 max-w-[90vw] rounded-xl border border-slate-200 bg-white p-4 shadow-lg"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1D4ED8]">
                Live Update
              </p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900">
                {toast.title}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">{toast.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={dismissToast}
              aria-label="Dismiss notification"
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {(toast.meetingUrl || toast.href) && (
            <div className="mt-2.5 flex items-center gap-2">
              {toast.meetingUrl && (
                <a
                  href={toast.meetingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2563EB]"
                >
                  <Video className="h-3.5 w-3.5" />
                  <span>Join Class</span>
                </a>
              )}
              {toast.href && (
                <Link
                  to={toast.href}
                  onClick={dismissToast}
                  className="inline-flex items-center rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Open
                </Link>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
