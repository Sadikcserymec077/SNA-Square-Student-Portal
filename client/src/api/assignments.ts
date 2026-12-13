import {
  AssignmentType,
  StaffAssignmentItem,
  StudentAssignmentItem,
  StudentSubmissionSummary,
  SubmissionRevisionItem,
  SubmissionRosterRow,
} from "../types/auth";
import { apiClient } from "./client";

// Student endpoints
export async function getStudentAssignmentsRequest(): Promise<{
  githubOrgName: string | null;
  assignments: StudentAssignmentItem[];
}> {
  const { data } = await apiClient.get<{
    githubOrgName: string | null;
    assignments: StudentAssignmentItem[];
  }>("/student/assignments");
  return data;
}

export async function getStudentAssignmentDetailRequest(
  assignmentId: string
): Promise<{
  githubOrgName: string | null;
  assignment: Omit<StudentAssignmentItem, "submission">;
  submission: StudentSubmissionSummary | null;
  revisions: SubmissionRevisionItem[];
}> {
  const { data } = await apiClient.get<{
    githubOrgName: string | null;
    assignment: Omit<StudentAssignmentItem, "submission">;
    submission: StudentSubmissionSummary | null;
    revisions: SubmissionRevisionItem[];
  }>(`/student/assignments/${assignmentId}`);
  return data;
}

export async function submitStudentAssignmentRequest(
  assignmentId: string,
  payload: {
    prUrl: string;
    liveUrl?: string | null;
    demoVideoUrl?: string | null;
    studentNotes?: string | null;
  }
): Promise<{
  submission: StudentSubmissionSummary;
  revision: SubmissionRevisionItem;
}> {
  const { data } = await apiClient.post<{
    submission: StudentSubmissionSummary;
    revision: SubmissionRevisionItem;
  }>(`/student/assignments/${assignmentId}/submit`, payload);
  return data;
}

// Staff endpoints
export async function updateBatchGithubOrgRequest(
  batchId: string,
  githubOrgName: string | null
): Promise<{ id: string; code: string; githubOrgName: string | null }> {
  const { data } = await apiClient.patch<{
    batch: { id: string; code: string; githubOrgName: string | null };
  }>(`/staff/batches/${batchId}/github-org`, { githubOrgName });
  return data.batch;
}

export async function listStaffAssignmentsRequest(batchId: string): Promise<{
  batch: {
    id: string;
    code: string;
    name: string;
    githubOrgName: string | null;
  };
  totalStudents: number;
  assignments: StaffAssignmentItem[];
}> {
  const { data } = await apiClient.get<{
    batch: {
      id: string;
      code: string;
      name: string;
      githubOrgName: string | null;
    };
    totalStudents: number;
    assignments: StaffAssignmentItem[];
  }>(`/staff/batches/${batchId}/assignments`);
  return data;
}

export async function createAssignmentRequest(
  batchId: string,
  payload: {
    moduleId?: string | null;
    title: string;
    description: string;
    type: AssignmentType;
    githubClassroomUrl?: string | null;
    requireLiveUrl: boolean;
    requireDemoVideo: boolean;
    maxMarks: number;
    dueAt: string;
    allowLateSubmission: boolean;
    isPublished: boolean;
  }
): Promise<StaffAssignmentItem> {
  const { data } = await apiClient.post<{ assignment: StaffAssignmentItem }>(
    `/staff/batches/${batchId}/assignments`,
    payload
  );
  return data.assignment;
}

export async function updateAssignmentRequest(
  assignmentId: string,
  payload: Partial<{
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
  }>
): Promise<StaffAssignmentItem> {
  const { data } = await apiClient.patch<{ assignment: StaffAssignmentItem }>(
    `/staff/assignments/${assignmentId}`,
    payload
  );
  return data.assignment;
}

export async function deleteAssignmentRequest(
  assignmentId: string
): Promise<void> {
  await apiClient.delete(`/staff/assignments/${assignmentId}`);
}

export async function getAssignmentSubmissionsRequest(
  assignmentId: string
): Promise<{
  assignment: {
    id: string;
    batchId: string;
    title: string;
    type: AssignmentType;
    maxMarks: number;
    dueAt: string;
    isPublished: boolean;
    module: { weekNumber: number; title: string } | null;
  };
  roster: SubmissionRosterRow[];
}> {
  const { data } = await apiClient.get<{
    assignment: {
      id: string;
      batchId: string;
      title: string;
      type: AssignmentType;
      maxMarks: number;
      dueAt: string;
      isPublished: boolean;
      module: { weekNumber: number; title: string } | null;
    };
    roster: SubmissionRosterRow[];
  }>(`/staff/assignments/${assignmentId}/submissions`);
  return data;
}
