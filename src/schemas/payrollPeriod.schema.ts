import { z } from "zod";
import { normalizeSearchTerm } from "@/hooks/useDebouncedValue";
import { toIsoCalendarDate } from "@/features/hr/salary/salaryAssignmentValidation";
import type {
  PayrollPeriod,
  PayrollPeriodSortField,
  PayrollPeriodStatus,
} from "@/features/hr/payroll/payrollPeriodTypes";

export const PAYROLL_PERIOD_STATUSES = [
  "DRAFT",
  "PROCESSING",
  "COMPLETED",
  "APPROVED",
  "FINALIZED",
] as const;

export const PAYROLL_FREQUENCIES = ["MONTHLY"] as const;

export const PAYROLL_PERIOD_SORT_FIELDS = [
  "startDate",
  "endDate",
  "paymentDate",
  "year",
  "month",
  "status",
  "createdAt",
  "periodCode",
] as const;

export const PAYROLL_RECORD_STATUSES = [
  "CALCULATED",
  "APPROVED",
  "INVALIDATED",
] as const;

export const PAYROLL_PERIOD_NAME_MIN = 2;
export const PAYROLL_PERIOD_NAME_MAX = 100;
export const PAYROLL_PERIOD_CODE_MIN = 3;
export const PAYROLL_PERIOD_CODE_MAX = 50;
export const PAYROLL_PERIOD_NOTES_MAX = 500;
export const PAYROLL_PERIOD_YEAR_MIN = 2000;
export const PAYROLL_PERIOD_YEAR_MAX = 2100;
export const PAYROLL_PERIOD_MONTH_MIN = 1;
export const PAYROLL_PERIOD_MONTH_MAX = 12;
export const PAYROLL_PERIOD_CODE_REGEX = /^[A-Z0-9_-]+$/;
export const MONGO_OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const isoCalendarDateSchema = z
  .string()
  .trim()
  .min(1, "Date is required")
  .refine(
    (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && Boolean(toIsoCalendarDate(v)),
    "Date must be a valid YYYY-MM-DD date",
  );

export function getMonthDateBoundsUtc(year: number, month: number): {
  startDate: string;
  endDate: string;
  paymentDate: string;
  defaultName: string;
} {
  const safeYear =
    Number.isInteger(year) &&
    year >= PAYROLL_PERIOD_YEAR_MIN &&
    year <= PAYROLL_PERIOD_YEAR_MAX
      ? year
      : new Date().getUTCFullYear();
  const safeMonth =
    Number.isInteger(month) &&
    month >= PAYROLL_PERIOD_MONTH_MIN &&
    month <= PAYROLL_PERIOD_MONTH_MAX
      ? month
      : 1;

  const start = new Date(Date.UTC(safeYear, safeMonth - 1, 1));
  const end = new Date(Date.UTC(safeYear, safeMonth, 0));
  const payment = new Date(Date.UTC(safeYear, safeMonth, 1));

  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
    paymentDate: payment.toISOString().slice(0, 10),
    defaultName: `${MONTH_NAMES[safeMonth - 1]} ${safeYear} Monthly Payroll`,
  };
}

