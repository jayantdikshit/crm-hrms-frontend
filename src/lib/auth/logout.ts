import { apiClient } from "@/lib/api/apiClient";

/**
 * POST /auth/logout
 * Sends request with session credentials → backend clears HttpOnly cookies & revokes session.
 */
export async function logoutRequest(): Promise<void> {
  await apiClient<{ success: boolean; message: string }>("/auth/logout", {
    method: "POST",
  });
}
