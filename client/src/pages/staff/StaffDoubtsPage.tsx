import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  Image as ImageIcon,
  Megaphone,
  Pin,
  Plus,
  Send,
  X,
} from "lucide-react";
import { getFileAccessUrlRequest } from "../../api/files";
import { listStaffBatchesRequest } from "../../api/staff";
import {
  createBatchAnnouncementRequest,
  getStaffAnnouncementsRequest,
  getStaffBatchDoubtsRequest,
  updateStaffDoubtRequest,
} from "../../api/wave2";
import { useAuth } from "../../context/AuthContext";
import { useLiveSyncRefresh } from "../../context/LiveSyncContext";
import {
  AnnouncementItem,
  Batch,
  DoubtStatus,
  DoubtTicketItem,
} from "../../types/auth";
import { formatIstDateTime } from "../../utils/videoEmbed";

type StaffDoubtTab = "DOUBTS" | "ANNOUNCEMENTS";

export function StaffDoubtsPage() {
  const { user } = useAuth();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [activeTab, setActiveTab] = useState<StaffDoubtTab>("DOUBTS");

  const [doubts, setDoubts] = useState<DoubtTicketItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const [loadingBatches, setLoadingBatches] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Announcement Modal
  const [annModalOpen, setAnnModalOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [annPinned, setAnnPinned] = useState(false);
  const [annGlobal, setAnnGlobal] = useState(false);

  useEffect(() => {
    listStaffBatchesRequest()
      .then((data) => {
        setBatches(data);
        if (data.length > 0) setSelectedBatchId(data[0].id);
      })
      .catch(() => setError("Unable to load batches."))
      .finally(() => setLoadingBatches(false));
  }, []);

  const loadData = useCallback(async (batchId: string, silent = false) => {
    if (!batchId) return;
    if (!silent) {
      setLoadingData(true);
    }
    setError(null);
    try {
      const [doubtsRes, annRes] = await Promise.all([
        getStaffBatchDoubtsRequest(batchId),
        getStaffAnnouncementsRequest(batchId),
      ]);
      setDoubts(doubtsRes);
      setAnnouncements(annRes);

      if (!silent) {
        const drafts: Record<string, string> = {};
        for (const d of doubtsRes) {
          if (d.mentorReply) drafts[d.id] = d.mentorReply;
        }
        setReplyDrafts(drafts);
      }
    } catch {
      setError("Unable to load doubts and announcements.");
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (selectedBatchId) {
      void loadData(selectedBatchId, false);
    }
  }, [selectedBatchId, loadData]);

  useLiveSyncRefresh(["doubts", "announcements"], () => {
    if (selectedBatchId) {
      return loadData(selectedBatchId, true);
    }
  });

  const handleUpdateDoubt = async (
    doubtId: string,
    payload: {
      status?: DoubtStatus;
      mentorReply?: string | null;
      isFaq?: boolean;
    }
  ) => {
    setBusy(true);
    setError(null);
    try {
      await updateStaffDoubtRequest(doubtId, payload);
      await loadData(selectedBatchId);
    } catch {
      setError("Unable to update doubt ticket.");
    } finally {
      setBusy(false);
    }
  };

  const handleViewScreenshot = async (doubtId: string) => {
    setError(null);
    try {
      const { url } = await getFileAccessUrlRequest("doubt", undefined, doubtId);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      setError("Unable to open screenshot.");
    }
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId) return;
    setBusy(true);
    setError(null);
    try {
      await createBatchAnnouncementRequest(selectedBatchId, {
        title: annTitle.trim(),
        body: annBody.trim(),
        isPinned: annPinned,
        isGlobal: user?.role === "ADMIN" ? annGlobal : false,
      });
      setAnnTitle("");
      setAnnBody("");
      setAnnPinned(false);
      setAnnGlobal(false);
      setAnnModalOpen(false);
      await loadData(selectedBatchId);
    } catch {
      setError("Unable to post announcement.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Doubts & Announcements
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Answer student questions, publish helpful answers to the Batch FAQ,
            and post announcements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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

          {selectedBatchId && (
            <button
              type="button"
              onClick={() => setAnnModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
            >
              <Plus className="h-4 w-4" />
              <span>Post Announcement</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200">
        <nav className="-mb-px flex gap-6">
          <button
            type="button"
            onClick={() => setActiveTab("DOUBTS")}
            className={`inline-flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold ${
              activeTab === "DOUBTS"
                ? "border-[#1D4ED8] text-[#1D4ED8]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <HelpCircle className="h-4 w-4" />
            <span>Doubt Tickets ({doubts.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("ANNOUNCEMENTS")}
            className={`inline-flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold ${
              activeTab === "ANNOUNCEMENTS"
                ? "border-[#1D4ED8] text-[#1D4ED8]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <Megaphone className="h-4 w-4" />
            <span>Announcements ({announcements.length})</span>
          </button>
        </nav>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loadingBatches || loadingData ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading...
        </div>
      ) : activeTab === "DOUBTS" ? (
        doubts.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No doubt tickets submitted for this batch yet.
          </div>
        ) : (
          <div className="space-y-4">
            {doubts.map((d) => (
              <div
                key={d.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-700">
                        {d.student?.internId || "—"}
                      </span>
                      <span className="text-xs font-medium text-slate-600">
                        {d.student?.fullName}
                      </span>
                      {d.module && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          Week {d.module.weekNumber}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-slate-900">
                      {d.title}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleUpdateDoubt(d.id, { isFaq: !d.isFaq })
                      }
                      className={`rounded-lg border px-3 py-1 text-xs font-semibold ${
                        d.isFaq
                          ? "border-[#1D4ED8] bg-[#1D4ED8] text-white"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {d.isFaq ? "Published to FAQ ✓" : "Publish to FAQ"}
                    </button>

                    <select
                      value={d.status}
                      disabled={busy}
                      onChange={(e) =>
                        void handleUpdateDoubt(d.id, {
                          status: e.target.value as DoubtStatus,
                        })
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold"
                    >
                      <option value="OPEN">OPEN</option>
                      <option value="IN_PROGRESS">IN PROGRESS</option>
                      <option value="RESOLVED">RESOLVED</option>
                    </select>
                  </div>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-slate-700">
                  {d.description}
                </p>

                {d.codeSnippet && (
                  <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] text-slate-100">
                    {d.codeSnippet}
                  </pre>
                )}

                {d.hasScreenshot && (
                  <button
                    type="button"
                    onClick={() => void handleViewScreenshot(d.id)}
                    className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>View Screenshot</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                )}

                <div className="mt-4 flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:flex-row">
                  <textarea
                    rows={2}
                    value={replyDrafts[d.id] ?? ""}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({
                        ...prev,
                        [d.id]: e.target.value,
                      }))
                    }
                    placeholder="Write your reply for the student..."
                    className="flex-1 rounded-lg border border-slate-300 bg-white p-2.5 text-xs"
                  />
                  <div className="flex flex-col gap-1.5 self-end sm:self-stretch">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleUpdateDoubt(d.id, {
                          mentorReply: replyDrafts[d.id] ?? "",
                          status: "RESOLVED",
                        })
                      }
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Reply & Resolve</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : announcements.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No announcements posted yet.
        </div>
      ) : (
        <div className="space-y-3">
          {announcements.map((a) => (
            <div
              key={a.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {a.isPinned && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800">
                      <Pin className="h-3 w-3" />
                      Pinned
                    </span>
                  )}
                  {!a.batchId && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                      All Batches
                    </span>
                  )}
                  <h3 className="text-sm font-semibold text-slate-900">
                    {a.title}
                  </h3>
                </div>
                <span className="text-xs text-slate-500">
                  {formatIstDateTime(a.createdAt)} • {a.author.fullName}
                </span>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                {a.body}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Post Announcement Modal */}
      {annModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Post Announcement
              </h3>
              <button
                type="button"
                onClick={() => setAnnModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handlePostAnnouncement} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="e.g. Friday Demo Session Rescheduled"
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Message
                </label>
                <textarea
                  rows={4}
                  required
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  placeholder="Write the announcement details for students..."
                  className="mt-1 block w-full rounded-lg border border-slate-300 p-3 text-sm"
                />
              </div>

              <div className="space-y-2 text-xs">
                <label className="flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={annPinned}
                    onChange={(e) => setAnnPinned(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
                  />
                  <span>Pin announcement (also sends email alert)</span>
                </label>

                {user?.role === "ADMIN" && (
                  <label className="flex items-center gap-2 font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={annGlobal}
                      onChange={(e) => setAnnGlobal(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
                    />
                    <span>Broadcast to all batches</span>
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAnnModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Publish</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
