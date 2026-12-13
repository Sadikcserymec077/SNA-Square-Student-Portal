import {
  AuditLogsResponse,
  Batch,
  BatchStatus,
  BatchStudentsResponse,
  BulkImportResponse,
  MentorSummary,
} from "../types/auth";
import { apiClient } from "./client";

export interface CreateBatchPayload {
  code: string;
  name: string;
  startDate: string;
  endDate: string;
  status: BatchStatus;
}

export interface BulkImportStudentRow {
  fullName: string;
  email: string;
  batchId: string;
}

export async function listBatchesRequest(): Promise<Batch[]> {
  const { data } = await apiClient.get<{ batches: Batch[] }>("/admin/batches");
  return data.batches;
}

export async function createBatchRequest(
  payload: CreateBatchPayload
): Promise<Batch> {
  const { data } = await apiClient.post<{ batch: Batch }>(
    "/admin/batches",
    payload
  );
  return data.batch;
}

export async function bulkImportStudentsJsonRequest(
  students: BulkImportStudentRow[]
): Promise<BulkImportResponse> {
  const { data } = await apiClient.post<BulkImportResponse>(
    "/admin/students/bulk-import",
    { students }
  );
  return data;
}

export async function listAuditLogsRequest(params: {
  page: number;
  limit: number;
  action?: string;
}): Promise<AuditLogsResponse> {
  const { data } = await apiClient.get<AuditLogsResponse>("/admin/audit-logs", {
    params: {
      page: params.page,
      limit: params.limit,
      ...(params.action ? { action: params.action } : {}),
    },
  });
  return data;
}

export async function listMentorsRequest(): Promise<MentorSummary[]> {
  const { data } = await apiClient.get<{ mentors: MentorSummary[] }>(
    "/admin/mentors"
  );
  return data.mentors;
}

export async function listBatchMentorsRequest(
  batchId: string
): Promise<MentorSummary[]> {
  const { data } = await apiClient.get<{ mentors: MentorSummary[] }>(
    `/admin/batches/${batchId}/mentors`
  );
  return data.mentors;
}

export async function assignBatchMentorRequest(
  batchId: string,
  mentorId: string
): Promise<MentorSummary> {
  const { data } = await apiClient.post<{ mentor: MentorSummary }>(
    `/admin/batches/${batchId}/mentors`,
    { mentorId }
  );
  return data.mentor;
}

export async function removeBatchMentorRequest(
  batchId: string,
  mentorId: string
): Promise<void> {
  await apiClient.delete(`/admin/batches/${batchId}/mentors/${mentorId}`);
}

export async function listBatchStudentsRequest(
  batchId: string,
  page = 1,
  limit = 50
): Promise<BatchStudentsResponse> {
  const { data } = await apiClient.get<BatchStudentsResponse>(
    `/admin/batches/${batchId}/students`,
    { params: { page, limit } }
  );
  return data;
}

export async function updateUserStatusRequest(
  userId: string,
  isActive: boolean
): Promise<{ id: string; isActive: boolean }> {
  const { data } = await apiClient.patch<{
    user: { id: string; isActive: boolean };
  }>(`/admin/users/${userId}/status`, { isActive });
  return data.user;
}
