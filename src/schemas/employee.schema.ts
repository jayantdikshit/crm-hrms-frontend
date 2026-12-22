import { z } from "zod";

export const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

export const EMPLOYEE_CODE_MAX_LENGTH = 30;
export const EMPLOYEE_CODE_REGEX = /^[A-Z0-9](?:[A-Z0-9/_.-]{0,28}[A-Z0-9])?$/;

export function normalizeEmployeeCode(value: string): string {
  return value.trim().toUpperCase();
}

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

export const ONBOARDING_DOCUMENT_CATEGORIES = [
  "ID_PROOF",
  "RESUME",
  "ADDRESS_PROOF",
  "EDUCATION_CERTIFICATE",
  "EXPERIENCE_LETTER",
] as const;

/**
 * Mirrors backend ESS_VISIBLE_DOCUMENT_CATEGORIES allowlist.
 * Excludes SALARY_SLIP (governed by Payslips module) and OTHER (internal HR docs).
 */
export const ESS_VISIBLE_DOCUMENT_CATEGORIES = [
  "ID_PROOF",
  "RESUME",
  "ADDRESS_PROOF",
  "EDUCATION_CERTIFICATE",
  "EXPERIENCE_LETTER",
  "OFFER_LETTER",
  "CONTRACT",
  "CERTIFICATE",
  "TAX_DOCUMENT",
] as const;

export const MANDATORY_ONBOARDING_DOCUMENT_CATEGORIES = ["ID_PROOF"] as const;

export const ALLOWED_ONBOARDING_DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
] as const;

export const MAX_ONBOARDING_DOCUMENT_FILE_SIZE = 10 * 1024 * 1024; // 10MB

export const PHONE_NUMBER_REGEX = /^\+?[0-9\s-]{7,20}$/;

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
      .refine(
        (val) => !Number.isNaN(Date.parse(val)),
        "Please enter a valid date",
      ),
  );

export const EmploymentTypeSchema = z
  .string({
    error: (iss) =>
      iss.input === undefined
        ? "Please select an employment type."
        : "Please select a valid employment type.",
  })
  .trim()
  .min(1, "Please select an employment type.")
  .pipe(
    z.enum(EMPLOYMENT_TYPES, {
      error: "Please select a valid employment type.",
    }),
  );
export const EmploymentStatusSchema = z.enum(EMPLOYMENT_STATUSES);
export const OnboardingStatusSchema = z.enum(ONBOARDING_STATUSES);
export const GenderSchema = z.enum(GENDERS);
export const EmployeeDocumentCategorySchema = z.enum(
  EMPLOYEE_DOCUMENT_CATEGORIES,
);

// ─── CreateEmployeeDto ───────────────────────────────────────────────────────
export const CreateEmployeeSchema = z
  .object({
    employeeCode: z
      .string({
        error: (iss) =>
          iss.input === undefined || iss.input === null
            ? "Employee code is required"
            : "Employee code must be a string",
      })
      .transform((val) => normalizeEmployeeCode(val))
      .refine((val) => val.length > 0, "Employee code is required")
      .refine(
        (val) => val.length <= EMPLOYEE_CODE_MAX_LENGTH,
        `Employee code must be at most ${EMPLOYEE_CODE_MAX_LENGTH} characters`,
      )
      .refine(
        (val) => EMPLOYEE_CODE_REGEX.test(val),
        "Employee code may only contain letters, numbers, and /, -, _, or . without spaces (max 30 characters)",
      ),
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
    isRemoteAllowed: z.boolean().optional(),
  })
  .strict();

export type CreateEmployeeInput = z.infer<typeof CreateEmployeeSchema>;
export type CreateEmployeeFormValues = z.input<typeof CreateEmployeeSchema>;

export const EmployeeFormEditSchema = CreateEmployeeSchema.omit({
  employeeCode: true,
});
export type EmployeeFormEditInput = z.infer<typeof EmployeeFormEditSchema>;
export type EmployeeFormEditValues = z.input<typeof EmployeeFormEditSchema>;

// ─── UpdateEmployeeDto (PartialType(OmitType(CreateEmployeeDto, ['employeeCode']))) ──
export const UpdateEmployeeSchema = CreateEmployeeSchema.omit({
  employeeCode: true,
})
  .partial()
  .extend({
    teamId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, "Please select a valid team")
      .nullable()
      .optional(),
    reportingManagerId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, "Please select a valid reporting manager")
      .nullable()
      .optional(),
  })
  .strict();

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


// ─── SubmitBankDetailsDto ────────────────────────────────────────────────────
export const BANK_ACCOUNT_NUMBER_REGEX = /^\d{9,18}$/;
export const IFSC_CODE_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/i;

