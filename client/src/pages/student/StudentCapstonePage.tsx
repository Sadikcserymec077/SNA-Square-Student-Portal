import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import {
  Calendar,
  CheckCircle2,
  Circle,
  ExternalLink,
  GitBranch,
  Mic,
  Users,
  Video,
} from "lucide-react";
import {
  bookStudentVivaSlotRequest,
  getStudentSquadRequest,
  getStudentVivaSlotsRequest,
  toggleStudentSquadMilestoneRequest,
} from "../../api/wave3";
import { useLiveSyncRefresh } from "../../context/LiveSyncContext";
import {
  StudentOpenVivaSlot,
  StudentSquadData,
  StudentVivaSlotBooking,
} from "../../types/auth";
import { formatIstDateTime } from "../../utils/videoEmbed";

export function StudentCapstonePage() {
  const [myBooking, setMyBooking] = useState<StudentVivaSlotBooking | null>(
    null
  );
  const [openSlots, setOpenSlots] = useState<StudentOpenVivaSlot[]>([]);
  const [squad, setSquad] = useState<StudentSquadData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const [vivaRes, squadRes] = await Promise.all([
        getStudentVivaSlotsRequest(),
        getStudentSquadRequest(),
      ]);
      setMyBooking(vivaRes.myBooking);
      setOpenSlots(vivaRes.openSlots);
      setSquad(squadRes);
    } catch {
      setError("Unable to load viva slots and squad workspace.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  useLiveSyncRefresh(["capstone"], () => loadAll(true));

  const handleBookSlot = async (slotId: string) => {
    setBusy(true);
    setError(null);
    try {
      await bookStudentVivaSlotRequest(slotId);
      await loadAll();
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.error || "Unable to book this viva slot."
        );
      } else {
        setError("Unable to book this viva slot.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMilestone = async (milestoneId: string, done: boolean) => {
    if (!squad) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await toggleStudentSquadMilestoneRequest(
        milestoneId,
        done
      );
      setSquad((prev) =>
        prev ? { ...prev, sprintMilestones: updated } : prev
      );
    } catch {
      setError("Unable to update sprint milestone.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Viva & Project Squad
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Book your technical viva slot and collaborate with your capstone
          project squad.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Technical Viva Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-[#1D4ED8]">
                <Mic className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Technical Viva
                </h2>
                <p className="text-xs text-slate-500">
                  15-minute 1:1 architecture & code review session
                </p>
              </div>
            </div>

            {myBooking ? (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-blue-800">
                      {myBooking.status === "COMPLETED"
                        ? "Viva Completed"
                        : "Confirmed Slot"}
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                      {myBooking.durationMinutes} mins
                    </span>
                  </div>
                  <div className="mt-1.5 text-sm font-bold text-slate-900">
                    {formatIstDateTime(myBooking.startsAt)}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-600">
                    Mentor: {myBooking.mentorName}
                  </div>

                  {myBooking.status === "BOOKED" && (
                    <a
                      href={myBooking.meetingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                    >
                      <Video className="h-4 w-4" />
                      <span>Join Viva Meeting</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>

                {myBooking.status === "COMPLETED" && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs">
                    <div className="font-bold text-emerald-900">
                      Score: {myBooking.score ?? 0} / 100
                    </div>
                    {myBooking.feedback && (
                      <p className="mt-1 text-emerald-800">
                        {myBooking.feedback}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Available Mentor Slots (IST)
                </div>
                {openSlots.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No open viva slots available right now. Check back soon!
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {openSlots.map((slot) => (
                      <div
                        key={slot.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                            <Calendar className="h-3.5 w-3.5 text-[#1D4ED8]" />
                            <span>{formatIstDateTime(slot.startsAt)}</span>
                          </div>
                          <div className="mt-0.5 text-slate-600">
                            Mentor: {slot.mentorName} ({slot.durationMinutes}{" "}
                            mins)
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleBookSlot(slot.id)}
                          className="shrink-0 rounded-lg bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                        >
                          Book Slot
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Project Squad Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {squad ? squad.name : "Live Project Squad"}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {squad ? squad.projectTitle : "Team collaboration workspace"}
                  </p>
                </div>
              </div>

              {squad?.githubRepoUrl && (
                <a
                  href={squad.githubRepoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <GitBranch className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  <span>Squad Repo</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>

            {!squad ? (
              <p className="mt-4 text-xs text-slate-500">
                You have not been assigned to a project squad yet.
              </p>
            ) : (
              <div className="mt-4 space-y-5">
                {squad.mentorNotes && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                    <span className="font-semibold text-slate-900">
                      Mentor Guidance:{" "}
                    </span>
                    {squad.mentorNotes}
                  </div>
                )}

                <div>
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Teammates
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {squad.members.map((m, idx) => (
                      <div
                        key={`${m.internId}-${idx}`}
                        className="rounded-lg border border-slate-200 p-3 text-xs"
                      >
                        <div className="font-semibold text-slate-900">
                          {m.fullName}
                        </div>
                        <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500">
                          <span className="font-mono text-blue-700">
                            {m.internId || "—"}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700">
                            {m.squadRole.replace("_", " ")}
                          </span>
                        </div>
                        {m.githubUsername && (
                          <a
                            href={`https://github.com/${encodeURIComponent(m.githubUsername)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-[#1D4ED8] hover:underline"
                          >
                            @{m.githubUsername}
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {squad.sprintMilestones.length > 0 && (
                  <div>
                    <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Sprint Milestones
                    </div>
                    <div className="space-y-2">
                      {squad.sprintMilestones.map((ms) => (
                        <button
                          key={ms.id}
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleToggleMilestone(ms.id, !ms.done)
                          }
                          className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                            ms.done
                              ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {ms.done ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <Circle className="h-4 w-4 shrink-0 text-slate-300" />
                          )}
                          <span className={ms.done ? "line-through" : ""}>
                            {ms.title}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
