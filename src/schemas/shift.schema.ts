import { z } from "zod";
import { OBJECT_ID_REGEX } from "@/schemas/employee.schema";

export const SHIFT_NAME_MIN_LENGTH = 2;
export const SHIFT_NAME_MAX_LENGTH = 100;
export const SHIFT_CODE_MIN_LENGTH = 2;
export const SHIFT_CODE_MAX_LENGTH = 20;

export const MIN_GRACE_PERIOD_MINUTES = 0;
export const MAX_GRACE_PERIOD_MINUTES = 60;
export const DEFAULT_GRACE_PERIOD_MINUTES = 15;

export const MIN_BREAK_DURATION_MINUTES = 0;
export const MAX_BREAK_DURATION_MINUTES = 180;
export const DEFAULT_BREAK_DURATION_MINUTES = 60;

export const MIN_FULL_DAY_MINUTES = 60;
export const MAX_FULL_DAY_MINUTES = 720;
export const DEFAULT_FULL_DAY_MINUTES = 480;

export const MIN_HALF_DAY_MINUTES = 30;
export const MAX_HALF_DAY_MINUTES = 480;
export const DEFAULT_HALF_DAY_MINUTES = 240;

export const MIN_OVERTIME_THRESHOLD_MINUTES = 0;
export const MAX_OVERTIME_THRESHOLD_MINUTES = 720;
export const DEFAULT_OVERTIME_THRESHOLD_MINUTES = 480;

export const SHIFT_NAME_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9 ._()-]*$/;
export const SHIFT_CODE_REGEX = /^[A-Za-z0-9_-]+$/;
export const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseTimeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function computeShiftDurationMinutes(
  startTime: string,
  endTime: string,
  isOvernight: boolean,
): number {
  if (!TIME_24H_REGEX.test(startTime) || !TIME_24H_REGEX.test(endTime)) {
    return 0;
  }
  const startMinutes = parseTimeToMinutes(startTime);
  const endMinutes = parseTimeToMinutes(endTime);
  return !isOvernight
    ? endMinutes - startMinutes
    : 1440 - startMinutes + endMinutes;
}

const gracePeriodMinutesBase = z.coerce
  .number({ error: "Grace period must be a whole number" })
  .int("Grace period must be a whole number")
  .min(
    MIN_GRACE_PERIOD_MINUTES,
    `Grace period must be at least ${MIN_GRACE_PERIOD_MINUTES} minutes`,
  )
  .max(
    MAX_GRACE_PERIOD_MINUTES,
    `Grace period cannot exceed ${MAX_GRACE_PERIOD_MINUTES} minutes`,
  );

const breakDurationMinutesBase = z.coerce
  .number({ error: "Break duration must be a whole number" })
  .int("Break duration must be a whole number")
  .min(
    MIN_BREAK_DURATION_MINUTES,
    `Break duration must be at least ${MIN_BREAK_DURATION_MINUTES} minutes`,
  )
  .max(
    MAX_BREAK_DURATION_MINUTES,
    `Break duration cannot exceed ${MAX_BREAK_DURATION_MINUTES} minutes`,
  );

const minWorkMinutesForFullDayBase = z.coerce
  .number({ error: "Full-day minutes must be a whole number" })
  .int("Full-day minutes must be a whole number")
  .min(
    MIN_FULL_DAY_MINUTES,
    `Full-day work minutes must be at least ${MIN_FULL_DAY_MINUTES}m`,
  )
  .max(
    MAX_FULL_DAY_MINUTES,
    `Full-day work minutes cannot exceed ${MAX_FULL_DAY_MINUTES}m`,
  );

const minWorkMinutesForHalfDayBase = z.coerce
  .number({ error: "Half-day minutes must be a whole number" })
  .int("Half-day minutes must be a whole number")
  .min(
    MIN_HALF_DAY_MINUTES,
    `Half-day work minutes must be at least ${MIN_HALF_DAY_MINUTES}m`,
  )
  .max(
    MAX_HALF_DAY_MINUTES,
    `Half-day work minutes cannot exceed ${MAX_HALF_DAY_MINUTES}m`,
  );

const overtimeThresholdMinutesBase = z.coerce
  .number({ error: "Overtime threshold must be a whole number" })
  .int("Overtime threshold must be a whole number")
  .min(
    MIN_OVERTIME_THRESHOLD_MINUTES,
    `Overtime threshold must be at least ${MIN_OVERTIME_THRESHOLD_MINUTES}m`,
  )
  .max(
    MAX_OVERTIME_THRESHOLD_MINUTES,
    `Overtime threshold cannot exceed ${MAX_OVERTIME_THRESHOLD_MINUTES}m`,
  );

const ShiftCoreObjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(
      SHIFT_NAME_MIN_LENGTH,
      `Shift name must be at least ${SHIFT_NAME_MIN_LENGTH} characters`,
    )
    .max(
      SHIFT_NAME_MAX_LENGTH,
      `Shift name cannot exceed ${SHIFT_NAME_MAX_LENGTH} characters`,
    )
    .regex(
      SHIFT_NAME_REGEX,
      "Name may contain only letters, numbers, spaces, dots, underscores, hyphens, and parentheses",
    ),
  code: z
    .string()
    .trim()
    .min(
      SHIFT_CODE_MIN_LENGTH,
      `Shift code must be at least ${SHIFT_CODE_MIN_LENGTH} characters`,
    )
    .max(
      SHIFT_CODE_MAX_LENGTH,
      `Shift code cannot exceed ${SHIFT_CODE_MAX_LENGTH} characters`,
    )
    .regex(
      SHIFT_CODE_REGEX,
      "Code may contain only letters, numbers, underscores, and hyphens",
    )
    .transform((val) => val.toUpperCase()),
  startTime: z
    .string()
    .trim()
    .regex(TIME_24H_REGEX, "Start time must be in 24-hour HH:mm format"),
  endTime: z
    .string()
    .trim()
    .regex(TIME_24H_REGEX, "End time must be in 24-hour HH:mm format"),
  isOvernight: z.boolean().default(false),
  gracePeriodMinutes: gracePeriodMinutesBase.default(
    DEFAULT_GRACE_PERIOD_MINUTES,
  ),
  breakDurationMinutes: breakDurationMinutesBase.default(
    DEFAULT_BREAK_DURATION_MINUTES,
  ),
  minWorkMinutesForFullDay: minWorkMinutesForFullDayBase.default(
    DEFAULT_FULL_DAY_MINUTES,
  ),
  minWorkMinutesForHalfDay: minWorkMinutesForHalfDayBase.default(
    DEFAULT_HALF_DAY_MINUTES,
  ),
  overtimeThresholdMinutes: overtimeThresholdMinutesBase.optional(),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

function validateShiftRules(
  data: {
    startTime: string;
    endTime: string;
    isOvernight: boolean;
    breakDurationMinutes: number;
    minWorkMinutesForFullDay: number;
    minWorkMinutesForHalfDay: number;
    overtimeThresholdMinutes?: number;
    isDefault: boolean;
    isActive: boolean;
  },
  ctx: z.RefinementCtx,
) {
  if (data.isDefault && data.isActive === false) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["isActive"],
      message: "The default organization shift must remain active.",
    });
  }

  if (
    !TIME_24H_REGEX.test(data.startTime) ||
    !TIME_24H_REGEX.test(data.endTime)
  ) {
    return;
  }

  if (data.startTime === data.endTime) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["endTime"],
      message: "Start time and end time cannot be identical.",
    });
    return;
  }

  const startMinutes = parseTimeToMinutes(data.startTime);
  const endMinutes = parseTimeToMinutes(data.endTime);

  if (!data.isOvernight && startMinutes >= endMinutes) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["endTime"],
      message:
        "End time must be after start time, or enable Overnight Shift if it crosses midnight.",
    });
    return;
  }

  if (data.isOvernight && startMinutes <= endMinutes) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["endTime"],
      message:
        "Overnight shift start time must be later than end time (e.g. 22:00 to 06:00).",
    });
    return;
  }

  const shiftDuration = computeShiftDurationMinutes(
    data.startTime,
    data.endTime,
    data.isOvernight,
  );

  if (data.breakDurationMinutes >= shiftDuration) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["breakDurationMinutes"],
      message: `Break duration (${data.breakDurationMinutes}m) must be less than total shift duration (${shiftDuration}m).`,
    });
    return;
  }

  const netWorkDuration = shiftDuration - data.breakDurationMinutes;

  if (data.minWorkMinutesForFullDay > netWorkDuration) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["minWorkMinutesForFullDay"],
      message: `Full-day minutes (${data.minWorkMinutesForFullDay}m) cannot exceed scheduled net work duration (${netWorkDuration}m).`,
    });
  }

  if (data.minWorkMinutesForHalfDay >= data.minWorkMinutesForFullDay) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["minWorkMinutesForHalfDay"],
      message: `Half-day minutes (${data.minWorkMinutesForHalfDay}m) must be strictly less than full-day minutes (${data.minWorkMinutesForFullDay}m).`,
    });
  }

  const effectiveOt = data.overtimeThresholdMinutes ?? netWorkDuration;
  if (effectiveOt < netWorkDuration) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["overtimeThresholdMinutes"],
      message: `Overtime threshold (${effectiveOt}m) cannot be less than scheduled net work duration (${netWorkDuration}m).`,
    });
  }
}

