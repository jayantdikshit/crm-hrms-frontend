import { z } from "zod";
import { OBJECT_ID_REGEX } from "@/schemas/employee.schema";
import { isValidIsoCalendarDate } from "@/schemas/date.utils";

export const OFFICE_VERIFICATION_MODES = ["IP_ONLY", "GPS_ONLY"] as const;
export type OfficeVerificationModeValue =
  (typeof OFFICE_VERIFICATION_MODES)[number];

export const WORK_MODES = ["OFFICE", "WORK_FROM_HOME", "ON_DUTY"] as const;
export type WorkModeValue = (typeof WORK_MODES)[number];

export const ATTENDANCE_SOURCES = [
  "WEB",
  "MOBILE",
  "BIOMETRIC",
  "REGULARIZED",
  "ADMIN_MANUAL",
  "SYSTEM",
] as const;

export const BREAK_TYPES = ["LUNCH", "TEA", "PERSONAL", "OTHER"] as const;
export type BreakTypeValue = (typeof BREAK_TYPES)[number];

export const REGULARIZATION_TYPES = [
  "TIME_CORRECTION",
  "FORGOT_PUNCH",
  "ON_DUTY",
] as const;
export type RegularizationTypeValue = (typeof REGULARIZATION_TYPES)[number];

export const REGULARIZATION_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
] as const;
export type RegularizationStatusValue =
  (typeof REGULARIZATION_STATUSES)[number];

export const REGULARIZATION_SCOPES = ["me", "team", "org"] as const;
export type RegularizationScopeValue = (typeof REGULARIZATION_SCOPES)[number];

export const ATTENDANCE_STATUS_LABELS: Record<string, string> = {
  CHECKED_IN: "Checked In",
  ON_BREAK: "On Break",
  PRESENT: "Present",
  LATE: "Late",
  HALF_DAY: "Half Day",
  ABSENT: "Absent",
  ON_LEAVE: "On Leave",
  WEEK_OFF: "Weekly Off",
  HOLIDAY: "Holiday",
  INCOMPLETE: "Incomplete",
  REGULARIZED: "Regularized",
};

export const WORK_MODE_LABELS: Record<WorkModeValue, string> = {
  OFFICE: "Office",
  WORK_FROM_HOME: "Work From Home",
  ON_DUTY: "On Duty",
};

export const BREAK_TYPE_LABELS: Record<BreakTypeValue, string> = {
  LUNCH: "Lunch Break",
  TEA: "Tea Break",
  PERSONAL: "Personal Break",
  OTHER: "Other Break",
};

export const REGULARIZATION_TYPE_LABELS: Record<
  RegularizationTypeValue,
  string
> = {
  TIME_CORRECTION: "Time Correction",
  FORGOT_PUNCH: "Forgot Punch",
  ON_DUTY: "On Duty",
};

export const REGULARIZATION_STATUS_LABELS: Record<
  RegularizationStatusValue,
  string
