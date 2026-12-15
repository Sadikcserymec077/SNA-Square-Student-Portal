export type Role = "ADMIN" | "MENTOR" | "STUDENT";

export type BatchStatus = "UPCOMING" | "ACTIVE" | "COMPLETED";

export type OperatingSystem = "WINDOWS" | "MACOS" | "LINUX";

export type ChecklistStatus = "NOT_STARTED" | "COMPLETED" | "NEED_HELP";

export interface AuthUser {
  id: string;
  internId: string | null;
  fullName: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
  batchId: string | null;
  onboardingCompleted: boolean;
}

export interface Batch {
  id: string;
  code: string;
  name: string;
  startDate: string;
  endDate: string;
  status: BatchStatus;
  createdAt?: string;
  studentCount?: number;
}

export interface CreatedStudentCredential {
  id: string;
  internId: string;
  fullName: string;
  email: string;
  batchId: string;
  temporaryPassword: string;
  emailStatus?: "QUEUED" | "LOGGED_ONLY";
}

export interface SkippedStudentRow {
  email: string;
  fullName: string;
  reason: string;
}

export interface BulkImportResponse {
  created: CreatedStudentCredential[];
  skipped: SkippedStudentRow[];
  emailStatus?: {
    status: "QUEUED" | "LOGGED_ONLY";
    queuedCount: number;
  };
}

export interface AuditLogEntry {
  id: string;
  actorId: string | null;
  actorRole: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: {
    id: string;
    fullName: string;
    email: string;
    internId: string | null;
  } | null;
}

