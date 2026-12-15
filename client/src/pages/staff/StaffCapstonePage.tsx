import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import {
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  ExternalLink,
  Mic,
  Plus,
  Save,
  Users,
  X,
} from "lucide-react";
import { listBatchStudentsRequest } from "../../api/admin";
import { listStaffBatchesRequest } from "../../api/staff";
import {
  createPracticalTestRequest,
  createStaffSquadRequest,
  createVivaSlotRequest,
  evaluateVivaSlotRequest,
  getPracticalTestScoresRequest,
  listStaffPracticalTestsRequest,
  listStaffSquadsRequest,
  listStaffVivaSlotsRequest,
  savePracticalTestScoresRequest,
  updateStaffSquadRequest,
} from "../../api/wave3";
import { useAuth } from "../../context/AuthContext";
import { useLiveSyncRefresh } from "../../context/LiveSyncContext";
import {
  Batch,
  BatchStudentRosterItem,
  PracticalTestScoreRow,
  SquadMilestone,
  SquadRole,
  StaffPracticalTestItem,
  StaffSquadItem,
  StaffVivaSlotItem,
} from "../../types/auth";
import {
  formatIstDateTime,
  istDatetimeLocalToIso,
  toIstDatetimeLocalValue,
} from "../../utils/videoEmbed";

type CapstoneTab = "PRACTICAL" | "VIVA" | "SQUADS";

