export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates a calendar date string in YYYY-MM-DD format without local timezone shifting.
 * Rejects impossible calendar dates such as 2025-02-29 or 2025-04-31.
 */
export function isValidIsoCalendarDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return false;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

/**
 * Returns today's date formatted as YYYY-MM-DD using local calendar components.
 */
export function getLocalTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Formats an ISO calendar date string (YYYY-MM-DD or ISO timestamp) as DD/MM/YYYY
 * without local timezone shifting. Falls back to the original string if invalid.
 */
export function formatIsoDateToDDMMYYYY(value?: string | null): string {
  if (!value) return "—";
  const datePart = value.trim().slice(0, 10);
  if (!isValidIsoCalendarDate(datePart)) {
    return value;
  }
  const [year, month, day] = datePart.split("-");
  return `${day}/${month}/${year}`;
}

/**
 * Normalizes a numeric form input value (including empty string, NaN, null) to undefined
 * when blank, or converts numeric input via Number().
 */
export function preprocessOptionalNumber(value: unknown): unknown {
  if (value === "" || value === null || value === undefined) {
    return undefined;
  }
  if (typeof value === "number" && Number.isNaN(value)) {
    return undefined;
  }
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }
  return Number(value);
}