export const PayrollPeriodFormSchema = z
  .object({
    periodName: z
      .string()
      .trim()
      .min(
        PAYROLL_PERIOD_NAME_MIN,
        `Period name must be at least ${PAYROLL_PERIOD_NAME_MIN} characters`,
      )
      .max(
        PAYROLL_PERIOD_NAME_MAX,
        `Period name cannot exceed ${PAYROLL_PERIOD_NAME_MAX} characters`,
      ),
    periodCode: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine(
        (v) =>
          v === "" ||
          (v.length >= PAYROLL_PERIOD_CODE_MIN &&
            v.length <= PAYROLL_PERIOD_CODE_MAX &&
            PAYROLL_PERIOD_CODE_REGEX.test(v)),
        `Period code must be ${PAYROLL_PERIOD_CODE_MIN}-${PAYROLL_PERIOD_CODE_MAX} characters using uppercase letters, numbers, underscores, or hyphens`,
      )
      .default(""),
    month: z.coerce
      .number({ invalid_type_error: "Month is required" })
      .int("Month must be a whole number")
      .min(PAYROLL_PERIOD_MONTH_MIN, "Month must be between 1 and 12")
      .max(PAYROLL_PERIOD_MONTH_MAX, "Month must be between 1 and 12"),
    year: z.coerce
      .number({ invalid_type_error: "Year is required" })
      .int("Year must be a whole number")
      .min(
        PAYROLL_PERIOD_YEAR_MIN,
        `Year must be at least ${PAYROLL_PERIOD_YEAR_MIN}`,
      )
      .max(
        PAYROLL_PERIOD_YEAR_MAX,
        `Year cannot exceed ${PAYROLL_PERIOD_YEAR_MAX}`,
      ),
    startDate: isoCalendarDateSchema,
    endDate: isoCalendarDateSchema,
    paymentDate: isoCalendarDateSchema,
    payrollFrequency: z.enum(PAYROLL_FREQUENCIES).optional(),
    notes: z
      .string()
      .trim()
      .max(
        PAYROLL_PERIOD_NOTES_MAX,
        `Notes cannot exceed ${PAYROLL_PERIOD_NOTES_MAX} characters`,
      )
      .optional()
      .default(""),
  })
  .superRefine((val, ctx) => {
    if (val.startDate > val.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "End date cannot be earlier than start date",
      });
    }
    if (val.paymentDate < val.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["paymentDate"],
        message: "Payment date must be on or after the period end date",
      });
    }

    const [startYearStr, startMonthStr] = val.startDate.split("-");
    const [endYearStr, endMonthStr] = val.endDate.split("-");
    const startYear = Number(startYearStr);
    const startMonth = Number(startMonthStr);
    const endYear = Number(endYearStr);
    const endMonth = Number(endMonthStr);

    if (
      (startMonth !== val.month && endMonth !== val.month) ||
      (startYear !== val.year && endYear !== val.year)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["month"],
        message:
          "Month and year must align with the period start date or end date",
      });
    }
  });

export type PayrollPeriodFormValues = z.infer<typeof PayrollPeriodFormSchema>;

export const CreatePayrollPeriodSchema = z
  .object({
    periodName: z
      .string()
      .trim()
      .min(PAYROLL_PERIOD_NAME_MIN)
      .max(PAYROLL_PERIOD_NAME_MAX),
    periodCode: z
      .string()
      .trim()
      .min(PAYROLL_PERIOD_CODE_MIN)
      .max(PAYROLL_PERIOD_CODE_MAX)
      .transform((v) => v.toUpperCase())
      .refine((v) => PAYROLL_PERIOD_CODE_REGEX.test(v))
      .optional(),
    startDate: isoCalendarDateSchema,
    endDate: isoCalendarDateSchema,
    paymentDate: isoCalendarDateSchema,
    month: z
      .number()
      .int()
      .min(PAYROLL_PERIOD_MONTH_MIN)
      .max(PAYROLL_PERIOD_MONTH_MAX),
    year: z
      .number()
      .int()
      .min(PAYROLL_PERIOD_YEAR_MIN)
      .max(PAYROLL_PERIOD_YEAR_MAX),
    payrollFrequency: z.enum(PAYROLL_FREQUENCIES).optional(),
    notes: z.string().trim().max(PAYROLL_PERIOD_NOTES_MAX).optional(),
  })
  .strict();

export const UpdatePayrollPeriodSchema = z
  .object({
    periodName: z
      .string()
      .trim()
      .min(PAYROLL_PERIOD_NAME_MIN)
      .max(PAYROLL_PERIOD_NAME_MAX)
      .optional(),
    startDate: isoCalendarDateSchema.optional(),
    endDate: isoCalendarDateSchema.optional(),
    paymentDate: isoCalendarDateSchema.optional(),
    notes: z.string().trim().max(PAYROLL_PERIOD_NOTES_MAX).optional(),
  })
  .strict()
  .refine(
    (v) =>
      v.periodName !== undefined ||
      v.startDate !== undefined ||
      v.endDate !== undefined ||
      v.paymentDate !== undefined ||
      v.notes !== undefined,
    "At least one field must be provided for update",
  );

export const UpdatePayrollPeriodStatusSchema = z
  .object({
    status: z.enum(PAYROLL_PERIOD_STATUSES),
    reason: z.string().trim().max(PAYROLL_PERIOD_NOTES_MAX).optional(),
    acknowledgeAnomalies: z.boolean().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (
      val.acknowledgeAnomalies &&
      (!val.reason || val.reason.trim().length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message:
          "Provide a reason (at least 5 characters) when acknowledging anomalies",
      });
    }
  });