export function StaffCapstonePage() {
  const { user } = useAuth();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [activeTab, setActiveTab] = useState<CapstoneTab>("PRACTICAL");

  const [tests, setTests] = useState<StaffPracticalTestItem[]>([]);
  const [vivaSlots, setVivaSlots] = useState<StaffVivaSlotItem[]>([]);
  const [squads, setSquads] = useState<StaffSquadItem[]>([]);
  const [batchStudents, setBatchStudents] = useState<BatchStudentRosterItem[]>(
    []
  );

  const [loadingBatches, setLoadingBatches] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Practical Test create form
  const todayIst = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  const [testWeek, setTestWeek] = useState("1");
  const [testTitle, setTestTitle] = useState("");
  const [testMaxMarks, setTestMaxMarks] = useState("100");
  const [testDate, setTestDate] = useState(todayIst);
  const [testPublished, setTestPublished] = useState(true);

  // Practical Test Score Entry Modal
  const [scoringTest, setScoringTest] =
    useState<StaffPracticalTestItem | null>(null);
  const [scoreRows, setScoreRows] = useState<PracticalTestScoreRow[]>([]);
  const [draftMarks, setDraftMarks] = useState<Record<string, string>>({});
  const [draftRemarks, setDraftRemarks] = useState<Record<string, string>>({});

  // Viva Slot form
  const [vivaStartsIst, setVivaStartsIst] = useState(() =>
    toIstDatetimeLocalValue()
  );
  const [vivaDuration, setVivaDuration] = useState("15");
  const [vivaMeetingUrl, setVivaMeetingUrl] = useState("");

  // Evaluate Viva Modal
  const [evalSlot, setEvalSlot] = useState<StaffVivaSlotItem | null>(null);
  const [evalScore, setEvalScore] = useState("85");
  const [evalFeedback, setEvalFeedback] = useState("");

  // Squad Modal
  const [squadModalOpen, setSquadModalOpen] = useState(false);
  const [editingSquad, setEditingSquad] = useState<StaffSquadItem | null>(null);
  const [squadName, setSquadName] = useState("");
  const [squadProject, setSquadProject] = useState("");
  const [squadRepoUrl, setSquadRepoUrl] = useState("");
  const [squadNotes, setSquadNotes] = useState("");
  const [squadMilestones, setSquadMilestones] = useState<SquadMilestone[]>([]);
  const [squadMembers, setSquadMembers] = useState<
    Array<{ studentId: string; squadRole: SquadRole }>
  >([]);

  useEffect(() => {
    listStaffBatchesRequest()
      .then((data) => {
        setBatches(data);
        if (data.length > 0) setSelectedBatchId(data[0].id);
      })
      .catch(() => setError("Unable to load batches."))
      .finally(() => setLoadingBatches(false));
  }, []);

  const loadData = useCallback(
    async (batchId: string, silent = false) => {
      if (!batchId) return;
      if (!silent) {
        setLoadingData(true);
      }
      setError(null);
      try {
        const [testsRes, slotsRes, squadsRes] = await Promise.all([
          listStaffPracticalTestsRequest(batchId),
          listStaffVivaSlotsRequest(batchId),
          listStaffSquadsRequest(batchId),
        ]);
        setTests(testsRes);
        setVivaSlots(slotsRes);
        setSquads(squadsRes);

        if (user?.role === "ADMIN") {
          const rosterRes = await listBatchStudentsRequest(batchId, 1, 50);
          setBatchStudents(rosterRes.students);
        } else {
          // For mentors, derive student list from first practical test or readiness if needed
          if (testsRes.length > 0) {
            const firstTestScores = await getPracticalTestScoresRequest(
              testsRes[0].id
            );
            setBatchStudents(
              firstTestScores.students.map((s) => ({
                id: s.studentId,
                internId: s.internId,
                fullName: s.fullName,
                email: "",
                isActive: true,
                mustChangePassword: false,
                createdAt: "",
                onboardingCompleted: true,
                githubUsername: null,
                primaryOs: null,
              }))
            );
          }
        }
      } catch {
        setError("Unable to load capstone & evaluation data.");
      } finally {
        setLoadingData(false);
      }
    },
    [user?.role]
  );

  useEffect(() => {
    if (selectedBatchId) {
      void loadData(selectedBatchId, false);
    }
  }, [selectedBatchId, loadData]);

  useLiveSyncRefresh(["capstone", "batches"], () => {
    if (selectedBatchId) {
      return loadData(selectedBatchId, true);
    }
  });

  const handleCreateTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId) return;
    setBusy(true);
    setError(null);
    try {
      await createPracticalTestRequest(selectedBatchId, {
        weekNumber: Number(testWeek),
        title: testTitle.trim(),
        maxMarks: Number(testMaxMarks) || 100,
        scheduledDate: testDate,
        isPublished: testPublished,
      });
      setTestTitle("");
      await loadData(selectedBatchId);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.error || "Unable to create test.");
      } else {
        setError("Unable to create test.");
      }
    } finally {
      setBusy(false);
    }
  };

  const openScoreModal = async (test: StaffPracticalTestItem) => {
    setBusy(true);
    setError(null);
    try {
      const data = await getPracticalTestScoresRequest(test.id);
      setScoringTest(data.test);
      setScoreRows(data.students);
      const m: Record<string, string> = {};
      const r: Record<string, string> = {};
      for (const s of data.students) {
        if (s.marksObtained !== null) m[s.studentId] = String(s.marksObtained);
        if (s.remarks) r[s.studentId] = s.remarks;
      }
      setDraftMarks(m);
      setDraftRemarks(r);
    } catch {
      setError("Unable to load student score sheet.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveScores = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scoringTest) return;
    const payload = scoreRows
      .filter(
        (s) =>
          draftMarks[s.studentId] !== undefined &&
          draftMarks[s.studentId].trim() !== ""
      )
      .map((s) => ({
        studentId: s.studentId,
        marksObtained: Number(draftMarks[s.studentId]),
        remarks: draftRemarks[s.studentId]?.trim() || null,
      }));

    if (payload.length === 0) {
      setScoringTest(null);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await savePracticalTestScoresRequest(scoringTest.id, payload);
      setScoringTest(null);
      await loadData(selectedBatchId);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.error || "Unable to save scores.");
      } else {
        setError("Unable to save scores.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreateVivaSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId) return;
    setBusy(true);
    setError(null);
    try {
      await createVivaSlotRequest(selectedBatchId, {
        startsAt: istDatetimeLocalToIso(vivaStartsIst),
        durationMinutes: Number(vivaDuration) || 15,
        meetingUrl: vivaMeetingUrl.trim(),
      });
      setVivaMeetingUrl("");
      await loadData(selectedBatchId);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.error ||
            "Please enter a valid https:// meeting URL."
        );
      } else {
        setError("Unable to create viva slot.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEvaluateViva = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evalSlot) return;
    setBusy(true);
    setError(null);
    try {
      await evaluateVivaSlotRequest(evalSlot.id, {
        score: Number(evalScore),
        feedback: evalFeedback.trim(),
        status: "COMPLETED",
      });
      setEvalSlot(null);
      await loadData(selectedBatchId);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.error || "Unable to save evaluation.");
      } else {
        setError("Unable to save evaluation.");
      }
    } finally {
      setBusy(false);
    }
  };

  const openCreateSquad = () => {
    setEditingSquad(null);
    setSquadName("");
    setSquadProject("");
    setSquadRepoUrl("");
    setSquadNotes("");
    setSquadMilestones([
      { id: "m1", title: "Architecture & Setup", done: false },
      { id: "m2", title: "Core Feature Implementation", done: false },
    ]);
    setSquadMembers([]);
    setSquadModalOpen(true);
  };

  const openEditSquad = (sq: StaffSquadItem) => {
    setEditingSquad(sq);
    setSquadName(sq.name);
    setSquadProject(sq.projectTitle);
    setSquadRepoUrl(sq.githubRepoUrl ?? "");
    setSquadNotes(sq.mentorNotes ?? "");
    setSquadMilestones(sq.sprintMilestones ?? []);
    setSquadMembers(
      sq.members.map((m) => ({
        studentId: m.student.id,
        squadRole: m.squadRole,
      }))
    );
    setSquadModalOpen(true);
  };

  const handleSaveSquad = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId) return;
    setBusy(true);
    setError(null);

    const payload = {
      name: squadName.trim(),
      projectTitle: squadProject.trim(),
      githubRepoUrl: squadRepoUrl.trim() || null,
      mentorNotes: squadNotes.trim() || null,
      sprintMilestones: squadMilestones.filter((m) => m.title.trim()),
      members: squadMembers,
    };

    try {
      if (editingSquad) {
        await updateStaffSquadRequest(editingSquad.id, payload);
      } else {
        await createStaffSquadRequest(selectedBatchId, payload);
      }
      setSquadModalOpen(false);
      await loadData(selectedBatchId);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.error || "Unable to save squad.");
      } else {
        setError("Unable to save squad.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Capstone & Evaluations
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage weekly practical tests, technical viva schedules, and Month 3
            project squads.
          </p>
        </div>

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
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200">
        <nav className="-mb-px flex gap-6">
          <button
            type="button"
            onClick={() => setActiveTab("PRACTICAL")}
            className={`inline-flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold ${
              activeTab === "PRACTICAL"
                ? "border-[#1D4ED8] text-[#1D4ED8]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <ClipboardCheck className="h-4 w-4" />
            <span>Practical Tests ({tests.length})</span>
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
            <span>Viva Scheduler ({vivaSlots.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("SQUADS")}
            className={`inline-flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold ${
              activeTab === "SQUADS"
                ? "border-[#1D4ED8] text-[#1D4ED8]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Project Squads ({squads.length})</span>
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
      ) : activeTab === "PRACTICAL" ? (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateTest}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <h2 className="mb-4 text-base font-semibold text-slate-900">
              Create Practical Test
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Week (1–12)
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  required
                  value={testWeek}
                  onChange={(e) => setTestWeek(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-700">
                  Test Title
                </label>
                <input
                  type="text"
                  required
                  value={testTitle}
                  onChange={(e) => setTestTitle(e.target.value)}
                  placeholder="e.g. Week 2 Live React Debugging"
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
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
                  value={testMaxMarks}
                  onChange={(e) => setTestMaxMarks(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={testDate}
                  onChange={(e) => setTestDate(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={testPublished}
                  onChange={(e) => setTestPublished(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
                />
                <span>Publish immediately to students</span>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF]"
              >
                <Plus className="h-4 w-4" />
                <span>Create Test</span>
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {tests.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      Week {t.weekNumber}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        t.isPublished
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {t.isPublished ? "Published" : "Draft"}
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-slate-900">
                    {t.title}
                  </h3>
                  <div className="text-xs text-slate-500">
                    Date: {t.scheduledDate} • Max {t.maxMarks} marks •{" "}
                    {t.scoredCount} graded
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void openScoreModal(t)}
                  className="rounded-lg bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                >
                  Enter / Edit Marks
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : activeTab === "VIVA" ? (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateVivaSlot}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <h2 className="mb-4 text-base font-semibold text-slate-900">
              Create Viva Time Slot
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Start Time (IST)
                </label>
                <input
                  type="datetime-local"
                  required
                  value={vivaStartsIst}
                  onChange={(e) => setVivaStartsIst(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Duration (mins)
                </label>
                <input
                  type="number"
                  min={10}
                  max={120}
                  required
                  value={vivaDuration}
                  onChange={(e) => setVivaDuration(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Meeting Link (https://)
                </label>
                <input
                  type="url"
                  required
                  value={vivaMeetingUrl}
                  onChange={(e) => setVivaMeetingUrl(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF]"
            >
              <Plus className="h-4 w-4" />
              <span>Add Slot</span>
            </button>
          </form>

          <div className="space-y-3">
            {vivaSlots.map((slot) => (
              <div
                key={slot.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        slot.status === "COMPLETED"
                          ? "bg-emerald-100 text-emerald-800"
                          : slot.status === "BOOKED"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {slot.status}
                    </span>
                    <span className="text-sm font-semibold text-slate-900">
                      {formatIstDateTime(slot.startsAt)} ({slot.durationMinutes}{" "}
                      mins)
                    </span>
                  </div>
                  <div className="mt-1 text-slate-600">
                    Mentor: {slot.mentor.fullName}
                    {slot.student
                      ? ` • Booked by ${slot.student.fullName} (${slot.student.internId || "—"})`
                      : " • Open for booking"}
                  </div>
                  {slot.status === "COMPLETED" && (
                    <div className="mt-1 font-semibold text-emerald-700">
                      Score: {slot.score}/100 — {slot.feedback}
                    </div>
                  )}
                </div>

                {slot.student && slot.status !== "CANCELLED" && (
                  <button
                    type="button"
                    onClick={() => {
                      setEvalSlot(slot);
                      setEvalScore(String(slot.score ?? 85));
                      setEvalFeedback(slot.feedback ?? "");
                    }}
                    className="rounded-lg bg-blue-50 px-3.5 py-1.5 font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    {slot.status === "COMPLETED"
                      ? "Update Score"
                      : "Score Viva"}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* Project Squads Tab */
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openCreateSquad}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF]"
            >
              <Plus className="h-4 w-4" />
              <span>New Project Squad</span>
            </button>
          </div>

          {squads.map((sq) => (
            <div
              key={sq.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {sq.name} — {sq.projectTitle}
                  </h3>
                  {sq.githubRepoUrl && (
                    <a
                      href={sq.githubRepoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
                    >
                      <span>{sq.githubRepoUrl}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => openEditSquad(sq)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit Squad</span>
                </button>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {sq.members.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                  >
                    <span className="font-semibold text-slate-900">
                      {m.student.fullName}
                    </span>{" "}
                    <span className="font-mono text-blue-700">
                      ({m.student.internId || "—"})
                    </span>{" "}
                    <span className="text-slate-500">
                      • {m.squadRole.replace("_", " ")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Practical Test Score Modal */}
      {scoringTest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/60 p-4">
          <div className="my-8 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {scoringTest.title}
                </h3>
                <p className="text-xs text-slate-500">
                  Max Marks: {scoringTest.maxMarks}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScoringTest(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveScores} className="mt-4 space-y-4">
              <div className="max-h-96 space-y-2 overflow-y-auto">
                {scoreRows.map((row) => (
                  <div
                    key={row.studentId}
                    className="grid grid-cols-1 items-center gap-2 rounded-lg border border-slate-200 p-3 text-xs sm:grid-cols-12"
                  >
                    <div className="sm:col-span-4">
                      <div className="font-semibold text-slate-900">
                        {row.fullName}
                      </div>
                      <div className="font-mono text-blue-700">
                        {row.internId || "—"}
                      </div>
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="number"
                        min={0}
                        max={scoringTest.maxMarks}
                        placeholder="Marks"
                        value={draftMarks[row.studentId] ?? ""}
                        onChange={(e) =>
                          setDraftMarks((p) => ({
                            ...p,
                            [row.studentId]: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <input
                        type="text"
                        placeholder="Remarks (optional)"
                        value={draftRemarks[row.studentId] ?? ""}
                        onChange={(e) =>
                          setDraftRemarks((p) => ({
                            ...p,
                            [row.studentId]: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setScoringTest(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Scores</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Evaluate Viva Modal */}
      {evalSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Evaluate Viva — {evalSlot.student?.fullName}
              </h3>
              <button
                type="button"
                onClick={() => setEvalSlot(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleEvaluateViva} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Score (0–100)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={evalScore}
                  onChange={(e) => setEvalScore(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Feedback
                </label>
                <textarea
                  rows={3}
                  required
                  value={evalFeedback}
                  onChange={(e) => setEvalFeedback(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 p-3 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEvalSlot(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Save Evaluation</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Squad Create/Edit Modal */}
      {squadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/60 p-4">
          <div className="my-8 w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingSquad ? "Edit Project Squad" : "New Project Squad"}
              </h3>
              <button
                type="button"
                onClick={() => setSquadModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSquad} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Squad Name
                  </label>
                  <input
                    type="text"
                    required
                    value={squadName}
                    onChange={(e) => setSquadName(e.target.value)}
                    placeholder="Squad Beta"
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Project Title
                  </label>
                  <input
                    type="text"
                    required
                    value={squadProject}
                    onChange={(e) => setSquadProject(e.target.value)}
                    placeholder="E-Commerce QA & Load Suite"
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Shared GitHub Repo URL (Optional, https://)
                </label>
                <input
                  type="url"
                  value={squadRepoUrl}
                  onChange={(e) => setSquadRepoUrl(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Mentor Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={squadNotes}
                  onChange={(e) => setSquadNotes(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                />
              </div>

              {/* Squad Members Selector */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    Squad Members
                  </label>
                  {batchStudents.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSquadMembers((prev) => [
                          ...prev,
                          {
                            studentId: batchStudents[0].id,
                            squadRole: "FULL_STACK",
                          },
                        ])
                      }
                      className="text-xs font-semibold text-[#1D4ED8]"
                    >
                      + Add Member
                    </button>
                  )}
                </div>
                {squadMembers.map((mem, idx) => (
                  <div key={idx} className="mb-2 flex gap-2">
                    <select
                      value={mem.studentId}
                      onChange={(e) =>
                        setSquadMembers((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, studentId: e.target.value }
                              : item
                          )
                        )
                      }
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      {batchStudents.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.fullName} ({st.internId || "—"})
                        </option>
                      ))}
                    </select>
                    <select
                      value={mem.squadRole}
                      onChange={(e) =>
                        setSquadMembers((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  squadRole: e.target.value as SquadRole,
                                }
                              : item
                          )
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="FULL_STACK">Full Stack</option>
                      <option value="WEB_DEV">Web Dev</option>
                      <option value="QA_AUTOMATION">QA Automation</option>
                      <option value="PERFORMANCE">Performance</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setSquadMembers((prev) =>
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

              {/* Milestones */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    Sprint Milestones
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setSquadMilestones((prev) => [
                        ...prev,
                        { id: `m-${Date.now()}`, title: "", done: false },
                      ])
                    }
                    className="text-xs font-semibold text-[#1D4ED8]"
                  >
                    + Add Milestone
                  </button>
                </div>
                {squadMilestones.map((ms, idx) => (
                  <div key={ms.id} className="mb-2 flex gap-2">
                    <input
                      type="text"
                      placeholder="Milestone title"
                      value={ms.title}
                      onChange={(e) =>
                        setSquadMilestones((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, title: e.target.value }
                              : item
                          )
                        )
                      }
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setSquadMilestones((prev) =>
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

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSquadModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                >
                  Save Squad
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
