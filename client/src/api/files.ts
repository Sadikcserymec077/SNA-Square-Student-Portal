import { apiClient } from "./client";

export type FileDocType = "resume" | "collegeId" | "doubt";

export async function uploadStudentDocumentRequest(
  docType: FileDocType,
  file: File
): Promise<{
  docType: FileDocType;
  uploaded: true;
  originalName: string;
  objectKey?: string;
}> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("docType", docType);

  const { data } = await apiClient.post<{
    docType: FileDocType;
    uploaded: true;
    originalName: string;
    objectKey?: string;
  }>("/files/upload", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

  return data;
}

export async function getFileAccessUrlRequest(
  docType: FileDocType,
  studentId?: string,
  doubtId?: string
): Promise<{ url: string; expiresInSeconds: number }> {
  const { data } = await apiClient.get<{
    url: string;
    expiresInSeconds: number;
  }>("/files/access", {
    params: {
      docType,
      ...(studentId ? { studentId } : {}),
      ...(doubtId ? { doubtId } : {}),
    },
  });
  return data;
}
