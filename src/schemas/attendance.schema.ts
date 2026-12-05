import { z } from "zod";
import { OBJECT_ID_REGEX } from "@/schemas/employee.schema";
import { isValidIsoCalendarDate } from "@/schemas/date.utils";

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

export const CheckInSchema = z
  .object({
    workMode: z.enum(WORK_MODES).optional(),
    source: z.enum(ATTENDANCE_SOURCES).optional(),
    notes: z.string().trim().max(200, "Notes cannot exceed 200 characters").optional(),
  })
  .strict();

export const CheckOutSchema = z
  .object({
    source: z.enum(ATTENDANCE_SOURCES).optional(),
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

  return ListRegularizationQuerySchema.parse({
    ...(params.page !== undefined ? { page: params.page } : {}),
    ...(params.limit !== undefined ? { limit: params.limit } : {}),
    ...(empId ? { employeeId: empId } : {}),
    ...(status ? { status } : {}),
    ...(startDate ? { startDate } : {}),
    ...(endDate ? { endDate } : {}),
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
  if (!mins || mins <= 0) return "0m";
  const safe = Math.trunc(mins);
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