> = {
  PENDING: "Pending Review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

export const MAX_BREAKS_PER_DAY = 3;
export const REGULARIZATION_MAX_PAST_DAYS = 7;
export const MAX_MANUAL_SHIFT_BUFFER_MINUTES = 360; // Matches backend MAX_POST_SHIFT_CHECKOUT_WINDOW_MINUTES (6h)
export const MAX_MANUAL_PUNCH_SPAN_MINUTES = 24 * 60;
export const HR_RESOLUTION_SOURCE = "HR_SINGLE_RECORD_RESOLUTION" as const;
export const HR_RESOLUTION_REASON_MIN_LENGTH = 5;
export const HR_RESOLUTION_REASON_MAX_LENGTH = 300;
export const HR_RESOLUTION_BREAK_NOTE_MAX_LENGTH = 200;

export const DEFAULT_ATTENDANCE_TIMEZONE = "Asia/Kolkata";

const HH_MM_TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATETIME_LOCAL_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

export function parseWallClockMinutes(value?: string | null): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  const match = trimmed.match(HH_MM_TIME_REGEX);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export interface ManualAttendanceShiftLike {
  id: string;
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  isOvernight: boolean;
  isDefault?: boolean;
  isActive?: boolean;
}

export interface ResolvedManualShiftContext<
  TShift extends ManualAttendanceShiftLike = ManualAttendanceShiftLike,
> {
  employeeDefaultShift: TShift | null;
  employeeDefaultSource: "ASSIGNED" | "ORG_DEFAULT" | "UNAVAILABLE";
  effectiveShift: TShift | null;
  isOverride: boolean;
  allowOvernightCheckout: boolean;
}

export function resolveManualShiftContext<
  TShift extends ManualAttendanceShiftLike,
>(params: {
  shifts: TShift[];
  employeeShiftId?: string | null;
  overrideShiftId?: string | null;
}): ResolvedManualShiftContext<TShift> {
  const activeShifts = params.shifts.filter((s) => s.isActive !== false);
  const assignedShift = params.employeeShiftId
    ? (activeShifts.find((s) => s.id === params.employeeShiftId) ?? null)
    : null;
  const orgDefaultShift = activeShifts.find((s) => s.isDefault) ?? null;
  const employeeDefaultShift = assignedShift ?? orgDefaultShift;
  const employeeDefaultSource: "ASSIGNED" | "ORG_DEFAULT" | "UNAVAILABLE" =
    assignedShift
      ? "ASSIGNED"
      : orgDefaultShift
        ? "ORG_DEFAULT"
        : "UNAVAILABLE";

  const explicitShift = params.overrideShiftId
    ? (activeShifts.find((s) => s.id === params.overrideShiftId) ?? null)
    : null;
  const effectiveShift = explicitShift ?? employeeDefaultShift;

  return {
    employeeDefaultShift,
    employeeDefaultSource,
    effectiveShift,
    isOverride: Boolean(explicitShift),
    allowOvernightCheckout: Boolean(effectiveShift?.isOvernight),
  };
}

export function validateManualAttendanceAgainstShift(params: {
  checkInTime: string;
  checkOutTime?: string;
  resolvedShift: ManualAttendanceShiftLike | null;
}):
  | { valid: true }
  | {
      valid: false;
      field: "checkInTime" | "checkOutTime";
      message: string;
    } {
  const checkInMin = parseWallClockMinutes(params.checkInTime);
  if (checkInMin === null) {
    return {
      valid: false,
      field: "checkInTime",
      message: "Enter a valid check-in time (HH:mm).",
    };
  }

  const trimmedOut = params.checkOutTime?.trim();
  const checkOutMinRaw = trimmedOut ? parseWallClockMinutes(trimmedOut) : null;
  if (trimmedOut && checkOutMinRaw === null) {
    return {
      valid: false,
      field: "checkOutTime",
      message: "Enter a valid check-out time (HH:mm).",
    };
  }

  const shift = params.resolvedShift;
  const allowOvernightCheckout = Boolean(shift?.isOvernight);

  if (
    checkOutMinRaw !== null &&
    !allowOvernightCheckout &&
    checkOutMinRaw <= checkInMin
  ) {
    return {
      valid: false,
      field: "checkOutTime",
      message: "Check-out time must be later than check-in time for day shifts.",
    };
  }

  if (!shift) {
    return { valid: true };
  }

  const shiftStartMin = parseWallClockMinutes(shift.startTime);
  const shiftEndMinRaw = parseWallClockMinutes(shift.endTime);
  if (shiftStartMin === null || shiftEndMinRaw === null) {
    return { valid: true };
  }

  const shiftEndMin = shiftEndMinRaw + (shift.isOvernight ? 24 * 60 : 0);
  const effectiveCheckOutMin =
    checkOutMinRaw === null
      ? null
      : checkOutMinRaw +
        (shift.isOvernight && checkOutMinRaw <= checkInMin ? 24 * 60 : 0);

  if (effectiveCheckOutMin !== null && effectiveCheckOutMin <= checkInMin) {
    return {
      valid: false,
      field: "checkOutTime",
      message: "Check-out time must be later than check-in time.",
    };
  }

  if (
    effectiveCheckOutMin !== null &&
    effectiveCheckOutMin - checkInMin > MAX_MANUAL_PUNCH_SPAN_MINUTES
  ) {
    return {
      valid: false,
      field: "checkOutTime",
      message: "Total duration between check-in and check-out cannot exceed 24 hours.",
    };
  }

  const allowableStart = shiftStartMin - MAX_MANUAL_SHIFT_BUFFER_MINUTES;
  const allowableEnd = shiftEndMin + MAX_MANUAL_SHIFT_BUFFER_MINUTES;

  if (checkInMin < allowableStart || checkInMin > allowableEnd) {
    return {
      valid: false,
      field: "checkInTime",
      message: `Check-in time (${params.checkInTime}) does not align with resolved shift ${shift.name} (${shift.code}, ${shift.startTime}–${shift.endTime}). Adjust the punch times or select an explicit Shift Override.`,
    };
  }

  if (
    effectiveCheckOutMin !== null &&
    (effectiveCheckOutMin < allowableStart || effectiveCheckOutMin > allowableEnd)
  ) {
    return {
      valid: false,
      field: "checkOutTime",
      message: `Check-out time (${trimmedOut}) does not align with resolved shift ${shift.name} (${shift.code}, ${shift.startTime}–${shift.endTime}). Adjust the punch times or select an explicit Shift Override.`,
    };
  }

  return { valid: true };
}

export const AdminManualAttendanceFormSchema = z.object({
  employeeId: z
    .string()
    .trim()
    .regex(OBJECT_ID_REGEX, "Select an employee before recording attendance."),
  attendanceDate: z
    .string()
    .trim()
    .refine(
      isValidIsoCalendarDate,
      "Please enter a valid attendance date in YYYY-MM-DD format.",
    ),
  checkInTime: z
    .string()
    .trim()
    .regex(HH_MM_TIME_REGEX, "Enter a valid check-in time (HH:mm)."),
  checkOutTime: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || HH_MM_TIME_REGEX.test(v),
      "Enter a valid check-out time (HH:mm).",
    ),
  shiftId: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || OBJECT_ID_REGEX.test(v),
      "Invalid Shift Override identifier.",
    ),
  workMode: z.enum(WORK_MODES),
  notes: z
    .string()
    .max(200, "HR Audit Notes cannot exceed 200 characters."),
});

