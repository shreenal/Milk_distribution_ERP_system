/** "YYYY-MM-DD" -> local Date (no timezone shifting). */
export function parseDateString(value: string): Date | undefined {
  if (!value) {
    return undefined;
  }

  const [year, month, day] = value.split("-").map(Number);

  if (!year || !month || !day) {
    return undefined;
  }

  return new Date(year, month - 1, day);
}

/** Local Date -> "YYYY-MM-DD". */
export function formatDateString(date: Date | undefined): string {
  if (!date) {
    return "";
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

/** "YYYY-MM-DD" -> "01 Jun 2025" for date picker inputs. */
export function formatPickerDate(value: string): string {
  const date = parseDateString(value);

  return date
    ? date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "";
}
