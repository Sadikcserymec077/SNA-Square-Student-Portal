import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  MailCheck,
  Upload,
  UserPlus,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import {
  bulkImportStudentsJsonRequest,
  BulkImportStudentRow,
  listBatchesRequest,
} from "../../api/admin";
import { Batch, BulkImportResponse, CreatedStudentCredential } from "../../types/auth";

interface ParsedPreviewRow {
  rowNumber: number;
  fullName: string;
  email: string;
  batchId: string;
  error: string | null;
}

const ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function parseCsvText(
  text: string,
  fallbackBatchId: string
): { rows: ParsedPreviewRow[]; headerError: string | null } {
  const cleaned = text.replace(/^\uFEFF/, "").trim();
  if (!cleaned) {
    return { rows: [], headerError: "CSV content is empty." };
  }

  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      rows: [],
      headerError: "CSV must include a header row and at least one student row.",
    };
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const nameIdx = headers.indexOf("fullname");
  const emailIdx = headers.indexOf("email");
  const batchIdx = headers.indexOf("batchid");

  if (nameIdx === -1 || emailIdx === -1) {
    return {
      rows: [],
      headerError:
        'Missing required headers. Expected "fullName,email,batchId" (batchId optional when a default batch is selected).',
    };
  }

  const rows: ParsedPreviewRow[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const fullName = cols[nameIdx] || "";
    const email = (cols[emailIdx] || "").toLowerCase();
    const batchId =
      (batchIdx !== -1 ? cols[batchIdx] : "") || fallbackBatchId || "";

    let error: string | null = null;
    if (fullName.length < 2) {
      error = "Full name must be at least 2 characters";
    } else if (!EMAIL_REGEX.test(email)) {
      error = "Invalid email format";
    } else if (!ID_PATTERN.test(batchId)) {
      error = "Select a valid target batch";
    }

    rows.push({
      rowNumber: i + 1,
      fullName,
      email,
      batchId,
      error,
    });
  }

  return { rows, headerError: null };
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function AdminBulkImportPage() {
  const [searchParams] = useSearchParams();
  const initialBatchParam = searchParams.get("batchId") ?? "";

  const [batches, setBatches] = useState<Batch[]>([]);
  const [defaultBatchId, setDefaultBatchId] = useState("");

  // Single student form state
  const [singleFullName, setSingleFullName] = useState("");
  const [singleEmail, setSingleEmail] = useState("");
  const [singleBatchId, setSingleBatchId] = useState("");
  const [singleSubmitting, setSingleSubmitting] = useState(false);

  // CSV bulk upload state
  const [rawCsv, setRawCsv] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<BulkImportResponse | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    listBatchesRequest()
      .then((data) => {
        setBatches(data);
        const preferred =
          initialBatchParam && data.some((b) => b.id === initialBatchParam)
            ? initialBatchParam
            : (data[0]?.id ?? "");
        setDefaultBatchId(preferred);
        setSingleBatchId(preferred);
      })
      .catch(() => {
        setBatches([]);
      });
  }, [initialBatchParam]);

  const parsed = useMemo(() => {
    if (!rawCsv.trim()) {
      return { rows: [], headerError: null };
    }
    return parseCsvText(rawCsv, defaultBatchId);
  }, [rawCsv, defaultBatchId]);

  const validRows: BulkImportStudentRow[] = useMemo(
    () =>
      parsed.rows
        .filter((r) => r.error === null)
        .map((r) => ({
          fullName: r.fullName,
          email: r.email,
          batchId: r.batchId,
        })),
    [parsed.rows]
  );

  const invalidCount = parsed.rows.filter((r) => r.error !== null).length;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setResult(null);
    setSubmitError(null);
    const content = await file.text();
    setRawCsv(content);
  };

  const handleDownloadSample = () => {
    const sampleBatch = defaultBatchId || "BATCH-ID";
    const sample = [
      "fullName,email,batchId",
      `Aarav Sharma,aarav.sharma@example.com,${sampleBatch}`,
      `Priya Nair,priya.nair@example.com,${sampleBatch}`,
    ].join("\n");

    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "student-import-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCredentials = () => {
    if (!result || result.created.length === 0) return;
    const header = "internId,fullName,email,batchId,temporaryPassword";
    const lines = result.created.map((c) =>
      [
        escapeCsvCell(c.internId),
        escapeCsvCell(c.fullName),
        escapeCsvCell(c.email),
        escapeCsvCell(c.batchId),
        escapeCsvCell(c.temporaryPassword),
      ].join(",")
    );
    const csvContent = [header, ...lines].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `intern-credentials-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyCredential = async (item: CreatedStudentCredential) => {
    const text = [
      `Name: ${item.fullName}`,
      `Intern ID: ${item.internId}`,
      `Email: ${item.email}`,
      `Temporary Password: ${item.temporaryPassword}`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === item.id ? null : prev));
      }, 2000);
    } catch {
      // Clipboard blocked in non-HTTPS context
    }
  };

  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleBatchId) {
      setSubmitError("Please select a batch.");
      return;
    }
    setSingleSubmitting(true);
    setSubmitError(null);
    setResult(null);

    try {
      const response = await bulkImportStudentsJsonRequest([
        {
          fullName: singleFullName.trim(),
          email: singleEmail.trim().toLowerCase(),
          batchId: singleBatchId,
        },
      ]);
      setResult(response);
      if (response.created.length > 0) {
        setSingleFullName("");
        setSingleEmail("");
      }
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setSubmitError(
          err.response?.data?.error || "Unable to create student account."
        );
      } else {
        setSubmitError("Unable to create student account.");
      }
    } finally {
      setSingleSubmitting(false);
    }
  };

  const handleBulkSubmit = async () => {
    if (validRows.length === 0 || invalidCount > 0) return;
    setSubmitting(true);
    setSubmitError(null);
    setResult(null);

    try {
      const response = await bulkImportStudentsJsonRequest(validRows);
      setResult(response);
      setRawCsv("");
      setFileName(null);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setSubmitError(
          err.response?.data?.error || "Import failed. Check your CSV rows."
        );
      } else {
        setSubmitError("Import failed.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Add & Import Students
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Enroll an individual intern or import a cohort CSV with automatic
            welcome emails.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadSample}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-2xs hover:bg-slate-50"
        >
          <Download className="h-4 w-4 text-slate-500" />
          <span>CSV Template</span>
        </button>
      </div>

      {submitError && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Add Single Student */}
        <motion.form
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28 }}
          onSubmit={handleSingleSubmit}
          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6 xl:col-span-5"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-[#1D4ED8]">
                <UserPlus className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  Add Single Student
                </h2>
                <p className="text-xs text-slate-500">
                  Creates account and sends login details immediately
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={singleFullName}
                onChange={(e) => setSingleFullName(e.target.value)}
                placeholder="Aarav Sharma"
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Email Address
              </label>
              <input
                type="email"
                required
                value={singleEmail}
                onChange={(e) => setSingleEmail(e.target.value)}
                placeholder="aarav.sharma@example.com"
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Target Batch
              </label>
              <select
                required
                value={singleBatchId}
                onChange={(e) => setSingleBatchId(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
              >
                <option value="">-- Select a batch --</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={singleSubmitting || !singleBatchId}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white shadow-2xs transition-colors hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <UserPlus className="h-4 w-4" />
            <span>
              {singleSubmitting ? "Creating Account..." : "Create & Send Invite"}
            </span>
          </button>
        </motion.form>

        {/* Bulk CSV Upload */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.05 }}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6 xl:col-span-7"
        >
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-[#0D9488]">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                Bulk CSV Import
              </h2>
              <p className="text-xs text-slate-500">
                Upload or paste multiple student rows at once
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Default Target Batch
              </label>
              <select
                value={defaultBatchId}
                onChange={(e) => setDefaultBatchId(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
              >
                <option value="">-- Select a batch --</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Upload CSV File
              </label>
              <label className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:border-[#1D4ED8] hover:bg-blue-50/40">
                <Upload className="h-4 w-4 text-[#1D4ED8]" />
                <span className="truncate">
                  {fileName ? fileName : "Choose .csv file"}
                </span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="mt-4">
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              CSV Content (headers: fullName,email,batchId)
            </label>
            <textarea
              rows={5}
              value={rawCsv}
              onChange={(e) => {
                setRawCsv(e.target.value);
                setResult(null);
              }}
              placeholder={`fullName,email,batchId\nJane Doe,jane.doe@example.com,${defaultBatchId || "BATCH-ID"}`}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 p-3 font-mono text-xs text-slate-800 focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
          </div>

          {parsed.headerError && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{parsed.headerError}</span>
            </div>
          )}

          {parsed.rows.length > 0 && (
            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Preview ({parsed.rows.length} rows, {invalidCount} invalid)
                </h3>
                <button
                  type="button"
                  disabled={
                    submitting || validRows.length === 0 || invalidCount > 0
                  }
                  onClick={handleBulkSubmit}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white shadow-2xs hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>
                    {submitting
                      ? "Importing..."
                      : `Import ${validRows.length} Student(s)`}
                  </span>
                </button>
              </div>

              <div className="max-h-60 overflow-auto rounded-lg border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Full Name</th>
                      <th className="px-3 py-2">Email</th>
                      <th className="px-3 py-2">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {parsed.rows.map((row) => (
                      <tr
                        key={row.rowNumber}
                        className={row.error ? "bg-rose-50/50" : ""}
                      >
                        <td className="px-3 py-2 text-slate-500">
                          {row.rowNumber}
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {row.fullName || "—"}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          {row.email || "—"}
                        </td>
                        <td className="px-3 py-2">
                          {row.error ? (
                            <span className="font-medium text-rose-700">
                              {row.error}
                            </span>
                          ) : (
                            <span className="font-medium text-emerald-700">
                              Ready
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </motion.div>
      </div>

      {result && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="space-y-4 rounded-xl border border-emerald-200 bg-white p-5 shadow-2xs sm:p-6"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  Enrollment Complete: {result.created.length} created,{" "}
                  {result.skipped.length} skipped
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-amber-700">
                    Temporary passwords are shown once. Save or copy them now.
                  </span>
                  {result.created.length > 0 && result.emailStatus && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-medium ${
                        result.emailStatus.status === "QUEUED"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-slate-200 bg-slate-100 text-slate-700"
                      }`}
                    >
                      <MailCheck className="h-3.5 w-3.5" />
                      {result.emailStatus.status === "QUEUED"
                        ? `Welcome email queued (${result.emailStatus.queuedCount})`
                        : "Welcome email logged (email service inactive)"}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {result.created.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadCredentials}
                className="inline-flex items-center gap-2 self-start rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-2xs hover:bg-emerald-700"
              >
                <Download className="h-4 w-4" />
                <span>Download CSV</span>
              </button>
            )}
          </div>

          {result.created.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Intern ID</th>
                    <th className="px-4 py-2.5">Full Name</th>
                    <th className="px-4 py-2.5">Email</th>
                    <th className="px-4 py-2.5">Temporary Password</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {result.created.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-2.5 font-mono font-semibold text-[#1D4ED8]">
                        {item.internId}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {item.fullName}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">
                        {item.email}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-900">
                        {item.temporaryPassword}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => void handleCopyCredential(item)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {copiedId === item.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              <span className="text-emerald-700">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5 text-slate-500" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {result.skipped.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-900">
                Skipped Rows ({result.skipped.length})
              </h3>
              <ul className="mt-2 space-y-1 text-xs text-amber-800">
                {result.skipped.map((s, idx) => (
                  <li key={`${s.email}-${idx}`}>
                    <span className="font-medium">{s.email}</span> ({s.fullName}
                    ) — {s.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}
