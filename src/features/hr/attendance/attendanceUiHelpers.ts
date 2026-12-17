import {
  ATTENDANCE_STATUS_LABELS,
  WORK_MODE_LABELS,
  formatMinutesDuration,
  type WorkModeValue,
} from "@/schemas/attendance.schema";
import type {
  AttendanceRecord,
  AttendanceRegularizationItem,
  AttendanceStatus,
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

export function formatAttendanceTime(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return ATTENDANCE_TIME_FORMATTER.format(parsed);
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
): string {
  if (!isLate) return "On time";
  const mins = typeof lateMinutes === "number" ? Math.max(0, lateMinutes) : 0;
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
