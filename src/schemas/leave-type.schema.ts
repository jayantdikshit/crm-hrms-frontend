import { z } from "zod";
import { EMPLOYMENT_STATUSES } from "@/schemas/employee.schema";
import { preprocessOptionalNumber } from "@/schemas/date.utils";

export const LEAVE_TYPE_NAME_MIN_LENGTH = 2;
export const LEAVE_TYPE_NAME_MAX_LENGTH = 100;
export const LEAVE_TYPE_CODE_MIN_LENGTH = 2;
export const LEAVE_TYPE_CODE_MAX_LENGTH = 20;
export const LEAVE_TYPE_DESCRIPTION_MAX_LENGTH = 500;

export const MIN_ANNUAL_ALLOCATION = 0;
export const MAX_ANNUAL_ALLOCATION = 365;
export const MIN_MAX_CONSECUTIVE_DAYS = 1;
export const MAX_MAX_CONSECUTIVE_DAYS = 90;
export const MIN_CARRY_FORWARD_DAYS = 0;
export const MAX_CARRY_FORWARD_DAYS = 365;

export const LEAVE_TYPE_CODE_REGEX = /^[A-Za-z0-9_-]+$/;

export const DEFAULT_APPLICABLE_EMPLOYMENT_STATUSES = [
  "active",
  "probation",
] as const satisfies readonly (typeof EMPLOYMENT_STATUSES)[number][];

export const EMPLOYMENT_STATUS_LABELS: Record<
  (typeof EMPLOYMENT_STATUSES)[number],
  string
> = {
  pending_approval: "Pending Approval",
  active: "Active",
  probation: "Probation",
  notice_period: "Notice Period",
  terminated: "Terminated",
  resigned: "Resigned",
};

const maxCarryForwardDaysBase = z.coerce
  .number({
    error: "Max carry forward days must be a whole number",
  })
  .int("Max carry forward days must be a whole number")
  .min(
    MIN_CARRY_FORWARD_DAYS,
    `Max carry forward days must be at least ${MIN_CARRY_FORWARD_DAYS}`,
  )
  .max(
    MAX_CARRY_FORWARD_DAYS,
    `Max carry forward days cannot exceed ${MAX_CARRY_FORWARD_DAYS}`,
  );

const LeaveTypeCoreObjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(
      LEAVE_TYPE_NAME_MIN_LENGTH,
      `Leave type name must be at least ${LEAVE_TYPE_NAME_MIN_LENGTH} characters`,
    )
    .max(
      LEAVE_TYPE_NAME_MAX_LENGTH,
      `Leave type name cannot exceed ${LEAVE_TYPE_NAME_MAX_LENGTH} characters`,
    ),
  code: z
    .string()
    .trim()
    .min(
      LEAVE_TYPE_CODE_MIN_LENGTH,
      `Leave code must be at least ${LEAVE_TYPE_CODE_MIN_LENGTH} characters`,
    )
    .max(
      LEAVE_TYPE_CODE_MAX_LENGTH,
      `Leave code cannot exceed ${LEAVE_TYPE_CODE_MAX_LENGTH} characters`,
    )
    .regex(
      LEAVE_TYPE_CODE_REGEX,
      "Leave code may contain only letters, numbers, underscores, and hyphens",
    )
    .transform((val) => val.toUpperCase()),
  description: z
    .string()
    .trim()
    .max(
      LEAVE_TYPE_DESCRIPTION_MAX_LENGTH,
      `Description cannot exceed ${LEAVE_TYPE_DESCRIPTION_MAX_LENGTH} characters`,
    )
    .optional(),
  isPaid: z.boolean().default(true),
  annualAllocation: z.coerce
    .number({ error: "Annual allocation must be a whole number" })
    .int("Annual allocation must be a whole number")
    .min(
      MIN_ANNUAL_ALLOCATION,
      `Annual allocation must be at least ${MIN_ANNUAL_ALLOCATION}`,
    )
    .max(
      MAX_ANNUAL_ALLOCATION,
      `Annual allocation cannot exceed ${MAX_ANNUAL_ALLOCATION} days`,
    ),
  allowHalfDay: z.boolean().default(true),
  allowNegativeBalance: z.boolean().default(false),
  allowDuringNoticePeriod: z.boolean().default(false),
  applicableEmploymentStatuses: z
    .array(z.enum(EMPLOYMENT_STATUSES))
    .min(1, "Select at least one applicable employment status")
    .transform((statuses) => Array.from(new Set(statuses))),
  deductWeekends: z.boolean().default(false),
  deductHolidays: z.boolean().default(false),
  maxConsecutiveDays: z.preprocess(
    preprocessOptionalNumber,
    z
      .number({ error: "Max consecutive days must be a whole number" })
      .int("Max consecutive days must be a whole number")
      .min(
        MIN_MAX_CONSECUTIVE_DAYS,
        `Max consecutive days must be at least ${MIN_MAX_CONSECUTIVE_DAYS}`,
      )
      .max(
        MAX_MAX_CONSECUTIVE_DAYS,
        `Max consecutive days cannot exceed ${MAX_MAX_CONSECUTIVE_DAYS}`,
      )
      .optional(),
  ),
  requiresAttachment: z.boolean().default(false),
  isCarryForwardEnabled: z.boolean().default(false),
  maxCarryForwardDays: maxCarryForwardDaysBase.default(0),
  isActive: z.boolean().default(true),
});

