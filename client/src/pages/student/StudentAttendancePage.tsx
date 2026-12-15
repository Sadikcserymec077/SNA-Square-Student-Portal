import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Calendar, CheckCircle2, Send } from "lucide-react";
import {
  createStudentLeaveRequest,
  getStudentAttendanceRequest,
  getStudentLeavesRequest,
} from "../../api/wave2";
import { useLiveSyncRefresh } from "../../context/LiveSyncContext";
import {
  AttendanceStatus,
  LeaveRequestItem,
  StudentAttendanceRecord,
} from "../../types/auth";

const ATTENDANCE_BADGE: Record<AttendanceStatus, string> = {
  PRESENT: "bg-emerald-100 text-emerald-800",
  LATE: "bg-amber-100 text-amber-800",
  EXCUSED: "bg-sky-100 text-sky-800",
  ABSENT: "bg-rose-100 text-rose-800",
};

export function StudentAttendancePage() {
  const [records, setRecords] = useState<StudentAttendanceRecord[]>([]);
  const [summary, setSummary] = useState({
    totalDays: 0,
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
    attendancePercent: 0,
  });
  const [leaves, setLeaves] = useState<LeaveRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const todayYmd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());

  const [fromDate, setFromDate] = useState(todayYmd);
  const [toDate, setToDate] = useState(todayYmd);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [leaveSuccess, setLeaveSuccess] = useState<string | null>(null);

  const loadAll = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const [attRes, leavesRes] = await Promise.all([
        getStudentAttendanceRequest(),
        getStudentLeavesRequest(),
      ]);
      setRecords(attRes.records);
      setSummary(attRes.summary);
      setLeaves(leavesRes);
    } catch {
      setError("Unable to load attendance and leave records.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  useLiveSyncRefresh(["attendance"], () => loadAll(true));

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setLeaveSuccess(null);

    try {
      await createStudentLeaveRequest({
        fromDate,
        toDate,
        reason: reason.trim(),
      });
      setReason("");
      setLeaveSuccess("Leave request submitted for mentor review.");
      await loadAll();
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.error || "Unable to submit leave request."
        );
      } else {
        setError("Unable to submit leave request.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Attendance & Leaves
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Track your daily attendance percentage and request leave when needed.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Attendance Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 shadow-xs">
          <div className="text-xs font-medium text-blue-800">Attendance</div>
          <div className="mt-1 text-2xl font-bold text-blue-900">
            {summary.attendancePercent}%
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Present</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700">
            {summary.present}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Late</div>
          <div className="mt-1 text-2xl font-bold text-amber-700">
            {summary.late}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Excused</div>
          <div className="mt-1 text-2xl font-bold text-sky-700">
            {summary.excused}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Absent</div>
          <div className="mt-1 text-2xl font-bold text-rose-700">
            {summary.absent}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Apply Leave Form */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Calendar className="h-5 w-5 text-[#1D4ED8]" />
            <span>Apply for Leave</span>
          </h2>

          {leaveSuccess && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{leaveSuccess}</span>
            </div>
          )}

          <form onSubmit={handleApplyLeave} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  From Date
                </label>
                <input
                  type="date"
                  required
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  To Date
                </label>
                <input
                  type="date"
                  required
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Reason
              </label>
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Briefly explain your leave request (e.g. college exam, medical appointment)"
                className="mt-1 block w-full rounded-lg border border-slate-300 p-3 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? "Submitting..." : "Submit Leave Request"}</span>
            </button>
          </form>
        </div>

        {/* My Leave Requests */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <h2 className="text-base font-semibold text-slate-900">
            My Leave Requests
          </h2>
          {loading ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Loading...
            </div>
          ) : leaves.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No leave requests submitted yet.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {leaves.map((l) => (
                <div
                  key={l.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {l.fromDate === l.toDate
                        ? l.fromDate
                        : `${l.fromDate} → ${l.toDate}`}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        l.status === "APPROVED"
                          ? "bg-emerald-100 text-emerald-800"
                          : l.status === "REJECTED"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {l.status}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-700">{l.reason}</p>
                  {l.reviewNote && (
                    <p className="mt-1.5 text-[11px] text-slate-600">
                      <span className="font-semibold">Reviewer note:</span>{" "}
                      {l.reviewNote}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Attendance Log Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Daily Attendance Log ({records.length} sessions)
          </h2>
        </div>
        {records.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No attendance sessions recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {records.map((rec) => (
                  <tr key={rec.id}>
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {rec.sessionDate}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ATTENDANCE_BADGE[rec.status]}`}
                      >
                        {rec.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
