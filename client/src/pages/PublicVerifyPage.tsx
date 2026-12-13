import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Award, CheckCircle2, ShieldAlert } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { verifyPublicCredentialRequest } from "../api/wave3";
import { PublicVerifiedCredential } from "../types/auth";
import { formatIstDateTime } from "../utils/videoEmbed";

export function PublicVerifyPage() {
  const { credentialId } = useParams<{ credentialId: string }>();
  const [credential, setCredential] =
    useState<PublicVerifiedCredential | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!credentialId) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    verifyPublicCredentialRequest(credentialId)
      .then((res) => setCredential(res))
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [credentialId]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm"
      >
        <Link
          to="/"
          className="mb-5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#1D4ED8]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Home</span>
        </Link>

        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-white">
            <Award className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-[#0D9488]">
              SNA Square Internship Program
            </div>
            <h1 className="font-display text-lg font-bold text-[#0F172A]">
              Credential Verification
            </h1>
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">
            Checking credential record...
          </div>
        ) : notFound || !credential ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-center">
            <ShieldAlert className="mx-auto h-8 w-8 text-rose-600" />
            <h2 className="mt-2 text-base font-bold text-rose-900">
              Credential Not Found
            </h2>
            <p className="mt-1 text-xs text-rose-700">
              We could not find an active certificate matching{" "}
              <span className="font-mono font-semibold">{credentialId}</span>.
            </p>
          </div>
        ) : !credential.isValid ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-center">
            <ShieldAlert className="mx-auto h-8 w-8 text-amber-600" />
            <h2 className="mt-2 text-base font-bold text-amber-900">
              Credential Revoked
            </h2>
            <p className="mt-1 text-xs text-amber-800">
              Credential{" "}
              <span className="font-mono font-semibold">
                {credential.credentialId}
              </span>{" "}
              is no longer active.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <div className="text-sm font-bold">Verified Credential</div>
                <div className="font-mono text-xs">
                  {credential.credentialId}
                </div>
              </div>
            </div>

            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Recipient</dt>
                <dd className="text-right font-semibold text-slate-900">
                  {credential.studentName}
                </dd>
              </div>
              {credential.internId && (
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-slate-500">Intern ID</dt>
                  <dd className="font-mono font-semibold text-[#1D4ED8]">
                    {credential.internId}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Program Cohort</dt>
                <dd className="text-right font-medium text-slate-900">
                  {credential.batchName}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Cohort Dates</dt>
                <dd className="text-right text-slate-700">
                  {new Date(credential.startDate).toLocaleDateString()} —{" "}
                  {new Date(credential.endDate).toLocaleDateString()}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Standing</dt>
                <dd className="font-semibold text-emerald-700">
                  {credential.gradeLabel}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Issued On</dt>
                <dd className="text-right text-slate-700">
                  {formatIstDateTime(credential.issuedAt)}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </motion.div>
    </div>
  );
}
