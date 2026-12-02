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
