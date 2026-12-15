import { z } from "zod";
import { OBJECT_ID_REGEX } from "@/schemas/employee.schema";
import { isValidIsoCalendarDate } from "@/schemas/date.utils";

export const COMP_OFF_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "REDEEMED",
  "EXPIRED",
] as const;

export type CompOffStatusValue = (typeof COMP_OFF_STATUSES)[number];

export const COMP_OFF_STATUS_LABELS: Record<CompOffStatusValue, string> = {
  PENDING: "Pending Review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  REDEEMED: "Redeemed",
  EXPIRED: "Expired",
};

export const COMP_OFF_EARNED_DAYS_OPTIONS = [0.5, 1] as const;
export const COMP_OFF_LIST_SCOPES = ["team", "org"] as const;
export type CompOffListScope = (typeof COMP_OFF_LIST_SCOPES)[number];

export const COMP_OFF_REASON_MIN_LENGTH = 5;
export const COMP_OFF_REASON_MAX_LENGTH = 500;
export const COMP_OFF_REMARKS_MAX_LENGTH = 500;

export const COMP_OFF_VALIDITY_DAYS_MIN = 1;
export const COMP_OFF_VALIDITY_DAYS_MAX = 365;
export const COMP_OFF_MINUTES_MIN = 1;
export const COMP_OFF_MINUTES_MAX = 1440;
export const COMP_OFF_CONFIG_DEFAULTS = {
  validityDays: 90,
  minimumQualifyingMinutes: 1,
  fullDayThresholdMinutes: 240,
} as const;

export const ClaimCompOffFormSchema = z.object({
  attendanceDate: z
    .string()
    .trim()
    .refine(
      isValidIsoCalendarDate,
      "Please enter a valid attendance date in YYYY-MM-DD format",
    ),
  reason: z
    .string()
    .trim()
    .min(
      COMP_OFF_REASON_MIN_LENGTH,
      `Justification must be at least ${COMP_OFF_REASON_MIN_LENGTH} characters`,
    )
    .max(
      COMP_OFF_REASON_MAX_LENGTH,
      `Justification cannot exceed ${COMP_OFF_REASON_MAX_LENGTH} characters`,
    ),
});

export const ClaimCompOffSchema = ClaimCompOffFormSchema.strict();

const EarnedDaysValueSchema = z.coerce
  .number({ invalid_type_error: "Granted days must be 0.5 or 1" })
  .refine((val) => val === 0.5 || val === 1, {
    message: "Earned days must be either 0.5 (half day) or 1 (full day)",
  });

export const ReviewCompOffFormSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"], {
    required_error: "Review decision is required",
  }),
  earnedDays: EarnedDaysValueSchema.optional(),
  remarks: z
    .string()
    .trim()
    .max(
      COMP_OFF_REMARKS_MAX_LENGTH,
      `Remarks cannot exceed ${COMP_OFF_REMARKS_MAX_LENGTH} characters`,
    )
    .optional(),
});

export const ReviewCompOffSchema = z
  .object({
    status: z.enum(["APPROVED", "REJECTED"]),
    earnedDays: EarnedDaysValueSchema.optional(),
    remarks: z.string().trim().max(COMP_OFF_REMARKS_MAX_LENGTH).optional(),
  })
  .strict();

export const ListCompOffQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    employeeId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, "Invalid employee identifier")
      .optional(),
    status: z.enum(COMP_OFF_STATUSES).optional(),
    scope: z.enum(COMP_OFF_LIST_SCOPES).optional(),
  })
  .strict();

export type ClaimCompOffFormValues = z.infer<typeof ClaimCompOffFormSchema>;
export type ClaimCompOffPayload = z.infer<typeof ClaimCompOffSchema>;
export type ReviewCompOffFormValues = z.infer<typeof ReviewCompOffFormSchema>;
export type ReviewCompOffPayload = z.infer<typeof ReviewCompOffSchema>;
export type ListCompOffQuery = z.infer<typeof ListCompOffQuerySchema>;

export function buildClaimCompOffPayload(
  values: ClaimCompOffFormValues,
): ClaimCompOffPayload {
  const parsed = ClaimCompOffFormSchema.parse(values);
  return ClaimCompOffSchema.parse({
    attendanceDate: parsed.attendanceDate,
    reason: parsed.reason,
  });
}

export function buildReviewCompOffPayload(
  values: ReviewCompOffFormValues,
): ReviewCompOffPayload {
  const parsed = ReviewCompOffFormSchema.parse(values);
  const trimmedRemarks = parsed.remarks?.trim();

  if (parsed.status === "REJECTED") {
    return ReviewCompOffSchema.parse({
      status: "REJECTED",
      ...(trimmedRemarks ? { remarks: trimmedRemarks } : {}),
    });
  }

  return ReviewCompOffSchema.parse({
    status: "APPROVED",
    ...(parsed.earnedDays !== undefined
      ? { earnedDays: parsed.earnedDays }
      : {}),
    ...(trimmedRemarks ? { remarks: trimmedRemarks } : {}),
  });
}

