import { apiClient } from "@/lib/api/apiClient";
import type { LoginInput, LoginApiResponse } from "@/schemas/auth.schema";

/**
 * POST /auth/login
 * Sends credentials → backend sets HttpOnly access_token & refresh_token cookies.
 * Returns user info + expiresIn.
 */
export async function loginRequest(
  credentials: LoginInput
): Promise<LoginApiResponse> {
  return apiClient<LoginApiResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(credentials),
  });
}
