import { LiveSyncPulseResponse } from "../types/auth";
import { apiClient } from "./client";

export async function getLiveSyncPulseRequest(): Promise<LiveSyncPulseResponse> {
  const { data } = await apiClient.get<LiveSyncPulseResponse>("/sync/pulse");
  return data;
}
