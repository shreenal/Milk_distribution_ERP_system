import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";

// Backend error body: `message`, plus `details[]` when several independent
// readiness problems are reported together (PA-6.4 / PA-7.4 / PA-8.6).
export function extractErrorMessage(error: unknown, fallback: string): string {
  const message = getApiErrorMessage(error, fallback);
  const details = (error as { response?: { data?: { details?: unknown } } })
    ?.response?.data?.details;

  if (Array.isArray(details) && details.length > 0) {
    return [message, ...details.map((d: unknown) => `• ${String(d)}`)].join(
      "\n",
    );
  }

  return message;
}

// 404 only means "nothing there": no paper for that date.
export async function nullIfNotFound<T>(
  request: Promise<T>,
): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (getApiErrorStatus(error) === 404) {
      return null;
    }

    throw error;
  }
}

// A CSV export asks for a Blob, so an error body arrives as a Blob too.
export async function extractBlobErrorMessage(
  error: unknown,
  fallback: string,
): Promise<string> {
  const data = (error as { response?: { data?: unknown } })?.response?.data;

  if (!(data instanceof Blob)) {
    return extractErrorMessage(error, fallback);
  }

  try {
    const body = JSON.parse(await data.text()) as {
      message?: unknown;
      details?: unknown;
    };
    const message = Array.isArray(body.message)
      ? body.message.map(String).join("\n")
      : typeof body.message === "string"
        ? body.message
        : fallback;
    const details = Array.isArray(body.details)
      ? body.details.map((d: unknown) => `• ${String(d)}`)
      : [];

    return [message, ...details].join("\n");
  } catch {
    return fallback;
  }
}

// PA-18 / PA-10.6 / PA-4.8 / reopen: a mandatory, trimmed reason.
export const PAPER_REASON_MAX_LENGTH = 1000;
