import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import {
  getBatchReadinessRequest,
  listStaffBatchesRequest,
} from "../../api/staff";
import { BatchReadinessView } from "../../components/BatchReadinessView";
import { useLiveSyncRefresh } from "../../context/LiveSyncContext";
import { Batch, BatchReadinessResponse } from "../../types/auth";

export function MentorReadinessPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [readiness, setReadiness] = useState<BatchReadinessResponse | null>(
    null
  );
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [loadingReadiness, setLoadingReadiness] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listStaffBatchesRequest()
      .then((data) => {
        setBatches(data);
        if (data.length > 0) {
          setSelectedBatchId(data[0].id);
        }
      })
      .catch(() => {
        setError("Unable to load your assigned batches.");
      })
      .finally(() => setLoadingBatches(false));
  }, []);

  const loadReadiness = useCallback(
    async (batchId: string, silent = false) => {
      if (!batchId) return;
      if (!silent) {
        setLoadingReadiness(true);
      }
      setError(null);
      try {
        const data = await getBatchReadinessRequest(batchId);
        setReadiness(data);
      } catch {
        setError("Unable to load readiness details for this batch.");
      } finally {
        setLoadingReadiness(false);
      }
    },
    []
  );

  useEffect(() => {
    if (selectedBatchId) {
      void loadReadiness(selectedBatchId, false);
    }
  }, [selectedBatchId, loadReadiness]);

  useLiveSyncRefresh(["checklist", "batches"], () => {
    if (selectedBatchId) {
      return loadReadiness(selectedBatchId, true);
    }
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Batch Readiness
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track setup progress, help interns resolve blockers, and review
            resumes for your assigned batches.
          </p>
        </div>

        {selectedBatchId && (
          <button
            type="button"
            onClick={() => void loadReadiness(selectedBatchId)}
            className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Refresh</span>
          </button>
        )}
      </div>

      {loadingBatches ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading assigned batches...
        </div>
      ) : batches.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          You have not been assigned to any batches yet.
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <label className="mr-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Assigned Batch
            </label>
            <select
              value={selectedBatchId}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-[#1D4ED8] focus:outline-none"
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name} ({b.studentCount ?? 0} students)
                </option>
              ))}
            </select>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          {loadingReadiness ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Loading student readiness...
            </div>
          ) : (
            readiness && (
              <BatchReadinessView data={readiness} viewerRole="MENTOR" />
            )
          )}
        </>
      )}
    </div>
  );
}