export const CreateShiftSchema = ShiftCoreObjectSchema.strict().superRefine(
  validateShiftRules,
);

export type CreateShiftSchemaInput = z.input<typeof CreateShiftSchema>;
export type CreateShiftSchemaOutput = z.infer<typeof CreateShiftSchema>;

export const ShiftFormSchema = ShiftCoreObjectSchema.extend({
  overtimeThresholdMinutes: overtimeThresholdMinutesBase,
  replacementDefaultShiftId: z
    .string()
    .trim()
    .refine(
      (val) => !val || OBJECT_ID_REGEX.test(val),
      "Please select a valid replacement default shift",
    )
    .optional(),
})
  .strict()
  .superRefine(validateShiftRules);

export type ShiftFormValues = z.infer<typeof ShiftFormSchema>;

export const UpdateShiftSchema = ShiftCoreObjectSchema.extend({
  isOvernight: z.boolean(),
  gracePeriodMinutes: gracePeriodMinutesBase,
  breakDurationMinutes: breakDurationMinutesBase,
  minWorkMinutesForFullDay: minWorkMinutesForFullDayBase,
  minWorkMinutesForHalfDay: minWorkMinutesForHalfDayBase,
  isDefault: z.boolean(),
  isActive: z.boolean(),
})
  .partial()
  .extend({
    replacementDefaultShiftId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, "Please select a valid replacement default shift")
      .optional(),
  })
  .strict()
  .refine((val) => Object.keys(val).length > 0, {
    message: "At least one field must be provided to update a shift.",
  })
  .superRefine((data, ctx) => {
    if (data.isDefault === true && data.isActive === false) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["isActive"],
        message: "The default organization shift must remain active.",
      });
    }

    if (
      data.minWorkMinutesForHalfDay !== undefined &&
      data.minWorkMinutesForFullDay !== undefined &&
      data.minWorkMinutesForHalfDay >= data.minWorkMinutesForFullDay
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["minWorkMinutesForHalfDay"],
        message: `Half-day minutes (${data.minWorkMinutesForHalfDay}m) must be strictly less than full-day minutes (${data.minWorkMinutesForFullDay}m).`,
      });
    }

    if (
      data.startTime &&
      data.endTime &&
      TIME_24H_REGEX.test(data.startTime) &&
      TIME_24H_REGEX.test(data.endTime)
    ) {
      if (data.startTime === data.endTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endTime"],
          message: "Start time and end time cannot be identical.",
        });
        return;
      }

      if (data.isOvernight === undefined) return;

      const startMinutes = parseTimeToMinutes(data.startTime);
      const endMinutes = parseTimeToMinutes(data.endTime);

      if (!data.isOvernight && startMinutes >= endMinutes) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endTime"],
          message:
            "End time must be after start time, or enable Overnight Shift if it crosses midnight.",
        });
        return;
      }

      if (data.isOvernight && startMinutes <= endMinutes) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endTime"],
          message:
            "Overnight shift start time must be later than end time (e.g. 22:00 to 06:00).",
        });
        return;
      }

      const shiftDuration = computeShiftDurationMinutes(
        data.startTime,
        data.endTime,
        data.isOvernight,
      );

      if (data.breakDurationMinutes !== undefined) {
        if (data.breakDurationMinutes >= shiftDuration) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["breakDurationMinutes"],
            message: `Break duration (${data.breakDurationMinutes}m) must be less than total shift duration (${shiftDuration}m).`,
          });
          return;
        }

        const netWorkDuration = shiftDuration - data.breakDurationMinutes;

        if (
          data.minWorkMinutesForFullDay !== undefined &&
          data.minWorkMinutesForFullDay > netWorkDuration
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["minWorkMinutesForFullDay"],
            message: `Full-day minutes (${data.minWorkMinutesForFullDay}m) cannot exceed scheduled net work duration (${netWorkDuration}m).`,
          });
        }

        if (
          data.overtimeThresholdMinutes !== undefined &&
          data.overtimeThresholdMinutes < netWorkDuration
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["overtimeThresholdMinutes"],
            message: `Overtime threshold (${data.overtimeThresholdMinutes}m) cannot be less than scheduled net work duration (${netWorkDuration}m).`,
          });
        }
      }
    }
  });