export type AdminManualAttendanceFormValues = z.infer<
  typeof AdminManualAttendanceFormSchema
>;

export const AdminManualAttendanceSchema = z
  .object({
    employeeId: z.string().trim().regex(OBJECT_ID_REGEX),
    attendanceDate: z
      .string()
      .trim()
      .refine(isValidIsoCalendarDate, "Invalid attendanceDate"),
    checkInTime: z.string().trim().min(1),
    checkOutTime: z.string().trim().min(1).optional(),
    shiftId: z.string().trim().regex(OBJECT_ID_REGEX).optional(),
    workMode: z.enum(WORK_MODES).optional(),
    notes: z.string().trim().max(200).optional(),
  })
  .strict();

export type AdminManualAttendancePayload = z.infer<
  typeof AdminManualAttendanceSchema
>;

export function buildAdminManualAttendancePayload(
  values: AdminManualAttendanceFormValues,
): AdminManualAttendancePayload {
  const parsed = AdminManualAttendanceFormSchema.parse(values);
  const checkOutTime = parsed.checkOutTime.trim();
  const shiftId = parsed.shiftId.trim();
  const notes = parsed.notes.trim();

  return AdminManualAttendanceSchema.parse({
    employeeId: parsed.employeeId,
    attendanceDate: parsed.attendanceDate,
    checkInTime: parsed.checkInTime,
    ...(checkOutTime ? { checkOutTime } : {}),
    ...(shiftId ? { shiftId } : {}),
    workMode: parsed.workMode,
    ...(notes ? { notes } : {}),
  });
}

export const GeoLocationInputSchema = z
  .object({
    latitude: z
      .number()
      .finite("Latitude must be a finite number")
      .min(-90, "Latitude must be between -90 and 90")
      .max(90, "Latitude must be between -90 and 90"),
    longitude: z
      .number()
      .finite("Longitude must be a finite number")
      .min(-180, "Longitude must be between -180 and 180")
      .max(180, "Longitude must be between -180 and 180"),
    accuracyMeters: z
      .number()
      .finite("GPS accuracy must be a finite number")
      .min(0, "GPS accuracy must be non-negative")
      .optional(),
    address: z.string().trim().max(200).optional(),
  })
  .strict();

export const CheckInSchema = z
  .object({
    workMode: z.enum(WORK_MODES).optional(),
    source: z.enum(ATTENDANCE_SOURCES).optional(),
    location: GeoLocationInputSchema.optional(),
    notes: z.string().trim().max(200, "Notes cannot exceed 200 characters").optional(),
  })
  .strict();

export const CheckOutSchema = z
  .object({
    source: z.enum(ATTENDANCE_SOURCES).optional(),
    location: GeoLocationInputSchema.optional(),
    notes: z.string().trim().max(200, "Notes cannot exceed 200 characters").optional(),
  })
  .strict();

export const StartBreakSchema = z
  .object({
    type: z.enum(BREAK_TYPES).optional(),
    note: z.string().trim().max(200, "Break note cannot exceed 200 characters").optional(),
  })
  .strict();

export const EndBreakSchema = z
  .object({
    note: z.string().trim().max(200, "Break note cannot exceed 200 characters").optional(),
  })
  .strict();

export const CreateRegularizationFormSchema = z
  .object({
    attendanceDate: z
      .string()
      .trim()
      .refine(
        isValidIsoCalendarDate,
        "Please enter a valid attendance date in YYYY-MM-DD format",
      ),
    type: z.enum(REGULARIZATION_TYPES).optional(),
    requestedCheckInTime: z.string().trim().optional().nullable(),
    requestedCheckOutTime: z.string().trim().optional().nullable(),
    reason: z
      .string()
      .trim()
      .min(5, "Reason must be at least 5 characters")
      .max(500, "Reason cannot exceed 500 characters"),
    attendanceId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, "Invalid attendance record identifier")
      .optional(),
  })
  .refine(
    (data) =>
      Boolean(data.requestedCheckInTime?.trim()) ||
      Boolean(data.requestedCheckOutTime?.trim()),
    {
      message:
        "Provide at least a requested check-in or check-out time.",
      path: ["requestedCheckInTime"],
    },
  );

export const CreateRegularizationSchema = z
  .object({
    attendanceDate: z
      .string()
      .trim()
      .refine(isValidIsoCalendarDate, "Invalid attendanceDate"),
    type: z.enum(REGULARIZATION_TYPES).optional(),
    requestedCheckInTime: z.string().trim().min(1).optional().nullable(),
    requestedCheckOutTime: z.string().trim().min(1).optional().nullable(),
    reason: z.string().trim().min(5).max(500),
    attendanceId: z.string().trim().regex(OBJECT_ID_REGEX).optional(),
  })
  .strict()
  .refine(
    (data) =>
      Boolean(data.requestedCheckInTime?.trim()) ||
      Boolean(data.requestedCheckOutTime?.trim()),
    {
      message:
        "At least one of requestedCheckInTime or requestedCheckOutTime is required",
      path: ["requestedCheckInTime"],
    },
  );