function validateCarryForwardBusinessRule(
  data: {
    isCarryForwardEnabled: boolean;
    maxCarryForwardDays: number;
    annualAllocation: number;
  },
  ctx: z.RefinementCtx,
) {
  if (
    data.isCarryForwardEnabled &&
    data.maxCarryForwardDays > data.annualAllocation
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["maxCarryForwardDays"],
      message: "Max carry forward days cannot exceed annual allocation",
    });
  }
}

export const LeaveTypeFormSchema = LeaveTypeCoreObjectSchema.superRefine(
  validateCarryForwardBusinessRule,
);

export const CreateLeaveTypeSchema = LeaveTypeCoreObjectSchema.extend({
  annualAllocation: z.coerce
    .number({ error: "Annual allocation must be a whole number" })
    .int("Annual allocation must be a whole number")
    .min(
      MIN_ANNUAL_ALLOCATION,
      `Annual allocation must be at least ${MIN_ANNUAL_ALLOCATION}`,
    )
    .max(
      MAX_ANNUAL_ALLOCATION,
      `Annual allocation cannot exceed ${MAX_ANNUAL_ALLOCATION} days`,
    )
    .default(0),
  applicableEmploymentStatuses: z
    .array(z.enum(EMPLOYMENT_STATUSES))
    .min(1, "Select at least one applicable employment status")
    .transform((statuses) => Array.from(new Set(statuses)))
    .default([...DEFAULT_APPLICABLE_EMPLOYMENT_STATUSES]),
})
  .strict()
  .superRefine(validateCarryForwardBusinessRule);

export const UpdateLeaveTypeSchema = LeaveTypeCoreObjectSchema.extend({
  isPaid: z.boolean(),
  allowHalfDay: z.boolean(),
  allowNegativeBalance: z.boolean(),
  allowDuringNoticePeriod: z.boolean(),
  deductWeekends: z.boolean(),
  deductHolidays: z.boolean(),
  requiresAttachment: z.boolean(),
  isCarryForwardEnabled: z.boolean(),
  maxCarryForwardDays: maxCarryForwardDaysBase,
  isActive: z.boolean(),
  maxConsecutiveDays: z
    .union([
      z.null(),
      z.preprocess(
        preprocessOptionalNumber,
        z
          .number({
            error: "Max consecutive days must be a whole number",
          })
          .int("Max consecutive days must be a whole number")
          .min(
            MIN_MAX_CONSECUTIVE_DAYS,
            `Max consecutive days must be at least ${MIN_MAX_CONSECUTIVE_DAYS}`,
          )
          .max(
            MAX_MAX_CONSECUTIVE_DAYS,
            `Max consecutive days cannot exceed ${MAX_MAX_CONSECUTIVE_DAYS}`,
          )
          .optional(),
      ),
    ])
    .optional(),
})
  .partial()
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.isCarryForwardEnabled === true &&
      typeof data.maxCarryForwardDays === "number" &&
      typeof data.annualAllocation === "number" &&
      data.maxCarryForwardDays > data.annualAllocation
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["maxCarryForwardDays"],
        message: "Max carry forward days cannot exceed annual allocation",
      });
    }
  });

