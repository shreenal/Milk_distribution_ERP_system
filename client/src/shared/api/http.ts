import axios, { type InternalAxiosRequestConfig } from "axios";
import { env } from "@/shared/config/env";
import { useAuthStore } from "@/features/auth/store/authStore";
import type { RefreshResponse } from "@/features/auth/types/auth.types";

// withCredentials lets the browser send and store the httpOnly refresh cookie
// across the frontend/API origins (the backend allows it via CORS credentials).
export const http = axios.create({
  baseURL: env.apiUrl,
  timeout: 30_000,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

// Interceptor-free client so a failing refresh can never recurse.
const refreshClient = axios.create({
  baseURL: env.apiUrl,
  timeout: 30_000,
  withCredentials: true,
});

http.interceptors.request.use((config) => {
  const accessToken = useAuthStore.getState().accessToken;

  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }

  return config;
});

type RetriableRequest = InternalAxiosRequestConfig & { _retried?: boolean };

// A 401 from these endpoints is a real answer, not an expired session.
const AUTH_ENDPOINT = /(^|\/)api\/auth\/(login|refresh|logout)/;

const REFRESH_LOCK = "auth-refresh";

// 401: refresh cookie missing/expired/revoked. 403: untrusted Origin.
function isDefinitiveRejection(error: unknown): boolean {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;

  return status === 401 || status === 403;
}

async function requestNewTokens(): Promise<string> {
  const { data } =
    await refreshClient.post<RefreshResponse>("/api/auth/refresh");

  useAuthStore.getState().setSession(data);

  return data.accessToken;
}

/**
 * The refresh cookie is shared by every tab, and the backend rotates it (re-use
 * of a rotated token revokes the session). Tabs therefore take turns: a tab that
 * waits for the lock sends the already-rotated cookie instead of the stale one.
 * (navigator.locks needs a secure context; without it tabs may race.)
 */
async function withRefreshLock(task: () => Promise<string>): Promise<string> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;

  // lib.dom types request() as Promise<T> although it unwraps a returned promise at
  // runtime; awaiting normalises the type.
  return locks ? await locks.request(REFRESH_LOCK, task) : task();
}

let refreshInFlight: Promise<string> | null = null;

/** Concurrent 401s inside one tab share a single refresh call. */
function refreshAccessToken(): Promise<string> {
  if (!refreshInFlight) {
    refreshInFlight = withRefreshLock(requestNewTokens).finally(() => {
      refreshInFlight = null;
    });
  }

  return refreshInFlight;
}

/**
 * Recover an in-memory session from the refresh cookie (page reload).
 * Ends the session only if the server definitively rejects the cookie, not on
 * network errors.
 */
export async function restoreSession(): Promise<void> {
  try {
    await refreshAccessToken();
  } catch (error) {
    if (isDefinitiveRejection(error)) {
      useAuthStore.getState().clearSession();
    }
  }
}

http.interceptors.response.use(undefined, async (error: unknown) => {
  if (
    !axios.isAxiosError(error) ||
    error.response?.status !== 401 ||
    !error.config
  ) {
    throw error;
  }

  const request = error.config as RetriableRequest;

  if (request._retried || AUTH_ENDPOINT.test(request.url ?? "")) {
    throw error;
  }

  request._retried = true;

  const { accessToken, clearSession } = useAuthStore.getState();

  let token = accessToken;

  // If the store already holds a newer token than the one this request was
  // sent with, another request refreshed in the meantime: just retry.
  if (
    !accessToken ||
    request.headers.Authorization === `Bearer ${accessToken}`
  ) {
    try {
      token = await refreshAccessToken();
    } catch (refreshError) {
      // Only a definitive rejection ends the session; network errors or
      // throttling (429) must not log the user out.
      if (isDefinitiveRejection(refreshError)) {
        clearSession();
      }

      throw error;
    }
  }

  request.headers.Authorization = `Bearer ${token}`;

  return http(request);
});