export type CreateRegularizationFormValues = z.infer<
  typeof CreateRegularizationFormSchema
>;
export type CreateRegularizationPayload = z.infer<
  typeof CreateRegularizationSchema
>;

export function buildCreateRegularizationPayload(
  values: CreateRegularizationFormValues,
): CreateRegularizationPayload {
  const parsed = CreateRegularizationFormSchema.parse(values);
  const checkIn = parsed.requestedCheckInTime?.trim();
  const checkOut = parsed.requestedCheckOutTime?.trim();
  const attId = parsed.attendanceId?.trim();

  return CreateRegularizationSchema.parse({
    attendanceDate: parsed.attendanceDate,
    ...(parsed.type ? { type: parsed.type } : {}),
    ...(checkIn ? { requestedCheckInTime: checkIn } : {}),
    ...(checkOut ? { requestedCheckOutTime: checkOut } : {}),
    reason: parsed.reason,
    ...(attId ? { attendanceId: attId } : {}),
  });
}

export const ListRegularizationQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    employeeId: z.string().trim().regex(OBJECT_ID_REGEX).optional(),
    status: z.enum(REGULARIZATION_STATUSES).optional(),
    startDate: z
      .string()
      .trim()
      .refine(isValidIsoCalendarDate, "Invalid startDate")
      .optional(),
    endDate: z
      .string()
      .trim()
      .refine(isValidIsoCalendarDate, "Invalid endDate")
      .optional(),
    scope: z.enum(REGULARIZATION_SCOPES).optional(),
  })
  .strict();

export type ListRegularizationQuery = z.infer<
  typeof ListRegularizationQuerySchema
>;

export function normalizeRegularizationQueryParams(
  params?: Partial<ListRegularizationQuery>,
): ListRegularizationQuery {
  if (!params) return {};
  const empId = params.employeeId?.trim();
  const status = typeof params.status === "string" ? params.status.trim() : undefined;
  const startDate = params.startDate?.trim();
  const endDate = params.endDate?.trim();
  const scope = typeof params.scope === "string" ? params.scope.trim() : undefined;

  return ListRegularizationQuerySchema.parse({
    ...(params.page !== undefined ? { page: params.page } : {}),
    ...(params.limit !== undefined ? { limit: params.limit } : {}),
    ...(empId ? { employeeId: empId } : {}),
    ...(status ? { status } : {}),
    ...(startDate ? { startDate } : {}),
    ...(endDate ? { endDate } : {}),
    ...(scope ? { scope } : {}),
  });
}

export function getAttendanceMonthDateRange(
  year: number,
  month: number,
): { startDate: string; endDate: string } {
  const safeYear = Number.isInteger(year) ? year : new Date().getFullYear();
  const safeMonth =
    Number.isInteger(month) && month >= 1 && month <= 12
      ? month
      : new Date().getMonth() + 1;
  const monthStr = String(safeMonth).padStart(2, "0");
  const lastDay = new Date(Date.UTC(safeYear, safeMonth, 0)).getUTCDate();
  return {
    startDate: `${safeYear}-${monthStr}-01`,
    endDate: `${safeYear}-${monthStr}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function formatMinutesDuration(mins?: number | null): string {
  if (typeof mins !== "number" || !Number.isFinite(mins) || mins <= 0) {
    return "0m";
  }
  const safe = Math.floor(mins);
  if (safe <= 0) return "0m";
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

// ── WFH & ON DUTY WORK MODE REQUESTS ────────────────────────────────────────

export const WORK_MODE_REQUEST_TYPES = ["WFH", "ON_DUTY"] as const;
export type WorkModeRequestTypeValue = (typeof WORK_MODE_REQUEST_TYPES)[number];

export const WORK_MODE_REQUEST_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
] as const;
export type WorkModeRequestStatusValue =
  (typeof WORK_MODE_REQUEST_STATUSES)[number];

export const WORK_MODE_REQUEST_TYPE_LABELS: Record<
  WorkModeRequestTypeValue,
  string
> = {
  WFH: "Work From Home",
  ON_DUTY: "On Duty",
};

export const WORK_MODE_REQUEST_STATUS_LABELS: Record<
  WorkModeRequestStatusValue,
  string
> = {
  PENDING: "Pending Approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

export const WORK_MODE_REQUEST_MAX_DAYS = 60;

export const CreateWorkModeRequestFormSchema = z
  .object({
    requestType: z.enum(WORK_MODE_REQUEST_TYPES),
    startDate: z
      .string()
      .trim()
      .refine(
        isValidIsoCalendarDate,
        "Please enter a valid start date in YYYY-MM-DD format",
      ),
    endDate: z
      .string()
      .trim()
      .refine(
        (val) => !val || isValidIsoCalendarDate(val),
        "Please enter a valid end date in YYYY-MM-DD format",
      )
      .optional(),
    reason: z
      .string()
      .trim()
      .min(5, "Reason must be at least 5 characters")
      .max(500, "Reason cannot exceed 500 characters"),
    purpose: z
      .string()
      .trim()
      .max(200, "Purpose cannot exceed 200 characters")
      .optional(),
    destination: z
      .string()
      .trim()
      .max(200, "Destination cannot exceed 200 characters")
      .optional(),
    attachmentUrl: z
      .string()
      .trim()
      .max(500, "Attachment URL cannot exceed 500 characters")
      .optional(),
  })
  .superRefine((data, ctx) => {
    const effectiveEnd = data.endDate?.trim() || data.startDate;
    if (data.startDate > effectiveEnd) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "End date must be on or after start date",
        path: ["endDate"],
      });
    } else if (
      isValidIsoCalendarDate(data.startDate) &&
      isValidIsoCalendarDate(effectiveEnd)
    ) {
      const startMs = Date.parse(`${data.startDate}T00:00:00Z`);
      const endMs = Date.parse(`${effectiveEnd}T00:00:00Z`);
      const days = Math.round((endMs - startMs) / (24 * 60 * 60 * 1000)) + 1;
      if (days > WORK_MODE_REQUEST_MAX_DAYS) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Request range cannot exceed ${WORK_MODE_REQUEST_MAX_DAYS} days`,
          path: ["endDate"],
        });
      }
    }

    if (data.requestType === "ON_DUTY") {
      if (!data.purpose?.trim() || data.purpose.trim().length < 3) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Purpose is required for On Duty requests (min 3 characters)",
          path: ["purpose"],
        });
      }
      if (!data.destination?.trim() || data.destination.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Destination / client site is required for On Duty requests (min 2 characters)",
          path: ["destination"],
        });
      }
    }
  });

