import { getErrorMessage, getErrorStatus } from "@/lib/error/apiError";
import {
  ATTENDANCE_STATUS_LABELS,
  BREAK_TYPE_LABELS,
  HR_RESOLUTION_SOURCE,
  WORK_MODE_LABELS,
  formatMinutesDuration,
  type BreakTypeValue,
  type WorkModeValue,
} from "@/schemas/attendance.schema";
import type {
  AttendanceRecord,
  AttendanceRegularizationItem,
  AttendanceStatus,
  BreakSessionItem,
  TodayAttendanceStatus,
  WorkMode,
} from "@/features/hr/attendance/types";

export type AttendanceBadgeVariant =
  | "success"
  | "warning"
  | "secondary"
  | "destructive"
  | "info";

/**
 * Consistent semantic badge mapping aligned with AttendanceStatus and
 * RegularizationStatus enums:
 * - Present / Regularized / Approved -> success
 * - Absent / Rejected -> destructive
 * - Incomplete / Late / Pending / On Break -> warning
 * - Half Day / On Leave / Week Off / Holiday / Cancelled -> secondary (neutral)
 * - Checked In -> info
 */
export const ATTENDANCE_STATUS_VARIANTS: Record<
  string,
  AttendanceBadgeVariant
> = {
  PRESENT: "success",
  REGULARIZED: "success",
  APPROVED: "success",
  CHECKED_IN: "info",
  ON_BREAK: "warning",
  LATE: "warning",
  INCOMPLETE: "warning",
  PENDING: "warning",
  HALF_DAY: "secondary",
  ON_LEAVE: "secondary",
  WEEK_OFF: "secondary",
  HOLIDAY: "secondary",
  CANCELLED: "secondary",
  ABSENT: "destructive",
  REJECTED: "destructive",
};

export function getAttendanceStatusVariant(
  status?: string | null,
): AttendanceBadgeVariant {
  if (!status) return "secondary";
  return ATTENDANCE_STATUS_VARIANTS[status] ?? "secondary";
}

export function getAttendanceStatusLabel(status?: string | null): string {
  if (!status) return "Unknown";
  return ATTENDANCE_STATUS_LABELS[status] ?? status;
}

export function formatWorkModeLabel(mode?: WorkMode | string | null): string {
  if (!mode) return "Office";
  if (mode in WORK_MODE_LABELS) {
    return WORK_MODE_LABELS[mode as WorkModeValue];
  }
  return mode
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

const ATTENDANCE_TIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit",
  minute: "2-digit",
});

const ATTENDANCE_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

const ATTENDANCE_DATETIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const ATTENDANCE_TIME_WITH_SECONDS_FORMATTERS = new Map<
  string,
  Intl.DateTimeFormat
>();

function getAttendanceTimeWithSecondsFormatter(
  timeZone?: string,
): Intl.DateTimeFormat {
  const key = timeZone?.trim() || "__local__";
  let formatter = ATTENDANCE_TIME_WITH_SECONDS_FORMATTERS.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      ...(timeZone?.trim() ? { timeZone: timeZone.trim() } : {}),
    });
    ATTENDANCE_TIME_WITH_SECONDS_FORMATTERS.set(key, formatter);
  }
  return formatter;
}

export function formatAttendanceTime(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return ATTENDANCE_TIME_FORMATTER.format(parsed);
}

export function formatAttendanceTimeWithSeconds(
  value?: Date | string | null,
  timeZone?: string,
): string {
  if (!value) return "—";
  const parsed =
    value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return typeof value === "string" ? value : "—";
  }
  return getAttendanceTimeWithSecondsFormatter(timeZone).format(parsed);
}

function formatWholeSecondsDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  if (hours === 0 && minutes === 0) {
    return `${seconds}s`;
  }

  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (seconds > 0) parts.push(`${seconds}s`);
  return parts.join(" ");
}

