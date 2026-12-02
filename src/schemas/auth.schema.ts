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

// ─── API Response Types (matching backend LoginResponseDto & MeResponseDto) ──

export interface LoginUser {
  id: string;
  email: string;
}

export interface LoginApiResponse {
  success: boolean;
  data: {
    user: LoginUser;
    expiresIn: number;
  };
}

export interface MeApiResponse {
  id: string;
  email: string;
  status: string;
  roleIds: string[];
  roles?: {
    id: string;
    key: string;
    name: string;
  }[];
  permissions?: string[];
}

// ─── App User type (enriched client-side) ────────────────────────────────────

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: string;
  permissions: string[];
}
