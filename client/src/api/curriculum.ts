import {
  LiveSessionStatus,
  ResourceLinkItem,
  StaffCurriculumModule,
  StaffCurriculumResponse,
  StaffLesson,
  StaffLiveSession,
  StudentCurriculumResponse,
  StudentLiveSessionsResponse,
} from "../types/auth";
import { apiClient } from "./client";

// Student endpoints
export async function getStudentCurriculumRequest(): Promise<StudentCurriculumResponse> {
  const { data } = await apiClient.get<StudentCurriculumResponse>(
    "/student/curriculum"
  );
  return data;
}

export async function toggleLessonCompleteRequest(lessonId: string): Promise<{
  lessonId: string;
  isCompleted: boolean;
  completedAt: string | null;
  totalPublishedLessons: number;
  completedLessons: number;
  progressPercent: number;
}> {
  const { data } = await apiClient.post<{
    lessonId: string;
    isCompleted: boolean;
    completedAt: string | null;
    totalPublishedLessons: number;
    completedLessons: number;
    progressPercent: number;
  }>(`/student/lessons/${lessonId}/toggle-complete`);
  return data;
}

export async function getStudentLiveSessionsRequest(): Promise<StudentLiveSessionsResponse> {
  const { data } = await apiClient.get<StudentLiveSessionsResponse>(
    "/student/live-sessions"
  );
  return data;
}

// Staff (Admin & Assigned Mentor) endpoints
export async function getStaffCurriculumRequest(
  batchId: string
): Promise<StaffCurriculumResponse> {
  const { data } = await apiClient.get<StaffCurriculumResponse>(
    `/staff/batches/${batchId}/curriculum`
  );
  return data;
}

export async function createModuleRequest(
  batchId: string,
  payload: {
    monthNumber: number;
    weekNumber: number;
    title: string;
    description?: string | null;
    sortOrder?: number;
    isPublished?: boolean;
  }
): Promise<StaffCurriculumModule> {
  const { data } = await apiClient.post<{ module: StaffCurriculumModule }>(
    `/staff/batches/${batchId}/modules`,
    payload
  );
  return data.module;
}

export async function updateModuleRequest(
  moduleId: string,
  payload: Partial<{
    monthNumber: number;
    weekNumber: number;
    title: string;
    description: string | null;
    sortOrder: number;
    isPublished: boolean;
  }>
): Promise<StaffCurriculumModule> {
  const { data } = await apiClient.patch<{ module: StaffCurriculumModule }>(
    `/staff/modules/${moduleId}`,
    payload
  );
  return data.module;
}

export async function deleteModuleRequest(moduleId: string): Promise<void> {
  await apiClient.delete(`/staff/modules/${moduleId}`);
}

export async function createLessonRequest(
  moduleId: string,
  payload: {
    dayNumber: number;
    title: string;
    summary?: string | null;
    recordingUrl?: string | null;
    slidesUrl?: string | null;
    starterRepoUrl?: string | null;
    resourceLinks?: ResourceLinkItem[] | null;
    sortOrder?: number;
    isPublished?: boolean;
  }
): Promise<StaffLesson> {
  const { data } = await apiClient.post<{ lesson: StaffLesson }>(
    `/staff/modules/${moduleId}/lessons`,
    payload
  );
  return data.lesson;
}

export async function updateLessonRequest(
  lessonId: string,
  payload: Partial<{
    dayNumber: number;
    title: string;
    summary: string | null;
    recordingUrl: string | null;
    slidesUrl: string | null;
    starterRepoUrl: string | null;
    resourceLinks: ResourceLinkItem[] | null;
    sortOrder: number;
    isPublished: boolean;
  }>
): Promise<StaffLesson> {
  const { data } = await apiClient.patch<{ lesson: StaffLesson }>(
    `/staff/lessons/${lessonId}`,
    payload
  );
  return data.lesson;
}

export async function deleteLessonRequest(lessonId: string): Promise<void> {
  await apiClient.delete(`/staff/lessons/${lessonId}`);
}

export interface StaffLiveSessionMentor {
  id: string;
  fullName: string;
  email: string;
}

export async function getStaffLiveSessionsWithMentorsRequest(
  batchId: string
): Promise<{
  sessions: StaffLiveSession[];
  mentors: StaffLiveSessionMentor[];
}> {
  const { data } = await apiClient.get<{
    sessions: StaffLiveSession[];
    mentors?: StaffLiveSessionMentor[];
  }>(`/staff/batches/${batchId}/live-sessions`);
  return {
    sessions: data.sessions,
    mentors: data.mentors ?? [],
  };
}

export async function getStaffLiveSessionsRequest(
  batchId: string
): Promise<StaffLiveSession[]> {
  const { data } = await apiClient.get<{ sessions: StaffLiveSession[] }>(
    `/staff/batches/${batchId}/live-sessions`
  );
  return data.sessions;
}

export async function createLiveSessionRequest(
  batchId: string,
  payload: {
    title: string;
    description?: string | null;
    scheduledAt: string;
    durationMinutes: number;
    meetingUrl: string;
    lessonId?: string | null;
    mentorId?: string | null;
    recordingUrl?: string | null;
    status?: LiveSessionStatus;
  }
): Promise<StaffLiveSession> {
  const { data } = await apiClient.post<{ session: StaffLiveSession }>(
    `/staff/batches/${batchId}/live-sessions`,
    payload
  );
  return data.session;
}

export async function updateLiveSessionRequest(
  sessionId: string,
  payload: Partial<{
    title: string;
    description: string | null;
    scheduledAt: string;
    durationMinutes: number;
    meetingUrl: string;
    lessonId: string | null;
    recordingUrl: string | null;
    status: LiveSessionStatus;
    syncToLesson: boolean;
  }>
): Promise<StaffLiveSession> {
  const { data } = await apiClient.patch<{ session: StaffLiveSession }>(
    `/staff/live-sessions/${sessionId}`,
    payload
  );
  return data.session;
}

export async function deleteLiveSessionRequest(
  sessionId: string
): Promise<void> {
  await apiClient.delete(`/staff/live-sessions/${sessionId}`);
}
