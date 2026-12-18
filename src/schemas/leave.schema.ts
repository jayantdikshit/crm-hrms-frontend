import { z } from "zod";
import { OBJECT_ID_REGEX } from "@/schemas/employee.schema";
import { isValidIsoCalendarDate } from "@/schemas/date.utils";
import type { EssLeaveTypeItem, LeaveTypeItem } from "@/features/hr/leaves/types";

export const HALF_DAY_SESSIONS = ["FIRST_HALF", "SECOND_HALF"] as const;
export type HalfDaySessionValue = (typeof HALF_DAY_SESSIONS)[number];

export const LEAVE_REQUEST_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
  "CANCELLATION_REQUESTED",
] as const;
export type LeaveRequestStatusValue = (typeof LEAVE_REQUEST_STATUSES)[number];

export const LEAVE_REQUEST_STATUS_LABELS: Record<
  LeaveRequestStatusValue,
  string
> = {
  PENDING: "Pending Approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  CANCELLATION_REQUESTED: "Cancellation Pending HR Review",
};

export const LEAVE_TRANSACTION_TYPES = [
  "ALLOCATION",
  "RESERVATION",
  "RESERVATION_RELEASE",
  "APPROVAL_DEBIT",
  "CANCELLATION_CREDIT",
  "MANUAL_CREDIT",
  "MANUAL_DEBIT",
  "CARRY_FORWARD",
  "EXPIRY",
  "COMP_OFF_CREDIT",
] as const;
export type LeaveTransactionTypeValue =
  (typeof LEAVE_TRANSACTION_TYPES)[number];

export const LEAVE_TRANSACTION_TYPE_LABELS: Record<
  LeaveTransactionTypeValue,
  string
> = {
  ALLOCATION: "Annual Allocation",
  RESERVATION: "Request Reservation",
  RESERVATION_RELEASE: "Reservation Released",
  APPROVAL_DEBIT: "Approved Debit",
  CANCELLATION_CREDIT: "Cancellation Credit",
  MANUAL_CREDIT: "Manual Credit",
  MANUAL_DEBIT: "Manual Debit",
  CARRY_FORWARD: "Year-End Carry Forward",
  EXPIRY: "Expiry Debit",
  COMP_OFF_CREDIT: "Comp-Off Credit",
};

function isOptionalSafeHttpUrl(val?: string): boolean {
  const trimmed = val?.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export const ApplyLeaveFormSchema = z
  .object({
    leaveTypeId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, "Please select a valid leave type"),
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
        isValidIsoCalendarDate,
        "Please enter a valid end date in YYYY-MM-DD format",
      ),
    isHalfDay: z.boolean().default(false),
    halfDaySession: z.enum(HALF_DAY_SESSIONS).nullable().optional(),
    reason: z
      .string()
      .trim()
      .min(5, "Reason must be at least 5 characters")
      .max(500, "Reason cannot exceed 500 characters"),
    attachmentUrl: z
      .string()
      .trim()
      .max(500, "Attachment URL cannot exceed 500 characters")
      .refine(
        isOptionalSafeHttpUrl,
        "Attachment URL must be a valid http:// or https:// URL",
      )
      .optional(),
  })
  .refine((data) => data.startDate <= data.endDate, {
    message: "End date must be on or after start date",
    path: ["endDate"],
  })
  .refine((data) => !data.isHalfDay || data.startDate === data.endDate, {
    message: "Half-day leave must start and end on the same date",
    path: ["endDate"],
  })
  .refine((data) => !data.isHalfDay || Boolean(data.halfDaySession), {
    message: "Select First Half or Second Half for half-day leave",
    path: ["halfDaySession"],
  });

export const ApplyLeaveSchema = z
  .object({
    leaveTypeId: z.string().trim().regex(OBJECT_ID_REGEX),
    startDate: z.string().trim().refine(isValidIsoCalendarDate),
    endDate: z.string().trim().refine(isValidIsoCalendarDate),
    isHalfDay: z.boolean().optional(),
    halfDaySession: z.enum(HALF_DAY_SESSIONS).nullable().optional(),
    reason: z.string().trim().min(5).max(500),
    attachmentUrl: z
      .string()
      .trim()
      .max(500)
      .refine(isOptionalSafeHttpUrl, "Invalid attachment URL")
      .optional(),
  })
  .strict()
  .refine((data) => data.startDate <= data.endDate, {
    message: "startDate cannot be after endDate",
    path: ["endDate"],
  })
  .refine((data) => !data.isHalfDay || data.startDate === data.endDate, {
    message: "Half-day leave requires matching startDate and endDate",
    path: ["endDate"],
  })
  .refine(
    (data) =>
      (!data.isHalfDay && !data.halfDaySession) ||
      (Boolean(data.isHalfDay) && Boolean(data.halfDaySession)),
    {
      message: "halfDaySession is required only when isHalfDay is true",
      path: ["halfDaySession"],
    },
  );

