import { z } from "zod";
import { OBJECT_ID_REGEX } from "@/schemas/employee.schema";
import { isValidIsoCalendarDate } from "@/schemas/date.utils";

export const WEEKLY_OFF_NAME_MIN_LENGTH = 2;
export const WEEKLY_OFF_NAME_MAX_LENGTH = 100;
export const WEEKLY_OFF_DESCRIPTION_MAX_LENGTH = 500;

export const DAY_OF_WEEK_OPTIONS = [
  { value: 0, label: "Sunday", short: "Sun" },
  { value: 1, label: "Monday", short: "Mon" },
  { value: 2, label: "Tuesday", short: "Tue" },
  { value: 3, label: "Wednesday", short: "Wed" },
  { value: 4, label: "Thursday", short: "Thu" },
  { value: 5, label: "Friday", short: "Fri" },
  { value: 6, label: "Saturday", short: "Sat" },
] as const;

export const OCCURRENCE_OPTIONS = [
  { value: 1, label: "1st" },
  { value: 2, label: "2nd" },
  { value: 3, label: "3rd" },
  { value: 4, label: "4th" },
  { value: 5, label: "5th" },
] as const;

export const ALL_OCCURRENCES = [1, 2, 3, 4, 5] as const;

export const WeeklyOffDaySchema = z
  .object({
    dayOfWeek: z.coerce
      .number()
      .int("Day of week must be an integer between 0 and 6")
      .min(0, "Day of week must be between Sunday (0) and Saturday (6)")
      .max(6, "Day of week must be between Sunday (0) and Saturday (6)"),
    occurrences: z
      .array(
        z.coerce
          .number()
          .int("Occurrence must be between 1st and 5th")
          .min(1, "Occurrence must be at least 1 (1st)")
          .max(5, "Occurrence cannot exceed 5 (5th)"),
      )
      .min(1, "Select at least one week occurrence for each chosen day")
      .max(5, "Cannot specify more than 5 occurrences per day")
      .transform((arr) => Array.from(new Set(arr)).sort((a, b) => a - b)),
  })
  .strict();

function validateWeeklyOffRuleDatesAndDays(
  data: {
    days?: Array<{ dayOfWeek: number; occurrences: number[] }>;
    effectiveFrom?: string;
    effectiveTo?: string | null;
  },
  ctx: z.RefinementCtx,
) {
  if (data.days) {
    const seenDays = new Set<number>();
    data.days.forEach((rule, index) => {
      if (seenDays.has(rule.dayOfWeek)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["days", index, "dayOfWeek"],
          message: "Duplicate day of week entries are not allowed",
        });
      }
      seenDays.add(rule.dayOfWeek);
    });
  }

  if (data.effectiveFrom && data.effectiveTo) {
    if (data.effectiveTo < data.effectiveFrom) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["effectiveTo"],
        message: "Effective To date must be on or after Effective From date",
      });
    }
  }
}

export const WeeklyOffFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(
        WEEKLY_OFF_NAME_MIN_LENGTH,
        `Schedule name must be at least ${WEEKLY_OFF_NAME_MIN_LENGTH} characters`,
      )
      .max(
        WEEKLY_OFF_NAME_MAX_LENGTH,
        `Schedule name cannot exceed ${WEEKLY_OFF_NAME_MAX_LENGTH} characters`,
      ),
    description: z
      .string()
      .trim()
      .max(
        WEEKLY_OFF_DESCRIPTION_MAX_LENGTH,
        `Description cannot exceed ${WEEKLY_OFF_DESCRIPTION_MAX_LENGTH} characters`,
      )
      .optional(),
    branchId: z
      .string()
      .trim()
      .refine(
        (val) => val === "" || OBJECT_ID_REGEX.test(val),
        "Selected branch identifier is invalid",
      )
      .default(""),
    days: z
      .array(WeeklyOffDaySchema)
      .min(1, "Select at least one weekly off day"),
    effectiveFrom: z
      .string()
      .trim()
      .refine(
        isValidIsoCalendarDate,
        "Effective From must be a valid YYYY-MM-DD date",
      ),
    effectiveTo: z
      .union([
        z.literal(""),
        z.null(),
        z
          .string()
          .trim()
          .refine(
            isValidIsoCalendarDate,
            "Effective To must be a valid YYYY-MM-DD date",
          ),
      ])
      .optional(),
    isActive: z.boolean().default(true),
  })
  .superRefine(validateWeeklyOffRuleDatesAndDays);

export const CreateWeeklyOffSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(WEEKLY_OFF_NAME_MIN_LENGTH)
      .max(WEEKLY_OFF_NAME_MAX_LENGTH),
    description: z
      .string()
      .trim()
      .max(WEEKLY_OFF_DESCRIPTION_MAX_LENGTH)
      .optional(),
    branchId: z
      .union([
        z.null(),
        z.string().regex(OBJECT_ID_REGEX, "Invalid branch identifier"),
      ])
      .optional(),
    days: z.array(WeeklyOffDaySchema).min(1),
    effectiveFrom: z.string().trim().refine(isValidIsoCalendarDate),
    effectiveTo: z
      .union([z.null(), z.string().trim().refine(isValidIsoCalendarDate)])
      .optional(),
    isActive: z.boolean().default(true),
  })
  .strict()
  .superRefine(validateWeeklyOffRuleDatesAndDays);

