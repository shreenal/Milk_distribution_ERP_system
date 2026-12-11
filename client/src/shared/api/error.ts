import axios from "axios";

/** Error body produced by the backend AllExceptionsFilter. */
interface ApiErrorBody {
  message?: string | string[];
  requestId?: string;
}

export function getApiErrorStatus(error: unknown): number | undefined {
  return axios.isAxiosError(error) ? error.response?.status : undefined;
}

export function getApiErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again.",
): string {
  if (!axios.isAxiosError(error)) {
    return fallback;
  }

  const response = error.response;

  if (!response) {
    return "Unable to reach the server. Check your connection and try again.";
  }

  if (response.status === 429) {
    return "Too many requests. Please wait a moment and try again.";
  }

  const body =
    typeof response.data === "object" && response.data !== null
      ? (response.data as ApiErrorBody)
      : undefined;

  // The backend hides details of unexpected errors; surface the request id
  // so the failure can be traced in the server logs.
  if (response.status >= 500) {
    return body?.requestId
      ? `${fallback} (Reference: ${body.requestId})`
      : fallback;
  }

  // ValidationPipe returns message as string[].
  const raw = body?.message;
  const message = Array.isArray(raw) ? raw.join("; ") : raw;

  return message?.trim() ? message : fallback;
}