function parseTimestampMs(value?: Date | string | null): number | null {
  if (value === null || value === undefined || value === "") return null;
  const ms =
    value instanceof Date ? value.getTime() : Date.parse(String(value));
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Formats actual elapsed duration between `startTime` and `endTime` with seconds
 * precision using FLOOR rounding for whole seconds (e.g. `119.760s` -> `1m 59s`).
 * Handles invalid timestamps, negative spans, and active (`null`) end timestamps safely.
 */
export function formatAttendanceDuration(
  startTime?: Date | string | null,
  endTime?: Date | string | null,
  options?: {
    fallbackEndTime?: Date | string | null;
    emptyLabel?: string;
  },
): string {
  const fallbackLabel = options?.emptyLabel ?? "—";
  const startMs = parseTimestampMs(startTime);
  if (startMs === null) {
    return fallbackLabel;
  }

  if (endTime === null || endTime === undefined) {
    if (options?.fallbackEndTime !== undefined) {
      const refMs = parseTimestampMs(options.fallbackEndTime);
      if (refMs !== null) {
        const elapsedSeconds = Math.floor(Math.max(0, refMs - startMs) / 1000);
        return formatWholeSecondsDuration(elapsedSeconds);
      }
    }
    return "Active";
  }

  const endMs = parseTimestampMs(endTime);
  if (endMs === null) {
    return fallbackLabel;
  }

  const elapsedSeconds = Math.floor(Math.max(0, endMs - startMs) / 1000);
  return formatWholeSecondsDuration(elapsedSeconds);
}

export interface BreakSessionDisplay {
  typeLabel: string;
  startTimeLabel: string;
  endTimeLabel: string;
  elapsedLabel: string | null;
  completedMinutesLabel: string | null;
  isActive: boolean;
  summaryText: string;
  tooltip: string;
}

/**
 * Shared display formatter for completed and active break sessions across ESS,
 * HR Reports/Calendar, and Manager views. Keeps elapsed second display distinct
 * from persisted FLOOR completed minutes (`durationMinutes`).
 */
export function formatBreakSessionDisplay(
  session: Pick<
    BreakSessionItem,
    "type" | "startTime" | "endTime" | "durationMinutes"
  >,
  options?: {
    timeZone?: string;
    activeReferenceTime?: Date | string | null;
  },
): BreakSessionDisplay {
  const rawType = session.type as BreakTypeValue;
  const typeLabel = BREAK_TYPE_LABELS[rawType] ?? session.type;
  const startTimeLabel = formatAttendanceTimeWithSeconds(
    session.startTime,
    options?.timeZone,
  );
  const isActive = !session.endTime;
  const endTimeLabel = session.endTime
    ? formatAttendanceTimeWithSeconds(session.endTime, options?.timeZone)
    : "Active";

  const rawElapsed = isActive
    ? options?.activeReferenceTime
      ? formatAttendanceDuration(session.startTime, null, {
          fallbackEndTime: options.activeReferenceTime,
        })
      : null
    : formatAttendanceDuration(session.startTime, session.endTime);

  const elapsedLabel =
    rawElapsed && rawElapsed !== "—" && rawElapsed !== "Active"
      ? rawElapsed
      : null;

  const completedMinutesLabel =
    typeof session.durationMinutes === "number"
      ? formatMinutesDuration(Math.max(0, session.durationMinutes))
      : null;

  const durationSuffix = elapsedLabel ? ` (${elapsedLabel})` : "";
  const summaryText = `${typeLabel} ${startTimeLabel}\u2013${endTimeLabel}${durationSuffix}`;

  const tooltip = isActive
    ? elapsedLabel
      ? `${typeLabel}: active break (${elapsedLabel} elapsed)`
      : `${typeLabel}: active break`
    : elapsedLabel && completedMinutesLabel
      ? `${typeLabel}: ${elapsedLabel} actual elapsed (counted completed whole minutes: ${completedMinutesLabel})`
      : elapsedLabel
        ? `${typeLabel}: ${elapsedLabel} actual elapsed`
        : typeLabel;

  return {
    typeLabel,
    startTimeLabel,
    endTimeLabel,
    elapsedLabel,
    completedMinutesLabel,
    isActive,
    summaryText,
    tooltip,
  };
}

export function formatAttendanceDate(value?: string | null): string {
  if (!value) return "—";
  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (isoDateMatch) {
    const [, y, m, d] = isoDateMatch;
    const utcDate = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
    if (!Number.isNaN(utcDate.getTime())) {
      return new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      }).format(utcDate);
    }
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return ATTENDANCE_DATE_FORMATTER.format(parsed);
}