export const ProcessPayrollPeriodSchema = z
  .object({
    batchSize: z.number().int().min(10).max(200).optional(),
  })
  .strict();

export const ApprovePayrollPeriodSchema = z
  .object({
    reason: z.string().trim().max(PAYROLL_PERIOD_NOTES_MAX).optional(),
    acknowledgeAnomalies: z.boolean().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (
      val.acknowledgeAnomalies &&
      (!val.reason || val.reason.trim().length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message:
          "A reason (at least 5 characters) is mandatory when acknowledging anomalies",
      });
    }
  });

export function getPayrollPeriodFormDefaults(
  period?: Pick<
    PayrollPeriod,
    | "periodName"
    | "periodCode"
    | "startDate"
    | "endDate"
    | "paymentDate"
    | "month"
    | "year"
    | "payrollFrequency"
    | "notes"
  > | null,
  referenceDate: Date = new Date(),
): PayrollPeriodFormValues {
  if (!period) {
    const year = referenceDate.getUTCFullYear();
    const month = referenceDate.getUTCMonth() + 1;
    const bounds = getMonthDateBoundsUtc(year, month);
    return {
      periodName: bounds.defaultName,
      periodCode: "",
      month,
      year,
      startDate: bounds.startDate,
      endDate: bounds.endDate,
      paymentDate: bounds.paymentDate,
      payrollFrequency: "MONTHLY",
      notes: "",
    };
  }

  return {
    periodName: period.periodName,
    periodCode: period.periodCode,
    month: period.month,
    year: period.year,
    startDate: period.startDate.slice(0, 10),
    endDate: period.endDate.slice(0, 10),
    paymentDate: period.paymentDate.slice(0, 10),
    payrollFrequency: period.payrollFrequency,
    notes: period.notes ?? "",
  };
}

export function buildCreatePayrollPeriodPayload(
  values: PayrollPeriodFormValues,
) {
  const parsed = PayrollPeriodFormSchema.parse(values);
  return CreatePayrollPeriodSchema.parse({
    periodName: parsed.periodName,
    ...(parsed.periodCode ? { periodCode: parsed.periodCode } : {}),
    startDate: parsed.startDate,
    endDate: parsed.endDate,
    paymentDate: parsed.paymentDate,
    month: parsed.month,
    year: parsed.year,
    ...(parsed.payrollFrequency
      ? { payrollFrequency: parsed.payrollFrequency }
      : {}),
    ...(parsed.notes ? { notes: parsed.notes } : {}),
  });
}

export function buildUpdatePayrollPeriodPayload(
  values: PayrollPeriodFormValues,
) {
  const parsed = PayrollPeriodFormSchema.parse(values);
  return UpdatePayrollPeriodSchema.parse({
    periodName: parsed.periodName,
    startDate: parsed.startDate,
    endDate: parsed.endDate,
    paymentDate: parsed.paymentDate,
    notes: parsed.notes,
  });
}

// ── Query Normalizers ───────────────────────────────────────────────────────

const VALID_PERIOD_STATUSES = new Set<string>(PAYROLL_PERIOD_STATUSES);
const VALID_PERIOD_FREQUENCIES = new Set<string>(PAYROLL_FREQUENCIES);
const VALID_PERIOD_SORT_FIELDS = new Set<string>(PAYROLL_PERIOD_SORT_FIELDS);
const VALID_RECORD_STATUSES = new Set<string>(PAYROLL_RECORD_STATUSES);

function sanitizePage(page?: number): number {
  return page !== undefined && Number.isFinite(page) && page >= 1
    ? Math.trunc(page)
    : 1;
}

function sanitizeLimit(limit?: number, fallback = 20): number {
  const raw =
    limit !== undefined && Number.isFinite(limit) && limit >= 1
      ? Math.trunc(limit)
      : fallback;
  return Math.min(raw, 100);
}