export type ApplyLeaveFormValues = z.infer<typeof ApplyLeaveFormSchema>;
export type ApplyLeavePayload = z.infer<typeof ApplyLeaveSchema>;

export function buildApplyLeavePayload(
  values: ApplyLeaveFormValues,
  selectedLeaveType?: EssLeaveTypeItem | LeaveTypeItem | null,
): ApplyLeavePayload {
  const effectiveEnd = values.isHalfDay ? values.startDate : values.endDate;
  const parsed = ApplyLeaveFormSchema.parse({
    ...values,
    endDate: effectiveEnd,
    halfDaySession: values.isHalfDay ? values.halfDaySession ?? null : null,
  });

  if (selectedLeaveType) {
    if (parsed.isHalfDay && !selectedLeaveType.allowHalfDay) {
      throw new z.ZodError([
        {
          code: "custom",
          path: ["isHalfDay"],
          message: `Half-day leave is not permitted for ${selectedLeaveType.name}.`,
        },
      ]);
    }
    if (
      selectedLeaveType.requiresAttachment &&
      !parsed.attachmentUrl?.trim()
    ) {
      throw new z.ZodError([
        {
          code: "custom",
          path: ["attachmentUrl"],
          message: `Supporting attachment URL is required for ${selectedLeaveType.name}.`,
        },
      ]);
    }
  }

  const trimmedAttachment = parsed.attachmentUrl?.trim();
  return ApplyLeaveSchema.parse({
    leaveTypeId: parsed.leaveTypeId,
    startDate: parsed.startDate,
    endDate: parsed.endDate,
    isHalfDay: parsed.isHalfDay,
    halfDaySession: parsed.isHalfDay ? parsed.halfDaySession ?? null : null,
    reason: parsed.reason,
    ...(trimmedAttachment ? { attachmentUrl: trimmedAttachment } : {}),
  });
}

export const ApproveLeaveSchema = z
  .object({
    remarks: z
      .string()
      .trim()
      .max(500, "Approval remarks cannot exceed 500 characters")
      .optional(),
  })
  .strict();
export type ApproveLeaveFormValues = z.infer<typeof ApproveLeaveSchema>;

export const CancelLeaveSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(5, "Cancellation reason must be at least 5 characters")
      .max(500, "Cancellation reason cannot exceed 500 characters"),
  })
  .strict();

export const RejectLeaveSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(5, "Rejection reason must be at least 5 characters")
      .max(500, "Rejection reason cannot exceed 500 characters"),
  })
  .strict();
export type RejectLeaveFormValues = z.infer<typeof RejectLeaveSchema>;

export const AllocateBalanceFormSchema = z.object({
  employeeId: z
    .string()
    .trim()
    .regex(OBJECT_ID_REGEX, "Please select a valid employee"),
  leaveTypeId: z
    .string()
    .trim()
    .regex(OBJECT_ID_REGEX, "Please select a leave type"),
  year: z.coerce
    .number()
    .int("Year must be a whole number")
    .min(2000, "Year must be between 2000 and 2100")
    .max(2100, "Year must be between 2000 and 2100"),
  days: z.coerce
    .number()
    .min(0.5, "Allocated days must be at least 0.5")
    .max(365, "Allocated days cannot exceed 365"),
  carriedForwardDays: z.coerce
    .number()
    .min(0, "Carried forward days cannot be negative")
    .max(365, "Carried forward days cannot exceed 365")
    .default(0),
  isProRata: z.boolean().default(false),
  remarks: z
    .string()
    .trim()
    .max(500, "Remarks cannot exceed 500 characters")
    .optional(),
});
export type AllocateBalanceFormValues = z.infer<
  typeof AllocateBalanceFormSchema
>;

