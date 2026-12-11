import { executeRefresh } from "@/lib/api/apiClient";
import { ApiError } from "@/lib/error/apiError";

/**
 * POST /auth/refresh
 * Delegates to apiClient's shared single-flight refresh lock so concurrent
 * refresh triggers never race on single-use refresh token rotation.
 */
export async function refreshRequest(): Promise<boolean> {
  const ok = await executeRefresh();
  if (!ok) {
    throw new ApiError({
      status: 401,
      message: "Invalid or expired refresh token",
    });
  }
  return true;
}
