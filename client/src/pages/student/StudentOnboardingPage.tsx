import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  FileUp,
  Laptop,
  LogOut,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { uploadStudentDocumentRequest } from "../../api/files";
import {
  getOnboardingRequest,
  updateOnboardingRequest,
} from "../../api/student";
import { useAuth } from "../../context/AuthContext";
import { OperatingSystem } from "../../types/auth";

const GITHUB_REGEX = /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/;
const PHONE_REGEX = /^\d{10,15}$/;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export function StudentOnboardingPage() {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [collegeName, setCollegeName] = useState("");
  const [degreeBranch, setDegreeBranch] = useState("");
  const [graduationYear, setGraduationYear] = useState("2026");

  // Step 2
  const [githubUsername, setGithubUsername] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [primaryOs, setPrimaryOs] = useState<OperatingSystem>("WINDOWS");
  const [laptopSpecs, setLaptopSpecs] = useState("");

  const [hasResume, setHasResume] = useState(false);
  const [resumeOriginalName, setResumeOriginalName] = useState<string | null>(
    null
  );
  const [uploadingResume, setUploadingResume] = useState(false);

  const [hasCollegeId, setHasCollegeId] = useState(false);
  const [collegeIdOriginalName, setCollegeIdOriginalName] = useState<
    string | null
  >(null);
  const [uploadingCollegeId, setUploadingCollegeId] = useState(false);

  // Step 3
  const [ndaAccepted, setNdaAccepted] = useState(false);
  const [alreadyCompleted, setAlreadyCompleted] = useState(false);

  useEffect(() => {
    getOnboardingRequest()
      .then((profile) => {
        if (profile.phone) setPhone(profile.phone);
        if (profile.city) setCity(profile.city);
        if (profile.collegeName) setCollegeName(profile.collegeName);
        if (profile.degreeBranch) setDegreeBranch(profile.degreeBranch);
        if (profile.graduationYear)
          setGraduationYear(String(profile.graduationYear));
        if (profile.githubUsername) setGithubUsername(profile.githubUsername);
        if (profile.linkedinUrl) setLinkedinUrl(profile.linkedinUrl);
        if (profile.primaryOs) setPrimaryOs(profile.primaryOs);
        if (profile.laptopSpecs) setLaptopSpecs(profile.laptopSpecs);
        setHasResume(profile.hasResume);
        setResumeOriginalName(profile.resumeOriginalName);
        setHasCollegeId(profile.hasCollegeId);
        setCollegeIdOriginalName(profile.collegeIdOriginalName);
        if (profile.onboardingCompleted) {
          setAlreadyCompleted(true);
          setNdaAccepted(true);
        }
      })
      .catch(() => {
        setError("Unable to load your profile right now.");
      })
      .finally(() => setLoading(false));
  }, []);

  const githubValid = useMemo(
    () => GITHUB_REGEX.test(githubUsername.trim()),
    [githubUsername]
  );

  const linkedinValid = useMemo(() => {
    const u = linkedinUrl.trim();
    return (
      u.startsWith("https://www.linkedin.com/in/") ||
      u.startsWith("https://linkedin.com/in/")
    );
  }, [linkedinUrl]);

  const step1Valid = useMemo(() => {
    const yr = Number(graduationYear);
    return (
      PHONE_REGEX.test(phone.trim()) &&
      city.trim().length >= 2 &&
      collegeName.trim().length >= 2 &&
      degreeBranch.trim().length >= 2 &&
      Number.isInteger(yr) &&
      yr >= 2020 &&
      yr <= 2032
    );
  }, [phone, city, collegeName, degreeBranch, graduationYear]);

  const step2Valid = useMemo(
    () =>
      githubValid &&
      linkedinValid &&
      laptopSpecs.trim().length >= 3 &&
      hasResume &&
      hasCollegeId,
    [githubValid, linkedinValid, laptopSpecs, hasResume, hasCollegeId]
  );

  const handleUpload = async (
    docType: "resume" | "collegeId",
    file: File | undefined
  ) => {
    if (!file) return;
    setError(null);

    if (file.size > MAX_FILE_BYTES) {
      setError("File must be 5 MB or smaller.");
      return;
    }

    if (docType === "resume" && file.type && file.type !== "application/pdf") {
      setError("Please upload your Resume as a PDF file.");
      return;
    }

    if (
      docType === "collegeId" &&
      file.type &&
      !["application/pdf", "image/png", "image/jpeg"].includes(file.type)
    ) {
      setError("Please upload your College ID as a PDF, PNG, or JPEG file.");
      return;
    }

    if (docType === "resume") setUploadingResume(true);
    else setUploadingCollegeId(true);

    try {
      const res = await uploadStudentDocumentRequest(docType, file);
      if (docType === "resume") {
        setHasResume(true);
        setResumeOriginalName(res.originalName);
      } else {
        setHasCollegeId(true);
        setCollegeIdOriginalName(res.originalName);
      }
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.error ||
            "Upload failed. Please check the file format and try again."
        );
      } else {
        setError("Upload failed. Please try again.");
      }
    } finally {
      if (docType === "resume") setUploadingResume(false);
      else setUploadingCollegeId(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!step1Valid || !step2Valid || !ndaAccepted) return;

    setError(null);
    setSubmitting(true);

    try {
      await updateOnboardingRequest({
        phone: phone.trim(),
        city: city.trim(),
        collegeName: collegeName.trim(),
        degreeBranch: degreeBranch.trim(),
        graduationYear: Number(graduationYear),
        githubUsername: githubUsername.trim(),
        linkedinUrl: linkedinUrl.trim(),
        primaryOs,
        laptopSpecs: laptopSpecs.trim(),
        ndaAccepted: true,
      });

      await refreshUser();
      navigate("/student/setup", { replace: true });
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.error ||
            "Please review your details and try again."
        );
      } else {
        setError("Unable to complete setup. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#1D4ED8] border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1D4ED8] text-white shadow-xs">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                Complete Your Intern Profile
              </h1>
              <p className="text-xs text-slate-600">
                {user?.fullName} {user?.internId ? `(${user.internId})` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {alreadyCompleted && (
              <button
                type="button"
                onClick={() => navigate("/student/setup")}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Go to Setup Checklist
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Stepper */}
        <div className="mb-6 grid grid-cols-3 gap-2">
          {[
            { num: 1 as const, label: "About You", icon: UserCheck },
            {
              num: 2 as const,
              label: "Developer Profile & Documents",
              icon: Laptop,
            },
            {
              num: 3 as const,
              label: "Internship Guidelines",
              icon: ShieldCheck,
            },
          ].map((s) => {
            const Icon = s.icon;
            const active = step === s.num;
            const completed =
              (s.num === 1 && step1Valid && step > 1) ||
              (s.num === 2 && step2Valid && step > 2);
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => {
                  if (
                    s.num === 1 ||
                    (s.num === 2 && step1Valid) ||
                    (s.num === 3 && step1Valid && step2Valid)
                  ) {
                    setStep(s.num);
                  }
                }}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                  active
                    ? "border-[#1D4ED8] bg-blue-50 text-blue-800"
                    : completed
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-white text-slate-500"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {s.num}. {s.label}
                </span>
              </button>
            );
          })}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-center gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {step === 1 && (
              <div className="space-y-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Step 1: About You
                </h2>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="10 to 15 digits"
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                    />
                    {phone && !PHONE_REGEX.test(phone.trim()) && (
                      <p className="mt-1 text-xs text-rose-600">
                        Please enter digits only (10 to 15 digits).
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      City
                    </label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Your city"
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    College Name
                  </label>
                  <input
                    type="text"
                    required
                    value={collegeName}
                    onChange={(e) => setCollegeName(e.target.value)}
                    placeholder="Your college or university"
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Degree & Branch
                    </label>
                    <input
                      type="text"
                      required
                      value={degreeBranch}
                      onChange={(e) => setDegreeBranch(e.target.value)}
                      placeholder="e.g. B.Tech Computer Science"
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Graduation Year
                    </label>
                    <input
                      type="number"
                      min={2020}
                      max={2032}
                      required
                      value={graduationYear}
                      onChange={(e) => setGraduationYear(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-3">
                  <button
                    type="button"
                    disabled={!step1Valid}
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                  >
                    <span>Next Step</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <h2 className="text-base font-semibold text-slate-900">
                  Step 2: Developer Profile & Documents
                </h2>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      GitHub Username
                    </label>
                    <input
                      type="text"
                      required
                      value={githubUsername}
                      onChange={(e) => setGithubUsername(e.target.value)}
                      placeholder="Your GitHub username"
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                    />
                    {githubUsername && !githubValid && (
                      <p className="mt-1 text-xs text-rose-600">
                        Please enter a valid GitHub username.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      LinkedIn Profile URL
                    </label>
                    <input
                      type="url"
                      required
                      value={linkedinUrl}
                      onChange={(e) => setLinkedinUrl(e.target.value)}
                      placeholder="https://www.linkedin.com/in/your-profile"
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                    />
                    {linkedinUrl && !linkedinValid && (
                      <p className="mt-1 text-xs text-rose-600">
                        Must start with https://www.linkedin.com/in/ or
                        https://linkedin.com/in/
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Operating System
                    </label>
                    <select
                      value={primaryOs}
                      onChange={(e) =>
                        setPrimaryOs(e.target.value as OperatingSystem)
                      }
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                    >
                      <option value="WINDOWS">Windows</option>
                      <option value="MACOS">macOS</option>
                      <option value="LINUX">Linux</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Laptop Specs
                    </label>
                    <input
                      type="text"
                      required
                      value={laptopSpecs}
                      onChange={(e) => setLaptopSpecs(e.target.value)}
                      placeholder="e.g. 16GB RAM, Core i7, 512GB SSD"
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800">
                        Resume (PDF)
                      </span>
                      {hasResume && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <FileCheck2 className="h-3 w-3" />
                          Uploaded
                        </span>
                      )}
                    </div>
                    {resumeOriginalName && (
                      <div className="mt-1 truncate text-xs text-slate-600">
                        {resumeOriginalName}
                      </div>
                    )}
                    <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                      <FileUp className="h-3.5 w-3.5 text-[#1D4ED8]" />
                      <span>
                        {uploadingResume
                          ? "Uploading..."
                          : hasResume
                            ? "Replace Resume"
                            : "Upload Resume (PDF)"}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,application/pdf"
                        disabled={uploadingResume}
                        onChange={(e) =>
                          void handleUpload("resume", e.target.files?.[0])
                        }
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800">
                        College ID (PDF/JPG/PNG)
                      </span>
                      {hasCollegeId && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <FileCheck2 className="h-3 w-3" />
                          Uploaded
                        </span>
                      )}
                    </div>
                    {collegeIdOriginalName && (
                      <div className="mt-1 truncate text-xs text-slate-600">
                        {collegeIdOriginalName}
                      </div>
                    )}
                    <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                      <FileUp className="h-3.5 w-3.5 text-[#1D4ED8]" />
                      <span>
                        {uploadingCollegeId
                          ? "Uploading..."
                          : hasCollegeId
                            ? "Replace College ID"
                            : "Upload College ID"}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                        disabled={uploadingCollegeId}
                        onChange={(e) =>
                          void handleUpload("collegeId", e.target.files?.[0])
                        }
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Back</span>
                  </button>
                  <button
                    type="button"
                    disabled={!step2Valid}
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                  >
                    <span>Next Step</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Step 3: Internship Guidelines
                </h2>

                <div className="h-48 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
                  <p className="font-semibold text-slate-900">
                    1. Program Expectations
                  </p>
                  <p className="mt-1">
                    Participate actively in cohort sessions, mentor check-ins,
                    and sprint tasks. Reach out early whenever you run into a
                    technical blocker so your mentor can help you stay on track.
                  </p>
                  <p className="mt-3 font-semibold text-slate-900">
                    2. Confidentiality & Code Care
                  </p>
                  <p className="mt-1">
                    Keep project repositories, internal documentation, and
                    shared workspace credentials confidential. Do not publish
                    proprietary company code or client materials publicly.
                  </p>
                  <p className="mt-3 font-semibold text-slate-900">
                    3. Respectful Collaboration
                  </p>
                  <p className="mt-1">
                    Treat fellow interns and mentors with courtesy across code
                    reviews, Discord/Slack channels, and live calls.
                  </p>
                </div>

                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-white p-3.5 text-sm text-slate-800">
                  <input
                    type="checkbox"
                    checked={ndaAccepted}
                    onChange={(e) => setNdaAccepted(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1D4ED8] focus:ring-blue-600"
                  />
                  <span>I agree to the internship guidelines</span>
                </label>

                <div className="flex items-center justify-between pt-3">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Back</span>
                  </button>
                  <button
                    type="submit"
                    disabled={
                      submitting || !ndaAccepted || !step1Valid || !step2Valid
                    }
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {submitting ? "Completing Setup..." : "Complete Setup"}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