export const AdjustBalanceFormSchema = z.object({
  employeeId: z
    .string()
    .trim()
    .regex(OBJECT_ID_REGEX, "Please select a valid employee"),
  leaveTypeId: z
    .string()
    .trim()
    .regex(OBJECT_ID_REGEX, "Please select a leave type"),
  year: z.coerce
    .number()
    .int("Year must be a whole number")
    .min(2000, "Year must be between 2000 and 2100")
    .max(2100, "Year must be between 2000 and 2100"),
  adjustmentType: z.enum(["CREDIT", "DEBIT"]),
  days: z.coerce
    .number()
    .min(0.5, "Adjustment days must be at least 0.5")
    .max(90, "Adjustment days cannot exceed 90"),
  reason: z
    .string()
    .trim()
    .min(5, "Audit reason must be at least 5 characters")
    .max(500, "Audit reason cannot exceed 500 characters"),
});
export type AdjustBalanceFormValues = z.infer<typeof AdjustBalanceFormSchema>;

export const ReconcileLeaveSchema = z
  .object({
    action: z.enum(["APPROVE", "REJECT"]),
    remarks: z
      .string()
      .trim()
      .min(5, "Remarks must be at least 5 characters")
      .max(500, "Remarks cannot exceed 500 characters"),
    actualAttendanceDetails: z
      .string()
      .trim()
      .min(5, "Attendance verification details must be at least 5 characters")
      .max(500, "Attendance verification details cannot exceed 500 characters"),
    refundedDays: z.number().min(0).max(365).optional(),
    datesWorked: z
      .array(z.string().trim().refine(isValidIsoCalendarDate))
      .optional(),
    isPayrollProcessed: z.boolean().optional(),
  })
  .strict();

export const ProcessCarryForwardSchema = z
  .object({
    fromYear: z.coerce.number().int().min(2000).max(2100),
    toYear: z.coerce.number().int().min(2000).max(2100),
    leaveTypeId: z.string().trim().regex(OBJECT_ID_REGEX).optional(),
    employeeId: z.string().trim().regex(OBJECT_ID_REGEX).optional(),
  })
  .strict()
  .refine((data) => data.toYear > data.fromYear, {
    message: "Target carry-forward year must be after source year",
    path: ["toYear"],
  });

export function enumerateIsoDateRange(
  startDate: string,
  endDate: string,
): string[] {
  if (!isValidIsoCalendarDate(startDate) || !isValidIsoCalendarDate(endDate)) {
    return [];
  }
  if (startDate > endDate) return [];
  const dates: string[] = [];
  const cursor = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  let guard = 0;
  while (cursor <= end && guard < 120) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard += 1;
  }
  return dates;
}

export const LEAVE_REQUEST_LIST_SCOPES = ["team", "org"] as const;
export type LeaveRequestListScope = (typeof LEAVE_REQUEST_LIST_SCOPES)[number];