export interface AuditLogsResponse {
  logs: AuditLogEntry[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface StudentOnboardingProfile {
  phone: string | null;
  city: string | null;
  collegeName: string | null;
  degreeBranch: string | null;
  graduationYear: number | null;
  githubUsername: string | null;
  linkedinUrl: string | null;
  primaryOs: OperatingSystem | null;
  laptopSpecs: string | null;
  hasResume: boolean;
  resumeOriginalName: string | null;
  hasCollegeId: boolean;
  collegeIdOriginalName: string | null;
  ndaAcceptedAt: string | null;
  ndaVersion: string | null;
  onboardingCompleted: boolean;
}

export interface StudentChecklistItem {
  id: string;
  batchId: string | null;
  title: string;
  description: string;
  helpUrl: string | null;
  sortOrder: number;
  isRequired: boolean;
  status: ChecklistStatus;
  studentNote: string | null;
  updatedAt: string | null;
}

export interface StudentChecklistResponse {
  items: StudentChecklistItem[];
  summary: {
    totalCount: number;
    completedCount: number;
    requiredTotalCount: number;
    requiredCompletedCount: number;
    completionPercentage: number;
  };
}

export interface MentorSummary {
  id: string;
  fullName: string;
  email: string;
  isActive: boolean;
  assignmentId?: string;
  assignedAt?: string;
}

export interface NeedHelpDetail {
  itemId: string;
  title: string;
  studentNote: string | null;
  updatedAt: string;
}

export interface ReadinessStudent {
  id: string;
  internId: string | null;
  fullName: string;
  isActive: boolean;
  githubUsername: string | null;
  primaryOs: OperatingSystem | null;
  laptopSpecs: string | null;
  onboardingCompleted: boolean;
  checklistCompletedCount: number;
  checklistTotalCount: number;
  needHelpItems: NeedHelpDetail[];
  hasResume: boolean;
  phone?: string | null;
  hasCollegeId?: boolean;
}

export interface BatchReadinessResponse {
  batch: Batch;
  checklistTotalCount: number;
  students: ReadinessStudent[];
}

export interface BatchStudentRosterItem {
  id: string;
  internId: string | null;
  fullName: string;
  email: string;
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  onboardingCompleted: boolean;
  githubUsername: string | null;
  primaryOs: OperatingSystem | null;
}

export interface BatchStudentsResponse {
  batch: { id: string; code: string; name: string };
  students: BatchStudentRosterItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export type LiveSessionStatus =
  | "SCHEDULED"
  | "LIVE"
  | "COMPLETED"
  | "CANCELLED";

export interface ResourceLinkItem {
  label: string;
  url: string;
}

export interface StudentLesson {
  id: string;
  dayNumber: number;
  title: string;
  summary: string | null;
  recordingUrl: string | null;
  slidesUrl: string | null;
  starterRepoUrl: string | null;
  resourceLinks: ResourceLinkItem[] | null;
  sortOrder: number;
  isCompleted: boolean;
  completedAt: string | null;
}

export interface StudentCurriculumModule {
  id: string;
  monthNumber: number;
  weekNumber: number;
  title: string;
  description: string | null;
  sortOrder: number;
  lessons: StudentLesson[];
  completedCount: number;
  totalCount: number;
}

export interface StudentCurriculumResponse {
  modules: StudentCurriculumModule[];
  summary: {
    totalPublishedLessons: number;
    completedLessons: number;
    progressPercent: number;
  };
}

export interface StudentLiveSession {
  id: string;
  lessonId: string | null;
  lessonTitle: string | null;
  title: string;
  description: string | null;
  scheduledAt: string;
  durationMinutes: number;
  meetingUrl: string;
  recordingUrl: string | null;
  status: LiveSessionStatus;
  mentorName: string | null;
}

export interface StudentLiveSessionsResponse {
  todaySession: StudentLiveSession | null;
  nextUpcomingSession: StudentLiveSession | null;
  recentCompletedSession: StudentLiveSession | null;
  recentRecordings: StudentLiveSession[];
}

export interface StaffLesson {
  id: string;
  moduleId: string;
  dayNumber: number;
  title: string;
  summary: string | null;
  recordingUrl: string | null;
  slidesUrl: string | null;
  starterRepoUrl: string | null;
  resourceLinks: ResourceLinkItem[] | null;
  sortOrder: number;
  isPublished: boolean;
  completedCount: number;
}

export interface StaffCurriculumModule {
  id: string;
  batchId: string;
  monthNumber: number;
  weekNumber: number;
  title: string;
  description: string | null;
  sortOrder: number;
  isPublished: boolean;
  lessons: StaffLesson[];
}

export interface StaffCurriculumResponse {
  activeStudentCount: number;
  modules: StaffCurriculumModule[];
}

export interface StaffLiveSession {
  id: string;
  batchId: string;
  lessonId: string | null;
  mentorId: string | null;
  title: string;
  description: string | null;
  scheduledAt: string;
  durationMinutes: number;
  meetingUrl: string;
  recordingUrl: string | null;
  status: LiveSessionStatus;
  mentor: { id: string; fullName: string } | null;
  lesson: { id: string; title: string } | null;
}

export type AssignmentType = "WEEKLY_TASK" | "MILESTONE_PROJECT";

export type SubmissionStatus =
  | "SUBMITTED"
  | "LATE"
  | "CHANGES_REQUESTED"
  | "GRADED";

export interface StudentSubmissionSummary {
  id: string;
  prUrl: string;
  liveUrl: string | null;
  demoVideoUrl: string | null;
  studentNotes: string | null;
  status: SubmissionStatus;
  submissionCount: number;
  submittedAt: string;
  lastUpdatedAt: string;
  marksObtained: number | null;
  mentorFeedback: string | null;
}

export interface StudentAssignmentItem {
  id: string;
  title: string;
  description: string;
  type: AssignmentType;
  githubClassroomUrl: string | null;
  requireLiveUrl: boolean;
  requireDemoVideo: boolean;
  maxMarks: number;
  dueAt: string;
  allowLateSubmission: boolean;
  module: { id: string; weekNumber: number; title: string } | null;
  submission: StudentSubmissionSummary | null;
}

export interface SubmissionRevisionItem {
  id: string;
  versionNumber: number;
  prUrl: string;
  liveUrl: string | null;
  demoVideoUrl: string | null;
  studentNotes: string | null;
  submittedAt: string;
}

export interface StaffAssignmentItem {
  id: string;
  batchId: string;
  moduleId: string | null;
  title: string;
  description: string;
  type: AssignmentType;
  githubClassroomUrl: string | null;
  requireLiveUrl: boolean;
  requireDemoVideo: boolean;
  maxMarks: number;
  dueAt: string;
  allowLateSubmission: boolean;
  isPublished: boolean;
  module: { id: string; weekNumber: number; title: string } | null;
  counts: {
    totalStudents: number;
    totalReceived: number;
    submittedCount: number;
    lateCount: number;
    changesRequestedCount: number;
    gradedCount: number;
    notStartedCount: number;
  };
}

export interface SubmissionRosterRow {
  studentId: string;
  internId: string | null;
  fullName: string;
  githubUsername: string | null;
  submissionId: string | null;
  status: SubmissionStatus | "NOT_STARTED";
  prUrl: string | null;
  liveUrl: string | null;
  demoVideoUrl: string | null;
  studentNotes: string | null;
  submissionCount: number;
  submittedAt: string | null;
  lastUpdatedAt: string | null;
  marksObtained: number | null;
  mentorFeedback: string | null;
}

export type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";
export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED";
export type DoubtStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED";

export interface RubricScores {
  functionality: number;
  quality: number;
  gitHygiene: number;
  timeliness: number;
}

export interface RubricBreakdown extends RubricScores {
  rawTotal: number;
  maxMarks: number;
  scaledMarks: number;
}

export interface StudentGradebookItem {
  assignmentId: string;
  title: string;
  type: AssignmentType;
  maxMarks: number;
  dueAt: string;
  module: { weekNumber: number; title: string } | null;
  submission: {
    id: string;
    prUrl: string;
    status: SubmissionStatus;
    marksObtained: number | null;
    rubricBreakdown: RubricBreakdown | null;
    mentorFeedback: string | null;
    submittedAt: string;
    gradedAt: string | null;
    gradedByName: string | null;
  } | null;
}

export interface StudentGradebookResponse {
  items: StudentGradebookItem[];
  summary: {
    gradedCount: number;
    totalAssignments: number;
    totalEarnedMarks: number;
    totalPossibleMarks: number;
    averagePercent: number;
  };
}

export interface StudentEligibilityResponse {
  attendancePercent: number;
  attendedDays: number;
  totalAttendanceDays: number;
  assignmentCompletionPercent: number;
  submittedAssignments: number;
  totalAssignments: number;
  averageScorePercent: number;
  gradedAssignments: number;
  isEligible: boolean;
}

export interface StaffAttendanceRow {
  studentId: string;
  internId: string | null;
  fullName: string;
  status: AttendanceStatus | null;
  marked: boolean;
  updatedAt: string | null;
}

export interface StudentAttendanceRecord {
  id: string;
  sessionDate: string;
  status: AttendanceStatus;
  updatedAt: string;
}

export interface LeaveRequestItem {
  id: string;
  fromDate: string;
  toDate: string;
  reason: string;
  status: LeaveStatus;
  reviewNote: string | null;
  createdAt: string;
  student?: {
    id: string;
    internId: string | null;
    fullName: string;
  };
  reviewedBy?: { fullName: string } | null;
}

export interface DoubtTicketItem {
  id: string;
  moduleId: string | null;
  module: { weekNumber: number; title: string } | null;
  title: string;
  description: string;
  codeSnippet: string | null;
  hasScreenshot: boolean;
  status: DoubtStatus;
  mentorReply: string | null;
  repliedByName: string | null;
  isFaq: boolean;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  student?: {
    id: string;
    internId: string | null;
    fullName: string;
  };
}

export interface BatchFaqItem {
  id: string;
  moduleId: string | null;
  module: { weekNumber: number; title: string } | null;
  title: string;
  description: string;
  codeSnippet: string | null;
  hasScreenshot: boolean;
  mentorReply: string | null;
  repliedByName: string | null;
  resolvedAt: string | null;
  updatedAt: string;
}

export interface AnnouncementItem {
  id: string;
  batchId: string | null;
  title: string;
  body: string;
  isPinned: boolean;
  createdAt: string;
  author: {
    fullName: string;
    role: Role;
  };
}

export type VivaStatus = "OPEN" | "BOOKED" | "COMPLETED" | "CANCELLED";
export type SquadRole =
  | "WEB_DEV"
  | "QA_AUTOMATION"
  | "PERFORMANCE"
  | "FULL_STACK";

export interface StaffPracticalTestItem {
  id: string;
  batchId: string;
  weekNumber: number;
  title: string;
  maxMarks: number;
  scheduledDate: string;
  isPublished: boolean;
  scoredCount: number;
}

export interface PracticalTestScoreRow {
  studentId: string;
  internId: string | null;
  fullName: string;
  marksObtained: number | null;
  remarks: string | null;
  gradedAt: string | null;
}

export interface StudentPracticalTestItem {
  id: string;
  weekNumber: number;
  title: string;
  maxMarks: number;
  scheduledDate: string;
  marksObtained: number | null;
  remarks: string | null;
  gradedAt: string | null;
  gradedByName: string | null;
}

export interface StaffVivaSlotItem {
  id: string;
  batchId: string;
  startsAt: string;
  durationMinutes: number;
  meetingUrl: string;
  bookedAt: string | null;
  score: number | null;
  feedback: string | null;
  status: VivaStatus;
  mentor: { id: string; fullName: string };
  student: { id: string; internId: string | null; fullName: string } | null;
}

export interface StudentVivaSlotBooking {
  id: string;
  startsAt: string;
  durationMinutes: number;
  meetingUrl: string;
  bookedAt: string | null;
  score: number | null;
  feedback: string | null;
  status: VivaStatus;
  mentorName: string;
}

export interface StudentOpenVivaSlot {
  id: string;
  startsAt: string;
  durationMinutes: number;
  mentorName: string;
}

export interface SquadMilestone {
  id: string;
  title: string;
  done: boolean;
}

export interface StaffSquadItem {
  id: string;
  batchId: string;
  name: string;
  projectTitle: string;
  githubRepoUrl: string | null;
  sprintMilestones: SquadMilestone[] | null;
  mentorNotes: string | null;
  members: Array<{
    id: string;
    squadRole: SquadRole;
    student: {
      id: string;
      internId: string | null;
      fullName: string;
      studentProfile: { githubUsername: string | null } | null;
    };
  }>;
}

export interface StudentSquadData {
  id: string;
  name: string;
  projectTitle: string;
  githubRepoUrl: string | null;
  sprintMilestones: SquadMilestone[];
  mentorNotes: string | null;
  myRole: SquadRole;
  members: Array<{
    internId: string | null;
    fullName: string;
    githubUsername: string | null;
    squadRole: SquadRole;
  }>;
}

export interface BatchAnalyticsResponse {
  kpis: {
    activeStudentCount: number;
    overallAttendancePercent: number;
    assignmentSubmissionRatePercent: number;
    averageAssignmentScorePercent: number;
    averagePracticalTestPercent: number;
  };
  weeklyTrend: Array<{
    weekNumber: number;
    title: string;
    publishedAssignments: number;
    totalSubmissions: number;
    possibleSubmissions: number;
    submissionRatePercent: number;
  }>;
  atRiskStudents: Array<{
    studentId: string;
    internId: string | null;
    fullName: string;
    attendancePercent: number;
    overdueUnsubmittedCount: number;
    practicalTestPercent: number;
    riskReasons: string[];
  }>;
}

export interface GraduationStudentRow {
  studentId: string;
  internId: string | null;
  fullName: string;
  attendancePercent: number;
  assignmentPercent: number;
  practicalTestPercent: number;
  vivaPercent: number;
  finalWeightedScore: number;
  gradeLabel: string;
  isEligible: boolean;
  certificate: {
    id: string;
    credentialId: string;
    finalWeightedScore: number;
    gradeLabel: string;
    issuedAt: string;
    revokedAt: string | null;
  } | null;
}

export interface StudentCertificateResponse {
  breakdown: {
    attendancePercent: number;
    assignmentPercent: number;
    practicalTestPercent: number;
    vivaPercent: number;
    finalWeightedScore: number;
    gradeLabel: string;
    isEligible: boolean;
  };
  certificate: {
    id: string;
    credentialId: string;
    finalWeightedScore: number;
    gradeLabel: string;
    issuedAt: string;
    revokedAt: string | null;
  } | null;
}

export interface PublicVerifiedCredential {
  credentialId: string;
  studentName: string;
  internId: string | null;
  batchName: string;
  startDate: string;
  endDate: string;
  gradeLabel: string;
  issuedAt: string;
  isValid: boolean;
}

export type SyncDomain =
  | "batches"
  | "liveSessions"
  | "curriculum"
  | "assignments"
  | "announcements"
  | "attendance"
  | "doubts"
  | "checklist"
  | "capstone";

export interface SyncHighlightSession {
  id: string;
  title: string;
  batchCode: string;
  scheduledAt: string;
  durationMinutes: number;
  meetingUrl: string;
  status: LiveSessionStatus;
  mentorName: string | null;
}

export interface SyncUpdateItem {
  id: string;
  domain: SyncDomain;
  title: string;
  detail: string;
  at: string;
  href: string;
}

export interface LiveSyncPulseResponse {
  revision: string;
  serverTime: string;
  domains: Record<SyncDomain, string>;
  liveClassHighlight: SyncHighlightSession | null;
  recentUpdates: SyncUpdateItem[];
}

export interface StaffOverviewResponse {
  batchCount: number;
  activeStudentsCount: number;
  pendingGradingCount: number;
  openDoubtsCount: number;
  pendingLeavesCount: number;
  needHelpCount: number;
  upcomingLiveSessions: Array<{
    id: string;
    batchId: string;
    batchCode: string;
    batchName: string;
    title: string;
    scheduledAt: string;
    durationMinutes: number;
    meetingUrl: string;
    status: LiveSessionStatus;
  }>;
}
