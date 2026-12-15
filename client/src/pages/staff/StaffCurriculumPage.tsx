import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  CalendarCheck,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit3,
  ExternalLink,
  Plus,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  createLessonRequest,
  createLiveSessionRequest,
  createModuleRequest,
  deleteLessonRequest,
  deleteLiveSessionRequest,
  deleteModuleRequest,
  getStaffCurriculumRequest,
  getStaffLiveSessionsWithMentorsRequest,
  StaffLiveSessionMentor,
  updateLessonRequest,
  updateLiveSessionRequest,
  updateModuleRequest,
} from "../../api/curriculum";
import { listStaffBatchesRequest } from "../../api/staff";
import { useAuth } from "../../context/AuthContext";
import { useLiveSync, useLiveSyncRefresh } from "../../context/LiveSyncContext";
import {
  Batch,
  LiveSessionStatus,
  ResourceLinkItem,
  StaffCurriculumModule,
  StaffLesson,
  StaffLiveSession,
} from "../../types/auth";
import {
  formatIstDateTime,
  istDatetimeLocalToIso,
  toIstDatetimeLocalValue,
} from "../../utils/videoEmbed";

type ManagerTab = "LIVE_CLASSES" | "SYLLABUS";

const MONTH_LABELS: Record<number, string> = {
  1: "Month 1: AI-Based Web Development",
  2: "Month 2: Manual QA & Playwright Automation",
  3: "Month 3: Performance Testing & Live Project",
};

