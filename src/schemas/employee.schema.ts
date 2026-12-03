import { z } from "zod";

export const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

export const EMPLOYMENT_TYPES = [
  "full_time",
  "part_time",
  "contract",
  "intern",
] as const;

export const EMPLOYMENT_STATUSES = [
  "pending_approval",
  "active",
  "probation",
  "notice_period",
  "terminated",
  "resigned",
] as const;

export const ONBOARDING_STATUSES = [
  "pending_invite",
  "invited",
  "in_progress",
  "completed",
] as const;

export const GENDERS = ["male", "female", "other"] as const;

export const EMPLOYEE_DOCUMENT_CATEGORIES = [
  "ID_PROOF",
  "RESUME",
  "ADDRESS_PROOF",
  "EDUCATION_CERTIFICATE",
  "EXPERIENCE_LETTER",
  "OFFER_LETTER",
  "CERTIFICATE",
  "CONTRACT",
  "SALARY_SLIP",
  "TAX_DOCUMENT",
  "OTHER",
] as const;

const ObjectIdSchema = z
  .string()
  .trim()
  .regex(OBJECT_ID_REGEX, "Must be a valid 24-character identifier");

function requiredObjectIdSchema(requiredMsg: string, invalidMsg: string) {
  return z
    .string()
    .trim()
    .min(1, requiredMsg)
    .pipe(z.string().regex(OBJECT_ID_REGEX, invalidMsg));
}

const DateInputSchema = z
  .string()
  .trim()
  .min(1, "Date of joining is required")
  .pipe(
    z
      .string()
      .refine((val) => !Number.isNaN(Date.parse(val)), "Please enter a valid date"),
  );

export const EmploymentTypeSchema = z
  .string({
    required_error: "Please select an employment type.",
    invalid_type_error: "Please select a valid employment type.",
  })
  .trim()
  .min(1, "Please select an employment type.")
  .pipe(
    z.enum(EMPLOYMENT_TYPES, {
      errorMap: () => ({ message: "Please select a valid employment type." }),
    }),
  );
export const EmploymentStatusSchema = z.enum(EMPLOYMENT_STATUSES);
export const OnboardingStatusSchema = z.enum(ONBOARDING_STATUSES);
export const GenderSchema = z.enum(GENDERS);
export const EmployeeDocumentCategorySchema = z.enum(EMPLOYEE_DOCUMENT_CATEGORIES);

// ─── CreateEmployeeDto ───────────────────────────────────────────────────────
export const CreateEmployeeSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required"),
    lastName: z.string().trim().min(1, "Last name is required"),
    workEmail: z
      .string()
      .trim()
      .min(1, "Work email is required")
      .pipe(z.string().email("Please enter a valid work email"))
      .transform((val) => val.toLowerCase()),
    dateOfJoining: DateInputSchema,
    departmentId: requiredObjectIdSchema(
      "Please select a department",
      "Please select a valid department",
    ),
    designationId: requiredObjectIdSchema(
      "Please select a designation",
      "Please select a valid designation",
    ),
    branchId: requiredObjectIdSchema(
      "Please select a branch",
      "Please select a valid branch",
    ),
    teamId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, "Please select a valid team")
      .optional(),
    reportingManagerId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, "Please select a valid reporting manager")
      .optional(),
    employmentType: EmploymentTypeSchema,
  })
  .strict();

export type CreateEmployeeInput = z.infer<typeof CreateEmployeeSchema>;
export type CreateEmployeeFormValues = z.input<typeof CreateEmployeeSchema>;

// ─── UpdateEmployeeDto (PartialType(CreateEmployeeDto)) ─────────────────────
export const UpdateEmployeeSchema = CreateEmployeeSchema.partial().strict();

export type UpdateEmployeeInput = z.infer<typeof UpdateEmployeeSchema>;

// ─── UpdateEmploymentStatusDto ───────────────────────────────────────────────
export const UpdateEmploymentStatusSchema = z
  .object({
    employmentStatus: EmploymentStatusSchema,
    reason: z.string().trim().optional(),
    lastWorkingDate: DateInputSchema.optional(),
    terminationDate: DateInputSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.employmentStatus === "resigned" && !data.lastWorkingDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["lastWorkingDate"],
        message: "Last working date is required when status is resigned",
      });
    }

    if (data.employmentStatus === "terminated" && !data.terminationDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["terminationDate"],
        message: "Termination date is required when status is terminated",
      });
    }

    if (data.lastWorkingDate && data.terminationDate) {
      const lwd = new Date(data.lastWorkingDate);
      const term = new Date(data.terminationDate);
      if (lwd.getTime() > term.getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["lastWorkingDate"],
          message: "Last working date cannot be after termination date",
        });
      }
    }
  });

export type UpdateEmploymentStatusInput = z.infer<
  typeof UpdateEmploymentStatusSchema
>;

// ─── LinkEmployeeDto ─────────────────────────────────────────────────────────
export const LinkEmployeeUserSchema = z
  .object({
    userId: ObjectIdSchema,
  })
  .strict();

export type LinkEmployeeUserInput = z.infer<typeof LinkEmployeeUserSchema>;
