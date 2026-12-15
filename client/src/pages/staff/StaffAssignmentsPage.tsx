import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  GitBranch,
  GitPullRequest,
  Globe,
  Plus,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react";
import {
  createAssignmentRequest,
  deleteAssignmentRequest,
  getAssignmentSubmissionsRequest,
  listStaffAssignmentsRequest,
  updateAssignmentRequest,
  updateBatchGithubOrgRequest,
} from "../../api/assignments";
import { gradeSubmissionRequest } from "../../api/wave2";
import { getStaffCurriculumRequest } from "../../api/curriculum";
import { listStaffBatchesRequest } from "../../api/staff";
import { MarkdownContent } from "../../components/MarkdownContent";
import { useLiveSyncRefresh } from "../../context/LiveSyncContext";
import {
  AssignmentType,
  Batch,
  StaffAssignmentItem,
  StaffCurriculumModule,
  SubmissionRosterRow,
} from "../../types/auth";
import {
  formatIstDateTime,
  istDatetimeLocalToIso,
  toIstDatetimeLocalValue,
} from "../../utils/videoEmbed";

type RosterFilter =
  | "ALL"
  | "SUBMITTED"
  | "LATE"
  | "NOT_STARTED"
  | "CHANGES_REQUESTED";

export function StaffAssignmentsPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [githubOrgInput, setGithubOrgInput] = useState("");
  const [savedGithubOrg, setSavedGithubOrg] = useState<string | null>(null);

  const [modules, setModules] = useState<StaffCurriculumModule[]>([]);
  const [assignments, setAssignments] = useState<StaffAssignmentItem[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orgNotice, setOrgNotice] = useState<string | null>(null);

  // Create/Edit Assignment Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] =
    useState<StaffAssignmentItem | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formModuleId, setFormModuleId] = useState("");
  const [formType, setFormType] = useState<AssignmentType>("WEEKLY_TASK");
  const [formDescription, setFormDescription] = useState("");
  const [previewMarkdown, setPreviewMarkdown] = useState(false);
  const [formClassroomUrl, setFormClassroomUrl] = useState("");
  const [formMaxMarks, setFormMaxMarks] = useState("100");
  const [formDueIst, setFormDueIst] = useState(() => toIstDatetimeLocalValue());
  const [formAllowLate, setFormAllowLate] = useState(true);
  const [formRequireLive, setFormRequireLive] = useState(false);
  const [formRequireVideo, setFormRequireVideo] = useState(false);
  const [formPublished, setFormPublished] = useState(true);

  // Submissions Roster View
  const [viewingAssignment, setViewingAssignment] =
    useState<StaffAssignmentItem | null>(null);
  const [roster, setRoster] = useState<SubmissionRosterRow[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [rosterFilter, setRosterFilter] = useState<RosterFilter>("ALL");

  // Grading Drawer
  const [gradingRow, setGradingRow] = useState<SubmissionRosterRow | null>(
    null
  );
  const [rubricFunc, setRubricFunc] = useState(32);
  const [rubricQual, setRubricQual] = useState(20);
  const [rubricGit, setRubricGit] = useState(12);
  const [rubricTime, setRubricTime] = useState(16);
  const [mentorFeedback, setMentorFeedback] = useState("");
  const [gradingBusy, setGradingBusy] = useState(false);
  const [gradingError, setGradingError] = useState<string | null>(null);

  useEffect(() => {
    listStaffBatchesRequest()
      .then((data) => {
        setBatches(data);
        if (data.length > 0) setSelectedBatchId(data[0].id);
      })
      .catch(() => setError("Unable to load batches."))
      .finally(() => setLoadingBatches(false));
  }, []);

  const loadBatchAssignments = useCallback(
    async (batchId: string, silent = false) => {
      if (!batchId) return;
      if (!silent) {
        setLoadingData(true);
      }
      setError(null);
      if (!silent) {
        setOrgNotice(null);
      }
      try {
        const [assignRes, currRes] = await Promise.all([
          listStaffAssignmentsRequest(batchId),
          getStaffCurriculumRequest(batchId),
        ]);
        setAssignments(assignRes.assignments);
        setSavedGithubOrg(assignRes.batch.githubOrgName);
        if (!silent) {
          setGithubOrgInput(assignRes.batch.githubOrgName ?? "");
        }
        setModules(currRes.modules);
      } catch {
        setError("Unable to load assignments for this batch.");
      } finally {
        setLoadingData(false);
      }
    },
    []
  );

  useEffect(() => {
    if (selectedBatchId) {
      setViewingAssignment(null);
      void loadBatchAssignments(selectedBatchId, false);
    }
  }, [selectedBatchId, loadBatchAssignments]);

  useLiveSyncRefresh(["assignments", "curriculum"], () => {
    if (selectedBatchId) {
      return loadBatchAssignments(selectedBatchId, true);
    }
  });

  const handleSaveGithubOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId) return;
    setBusy(true);
    setError(null);
    setOrgNotice(null);
    try {
      const updated = await updateBatchGithubOrgRequest(
        selectedBatchId,
        githubOrgInput.trim() || null
      );
      setSavedGithubOrg(updated.githubOrgName);
      setGithubOrgInput(updated.githubOrgName ?? "");
      setOrgNotice(
        updated.githubOrgName
          ? `PR links will now require the "${updated.githubOrgName}" GitHub organization.`
          : "GitHub organization restriction cleared."
      );
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.error || "Invalid GitHub organization name."
        );
      } else {
        setError("Unable to update GitHub organization.");
      }
    } finally {
      setBusy(false);
    }
  };

  const openCreateModal = () => {
    setEditingAssignment(null);
    setFormTitle("");
    setFormModuleId("");
    setFormType("WEEKLY_TASK");
    setFormDescription("");
    setPreviewMarkdown(false);
    setFormClassroomUrl("");
    setFormMaxMarks("100");
    setFormDueIst(
      toIstDatetimeLocalValue(
        new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()
      )
    );
    setFormAllowLate(true);
    setFormRequireLive(false);
    setFormRequireVideo(false);
    setFormPublished(true);
    setModalOpen(true);
  };

  const openEditModal = (a: StaffAssignmentItem) => {
    setEditingAssignment(a);
    setFormTitle(a.title);
    setFormModuleId(a.moduleId ?? "");
    setFormType(a.type);
    setFormDescription(a.description);
    setPreviewMarkdown(false);
    setFormClassroomUrl(a.githubClassroomUrl ?? "");
    setFormMaxMarks(String(a.maxMarks));
    setFormDueIst(toIstDatetimeLocalValue(a.dueAt));
    setFormAllowLate(a.allowLateSubmission);
    setFormRequireLive(a.requireLiveUrl);
    setFormRequireVideo(a.requireDemoVideo);
    setFormPublished(a.isPublished);
    setModalOpen(true);
  };

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId) return;
    setBusy(true);
    setError(null);

    const payload = {
      moduleId: formModuleId || null,
      title: formTitle.trim(),
      description: formDescription.trim(),
      type: formType,
      githubClassroomUrl: formClassroomUrl.trim() || null,
      requireLiveUrl: formRequireLive,
      requireDemoVideo: formRequireVideo,
      maxMarks: Number(formMaxMarks) || 100,
      dueAt: istDatetimeLocalToIso(formDueIst),
      allowLateSubmission: formAllowLate,
      isPublished: formPublished,
    };

    try {
      if (editingAssignment) {
        await updateAssignmentRequest(editingAssignment.id, payload);
      } else {
        await createAssignmentRequest(selectedBatchId, payload);
      }
      setModalOpen(false);
      await loadBatchAssignments(selectedBatchId);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.error ||
            "Please check the assignment fields and ensure links use https://."
        );
      } else {
        setError("Unable to save assignment.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePublish = async (a: StaffAssignmentItem) => {
    setBusy(true);
    setError(null);
    try {
      await updateAssignmentRequest(a.id, { isPublished: !a.isPublished });
      await loadBatchAssignments(selectedBatchId);
    } catch {
      setError("Unable to update publish status.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAssignment = async (a: StaffAssignmentItem) => {
    setBusy(true);
    setError(null);
    try {
      await deleteAssignmentRequest(a.id);
      await loadBatchAssignments(selectedBatchId);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.error || "Unable to delete assignment.");
      } else {
        setError("Unable to delete assignment.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleViewSubmissions = async (a: StaffAssignmentItem) => {
    setViewingAssignment(a);
    setRosterFilter("ALL");
    setLoadingRoster(true);
    setError(null);
    try {
      const data = await getAssignmentSubmissionsRequest(a.id);
      setRoster(data.roster);
    } catch {
      setError("Unable to load student submissions.");
    } finally {
      setLoadingRoster(false);
    }
  };

  const openGradingDrawer = (row: SubmissionRosterRow) => {
    if (!row.submissionId) return;
    setGradingRow(row);
    setRubricFunc(32);
    setRubricQual(20);
    setRubricGit(12);
    setRubricTime(16);
    setMentorFeedback(row.mentorFeedback ?? "");
    setGradingError(null);
  };

  const handleGradeAction = async (action: "GRADE" | "REQUEST_CHANGES") => {
    if (!gradingRow?.submissionId || !viewingAssignment) return;
    setGradingBusy(true);
    setGradingError(null);
    try {
      await gradeSubmissionRequest(gradingRow.submissionId, {
        action,
        ...(action === "GRADE"
          ? {
              rubricScores: {
                functionality: rubricFunc,
                quality: rubricQual,
                gitHygiene: rubricGit,
                timeliness: rubricTime,
              },
            }
          : {}),
        mentorFeedback: mentorFeedback.trim(),
      });
      setGradingRow(null);
      await handleViewSubmissions(viewingAssignment);
      await loadBatchAssignments(selectedBatchId);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setGradingError(
          err.response?.data?.error || "Unable to save review."
        );
      } else {
        setGradingError("Unable to save review.");
      }
    } finally {
      setGradingBusy(false);
    }
  };

  const filteredRoster = useMemo(() => {
    if (rosterFilter === "ALL") return roster;
    return roster.filter((r) => r.status === rosterFilter);
  }, [roster, rosterFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Assignments & Submissions
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Create weekly tasks or milestone projects and review student Pull
            Requests.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {batches.length > 0 && (
            <select
              value={selectedBatchId}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 shadow-xs focus:border-[#1D4ED8] focus:outline-none"
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          )}

          {selectedBatchId && !viewingAssignment && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[#1E40AF]"
            >
              <Plus className="h-4 w-4" />
              <span>New Assignment</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loadingBatches ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading batches...
        </div>
      ) : batches.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No batches available yet.
        </div>
      ) : viewingAssignment ? (
        /* Submissions Roster View */
        <div className="space-y-5">
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
            <div>
              <button
                type="button"
                onClick={() => setViewingAssignment(null)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:text-blue-800"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Assignments</span>
              </button>
              <h2 className="mt-1 text-lg font-bold text-slate-900">
                {viewingAssignment.title}
              </h2>
              <p className="text-xs text-slate-500">
                Due {formatIstDateTime(viewingAssignment.dueAt)} • Max{" "}
                {viewingAssignment.maxMarks} marks
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: "ALL", label: `All (${roster.length})` },
                  {
                    id: "SUBMITTED",
                    label: `Submitted (${roster.filter((r) => r.status === "SUBMITTED").length})`,
                  },
                  {
                    id: "LATE",
                    label: `Late (${roster.filter((r) => r.status === "LATE").length})`,
                  },
                  {
                    id: "NOT_STARTED",
                    label: `Not Started (${roster.filter((r) => r.status === "NOT_STARTED").length})`,
                  },
                  {
                    id: "CHANGES_REQUESTED",
                    label: `Changes Requested (${roster.filter((r) => r.status === "CHANGES_REQUESTED").length})`,
                  },
                ] as Array<{ id: RosterFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRosterFilter(tab.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    rosterFilter === tab.id
                      ? "border-[#1D4ED8] bg-[#1D4ED8] text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
            {loadingRoster ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Loading student submissions...
              </div>
            ) : filteredRoster.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No students match this filter.
              </div>
            ) : (
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Submitted Links</th>
                    <th className="px-4 py-3">Revisions & Score</th>
                    <th className="px-4 py-3">Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {filteredRoster.map((row) => (
                    <tr key={row.studentId} className="align-top">
                      <td className="px-4 py-3.5">
                        <div className="font-mono text-[11px] font-semibold text-blue-700">
                          {row.internId || "—"}
                        </div>
                        <div className="font-semibold text-slate-900">
                          {row.fullName}
                        </div>
                        {row.githubUsername && (
                          <div className="font-mono text-[11px] text-slate-500">
                            @{row.githubUsername}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            row.status === "SUBMITTED"
                              ? "bg-emerald-100 text-emerald-800"
                              : row.status === "LATE"
                                ? "bg-amber-100 text-amber-800"
                                : row.status === "CHANGES_REQUESTED"
                                  ? "bg-rose-100 text-rose-800"
                                  : row.status === "GRADED"
                                    ? "bg-blue-100 text-blue-800"
                                    : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {row.status === "NOT_STARTED"
                            ? "Not Started"
                            : row.status.replace("_", " ")}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        {row.prUrl ? (
                          <div className="flex flex-wrap gap-1.5">
                            <a
                              href={row.prUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 font-medium text-blue-700 hover:bg-blue-100"
                            >
                              <GitPullRequest className="h-3 w-3" />
                              <span>GitHub PR</span>
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                            {row.liveUrl && (
                              <a
                                href={row.liveUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 font-medium text-emerald-700 hover:bg-emerald-100"
                              >
                                <Globe className="h-3 w-3" />
                                <span>Live Demo</span>
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            )}
                            {row.demoVideoUrl && (
                              <a
                                href={row.demoVideoUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Video className="h-3 w-3" />
                                <span>Video</span>
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-slate-600">
                        {row.submissionCount > 0 ? (
                          <div>
                            <div className="font-semibold text-slate-800">
                              v{row.submissionCount}
                              {row.marksObtained !== null &&
                                viewingAssignment && (
                                  <span className="ml-2 rounded bg-blue-50 px-1.5 py-0.5 text-blue-700">
                                    {row.marksObtained}/
                                    {viewingAssignment.maxMarks}
                                  </span>
                                )}
                            </div>
                            {row.lastUpdatedAt && (
                              <div className="text-[11px]">
                                {formatIstDateTime(row.lastUpdatedAt)}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        {row.submissionId ? (
                          <button
                            type="button"
                            onClick={() => openGradingDrawer(row)}
                            className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                          >
                            {row.status === "GRADED"
                              ? "Update Grade"
                              : "Grade / Review"}
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : (
        /* Batch GitHub Org Bar + Assignment List */
        <>
          <form
            onSubmit={handleSaveGithubOrg}
            className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-2.5">
              <GitBranch className="h-4 w-4 text-slate-600" />
              <div className="text-xs">
                <span className="font-semibold text-slate-900">
                  Batch GitHub Organization
                </span>
                <p className="text-slate-500">
                  Optional: restrict student Pull Request links to this GitHub
                  organization{savedGithubOrg ? ` (currently ${savedGithubOrg})` : ""}.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={githubOrgInput}
                onChange={(e) => setGithubOrgInput(e.target.value)}
                placeholder="e.g. SNA-Square-Interns-2026"
                className="w-56 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-[#1D4ED8] focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Save
              </button>
            </div>
          </form>

          {orgNotice && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{orgNotice}</span>
            </div>
          )}

          {loadingData ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Loading assignments...
            </div>
          ) : assignments.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              <ClipboardList className="mb-2 h-7 w-7 text-slate-300" />
              <span>No assignments created for this batch yet.</span>
            </div>
          ) : (
            <div className="space-y-3">
              {assignments.map((a) => {
                const pct =
                  a.counts.totalStudents > 0
                    ? Math.round(
                        (a.counts.totalReceived / a.counts.totalStudents) * 100
                      )
                    : 0;

                return (
                  <div
                    key={a.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              a.isPublished
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {a.isPublished ? "Published" : "Draft"}
                          </span>
                          {a.module && (
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                              Week {a.module.weekNumber}
                            </span>
                          )}
                          <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                            {a.type === "MILESTONE_PROJECT"
                              ? "Milestone"
                              : "Weekly Task"}
                          </span>
                        </div>

                        <h3 className="text-base font-semibold text-slate-900">
                          {a.title}
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            Due {formatIstDateTime(a.dueAt)}
                          </span>
                          <span>Max {a.maxMarks} marks</span>
                        </div>
                      </div>

                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <div className="w-44">
                          <div className="flex justify-between text-xs font-medium text-slate-700">
                            <span>Submissions</span>
                            <span>
                              {a.counts.totalReceived} /{" "}
                              {a.counts.totalStudents}
                            </span>
                          </div>
                          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-[#1D4ED8]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleViewSubmissions(a)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                          >
                            <Users className="h-3.5 w-3.5" />
                            <span>View Submissions</span>
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleTogglePublish(a)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {a.isPublished ? "Unpublish" : "Publish"}
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditModal(a)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                            title="Edit assignment"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteAssignment(a)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Delete assignment"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* New / Edit Assignment Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/60 p-4">
          <div className="my-8 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingAssignment ? "Edit Assignment" : "New Assignment"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAssignment} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Assignment Title
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Week 2 Task: Responsive Product Dashboard"
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Linked Week (Optional)
                  </label>
                  <select
                    value={formModuleId}
                    onChange={(e) => setFormModuleId(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">None</option>
                    {modules.map((m) => (
                      <option key={m.id} value={m.id}>
                        Week {m.weekNumber}: {m.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Assignment Type
                  </label>
                  <select
                    value={formType}
                    onChange={(e) =>
                      setFormType(e.target.value as AssignmentType)
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="WEEKLY_TASK">Weekly Task</option>
                    <option value="MILESTONE_PROJECT">Milestone Project</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Max Marks
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    required
                    value={formMaxMarks}
                    onChange={(e) => setFormMaxMarks(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    Instructions (Markdown supported)
                  </label>
                  <button
                    type="button"
                    onClick={() => setPreviewMarkdown((p) => !p)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:text-blue-800"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>{previewMarkdown ? "Edit Text" : "Preview"}</span>
                  </button>
                </div>

                {previewMarkdown ? (
                  <div className="min-h-[140px] rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <MarkdownContent
                      content={formDescription || "_Nothing to preview yet._"}
                    />
                  </div>
                ) : (
                  <textarea
                    rows={5}
                    required
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Write clear instructions, deliverables, and acceptance criteria..."
                    className="block w-full rounded-lg border border-slate-300 p-3 font-mono text-xs"
                  />
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    GitHub Classroom Link (Optional, https://)
                  </label>
                  <input
                    type="url"
                    value={formClassroomUrl}
                    onChange={(e) => setFormClassroomUrl(e.target.value)}
                    placeholder="https://classroom.github.com/a/..."
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Due Date & Time (IST)
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={formDueIst}
                    onChange={(e) => setFormDueIst(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs sm:grid-cols-2">
                <label className="flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={formAllowLate}
                    onChange={(e) => setFormAllowLate(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
                  />
                  <span>Allow late submissions</span>
                </label>

                <label className="flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={formRequireLive}
                    onChange={(e) => setFormRequireLive(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
                  />
                  <span>Require Live Demo URL</span>
                </label>

                <label className="flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={formRequireVideo}
                    onChange={(e) => setFormRequireVideo(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
                  />
                  <span>Require Walkthrough Video URL</span>
                </label>

                <label className="flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={formPublished}
                    onChange={(e) => setFormPublished(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
                  />
                  <span>Publish now (visible to students)</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  {editingAssignment ? "Save Changes" : "Create Assignment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Staff Rubric Grading Drawer */}
      {gradingRow && viewingAssignment && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/60 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <div className="text-xs font-semibold text-[#1D4ED8]">
                  {gradingRow.internId || "Student"} • {gradingRow.fullName}
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  {viewingAssignment.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setGradingRow(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              <div className="flex flex-wrap gap-2 text-xs">
                {gradingRow.prUrl && (
                  <a
                    href={gradingRow.prUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 font-semibold text-blue-700"
                  >
                    <GitPullRequest className="h-3.5 w-3.5" />
                    <span>Open Pull Request</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {gradingRow.liveUrl && (
                  <a
                    href={gradingRow.liveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-700"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>Live Demo</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {gradingRow.demoVideoUrl && (
                  <a
                    href={gradingRow.demoVideoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700"
                  >
                    <Video className="h-3.5 w-3.5" />
                    <span>Walkthrough Video</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              {gradingRow.studentNotes && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  <div className="font-semibold text-slate-900">
                    Student Note:
                  </div>
                  <p className="mt-1">{gradingRow.studentNotes}</p>
                </div>
              )}

              {gradingError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  {gradingError}
                </div>
              )}

              <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900">
                    Evaluation Rubric
                  </span>
                  <span className="rounded-full bg-blue-100 px-3 py-0.5 text-xs font-bold text-blue-800">
                    {Math.round(
                      ((rubricFunc + rubricQual + rubricGit + rubricTime) /
                        100) *
                        viewingAssignment.maxMarks
                    )}{" "}
                    / {viewingAssignment.maxMarks} marks
                  </span>
                </div>

                {[
                  {
                    label: "Functionality",
                    max: 40,
                    val: rubricFunc,
                    set: setRubricFunc,
                  },
                  {
                    label: "Code / Test Quality",
                    max: 25,
                    val: rubricQual,
                    set: setRubricQual,
                  },
                  {
                    label: "Git & Docs",
                    max: 15,
                    val: rubricGit,
                    set: setRubricGit,
                  },
                  {
                    label: "Timeliness & Demo",
                    max: 20,
                    val: rubricTime,
                    set: setRubricTime,
                  },
                ].map((criterion) => (
                  <div key={criterion.label}>
                    <div className="flex justify-between text-xs font-medium text-slate-700">
                      <span>{criterion.label}</span>
                      <span>
                        {criterion.val} / {criterion.max}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={criterion.max}
                      value={criterion.val}
                      onChange={(e) => criterion.set(Number(e.target.value))}
                      className="mt-1 w-full accent-blue-600"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Feedback for Student
                </label>
                <textarea
                  rows={4}
                  required
                  value={mentorFeedback}
                  onChange={(e) => setMentorFeedback(e.target.value)}
                  placeholder="Share strengths, code review notes, or requested changes..."
                  className="mt-1 block w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                disabled={gradingBusy || mentorFeedback.trim().length < 2}
                onClick={() => void handleGradeAction("REQUEST_CHANGES")}
                className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
              >
                Request Changes
              </button>

              <button
                type="button"
                disabled={gradingBusy || mentorFeedback.trim().length < 2}
                onClick={() => void handleGradeAction("GRADE")}
                className="rounded-lg bg-[#1D4ED8] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
              >
                {gradingBusy ? "Saving..." : "Publish Grade"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
