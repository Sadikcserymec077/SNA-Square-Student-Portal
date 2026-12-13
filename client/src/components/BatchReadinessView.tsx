import { useMemo, useState } from "react";
import axios from "axios";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  IdCard,
  ShieldAlert,
} from "lucide-react";
import { getFileAccessUrlRequest } from "../api/files";
import { BatchReadinessResponse, ReadinessStudent, Role } from "../types/auth";

type FilterTab = "ALL" | "NEEDS_HELP" | "PENDING_SETUP" | "READY";

interface BatchReadinessViewProps {
  data: BatchReadinessResponse;
  viewerRole: Role;
  onToggleStatus?: (student: ReadinessStudent) => void;
  actionBusy?: boolean;
}

function isStudentReady(s: ReadinessStudent): boolean {
  return (
    s.onboardingCompleted &&
    s.checklistTotalCount > 0 &&
    s.checklistCompletedCount === s.checklistTotalCount &&
    s.needHelpItems.length === 0
  );
}

export function BatchReadinessView({
  data,
  viewerRole,
  onToggleStatus,
  actionBusy = false,
}: BatchReadinessViewProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>("ALL");
  const [accessError, setAccessError] = useState<string | null>(null);

  const counts = useMemo(() => {
    const needsHelp = data.students.filter(
      (s) => s.needHelpItems.length > 0
    ).length;
    const pendingSetup = data.students.filter((s) => !isStudentReady(s)).length;
    const ready = data.students.filter(isStudentReady).length;
    return {
      all: data.students.length,
      needsHelp,
      pendingSetup,
      ready,
    };
  }, [data.students]);

  const filteredStudents = useMemo(() => {
    switch (activeTab) {
      case "NEEDS_HELP":
        return data.students.filter((s) => s.needHelpItems.length > 0);
      case "PENDING_SETUP":
        return data.students.filter((s) => !isStudentReady(s));
      case "READY":
        return data.students.filter(isStudentReady);
      default:
        return data.students;
    }
  }, [data.students, activeTab]);

  const handleOpenDocument = async (
    docType: "resume" | "collegeId",
    studentId: string
  ) => {
    setAccessError(null);
    try {
      const { url } = await getFileAccessUrlRequest(docType, studentId);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setAccessError(
          err.response?.data?.error || "Unable to open this document."
        );
      } else {
        setAccessError("Unable to open this document.");
      }
    }
  };

  const tabs: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: "ALL", label: "All", count: counts.all },
    { id: "NEEDS_HELP", label: "Needs Help", count: counts.needsHelp },
    { id: "PENDING_SETUP", label: "Pending Setup", count: counts.pendingSetup },
    { id: "READY", label: "Ready", count: counts.ready },
  ];

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">
            Total Students
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {counts.all}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs">
          <div className="text-xs font-medium text-emerald-800">
            Ready for Day 1
          </div>
          <div className="mt-1 text-2xl font-bold text-emerald-700">
            {counts.ready}
          </div>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 shadow-xs">
          <div className="text-xs font-medium text-rose-800">Needs Help</div>
          <div className="mt-1 text-2xl font-bold text-rose-700">
            {counts.needsHelp}
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
          <div className="text-xs font-medium text-amber-800">
            Setup Pending
          </div>
          <div className="mt-1 text-2xl font-bold text-amber-700">
            {counts.pendingSetup}
          </div>
        </div>
      </div>

      {accessError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{accessError}</span>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                isActive
                  ? "border-[#1D4ED8] bg-[#1D4ED8] text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] ${
                  isActive
                    ? "bg-[#2563EB] text-white"
                    : tab.id === "NEEDS_HELP" && tab.count > 0
                      ? "bg-rose-100 text-rose-800"
                      : "bg-slate-100 text-slate-700"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Students Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        {filteredStudents.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No students in this category.
          </div>
        ) : (
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Intern ID & Name</th>
                <th className="px-4 py-3">GitHub</th>
                <th className="px-4 py-3">OS & Specs</th>
                <th className="px-4 py-3">Checklist Progress</th>
                <th className="px-4 py-3">Need Help Notes</th>
                <th className="px-4 py-3">Documents</th>
                {viewerRole === "ADMIN" && onToggleStatus && (
                  <th className="px-4 py-3">Account</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {filteredStudents.map((student) => {
                const hasHelp = student.needHelpItems.length > 0;
                const ready = isStudentReady(student);

                return (
                  <tr
                    key={student.id}
                    className={`align-top ${
                      hasHelp
                        ? "bg-rose-50/50"
                        : ready
                          ? "bg-emerald-50/20"
                          : ""
                    }`}
                  >
                    <td className="px-4 py-3.5">
                      <div className="font-mono text-[11px] font-semibold text-blue-700">
                        {student.internId || "—"}
                      </div>
                      <div className="font-semibold text-slate-900">
                        {student.fullName}
                      </div>
                      <div className="mt-1">
                        {student.onboardingCompleted ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" />
                            Profile Complete
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                            <Clock className="h-3 w-3" />
                            Setup Pending
                          </span>
                        )}
                      </div>
                      {viewerRole === "ADMIN" && student.phone && (
                        <div className="mt-1 text-[11px] text-slate-500">
                          Phone: {student.phone}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-slate-700">
                      {student.githubUsername ? (
                        <a
                          href={`https://github.com/${encodeURIComponent(student.githubUsername)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[#1D4ED8] hover:underline"
                        >
                          <span>@{student.githubUsername}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-slate-700">
                      <div className="font-medium">
                        {student.primaryOs || "—"}
                      </div>
                      {student.laptopSpecs && (
                        <div className="max-w-[200px] truncate text-[11px] text-slate-500">
                          {student.laptopSpecs}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-900">
                        {student.checklistCompletedCount} /{" "}
                        {student.checklistTotalCount}
                      </div>
                      <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full rounded-full ${
                            ready ? "bg-emerald-600" : "bg-[#1D4ED8]"
                          }`}
                          style={{
                            width: `${
                              student.checklistTotalCount > 0
                                ? Math.round(
                                    (student.checklistCompletedCount /
                                      student.checklistTotalCount) *
                                      100
                                  )
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      {hasHelp ? (
                        <div className="space-y-1.5">
                          {student.needHelpItems.map((help) => (
                            <div
                              key={help.itemId}
                              className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-[11px]"
                            >
                              <div className="flex items-center gap-1 font-semibold text-amber-900">
                                <AlertTriangle className="h-3 w-3 shrink-0 text-amber-600" />
                                <span>{help.title}</span>
                              </div>
                              <p className="mt-0.5 text-amber-800">
                                {help.studentNote || "Student requested help"}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-400">None</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex flex-col gap-1.5">
                        {student.hasResume ? (
                          <button
                            type="button"
                            onClick={() =>
                              void handleOpenDocument("resume", student.id)
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <FileText className="h-3.5 w-3.5 text-[#1D4ED8]" />
                            <span>View Resume</span>
                            <ExternalLink className="h-3 w-3 text-slate-400" />
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            No resume
                          </span>
                        )}

                        {viewerRole === "ADMIN" &&
                          (student.hasCollegeId ? (
                            <button
                              type="button"
                              onClick={() =>
                                void handleOpenDocument("collegeId", student.id)
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <IdCard className="h-3.5 w-3.5 text-emerald-600" />
                              <span>View College ID</span>
                              <ExternalLink className="h-3 w-3 text-slate-400" />
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              No College ID
                            </span>
                          ))}
                      </div>
                    </td>

                    {viewerRole === "ADMIN" && onToggleStatus && (
                      <td className="px-4 py-3.5">
                        <div className="flex flex-col items-start gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              student.isActive
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-rose-100 text-rose-800"
                            }`}
                          >
                            {student.isActive ? "Active" : "Inactive"}
                          </span>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => onToggleStatus(student)}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                              student.isActive
                                ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            }`}
                          >
                            {student.isActive ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
