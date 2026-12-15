import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import {
  ArrowLeft,
  RefreshCw,
  ShieldCheck,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import {
  assignBatchMentorRequest,
  listBatchMentorsRequest,
  listMentorsRequest,
  removeBatchMentorRequest,
  updateUserStatusRequest,
} from "../../api/admin";
import { getBatchReadinessRequest } from "../../api/staff";
import { BatchReadinessView } from "../../components/BatchReadinessView";
import { useLiveSyncRefresh } from "../../context/LiveSyncContext";
import {
  BatchReadinessResponse,
  MentorSummary,
  ReadinessStudent,
} from "../../types/auth";

type DetailTab = "STUDENTS" | "MENTORS";

export function AdminBatchDetailPage() {
  const { batchId } = useParams<{ batchId: string }>();

  const [activeTab, setActiveTab] = useState<DetailTab>("STUDENTS");
  const [readiness, setReadiness] = useState<BatchReadinessResponse | null>(
    null
  );
  const [assignedMentors, setAssignedMentors] = useState<MentorSummary[]>([]);
  const [allMentors, setAllMentors] = useState<MentorSummary[]>([]);
  const [selectedMentorId, setSelectedMentorId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const loadAll = useCallback(
    async (silent = false) => {
      if (!batchId) return;
      if (!silent) {
        setLoading(true);
      }
      setError(null);
      try {
        const [readinessData, batchMentorsData, allMentorsData] =
          await Promise.all([
            getBatchReadinessRequest(batchId),
            listBatchMentorsRequest(batchId),
            listMentorsRequest(),
          ]);
        setReadiness(readinessData);
        setAssignedMentors(batchMentorsData);
        setAllMentors(allMentorsData);

        if (!silent) {
          const assignedSet = new Set(batchMentorsData.map((m) => m.id));
          const firstUnassigned = allMentorsData.find(
            (m) => !assignedSet.has(m.id)
          );
          setSelectedMentorId(firstUnassigned?.id ?? "");
        }
      } catch {
        setError("Failed to load batch details.");
      } finally {
        setLoading(false);
      }
    },
    [batchId]
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  useLiveSyncRefresh(["checklist", "batches"], () => loadAll(true));

  const handleAssignMentor = async () => {
    if (!batchId || !selectedMentorId) return;
    setActionBusy(true);
    setError(null);
    try {
      await assignBatchMentorRequest(batchId, selectedMentorId);
      await loadAll();
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.error || "Failed to assign mentor.");
      } else {
        setError("Failed to assign mentor.");
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handleRemoveMentor = async (mentorId: string) => {
    if (!batchId) return;
    setActionBusy(true);
    setError(null);
    try {
      await removeBatchMentorRequest(batchId, mentorId);
      await loadAll();
    } catch {
      setError("Failed to remove mentor.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleStudentStatus = async (student: ReadinessStudent) => {
    setActionBusy(true);
    setError(null);
    try {
      await updateUserStatusRequest(student.id, !student.isActive);
      await loadAll();
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.error || "Failed to update student status."
        );
      } else {
        setError("Failed to update student status.");
      }
    } finally {
      setActionBusy(false);
    }
  };

  const assignedIds = new Set(assignedMentors.map((m) => m.id));
  const unassignedMentors = allMentors.filter((m) => !assignedIds.has(m.id));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            to="/admin/batches"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Batches</span>
          </Link>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            {readiness
              ? `${readiness.batch.code} — ${readiness.batch.name}`
              : "Batch Details"}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start">
          {batchId && (
            <Link
              to={`/admin/bulk-import?batchId=${batchId}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-sm font-semibold text-white shadow-2xs hover:bg-[#1E40AF]"
            >
              <UserPlus className="h-4 w-4" />
              <span>Add Student</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-2xs hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Detail Tabs */}
      <div className="border-b border-slate-200">
        <nav className="-mb-px flex gap-6">
          <button
            type="button"
            onClick={() => setActiveTab("STUDENTS")}
            className={`inline-flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold transition-colors ${
              activeTab === "STUDENTS"
                ? "border-[#1D4ED8] text-[#1D4ED8]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <Users className="h-4 w-4" />
            <span>
              Students & Readiness ({readiness?.students.length ?? 0})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("MENTORS")}
            className={`inline-flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold transition-colors ${
              activeTab === "MENTORS"
                ? "border-[#1D4ED8] text-[#1D4ED8]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Assigned Mentors ({assignedMentors.length})</span>
          </button>
        </nav>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading batch details...
        </div>
      ) : activeTab === "STUDENTS" ? (
        readiness && (
          <BatchReadinessView
            data={readiness}
            viewerRole="ADMIN"
            onToggleStatus={(student) => void handleToggleStudentStatus(student)}
            actionBusy={actionBusy}
          />
        )
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Assigned Mentors
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Mentors assigned here can view this batch&apos;s setup progress
                and student resumes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedMentorId}
                onChange={(e) => setSelectedMentorId(e.target.value)}
                disabled={unassignedMentors.length === 0 || actionBusy}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-[#1D4ED8] focus:outline-none"
              >
                {unassignedMentors.length === 0 ? (
                  <option value="">All active mentors assigned</option>
                ) : (
                  unassignedMentors.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.email})
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                disabled={!selectedMentorId || actionBusy}
                onClick={() => void handleAssignMentor()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Add Mentor</span>
              </button>
            </div>
          </div>

          <div className="mt-5 divide-y divide-slate-200 rounded-lg border border-slate-200">
            {assignedMentors.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No mentors assigned to this batch yet.
              </div>
            ) : (
              assignedMentors.map((mentor) => (
                <div
                  key={mentor.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {mentor.fullName}
                    </div>
                    <div className="text-slate-500">{mentor.email}</div>
                  </div>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleRemoveMentor(mentor.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <UserMinus className="h-3.5 w-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
