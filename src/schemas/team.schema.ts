import { z } from "zod";
import { OBJECT_ID_REGEX } from "@/schemas/employee.schema";

export const TEAM_NAME_MAX_LENGTH = 100;
export const TEAM_DESCRIPTION_MAX_LENGTH = 500;

export const CreateTeamSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Team name is required")
      .max(
        TEAM_NAME_MAX_LENGTH,
        `Team name cannot exceed ${TEAM_NAME_MAX_LENGTH} characters`,
      ),
    description: z
      .string()
      .trim()
      .max(
        TEAM_DESCRIPTION_MAX_LENGTH,
        `Description cannot exceed ${TEAM_DESCRIPTION_MAX_LENGTH} characters`,
      )
      .optional(),
    departmentId: z
      .string()
      .trim()
      .min(1, "Please select a parent department")
      .pipe(
        z
          .string()
          .regex(OBJECT_ID_REGEX, "Please select a valid parent department"),
      ),
  })
  .strict();

export type CreateTeamInput = z.infer<typeof CreateTeamSchema>;

export const UpdateTeamSchema = CreateTeamSchema.partial().strict();

export type UpdateTeamInput = z.infer<typeof UpdateTeamSchema>;

export const UpdateTeamStatusSchema = z
  .object({
    isActive: z.boolean({
      error: (iss) =>
        iss.input === undefined
          ? "Status is required"
          : "Status must be active or inactive",
    }),
  })
  .strict();

export type UpdateTeamStatusInput = z.infer<typeof UpdateTeamStatusSchema>;
