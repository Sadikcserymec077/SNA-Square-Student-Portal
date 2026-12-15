import { useCallback, useEffect, useState } from "react";
import { CalendarCheck, CheckCircle2, Save } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { listStaffBatchesRequest } from "../../api/staff";
import {
  getStaffBatchAttendanceRequest,
  getStaffBatchLeavesRequest,
  markStaffBatchAttendanceRequest,
  reviewLeaveRequest,
} from "../../api/wave2";
import { useLiveSyncRefresh } from "../../context/LiveSyncContext";
import {
  AttendanceStatus,
  Batch,
  LeaveRequestItem,
  StaffAttendanceRow,
} from "../../types/auth";

type StaffAttTab = "DAILY" | "LEAVES";

const STATUS_OPTIONS: AttendanceStatus[] = [
  "PRESENT",
  "LATE",
  "EXCUSED",
  "ABSENT",
];

export function StaffAttendancePage() {
  const [searchParams] = useSearchParams();
  const initialBatchParam = searchParams.get("batchId") ?? "";
  const initialDateParam = searchParams.get("date") ?? "";
  const validDateParam = /^\d{4}-\d{2}-\d{2}$/.test(initialDateParam)
    ? initialDateParam
    : "";

  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [activeTab, setActiveTab] = useState<StaffAttTab>("DAILY");

  const todayIst = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());

  const [sessionDate, setSessionDate] = useState(validDateParam || todayIst);
  const [rows, setRows] = useState<StaffAttendanceRow[]>([]);
  const [draftStatuses, setDraftStatuses] = useState<
    Record<string, AttendanceStatus>
  >({});

  const [leaves, setLeaves] = useState<LeaveRequestItem[]>([]);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const [loadingBatches, setLoadingBatches] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  useEffect(() => {
    listStaffBatchesRequest()
      .then((data) => {
        setBatches(data);
        if (data.length > 0) {
          const matching = initialBatchParam
            ? data.find((b) => b.id === initialBatchParam)
            : undefined;
          setSelectedBatchId(matching ? matching.id : data[0].id);
        }
      })
      .catch(() => setError("Unable to load batches."))
      .finally(() => setLoadingBatches(false));
  }, [initialBatchParam]);

  const loadData = useCallback(
    async (batchId: string, date: string, silent = false) => {
      if (!batchId) return;
      if (!silent) {
        setLoadingData(true);
        setSaveNotice(null);
      }
      setError(null);
      try {
        const [attRes, leavesRes] = await Promise.all([
          getStaffBatchAttendanceRequest(batchId, date),
          getStaffBatchLeavesRequest(batchId),
        ]);
        setRows(attRes.students);
        if (!silent) {
          const initial: Record<string, AttendanceStatus> = {};
          for (const s of attRes.students) {
            // Default unmarked students to PRESENT for one-click attendance marking
            initial[s.studentId] = s.status ?? "PRESENT";
          }
          setDraftStatuses(initial);
        }
        setLeaves(leavesRes);
      } catch {
        setError("Unable to load attendance and leave records.");
      } finally {
        setLoadingData(false);
      }
    },
    []
  );

  useEffect(() => {
    if (selectedBatchId) {
      void loadData(selectedBatchId, sessionDate, false);
    }
  }, [selectedBatchId, sessionDate, loadData]);

  useLiveSyncRefresh(["attendance"], () => {
    if (selectedBatchId) {
      return loadData(selectedBatchId, sessionDate, true);
    }
  });

  const handleSaveAttendance = async () => {
    if (!selectedBatchId || rows.length === 0) return;
    setSaving(true);
    setError(null);
    setSaveNotice(null);
    try {
      await markStaffBatchAttendanceRequest(selectedBatchId, {
        sessionDate,
        records: rows.map((r) => ({
          studentId: r.studentId,
          status: draftStatuses[r.studentId] ?? "PRESENT",
        })),
      });
      setSaveNotice(`Attendance saved for ${sessionDate}.`);
      await loadData(selectedBatchId, sessionDate);
      setSaveNotice(`Attendance saved for ${sessionDate}.`);
    } catch {
      setError("Unable to save attendance.");
    } finally {
      setSaving(false);
    }
  };

  const handleReviewLeave = async (
    leaveId: string,
    status: "APPROVED" | "REJECTED"
  ) => {
    setSaving(true);
    setError(null);
    try {
      await reviewLeaveRequest(leaveId, {
        status,
        reviewNote: reviewNotes[leaveId]?.trim() || null,
      });
      await loadData(selectedBatchId, sessionDate);
    } catch {
      setError("Unable to update leave request.");
    } finally {
      setSaving(false);
    }
  };

  const pendingLeavesCount = leaves.filter((l) => l.status === "PENDING").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Attendance & Leave Requests
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Mark daily session attendance and review student leave applications.
          </p>
        </div>

        {batches.length > 0 && (
          <select
            value={selectedBatchId}
            onChange={(e) => setSelectedBatchId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 shadow-xs"
          >
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200">
        <nav className="-mb-px flex gap-6">
          <button
            type="button"
            onClick={() => setActiveTab("DAILY")}
            className={`inline-flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold ${
              activeTab === "DAILY"
                ? "border-[#1D4ED8] text-[#1D4ED8]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <CalendarCheck className="h-4 w-4" />
            <span>Daily Attendance</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("LEAVES")}
            className={`inline-flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold ${
              activeTab === "LEAVES"
                ? "border-[#1D4ED8] text-[#1D4ED8]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <span>Leave Requests</span>
            {pendingLeavesCount > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                {pendingLeavesCount}
              </span>
            )}
          </button>
        </nav>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {saveNotice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{saveNotice}</span>
        </div>
      )}

      {loadingBatches ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading batches...
        </div>
      ) : batches.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No batches assigned yet.
        </div>
      ) : activeTab === "DAILY" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Session Date
              </label>
              <input
                type="date"
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <button
              type="button"
              disabled={saving || rows.length === 0}
              onClick={() => void handleSaveAttendance()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? "Saving..." : "Save Attendance"}</span>
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
            {loadingData ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Loading students...
              </div>
            ) : rows.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No active students in this batch yet.
              </div>
            ) : (
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Intern ID</th>
                    <th className="px-4 py-3">Student Name</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {rows.map((row) => {
                    const current = draftStatuses[row.studentId] ?? "PRESENT";
                    return (
                      <tr key={row.studentId}>
                        <td className="px-4 py-3 font-mono font-semibold text-blue-700">
                          {row.internId || "—"}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-semibold text-slate-900">
                            {row.fullName}
                          </span>
                          {!row.marked && (
                            <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                              Unmarked (default Present)
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {STATUS_OPTIONS.map((opt) => {
                              const active = current === opt;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() =>
                                    setDraftStatuses((prev) => ({
                                      ...prev,
                                      [row.studentId]: opt,
                                    }))
                                  }
                                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                    active
                                      ? opt === "PRESENT"
                                        ? "border-emerald-600 bg-emerald-600 text-white"
                                        : opt === "LATE"
                                          ? "border-amber-500 bg-amber-500 text-white"
                                          : opt === "EXCUSED"
                                            ? "border-sky-600 bg-sky-600 text-white"
                                            : "border-rose-600 bg-rose-600 text-white"
                                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                                  }`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : (
        /* Leave Requests Queue */
        <div className="space-y-3">
          {leaves.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No leave requests for this batch yet.
            </div>
          ) : (
            leaves.map((leave) => (
              <div
                key={leave.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-700">
                        {leave.student?.internId || "—"}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">
                        {leave.student?.fullName}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          leave.status === "APPROVED"
                            ? "bg-emerald-100 text-emerald-800"
                            : leave.status === "REJECTED"
                              ? "bg-rose-100 text-rose-800"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {leave.status}
                      </span>
                    </div>
                    <div className="text-xs font-medium text-slate-600">
                      Dates:{" "}
                      {leave.fromDate === leave.toDate
                        ? leave.fromDate
                        : `${leave.fromDate} → ${leave.toDate}`}
                    </div>
                    <p className="text-xs text-slate-700">{leave.reason}</p>
                    {leave.reviewNote && (
                      <p className="text-[11px] text-slate-500">
                        Note: {leave.reviewNote}
                      </p>
                    )}
                  </div>

                  {leave.status === "PENDING" && (
                    <div className="flex flex-col gap-2 sm:w-72">
                      <input
                        type="text"
                        placeholder="Optional review note"
                        value={reviewNotes[leave.id] ?? ""}
                        onChange={(e) =>
                          setReviewNotes((prev) => ({
                            ...prev,
                            [leave.id]: e.target.value,
                          }))
                        }
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            void handleReviewLeave(leave.id, "APPROVED")
                          }
                          className="flex-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            void handleReviewLeave(leave.id, "REJECTED")
                          }
                          className="flex-1 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