export function formatAttendanceDateTime(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return ATTENDANCE_DATETIME_FORMATTER.format(parsed);
}

export function formatLateDurationLabel(
  isLate?: boolean,
  lateMinutes?: number | null,
  hasCheckIn: boolean = true,
): string {
  if (!hasCheckIn) return "—";
  if (!isLate) return "On time";
  const mins =
    typeof lateMinutes === "number" && Number.isFinite(lateMinutes)
      ? Math.max(0, Math.floor(lateMinutes))
      : 0;
  if (mins <= 0) return "On time";
  return `Late ${formatMinutesDuration(mins)}`;
}

export function formatEmployeeDisplayParts(
  record: Pick<
    AttendanceRecord | AttendanceRegularizationItem,
    "employee" | "employeeId"
  > & { employeeName?: string },
): { name: string; code: string | null } {
  const emp = record.employee;
  if (emp) {
    const name = `${emp.firstName ?? ""} ${emp.lastName ?? ""}`.trim();
    return {
      name: name || "Employee information unavailable",
      code: emp.employeeCode || null,
    };
  }
  // Fallback when employee object is not populated by backend
  if (record.employeeName) {
    return {
      name: record.employeeName,
      code: null,
    };
  }
  // Never display raw MongoDB ObjectId - show neutral message instead
  return {
    name: "Employee information unavailable",
    code: null,
  };
}

export type PunchClockPhase =
  | "NOT_PUNCHED_IN"
  | "CHECKED_IN"
  | "ON_BREAK"
  | "CHECKED_OUT"
  | "ON_LEAVE";

export function resolvePunchClockState(
  todayStatus?: TodayAttendanceStatus | null,
): {
  phase: PunchClockPhase;
  label: string;
  variant: AttendanceBadgeVariant;
  canCheckIn: boolean;
  canStartBreak: boolean;
  canEndBreak: boolean;
  canCheckOut: boolean;
} {
  const att = todayStatus?.attendance ?? null;
  const isCheckedIn = Boolean(todayStatus?.isCheckedIn);
  const isOnBreak = Boolean(todayStatus?.isOnBreak);

  if (isCheckedIn && isOnBreak) {
    return {
      phase: "ON_BREAK",
      label: "On Break",
      variant: "warning",
      canCheckIn: false,
      canStartBreak: false,
      canEndBreak: true,
      canCheckOut: true,
    };
  }

  if (isCheckedIn) {
    return {
      phase: "CHECKED_IN",
      label: "Checked In",
      variant: "info",
      canCheckIn: false,
      canStartBreak: true,
      canEndBreak: false,
      canCheckOut: true,
    };
  }

  if (att?.status === "ON_LEAVE") {
    return {
      phase: "ON_LEAVE",
      label: getAttendanceStatusLabel("ON_LEAVE"),
      variant: "secondary",
      canCheckIn: false,
      canStartBreak: false,
      canEndBreak: false,
      canCheckOut: false,
    };
  }

  if (att?.checkOutTime) {
    return {
      phase: "CHECKED_OUT",
      label: `Checked Out (${getAttendanceStatusLabel(att.status)})`,
      variant: getAttendanceStatusVariant(att.status),
      canCheckIn: false,
      canStartBreak: false,
      canEndBreak: false,
      canCheckOut: false,
    };
  }

  if (att?.status === "INCOMPLETE" && att?.checkInTime && !att?.checkOutTime) {
    return {
      phase: "CHECKED_OUT",
      label: getAttendanceStatusLabel(att.status),
      variant: getAttendanceStatusVariant(att.status),
      canCheckIn: false,
      canStartBreak: false,
      canEndBreak: false,
      canCheckOut: false,
    };
  }

  if (att?.status) {
    return {
      phase: "NOT_PUNCHED_IN",
      label: getAttendanceStatusLabel(att.status),
      variant: getAttendanceStatusVariant(att.status),
      canCheckIn: true,
      canStartBreak: false,
      canEndBreak: false,
      canCheckOut: false,
    };
  }

  return {
    phase: "NOT_PUNCHED_IN",
    label: "Not Punched In",
    variant: "secondary",
    canCheckIn: true,
    canStartBreak: false,
    canEndBreak: false,
    canCheckOut: false,
  };
}

