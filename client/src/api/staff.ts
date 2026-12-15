import {
  Batch,
  BatchReadinessResponse,
  StaffOverviewResponse,
} from "../types/auth";
import { apiClient } from "./client";

export async function listStaffBatchesRequest(): Promise<Batch[]> {
  const { data } = await apiClient.get<{ batches: Batch[] }>("/staff/batches");
  return data.batches;
}

export async function getStaffOverviewRequest(): Promise<StaffOverviewResponse> {
  const { data } = await apiClient.get<StaffOverviewResponse>("/staff/overview");
  return data;
}

export async function getBatchReadinessRequest(
  batchId: string
): Promise<BatchReadinessResponse> {
  const { data } = await apiClient.get<BatchReadinessResponse>(
    `/staff/readiness/${batchId}`
  );
  return data;
}
