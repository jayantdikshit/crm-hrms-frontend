import { apiClient } from "@/lib/api/apiClient";
import type { LoginApiResponse } from "@/schemas/auth.schema";

/**
 * POST /auth/refresh
 * Sends refresh_token cookie → backend rotates & sets new access_token & refresh_token cookies.
 * No body needed – cookie is sent automatically via credentials: "include".
 */
export async function refreshRequest(): Promise<LoginApiResponse> {
  return apiClient<LoginApiResponse>("/auth/refresh", {
    method: "POST",
  });
}
