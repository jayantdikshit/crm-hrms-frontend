import { apiClient } from "@/lib/api/apiClient";
import { MeResponseSchema, type MeApiResponse } from "@/schemas/auth.schema";

/**
 * GET /auth/me
 * Returns current authenticated user profile, roles, effective permissions, and module access.
 * Requires valid access_token cookie.
 */
export async function meRequest(): Promise<MeApiResponse> {
  const data = await apiClient<MeApiResponse>("/auth/me");
  return MeResponseSchema.parse(data);
}
