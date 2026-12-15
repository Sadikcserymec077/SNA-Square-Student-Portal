import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  ExternalLink,
  FileCode2,
  Link as LinkIcon,
  PlayCircle,
  Presentation,
  Radio,
  Video,
} from "lucide-react";
import {
  getStudentCurriculumRequest,
  getStudentLiveSessionsRequest,
  toggleLessonCompleteRequest,
} from "../../api/curriculum";
import { useLiveSyncRefresh } from "../../context/LiveSyncContext";
import {
  StudentCurriculumModule,
  StudentLesson,
  StudentLiveSession,
} from "../../types/auth";
import { formatIstDateTime, getSafeVideoEmbed } from "../../utils/videoEmbed";

const MONTH_TABS = [
  { month: 1, label: "Month 1: AI Web Dev" },
  { month: 2, label: "Month 2: QA Automation" },
  { month: 3, label: "Month 3: Performance & Live Project" },
] as const;

export function StudentCurriculumPage() {
  const [modules, setModules] = useState<StudentCurriculumModule[]>([]);
  const [summary, setSummary] = useState({
    totalPublishedLessons: 0,
    completedLessons: 0,
    progressPercent: 0,
  });
  const [activeMonth, setActiveMonth] = useState<number>(1);
  const [expandedWeekIds, setExpandedWeekIds] = useState<Record<string, boolean>>(
    {}
  );
  const [selectedLesson, setSelectedLesson] = useState<StudentLesson | null>(
    null
  );
  const [liveSessions, setLiveSessions] = useState<StudentLiveSession[]>([]);
  const [recentCompleted, setRecentCompleted] =
    useState<StudentLiveSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCurriculum = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const [data, liveRes] = await Promise.all([
        getStudentCurriculumRequest(),
        getStudentLiveSessionsRequest(),
      ]);
      setModules(data.modules);
      setSummary(data.summary);
      const upcomingMap = new Map<string, StudentLiveSession>();
      for (const candidate of [
        liveRes.todaySession,
        liveRes.nextUpcomingSession,
      ]) {
        if (
          candidate &&
          (candidate.status === "LIVE" || candidate.status === "SCHEDULED")
        ) {
          upcomingMap.set(candidate.id, candidate);
        }
      }
      setLiveSessions(Array.from(upcomingMap.values()));
      setRecentCompleted(liveRes.recentCompletedSession);

      if (data.modules.length > 0) {
        setExpandedWeekIds((prev) => {
          if (Object.keys(prev).length > 0) return prev;
          return { [data.modules[0].id]: true };
        });

        setSelectedLesson((prev) => {
          if (prev) {
            for (const m of data.modules) {
              const found = m.lessons.find((l) => l.id === prev.id);
              if (found) return found;
            }
          }
          return data.modules[0].lessons[0] ?? null;
        });
      }
    } catch {
      setError("Unable to load your curriculum right now.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCurriculum(false);
  }, [loadCurriculum]);

  useLiveSyncRefresh(["curriculum", "liveSessions"], () =>
    loadCurriculum(true)
  );

  const monthModules = useMemo(
    () => modules.filter((m) => m.monthNumber === activeMonth),
    [modules, activeMonth]
  );

  const toggleWeek = (moduleId: string) => {
    setExpandedWeekIds((prev) => ({
      ...prev,
      [moduleId]: !prev[moduleId],
    }));
  };

  const handleToggleComplete = async (lessonId: string) => {
    setTogglingId(lessonId);
    setError(null);
    try {
      const res = await toggleLessonCompleteRequest(lessonId);
      setSummary({
        totalPublishedLessons: res.totalPublishedLessons,
        completedLessons: res.completedLessons,
        progressPercent: res.progressPercent,
      });
      setModules((prev) =>
        prev.map((mod) => {
          const updatedLessons = mod.lessons.map((l) =>
            l.id === lessonId
              ? {
                  ...l,
                  isCompleted: res.isCompleted,
                  completedAt: res.completedAt,
                }
              : l
          );
          return {
            ...mod,
            lessons: updatedLessons,
            completedCount: updatedLessons.filter((l) => l.isCompleted).length,
          };
        })
      );
      setSelectedLesson((prev) =>
        prev && prev.id === lessonId
          ? {
              ...prev,
              isCompleted: res.isCompleted,
              completedAt: res.completedAt,
            }
          : prev
      );
    } catch {
      setError("Unable to update lesson progress.");
    } finally {
      setTogglingId(null);
    }
  };

  const videoEmbed = selectedLesson
    ? getSafeVideoEmbed(selectedLesson.recordingUrl)
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Curriculum
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Explore weekly lessons, watch class recordings, and track your
            progress.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs">
          <div className="text-xs font-medium text-slate-500">
            Overall Progress
          </div>
          <div className="mt-0.5 flex items-center gap-2">
            <span className="text-base font-bold text-[#1D4ED8]">
              {summary.progressPercent}%
            </span>
            <span className="text-xs text-slate-600">
              ({summary.completedLessons} / {summary.totalPublishedLessons}{" "}
              lessons)
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {liveSessions.length > 0 ? (
        <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4">
          <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
            <Calendar className="h-3.5 w-3.5" />
            <span>Scheduled &amp; Live Classes</span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {liveSessions.slice(0, 4).map((session) => (
              <div
                key={session.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-blue-100 bg-white px-3.5 py-2.5 shadow-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {session.status === "LIVE" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                        <Radio className="h-3 w-3 animate-pulse" />
                        Live Now
                      </span>
                    )}
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {session.title}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {formatIstDateTime(session.scheduledAt)} ({session.durationMinutes} mins)
                  </p>
                </div>
                <a
                  href={session.meetingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2563EB]"
                >
                  <Video className="h-3.5 w-3.5" />
                  <span>Join</span>
                </a>
              </div>
            ))}
          </div>
        </div>
      ) : recentCompleted ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <div className="text-xs">
              <span className="font-semibold text-slate-900">
                Latest Completed Class: {recentCompleted.title}
              </span>
              <span className="ml-2 text-slate-600">
                ({formatIstDateTime(recentCompleted.scheduledAt)})
              </span>
            </div>
          </div>
          {recentCompleted.recordingUrl && (
            <a
              href={recentCompleted.recordingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] shadow-xs hover:bg-blue-50"
            >
              <PlayCircle className="h-3.5 w-3.5" />
              <span>Watch Recording</span>
            </a>
          )}
        </div>
      ) : null}

      {/* Month Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {MONTH_TABS.map((tab) => {
          const isActive = activeMonth === tab.month;
          return (
            <button
              key={tab.month}
              type="button"
              onClick={() => setActiveMonth(tab.month)}
              className={`rounded-lg border px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                isActive
                  ? "border-[#1D4ED8] bg-[#1D4ED8] text-white shadow-xs"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading curriculum...
        </div>
      ) : monthModules.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Lessons for this month will appear here as soon as your mentor
          publishes them.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Collapsible Week Cards */}
          <div className="space-y-3 lg:col-span-5">
            {monthModules.map((mod) => {
              const isOpen = Boolean(expandedWeekIds[mod.id]);
              return (
                <div
                  key={mod.id}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() => toggleWeek(mod.id)}
                    className="flex w-full items-start justify-between gap-3 p-4 text-left hover:bg-slate-50"
                  >
                    <div className="flex items-start gap-2.5">
                      {isOpen ? (
                        <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                      ) : (
                        <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                      )}
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-[#1D4ED8]">
                          Week {mod.weekNumber}
                        </div>
                        <div className="text-sm font-semibold text-slate-900">
                          {mod.title}
                        </div>
                        {mod.description && (
                          <p className="mt-1 text-xs text-slate-500">
                            {mod.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {mod.completedCount} / {mod.totalCount} completed
                    </span>
                  </button>

                  {isOpen && (
                    <div className="divide-y divide-slate-100 border-t border-slate-100">
                      {mod.lessons.length === 0 ? (
                        <div className="px-4 py-3 text-xs text-slate-500">
                          No lessons published in this week yet.
                        </div>
                      ) : (
                        mod.lessons.map((lesson) => {
                          const isSelected = selectedLesson?.id === lesson.id;
                          return (
                            <button
                              key={lesson.id}
                              type="button"
                              onClick={() => setSelectedLesson(lesson)}
                              className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                                isSelected
                                  ? "bg-blue-50/80"
                                  : "hover:bg-slate-50"
                              }`}
                            >
                              <div className="flex items-center gap-2.5">
                                {lesson.isCompleted ? (
                                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                                ) : (
                                  <Circle className="h-4 w-4 shrink-0 text-slate-300" />
                                )}
                                <div>
                                  <div className="text-[11px] font-medium text-slate-500">
                                    Day {lesson.dayNumber}
                                  </div>
                                  <div
                                    className={`text-xs font-semibold ${
                                      isSelected
                                        ? "text-blue-700"
                                        : "text-slate-800"
                                    }`}
                                  >
                                    {lesson.title}
                                  </div>
                                </div>
                              </div>

                              {lesson.recordingUrl && (
                                <PlayCircle className="h-4 w-4 shrink-0 text-slate-400" />
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Right Column: Split-Pane Lesson Viewer */}
          <div className="lg:col-span-7">
            {selectedLesson ? (
              <div className="sticky top-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
                <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-start">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-[#1D4ED8]">
                      Day {selectedLesson.dayNumber} Lesson
                    </div>
                    <h2 className="mt-0.5 text-xl font-bold text-slate-900">
                      {selectedLesson.title}
                    </h2>
                  </div>

                  <button
                    type="button"
                    disabled={togglingId === selectedLesson.id}
                    onClick={() => void handleToggleComplete(selectedLesson.id)}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                      selectedLesson.isCompleted
                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                        : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {selectedLesson.isCompleted
                        ? "Completed ✓"
                        : "Mark as Completed"}
                    </span>
                  </button>
                </div>

                {/* Video Player or Watch Recording Button */}
                {videoEmbed && (
                  <div className="mt-5">
                    {videoEmbed.type === "embed" ? (
                      <div className="aspect-video w-full overflow-hidden rounded-xl border border-slate-200 bg-black">
                        <iframe
                          src={videoEmbed.embedUrl}
                          title={selectedLesson.title}
                          className="h-full w-full"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      </div>
                    ) : (
                      <a
                        href={videoEmbed.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF]"
                      >
                        <PlayCircle className="h-4 w-4" />
                        <span>Watch Recording</span>
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                  </div>
                )}

                {/* Lesson Overview */}
                {selectedLesson.summary && (
                  <div className="mt-5">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Lesson Overview
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                      {selectedLesson.summary}
                    </p>
                  </div>
                )}

                {/* Resource Buttons */}
                {(selectedLesson.slidesUrl ||
                  selectedLesson.starterRepoUrl ||
                  (selectedLesson.resourceLinks &&
                    selectedLesson.resourceLinks.length > 0)) && (
                  <div className="mt-6 border-t border-slate-100 pt-4">
                    <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Resources
                    </h3>
                    <div className="flex flex-wrap gap-2.5">
                      {selectedLesson.slidesUrl && (
                        <a
                          href={selectedLesson.slidesUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Presentation className="h-4 w-4 text-amber-600" />
                          <span>Slides</span>
                          <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                        </a>
                      )}

                      {selectedLesson.starterRepoUrl && (
                        <a
                          href={selectedLesson.starterRepoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <FileCode2 className="h-4 w-4 text-[#1D4ED8]" />
                          <span>Starter Repo</span>
                          <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                        </a>
                      )}

                      {selectedLesson.resourceLinks?.map((res, idx) => (
                        <a
                          key={`${res.url}-${idx}`}
                          href={res.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <LinkIcon className="h-3.5 w-3.5 text-emerald-600" />
                          <span>{res.label}</span>
                          <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-xs">
                <BookOpen className="h-8 w-8 text-slate-300" />
                <p className="mt-3 text-sm text-slate-500">
                  Select a lesson from the left to view its video, notes, and
                  resources.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
