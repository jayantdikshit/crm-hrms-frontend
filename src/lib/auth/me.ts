import { apiClient } from "@/lib/api/apiClient";
import type { MeApiResponse } from "@/schemas/auth.schema";

/**
 * GET /auth/me
 * Returns current authenticated user profile.
 * Requires valid access_token cookie.
 */
export async function meRequest(): Promise<MeApiResponse> {
  return apiClient<MeApiResponse>("/auth/me");
}
