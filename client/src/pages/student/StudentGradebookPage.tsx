import { useCallback, useEffect, useState } from "react";
import { Award, CheckCircle2, ClipboardCheck, ExternalLink, Mic, X } from "lucide-react";
import { getStudentGradebookRequest } from "../../api/wave2";
import {
  getStudentPracticalTestsRequest,
  getStudentVivaSlotsRequest,
} from "../../api/wave3";
import { useLiveSyncRefresh } from "../../context/LiveSyncContext";
import {
  StudentGradebookItem,
  StudentGradebookResponse,
  StudentPracticalTestItem,
  StudentVivaSlotBooking,
} from "../../types/auth";
import { formatIstDateTime } from "../../utils/videoEmbed";

type GradebookTab = "ASSIGNMENTS" | "PRACTICAL_TESTS" | "VIVA";

export function StudentGradebookPage() {
  const [activeTab, setActiveTab] = useState<GradebookTab>("ASSIGNMENTS");
  const [data, setData] = useState<StudentGradebookResponse | null>(null);
  const [practicalTests, setPracticalTests] = useState<
    StudentPracticalTestItem[]
  >([]);
  const [vivaBooking, setVivaBooking] = useState<StudentVivaSlotBooking | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] =
    useState<StudentGradebookItem | null>(null);

  const loadGradebook = useCallback(async () => {
    try {
      const [gradeRes, testsRes, vivaRes] = await Promise.all([
        getStudentGradebookRequest(),
        getStudentPracticalTestsRequest(),
        getStudentVivaSlotsRequest(),
      ]);
      setData(gradeRes);
      setPracticalTests(testsRes);
      setVivaBooking(vivaRes.myBooking);
    } catch {
      setError("Unable to load your gradebook right now.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGradebook();
  }, [loadGradebook]);

  useLiveSyncRefresh(["assignments", "capstone"], loadGradebook);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Gradebook
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Review your scores across assignments, practical tests, and your
          technical viva.
        </p>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200">
        <nav className="-mb-px flex gap-6">
          <button
            type="button"
            onClick={() => setActiveTab("ASSIGNMENTS")}
            className={`inline-flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold ${
              activeTab === "ASSIGNMENTS"
                ? "border-[#1D4ED8] text-[#1D4ED8]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <Award className="h-4 w-4" />
            <span>Assignments</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("PRACTICAL_TESTS")}
            className={`inline-flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold ${
              activeTab === "PRACTICAL_TESTS"
                ? "border-[#1D4ED8] text-[#1D4ED8]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <ClipboardCheck className="h-4 w-4" />
            <span>Practical Tests ({practicalTests.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("VIVA")}
            className={`inline-flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold ${
              activeTab === "VIVA"
                ? "border-[#1D4ED8] text-[#1D4ED8]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <Mic className="h-4 w-4" />
            <span>Technical Viva</span>
          </button>
        </nav>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading gradebook...
        </div>
      ) : activeTab === "ASSIGNMENTS" ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-5 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-blue-700">
                <Award className="h-4 w-4" />
                <span>Assignment Average</span>
              </div>
              <div className="mt-2 text-3xl font-bold text-blue-900">
                {data.summary.averagePercent}%
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Graded Assignments
              </div>
              <div className="mt-2 text-3xl font-bold text-slate-900">
                {data.summary.gradedCount} / {data.summary.totalAssignments}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Total Points Earned
              </div>
              <div className="mt-2 text-3xl font-bold text-slate-900">
                {data.summary.totalEarnedMarks} /{" "}
                {data.summary.totalPossibleMarks}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
            {data.items.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No published assignments yet.
              </div>
            ) : (
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Assignment</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Score</th>
                    <th className="px-5 py-3">Feedback</th>
                    <th className="px-5 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {data.items.map((item) => {
                    const sub = item.submission;
                    return (
                      <tr key={item.assignmentId} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          {item.module && (
                            <div className="text-[11px] font-semibold text-[#1D4ED8]">
                              Week {item.module.weekNumber}
                            </div>
                          )}
                          <div className="font-semibold text-slate-900">
                            {item.title}
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              sub?.status === "GRADED"
                                ? "bg-blue-100 text-blue-800"
                                : sub?.status === "CHANGES_REQUESTED"
                                  ? "bg-rose-100 text-rose-800"
                                  : sub
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {sub ? sub.status.replace("_", " ") : "Pending"}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-slate-900">
                          {sub?.marksObtained !== null &&
                          sub?.marksObtained !== undefined
                            ? `${sub.marksObtained} / ${item.maxMarks}`
                            : "—"}
                        </td>
                        <td className="max-w-xs truncate px-5 py-3.5 text-slate-600">
                          {sub?.mentorFeedback || "—"}
                        </td>
                        <td className="px-5 py-3.5">
                          {sub?.rubricBreakdown || sub?.mentorFeedback ? (
                            <button
                              type="button"
                              onClick={() => setSelectedItem(item)}
                              className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 font-semibold text-blue-700 hover:bg-blue-100"
                            >
                              View Rubric
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </>
      ) : activeTab === "PRACTICAL_TESTS" ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          {practicalTests.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No practical tests published yet.
            </div>
          ) : (
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Week & Test</th>
                  <th className="px-5 py-3">Scheduled Date</th>
                  <th className="px-5 py-3">Score</th>
                  <th className="px-5 py-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {practicalTests.map((t) => (
                  <tr key={t.id}>
                    <td className="px-5 py-3.5">
                      <div className="text-[11px] font-semibold text-[#1D4ED8]">
                        Week {t.weekNumber}
                      </div>
                      <div className="font-semibold text-slate-900">
                        {t.title}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {t.scheduledDate}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      {t.marksObtained !== null
                        ? `${t.marksObtained} / ${t.maxMarks}`
                        : "Pending"}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {t.remarks || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          {!vivaBooking ? (
            <p className="text-sm text-slate-500">
              You have not booked a Technical Viva slot yet. Visit the Viva &
              Squad page to pick an open time slot.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#1D4ED8]">
                    Mentor: {vivaBooking.mentorName}
                  </div>
                  <div className="text-base font-bold text-slate-900">
                    {formatIstDateTime(vivaBooking.startsAt)} (
                    {vivaBooking.durationMinutes} mins)
                  </div>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    vivaBooking.status === "COMPLETED"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-blue-100 text-blue-800"
                  }`}
                >
                  {vivaBooking.status}
                </span>
              </div>

              {vivaBooking.status === "COMPLETED" ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                  <div className="font-bold text-slate-900">
                    Viva Score: {vivaBooking.score ?? 0} / 100
                  </div>
                  {vivaBooking.feedback && (
                    <p className="mt-2 text-xs leading-relaxed text-slate-700">
                      {vivaBooking.feedback}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-600">
                  Your viva evaluation and score will appear here once
                  completed.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Rubric Breakdown Modal */}
      {selectedItem && selectedItem.submission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {selectedItem.title}
                </h3>
                {selectedItem.submission.gradedAt && (
                  <p className="text-xs text-slate-500">
                    Reviewed {formatIstDateTime(selectedItem.submission.gradedAt)}
                    {selectedItem.submission.gradedByName
                      ? ` by ${selectedItem.submission.gradedByName}`
                      : ""}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {selectedItem.submission.rubricBreakdown && (
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                  <div className="flex items-center justify-between font-semibold text-slate-900">
                    <span>Rubric Breakdown</span>
                    <span className="text-blue-700">
                      {selectedItem.submission.marksObtained} /{" "}
                      {selectedItem.maxMarks}
                    </span>
                  </div>
                  {[
                    {
                      label: "Functionality",
                      score:
                        selectedItem.submission.rubricBreakdown.functionality,
                      max: 40,
                    },
                    {
                      label: "Code / Test Quality",
                      score: selectedItem.submission.rubricBreakdown.quality,
                      max: 25,
                    },
                    {
                      label: "Git & Docs",
                      score: selectedItem.submission.rubricBreakdown.gitHygiene,
                      max: 15,
                    },
                    {
                      label: "Timeliness & Demo",
                      score: selectedItem.submission.rubricBreakdown.timeliness,
                      max: 20,
                    },
                  ].map((row) => (
                    <div key={row.label} className="space-y-1">
                      <div className="flex justify-between text-slate-700">
                        <span>{row.label}</span>
                        <span className="font-semibold">
                          {row.score} / {row.max}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-[#1D4ED8]"
                          style={{
                            width: `${Math.round((row.score / row.max) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {selectedItem.submission.mentorFeedback && (
                <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Mentor Feedback</span>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-slate-700">
                    {selectedItem.submission.mentorFeedback}
                  </p>
                </div>
              )}

              <a
                href={selectedItem.submission.prUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline"
              >
                <span>Open Submitted Pull Request</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