export const UpdateLeaveTypeStatusSchema = z
  .object({
    isActive: z.boolean().optional(),
  })
  .strict();

export const ListLeaveTypesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    isActive: z.boolean().optional(),
    isPaid: z.boolean().optional(),
  })
  .strict();

export type LeaveTypeFormValues = z.infer<typeof LeaveTypeFormSchema>;
export type CreateLeaveTypePayload = z.infer<typeof CreateLeaveTypeSchema>;
export type UpdateLeaveTypePayload = z.infer<typeof UpdateLeaveTypeSchema>;
export type UpdateLeaveTypeStatusPayload = z.infer<
  typeof UpdateLeaveTypeStatusSchema
>;
export type ListLeaveTypesQuery = z.infer<typeof ListLeaveTypesQuerySchema>;

export function buildCreateLeaveTypePayload(
  values: LeaveTypeFormValues,
): CreateLeaveTypePayload {
  const parsed = LeaveTypeFormSchema.parse(values);
  const trimmedDescription = parsed.description?.trim();

  return CreateLeaveTypeSchema.parse({
    name: parsed.name,
    code: parsed.code,
    ...(trimmedDescription ? { description: trimmedDescription } : {}),
    isPaid: parsed.isPaid,
    annualAllocation: parsed.annualAllocation,
    allowHalfDay: parsed.allowHalfDay,
    allowNegativeBalance: parsed.allowNegativeBalance,
    allowDuringNoticePeriod: parsed.allowDuringNoticePeriod,
    applicableEmploymentStatuses: parsed.applicableEmploymentStatuses,
    deductWeekends: parsed.deductWeekends,
    deductHolidays: parsed.deductHolidays,
    ...(parsed.maxConsecutiveDays !== undefined
      ? { maxConsecutiveDays: parsed.maxConsecutiveDays }
      : {}),
    requiresAttachment: parsed.requiresAttachment,
    isCarryForwardEnabled: parsed.isCarryForwardEnabled,
    maxCarryForwardDays: parsed.isCarryForwardEnabled
      ? parsed.maxCarryForwardDays
      : 0,
    isActive: parsed.isActive,
  });
}

export function buildUpdateLeaveTypePayload(
  values: LeaveTypeFormValues,
  hadExistingMaxConsecutiveDays = false,
): UpdateLeaveTypePayload {
  const parsed = LeaveTypeFormSchema.parse(values);
  const trimmedDescription = parsed.description?.trim();

  const payload: Record<string, unknown> = {
    name: parsed.name,
    code: parsed.code,
    description: trimmedDescription || "",
    isPaid: parsed.isPaid,
    annualAllocation: parsed.annualAllocation,
    allowHalfDay: parsed.allowHalfDay,
    allowNegativeBalance: parsed.allowNegativeBalance,
    allowDuringNoticePeriod: parsed.allowDuringNoticePeriod,
    applicableEmploymentStatuses: parsed.applicableEmploymentStatuses,
    deductWeekends: parsed.deductWeekends,
    deductHolidays: parsed.deductHolidays,
    requiresAttachment: parsed.requiresAttachment,
    isCarryForwardEnabled: parsed.isCarryForwardEnabled,
    maxCarryForwardDays: parsed.isCarryForwardEnabled
      ? parsed.maxCarryForwardDays
      : 0,
    isActive: parsed.isActive,
  };

  if (parsed.maxConsecutiveDays !== undefined) {
    payload.maxConsecutiveDays = parsed.maxConsecutiveDays;
  } else if (hadExistingMaxConsecutiveDays) {
    payload.maxConsecutiveDays = null;
  }

  return UpdateLeaveTypeSchema.parse(payload);
}

export function normalizeLeaveTypeQueryParams(
  params?: Partial<ListLeaveTypesQuery>,
): ListLeaveTypesQuery {
  if (!params) return {};
  return ListLeaveTypesQuerySchema.parse({
    ...(params.page !== undefined ? { page: params.page } : {}),
    ...(params.limit !== undefined ? { limit: params.limit } : {}),
    ...(typeof params.isActive === "boolean"
      ? { isActive: params.isActive }
      : {}),
    ...(typeof params.isPaid === "boolean" ? { isPaid: params.isPaid } : {}),
  });
}
