import { apiClient } from "@/lib/api/apiClient";
import {
  AcceptInvitePayloadSchema,
  type AcceptInvitePayload,
  type LoginApiResponse,
} from "@/schemas/auth.schema";

/**
 * POST /auth/accept-invite
 * Submits invitation token and password. Backend validates token & credentials,
 * provisions or links the User account, activates onboarding, and sets HttpOnly cookies.
 */
export async function acceptInviteRequest(
  input: AcceptInvitePayload,
): Promise<LoginApiResponse> {
  const payload = AcceptInvitePayloadSchema.parse(input);
  return apiClient<LoginApiResponse>("/auth/accept-invite", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