export const ATTENDANCE_FILTER_STATUSES: readonly AttendanceStatus[] = [
  "PRESENT",
  "CHECKED_IN",
  "ON_BREAK",
  "LATE",
  "HALF_DAY",
  "INCOMPLETE",
  "ABSENT",
  "ON_LEAVE",
  "WEEK_OFF",
  "HOLIDAY",
  "REGULARIZED",
];

export interface WorkModeCheckInResolution {
  isRemoteAllowed: boolean;
  approvedWorkMode: "WORK_FROM_HOME" | "ON_DUTY" | null;
  availableOptions: Array<{ value: WorkMode; label: string }>;
  effectiveWorkMode: WorkMode;
  remoteBadgeLabel: "Remote Allowed" | "Office Only";
  remoteBadgeVariant: AttendanceBadgeVariant;
  statusMessage: string;
  canRequestWorkMode: boolean;
}

/**
 * Resolves available check-in work modes and user-facing guidance from live backend
 * `TodayAttendanceStatus` + employee `isRemoteAllowed` permission.
 * Preserves backend policy: approved WFH/On Duty request for today is always required
 * before remote check-in options are exposed.
 */
export function resolveWorkModeCheckInState(input: {
  todayStatus?: TodayAttendanceStatus | null;
  isRemoteAllowed?: boolean;
  selectedWorkMode?: WorkMode;
  phase?: PunchClockPhase;
}): WorkModeCheckInResolution {
  const { todayStatus, isRemoteAllowed, selectedWorkMode = "OFFICE", phase } =
    input;
  const resolvedRemoteAllowed = Boolean(
    todayStatus?.isRemoteAllowed ?? isRemoteAllowed,
  );
  const rawApproved = todayStatus?.approvedWorkMode ?? null;
  const approvedWorkMode =
    rawApproved === "WORK_FROM_HOME" || rawApproved === "ON_DUTY"
      ? rawApproved
      : null;
  const approvedReq = todayStatus?.approvedWorkModeRequest ?? null;

  const availableOptions: Array<{ value: WorkMode; label: string }> = [
    { value: "OFFICE", label: "Office" },
  ];
  if (approvedWorkMode === "WORK_FROM_HOME") {
    availableOptions.push({
      value: "WORK_FROM_HOME",
      label: "Work From Home (Approved)",
    });
  } else if (approvedWorkMode === "ON_DUTY") {
    availableOptions.push({
      value: "ON_DUTY",
      label: "On Duty (Approved)",
    });
  }

  let effectiveWorkMode: WorkMode = "OFFICE";
  if (
    selectedWorkMode === "WORK_FROM_HOME" &&
    approvedWorkMode === "WORK_FROM_HOME"
  ) {
    effectiveWorkMode = "WORK_FROM_HOME";
  } else if (
    selectedWorkMode === "ON_DUTY" &&
    approvedWorkMode === "ON_DUTY"
  ) {
    effectiveWorkMode = "ON_DUTY";
  }

  let statusMessage: string;
  if (phase === "ON_LEAVE") {
    statusMessage = "You are marked on approved leave today.";
  } else if (approvedWorkMode === "WORK_FROM_HOME") {
    statusMessage =
      "Work From Home is approved for today. You can check in without office IP/GPS verification.";
  } else if (approvedWorkMode === "ON_DUTY") {
    statusMessage = `On Duty is approved for today${approvedReq?.destination ? ` (${approvedReq.destination})` : ""}. You can check in without office IP/GPS verification.`;
  } else if (resolvedRemoteAllowed) {
    statusMessage =
      "Remote attendance is enabled on your profile. Submit and get approval for a WFH or On Duty request for today to unlock remote check-in.";
  } else {
    statusMessage =
      "Office check-in is active. WFH / On Duty requires an approved request for today.";
  }

  return {
    isRemoteAllowed: resolvedRemoteAllowed,
    approvedWorkMode,
    availableOptions,
    effectiveWorkMode,
    remoteBadgeLabel: resolvedRemoteAllowed ? "Remote Allowed" : "Office Only",
    remoteBadgeVariant: resolvedRemoteAllowed ? "success" : "secondary",
    statusMessage,
    canRequestWorkMode: resolvedRemoteAllowed && !approvedWorkMode && phase !== "ON_LEAVE",
  };
}

