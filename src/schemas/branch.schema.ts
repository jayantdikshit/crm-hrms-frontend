import { z } from "zod";

export const BRANCH_NAME_MAX_LENGTH = 100;
export const BRANCH_ADDRESS_MAX_LENGTH = 500;
export const BRANCH_TIMEZONE_MAX_LENGTH = 50;

export function isValidIanaTimezone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

export const CreateBranchSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Branch name is required")
      .max(
        BRANCH_NAME_MAX_LENGTH,
        `Branch name cannot exceed ${BRANCH_NAME_MAX_LENGTH} characters`,
      ),
    address: z
      .string()
      .trim()
      .max(
        BRANCH_ADDRESS_MAX_LENGTH,
        `Address cannot exceed ${BRANCH_ADDRESS_MAX_LENGTH} characters`,
      )
      .optional(),
    timezone: z
      .string()
      .trim()
      .max(
        BRANCH_TIMEZONE_MAX_LENGTH,
        `Timezone cannot exceed ${BRANCH_TIMEZONE_MAX_LENGTH} characters`,
      )
      .refine(
        (val) => !val || isValidIanaTimezone(val),
        "Please enter a valid IANA timezone (e.g. Asia/Kolkata)",
      )
      .optional(),
  })
  .strict();

export type CreateBranchInput = z.infer<typeof CreateBranchSchema>;

export const UpdateBranchSchema = CreateBranchSchema.partial().strict();

export type UpdateBranchInput = z.infer<typeof UpdateBranchSchema>;

export const UpdateBranchStatusSchema = z
  .object({
    isActive: z.boolean({
      required_error: "Status is required",
      invalid_type_error: "Status must be active or inactive",
    }),
  })
  .strict();

export type UpdateBranchStatusInput = z.infer<typeof UpdateBranchStatusSchema>;
