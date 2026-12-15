import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  GitPullRequest,
  Globe,
  History,
  MessageSquare,
  Send,
  Video,
  X,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import {
  getStudentAssignmentDetailRequest,
  getStudentAssignmentsRequest,
  submitStudentAssignmentRequest,
} from "../../api/assignments";
import { MarkdownContent } from "../../components/MarkdownContent";
import { useLiveSyncRefresh } from "../../context/LiveSyncContext";
import {
  StudentAssignmentItem,
  StudentSubmissionSummary,
  SubmissionRevisionItem,
} from "../../types/auth";
import {
  formatIstDateTime,
  formatRelativeCountdown,
} from "../../utils/videoEmbed";

type FilterTab =
  | "ALL"
  | "PENDING"
  | "SUBMITTED"
  | "CHANGES_REQUESTED"
  | "GRADED";

const CLIENT_PR_REGEX =
  /^https:\/\/(?:www\.)?github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]+)\/pull\/([1-9][0-9]*)\/?$/;

interface DraftState {
  prUrl: string;
  liveUrl: string;
  demoVideoUrl: string;
  studentNotes: string;
}

function getDraftStorageKey(assignmentId: string): string {
  return `assignment_draft_${assignmentId}`;
}

function getStatusBadge(
  submission: StudentSubmissionSummary | null
): { label: string; style: string } {
  if (!submission) {
    return {
      label: "Pending",
      style: "bg-slate-100 text-slate-700 border-slate-200",
    };
  }
  switch (submission.status) {
    case "SUBMITTED":
      return {
        label: "Submitted",
        style: "bg-emerald-100 text-emerald-800 border-emerald-200",
      };
    case "LATE":
      return {
        label: "Submitted Late",
        style: "bg-amber-100 text-amber-800 border-amber-200",
      };
    case "CHANGES_REQUESTED":
      return {
        label: "Changes Requested",
        style: "bg-rose-100 text-rose-800 border-rose-200",
      };
    case "GRADED":
      return {
        label: "Graded",
        style: "bg-blue-100 text-blue-800 border-blue-200",
      };
  }
}