export const SubmitBankDetailsSchema = z
  .object({
    accountHolderName: z
      .string()
      .trim()
      .min(2, "Account holder name must be at least 2 characters")
      .max(100, "Account holder name must be at most 100 characters"),
    accountNumber: z
      .string()
      .trim()
      .regex(
        BANK_ACCOUNT_NUMBER_REGEX,
        "Account number must contain between 9 and 18 digits",
      ),
    ifscCode: z
      .string()
      .trim()
      .regex(
        IFSC_CODE_REGEX,
        "Invalid IFSC code format. Expected 11 characters, e.g. HDFC0001234",
      )
      .transform((val) => val.toUpperCase()),
    bankName: z
      .string()
      .trim()
      .min(2, "Bank name must be at least 2 characters")
      .max(100, "Bank name must be at most 100 characters"),
    branchName: z
      .string()
      .trim()
      .max(100, "Branch name must be at most 100 characters")
      .transform((val) => (val.length > 0 ? val : undefined))
      .optional(),
  })
  .strict();

export type SubmitBankDetailsInput = z.infer<typeof SubmitBankDetailsSchema>;

export const EssBankDetailsFormSchema = SubmitBankDetailsSchema.extend({
  confirmAccountNumber: z
    .string()
    .trim()
    .min(1, "Please confirm your account number"),
}).refine((data) => data.accountNumber === data.confirmAccountNumber, {
  path: ["confirmAccountNumber"],
  message: "Account numbers do not match",
});

export type EssBankDetailsFormValues = z.infer<typeof EssBankDetailsFormSchema>;

// ─── CompleteEmployeeProfileDto ──────────────────────────────────────────────
export const EmergencyContactSchema = z
  .object({
    name: z.string().trim().min(1, "Contact name is required").max(100),
    relationship: z.string().trim().min(1, "Relationship is required").max(100),
    phoneNumber: z
      .string()
      .trim()
      .max(20, "Phone number must be at most 20 characters")
      .regex(
        PHONE_NUMBER_REGEX,
        "Emergency contact phone number must contain between 7 and 20 digits",
      ),
  })
  .strict();

export const CompleteEmployeeProfileSchema = z
  .object({
    dateOfBirth: z
      .string()
      .trim()
      .min(1, "Date of birth is required")
      .refine(
        (val) => !Number.isNaN(Date.parse(val)),
        "Invalid date of birth format",
      )
      .refine(
        (val) => new Date(val).getTime() < Date.now(),
        "Date of birth must be a past date",
      ),
    gender: GenderSchema,
    phoneNumber: z
      .string()
      .trim()
      .min(1, "Phone number is required")
      .max(20, "Phone number must be at most 20 characters")
      .regex(
        PHONE_NUMBER_REGEX,
        "Phone number must contain between 7 and 20 digits",
      ),
    address: z
      .string()
      .trim()
      .min(1, "Residential address is required")
      .max(500, "Address must be at most 500 characters"),
    emergencyContact: EmergencyContactSchema.optional(),
    skills: z.array(z.string().trim().min(1)).optional(),
    certifications: z.array(z.string().trim().min(1)).optional(),
  })
  .strict();

export type CompleteEmployeeProfileInput = z.infer<
  typeof CompleteEmployeeProfileSchema
>;

// ─── UploadOnboardingDocumentDto ─────────────────────────────────────────────
export const OnboardingDocumentCategorySchema = z.enum(
  ONBOARDING_DOCUMENT_CATEGORIES,
);

export const UploadOnboardingDocumentSchema = z
  .object({
    category: OnboardingDocumentCategorySchema,
  })
  .strict();

// ─── ApproveOnboardingDto & RejectOnboardingDto ──────────────────────────────
export const ApproveOnboardingSchema = z
  .object({
    employmentStatus: z.enum(["active", "probation"], {
      error: "Select either Active or Probation upon approval",
    }),
    remarks: z
      .string()
      .trim()
      .max(500, "Remarks must be at most 500 characters")
      .transform((val) => (val.length > 0 ? val : undefined))
      .optional(),
  })
  .strict();

export type ApproveOnboardingInput = z.infer<typeof ApproveOnboardingSchema>;

export const RejectOnboardingSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(1, "Rejection reason is required")
      .max(500, "Rejection reason must be at most 500 characters"),
  })
  .strict();

export type RejectOnboardingInput = z.infer<typeof RejectOnboardingSchema>;

// ─── ESS My Documents ────────────────────────────────────────────────────────
export const EssVisibleDocumentCategorySchema = z.enum(
  ESS_VISIBLE_DOCUMENT_CATEGORIES,
);

export const ListMyDocumentsQuerySchema = z
  .object({
    page: z.number().int().min(1).optional(),
    limit: z.number().int().min(1).max(100).optional(),
    category: EssVisibleDocumentCategorySchema.optional(),
  })
  .strict();

export const SignedDocumentUrlSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, "Download URL is missing")
    .refine((value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        return false;
      }
    }, "Invalid signed download URL"),
});