export const CreateWorkModeRequestSchema = z
  .object({
    requestType: z.enum(WORK_MODE_REQUEST_TYPES),
    startDate: z.string().trim().refine(isValidIsoCalendarDate, "Invalid startDate"),
    endDate: z
      .string()
      .trim()
      .refine(isValidIsoCalendarDate, "Invalid endDate")
      .optional(),
    reason: z.string().trim().min(5).max(500),
    purpose: z.string().trim().min(3).max(200).optional(),
    destination: z.string().trim().min(2).max(200).optional(),
    attachmentUrl: z.string().trim().max(500).optional(),
  })
  .strict();

export type CreateWorkModeRequestFormValues = z.infer<
  typeof CreateWorkModeRequestFormSchema
>;
export type CreateWorkModeRequestPayload = z.infer<
  typeof CreateWorkModeRequestSchema
>;

export function buildCreateWorkModeRequestPayload(
  values: CreateWorkModeRequestFormValues,
): CreateWorkModeRequestPayload {
  const parsed = CreateWorkModeRequestFormSchema.parse(values);
  const endDate = parsed.endDate?.trim() || parsed.startDate;
  const attachmentUrl = parsed.attachmentUrl?.trim();
  const purpose = parsed.purpose?.trim();
  const destination = parsed.destination?.trim();

  return CreateWorkModeRequestSchema.parse({
    requestType: parsed.requestType,
    startDate: parsed.startDate,
    endDate,
    reason: parsed.reason,
    ...(parsed.requestType === "ON_DUTY"
      ? {
          purpose,
          destination,
        }
      : {}),
    ...(attachmentUrl ? { attachmentUrl } : {}),
  });
}

export const ListWorkModeRequestQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    requestType: z.enum(WORK_MODE_REQUEST_TYPES).optional(),
    status: z.enum(WORK_MODE_REQUEST_STATUSES).optional(),
    employeeId: z.string().trim().regex(OBJECT_ID_REGEX).optional(),
    startDate: z
      .string()
      .trim()
      .refine(isValidIsoCalendarDate, "Invalid startDate")
      .optional(),
    endDate: z
      .string()
      .trim()
      .refine(isValidIsoCalendarDate, "Invalid endDate")
      .optional(),
    scope: z.enum(["team", "org"]).optional(),
  })
  .strict();

export type ListWorkModeRequestQuery = z.infer<
  typeof ListWorkModeRequestQuerySchema
>;

export function normalizeWorkModeRequestQueryParams(
  params?: Partial<ListWorkModeRequestQuery>,
): ListWorkModeRequestQuery {
  if (!params) return {};
  const empId = params.employeeId?.trim();
  const requestType =
    typeof params.requestType === "string"
      ? params.requestType.trim()
      : undefined;
  const status =
    typeof params.status === "string" ? params.status.trim() : undefined;
  const startDate = params.startDate?.trim();
  const endDate = params.endDate?.trim();
  const scope =
    typeof params.scope === "string" ? params.scope.trim() : undefined;

  return ListWorkModeRequestQuerySchema.parse({
    ...(params.page !== undefined ? { page: params.page } : {}),
    ...(params.limit !== undefined ? { limit: params.limit } : {}),
    ...(requestType ? { requestType } : {}),
    ...(status ? { status } : {}),
    ...(empId ? { employeeId: empId } : {}),
    ...(startDate ? { startDate } : {}),
    ...(endDate ? { endDate } : {}),
    ...(scope ? { scope } : {}),
  });
}

// ── HR SINGLE-RECORD ATTENDANCE RESOLUTION ──────────────────────────────────

