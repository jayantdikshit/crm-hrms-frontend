import { z } from "zod";

// ─── Auth DTOs (matching backend contracts exactly) ─────────────────────────

export const LoginSchema = z.object({
  email: z
    .string()
    .min(1, "Email is required")
    .email("Please enter a valid email address")
    .max(255, "Email must be less than 255 characters"),
  password: z
    .string()
    .min(1, "Password is required")
    .max(128, "Password must be less than 128 characters"),
});

export type LoginInput = z.infer<typeof LoginSchema>;

export const PASSWORD_POLICY_RULES = [
  {
    id: "minLength",
    label: "At least 8 characters",
    test: (value: string) => value.length >= 8,
  },
  {
    id: "uppercase",
    label: "At least one uppercase letter (A-Z)",
    test: (value: string) => /[A-Z]/.test(value),
  },
  {
    id: "lowercase",
    label: "At least one lowercase letter (a-z)",
    test: (value: string) => /[a-z]/.test(value),
  },
  {
    id: "number",
    label: "At least one number (0-9)",
    test: (value: string) => /[0-9]/.test(value),
  },
  {
    id: "special",
    label: "At least one special character",
    test: (value: string) => /[^A-Za-z0-9]/.test(value),
  },
] as const;

export const PasswordPolicySchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/[0-9]/, "Password must contain at least one number")
  .regex(/[^A-Za-z0-9]/, "Password must contain at least one special character");

export const AcceptInvitePayloadSchema = z
  .object({
    token: z.string().trim().min(1, "Invitation token is required"),
    password: z
      .string()
      .min(1, "Password is required")
      .max(128, "Password must be at most 128 characters"),
  })
  .strict();

export type AcceptInvitePayload = z.infer<typeof AcceptInvitePayloadSchema>;

export const AcceptInviteFormSchema = z
  .object({
    password: PasswordPolicySchema,
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export type AcceptInviteFormValues = z.infer<typeof AcceptInviteFormSchema>;

export const UserAccessSchema = z.object({
  hasCrmAccess: z.boolean(),
  hasHrmsAccess: z.boolean(),
  defaultRoute: z.enum(["/crm", "/hrms"]).nullable(),
});

export type UserAccess = z.infer<typeof UserAccessSchema>;

export const MeRoleSchema = z.object({
  id: z.string(),
  key: z.string(),
  name: z.string(),
});

export type MeRole = z.infer<typeof MeRoleSchema>;

export const MeResponseSchema = z.object({
  id: z.string(),
  email: z.string(),
  status: z.string(),
  roles: z.array(MeRoleSchema),
  permissions: z.array(z.string()),
  access: UserAccessSchema,
});

// ─── API Response Types (matching backend LoginResponseDto & MeResponseDto) ──

export interface LoginUser {
  id: string;
  email: string;
}

export interface LoginApiResponse {
  success: boolean;
  data: {
    user: LoginUser;
    access?: UserAccess;
    expiresIn: number;
  };
}

export type MeApiResponse = z.infer<typeof MeResponseSchema>;

// ─── App User type (enriched client-side) ────────────────────────────────────

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: string;
  permissions: string[];
}
