import { useCallback, useEffect, useState } from "react";
import { Award, CheckCircle2, Download, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import { getStudentCertificateRequest } from "../../api/wave3";
import { useLiveSyncRefresh } from "../../context/LiveSyncContext";
import { StudentCertificateResponse } from "../../types/auth";
import { formatIstDateTime } from "../../utils/videoEmbed";

export function StudentCertificatePage() {
  const [data, setData] = useState<StudentCertificateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCertificate = useCallback(async () => {
    try {
      const res = await getStudentCertificateRequest();
      setData(res);
    } catch {
      setError("Unable to load certificate status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCertificate();
  }, [loadCertificate]);

  useLiveSyncRefresh(
    ["capstone", "attendance", "assignments"],
    loadCertificate
  );

  const apiBase = import.meta.env.VITE_API_BASE_URL || "/api";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Certificate & Transcript
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Track your final weighted standing and download your verified
          internship certificate once issued.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* 4-Pillar Weighted Progress */}
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Weighted Score Breakdown
                </h2>
                <p className="text-xs text-slate-500">
                  Graduation target: at least 80% attendance and 70% weighted
                  score
                </p>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-[#1D4ED8]">
                  {data.breakdown.finalWeightedScore.toFixed(1)}%
                </div>
                <div className="text-xs font-semibold text-slate-600">
                  Standing: {data.breakdown.gradeLabel}
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2 text-xs">
              {[
                {
                  label: "Attendance (20% weight)",
                  pct: data.breakdown.attendancePercent,
                  color: "bg-emerald-600",
                },
                {
                  label: "Assignments & Projects (30% weight)",
                  pct: data.breakdown.assignmentPercent,
                  color: "bg-[#1D4ED8]",
                },
                {
                  label: "Practical Tests (20% weight)",
                  pct: data.breakdown.practicalTestPercent,
                  color: "bg-sky-600",
                },
                {
                  label: "Technical Viva (30% weight)",
                  pct: data.breakdown.vivaPercent,
                  color: "bg-[#0D9488]",
                },
              ].map((pillar) => (
                <div key={pillar.label}>
                  <div className="flex justify-between font-medium text-slate-700">
                    <span>{pillar.label}</span>
                    <span className="font-semibold text-slate-900">
                      {pillar.pct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${pillar.color}`}
                      style={{ width: `${Math.min(100, pillar.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Certificate Status Card */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            {data.certificate && !data.certificate.revokedAt ? (
              <>
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Certificate Issued</span>
                  </div>
                  <div className="font-mono text-sm font-bold text-blue-700">
                    {data.certificate.credentialId}
                  </div>
                  <div className="text-xs text-slate-600">
                    Issued {formatIstDateTime(data.certificate.issuedAt)}
                  </div>
                  <div className="text-xs text-slate-700">
                    Grade Standing:{" "}
                    <span className="font-semibold">
                      {data.certificate.gradeLabel}
                    </span>
                  </div>
                </div>

                <div className="mt-6 space-y-2.5">
                  <a
                    href={`${apiBase}/student/certificate/download`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF]"
                  >
                    <Download className="h-4 w-4" />
                    <span>Download Certificate & Transcript (PDF)</span>
                  </a>

                  <Link
                    to={`/verify/${data.certificate.credentialId}`}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <span>Open Verification Page</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </>
            ) : (
              <div className="space-y-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                  <Award className="h-6 w-6" />
                </div>
                <h3 className="text-base font-semibold text-slate-900">
                  {data.breakdown.isEligible
                    ? "Ready for Issuance"
                    : "In Progress"}
                </h3>
                <p className="text-xs leading-relaxed text-slate-600">
                  {data.breakdown.isEligible
                    ? "You meet the graduation criteria. Your official PDF certificate will appear here once issued by the program administrator."
                    : "Complete your attendance, assignments, practical tests, and technical viva to qualify for your completion certificate."}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
