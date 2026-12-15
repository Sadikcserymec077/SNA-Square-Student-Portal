import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  BookOpen,
  ExternalLink,
  HelpCircle,
  Image as ImageIcon,
  MessageSquare,
  Search,
  Send,
} from "lucide-react";
import { getStudentCurriculumRequest } from "../../api/curriculum";
import {
  getFileAccessUrlRequest,
  uploadStudentDocumentRequest,
} from "../../api/files";
import {
  createStudentDoubtRequest,
  getStudentDoubtsRequest,
  getStudentFaqsRequest,
} from "../../api/wave2";
import { useLiveSyncRefresh } from "../../context/LiveSyncContext";
import {
  BatchFaqItem,
  DoubtTicketItem,
  StudentCurriculumModule,
} from "../../types/auth";

type DoubtTab = "MY_DOUBTS" | "FAQ";

export function StudentDoubtsPage() {
  const [activeTab, setActiveTab] = useState<DoubtTab>("MY_DOUBTS");
  const [doubts, setDoubts] = useState<DoubtTicketItem[]>([]);
  const [faqs, setFaqs] = useState<BatchFaqItem[]>([]);
  const [modules, setModules] = useState<StudentCurriculumModule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // New Doubt Form
  const [title, setTitle] = useState("");
  const [moduleId, setModuleId] = useState("");
  const [description, setDescription] = useState("");
  const [codeSnippet, setCodeSnippet] = useState("");
  const [screenshotKey, setScreenshotKey] = useState<string | null>(null);
  const [screenshotName, setScreenshotName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // FAQ search
  const [faqSearch, setFaqSearch] = useState("");

  const loadAll = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const [doubtsRes, faqsRes, currRes] = await Promise.all([
        getStudentDoubtsRequest(),
        getStudentFaqsRequest(),
        getStudentCurriculumRequest(),
      ]);
      setDoubts(doubtsRes);
      setFaqs(faqsRes);
      setModules(currRes.modules);
    } catch {
      setError("Unable to load doubts and FAQs right now.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  useLiveSyncRefresh(["doubts", "curriculum"], () => loadAll(true));

  const handleUploadScreenshot = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (file.size > 5 * 1024 * 1024) {
      setError("Screenshot must be 5 MB or smaller.");
      return;
    }
    setUploading(true);
    try {
      const res = await uploadStudentDocumentRequest("doubt", file);
      setScreenshotKey(res.objectKey ?? null);
      setScreenshotName(res.originalName);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.error ||
            "Please upload a valid PNG, JPEG, or PDF file."
        );
      } else {
        setError("Failed to upload screenshot.");
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitDoubt = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await createStudentDoubtRequest({
        moduleId: moduleId || null,
        title: title.trim(),
        description: description.trim(),
        codeSnippet: codeSnippet.trim() || null,
        screenshotObjectKey: screenshotKey,
      });
      setTitle("");
      setModuleId("");
      setDescription("");
      setCodeSnippet("");
      setScreenshotKey(null);
      setScreenshotName(null);
      await loadAll();
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.error || "Unable to submit doubt.");
      } else {
        setError("Unable to submit doubt.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewAttachment = async (doubtId: string) => {
    setError(null);
    try {
      const { url } = await getFileAccessUrlRequest("doubt", undefined, doubtId);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      setError("Unable to open attachment.");
    }
  };

  const filteredFaqs = useMemo(() => {
    const q = faqSearch.trim().toLowerCase();
    if (!q) return faqs;
    return faqs.filter(
      (f) =>
        f.title.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        (f.mentorReply && f.mentorReply.toLowerCase().includes(q))
    );
  }, [faqs, faqSearch]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Doubt Desk & Batch FAQ
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Ask mentors for help with code or setup issues, or browse answers to
          common cohort questions.
        </p>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200">
        <nav className="-mb-px flex gap-6">
          <button
            type="button"
            onClick={() => setActiveTab("MY_DOUBTS")}
            className={`inline-flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold ${
              activeTab === "MY_DOUBTS"
                ? "border-[#1D4ED8] text-[#1D4ED8]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <HelpCircle className="h-4 w-4" />
            <span>My Doubts ({doubts.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("FAQ")}
            className={`inline-flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold ${
              activeTab === "FAQ"
                ? "border-[#1D4ED8] text-[#1D4ED8]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>Batch FAQ ({faqs.length})</span>
          </button>
        </nav>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {activeTab === "MY_DOUBTS" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Ask a Doubt Form */}
          <form
            onSubmit={handleSubmitDoubt}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5"
          >
            <h2 className="text-base font-semibold text-slate-900">
              Ask a Question
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Title
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. TypeScript error in useEffect cleanup"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Related Week (Optional)
              </label>
              <select
                value={moduleId}
                onChange={(e) => setModuleId(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">General</option>
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    Week {m.weekNumber}: {m.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Description
              </label>
              <textarea
                rows={3}
                required
                minLength={5}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what you tried and what happened..."
                className="mt-1 block w-full rounded-lg border border-slate-300 p-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Code Snippet (Optional)
              </label>
              <textarea
                rows={3}
                value={codeSnippet}
                onChange={(e) => setCodeSnippet(e.target.value)}
                placeholder="Paste relevant code or error log"
                className="mt-1 block w-full rounded-lg border border-slate-300 p-2.5 font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Screenshot (Optional, PNG/JPG/PDF)
              </label>
              <label className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                <ImageIcon className="h-4 w-4 text-[#1D4ED8]" />
                <span>
                  {uploading
                    ? "Uploading..."
                    : screenshotName
                      ? `Attached: ${screenshotName}`
                      : "Attach Screenshot"}
                </span>
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf"
                  disabled={uploading}
                  onChange={(e) =>
                    void handleUploadScreenshot(e.target.files?.[0])
                  }
                  className="hidden"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting || uploading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? "Sending..." : "Submit Doubt"}</span>
            </button>
          </form>

          {/* My Doubts List */}
          <div className="space-y-3 lg:col-span-7">
            {loading ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Loading your doubts...
              </div>
            ) : doubts.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                No doubts submitted yet.
              </div>
            ) : (
              doubts.map((d) => (
                <div
                  key={d.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {d.module && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          Week {d.module.weekNumber}
                        </span>
                      )}
                      <h3 className="text-sm font-semibold text-slate-900">
                        {d.title}
                      </h3>
                    </div>

                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        d.status === "RESOLVED"
                          ? "bg-emerald-100 text-emerald-800"
                          : d.status === "IN_PROGRESS"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {d.status.replace("_", " ")}
                    </span>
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
                      onClick={() => void handleViewAttachment(d.id)}
                      className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>View Screenshot</span>
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  )}

                  {d.mentorReply && (
                    <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs">
                      <div className="flex items-center gap-1.5 font-semibold text-emerald-900">
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>
                          Mentor Reply
                          {d.repliedByName ? ` (${d.repliedByName})` : ""}
                        </span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-emerald-800">
                        {d.mentorReply}
                      </p>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        /* Searchable Batch FAQ */
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={faqSearch}
              onChange={(e) => setFaqSearch(e.target.value)}
              placeholder="Search batch FAQs..."
              className="block w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          {filteredFaqs.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              No FAQ entries match your search yet.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredFaqs.map((faq) => (
                <div
                  key={faq.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex items-center gap-2">
                    {faq.module && (
                      <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                        Week {faq.module.weekNumber}
                      </span>
                    )}
                    <h3 className="text-sm font-semibold text-slate-900">
                      {faq.title}
                    </h3>
                  </div>

                  <p className="mt-2 text-xs text-slate-600">
                    {faq.description}
                  </p>

                  {faq.codeSnippet && (
                    <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] text-slate-100">
                      {faq.codeSnippet}
                    </pre>
                  )}

                  {faq.hasScreenshot && (
                    <button
                      type="button"
                      onClick={() => void handleViewAttachment(faq.id)}
                      className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>View Attachment</span>
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  )}

                  {faq.mentorReply && (
                    <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                      <div className="font-semibold text-slate-900">
                        Answer{faq.repliedByName ? ` (${faq.repliedByName})` : ""}
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-slate-700">
                        {faq.mentorReply}
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