export function normalizeCompOffQueryParams(
  params?: Partial<ListCompOffQuery>,
): ListCompOffQuery {
  if (!params) return {};
  const trimmedEmp = params.employeeId?.trim();
  const trimmedStatus =
    typeof params.status === "string" ? params.status.trim() : undefined;
  const trimmedScope =
    typeof params.scope === "string" ? params.scope.trim() : undefined;

  return ListCompOffQuerySchema.parse({
    ...(params.page !== undefined ? { page: params.page } : {}),
    ...(params.limit !== undefined ? { limit: params.limit } : {}),
    ...(trimmedEmp ? { employeeId: trimmedEmp } : {}),
    ...(trimmedStatus ? { status: trimmedStatus } : {}),
    ...(trimmedScope ? { scope: trimmedScope } : {}),
  });
}

/**
 * Resolves default granted days when opening the approval review dialog,
 * preserving 0.5 vs 1 from the underlying Comp-Off claim instead of hardcoding 1.
 */
export function resolveDefaultCompOffReviewDays(earnedDays?: number): 0.5 | 1 {
  return earnedDays === 0.5 ? 0.5 : 1;
}

export const UpdateCompOffConfigFormSchema = z
  .object({
    validityDays: z.coerce
      .number({ invalid_type_error: "Validity days must be a whole number" })
      .int("Validity days must be a whole number")
      .min(
        COMP_OFF_VALIDITY_DAYS_MIN,
        `Validity days must be at least ${COMP_OFF_VALIDITY_DAYS_MIN}`,
      )
      .max(
        COMP_OFF_VALIDITY_DAYS_MAX,
        `Validity days cannot exceed ${COMP_OFF_VALIDITY_DAYS_MAX}`,
      ),
    minimumQualifyingMinutes: z.coerce
      .number({
        invalid_type_error: "Minimum qualifying minutes must be a whole number",
      })
      .int("Minimum qualifying minutes must be a whole number")
      .min(
        COMP_OFF_MINUTES_MIN,
        `Minimum qualifying minutes must be at least ${COMP_OFF_MINUTES_MIN}`,
      )
      .max(
        COMP_OFF_MINUTES_MAX,
        `Minimum qualifying minutes cannot exceed ${COMP_OFF_MINUTES_MAX}`,
      ),
    fullDayThresholdMinutes: z.coerce
      .number({
        invalid_type_error: "Full-day threshold must be a whole number",
      })
      .int("Full-day threshold must be a whole number")
      .min(
        COMP_OFF_MINUTES_MIN,
        `Full-day threshold must be at least ${COMP_OFF_MINUTES_MIN}`,
      )
      .max(
        COMP_OFF_MINUTES_MAX,
        `Full-day threshold cannot exceed ${COMP_OFF_MINUTES_MAX}`,
      ),
  })
  .superRefine((data, ctx) => {
    if (data.fullDayThresholdMinutes < data.minimumQualifyingMinutes) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fullDayThresholdMinutes"],
        message:
          "Full-day threshold must be greater than or equal to minimum qualifying minutes",
      });
    }
  });

export const UpdateCompOffConfigSchema =
  UpdateCompOffConfigFormSchema.innerType()
    .partial()
    .strict()
    .superRefine((data, ctx) => {
      if (
        data.validityDays === undefined &&
        data.minimumQualifyingMinutes === undefined &&
        data.fullDayThresholdMinutes === undefined
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "At least one configuration field must be provided",
        });
      }
      if (
        typeof data.fullDayThresholdMinutes === "number" &&
        typeof data.minimumQualifyingMinutes === "number" &&
        data.fullDayThresholdMinutes < data.minimumQualifyingMinutes
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["fullDayThresholdMinutes"],
          message:
            "Full-day threshold must be greater than or equal to minimum qualifying minutes",
        });
      }
    });

export type UpdateCompOffConfigFormValues = z.infer<
  typeof UpdateCompOffConfigFormSchema
>;
export type UpdateCompOffConfigPayload = z.infer<
  typeof UpdateCompOffConfigSchema
>;

export function buildUpdateCompOffConfigPayload(
  values: UpdateCompOffConfigFormValues,
): UpdateCompOffConfigPayload {
  const parsed = UpdateCompOffConfigFormSchema.parse(values);
  return UpdateCompOffConfigSchema.parse({
    validityDays: parsed.validityDays,
    minimumQualifyingMinutes: parsed.minimumQualifyingMinutes,
    fullDayThresholdMinutes: parsed.fullDayThresholdMinutes,
  });
}