export interface BreakDisplayMetrics {
  actualBreakMinutes: number;
  policyBreakMinutes: number | null;
  hasPolicyBreakAdjustment: boolean;
  actualWorkMinutes: number | null;
  countedWorkMinutes: number;
}

/**
 * Separates actual employee break duration from policy-adjusted break deductions
 * so UI components never label a shift baseline floor as an actual punched break.
 */
export function resolveBreakDisplayMetrics(
  record: Pick<
    AttendanceRecord,
    "totalBreakMinutes" | "effectiveBreakMinutes" | "actualWorkMinutes" | "totalWorkMinutes"
  >,
): BreakDisplayMetrics {
  const actualBreakMinutes = Math.max(0, record.totalBreakMinutes ?? 0);
  const policyBreakMinutes =
    typeof record.effectiveBreakMinutes === "number"
      ? Math.max(0, record.effectiveBreakMinutes)
      : null;
  const hasPolicyBreakAdjustment =
    policyBreakMinutes !== null && policyBreakMinutes > actualBreakMinutes;
  const actualWorkMinutes =
    typeof record.actualWorkMinutes === "number"
      ? Math.max(0, record.actualWorkMinutes)
      : null;
  const countedWorkMinutes = Math.max(0, record.totalWorkMinutes ?? 0);

  return {
    actualBreakMinutes,
    policyBreakMinutes,
    hasPolicyBreakAdjustment,
    actualWorkMinutes,
    countedWorkMinutes,
  };
}

export interface RegularizationRowActionState {
  isOwnRequest: boolean;
  canShowApproveReject: boolean;
  showOwnPendingIndicator: boolean;
}

/**
 * Resolves row-level review action visibility for an attendance regularization request.
 * Prevents self-review actions in the UI while keeping request details and status visible.
 */
export function resolveRegularizationRowActionState(input: {
  canApprove: boolean;
  status: string;
  employeeId?: string | null;
  currentEmployeeId?: string | null;
}): RegularizationRowActionState {
  const isOwnRequest = Boolean(
    input.currentEmployeeId &&
      input.employeeId &&
      input.employeeId === input.currentEmployeeId,
  );
  const isPending = input.status === "PENDING";
  return {
    isOwnRequest,
    canShowApproveReject: input.canApprove && isPending && !isOwnRequest,
    showOwnPendingIndicator: input.canApprove && isPending && isOwnRequest,
  };
}

export const HR_RESOLVABLE_ATTENDANCE_STATUSES: ReadonlySet<AttendanceStatus> =
  new Set<AttendanceStatus>(["ABSENT", "INCOMPLETE"]);

/**
 * HR-only action gate for single-record attendance resolution (`PATCH /attendance/:id/resolve`).
 * Never exposes resolution controls on ESS My Calendar, on an HR user's own attendance row,
 * or for non-ABSENT/INCOMPLETE records.
 */
export function canResolveAttendanceRow(input: {
  canEditAttendance: boolean;
  showMyCalendar: boolean;
  currentEmployeeId?: string | null;
  record: Pick<AttendanceRecord, "status" | "deletedAt"> & {
    employeeId?: string | null;
  };
}): boolean {
  if (!input.canEditAttendance || input.showMyCalendar) {
    return false;
  }
  if (input.record.deletedAt) {
    return false;
  }
  if (
    input.currentEmployeeId &&
    input.record.employeeId &&
    input.record.employeeId === input.currentEmployeeId
  ) {
    return false;
  }
  return HR_RESOLVABLE_ATTENDANCE_STATUSES.has(input.record.status);
}

