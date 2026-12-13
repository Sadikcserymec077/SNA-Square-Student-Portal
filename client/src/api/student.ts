import {
  ChecklistStatus,
  OperatingSystem,
  StudentChecklistResponse,
  StudentOnboardingProfile,
} from "../types/auth";
import { apiClient } from "./client";

export interface OnboardingPayload {
  phone: string;
  city: string;
  collegeName: string;
  degreeBranch: string;
  graduationYear: number;
  githubUsername: string;
  linkedinUrl: string;
  primaryOs: OperatingSystem;
  laptopSpecs: string;
  ndaAccepted: true;
}

export async function getOnboardingRequest(): Promise<StudentOnboardingProfile> {
  const { data } = await apiClient.get<{ profile: StudentOnboardingProfile }>(
    "/student/onboarding"
  );
  return data.profile;
}

export async function updateOnboardingRequest(
  payload: OnboardingPayload
): Promise<StudentOnboardingProfile> {
  const { data } = await apiClient.put<{ profile: StudentOnboardingProfile }>(
    "/student/onboarding",
    payload
  );
  return data.profile;
}

export async function getStudentChecklistRequest(): Promise<StudentChecklistResponse> {
  const { data } = await apiClient.get<StudentChecklistResponse>(
    "/student/checklist"
  );
  return data;
}

export async function updateChecklistItemRequest(
  itemId: string,
  payload: { status: ChecklistStatus; studentNote?: string | null }
): Promise<{
  itemId: string;
  status: ChecklistStatus;
  studentNote: string | null;
  updatedAt: string;
}> {
  const { data } = await apiClient.patch<{
    progress: {
      itemId: string;
      status: ChecklistStatus;
      studentNote: string | null;
      updatedAt: string;
    };
  }>(`/student/checklist/${itemId}`, payload);
  return data.progress;
}
