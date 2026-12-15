import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileText,
  HelpCircle,
  Send,
} from "lucide-react";
import { getFileAccessUrlRequest } from "../../api/files";
import {
  getOnboardingRequest,
  getStudentChecklistRequest,
  updateChecklistItemRequest,
} from "../../api/student";
import { useAuth } from "../../context/AuthContext";
import { useLiveSyncRefresh } from "../../context/LiveSyncContext";
import {
  ChecklistStatus,
  StudentChecklistItem,
  StudentOnboardingProfile,
} from "../../types/auth";

export function StudentReadinessPage() {
  const { user } = useAuth();

  const [items, setItems] = useState<StudentChecklistItem[]>([]);
  const [summary, setSummary] = useState({
    totalCount: 0,
    completedCount: 0,
    requiredTotalCount: 0,
    requiredCompletedCount: 0,
    completionPercentage: 0,
  });
  const [profile, setProfile] = useState<StudentOnboardingProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingItemId, setUpdatingItemId] = useState<string | null>(null);
  const [helpDrafts, setHelpDrafts] = useState<Record<string, string>>({});
  const [openHelpItemId, setOpenHelpItemId] = useState<string | null>(null);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const [checklistData, onboardingData] = await Promise.all([
        getStudentChecklistRequest(),
        getOnboardingRequest(),
      ]);
      setItems(checklistData.items);
      setSummary(checklistData.summary);
      setProfile(onboardingData);

      const drafts: Record<string, string> = {};
      for (const item of checklistData.items) {
        if (item.studentNote) drafts[item.id] = item.studentNote;
      }
      setHelpDrafts(drafts);
    } catch {
      setError("Unable to load your setup checklist.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useLiveSyncRefresh(["checklist"], () => loadData(true));

  const handleStatusChange = async (
    itemId: string,
    status: ChecklistStatus,
    studentNote?: string | null
  ) => {
    setUpdatingItemId(itemId);
    setError(null);
    try {
      await updateChecklistItemRequest(itemId, {
        status,
        studentNote: studentNote ?? null,
      });
      await loadData();
      if (status !== "NEED_HELP") {
        setOpenHelpItemId((curr) => (curr === itemId ? null : curr));
      }
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.error || "Unable to update this checklist item."
        );
      } else {
        setError("Unable to update this checklist item.");
      }
    } finally {
      setUpdatingItemId(null);
    }
  };

  const handleOpenResume = async () => {
    try {
      const { url } = await getFileAccessUrlRequest("resume");
      window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      setError("Unable to open your resume right now.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Getting Started Checklist
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Finish these quick setup steps before Day 1, or let your mentor know
            if you get stuck.
          </p>
        </div>

        {profile?.hasResume && (
          <button
            type="button"
            onClick={() => void handleOpenResume()}
            className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <FileText className="h-4 w-4 text-[#1D4ED8]" />
            <span>View Resume</span>
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Progress & My Profile */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Setup Progress
              </h2>
              <p className="text-xs text-slate-500">
                {summary.completedCount} of {summary.totalCount} completed
              </p>
            </div>
            <span className="text-2xl font-bold text-[#1D4ED8]">
              {summary.completionPercentage}%
            </span>
          </div>
          <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-[#1D4ED8] transition-all duration-300"
              style={{ width: `${summary.completionPercentage}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            My Profile
          </div>
          <div className="mt-2 space-y-1 text-xs text-slate-700">
            <div>
              <span className="font-medium">Intern ID:</span>{" "}
              <span className="font-mono text-blue-700">
                {user?.internId || "—"}
              </span>
            </div>
            <div>
              <span className="font-medium">GitHub:</span>{" "}
              {profile?.githubUsername || "—"}
            </div>
          </div>
        </div>
      </div>

      {/* Checklist Items */}
      <div className="space-y-3">
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading checklist...
          </div>
        ) : (
          items.map((item) => {
            const isUpdating = updatingItemId === item.id;
            const showHelpBox =
              openHelpItemId === item.id || item.status === "NEED_HELP";

            return (
              <div
                key={item.id}
                className={`rounded-xl border bg-white p-5 shadow-xs transition-colors ${
                  item.status === "NEED_HELP"
                    ? "border-amber-300 bg-amber-50/30"
                    : item.status === "COMPLETED"
                      ? "border-emerald-200"
                      : "border-slate-200"
                }`}
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
                        {item.sortOrder}
                      </span>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {item.title}
                      </h3>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">
                      {item.description}
                    </p>
                    {item.helpUrl && (
                      <a
                        href={item.helpUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 pt-1 text-xs font-medium text-[#1D4ED8] hover:text-blue-800"
                      >
                        <span>View Guide</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() =>
                        void handleStatusChange(item.id, "COMPLETED")
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        item.status === "COMPLETED"
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-emerald-50"
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Done</span>
                    </button>

                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => {
                        setOpenHelpItemId(item.id);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        item.status === "NEED_HELP"
                          ? "border-amber-600 bg-amber-500 text-white"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-amber-50"
                      }`}
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>Need Help</span>
                    </button>

                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() =>
                        void handleStatusChange(item.id, "NOT_STARTED")
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        item.status === "NOT_STARTED"
                          ? "border-slate-700 bg-slate-700 text-white"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <Circle className="h-3.5 w-3.5" />
                      <span>Pending</span>
                    </button>
                  </div>
                </div>

                {showHelpBox && (
                  <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <label className="block text-xs font-medium text-amber-900">
                      What issue are you facing?
                    </label>
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        maxLength={500}
                        value={helpDrafts[item.id] ?? ""}
                        onChange={(e) =>
                          setHelpDrafts((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        placeholder="Describe what happened so your mentor can help"
                        className="flex-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() =>
                          void handleStatusChange(
                            item.id,
                            "NEED_HELP",
                            helpDrafts[item.id] ?? ""
                          )
                        }
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Send Note</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