export function isHrResolvedAttendance(
  record?: Pick<AttendanceRecord, "resolutionSource"> | null,
): boolean {
  return record?.resolutionSource === HR_RESOLUTION_SOURCE;
}

export interface AttendanceOffDayBadgeInfo {
  label: string;
  detail: string | null;
  isSunday: boolean;
  isWeeklyOff: boolean;
  isHoliday: boolean;
}

function isSundayDateString(dateStr?: string | null): boolean {
  if (!dateStr) return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) return false;
  const [, y, m, d] = match;
  return new Date(Date.UTC(Number(y), Number(m) - 1, Number(d))).getUTCDay() === 0;
}

/**
 * Resolves a human-readable off-day indicator for HR views from backend `offDayContext`
 * (or legacy WEEK_OFF / HOLIDAY status fallback).
 */
export function getAttendanceOffDayBadge(
  record?: Pick<
    AttendanceRecord,
    "attendanceDate" | "status" | "offDayContext"
  > | null,
): AttendanceOffDayBadgeInfo | null {
  if (!record) return null;
  const ctx = record.offDayContext;
  const isWeeklyOff = Boolean(ctx?.isWeeklyOff || record.status === "WEEK_OFF");
  const isHoliday = Boolean(ctx?.isHoliday || record.status === "HOLIDAY");
  if (!isWeeklyOff && !isHoliday) {
    return null;
  }

  const isSunday = isWeeklyOff && isSundayDateString(record.attendanceDate);
  const weeklyOffLabel = isSunday ? "Sunday · Weekly Off" : "Weekly Off";
  const holidayLabel = ctx?.holidayName ? `Holiday (${ctx.holidayName})` : "Holiday";

  let label: string;
  if (isWeeklyOff && isHoliday) {
    label = `${weeklyOffLabel} · ${holidayLabel}`;
  } else if (isWeeklyOff) {
    label = weeklyOffLabel;
  } else {
    label = holidayLabel;
  }

  return {
    label,
    detail: ctx?.holidayName ?? null,
    isSunday,
    isWeeklyOff,
    isHoliday,
  };
}

export interface ResolveAttendanceErrorClassification {
  status: number | undefined;
  title: string;
  message: string;
  requiresRefresh: boolean;
  isRetryable: boolean;
}

export function classifyResolveAttendanceError(
  error: unknown,
): ResolveAttendanceErrorClassification {
  const status = getErrorStatus(error);
  const rawMessage = getErrorMessage(error);

  if (status === 400) {
    return {
      status,
      title: "Validation failed",
      message: rawMessage,
      requiresRefresh: false,
      isRetryable: false,
    };
  }
  if (status === 401) {
    return {
      status,
      title: "Session expired",
      message:
        rawMessage ||
        "Your session expired. Sign in again before resolving this attendance record.",
      requiresRefresh: false,
      isRetryable: false,
    };
  }
  if (status === 403) {
    return {
      status,
      title: "Permission or branch access denied",
      message: rawMessage,
      requiresRefresh: false,
      isRetryable: false,
    };
  }
  if (status === 404) {
    return {
      status,
      title: "Attendance record unavailable",
      message:
        rawMessage ||
        "This attendance record no longer exists or was deleted.",
      requiresRefresh: true,
      isRetryable: false,
    };
  }
  if (status === 409) {
    const lower = rawMessage.toLowerCase();
    const isPayrollLock = lower.includes("payroll");
    return {
      status,
      title: isPayrollLock
        ? "Locked by payroll period"
        : "Concurrent update conflict",
      message: rawMessage,
      requiresRefresh: !isPayrollLock,
      isRetryable: false,
    };
  }
  if (status !== undefined && status >= 500) {
    return {
      status,
      title: "Server error while resolving attendance",
      message:
        rawMessage ||
        "Unable to resolve the attendance record right now. Verify and retry.",
      requiresRefresh: false,
      isRetryable: true,
    };
  }
  return {
    status,
    title: "Resolution failed",
    message: rawMessage,
    requiresRefresh: false,
    isRetryable: true,
  };
}
