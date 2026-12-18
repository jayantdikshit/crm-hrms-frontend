import { z } from "zod";
import { OBJECT_ID_REGEX } from "@/schemas/employee.schema";
import { isValidIsoCalendarDate } from "@/schemas/date.utils";

export const HOLIDAY_TYPES = [
  "PUBLIC",
  "REGIONAL",
  "COMPANY",
  "OPTIONAL",
] as const;

export const HOLIDAY_TYPE_LABELS: Record<(typeof HOLIDAY_TYPES)[number], string> =
  {
    PUBLIC: "Public",
    REGIONAL: "Regional",
    COMPANY: "Company",
    OPTIONAL: "Optional",
  };

export const HOLIDAY_NAME_MIN_LENGTH = 2;
export const HOLIDAY_NAME_MAX_LENGTH = 100;
export const HOLIDAY_DESCRIPTION_MAX_LENGTH = 500;
export const MIN_HOLIDAY_YEAR = 2000;
export const MAX_HOLIDAY_YEAR = 2100;

export const HolidayFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(
      HOLIDAY_NAME_MIN_LENGTH,
      `Holiday name must be at least ${HOLIDAY_NAME_MIN_LENGTH} characters`,
    )
    .max(
      HOLIDAY_NAME_MAX_LENGTH,
      `Holiday name cannot exceed ${HOLIDAY_NAME_MAX_LENGTH} characters`,
    ),
  date: z
    .string()
    .trim()
    .refine(
      isValidIsoCalendarDate,
      "Please enter a valid date in YYYY-MM-DD format",
    ),
  type: z.enum(HOLIDAY_TYPES).default("PUBLIC"),
  branchId: z
    .string()
    .trim()
    .refine(
      (val) => val === "" || OBJECT_ID_REGEX.test(val),
      "Selected branch identifier is invalid",
    )
    .default(""),
  description: z
    .string()
    .trim()
    .max(
      HOLIDAY_DESCRIPTION_MAX_LENGTH,
      `Description cannot exceed ${HOLIDAY_DESCRIPTION_MAX_LENGTH} characters`,
    )
    .optional(),
  isActive: z.boolean().default(true),
});

const HolidayApiPatchBaseObjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(
      HOLIDAY_NAME_MIN_LENGTH,
      `Holiday name must be at least ${HOLIDAY_NAME_MIN_LENGTH} characters`,
    )
    .max(
      HOLIDAY_NAME_MAX_LENGTH,
      `Holiday name cannot exceed ${HOLIDAY_NAME_MAX_LENGTH} characters`,
    ),
  date: z
    .string()
    .trim()
    .refine(
      isValidIsoCalendarDate,
      "Please enter a valid date in YYYY-MM-DD format",
    ),
  type: z.enum(HOLIDAY_TYPES),
  branchId: z
    .union([
      z.null(),
      z.string().regex(OBJECT_ID_REGEX, "Invalid branch identifier"),
    ])
    .optional(),
  description: z
    .string()
    .trim()
    .max(
      HOLIDAY_DESCRIPTION_MAX_LENGTH,
      `Description cannot exceed ${HOLIDAY_DESCRIPTION_MAX_LENGTH} characters`,
    )
    .optional(),
  isActive: z.boolean(),
});

const HolidayApiCoreObjectSchema = HolidayApiPatchBaseObjectSchema.extend({
  type: z.enum(HOLIDAY_TYPES).default("PUBLIC"),
  isActive: z.boolean().default(true),
});

export const CreateHolidaySchema = HolidayApiCoreObjectSchema.strict();

export const UpdateHolidaySchema = HolidayApiPatchBaseObjectSchema.partial().strict();

export const ListHolidaysQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    year: z.coerce
      .number()
      .int()
      .min(MIN_HOLIDAY_YEAR)
      .max(MAX_HOLIDAY_YEAR)
      .optional(),
    branchId: z
      .string()
      .trim()
      .refine(
        (val) => val === "company" || val === "null" || OBJECT_ID_REGEX.test(val),
        "Invalid branch filter identifier",
      )
      .optional(),
    startDate: z
      .string()
      .trim()
      .refine(
        isValidIsoCalendarDate,
        "Start date must be a valid YYYY-MM-DD date",
      )
      .optional(),
    endDate: z
      .string()
      .trim()
      .refine(
        isValidIsoCalendarDate,
        "End date must be a valid YYYY-MM-DD date",
      )
      .optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.startDate && data.endDate && data.startDate > data.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "End date must be on or after start date",
      });
    }
  });