export const ListLeaveRequestsQuerySchema = z
  .object({
    employeeId: z.string().trim().regex(OBJECT_ID_REGEX).optional(),
    status: z.enum(LEAVE_REQUEST_STATUSES).optional(),
    leaveTypeId: z.string().trim().regex(OBJECT_ID_REGEX).optional(),
    startDate: z.string().trim().refine(isValidIsoCalendarDate).optional(),
    endDate: z.string().trim().refine(isValidIsoCalendarDate).optional(),
    year: z.coerce.number().int().min(2000).max(2100).optional(),
    scope: z.enum(LEAVE_REQUEST_LIST_SCOPES).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const ListLeaveTransactionsQuerySchema = z
  .object({
    leaveTypeId: z.string().trim().regex(OBJECT_ID_REGEX).optional(),
    year: z.coerce.number().int().min(2000).max(2100).optional(),
    transactionType: z.enum(LEAVE_TRANSACTION_TYPES).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const ListPendingApprovalsQuerySchema = z
  .object({
    employeeId: z.string().trim().regex(OBJECT_ID_REGEX).optional(),
    leaveTypeId: z.string().trim().regex(OBJECT_ID_REGEX).optional(),
    startDate: z.string().trim().refine(isValidIsoCalendarDate).optional(),
    endDate: z.string().trim().refine(isValidIsoCalendarDate).optional(),
    year: z.coerce.number().int().min(2000).max(2100).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export function normalizePendingApprovalsQueryParams(
  params?: Partial<z.infer<typeof ListPendingApprovalsQuerySchema>>,
) {
  if (!params) return {};
  const empId = params.employeeId?.trim();
  const leaveTypeId = params.leaveTypeId?.trim();
  const startDate = params.startDate?.trim();
  const endDate = params.endDate?.trim();

  return ListPendingApprovalsQuerySchema.parse({
    ...(empId ? { employeeId: empId } : {}),
    ...(leaveTypeId ? { leaveTypeId } : {}),
    ...(startDate ? { startDate } : {}),
    ...(endDate ? { endDate } : {}),
    ...(params.year !== undefined ? { year: params.year } : {}),
    ...(params.page !== undefined ? { page: params.page } : {}),
    ...(params.limit !== undefined ? { limit: params.limit } : {}),
  });
}

export function normalizeLeaveRequestsQueryParams(
  params?: Partial<z.infer<typeof ListLeaveRequestsQuerySchema>>,
) {
  if (!params) return {};
  const empId = params.employeeId?.trim();
  const status = typeof params.status === "string" ? params.status.trim() : undefined;
  const leaveTypeId = params.leaveTypeId?.trim();
  const startDate = params.startDate?.trim();
  const endDate = params.endDate?.trim();

  return ListLeaveRequestsQuerySchema.parse({
    ...(empId ? { employeeId: empId } : {}),
    ...(status ? { status } : {}),
    ...(leaveTypeId ? { leaveTypeId } : {}),
    ...(startDate ? { startDate } : {}),
    ...(endDate ? { endDate } : {}),
    ...(params.year !== undefined ? { year: params.year } : {}),
    ...(params.scope ? { scope: params.scope } : {}),
    ...(params.page !== undefined ? { page: params.page } : {}),
    ...(params.limit !== undefined ? { limit: params.limit } : {}),
  });
}

export function normalizeLeaveTransactionsQueryParams(
  params?: Partial<z.infer<typeof ListLeaveTransactionsQuerySchema>>,
) {
  if (!params) return {};
  const leaveTypeId = params.leaveTypeId?.trim();
  const txType =
    typeof params.transactionType === "string"
      ? params.transactionType.trim()
      : undefined;

  return ListLeaveTransactionsQuerySchema.parse({
    ...(leaveTypeId ? { leaveTypeId } : {}),
    ...(params.year !== undefined ? { year: params.year } : {}),
    ...(txType ? { transactionType: txType } : {}),
    ...(params.page !== undefined ? { page: params.page } : {}),
    ...(params.limit !== undefined ? { limit: params.limit } : {}),
  });
}

export function getLeaveCalendarMonthDateRange(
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

/**
 * Evaluates display eligibility of a leave type against the employee's current status.
 * Authoritative validation still runs server-side on POST /leaves/requests.
 */
export function getLeaveTypeEligibilityHint(
  leaveType: EssLeaveTypeItem | LeaveTypeItem,
  employmentStatus?: string | null,
): { eligible: boolean; reason?: string } {
  if (!leaveType.isActive) {
    return { eligible: false, reason: "Inactive leave type" };
  }
  if (!employmentStatus) {
    return { eligible: true };
  }
  if (employmentStatus === "notice_period" && !leaveType.allowDuringNoticePeriod) {
    return {
      eligible: false,
      reason: "Not permitted during notice period",
    };
  }
  if (
    employmentStatus !== "notice_period" &&
    "applicableEmploymentStatuses" in leaveType &&
    Array.isArray(leaveType.applicableEmploymentStatuses) &&
    leaveType.applicableEmploymentStatuses.length > 0 &&
    !leaveType.applicableEmploymentStatuses.includes(employmentStatus)
  ) {
    return {
      eligible: false,
      reason: `Restricted for ${employmentStatus.replace(/_/g, " ")} status`,
    };
  }
  return { eligible: true };
}

/**
 * Returns leave dates eligible for HR partial-refund worked-date verification
 * by filtering out holidays/weekly-offs listed in `excludedDates`.
 */
export function getReconcilableEligibleDates(
  request: {
    startDate: string;
    endDate: string;
    excludedDates?: string[] | null;
  } | null,
): string[] {
  if (!request) return [];
  const excluded = new Set(request.excludedDates ?? []);
  return enumerateIsoDateRange(request.startDate, request.endDate).filter(
    (d) => !excluded.has(d),
  );
}