function toIstYmd(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function StaffCurriculumPage() {
  const { user } = useAuth();
  const { syncNow } = useLiveSync();
  const attendanceBasePath =
    user?.role === "ADMIN" ? "/admin/attendance" : "/mentor/attendance";
  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [activeTab, setActiveTab] = useState<ManagerTab>("LIVE_CLASSES");

  const [modules, setModules] = useState<StaffCurriculumModule[]>([]);
  const [activeStudentCount, setActiveStudentCount] = useState(0);
  const [sessions, setSessions] = useState<StaffLiveSession[]>([]);
  const [batchMentors, setBatchMentors] = useState<StaffLiveSessionMentor[]>(
    []
  );

  const [loadingBatches, setLoadingBatches] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Live session form state
  const [sessionTitle, setSessionTitle] = useState("");
  const [sessionDescription, setSessionDescription] = useState("");
  const [sessionIstLocal, setSessionIstLocal] = useState(() =>
    toIstDatetimeLocalValue()
  );
  const [sessionDuration, setSessionDuration] = useState("90");
  const [sessionMeetingUrl, setSessionMeetingUrl] = useState("");
  const [sessionLessonId, setSessionLessonId] = useState("");
  const [sessionMentorId, setSessionMentorId] = useState("");

  // Add/Complete Recording Modal
  const [recordingModalSession, setRecordingModalSession] =
    useState<StaffLiveSession | null>(null);
  const [recordingModalMode, setRecordingModalMode] = useState<
    "COMPLETE" | "RECORDING"
  >("RECORDING");
  const [recordingInputUrl, setRecordingInputUrl] = useState("");
  const [syncToLesson, setSyncToLesson] = useState(true);

  // Expanded weeks
  const [expandedWeeks, setExpandedWeeks] = useState<Record<string, boolean>>(
    {}
  );

  // Module modal state (create or edit)
  const [moduleModalOpen, setModuleModalOpen] = useState(false);
  const [editingModule, setEditingModule] =
    useState<StaffCurriculumModule | null>(null);
  const [modMonth, setModMonth] = useState("1");
  const [modWeek, setModWeek] = useState("1");
  const [modTitle, setModTitle] = useState("");
  const [modDesc, setModDesc] = useState("");
  const [modPublished, setModPublished] = useState(false);

  // Lesson modal state (create or edit)
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [targetModuleId, setTargetModuleId] = useState("");
  const [editingLesson, setEditingLesson] = useState<StaffLesson | null>(null);
  const [lessonDay, setLessonDay] = useState("1");
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonSummary, setLessonSummary] = useState("");
  const [lessonRecordingUrl, setLessonRecordingUrl] = useState("");
  const [lessonSlidesUrl, setLessonSlidesUrl] = useState("");
  const [lessonRepoUrl, setLessonRepoUrl] = useState("");
  const [lessonPublished, setLessonPublished] = useState(true);
  const [lessonResources, setLessonResources] = useState<ResourceLinkItem[]>(
    []
  );

  useEffect(() => {
    listStaffBatchesRequest()
      .then((data) => {
        setBatches(data);
        if (data.length > 0) setSelectedBatchId(data[0].id);
      })
      .catch(() => setError("Unable to load batches."))
      .finally(() => setLoadingBatches(false));
  }, []);

  const loadBatchContent = useCallback(async (batchId: string, silent = false) => {
    if (!batchId) return;
    if (!silent) {
      setLoadingData(true);
    }
    setError(null);
    try {
      const [currData, liveData] = await Promise.all([
        getStaffCurriculumRequest(batchId),
        getStaffLiveSessionsWithMentorsRequest(batchId),
      ]);
      setModules(currData.modules);
      setActiveStudentCount(currData.activeStudentCount);
      setSessions(liveData.sessions);
      setBatchMentors(liveData.mentors);
    } catch {
      setError("Unable to load curriculum and live classes for this batch.");
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (selectedBatchId) {
      void loadBatchContent(selectedBatchId, false);
    }
  }, [selectedBatchId, loadBatchContent]);

  useLiveSyncRefresh(["curriculum", "liveSessions"], () => {
    if (selectedBatchId) {
      return loadBatchContent(selectedBatchId, true);
    }
  });

  const allLessonsFlat = useMemo(
    () =>
      modules.flatMap((m) =>
        m.lessons.map((l) => ({
          id: l.id,
          label: `Week ${m.weekNumber} • Day ${l.dayNumber}: ${l.title}`,
        }))
      ),
    [modules]
  );

  const handleScheduleSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId) return;
    setBusy(true);
    setError(null);
    try {
      await createLiveSessionRequest(selectedBatchId, {
        title: sessionTitle.trim(),
        description: sessionDescription.trim() || null,
        scheduledAt: istDatetimeLocalToIso(sessionIstLocal),
        durationMinutes: Number(sessionDuration) || 90,
        meetingUrl: sessionMeetingUrl.trim(),
        lessonId: sessionLessonId || null,
        ...(sessionMentorId ? { mentorId: sessionMentorId } : {}),
      });
      setSessionTitle("");
      setSessionDescription("");
      setSessionMeetingUrl("");
      setSessionLessonId("");
      setSessionMentorId("");
      await loadBatchContent(selectedBatchId);
      void syncNow();
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.error ||
            "Please check the session details and ensure the meeting link uses https://."
        );
      } else {
        setError("Unable to schedule live class.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSessionStatus = async (
    sessionId: string,
    status: LiveSessionStatus
  ) => {
    setBusy(true);
    setError(null);
    try {
      await updateLiveSessionRequest(sessionId, { status });
      await loadBatchContent(selectedBatchId);
      void syncNow();
    } catch {
      setError("Unable to update session status.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    setBusy(true);
    setError(null);
    try {
      await deleteLiveSessionRequest(sessionId);
      await loadBatchContent(selectedBatchId);
      void syncNow();
    } catch {
      setError("Unable to delete session.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRecording = async (
    e: React.FormEvent,
    skipRecording = false
  ) => {
    e.preventDefault();
    if (!recordingModalSession) return;
    setBusy(true);
    setError(null);
    const trimmedUrl = skipRecording ? "" : recordingInputUrl.trim();
    try {
      await updateLiveSessionRequest(recordingModalSession.id, {
        ...(trimmedUrl ? { recordingUrl: trimmedUrl } : {}),
        status: "COMPLETED",
        syncToLesson: Boolean(
          trimmedUrl && recordingModalSession.lessonId && syncToLesson
        ),
      });
      setRecordingModalSession(null);
      setRecordingInputUrl("");
      await loadBatchContent(selectedBatchId);
      void syncNow();
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.error ||
            "Please enter a valid https:// recording link."
        );
      } else {
        setError("Unable to save recording.");
      }
    } finally {
      setBusy(false);
    }
  };

  const openCreateModule = (monthNumber: number) => {
    setEditingModule(null);
    setModMonth(String(monthNumber));
    const maxWeek = modules.reduce((acc, m) => Math.max(acc, m.weekNumber), 0);
    setModWeek(String(Math.min(12, maxWeek + 1)));
    setModTitle("");
    setModDesc("");
    setModPublished(false);
    setModuleModalOpen(true);
  };

  const openEditModule = (mod: StaffCurriculumModule) => {
    setEditingModule(mod);
    setModMonth(String(mod.monthNumber));
    setModWeek(String(mod.weekNumber));
    setModTitle(mod.title);
    setModDesc(mod.description ?? "");
    setModPublished(mod.isPublished);
    setModuleModalOpen(true);
  };

  const handleSaveModule = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (editingModule) {
        await updateModuleRequest(editingModule.id, {
          monthNumber: Number(modMonth),
          weekNumber: Number(modWeek),
          title: modTitle.trim(),
          description: modDesc.trim() || null,
          isPublished: modPublished,
        });
      } else {
        await createModuleRequest(selectedBatchId, {
          monthNumber: Number(modMonth),
          weekNumber: Number(modWeek),
          title: modTitle.trim(),
          description: modDesc.trim() || null,
          isPublished: modPublished,
        });
      }
      setModuleModalOpen(false);
      await loadBatchContent(selectedBatchId);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.error || "Unable to save module.");
      } else {
        setError("Unable to save module.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleModulePublish = async (mod: StaffCurriculumModule) => {
    setBusy(true);
    setError(null);
    try {
      await updateModuleRequest(mod.id, { isPublished: !mod.isPublished });
      await loadBatchContent(selectedBatchId);
    } catch {
      setError("Unable to update module status.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteModule = async (moduleId: string) => {
    setBusy(true);
    setError(null);
    try {
      await deleteModuleRequest(moduleId);
      await loadBatchContent(selectedBatchId);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.error || "Unable to delete module.");
      } else {
        setError("Unable to delete module.");
      }
    } finally {
      setBusy(false);
    }
  };

  const openCreateLesson = (moduleId: string) => {
    setEditingLesson(null);
    setTargetModuleId(moduleId);
    const mod = modules.find((m) => m.id === moduleId);
    const nextDay = Math.min(6, (mod?.lessons.length ?? 0) + 1);
    setLessonDay(String(nextDay));
    setLessonTitle("");
    setLessonSummary("");
    setLessonRecordingUrl("");
    setLessonSlidesUrl("");
    setLessonRepoUrl("");
    setLessonPublished(true);
    setLessonResources([]);
    setLessonModalOpen(true);
  };

  const openEditLesson = (lesson: StaffLesson) => {
    setEditingLesson(lesson);
    setTargetModuleId(lesson.moduleId);
    setLessonDay(String(lesson.dayNumber));
    setLessonTitle(lesson.title);
    setLessonSummary(lesson.summary ?? "");
    setLessonRecordingUrl(lesson.recordingUrl ?? "");
    setLessonSlidesUrl(lesson.slidesUrl ?? "");
    setLessonRepoUrl(lesson.starterRepoUrl ?? "");
    setLessonPublished(lesson.isPublished);
    setLessonResources(lesson.resourceLinks ?? []);
    setLessonModalOpen(true);
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const cleanedLinks = lessonResources.filter(
      (r) => r.label.trim() && r.url.trim()
    );
    const payload = {
      dayNumber: Number(lessonDay),
      title: lessonTitle.trim(),
      summary: lessonSummary.trim() || null,
      recordingUrl: lessonRecordingUrl.trim() || null,
      slidesUrl: lessonSlidesUrl.trim() || null,
      starterRepoUrl: lessonRepoUrl.trim() || null,
      resourceLinks: cleanedLinks.length > 0 ? cleanedLinks : null,
      isPublished: lessonPublished,
    };

    try {
      if (editingLesson) {
        await updateLessonRequest(editingLesson.id, payload);
      } else {
        await createLessonRequest(targetModuleId, payload);
      }
      setLessonModalOpen(false);
      await loadBatchContent(selectedBatchId);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.error ||
            "Unable to save lesson. Ensure all links start with https://."
        );
      } else {
        setError("Unable to save lesson.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleLessonPublish = async (lesson: StaffLesson) => {
    setBusy(true);
    setError(null);
    try {
      await updateLessonRequest(lesson.id, {
        isPublished: !lesson.isPublished,
      });
      await loadBatchContent(selectedBatchId);
    } catch {
      setError("Unable to update lesson status.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    setBusy(true);
    setError(null);
    try {
      await deleteLessonRequest(lessonId);
      await loadBatchContent(selectedBatchId);
    } catch {
      setError("Unable to delete lesson.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Curriculum & Live Classes
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Schedule live sessions, attach class recordings, and publish weekly
            lessons for your batch.
          </p>
        </div>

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
      ) : (
        <>
          {/* Manager Tabs */}
          <div className="border-b border-slate-200">
            <nav className="-mb-px flex gap-6">
              <button
                type="button"
                onClick={() => setActiveTab("LIVE_CLASSES")}
                className={`inline-flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold transition-colors ${
                  activeTab === "LIVE_CLASSES"
                    ? "border-[#1D4ED8] text-[#1D4ED8]"
                    : "border-transparent text-slate-500 hover:text-slate-700"
                }`}
              >
                <Calendar className="h-4 w-4" />
                <span>Live Classes ({sessions.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("SYLLABUS")}
                className={`inline-flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold transition-colors ${
                  activeTab === "SYLLABUS"
                    ? "border-[#1D4ED8] text-[#1D4ED8]"
                    : "border-transparent text-slate-500 hover:text-slate-700"
                }`}
              >
                <BookOpen className="h-4 w-4" />
                <span>Syllabus & Lessons ({modules.length} weeks)</span>
              </button>
            </nav>
          </div>

          {loadingData ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Loading batch content...
            </div>
          ) : activeTab === "LIVE_CLASSES" ? (
            <div className="space-y-6">
              {/* Schedule New Live Class */}
              <form
                onSubmit={handleScheduleSession}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
              >
                <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-900">
                  <Plus className="h-5 w-5 text-[#1D4ED8]" />
                  <span>Schedule New Live Class</span>
                </h2>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="lg:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Session Title
                    </label>
                    <input
                      type="text"
                      required
                      value={sessionTitle}
                      onChange={(e) => setSessionTitle(e.target.value)}
                      placeholder="e.g. Week 2 Kickoff: React Component Patterns"
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Date & Time (IST)
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={sessionIstLocal}
                      onChange={(e) => setSessionIstLocal(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Duration (minutes)
                    </label>
                    <input
                      type="number"
                      min={15}
                      max={480}
                      required
                      value={sessionDuration}
                      onChange={(e) => setSessionDuration(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Meeting Link (https://)
                    </label>
                    <input
                      type="url"
                      required
                      value={sessionMeetingUrl}
                      onChange={(e) => setSessionMeetingUrl(e.target.value)}
                      placeholder="https://meet.google.com/..."
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Linked Lesson (optional)
                    </label>
                    <select
                      value={sessionLessonId}
                      onChange={(e) => setSessionLessonId(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                    >
                      <option value="">None</option>
                      {allLessonsFlat.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {batchMentors.length > 0 && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Assign Mentor (optional)
                      </label>
                      <select
                        value={sessionMentorId}
                        onChange={(e) => setSessionMentorId(e.target.value)}
                        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                      >
                        <option value="">Auto / Unassigned</option>
                        {batchMentors.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.fullName}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="sm:col-span-2 lg:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Description (optional)
                    </label>
                    <input
                      type="text"
                      value={sessionDescription}
                      onChange={(e) => setSessionDescription(e.target.value)}
                      placeholder="Agenda or pre-read notes for students"
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="mt-4">
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Schedule Class</span>
                  </button>
                </div>
              </form>

              {/* Sessions List */}
              <div className="space-y-3">
                {sessions.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                    No live classes scheduled for this batch yet.
                  </div>
                ) : (
                  sessions.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                    >
                      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                s.status === "LIVE"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : s.status === "COMPLETED"
                                    ? "bg-blue-100 text-blue-800"
                                    : s.status === "CANCELLED"
                                      ? "bg-slate-200 text-slate-600"
                                      : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {s.status}
                            </span>
                            <h3 className="text-sm font-semibold text-slate-900">
                              {s.title}
                            </h3>
                          </div>
                          <div className="text-xs text-slate-600">
                            {formatIstDateTime(s.scheduledAt)} •{" "}
                            {s.durationMinutes} mins
                            {s.mentor ? ` • Mentor: ${s.mentor.fullName}` : ""}
                          </div>
                          {s.lesson && (
                            <div className="text-xs text-[#1D4ED8]">
                              Linked lesson: {s.lesson.title}
                            </div>
                          )}
                          {s.recordingUrl && (
                            <a
                              href={s.recordingUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
                            >
                              <Video className="h-3.5 w-3.5" />
                              <span>Recording attached</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {s.status === "SCHEDULED" && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleSessionStatus(s.id, "LIVE")
                              }
                              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              Start Live
                            </button>
                          )}
                          {(s.status === "SCHEDULED" ||
                            s.status === "LIVE") && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setRecordingModalMode("COMPLETE");
                                setRecordingModalSession(s);
                                setRecordingInputUrl(s.recordingUrl ?? "");
                                setSyncToLesson(true);
                              }}
                              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Mark Completed
                            </button>
                          )}
                          {s.status === "COMPLETED" && (
                            <Link
                              to={`${attendanceBasePath}?batchId=${selectedBatchId}&date=${toIstYmd(s.scheduledAt)}`}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              <CalendarCheck className="h-3.5 w-3.5" />
                              <span>Mark Attendance</span>
                            </Link>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setRecordingModalMode("RECORDING");
                              setRecordingModalSession(s);
                              setRecordingInputUrl(s.recordingUrl ?? "");
                              setSyncToLesson(true);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                          >
                            <Video className="h-3.5 w-3.5" />
                            <span>
                              {s.recordingUrl
                                ? "Update Recording"
                                : "Add Recording"}
                            </span>
                          </button>
                          {s.status !== "CANCELLED" &&
                            s.status !== "COMPLETED" && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleSessionStatus(s.id, "CANCELLED")
                                }
                                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                              >
                                Cancel
                              </button>
                            )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteSession(s.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Delete session"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            /* Tab 2: Syllabus & Lessons grouped by Month 1 / 2 / 3 */
            <div className="space-y-6">
              {[1, 2, 3].map((monthNum) => {
                const monthMods = modules.filter(
                  (m) => m.monthNumber === monthNum
                );
                return (
                  <div
                    key={monthNum}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-base font-bold text-slate-900">
                        {MONTH_LABELS[monthNum]}
                      </h2>
                      <button
                        type="button"
                        onClick={() => openCreateModule(monthNum)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Week</span>
                      </button>
                    </div>

                    {monthMods.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                        No weeks added to Month {monthNum} yet.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {monthMods.map((mod) => {
                          const isOpen = Boolean(expandedWeeks[mod.id]);
                          return (
                            <div
                              key={mod.id}
                              className="overflow-hidden rounded-lg border border-slate-200"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 px-4 py-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedWeeks((prev) => ({
                                      ...prev,
                                      [mod.id]: !prev[mod.id],
                                    }))
                                  }
                                  className="flex items-center gap-2 text-left"
                                >
                                  {isOpen ? (
                                    <ChevronDown className="h-4 w-4 text-slate-500" />
                                  ) : (
                                    <ChevronRight className="h-4 w-4 text-slate-500" />
                                  )}
                                  <div>
                                    <span className="mr-2 text-xs font-semibold text-[#1D4ED8]">
                                      Week {mod.weekNumber}
                                    </span>
                                    <span className="text-sm font-semibold text-slate-900">
                                      {mod.title}
                                    </span>
                                    <span className="ml-2 text-xs text-slate-500">
                                      ({mod.lessons.length} lessons)
                                    </span>
                                  </div>
                                </button>

                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleToggleModulePublish(mod)
                                    }
                                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                                      mod.isPublished
                                        ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                        : "bg-slate-200 text-slate-700 hover:bg-slate-300"
                                    }`}
                                  >
                                    {mod.isPublished ? "Published" : "Draft"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditModule(mod)}
                                    className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                                    title="Edit week"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openCreateLesson(mod.id)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <Plus className="h-3 w-3" />
                                    <span>Add Lesson</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleDeleteModule(mod.id)
                                    }
                                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                    title="Delete week"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>

                              {isOpen && (
                                <div className="divide-y divide-slate-100 bg-white">
                                  {mod.lessons.length === 0 ? (
                                    <div className="p-4 text-xs text-slate-500">
                                      No lessons in this week yet.
                                    </div>
                                  ) : (
                                    mod.lessons.map((lesson) => (
                                      <div
                                        key={lesson.id}
                                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                                      >
                                        <div>
                                          <div className="flex items-center gap-2">
                                            <span className="font-semibold text-slate-500">
                                              Day {lesson.dayNumber}
                                            </span>
                                            <span className="font-semibold text-slate-900">
                                              {lesson.title}
                                            </span>
                                          </div>
                                          <div className="mt-0.5 flex items-center gap-3 text-[11px] text-slate-500">
                                            <span className="inline-flex items-center gap-1">
                                              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                              {lesson.completedCount}/
                                              {activeStudentCount} completed
                                            </span>
                                            {lesson.recordingUrl && (
                                              <span>• Recording linked</span>
                                            )}
                                            {lesson.slidesUrl && (
                                              <span>• Slides</span>
                                            )}
                                            {lesson.starterRepoUrl && (
                                              <span>• Repo</span>
                                            )}
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-2">
                                          <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() =>
                                              void handleToggleLessonPublish(
                                                lesson
                                              )
                                            }
                                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                              lesson.isPublished
                                                ? "bg-emerald-100 text-emerald-800"
                                                : "bg-slate-200 text-slate-700"
                                            }`}
                                          >
                                            {lesson.isPublished
                                              ? "Published"
                                              : "Draft"}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              openEditLesson(lesson)
                                            }
                                            className="rounded p-1 text-slate-500 hover:bg-slate-100"
                                            title="Edit lesson"
                                          >
                                            <Edit3 className="h-3.5 w-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() =>
                                              void handleDeleteLesson(lesson.id)
                                            }
                                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                            title="Delete lesson"
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </button>
                                        </div>
                                      </div>
                                    ))
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Add Recording Modal */}
      {recordingModalSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {recordingModalMode === "COMPLETE"
                  ? "Complete Live Class"
                  : "Attach Class Recording"}
              </h3>
              <button
                type="button"
                onClick={() => setRecordingModalSession(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              {recordingModalSession.title}
            </p>
            {recordingModalMode === "COMPLETE" && (
              <p className="mt-1 text-xs text-slate-500">
                Attach the class recording link now if available, or complete
                without a recording and add it later.
              </p>
            )}

            <form
              onSubmit={(e) => void handleSaveRecording(e, false)}
              className="mt-4 space-y-4"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Recording Link (YouTube, Google Drive, or https://)
                  {recordingModalMode === "COMPLETE" ? " — optional" : ""}
                </label>
                <input
                  type="url"
                  required={recordingModalMode === "RECORDING"}
                  value={recordingInputUrl}
                  onChange={(e) => setRecordingInputUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              {recordingModalSession.lessonId && (
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={syncToLesson}
                    onChange={(e) => setSyncToLesson(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
                  />
                  <span>
                    Also attach recording to linked lesson (
                    {recordingModalSession.lesson?.title})
                  </span>
                </label>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRecordingModalSession(null)}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                {recordingModalMode === "COMPLETE" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={(e) => void handleSaveRecording(e, true)}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    Complete Without Recording
                  </button>
                )}
                <button
                  type="submit"
                  disabled={
                    busy ||
                    (recordingModalMode === "COMPLETE" &&
                      !recordingInputUrl.trim())
                  }
                  className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  {recordingModalMode === "COMPLETE"
                    ? "Complete & Save Recording"
                    : "Save Recording"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Module Create/Edit Modal */}
      {moduleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingModule ? "Edit Week Module" : "Add Week Module"}
              </h3>
              <button
                type="button"
                onClick={() => setModuleModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModule} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Month (1–3)
                  </label>
                  <select
                    value={modMonth}
                    onChange={(e) => setModMonth(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="1">Month 1</option>
                    <option value="2">Month 2</option>
                    <option value="3">Month 3</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Week Number (1–12)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    required
                    value={modWeek}
                    onChange={(e) => setModWeek(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Week Title
                </label>
                <input
                  type="text"
                  required
                  value={modTitle}
                  onChange={(e) => setModTitle(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Description (optional)
                </label>
                <textarea
                  rows={2}
                  value={modDesc}
                  onChange={(e) => setModDesc(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={modPublished}
                  onChange={(e) => setModPublished(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
                />
                <span>Published (visible to students)</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModuleModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  Save Week
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lesson Create/Edit Modal */}
      {lessonModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/60 p-4">
          <div className="my-8 w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingLesson ? "Edit Lesson" : "Add Lesson"}
              </h3>
              <button
                type="button"
                onClick={() => setLessonModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveLesson} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Day (1–6)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    required
                    value={lessonDay}
                    onChange={(e) => setLessonDay(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Lesson Title
                  </label>
                  <input
                    type="text"
                    required
                    value={lessonTitle}
                    onChange={(e) => setLessonTitle(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Summary (optional)
                </label>
                <textarea
                  rows={2}
                  value={lessonSummary}
                  onChange={(e) => setLessonSummary(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Recording URL (https://)
                </label>
                <input
                  type="url"
                  value={lessonRecordingUrl}
                  onChange={(e) => setLessonRecordingUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Slides URL (https://)
                  </label>
                  <input
                    type="url"
                    value={lessonSlidesUrl}
                    onChange={(e) => setLessonSlidesUrl(e.target.value)}
                    placeholder="https://..."
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Starter Repo URL (https://)
                  </label>
                  <input
                    type="url"
                    value={lessonRepoUrl}
                    onChange={(e) => setLessonRepoUrl(e.target.value)}
                    placeholder="https://github.com/..."
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    Extra Resource Links
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setLessonResources((prev) => [
                        ...prev,
                        { label: "", url: "" },
                      ])
                    }
                    className="text-xs font-semibold text-[#1D4ED8] hover:text-blue-800"
                  >
                    + Add Link
                  </button>
                </div>
                {lessonResources.map((item, idx) => (
                  <div key={idx} className="mb-2 flex gap-2">
                    <input
                      type="text"
                      placeholder="Label"
                      value={item.label}
                      onChange={(e) =>
                        setLessonResources((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, label: e.target.value } : r
                          )
                        )
                      }
                      className="w-1/3 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="url"
                      placeholder="https://..."
                      value={item.url}
                      onChange={(e) =>
                        setLessonResources((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, url: e.target.value } : r
                          )
                        )
                      }
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setLessonResources((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                      className="rounded p-1 text-slate-400 hover:text-rose-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={lessonPublished}
                  onChange={(e) => setLessonPublished(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
                />
                <span>Published (visible to students)</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLessonModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  Save Lesson
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
