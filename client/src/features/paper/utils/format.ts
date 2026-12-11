const BUSINESS_TIMEZONE = "Asia/Kolkata";

// A moment (ISO timestamp from the API) in business time.
export function formatDateTime(timestamp: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: BUSINESS_TIMEZONE,
  }).format(new Date(timestamp));
}

// A calendar date (sale date, YYYY-MM-DD or a date-only ISO string).
export function formatSaleDate(date: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(date));
}

// A clock time from an epoch (e.g. react-query's dataUpdatedAt).
export function formatTime(timestamp: number) {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: BUSINESS_TIMEZONE,
  }).format(new Date(timestamp));
}

// "26 Nov, 3:10 pm": a moment without the year, for lists and tables.
export function formatDayTime(timestamp: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: BUSINESS_TIMEZONE,
  }).format(new Date(timestamp));
}
// "Thu" for a calendar date (sale date).
export function formatWeekday(date: string) {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    timeZone: "UTC",
  }).format(new Date(date));
}