export function normalizePayrollPeriodsQueryParams(params?: {
  search?: string;
  year?: number;
  month?: number;
  status?: string;
  payrollFrequency?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  page?: number;
  limit?: number;
}) {
  const search = params?.search ? normalizeSearchTerm(params.search) : "";
  const year =
    params?.year !== undefined &&
    Number.isInteger(params.year) &&
    params.year >= PAYROLL_PERIOD_YEAR_MIN &&
    params.year <= PAYROLL_PERIOD_YEAR_MAX
      ? params.year
      : undefined;
  const month =
    params?.month !== undefined &&
    Number.isInteger(params.month) &&
    params.month >= PAYROLL_PERIOD_MONTH_MIN &&
    params.month <= PAYROLL_PERIOD_MONTH_MAX
      ? params.month
      : undefined;
  const status =
    params?.status && VALID_PERIOD_STATUSES.has(params.status)
      ? (params.status as PayrollPeriodStatus)
      : undefined;
  const payrollFrequency =
    params?.payrollFrequency &&
    VALID_PERIOD_FREQUENCIES.has(params.payrollFrequency)
      ? (params.payrollFrequency as (typeof PAYROLL_FREQUENCIES)[number])
      : undefined;
  const sortBy =
    params?.sortBy && VALID_PERIOD_SORT_FIELDS.has(params.sortBy)
      ? (params.sortBy as PayrollPeriodSortField)
      : undefined;
  const sortOrder =
    params?.sortOrder === "asc" || params?.sortOrder === "desc"
      ? params.sortOrder
      : undefined;

  return {
    page: sanitizePage(params?.page),
    limit: sanitizeLimit(params?.limit, 20),
    ...(search ? { search } : {}),
    ...(year !== undefined ? { year } : {}),
    ...(month !== undefined ? { month } : {}),
    ...(status ? { status } : {}),
    ...(payrollFrequency ? { payrollFrequency } : {}),
    ...(sortBy ? { sortBy } : {}),
    ...(sortOrder ? { sortOrder } : {}),
  };
}

export function normalizePayrollFailuresQueryParams(params?: {
  page?: number;
  limit?: number;
}) {
  return {
    page: sanitizePage(params?.page),
    limit: sanitizeLimit(params?.limit, 20),
  };
}

export function normalizePayrollReviewRecordsQueryParams(params?: {
  page?: number;
  limit?: number;
  search?: string;
  departmentId?: string;
  branchId?: string;
  status?: string;
  hasAnomalies?: boolean;
}) {
  const search = params?.search ? normalizeSearchTerm(params.search) : "";
  const departmentId =
    params?.departmentId && MONGO_OBJECT_ID_REGEX.test(params.departmentId)
      ? params.departmentId
      : undefined;
  const branchId =
    params?.branchId && MONGO_OBJECT_ID_REGEX.test(params.branchId)
      ? params.branchId
      : undefined;
  const status =
    params?.status && VALID_RECORD_STATUSES.has(params.status)
      ? (params.status as (typeof PAYROLL_RECORD_STATUSES)[number])
      : undefined;

  return {
    page: sanitizePage(params?.page),
    limit: sanitizeLimit(params?.limit, 20),
    ...(search ? { search } : {}),
    ...(departmentId ? { departmentId } : {}),
    ...(branchId ? { branchId } : {}),
    ...(status ? { status } : {}),
    ...(typeof params?.hasAnomalies === "boolean"
      ? { hasAnomalies: params.hasAnomalies }
      : {}),
  };
}

// ── Salary Assignment Cycle Boundary Guidance Helper ─────────────────────────

export interface AssignmentPayrollPeriodContext {
  latestBlockingPeriod: PayrollPeriod | null;
  blockingPeriodForSelectedDate: PayrollPeriod | null;
  coveringPeriodForSelectedDate: PayrollPeriod | null;
  nextOpenDraftPeriod: PayrollPeriod | null;
  suggestedCycleStartDate: string | null;
  isMidPeriodForCoveringDraft: boolean;
}

