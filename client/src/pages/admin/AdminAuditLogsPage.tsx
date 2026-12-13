import { useCallback, useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { listAuditLogsRequest } from "../../api/admin";
import { AuditLogEntry } from "../../types/auth";

const ACTION_FILTERS = [
  "",
  "LOGIN_SUCCESS",
  "LOGIN_FAILED",
  "LOGIN_LOCKED_ATTEMPT",
  "ACCOUNT_LOCKED",
  "PASSWORD_CHANGED",
  "PASSWORD_CHANGE_FAILED",
  "REFRESH_TOKEN_REUSE_DETECTED",
  "LOGOUT",
  "BATCH_CREATED",
  "BULK_STUDENT_IMPORT",
  "FORBIDDEN_ROLE_ACCESS",
  "FORBIDDEN_PASSWORD_CHANGE_REQUIRED",
];

function getActionBadgeStyle(action: string): string {
  if (
    action.includes("REUSE_DETECTED") ||
    action.includes("LOCKED") ||
    action.includes("FORBIDDEN")
  ) {
    return "bg-rose-100 text-rose-800 border-rose-200";
  }
  if (action.includes("FAILED")) {
    return "bg-amber-100 text-amber-800 border-amber-200";
  }
  if (
    action.includes("SUCCESS") ||
    action.includes("CREATED") ||
    action.includes("CHANGED") ||
    action.includes("IMPORT")
  ) {
    return "bg-emerald-100 text-emerald-800 border-emerald-200";
  }
  return "bg-slate-100 text-slate-700 border-slate-200";
}

export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [actionFilter, setActionFilter] = useState("");
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listAuditLogsRequest({
        page,
        limit,
        action: actionFilter || undefined,
      });
      setLogs(res.logs);
      setTotal(res.pagination.total);
      setTotalPages(res.pagination.totalPages);
    } catch {
      setError("Failed to load activity logs.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, actionFilter]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Activity Logs
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track recent sign-ins, batch updates, and account activity across
            the portal.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadLogs()}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Refresh</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="mr-2 text-xs font-medium text-slate-600">
              Action Filter
            </label>
            <select
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-[#1D4ED8] focus:outline-none"
            >
              {ACTION_FILTERS.map((act) => (
                <option key={act || "ALL"} value={act}>
                  {act || "All Actions"}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mr-2 text-xs font-medium text-slate-600">
              Rows per page
            </label>
            <select
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-[#1D4ED8] focus:outline-none"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50 (max)</option>
            </select>
          </div>
        </div>

        <div className="text-xs text-slate-500">
          Total events: <span className="font-semibold">{total}</span>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading activity logs...
          </div>
        ) : error ? (
          <div className="p-6 text-sm text-rose-600">{error}</div>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-10 text-center text-sm text-slate-500">
            <ShieldAlert className="mb-2 h-6 w-6 text-slate-400" />
            <span>No activity logs match the selected filter.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">IP Address</th>
                  <th className="px-4 py-3">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {logs.map((log) => (
                  <tr key={log.id} className="align-top hover:bg-slate-50/70">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold ${getActionBadgeStyle(log.action)}`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {log.actor ? (
                        <div>
                          <div className="font-medium text-slate-900">
                            {log.actor.fullName}
                          </div>
                          <div className="text-slate-500">
                            {log.actor.email} ({log.actorRole})
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-500">
                          {log.actorRole || "SYSTEM"}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {log.targetType ? (
                        <div>
                          <span className="font-medium">{log.targetType}</span>
                          {log.targetId && (
                            <div className="max-w-[160px] truncate font-mono text-[11px] text-slate-500">
                              {log.targetId}
                            </div>
                          )}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">
                      {log.ipAddress || "—"}
                    </td>
                    <td className="px-4 py-3">
                      {log.metadata ? (
                        <pre className="max-w-xs overflow-x-auto rounded bg-slate-50 p-1.5 font-mono text-[11px] text-slate-700">
                          {JSON.stringify(log.metadata)}
                        </pre>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3">
          <div className="text-xs text-slate-600">
            Page <span className="font-semibold">{page}</span> of{" "}
            <span className="font-semibold">{totalPages}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
