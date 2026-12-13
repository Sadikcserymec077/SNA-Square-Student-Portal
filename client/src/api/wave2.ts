import {
  AnnouncementItem,
  AttendanceStatus,
  BatchFaqItem,
  DoubtStatus,
  DoubtTicketItem,
  LeaveRequestItem,
  RubricScores,
  StaffAttendanceRow,
  StudentAttendanceRecord,
  StudentEligibilityResponse,
  StudentGradebookResponse,
} from "../types/auth";
import { apiClient } from "./client";

// Grading & Gradebook
export async function gradeSubmissionRequest(
  submissionId: string,
  payload: {
    action: "GRADE" | "REQUEST_CHANGES";
    rubricScores?: RubricScores;
    mentorFeedback: string;
  }
) {
  const { data } = await apiClient.patch(
    `/staff/submissions/${submissionId}/grade`,
    payload
  );
  return data.submission;
}

export async function getStudentGradebookRequest(): Promise<StudentGradebookResponse> {
  const { data } = await apiClient.get<StudentGradebookResponse>(
    "/student/gradebook"
  );
  return data;
}

// Attendance, Leaves & Eligibility
export async function getStaffBatchAttendanceRequest(
  batchId: string,
  date: string
): Promise<{ sessionDate: string; students: StaffAttendanceRow[] }> {
  const { data } = await apiClient.get<{
    sessionDate: string;
    students: StaffAttendanceRow[];
  }>(`/staff/batches/${batchId}/attendance`, { params: { date } });
  return data;
}

export async function markStaffBatchAttendanceRequest(
  batchId: string,
  payload: {
    sessionDate: string;
    records: Array<{ studentId: string; status: AttendanceStatus }>;
  }
) {
  const { data } = await apiClient.post(
    `/staff/batches/${batchId}/attendance`,
    payload
  );
  return data;
}

export async function getStudentAttendanceRequest(): Promise<{
  records: StudentAttendanceRecord[];
  summary: {
    totalDays: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    attendancePercent: number;
  };
}> {
  const { data } = await apiClient.get("/student/attendance");
  return data;
}

export async function createStudentLeaveRequest(payload: {
  fromDate: string;
  toDate: string;
  reason: string;
}): Promise<LeaveRequestItem> {
  const { data } = await apiClient.post<{ leave: LeaveRequestItem }>(
    "/student/leaves",
    payload
  );
  return data.leave;
}

export async function getStudentLeavesRequest(): Promise<LeaveRequestItem[]> {
  const { data } = await apiClient.get<{ leaves: LeaveRequestItem[] }>(
    "/student/leaves"
  );
  return data.leaves;
}

export async function getStaffBatchLeavesRequest(
  batchId: string
): Promise<LeaveRequestItem[]> {
  const { data } = await apiClient.get<{ leaves: LeaveRequestItem[] }>(
    `/staff/batches/${batchId}/leaves`
  );
  return data.leaves;
}

export async function reviewLeaveRequest(
  leaveId: string,
  payload: { status: "APPROVED" | "REJECTED"; reviewNote?: string | null }
): Promise<LeaveRequestItem> {
  const { data } = await apiClient.patch<{ leave: LeaveRequestItem }>(
    `/staff/leaves/${leaveId}`,
    payload
  );
  return data.leave;
}

export async function getStudentEligibilityRequest(): Promise<StudentEligibilityResponse> {
  const { data } = await apiClient.get<StudentEligibilityResponse>(
    "/student/eligibility"
  );
  return data;
}

// Doubt Desk, Batch FAQ & Announcements
export async function createStudentDoubtRequest(payload: {
  moduleId?: string | null;
  title: string;
  description: string;
  codeSnippet?: string | null;
  screenshotObjectKey?: string | null;
}): Promise<DoubtTicketItem> {
  const { data } = await apiClient.post<{ doubt: DoubtTicketItem }>(
    "/student/doubts",
    payload
  );
  return data.doubt;
}

export async function getStudentDoubtsRequest(): Promise<DoubtTicketItem[]> {
  const { data } = await apiClient.get<{ doubts: DoubtTicketItem[] }>(
    "/student/doubts"
  );
  return data.doubts;
}

export async function getStudentFaqsRequest(): Promise<BatchFaqItem[]> {
  const { data } = await apiClient.get<{ faqs: BatchFaqItem[] }>(
    "/student/faqs"
  );
  return data.faqs;
}

export async function getStaffBatchDoubtsRequest(
  batchId: string
): Promise<DoubtTicketItem[]> {
  const { data } = await apiClient.get<{ doubts: DoubtTicketItem[] }>(
    `/staff/batches/${batchId}/doubts`
  );
  return data.doubts;
}

export async function updateStaffDoubtRequest(
  doubtId: string,
  payload: {
    status?: DoubtStatus;
    mentorReply?: string | null;
    isFaq?: boolean;
  }
) {
  const { data } = await apiClient.patch(`/staff/doubts/${doubtId}`, payload);
  return data.doubt;
}

export async function getStaffAnnouncementsRequest(
  batchId: string
): Promise<AnnouncementItem[]> {
  const { data } = await apiClient.get<{ announcements: AnnouncementItem[] }>(
    `/staff/batches/${batchId}/announcements`
  );
  return data.announcements;
}

export async function createBatchAnnouncementRequest(
  batchId: string,
  payload: {
    title: string;
    body: string;
    isPinned?: boolean;
    isGlobal?: boolean;
  }
): Promise<AnnouncementItem> {
  const { data } = await apiClient.post<{ announcement: AnnouncementItem }>(
    `/staff/batches/${batchId}/announcements`,
    payload
  );
  return data.announcement;
}

export async function getStudentAnnouncementsRequest(): Promise<
  AnnouncementItem[]
> {
  const { data } = await apiClient.get<{ announcements: AnnouncementItem[] }>(
    "/student/announcements"
  );
  return data.announcements;
}