function addDaysIso(isoDate: string, days: number): string | null {
  const iso = toIsoCalendarDate(isoDate);
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Computes payroll-cycle visibility for Employee Salary Assignments from loaded PayrollPeriod records,
 * matching backend validateCycleBoundaryAndActivePeriod semantics without replacing backend authority.
 */
export function analyzePayrollPeriodsForAssignment(
  periods: PayrollPeriod[],
  effectiveFrom?: string | null,
): AssignmentPayrollPeriodContext {
  if (!periods.length) {
    return {
      latestBlockingPeriod: null,
      blockingPeriodForSelectedDate: null,
      coveringPeriodForSelectedDate: null,
      nextOpenDraftPeriod: null,
      suggestedCycleStartDate: null,
      isMidPeriodForCoveringDraft: false,
    };
  }

  const sortedByStartAsc = [...periods].sort((a, b) =>
    a.startDate.localeCompare(b.startDate),
  );
  const nonDraftPeriods = sortedByStartAsc.filter(
    (p) => p.status !== "DRAFT",
  );
  const latestBlockingPeriod =
    nonDraftPeriods.length > 0
      ? nonDraftPeriods[nonDraftPeriods.length - 1]
      : null;

  const normalizedEffective = toIsoCalendarDate(effectiveFrom);

  const coveringPeriodForSelectedDate = normalizedEffective
    ? (sortedByStartAsc.find(
        (p) =>
          p.startDate.slice(0, 10) <= normalizedEffective &&
          p.endDate.slice(0, 10) >= normalizedEffective,
      ) ?? null)
    : null;

  const blockingPeriodForSelectedDate = normalizedEffective
    ? (nonDraftPeriods.find(
        (p) => p.endDate.slice(0, 10) >= normalizedEffective,
      ) ?? null)
    : null;

  const minAfterBlocking = latestBlockingPeriod
    ? addDaysIso(latestBlockingPeriod.endDate.slice(0, 10), 1)
    : null;

  const nextOpenDraftPeriod =
    sortedByStartAsc.find(
      (p) =>
        p.status === "DRAFT" &&
        (!minAfterBlocking || p.startDate.slice(0, 10) >= minAfterBlocking),
    ) ?? null;

  const suggestedCycleStartDate = nextOpenDraftPeriod
    ? nextOpenDraftPeriod.startDate.slice(0, 10)
    : minAfterBlocking;

  const isMidPeriodForCoveringDraft = Boolean(
    normalizedEffective &&
      coveringPeriodForSelectedDate &&
      coveringPeriodForSelectedDate.status === "DRAFT" &&
      coveringPeriodForSelectedDate.startDate.slice(0, 10) !==
        normalizedEffective,
  );

  return {
    latestBlockingPeriod,
    blockingPeriodForSelectedDate,
    coveringPeriodForSelectedDate,
    nextOpenDraftPeriod,
    suggestedCycleStartDate,
    isMidPeriodForCoveringDraft,
  };
}

// ── Payroll Settings & Calculation Rules Schemas ────────────────────────────

export const SUPPORTED_PAYROLL_CURRENCIES = [
  "INR",
  "USD",
  "EUR",
  "GBP",
  "AED",
  "SAR",
  "SGD",
] as const;

export const WORKING_DAYS_POLICIES = [
  "CALENDAR_DAYS",
  "EXCLUDE_WEEKLY_OFFS",
  "FIXED_30_DAYS",
  "FIXED_WORKING_DAYS",
] as const;

export const PAYROLL_ROUNDING_MODES = [
  "HALF_EVEN",
  "HALF_UP",
  "HALF_DOWN",
  "FLOOR",
  "CEIL",
] as const;

export const PAYROLL_PRORATION_POLICIES = [
  "CALENDAR_DAYS",
  "FIXED_30_DAYS",
  "WORKING_DAYS",
] as const;

export const NEGATIVE_NET_PAY_POLICIES = [
  "REJECT",
  "CLAMP_TO_ZERO",
] as const;

export const COMPONENT_REPORT_TYPES = [
  "EARNING",
  "EMPLOYEE_DEDUCTION",
  "EMPLOYER_CONTRIBUTION",
] as const;

const optionalFixedWorkingDaysSchema = z.preprocess((v) => {
  if (v === "" || v === undefined || v === null) return null;
  const num = Number(v);
  return Number.isNaN(num) ? NaN : num;
}, z.number().int("Must be a whole number").min(1, "Minimum 1 day").max(31, "Maximum 31 days").nullable());

export const PayrollSettingsFormSchema = z
  .object({
    currency: z.enum(SUPPORTED_PAYROLL_CURRENCIES),
    payrollFrequency: z.enum(PAYROLL_FREQUENCIES),
    cutoffDay: z.coerce
      .number({ invalid_type_error: "Cutoff day is required" })
      .int("Cutoff day must be a whole number")
      .min(1, "Cutoff day must be between 1 and 28")
      .max(28, "Cutoff day must be between 1 and 28"),
    paymentDay: z.coerce
      .number({ invalid_type_error: "Payment day is required" })
      .int("Payment day must be a whole number")
      .min(1, "Payment day must be between 1 and 31")
      .max(31, "Payment day must be between 1 and 31"),
    financialYearStartMonth: z.coerce
      .number({ invalid_type_error: "Financial year start month is required" })
      .int("Must be a whole number")
      .min(1, "Must be between 1 and 12")
      .max(12, "Must be between 1 and 12"),
    workingDaysPolicy: z.enum(WORKING_DAYS_POLICIES),
    fixedWorkingDaysPerMonth: optionalFixedWorkingDaysSchema,
    isPayrollProcessingEnabled: z.boolean(),
  })
  .superRefine((val, ctx) => {
    if (val.workingDaysPolicy === "FIXED_WORKING_DAYS") {
      if (
        val.fixedWorkingDaysPerMonth === null ||
        !Number.isInteger(val.fixedWorkingDaysPerMonth)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["fixedWorkingDaysPerMonth"],
          message:
            "Fixed working days per month (1-31) is required when policy is Fixed Working Days",
        });
      }
    } else if (val.fixedWorkingDaysPerMonth !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fixedWorkingDaysPerMonth"],
        message:
          "Fixed working days per month is only allowed when policy is Fixed Working Days",
      });
    }
  });

