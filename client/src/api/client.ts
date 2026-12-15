import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api",
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value?: unknown) => void;
  reject: (reason?: unknown) => void;
}> = [];

let onSessionExpiredCallback: (() => void) | null = null;

export function registerSessionExpiredHandler(handler: () => void): () => void {
  onSessionExpiredCallback = handler;
  return () => {
    if (onSessionExpiredCallback === handler) {
      onSessionExpiredCallback = null;
    }
  };
}

function processQueue(error: unknown): void {
  const queue = failedQueue;
  failedQueue = [];
  for (const prom of queue) {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve();
    }
  }
}

const AUTH_NO_REFRESH_PATHS = [
  "/auth/login",
  "/auth/refresh",
  "/auth/logout",
];

apiClient.interceptors.response.use(
  (response) => {
    const method = response.config.method?.toUpperCase();
    const url = response.config.url || "";
    const isMutation =
      method === "POST" ||
      method === "PUT" ||
      method === "PATCH" ||
      method === "DELETE";
    const isAuthPath = AUTH_NO_REFRESH_PATHS.some((path) =>
      url.includes(path)
    );

    if (isMutation && !isAuthPath && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("sna:data-mutated"));
    }

    return response;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;

    if (!originalRequest || error.response?.status !== 401) {
      return Promise.reject(error);
    }

    const requestUrl = originalRequest.url || "";
    const isNoRefreshEndpoint = AUTH_NO_REFRESH_PATHS.some((path) =>
      requestUrl.includes(path)
    );

    if (isNoRefreshEndpoint || originalRequest._retry) {
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      }).then(() => apiClient(originalRequest));
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      await apiClient.post("/auth/refresh");
      processQueue(null);
      return apiClient(originalRequest);
    } catch (refreshError) {
      processQueue(refreshError);
      if (onSessionExpiredCallback) {
        onSessionExpiredCallback();
      }
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  }
);
