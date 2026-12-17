import { z } from "zod";

export const DEPARTMENT_NAME_MAX_LENGTH = 100;
export const DEPARTMENT_DESCRIPTION_MAX_LENGTH = 500;

export const CreateDepartmentSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Department name is required")
      .max(
        DEPARTMENT_NAME_MAX_LENGTH,
        `Department name cannot exceed ${DEPARTMENT_NAME_MAX_LENGTH} characters`,
      ),
    description: z
      .string()
      .trim()
      .max(
        DEPARTMENT_DESCRIPTION_MAX_LENGTH,
        `Description cannot exceed ${DEPARTMENT_DESCRIPTION_MAX_LENGTH} characters`,
      )
      .optional(),
  })
  .strict();

export type CreateDepartmentInput = z.infer<typeof CreateDepartmentSchema>;

export const UpdateDepartmentSchema = CreateDepartmentSchema.partial().strict();

export type UpdateDepartmentInput = z.infer<typeof UpdateDepartmentSchema>;

export const UpdateDepartmentStatusSchema = z
  .object({
    isActive: z.boolean({
      error: (iss) =>
        iss.input === undefined
          ? "Status is required"
          : "Status must be active or inactive",
    }),
  })
  .strict();

export type UpdateDepartmentStatusInput = z.infer<
  typeof UpdateDepartmentStatusSchema
>;
