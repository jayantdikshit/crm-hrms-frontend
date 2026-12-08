import {
  ApiError,
  getErrorMessage,
  getErrorStatus,
  mapValidationIssuesToFields,
} from "@/lib/error/apiError";

export type SalaryAssignmentField = "salaryStructureId" | "effectiveFrom";

export interface MappedAssignSalaryError {
  fieldErrors: Partial<Record<SalaryAssignmentField, string>>;
  formError: string | null;
  shouldToast: boolean;
}

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const ISO_DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/;
const JOINING_PRECEDE_WITH_DATE_RE =
  /cannot precede the employee date of joining \((\d{4}-\d{2}-\d{2})\)/i;
const JOINING_PRECEDE_RE = /cannot precede.*date of joining/i;

function isValidYmd(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Extracts a validated YYYY-MM-DD calendar date from ISO strings or Date-compatible values.
 */
export function toIsoCalendarDate(value?: string | null): string | null {
  if (!value || typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const prefixMatch = ISO_DATE_PREFIX_RE.exec(trimmed);
  if (prefixMatch) {
    const year = Number(prefixMatch[1]);
    const month = Number(prefixMatch[2]);
    const day = Number(prefixMatch[3]);
    return isValidYmd(year, month, day)
      ? `${prefixMatch[1]}-${prefixMatch[2]}-${prefixMatch[3]}`
      : null;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

/**
 * Formats an ISO date as DD MMM YYYY (e.g., "04 Dec 2026") without local timezone drift.
 */
export function formatSalaryJoiningDateDisplay(value?: string | null): string {
  const iso = toIsoCalendarDate(value);
  if (!iso) return "";
  const [yearStr, monthStr, dayStr] = iso.split("-");
  const monthIdx = Number(monthStr) - 1;
  const monthLabel = SHORT_MONTHS[monthIdx];
  if (!monthLabel) return iso;
  return `${dayStr} ${monthLabel} ${yearStr}`;
}

export function formatBeforeJoiningErrorMessage(
  joiningDate?: string | null,
): string {
  const formatted = formatSalaryJoiningDateDisplay(joiningDate);
  if (formatted) {
    return `Effective date cannot be earlier than the employee's joining date (${formatted}).`;
  }
  return "Effective date cannot be earlier than the employee's joining date.";
}

/**
 * Computes default effectiveFrom date (today UTC date, clamped up to joiningDate when in the future).
 */
export function getInitialAssignEffectiveFrom(
  joiningDate?: string | null,
  todayIso: string = new Date().toISOString().slice(0, 10),
): string {
  const joiningIso = toIsoCalendarDate(joiningDate);
  if (joiningIso && todayIso < joiningIso) {
    return joiningIso;
  }
  return todayIso;
}

/**
 * Client-side Effective From validation synchronized with employee joining date.
 */
export function validateSalaryAssignmentEffectiveFrom(
  effectiveFrom?: string | null,
  dateOfJoining?: string | null,
): string | null {
  if (!effectiveFrom || !effectiveFrom.trim()) {
    return "Effective From date is required.";
  }
  const effectiveIso = toIsoCalendarDate(effectiveFrom);
  if (!effectiveIso) {
    return "Please enter a valid Effective From date.";
  }

  const joiningIso = toIsoCalendarDate(dateOfJoining);
  if (joiningIso && effectiveIso < joiningIso) {
    return formatBeforeJoiningErrorMessage(joiningIso);
  }

  return null;
}

function formatBackendEffectiveFromMessage(
  rawMessage: string,
  fallbackJoiningDate?: string | null,
): string {
  const dateMatch = JOINING_PRECEDE_WITH_DATE_RE.exec(rawMessage);
  if (dateMatch?.[1]) {
    return formatBeforeJoiningErrorMessage(dateMatch[1]);
  }
  if (JOINING_PRECEDE_RE.test(rawMessage)) {
    return formatBeforeJoiningErrorMessage(fallbackJoiningDate);
  }
  return rawMessage;
}

/**
 * Maps backend validation/conflict errors from assignSalary onto form fields, reserving
 * error toasts strictly for unexpected server errors, network failures, or auth blocks.
 */
export function mapAssignSalaryError(
  error: unknown,
  fallbackJoiningDate?: string | null,
): MappedAssignSalaryError {
  const status = getErrorStatus(error);
  const isNetworkOrServerError =
    !(error instanceof ApiError) ||
    status === undefined ||
    status >= 500 ||
    status === 401 ||
    status === 403;

  if (isNetworkOrServerError) {
    return {
      fieldErrors: {},
      formError: null,
      shouldToast: true,
    };
  }

  const mapped = mapValidationIssuesToFields(
    error,
    ["effectiveFrom", "salaryStructureId"] as const,
    (field, rawMessage) =>
      field === "effectiveFrom"
        ? formatBackendEffectiveFromMessage(rawMessage, fallbackJoiningDate)
        : rawMessage,
  );

  if (mapped.hasFieldErrors) {
    return {
      fieldErrors: mapped.fieldErrors,
      formError:
        mapped.unmappedMessages.length > 0 ? mapped.unmappedMessages[0] : null,
      shouldToast: false,
    };
  }

  const rawMessage = getErrorMessage(
    error,
    "Unable to assign salary structure.",
  );

  if (
    JOINING_PRECEDE_RE.test(rawMessage) ||
    /effectiveFrom/i.test(rawMessage) ||
    /Conflicting salary assignment/i.test(rawMessage) ||
    /Backdated revisions/i.test(rawMessage) ||
    /payroll cycle boundary/i.test(rawMessage) ||
    /Mid-period salary revisions/i.test(rawMessage) ||
    /payroll period .* currently in/i.test(rawMessage)
  ) {
    return {
      fieldErrors: {
        effectiveFrom: formatBackendEffectiveFromMessage(
          rawMessage,
          fallbackJoiningDate,
        ),
      },
      formError: null,
      shouldToast: false,
    };
  }

  if (
    /salaryStructureId/i.test(rawMessage) ||
    /salary structure/i.test(rawMessage) ||
    /Referenced SalaryComponent/i.test(rawMessage) ||
    /inactive component/i.test(rawMessage)
  ) {
    return {
      fieldErrors: {
        salaryStructureId: rawMessage,
      },
      formError: null,
      shouldToast: false,
    };
  }

  return {
    fieldErrors: {},
    formError: rawMessage,
    shouldToast: false,
  };
}