function stripHtmlTagsAndTrim(value: string): string {
  return value.replace(/<[^>]*>/g, "").trim();
}

export function getNextCalendarDate(dateStr: string): string {
  if (!isValidIsoCalendarDate(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split("-").map(Number);
  const nextUtc = new Date(Date.UTC(y, m - 1, d + 1));
  const yy = nextUtc.getUTCFullYear();
  const mm = String(nextUtc.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(nextUtc.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function getZonedDateParts(
  date: Date,
  timeZone: string,
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(date);
  const readPart = (type: Intl.DateTimeFormatPartTypes): number => {
    const found = parts.find((p) => p.type === type)?.value;
    return Number(found ?? "0");
  };
  const hourVal = readPart("hour");
  return {
    year: readPart("year"),
    month: readPart("month"),
    day: readPart("day"),
    hour: hourVal === 24 ? 0 : hourVal,
    minute: readPart("minute"),
    second: readPart("second"),
  };
}

export function formatIsoToZonedDateTimeLocal(
  isoValue?: string | null,
  timeZone: string = DEFAULT_ATTENDANCE_TIMEZONE,
): string {
  if (!isoValue) return "";
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) return "";
  const safeTz = timeZone.trim() || DEFAULT_ATTENDANCE_TIMEZONE;
  try {
    const p = getZonedDateParts(parsed, safeTz);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
  } catch {
    return "";
  }
}

function formatOffsetSuffix(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(Math.round(offsetMinutes));
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `${sign}${hh}:${mm}`;
}

/**
 * Converts a branch-local `YYYY-MM-DDTHH:mm[:ss]` input into an epoch + offset ISO string
 * anchored to `timeZone`, matching backend `AttendanceCalculationUtil.parsePunchTimestamp`.
 */
export function parseZonedDateTimeLocal(
  localValue: string,
  timeZone: string = DEFAULT_ATTENDANCE_TIMEZONE,
): { epochMs: number; localDate: string; offsetIso: string } | null {
  const trimmed = localValue.trim();
  const match = DATETIME_LOCAL_REGEX.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? "0");
  const localDate = `${match[1]}-${match[2]}-${match[3]}`;
  if (!isValidIsoCalendarDate(localDate)) return null;

  const safeTz = timeZone.trim() || DEFAULT_ATTENDANCE_TIMEZONE;
  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);

  const computeOffsetMs = (candidateUtcMs: number): number => {
    const zoned = getZonedDateParts(new Date(candidateUtcMs), safeTz);
    const zonedAsUtc = Date.UTC(
      zoned.year,
      zoned.month - 1,
      zoned.day,
      zoned.hour,
      zoned.minute,
      zoned.second,
    );
    return zonedAsUtc - candidateUtcMs;
  };

  let offsetMs = computeOffsetMs(targetAsUtc);
  let epochMs = targetAsUtc - offsetMs;
  const refinedOffsetMs = computeOffsetMs(epochMs);
  if (refinedOffsetMs !== offsetMs) {
    offsetMs = refinedOffsetMs;
    epochMs = targetAsUtc - offsetMs;
  }

  const pad = (n: number) => String(n).padStart(2, "0");
  const offsetSuffix = formatOffsetSuffix(offsetMs / 60000);
  const offsetIso = `${localDate}T${pad(hour)}:${pad(minute)}:${pad(second)}${offsetSuffix}`;
  return { epochMs, localDate, offsetIso };
}

export const ResolveAttendanceBreakFormSchema = z.object({
  startTime: z
    .string()
    .trim()
    .regex(DATETIME_LOCAL_REGEX, "Enter a valid break start date and time."),
  endTime: z
    .string()
    .trim()
    .regex(DATETIME_LOCAL_REGEX, "Enter a valid break end date and time."),
  type: z.enum(BREAK_TYPES),
  note: z
    .string()
    .transform((v) => stripHtmlTagsAndTrim(v))
    .refine(
      (v) => v.length <= HR_RESOLUTION_BREAK_NOTE_MAX_LENGTH,
      `Break note cannot exceed ${HR_RESOLUTION_BREAK_NOTE_MAX_LENGTH} characters.`,
    ),
});

export const HrResolveAttendanceFormSchema = z.object({
  checkInTime: z
    .string()
    .trim()
    .regex(DATETIME_LOCAL_REGEX, "Enter a valid check-in date and time."),
  checkOutTime: z
    .string()
    .trim()
    .regex(DATETIME_LOCAL_REGEX, "Enter a valid check-out date and time."),
  breaks: z
    .array(ResolveAttendanceBreakFormSchema)
    .max(
      MAX_BREAKS_PER_DAY,
      `A maximum of ${MAX_BREAKS_PER_DAY} breaks can be recorded per attendance day.`,
    ),
  workMode: z.enum(WORK_MODES),
  reason: z
    .string()
    .transform((v) => stripHtmlTagsAndTrim(v))
    .refine(
      (v) => v.length >= HR_RESOLUTION_REASON_MIN_LENGTH,
      `Resolution reason must be at least ${HR_RESOLUTION_REASON_MIN_LENGTH} characters.`,
    )
    .refine(
      (v) => v.length <= HR_RESOLUTION_REASON_MAX_LENGTH,
      `Resolution reason cannot exceed ${HR_RESOLUTION_REASON_MAX_LENGTH} characters.`,
    ),
});

export type HrResolveAttendanceFormValues = z.infer<
  typeof HrResolveAttendanceFormSchema
>;

export const ResolveAttendanceBreakPayloadSchema = z
  .object({
    startTime: z.string().trim().min(1),
    endTime: z.string().trim().min(1),
    type: z.enum(BREAK_TYPES).optional(),
    note: z
      .string()
      .trim()
      .max(HR_RESOLUTION_BREAK_NOTE_MAX_LENGTH)
      .optional(),
  })
  .strict();

export const ResolveAttendanceRecordPayloadSchema = z
  .object({
    checkInTime: z.string().trim().min(1),
    checkOutTime: z.string().trim().min(1),
    breaks: z
      .array(ResolveAttendanceBreakPayloadSchema)
      .max(MAX_BREAKS_PER_DAY)
      .optional(),
    workMode: z.enum(WORK_MODES).optional(),
    branchId: z.string().trim().regex(OBJECT_ID_REGEX).optional(),
    reason: z
      .string()
      .trim()
      .min(HR_RESOLUTION_REASON_MIN_LENGTH)
      .max(HR_RESOLUTION_REASON_MAX_LENGTH),
  })
  .strict();

export type ResolveAttendancePayload = z.infer<
  typeof ResolveAttendanceRecordPayloadSchema
>;

export interface ResolveAttendanceShiftValidationContext {
  attendanceDate: string;
  timeZone?: string;
  nowMs?: number;
  shiftSnapshot?: {
    name: string;
    code: string;
    startTime: string;
    endTime: string;
    isOvernight: boolean;
  } | null;
}

export type ResolveAttendanceValidationIssue =
  | { valid: true }
  | {
      valid: false;
      field:
        | "checkInTime"
        | "checkOutTime"
        | `breaks.${number}.startTime`
        | `breaks.${number}.endTime`
        | "breaks";
      message: string;
    };

export function validateResolveAttendanceBusinessRules(
  values: HrResolveAttendanceFormValues,
  context: ResolveAttendanceShiftValidationContext,
): ResolveAttendanceValidationIssue {
  const tz = context.timeZone?.trim() || DEFAULT_ATTENDANCE_TIMEZONE;
  const nowMs = context.nowMs ?? Date.now();
  const parsedIn = parseZonedDateTimeLocal(values.checkInTime, tz);
  if (!parsedIn) {
    return {
      valid: false,
      field: "checkInTime",
      message: "Enter a valid check-in date and time.",
    };
  }
  const parsedOut = parseZonedDateTimeLocal(values.checkOutTime, tz);
  if (!parsedOut) {
    return {
      valid: false,
      field: "checkOutTime",
      message: "Enter a valid check-out date and time.",
    };
  }

  if (parsedIn.localDate !== context.attendanceDate) {
    return {
      valid: false,
      field: "checkInTime",
      message: `Check-in date (${parsedIn.localDate}) must match attendance date (${context.attendanceDate}).`,
    };
  }

  const nextDateStr = getNextCalendarDate(context.attendanceDate);
  const isOvernight = Boolean(context.shiftSnapshot?.isOvernight);
  const isAllowedOutDate = isOvernight
    ? parsedOut.localDate === context.attendanceDate ||
      parsedOut.localDate === nextDateStr
    : parsedOut.localDate === context.attendanceDate;
  if (!isAllowedOutDate) {
    return {
      valid: false,
      field: "checkOutTime",
      message: isOvernight
        ? `Overnight checkout date must fall on ${context.attendanceDate} or ${nextDateStr}.`
        : `Check-out date (${parsedOut.localDate}) must match attendance date (${context.attendanceDate}).`,
    };
  }

  if (parsedOut.epochMs <= parsedIn.epochMs) {
    return {
      valid: false,
      field: "checkOutTime",
      message: "Check-out timestamp must be later than check-in timestamp.",
    };
  }

  if (parsedIn.epochMs > nowMs) {
    return {
      valid: false,
      field: "checkInTime",
      message: "Check-in timestamp cannot be in the future.",
    };
  }

  if (parsedOut.epochMs > nowMs) {
    return {
      valid: false,
      field: "checkOutTime",
      message: "Check-out timestamp cannot be in the future.",
    };
  }

  const maxSpanMs = MAX_MANUAL_PUNCH_SPAN_MINUTES * 60 * 1000;
  if (parsedOut.epochMs - parsedIn.epochMs > maxSpanMs) {
    return {
      valid: false,
      field: "checkOutTime",
      message: "Total duration between check-in and check-out cannot exceed 24 hours.",
    };
  }

  if (context.shiftSnapshot) {
    const startWall = parseWallClockMinutes(context.shiftSnapshot.startTime);
    const endWall = parseWallClockMinutes(context.shiftSnapshot.endTime);
    if (startWall !== null && endWall !== null) {
      const formatWallLocal = (dateStr: string, wallMinutes: number) => {
        const hh = String(Math.floor(wallMinutes / 60)).padStart(2, "0");
        const mm = String(wallMinutes % 60).padStart(2, "0");
        return `${dateStr}T${hh}:${mm}`;
      };
      const shiftStartParsed = parseZonedDateTimeLocal(
        formatWallLocal(context.attendanceDate, startWall),
        tz,
      );
      const shiftEndParsed = parseZonedDateTimeLocal(
        formatWallLocal(
          isOvernight ? nextDateStr : context.attendanceDate,
          endWall,
        ),
        tz,
      );
      if (shiftStartParsed && shiftEndParsed) {
        const bufferMs = MAX_MANUAL_SHIFT_BUFFER_MINUTES * 60 * 1000;
        const winStart = shiftStartParsed.epochMs - bufferMs;
        const winEnd = shiftEndParsed.epochMs + bufferMs;
        if (parsedIn.epochMs < winStart || parsedIn.epochMs > winEnd) {
          return {
            valid: false,
            field: "checkInTime",
            message: `Check-in time does not align with shift ${context.shiftSnapshot.name} (${context.shiftSnapshot.code}, ${context.shiftSnapshot.startTime}–${context.shiftSnapshot.endTime}).`,
          };
        }
        if (parsedOut.epochMs < winStart || parsedOut.epochMs > winEnd) {
          return {
            valid: false,
            field: "checkOutTime",
            message: `Check-out time does not align with shift ${context.shiftSnapshot.name} (${context.shiftSnapshot.code}, ${context.shiftSnapshot.startTime}–${context.shiftSnapshot.endTime}).`,
          };
        }
      }
    }
  }

  const parsedBreaks: Array<{
    index: number;
    startMs: number;
    endMs: number;
  }> = [];

  for (let i = 0; i < values.breaks.length; i++) {
    const entry = values.breaks[i];
    const bStart = parseZonedDateTimeLocal(entry.startTime, tz);
    if (!bStart) {
      return {
        valid: false,
        field: `breaks.${i}.startTime`,
        message: "Enter a valid break start date and time.",
      };
    }
    const bEnd = parseZonedDateTimeLocal(entry.endTime, tz);
    if (!bEnd) {
      return {
        valid: false,
        field: `breaks.${i}.endTime`,
        message: "Enter a valid break end date and time.",
      };
    }
    if (bEnd.epochMs <= bStart.epochMs) {
      return {
        valid: false,
        field: `breaks.${i}.endTime`,
        message: "Break end time must be after break start time.",
      };
    }
    if (bStart.epochMs < parsedIn.epochMs) {
      return {
        valid: false,
        field: `breaks.${i}.startTime`,
        message: "Break start time cannot be before check-in time.",
      };
    }
    if (bEnd.epochMs > parsedOut.epochMs) {
      return {
        valid: false,
        field: `breaks.${i}.endTime`,
        message: "Break end time cannot be after check-out time.",
      };
    }
    parsedBreaks.push({
      index: i,
      startMs: bStart.epochMs,
      endMs: bEnd.epochMs,
    });
  }

  const sortedBreaks = [...parsedBreaks].sort((a, b) => a.startMs - b.startMs);
  for (let i = 1; i < sortedBreaks.length; i++) {
    if (sortedBreaks[i].startMs < sortedBreaks[i - 1].endMs) {
      return {
        valid: false,
        field: `breaks.${sortedBreaks[i].index}.startTime`,
        message: "Break intervals cannot overlap.",
      };
    }
  }

  return { valid: true };
}

export function buildResolveAttendancePayload(
  values: HrResolveAttendanceFormValues,
  context: ResolveAttendanceShiftValidationContext & { branchId?: string },
): ResolveAttendancePayload {
  const parsed = HrResolveAttendanceFormSchema.parse(values);
  const validation = validateResolveAttendanceBusinessRules(parsed, context);
  if (!validation.valid) {
    throw new z.ZodError([
      {
        code: z.ZodIssueCode.custom,
        message: validation.message,
        path: validation.field.split("."),
      },
    ]);
  }

  const tz = context.timeZone?.trim() || DEFAULT_ATTENDANCE_TIMEZONE;
  const checkIn = parseZonedDateTimeLocal(parsed.checkInTime, tz)!;
  const checkOut = parseZonedDateTimeLocal(parsed.checkOutTime, tz)!;

  const breaks = parsed.breaks.map((entry) => {
    const start = parseZonedDateTimeLocal(entry.startTime, tz)!;
    const end = parseZonedDateTimeLocal(entry.endTime, tz)!;
    const cleanedNote = entry.note ? stripHtmlTagsAndTrim(entry.note) : "";
    return {
      startTime: start.offsetIso,
      endTime: end.offsetIso,
      type: entry.type,
      ...(cleanedNote ? { note: cleanedNote } : {}),
    };
  });

  const cleanBranchId = context.branchId?.trim();

  return ResolveAttendanceRecordPayloadSchema.parse({
    checkInTime: checkIn.offsetIso,
    checkOutTime: checkOut.offsetIso,
    breaks,
    workMode: parsed.workMode,
    ...(cleanBranchId ? { branchId: cleanBranchId } : {}),
    reason: parsed.reason,
  });
}