export function StudentAssignmentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [githubOrgName, setGithubOrgName] = useState<string | null>(null);
  const [assignments, setAssignments] = useState<StudentAssignmentItem[]>([]);
  const [activeTab, setActiveTab] = useState<FilterTab>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Selected Workspace Drawer state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailAssignment, setDetailAssignment] =
    useState<Omit<StudentAssignmentItem, "submission"> | null>(null);
  const [detailSubmission, setDetailSubmission] =
    useState<StudentSubmissionSummary | null>(null);
  const [detailRevisions, setDetailRevisions] = useState<
    SubmissionRevisionItem[]
  >([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Form state
  const [prUrl, setPrUrl] = useState("");
  const [liveUrl, setLiveUrl] = useState("");
  const [demoVideoUrl, setDemoVideoUrl] = useState("");
  const [studentNotes, setStudentNotes] = useState("");
  const [isEditingExisting, setIsEditingExisting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const loadList = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await getStudentAssignmentsRequest();
      setGithubOrgName(data.githubOrgName);
      setAssignments(data.assignments);
    } catch {
      setError("Unable to load assignments right now.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList(false);
  }, [loadList]);

  useLiveSyncRefresh(["assignments"], () => loadList(true));

  const openAssignment = useCallback(async (assignmentId: string) => {
    setSelectedId(assignmentId);
    setLoadingDetail(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    try {
      const detail = await getStudentAssignmentDetailRequest(assignmentId);
      setGithubOrgName(detail.githubOrgName);
      setDetailAssignment(detail.assignment);
      setDetailSubmission(detail.submission);
      setDetailRevisions(detail.revisions);

      // Load unsent local draft if available, otherwise populate from existing submission
      const rawDraft = localStorage.getItem(getDraftStorageKey(assignmentId));
      if (rawDraft) {
        try {
          const parsed = JSON.parse(rawDraft) as DraftState;
          setPrUrl(parsed.prUrl || "");
          setLiveUrl(parsed.liveUrl || "");
          setDemoVideoUrl(parsed.demoVideoUrl || "");
          setStudentNotes(parsed.studentNotes || "");
          setIsEditingExisting(true);
        } catch {
          setPrUrl(detail.submission?.prUrl ?? "");
          setLiveUrl(detail.submission?.liveUrl ?? "");
          setDemoVideoUrl(detail.submission?.demoVideoUrl ?? "");
          setStudentNotes(detail.submission?.studentNotes ?? "");
          setIsEditingExisting(!detail.submission);
        }
      } else {
        setPrUrl(detail.submission?.prUrl ?? "");
        setLiveUrl(detail.submission?.liveUrl ?? "");
        setDemoVideoUrl(detail.submission?.demoVideoUrl ?? "");
        setStudentNotes(detail.submission?.studentNotes ?? "");
        setIsEditingExisting(!detail.submission);
      }
    } catch {
      setSubmitError("Unable to open this assignment.");
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    const queryId = searchParams.get("id");
    if (queryId && !loading && assignments.some((a) => a.id === queryId)) {
      void openAssignment(queryId);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, loading, assignments, openAssignment]);

  // Persist unsent draft fields in localStorage while editing
  useEffect(() => {
    if (!selectedId || !isEditingExisting) return;
    if (detailSubmission?.status === "GRADED") return;

    const draft: DraftState = {
      prUrl,
      liveUrl,
      demoVideoUrl,
      studentNotes,
    };

    const hasAnyValue =
      draft.prUrl || draft.liveUrl || draft.demoVideoUrl || draft.studentNotes;
    const isUnchangedFromSaved =
      detailSubmission &&
      draft.prUrl === (detailSubmission.prUrl ?? "") &&
      draft.liveUrl === (detailSubmission.liveUrl ?? "") &&
      draft.demoVideoUrl === (detailSubmission.demoVideoUrl ?? "") &&
      draft.studentNotes === (detailSubmission.studentNotes ?? "");

    if (hasAnyValue && !isUnchangedFromSaved) {
      localStorage.setItem(
        getDraftStorageKey(selectedId),
        JSON.stringify(draft)
      );
    }
  }, [
    selectedId,
    isEditingExisting,
    prUrl,
    liveUrl,
    demoVideoUrl,
    studentNotes,
    detailSubmission,
  ]);

  const counts = useMemo(() => {
    let pending = 0;
    let submitted = 0;
    let changesRequested = 0;
    let graded = 0;

    for (const a of assignments) {
      if (!a.submission) pending += 1;
      else if (
        a.submission.status === "SUBMITTED" ||
        a.submission.status === "LATE"
      ) {
        submitted += 1;
      } else if (a.submission.status === "CHANGES_REQUESTED") {
        changesRequested += 1;
      } else if (a.submission.status === "GRADED") {
        graded += 1;
      }
    }

    return { pending, submitted, changesRequested, graded };
  }, [assignments]);

  const filteredAssignments = useMemo(() => {
    switch (activeTab) {
      case "PENDING":
        return assignments.filter((a) => !a.submission);
      case "SUBMITTED":
        return assignments.filter(
          (a) =>
            a.submission?.status === "SUBMITTED" ||
            a.submission?.status === "LATE"
        );
      case "CHANGES_REQUESTED":
        return assignments.filter(
          (a) => a.submission?.status === "CHANGES_REQUESTED"
        );
      case "GRADED":
        return assignments.filter((a) => a.submission?.status === "GRADED");
      default:
        return assignments;
    }
  }, [assignments, activeTab]);

  const prCheck = useMemo(() => {
    const val = prUrl.trim();
    if (!val) return { state: "empty" as const, message: "" };
    const match = val.match(CLIENT_PR_REGEX);
    if (!match) {
      return {
        state: "invalid" as const,
        message: `Format should look like https://github.com/${githubOrgName || "<org>"}/<repo>/pull/1`,
      };
    }
    const owner = match[1];
    if (
      githubOrgName &&
      owner.toLowerCase() !== githubOrgName.toLowerCase()
    ) {
      return {
        state: "invalid" as const,
        message: `Pull Request must belong to the ${githubOrgName} organization.`,
      };
    }
    return {
      state: "valid" as const,
      message: "Valid GitHub Pull Request link",
    };
  }, [prUrl, githubOrgName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    setSubmitError(null);
    setSubmitSuccess(null);
    setSubmitting(true);

    try {
      await submitStudentAssignmentRequest(selectedId, {
        prUrl: prUrl.trim(),
        liveUrl: liveUrl.trim() || null,
        demoVideoUrl: demoVideoUrl.trim() || null,
        studentNotes: studentNotes.trim() || null,
      });

      localStorage.removeItem(getDraftStorageKey(selectedId));
      setSubmitSuccess("Your submission has been saved!");
      setIsEditingExisting(false);
      await Promise.all([loadList(), openAssignment(selectedId)]);
      setSubmitSuccess("Your submission has been saved!");
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setSubmitError(
          err.response?.data?.error ||
            "Please check your links and try submitting again."
        );
      } else {
        setSubmitError("Unable to save submission.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Assignments
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          View task instructions, submit your GitHub Pull Requests, and track
          mentor feedback.
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Pending</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {counts.pending}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs">
          <div className="text-xs font-medium text-emerald-800">Submitted</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700">
            {counts.submitted}
          </div>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 shadow-xs">
          <div className="text-xs font-medium text-rose-800">
            Changes Requested
          </div>
          <div className="mt-1 text-2xl font-bold text-rose-700">
            {counts.changesRequested}
          </div>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 shadow-xs">
          <div className="text-xs font-medium text-blue-800">Graded</div>
          <div className="mt-1 text-2xl font-bold text-blue-700">
            {counts.graded}
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "ALL", label: `All (${assignments.length})` },
            { id: "PENDING", label: `Pending (${counts.pending})` },
            { id: "SUBMITTED", label: `Submitted (${counts.submitted})` },
            {
              id: "CHANGES_REQUESTED",
              label: `Changes Requested (${counts.changesRequested})`,
            },
            { id: "GRADED", label: `Graded (${counts.graded})` },
          ] as Array<{ id: FilterTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === tab.id
                ? "border-[#1D4ED8] bg-[#1D4ED8] text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Assignment Cards */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading assignments...
        </div>
      ) : filteredAssignments.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          <ClipboardList className="mb-2 h-7 w-7 text-slate-300" />
          <span>No assignments match this filter yet.</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredAssignments.map((item) => {
            const badge = getStatusBadge(item.submission);
            const countdown = formatRelativeCountdown(item.dueAt);
            const isPastDue = countdown === "Past due";

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => void openAssignment(item.id)}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left shadow-xs transition-all hover:border-blue-300 hover:shadow-sm"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.module && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          Week {item.module.weekNumber}
                        </span>
                      )}
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                          item.type === "MILESTONE_PROJECT"
                            ? "bg-blue-50 text-blue-700"
                            : "bg-sky-50 text-sky-700"
                        }`}
                      >
                        {item.type === "MILESTONE_PROJECT"
                          ? "Milestone"
                          : "Weekly Task"}
                      </span>
                    </div>

                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.style}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  <h2 className="mt-3 text-base font-semibold text-slate-900">
                    {item.title}
                  </h2>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                  <div className="flex items-center gap-1.5 text-slate-600">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    <span>{formatIstDateTime(item.dueAt)}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`font-semibold ${
                        isPastDue && !item.submission
                          ? "text-rose-600"
                          : "text-[#1D4ED8]"
                      }`}
                    >
                      {countdown}
                    </span>
                    <span className="text-slate-500">
                      Max {item.maxMarks} pts
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Assignment Workspace Drawer */}
      {selectedId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/60 backdrop-blur-xs">
          <div className="relative flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="min-w-0 pr-4">
                <div className="flex flex-wrap items-center gap-2">
                  {detailAssignment?.module && (
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      Week {detailAssignment.module.weekNumber}
                    </span>
                  )}
                  {detailAssignment && (
                    <span className="text-xs font-medium text-slate-500">
                      {detailAssignment.type === "MILESTONE_PROJECT"
                        ? "Milestone Project"
                        : "Weekly Task"}{" "}
                      • Max {detailAssignment.maxMarks} marks
                    </span>
                  )}
                </div>
                <h2 className="mt-1 truncate text-lg font-bold text-slate-900">
                  {detailAssignment?.title || "Loading Assignment..."}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              {loadingDetail || !detailAssignment ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  Loading assignment details...
                </div>
              ) : (
                <>
                  {/* Mentor Feedback Callout */}
                  {detailSubmission?.mentorFeedback && (
                    <div
                      className={`rounded-xl border p-4 ${
                        detailSubmission.status === "CHANGES_REQUESTED"
                          ? "border-rose-200 bg-rose-50"
                          : "border-blue-200 bg-blue-50"
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                        <MessageSquare className="h-4 w-4 text-rose-600" />
                        <span>Mentor Feedback</span>
                        {detailSubmission.marksObtained !== null && (
                          <span className="ml-auto rounded-full bg-white px-2.5 py-0.5 text-blue-700">
                            Score: {detailSubmission.marksObtained} /{" "}
                            {detailAssignment.maxMarks}
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-sm text-slate-700">
                        {detailSubmission.mentorFeedback}
                      </p>
                    </div>
                  )}

                  {/* Deadline + GitHub Classroom Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="text-xs">
                      <div className="font-semibold text-slate-800">
                        Due {formatIstDateTime(detailAssignment.dueAt)}
                      </div>
                      <div className="text-slate-500">
                        {formatRelativeCountdown(detailAssignment.dueAt)}
                        {!detailAssignment.allowLateSubmission &&
                          " • Late submissions disabled"}
                      </div>
                    </div>

                    {detailAssignment.githubClassroomUrl && (
                      <a
                        href={detailAssignment.githubClassroomUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <span>Open GitHub Classroom</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>

                  {/* Markdown Instructions */}
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <MarkdownContent content={detailAssignment.description} />
                  </div>

                  {/* Confirmation Banner if submitted & not currently editing */}
                  {detailSubmission && !isEditingExisting && (
                    <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                          <div>
                            <div className="text-sm font-semibold text-slate-900">
                              Submission Recorded (v
                              {detailSubmission.submissionCount})
                            </div>
                            <div className="text-xs text-slate-600">
                              Last updated{" "}
                              {formatIstDateTime(
                                detailSubmission.lastUpdatedAt
                              )}
                            </div>
                          </div>
                        </div>

                        {detailSubmission.status !== "GRADED" && (
                          <button
                            type="button"
                            onClick={() => setIsEditingExisting(true)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Update Submission
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2.5 text-xs">
                        <a
                          href={detailSubmission.prUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-blue-700 hover:bg-slate-50"
                        >
                          <GitPullRequest className="h-3.5 w-3.5" />
                          <span>Pull Request</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>

                        {detailSubmission.liveUrl && (
                          <a
                            href={detailSubmission.liveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-emerald-700 hover:bg-slate-50"
                          >
                            <Globe className="h-3.5 w-3.5" />
                            <span>Live Demo</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}

                        {detailSubmission.demoVideoUrl && (
                          <a
                            href={detailSubmission.demoVideoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Video className="h-3.5 w-3.5" />
                            <span>Walkthrough Video</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {submitSuccess && (
                    <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>{submitSuccess}</span>
                    </div>
                  )}

                  {/* Submission Form */}
                  {isEditingExisting &&
                    detailSubmission?.status !== "GRADED" && (
                      <form
                        onSubmit={handleSubmit}
                        className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-5"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-semibold text-slate-900">
                            {detailSubmission
                              ? "Update Your Submission"
                              : "Submit Your Work"}
                          </h3>
                          {detailSubmission && (
                            <button
                              type="button"
                              onClick={() => setIsEditingExisting(false)}
                              className="text-xs font-medium text-slate-500 hover:text-slate-700"
                            >
                              Cancel
                            </button>
                          )}
                        </div>

                        {submitError && (
                          <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                            <AlertCircle className="h-4 w-4 shrink-0" />
                            <span>{submitError}</span>
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            GitHub Pull Request URL (Required)
                          </label>
                          <input
                            type="url"
                            required
                            value={prUrl}
                            onChange={(e) => setPrUrl(e.target.value)}
                            placeholder={`https://github.com/${githubOrgName || "your-org"}/repo/pull/1`}
                            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                          />
                          {prCheck.state === "valid" && (
                            <p className="mt-1 flex items-center gap-1 text-xs text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>{prCheck.message}</span>
                            </p>
                          )}
                          {prCheck.state === "invalid" && (
                            <p className="mt-1 text-xs text-amber-700">
                              {prCheck.message}
                            </p>
                          )}
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Live Demo URL{" "}
                            {detailAssignment.requireLiveUrl
                              ? "(Required)"
                              : "(Optional)"}
                          </label>
                          <input
                            type="url"
                            required={detailAssignment.requireLiveUrl}
                            value={liveUrl}
                            onChange={(e) => setLiveUrl(e.target.value)}
                            placeholder="https://your-app.vercel.app"
                            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Walkthrough Video URL{" "}
                            {detailAssignment.requireDemoVideo
                              ? "(Required)"
                              : "(Optional)"}
                          </label>
                          <input
                            type="url"
                            required={detailAssignment.requireDemoVideo}
                            value={demoVideoUrl}
                            onChange={(e) => setDemoVideoUrl(e.target.value)}
                            placeholder="https://www.youtube.com/watch?v=... or https://drive.google.com/..."
                            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Note to Mentor (Optional)
                          </label>
                          <textarea
                            rows={2}
                            maxLength={1000}
                            value={studentNotes}
                            onChange={(e) => setStudentNotes(e.target.value)}
                            placeholder="Share any context, test notes, or questions for your reviewer"
                            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={submitting || prCheck.state !== "valid"}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                        >
                          <Send className="h-4 w-4" />
                          <span>
                            {submitting
                              ? "Submitting..."
                              : detailSubmission
                                ? "Save Updated Submission"
                                : "Submit Assignment"}
                          </span>
                        </button>
                      </form>
                    )}

                  {/* Revision History */}
                  {detailRevisions.length > 0 && (
                    <div className="space-y-2 border-t border-slate-200 pt-4">
                      <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <History className="h-3.5 w-3.5" />
                        <span>Submission History</span>
                      </h3>
                      <div className="space-y-2">
                        {detailRevisions.map((rev) => (
                          <div
                            key={rev.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700">
                                v{rev.versionNumber}
                              </span>
                              <a
                                href={rev.prUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="max-w-[280px] truncate text-[#1D4ED8] hover:underline"
                              >
                                {rev.prUrl}
                              </a>
                            </div>
                            <span className="text-[11px] text-slate-500">
                              {formatIstDateTime(rev.submittedAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