export type PayrollSettingsFormValues = z.infer<
  typeof PayrollSettingsFormSchema
>;

export const UpdatePayrollSettingsPayloadSchema = z
  .object({
    currency: z.enum(SUPPORTED_PAYROLL_CURRENCIES).optional(),
    payrollFrequency: z.enum(PAYROLL_FREQUENCIES).optional(),
    cutoffDay: z.number().int().min(1).max(28).optional(),
    paymentDay: z.number().int().min(1).max(31).optional(),
    financialYearStartMonth: z.number().int().min(1).max(12).optional(),
    workingDaysPolicy: z.enum(WORKING_DAYS_POLICIES).optional(),
    fixedWorkingDaysPerMonth: z
      .number()
      .int()
      .min(1)
      .max(31)
      .nullable()
      .optional(),
    isPayrollProcessingEnabled: z.boolean().optional(),
  })
  .strict();

export function buildUpdatePayrollSettingsPayload(
  values: PayrollSettingsFormValues,
) {
  const parsed = PayrollSettingsFormSchema.parse(values);
  return UpdatePayrollSettingsPayloadSchema.parse({
    currency: parsed.currency,
    payrollFrequency: parsed.payrollFrequency,
    cutoffDay: parsed.cutoffDay,
    paymentDay: parsed.paymentDay,
    financialYearStartMonth: parsed.financialYearStartMonth,
    workingDaysPolicy: parsed.workingDaysPolicy,
    fixedWorkingDaysPerMonth:
      parsed.workingDaysPolicy === "FIXED_WORKING_DAYS"
        ? parsed.fixedWorkingDaysPerMonth
        : null,
    isPayrollProcessingEnabled: parsed.isPayrollProcessingEnabled,
  });
}

export const CalculationRulesFormSchema = z
  .object({
    roundingMode: z.enum(PAYROLL_ROUNDING_MODES),
    roundingPrecision: z.coerce
      .number({ invalid_type_error: "Precision is required" })
      .int("Must be a whole number")
      .min(0, "Precision must be 0-4")
      .max(4, "Precision must be 0-4"),
    prorationPolicy: z.enum(PAYROLL_PRORATION_POLICIES),
    prorateFixedComponents: z.boolean(),
    prorateDeductions: z.boolean(),
    prorateEmployerContributions: z.boolean(),
    negativeNetPayPolicy: z.enum(NEGATIVE_NET_PAY_POLICIES),
    pfEnabled: z.boolean(),
    esiEnabled: z.boolean(),
    ptEnabled: z.boolean(),
    tdsEnabled: z.boolean(),
    componentExecutionOrderText: z.string().trim().default(""),
  })
  .superRefine((val, ctx) => {
    if (!val.componentExecutionOrderText) return;
    const codes = val.componentExecutionOrderText
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    const seen = new Set<string>();
    for (const c of codes) {
      if (!PAYROLL_PERIOD_CODE_REGEX.test(c)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["componentExecutionOrderText"],
          message: `Invalid component code '${c}'. Use uppercase letters, numbers, underscores, or hyphens separated by commas.`,
        });
        return;
      }
      if (seen.has(c)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["componentExecutionOrderText"],
          message: `Duplicate component code '${c}' in execution order.`,
        });
        return;
      }
      seen.add(c);
    }
  });

