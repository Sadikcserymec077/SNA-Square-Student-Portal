import {
  BatchAnalyticsResponse,
  GraduationStudentRow,
  PracticalTestScoreRow,
  PublicVerifiedCredential,
  SquadMilestone,
  SquadRole,
  StaffPracticalTestItem,
  StaffSquadItem,
  StaffVivaSlotItem,
  StudentCertificateResponse,
  StudentOpenVivaSlot,
  StudentPracticalTestItem,
  StudentSquadData,
  StudentVivaSlotBooking,
} from "../types/auth";
import { apiClient } from "./client";

// Practical Tests
export async function listStaffPracticalTestsRequest(
  batchId: string
): Promise<StaffPracticalTestItem[]> {
  const { data } = await apiClient.get<{ tests: StaffPracticalTestItem[] }>(
    `/staff/batches/${batchId}/practical-tests`
  );
  return data.tests;
}

export async function createPracticalTestRequest(
  batchId: string,
  payload: {
    weekNumber: number;
    title: string;
    maxMarks: number;
    scheduledDate: string;
    isPublished: boolean;
  }
): Promise<StaffPracticalTestItem> {
  const { data } = await apiClient.post<{ test: StaffPracticalTestItem }>(
    `/staff/batches/${batchId}/practical-tests`,
    payload
  );
  return data.test;
}

export async function getPracticalTestScoresRequest(testId: string): Promise<{
  test: StaffPracticalTestItem;
  students: PracticalTestScoreRow[];
}> {
  const { data } = await apiClient.get<{
    test: StaffPracticalTestItem;
    students: PracticalTestScoreRow[];
  }>(`/staff/practical-tests/${testId}/scores`);
  return data;
}

export async function savePracticalTestScoresRequest(
  testId: string,
  scores: Array<{
    studentId: string;
    marksObtained: number;
    remarks?: string | null;
  }>
) {
  const { data } = await apiClient.post(
    `/staff/practical-tests/${testId}/scores`,
    { scores }
  );
  return data;
}

export async function getStudentPracticalTestsRequest(): Promise<
  StudentPracticalTestItem[]
> {
  const { data } = await apiClient.get<{ tests: StudentPracticalTestItem[] }>(
    "/student/practical-tests"
  );
  return data.tests;
}

// Viva Scheduler
export async function listStaffVivaSlotsRequest(
  batchId: string
): Promise<StaffVivaSlotItem[]> {
  const { data } = await apiClient.get<{ slots: StaffVivaSlotItem[] }>(
    `/staff/batches/${batchId}/viva-slots`
  );
  return data.slots;
}

export async function createVivaSlotRequest(
  batchId: string,
  payload: {
    startsAt: string;
    durationMinutes: number;
    meetingUrl: string;
  }
) {
  const { data } = await apiClient.post(`/staff/batches/${batchId}/viva-slots`, payload);
  return data.slot;
}

export async function evaluateVivaSlotRequest(
  slotId: string,
  payload: {
    score: number;
    feedback: string;
    status?: "COMPLETED" | "CANCELLED";
  }
) {
  const { data } = await apiClient.patch(
    `/staff/viva-slots/${slotId}/evaluate`,
    payload
  );
  return data.slot;
}

export async function getStudentVivaSlotsRequest(): Promise<{
  myBooking: StudentVivaSlotBooking | null;
  openSlots: StudentOpenVivaSlot[];
}> {
  const { data } = await apiClient.get<{
    myBooking: StudentVivaSlotBooking | null;
    openSlots: StudentOpenVivaSlot[];
  }>("/student/viva-slots");
  return data;
}

export async function bookStudentVivaSlotRequest(
  slotId: string
): Promise<StudentVivaSlotBooking> {
  const { data } = await apiClient.post<{ booking: StudentVivaSlotBooking }>(
    `/student/viva-slots/${slotId}/book`
  );
  return data.booking;
}

// Squads
export async function listStaffSquadsRequest(
  batchId: string
): Promise<StaffSquadItem[]> {
  const { data } = await apiClient.get<{ squads: StaffSquadItem[] }>(
    `/staff/batches/${batchId}/squads`
  );
  return data.squads;
}

export async function createStaffSquadRequest(
  batchId: string,
  payload: {
    name: string;
    projectTitle: string;
    githubRepoUrl?: string | null;
    sprintMilestones?: SquadMilestone[];
    mentorNotes?: string | null;
    members?: Array<{ studentId: string; squadRole: SquadRole }>;
  }
) {
  const { data } = await apiClient.post(
    `/staff/batches/${batchId}/squads`,
    payload
  );
  return data.squad;
}

export async function updateStaffSquadRequest(
  squadId: string,
  payload: Partial<{
    name: string;
    projectTitle: string;
    githubRepoUrl: string | null;
    sprintMilestones: SquadMilestone[];
    mentorNotes: string | null;
    members: Array<{ studentId: string; squadRole: SquadRole }>;
  }>
) {
  const { data } = await apiClient.patch(`/staff/squads/${squadId}`, payload);
  return data.squad;
}

export async function getStudentSquadRequest(): Promise<StudentSquadData | null> {
  const { data } = await apiClient.get<{ squad: StudentSquadData | null }>(
    "/student/squad"
  );
  return data.squad;
}

export async function toggleStudentSquadMilestoneRequest(
  milestoneId: string,
  done: boolean
): Promise<SquadMilestone[]> {
  const { data } = await apiClient.patch<{
    sprintMilestones: SquadMilestone[];
  }>("/student/squad/milestones", { milestoneId, done });
  return data.sprintMilestones;
}

// Analytics, Exports, Certificates & Public Verify
export async function getStaffBatchAnalyticsRequest(
  batchId: string
): Promise<BatchAnalyticsResponse> {
  const { data } = await apiClient.get<BatchAnalyticsResponse>(
    `/staff/batches/${batchId}/analytics`
  );
  return data;
}

export async function getAdminBatchGraduationRequest(batchId: string): Promise<{
  batch: { id: string; code: string; name: string };
  students: GraduationStudentRow[];
}> {
  const { data } = await apiClient.get<{
    batch: { id: string; code: string; name: string };
    students: GraduationStudentRow[];
  }>(`/admin/batches/${batchId}/graduation`);
  return data;
}

export async function issueBatchCertificatesRequest(
  batchId: string,
  studentIds?: string[]
) {
  const { data } = await apiClient.post(
    `/admin/batches/${batchId}/certificates/issue`,
    studentIds ? { studentIds } : {}
  );
  return data;
}

export async function getStudentCertificateRequest(): Promise<StudentCertificateResponse> {
  const { data } = await apiClient.get<StudentCertificateResponse>(
    "/student/certificate"
  );
  return data;
}

export async function verifyPublicCredentialRequest(
  credentialId: string
): Promise<PublicVerifiedCredential> {
  const { data } = await apiClient.get<{
    credential: PublicVerifiedCredential;
  }>(`/public/verify/${credentialId}`);
  return data.credential;
}
