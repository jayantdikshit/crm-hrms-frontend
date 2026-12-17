import { z } from "zod";

export const DESIGNATION_NAME_MAX_LENGTH = 100;
export const DESIGNATION_DESCRIPTION_MAX_LENGTH = 500;

export const CreateDesignationSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Designation name is required")
      .max(
        DESIGNATION_NAME_MAX_LENGTH,
        `Designation name cannot exceed ${DESIGNATION_NAME_MAX_LENGTH} characters`,
      ),
    description: z
      .string()
      .trim()
      .max(
        DESIGNATION_DESCRIPTION_MAX_LENGTH,
        `Description cannot exceed ${DESIGNATION_DESCRIPTION_MAX_LENGTH} characters`,
      )
      .optional(),
  })
  .strict();

export type CreateDesignationInput = z.infer<typeof CreateDesignationSchema>;

export const UpdateDesignationSchema = CreateDesignationSchema.partial().strict();

export type UpdateDesignationInput = z.infer<typeof UpdateDesignationSchema>;

export const UpdateDesignationStatusSchema = z
  .object({
    isActive: z.boolean({
      error: (iss) =>
        iss.input === undefined
          ? "Status is required"
          : "Status must be active or inactive",
    }),
  })
  .strict();

export type UpdateDesignationStatusInput = z.infer<
  typeof UpdateDesignationStatusSchema
>;