export type UpdateShiftSchemaInput = z.infer<typeof UpdateShiftSchema>;

export const AssignShiftSchema = z
  .object({
    employeeId: z
      .string()
      .trim()
      .min(1, "Please select an employee")
      .pipe(
        z.string().regex(OBJECT_ID_REGEX, "Please select a valid employee"),
      ),
    shiftId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, "Please select a valid shift")
      .nullable(),
  })
  .strict();

export type AssignShiftPayload = z.infer<typeof AssignShiftSchema>;

/**
 * Builds an explicit CreateShiftDto payload matching backend ValidationPipe (`forbidNonWhitelisted`).
 */
export function buildCreateShiftPayload(values: ShiftFormValues) {
  return CreateShiftSchema.parse({
    name: values.name,
    code: values.code,
    startTime: values.startTime,
    endTime: values.endTime,
    isOvernight: values.isOvernight,
    gracePeriodMinutes: values.gracePeriodMinutes,
    breakDurationMinutes: values.breakDurationMinutes,
    minWorkMinutesForFullDay: values.minWorkMinutesForFullDay,
    minWorkMinutesForHalfDay: values.minWorkMinutesForHalfDay,
    overtimeThresholdMinutes: values.overtimeThresholdMinutes,
    isDefault: values.isDefault,
    isActive: values.isActive,
  });
}

/**
 * Builds an explicit partial UpdateShiftDto payload — never leaks `id`, `createdAt`, or `updatedAt`.
 */
export function buildUpdateShiftPayload(
  values: ShiftFormValues,
  initial: {
    name: string;
    code: string;
    startTime: string;
    endTime: string;
    isOvernight: boolean;
    gracePeriodMinutes: number;
    breakDurationMinutes: number;
    minWorkMinutesForFullDay: number;
    minWorkMinutesForHalfDay: number;
    overtimeThresholdMinutes: number;
    isDefault: boolean;
    isActive: boolean;
  },
): UpdateShiftSchemaInput {
  const validated = ShiftFormSchema.parse(values);
  const payload: Record<string, unknown> = {};
  const trimmedName = validated.name.trim();
  const normalizedCode = validated.code.trim().toUpperCase();

  if (trimmedName !== initial.name) payload.name = trimmedName;
  if (normalizedCode !== initial.code.trim().toUpperCase()) {
    payload.code = normalizedCode;
  }
  if (validated.startTime !== initial.startTime) {
    payload.startTime = validated.startTime;
  }
  if (validated.endTime !== initial.endTime) payload.endTime = validated.endTime;
  if (validated.isOvernight !== initial.isOvernight) {
    payload.isOvernight = validated.isOvernight;
  }
  if (validated.gracePeriodMinutes !== initial.gracePeriodMinutes) {
    payload.gracePeriodMinutes = validated.gracePeriodMinutes;
  }
  if (validated.breakDurationMinutes !== initial.breakDurationMinutes) {
    payload.breakDurationMinutes = validated.breakDurationMinutes;
  }
  if (validated.minWorkMinutesForFullDay !== initial.minWorkMinutesForFullDay) {
    payload.minWorkMinutesForFullDay = validated.minWorkMinutesForFullDay;
  }
  if (validated.minWorkMinutesForHalfDay !== initial.minWorkMinutesForHalfDay) {
    payload.minWorkMinutesForHalfDay = validated.minWorkMinutesForHalfDay;
  }
  if (validated.overtimeThresholdMinutes !== initial.overtimeThresholdMinutes) {
    payload.overtimeThresholdMinutes = validated.overtimeThresholdMinutes;
  }
  if (validated.isActive !== initial.isActive) {
    payload.isActive = validated.isActive;
  }

  if (validated.isDefault !== initial.isDefault) {
    payload.isDefault = validated.isDefault;
    if (
      initial.isDefault &&
      validated.isDefault === false &&
      validated.replacementDefaultShiftId
    ) {
      payload.replacementDefaultShiftId = validated.replacementDefaultShiftId;
    }
  }

  return UpdateShiftSchema.parse(payload);
}