export type CalculationRulesFormValues = z.infer<
  typeof CalculationRulesFormSchema
>;

export const UpdateCalculationRulesPayloadSchema = z
  .object({
    roundingMode: z.enum(PAYROLL_ROUNDING_MODES).optional(),
    roundingPrecision: z.number().int().min(0).max(4).optional(),
    prorationPolicy: z.enum(PAYROLL_PRORATION_POLICIES).optional(),
    prorateFixedComponents: z.boolean().optional(),
    prorateDeductions: z.boolean().optional(),
    prorateEmployerContributions: z.boolean().optional(),
    negativeNetPayPolicy: z.enum(NEGATIVE_NET_PAY_POLICIES).optional(),
    statutoryConfig: z
      .object({
        pfEnabled: z.boolean().optional(),
        esiEnabled: z.boolean().optional(),
        ptEnabled: z.boolean().optional(),
        tdsEnabled: z.boolean().optional(),
      })
      .strict()
      .optional(),
    componentExecutionOrder: z.array(z.string()).optional(),
  })
  .strict();

export function buildUpdateCalculationRulesPayload(
  values: CalculationRulesFormValues,
) {
  const parsed = CalculationRulesFormSchema.parse(values);
  const componentExecutionOrder = parsed.componentExecutionOrderText
    ? parsed.componentExecutionOrderText
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
    : [];
  return UpdateCalculationRulesPayloadSchema.parse({
    roundingMode: parsed.roundingMode,
    roundingPrecision: parsed.roundingPrecision,
    prorationPolicy: parsed.prorationPolicy,
    prorateFixedComponents: parsed.prorateFixedComponents,
    prorateDeductions: parsed.prorateDeductions,
    prorateEmployerContributions: parsed.prorateEmployerContributions,
    negativeNetPayPolicy: parsed.negativeNetPayPolicy,
    statutoryConfig: {
      pfEnabled: parsed.pfEnabled,
      esiEnabled: parsed.esiEnabled,
      ptEnabled: parsed.ptEnabled,
      tdsEnabled: parsed.tdsEnabled,
    },
    componentExecutionOrder,
  });
}

// ── Reports, Payslips, Attendance Summary & Employee Calculation Schemas ─────

export const CalculatePayrollPreviewSchema = z
  .object({
    payrollPeriodId: z.string().regex(MONGO_OBJECT_ID_REGEX),
    employeeId: z.string().regex(MONGO_OBJECT_ID_REGEX),
  })
  .strict();

export const CalculateEmployeePayrollSchema = z
  .object({
    payrollPeriodId: z.string().regex(MONGO_OBJECT_ID_REGEX),
    employeeId: z.string().regex(MONGO_OBJECT_ID_REGEX),
    recalculate: z.boolean().optional(),
  })
  .strict();

export function normalizePeriodPayslipsQueryParams(params?: {
  page?: number;
  limit?: number;
  search?: string;
}) {
  const search = params?.search ? normalizeSearchTerm(params.search) : "";
  return {
    page: sanitizePage(params?.page),
    limit: sanitizeLimit(params?.limit, 20),
    ...(search ? { search } : {}),
  };
}

export function normalizeAttendanceSummaryQueryParams(params?: {
  branchId?: string;
  departmentId?: string;
  employeeId?: string;
  anomaliesOnly?: boolean;
}) {
  return {
    ...(params?.branchId && MONGO_OBJECT_ID_REGEX.test(params.branchId)
      ? { branchId: params.branchId }
      : {}),
    ...(params?.departmentId && MONGO_OBJECT_ID_REGEX.test(params.departmentId)
      ? { departmentId: params.departmentId }
      : {}),
    ...(params?.employeeId && MONGO_OBJECT_ID_REGEX.test(params.employeeId)
      ? { employeeId: params.employeeId }
      : {}),
    ...(typeof params?.anomaliesOnly === "boolean"
      ? { anomaliesOnly: params.anomaliesOnly }
      : {}),
  };
}