export type HolidayFormValues = z.infer<typeof HolidayFormSchema>;
export type CreateHolidayPayload = z.infer<typeof CreateHolidaySchema>;
export type UpdateHolidayPayload = z.infer<typeof UpdateHolidaySchema>;
export type ListHolidaysQuery = z.infer<typeof ListHolidaysQuerySchema>;

export function buildCreateHolidayPayload(
  values: HolidayFormValues,
): CreateHolidayPayload {
  const parsed = HolidayFormSchema.parse(values);
  const trimmedDescription = parsed.description?.trim();

  return CreateHolidaySchema.parse({
    name: parsed.name,
    date: parsed.date,
    type: parsed.type,
    branchId: parsed.branchId ? parsed.branchId : null,
    ...(trimmedDescription ? { description: trimmedDescription } : {}),
    isActive: parsed.isActive,
  });
}

export function buildUpdateHolidayPayload(
  values: HolidayFormValues,
): UpdateHolidayPayload {
  const parsed = HolidayFormSchema.parse(values);
  const trimmedDescription = parsed.description?.trim();

  return UpdateHolidaySchema.parse({
    name: parsed.name,
    date: parsed.date,
    type: parsed.type,
    branchId: parsed.branchId ? parsed.branchId : null,
    description: trimmedDescription || "",
    isActive: parsed.isActive,
  });
}

export function normalizeHolidayQueryParams(
  params?: Partial<ListHolidaysQuery>,
): ListHolidaysQuery {
  if (!params) return {};
  const trimmedBranch = params.branchId?.trim();
  const trimmedStart = params.startDate?.trim();
  const trimmedEnd = params.endDate?.trim();

  return ListHolidaysQuerySchema.parse({
    ...(params.page !== undefined ? { page: params.page } : {}),
    ...(params.limit !== undefined ? { limit: params.limit } : {}),
    ...(params.year !== undefined ? { year: params.year } : {}),
    ...(trimmedBranch ? { branchId: trimmedBranch } : {}),
    ...(trimmedStart ? { startDate: trimmedStart } : {}),
    ...(trimmedEnd ? { endDate: trimmedEnd } : {}),
    ...(typeof params.isActive === "boolean"
      ? { isActive: params.isActive }
      : {}),
  });
}

export interface HolidayListFilterState {
  yearInput: string;
  branchFilter: string;
  statusFilter: "all" | "active" | "inactive";
  startDate: string;
  endDate: string;
}

export interface SavedHolidayFilterTarget {
  date: string;
  year?: number;
  branchId?: string | null;
  isActive?: boolean;
}

/**
 * Aligns active HR holiday table filters so a newly created or updated holiday
 * is never hidden by a conflicting year, branch scope, status, or date-range filter.
 */
export function alignHolidayFiltersForSavedItem(
  filters: HolidayListFilterState,
  saved: SavedHolidayFilterTarget,
): HolidayListFilterState {
  const savedDate = saved.date.slice(0, 10);
  const parsedDateYear = Number(savedDate.slice(0, 4));
  const savedYear =
    typeof saved.year === "number" && Number.isInteger(saved.year)
      ? saved.year
      : parsedDateYear;

  let nextYearInput = filters.yearInput;
  const trimmedYear = filters.yearInput.trim();
  if (trimmedYear !== "" && Number(trimmedYear) !== savedYear) {
    nextYearInput = Number.isInteger(savedYear) ? String(savedYear) : "";
  }

  let nextBranchFilter = filters.branchFilter;
  if (
    nextBranchFilter !== "" &&
    ((nextBranchFilter === "company" && Boolean(saved.branchId)) ||
      (nextBranchFilter !== "company" &&
        Boolean(saved.branchId) &&
        nextBranchFilter !== saved.branchId))
  ) {
    nextBranchFilter = "";
  }

  let nextStatusFilter = filters.statusFilter;
  if (
    (nextStatusFilter === "active" && saved.isActive === false) ||
    (nextStatusFilter === "inactive" && saved.isActive === true)
  ) {
    nextStatusFilter = "all";
  }

  const nextStartDate =
    filters.startDate && savedDate < filters.startDate ? "" : filters.startDate;
  const nextEndDate =
    filters.endDate && savedDate > filters.endDate ? "" : filters.endDate;

  return {
    yearInput: nextYearInput,
    branchFilter: nextBranchFilter,
    statusFilter: nextStatusFilter,
    startDate: nextStartDate,
    endDate: nextEndDate,
  };
}
