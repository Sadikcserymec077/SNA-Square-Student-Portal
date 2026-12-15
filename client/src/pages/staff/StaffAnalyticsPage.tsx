import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Download,
  ExternalLink,
} from "lucide-react";
import { Link } from "react-router-dom";
import { listStaffBatchesRequest } from "../../api/staff";
import {
  getAdminBatchGraduationRequest,
  getStaffBatchAnalyticsRequest,
  issueBatchCertificatesRequest,
} from "../../api/wave3";
import { useAuth } from "../../context/AuthContext";
import { useLiveSyncRefresh } from "../../context/LiveSyncContext";
import {
  Batch,
  BatchAnalyticsResponse,
  GraduationStudentRow,
} from "../../types/auth";

type AnalyticsTab = "ANALYTICS" | "GRADUATION";

export function StaffAnalyticsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [activeTab, setActiveTab] = useState<AnalyticsTab>("ANALYTICS");

  const [analytics, setAnalytics] = useState<BatchAnalyticsResponse | null>(
    null
  );
  const [graduationRows, setGraduationRows] = useState<GraduationStudentRow[]>(
    []
  );

  const [loadingBatches, setLoadingBatches] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    listStaffBatchesRequest()
      .then((data) => {
        setBatches(data);
        if (data.length > 0) setSelectedBatchId(data[0].id);
      })
      .catch(() => setError("Unable to load batches."))
      .finally(() => setLoadingBatches(false));
  }, []);

  const loadData = useCallback(
    async (batchId: string, silent = false) => {
      if (!batchId) return;
      if (!silent) {
        setLoadingData(true);
      }
      setError(null);
      try {
        const analyticsRes = await getStaffBatchAnalyticsRequest(batchId);
        setAnalytics(analyticsRes);

        if (isAdmin) {
          const gradRes = await getAdminBatchGraduationRequest(batchId);
          setGraduationRows(gradRes.students);
        }
      } catch {
        setError("Unable to load batch analytics.");
      } finally {
        setLoadingData(false);
      }
    },
    [isAdmin]
  );

  useEffect(() => {
    if (selectedBatchId) {
      void loadData(selectedBatchId, false);
    }
  }, [selectedBatchId, loadData]);

  useLiveSyncRefresh(["attendance", "assignments", "capstone", "batches"], () => {
    if (selectedBatchId) {
      return loadData(selectedBatchId, true);
    }
  });

  const handleIssueEligible = async () => {
    if (!selectedBatchId) return;
    setIssuing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await issueBatchCertificatesRequest(selectedBatchId);
      setNotice(`Issued ${res.issuedCount} certificate(s) successfully.`);
      await loadData(selectedBatchId);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.error || "Unable to issue certificates."
        );
      } else {
        setError("Unable to issue certificates.");
      }
    } finally {
      setIssuing(false);
    }
  };

  const apiBase = import.meta.env.VITE_API_BASE_URL || "/api";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Analytics & Graduation
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitor batch health, spot students who need support, and export
            reports.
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

      {isAdmin && (
        <div className="border-b border-slate-200">
          <nav className="-mb-px flex gap-6">
            <button
              type="button"
              onClick={() => setActiveTab("ANALYTICS")}
              className={`inline-flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold ${
                activeTab === "ANALYTICS"
                  ? "border-[#1D4ED8] text-[#1D4ED8]"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              }`}
            >
              <BarChart3 className="h-4 w-4" />
              <span>Batch Analytics & Radar</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("GRADUATION")}
              className={`inline-flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold ${
                activeTab === "GRADUATION"
                  ? "border-[#1D4ED8] text-[#1D4ED8]"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              }`}
            >
              <Award className="h-4 w-4" />
              <span>Graduation & Certificates</span>
            </button>
          </nav>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {loadingBatches || loadingData || !analytics ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading analytics...
        </div>
      ) : activeTab === "ANALYTICS" ? (
        <div className="space-y-6">
          {/* Admin CSV Exports */}
          {isAdmin && selectedBatchId && (
            <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <span className="mr-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                CSV Exports
              </span>
              <a
                href={`${apiBase}/admin/batches/${selectedBatchId}/export?type=attendance`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 text-[#1D4ED8]" />
                <span>Export Attendance CSV</span>
              </a>
              <a
                href={`${apiBase}/admin/batches/${selectedBatchId}/export?type=marksheet`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 text-emerald-600" />
                <span>Export Marksheet CSV</span>
              </a>
              <a
                href={`${apiBase}/admin/batches/${selectedBatchId}/export?type=shortlist`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 text-amber-600" />
                <span>Export Shortlist CSV</span>
              </a>
            </div>
          )}

          {/* KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-medium text-slate-500">
                Active Students
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                {analytics.kpis.activeStudentCount}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-medium text-slate-500">
                Avg Attendance
              </div>
              <div className="mt-1 text-2xl font-bold text-emerald-700">
                {analytics.kpis.overallAttendancePercent}%
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-medium text-slate-500">
                Submission Rate
              </div>
              <div className="mt-1 text-2xl font-bold text-blue-700">
                {analytics.kpis.assignmentSubmissionRatePercent}%
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-medium text-slate-500">
                Assignment Avg
              </div>
              <div className="mt-1 text-2xl font-bold text-sky-700">
                {analytics.kpis.averageAssignmentScorePercent}%
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-medium text-slate-500">
                Practical Test Avg
              </div>
              <div className="mt-1 text-2xl font-bold text-[#0D9488]">
                {analytics.kpis.averagePracticalTestPercent}%
              </div>
            </div>
          </div>

          {/* Weekly Submission Progress Bars */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-4 text-base font-semibold text-slate-900">
              Weekly Submission Progress
            </h2>
            {analytics.weeklyTrend.length === 0 ? (
              <p className="text-xs text-slate-500">
                No published assignments yet.
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                {analytics.weeklyTrend.map((w) => (
                  <div key={w.weekNumber}>
                    <div className="flex justify-between font-medium text-slate-700">
                      <span>
                        {w.weekNumber > 0 ? `Week ${w.weekNumber}: ` : ""}
                        {w.title}
                      </span>
                      <span>
                        {w.totalSubmissions}/{w.possibleSubmissions} (
                        {w.submissionRatePercent}%)
                      </span>
                    </div>
                    <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-[#1D4ED8]"
                        style={{ width: `${w.submissionRatePercent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* At-Risk Student Radar */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
              <h2 className="text-base font-semibold text-slate-900">
                At-Risk Students ({analytics.atRiskStudents.length})
              </h2>
            </div>

            {analytics.atRiskStudents.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No students flagged at risk right now.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Attendance</th>
                      <th className="px-4 py-3">Overdue Tasks</th>
                      <th className="px-4 py-3">Practical Avg</th>
                      <th className="px-4 py-3">Flags</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {analytics.atRiskStudents.map((st) => (
                      <tr key={st.studentId} className="bg-rose-50/30">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {st.fullName}
                          </div>
                          <div className="font-mono text-blue-700">
                            {st.internId || "—"}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          {st.attendancePercent}%
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          {st.overdueUnsubmittedCount}
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          {st.practicalTestPercent}%
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {st.riskReasons.map((reason) => (
                              <span
                                key={reason}
                                className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800"
                              >
                                {reason}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Admin Graduation & Certificates Tab */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-xs text-slate-600">
              Eligibility rule:{" "}
              <span className="font-semibold text-slate-900">
                Attendance &ge; 80% and Weighted Score &ge; 70%
              </span>
            </div>
            <button
              type="button"
              disabled={issuing}
              onClick={() => void handleIssueEligible()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              <Award className="h-4 w-4" />
              <span>
                {issuing ? "Issuing..." : "Issue Eligible Certificates"}
              </span>
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Attendance (20%)</th>
                  <th className="px-4 py-3">Assignments (30%)</th>
                  <th className="px-4 py-3">Practical (20%)</th>
                  <th className="px-4 py-3">Viva (30%)</th>
                  <th className="px-4 py-3">Final Score</th>
                  <th className="px-4 py-3">Certificate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {graduationRows.map((row) => (
                  <tr key={row.studentId}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {row.fullName}
                      </div>
                      <div className="font-mono text-blue-700">
                        {row.internId || "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3">{row.attendancePercent}%</td>
                    <td className="px-4 py-3">{row.assignmentPercent}%</td>
                    <td className="px-4 py-3">{row.practicalTestPercent}%</td>
                    <td className="px-4 py-3">{row.vivaPercent}%</td>
                    <td className="px-4 py-3">
                      <span className="font-bold text-slate-900">
                        {row.finalWeightedScore}%
                      </span>{" "}
                      <span className="text-slate-500">({row.gradeLabel})</span>
                    </td>
                    <td className="px-4 py-3">
                      {row.certificate ? (
                        <Link
                          to={`/verify/${row.certificate.credentialId}`}
                          target="_blank"
                          className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700 hover:underline"
                        >
                          <span>{row.certificate.credentialId}</span>
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      ) : row.isEligible ? (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                          Eligible
                        </span>
                      ) : (
                        <span className="text-slate-400">Not Eligible</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