/**
 * Backend UpdateWeeklyOffConfigDto intentionally forbids branchId
 * (with ValidationPipe forbidNonWhitelisted: true). Never include branchId here.
 */
export const UpdateWeeklyOffSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(WEEKLY_OFF_NAME_MIN_LENGTH)
      .max(WEEKLY_OFF_NAME_MAX_LENGTH)
      .optional(),
    description: z
      .string()
      .trim()
      .max(WEEKLY_OFF_DESCRIPTION_MAX_LENGTH)
      .optional(),
    days: z.array(WeeklyOffDaySchema).min(1).optional(),
    effectiveFrom: z
      .string()
      .trim()
      .refine(isValidIsoCalendarDate)
      .optional(),
    effectiveTo: z
      .union([z.null(), z.string().trim().refine(isValidIsoCalendarDate)])
      .optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .superRefine(validateWeeklyOffRuleDatesAndDays);

export const UpdateWeeklyOffStatusSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict();

export const ListWeeklyOffQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    branchId: z
      .string()
      .trim()
      .refine(
        (val) => val === "company" || val === "null" || OBJECT_ID_REGEX.test(val),
        "Invalid branch scope filter",
      )
      .optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const CheckWeeklyOffQuerySchema = z
  .object({
    date: z
      .string()
      .trim()
      .refine(
        isValidIsoCalendarDate,
        "Date must be a valid YYYY-MM-DD calendar date",
      ),
    branchId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, "Invalid branch identifier")
      .optional(),
  })
  .strict();

export type WeeklyOffDayInput = z.infer<typeof WeeklyOffDaySchema>;
export type WeeklyOffFormValues = z.infer<typeof WeeklyOffFormSchema>;
export type CreateWeeklyOffPayload = z.infer<typeof CreateWeeklyOffSchema>;
export type UpdateWeeklyOffPayload = z.infer<typeof UpdateWeeklyOffSchema>;
export type ListWeeklyOffQuery = z.infer<typeof ListWeeklyOffQuerySchema>;
export type CheckWeeklyOffQuery = z.infer<typeof CheckWeeklyOffQuerySchema>;

export function buildCreateWeeklyOffPayload(
  values: WeeklyOffFormValues,
): CreateWeeklyOffPayload {
  const parsed = WeeklyOffFormSchema.parse(values);
  const trimmedDescription = parsed.description?.trim();
  const normalizedEffectiveTo =
    typeof parsed.effectiveTo === "string" && parsed.effectiveTo.trim() !== ""
      ? parsed.effectiveTo.trim()
      : null;

  return CreateWeeklyOffSchema.parse({
    name: parsed.name,
    ...(trimmedDescription ? { description: trimmedDescription } : {}),
    branchId: parsed.branchId ? parsed.branchId : null,
    days: parsed.days,
    effectiveFrom: parsed.effectiveFrom,
    ...(normalizedEffectiveTo ? { effectiveTo: normalizedEffectiveTo } : {}),
    isActive: parsed.isActive,
  });
}

/**
 * Strips branchId because backend UpdateWeeklyOffConfigDto rejects non-whitelisted fields.
 */
export function buildUpdateWeeklyOffPayload(
  values: WeeklyOffFormValues,
): UpdateWeeklyOffPayload {
  const parsed = WeeklyOffFormSchema.parse(values);
  const trimmedDescription = parsed.description?.trim();
  const normalizedEffectiveTo =
    typeof parsed.effectiveTo === "string" && parsed.effectiveTo.trim() !== ""
      ? parsed.effectiveTo.trim()
      : null;

  return UpdateWeeklyOffSchema.parse({
    name: parsed.name,
    description: trimmedDescription || "",
    days: parsed.days,
    effectiveFrom: parsed.effectiveFrom,
    effectiveTo: normalizedEffectiveTo,
    isActive: parsed.isActive,
  });
}

export function normalizeWeeklyOffQueryParams(
  params?: Partial<ListWeeklyOffQuery>,
): ListWeeklyOffQuery {
  if (!params) return {};
  const trimmedBranch = params.branchId?.trim();
  return ListWeeklyOffQuerySchema.parse({
    ...(params.page !== undefined ? { page: params.page } : {}),
    ...(params.limit !== undefined ? { limit: params.limit } : {}),
    ...(trimmedBranch ? { branchId: trimmedBranch } : {}),
    ...(typeof params.isActive === "boolean"
      ? { isActive: params.isActive }
      : {}),
  });
}

export function formatWeeklyOffDaysSummary(
  days: Array<{ dayOfWeek: number; occurrences: number[] }>,
): string {
  if (!days || days.length === 0) return "No weekly off days configured";
  return [...days]
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
    .map((rule) => {
      const dayMeta = DAY_OF_WEEK_OPTIONS.find(
        (d) => d.value === rule.dayOfWeek,
      );
      const dayName = dayMeta ? dayMeta.short : `Day ${rule.dayOfWeek}`;
      const uniqueOccurrences = Array.from(new Set(rule.occurrences)).sort(
        (a, b) => a - b,
      );
      if (uniqueOccurrences.length === 5) {
        return `${dayName} (All)`;
      }
      const occLabels = uniqueOccurrences.map(
        (o) =>
          OCCURRENCE_OPTIONS.find((opt) => opt.value === o)?.label ?? String(o),
      );
      return `${dayName} (${occLabels.join(", ")})`;
    })
    .join(" · ");
}