export function normalizePayrollReportsQueryParams(params?: {
  year?: number;
  month?: number;
  branchId?: string;
  departmentId?: string;
  search?: string;
  componentType?: string;
  page?: number;
  limit?: number;
}) {
  const search = params?.search ? normalizeSearchTerm(params.search) : "";
  const year =
    params?.year !== undefined &&
    Number.isInteger(params.year) &&
    params.year >= PAYROLL_PERIOD_YEAR_MIN &&
    params.year <= PAYROLL_PERIOD_YEAR_MAX
      ? params.year
      : undefined;
  const month =
    params?.month !== undefined &&
    Number.isInteger(params.month) &&
    params.month >= PAYROLL_PERIOD_MONTH_MIN &&
    params.month <= PAYROLL_PERIOD_MONTH_MAX
      ? params.month
      : undefined;
  const branchId =
    params?.branchId && MONGO_OBJECT_ID_REGEX.test(params.branchId)
      ? params.branchId
      : undefined;
  const departmentId =
    params?.departmentId && MONGO_OBJECT_ID_REGEX.test(params.departmentId)
      ? params.departmentId
      : undefined;
  const componentType =
    params?.componentType &&
    new Set<string>(COMPONENT_REPORT_TYPES).has(params.componentType)
      ? (params.componentType as (typeof COMPONENT_REPORT_TYPES)[number])
      : undefined;

  return {
    ...(params?.page !== undefined ? { page: sanitizePage(params.page) } : {}),
    ...(params?.limit !== undefined
      ? { limit: sanitizeLimit(params.limit, 20) }
      : {}),
    ...(year !== undefined ? { year } : {}),
    ...(month !== undefined ? { month } : {}),
    ...(branchId ? { branchId } : {}),
    ...(departmentId ? { departmentId } : {}),
    ...(search ? { search } : {}),
    ...(componentType ? { componentType } : {}),
  };
}

export const CalculatePayrollConfigPreviewSchema = z
  .object({
    components: z
      .array(
        z
          .object({
            componentId: z
              .string()
              .trim()
              .regex(MONGO_OBJECT_ID_REGEX, "Invalid component ID"),
            calculationType: z.enum(["FIXED", "PERCENTAGE"]),
            amount: z.number().min(0).nullable().optional(),
            percentage: z.number().min(0).max(100).nullable().optional(),
            percentageOf: z
              .string()
              .trim()
              .transform((v) => v.toUpperCase())
              .refine(
                (v) => PAYROLL_PERIOD_CODE_REGEX.test(v),
                "percentageOf must contain uppercase alphanumeric, underscore, or hyphen characters",
              )
              .nullable()
              .optional(),
          })
          .strict(),
      )
      .min(1, "At least one component is required"),
    totalDaysInPeriod: z.number().min(1).max(31).optional(),
    payableDays: z.number().min(0).max(31).optional(),
  })
  .strict();

export function normalizePayrollHistoryQueryParams(params?: {
  page?: number;
  limit?: number;
  year?: number;
  month?: number;
  status?: string;
  search?: string;
}) {
  const search = params?.search ? normalizeSearchTerm(params.search) : "";
  const year =
    params?.year !== undefined &&
    Number.isInteger(params.year) &&
    params.year >= PAYROLL_PERIOD_YEAR_MIN &&
    params.year <= PAYROLL_PERIOD_YEAR_MAX
      ? params.year
      : undefined;
  const month =
    params?.month !== undefined &&
    Number.isInteger(params.month) &&
    params.month >= PAYROLL_PERIOD_MONTH_MIN &&
    params.month <= PAYROLL_PERIOD_MONTH_MAX
      ? params.month
      : undefined;
  const status =
    params?.status && VALID_PERIOD_STATUSES.has(params.status)
      ? (params.status as PayrollPeriodStatus)
      : undefined;
  return {
    page: sanitizePage(params?.page),
    limit: sanitizeLimit(params?.limit, 20),
    ...(year !== undefined ? { year } : {}),
    ...(month !== undefined ? { month } : {}),
    ...(status ? { status } : {}),
    ...(search ? { search } : {}),
  };
}
