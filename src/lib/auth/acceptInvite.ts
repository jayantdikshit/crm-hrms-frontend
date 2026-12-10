import { apiClient } from "@/lib/api/apiClient";
import { ApiError, getErrorMessage, getErrorStatus } from "@/lib/error/apiError";
import {
  AcceptInvitePayloadSchema,
  type AcceptInvitePayload,
  type LoginApiResponse,
} from "@/schemas/auth.schema";

export interface AcceptInviteErrorDisplay {
  title: string;
  description: string;
}

function sanitizeUserFacingDescription(raw: string, fallback: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  // Never leak stack traces, file paths, or raw 24-hex ObjectIds into the UI
  const firstLine = trimmed.split(/\r?\n/)[0]?.trim() || "";
  if (
    !firstLine ||
    /\bat\s+\S+\s+\(/.test(trimmed) ||
    /[A-Za-z]:\\/.test(firstLine) ||
    /\/src\/modules\//.test(firstLine) ||
    /\b[0-9a-f]{24}\b/i.test(firstLine)
  ) {
    return fallback;
  }

  return firstLine;
}

export function mapAcceptInviteError(err: unknown): AcceptInviteErrorDisplay {
  const status = getErrorStatus(err);
  const fallbackMessage = "Unable to accept invitation. Please try again.";
  const raw = getErrorMessage(err, fallbackMessage);
  const safeRaw = sanitizeUserFacingDescription(raw, fallbackMessage);
  const lower = raw.toLowerCase();

  if (
    lower.includes("invalid or expired") ||
    lower.includes("invitation token is required") ||
    lower.includes("not in a valid pending state")
  ) {
    return {
      title: "Invalid Invitation Link",
      description:
        "This invitation link is unrecognized or no longer valid. Please check the link from your email or contact HR for a new invitation.",
    };
  }
  if (lower.includes("has expired")) {
    return {
      title: "Invitation Expired",
      description:
        "This onboarding invitation link has expired. Please contact HR to issue a new invitation.",
    };
  }
  if (lower.includes("already been accepted")) {
    return {
      title: "Invitation Already Used",
      description:
        "This invitation has already been accepted. Please sign in with your email and password.",
    };
  }
  if (lower.includes("revoked")) {
    return {
      title: "Invitation Revoked",
      description:
        "This invitation is no longer valid. Please contact your HR administrator.",
    };
  }
  if (
    status === 404 ||
    lower.includes("employee record not found") ||
    lower.includes("employee not found")
  ) {
    return {
      title: "Employee Profile Unavailable",
      description:
        "The employee record linked to this invitation could not be found or is no longer active. Please contact HR to verify your profile and issue a new invitation.",
    };
  }
  if (lower.includes("email snapshot") || lower.includes("work email")) {
    return {
      title: "Invitation Email Mismatch",
      description:
        "Your employee work email changed after this invitation was generated. Contact HR for an updated invitation.",
    };
  }
  if (
    status === 403 ||
    lower.includes("offboarded") ||
    lower.includes("inactive or deleted")
  ) {
    return {
      title: "Access Not Permitted",
      description: safeRaw,
    };
  }
  if (
    status === 401 ||
    lower.includes("invalid password for existing user account")
  ) {
    return {
      title: "Password Verification Failed",
      description:
        "An active account already exists for your work email. Please enter your existing account password to link your employee profile.",
    };
  }
  if (status === 409 || lower.includes("already linked")) {
    return {
      title: "Account Conflict",
      description:
        "This invitation or user account is already linked to an employee profile. Try signing in directly.",
    };
  }
  if (lower.includes("default employee role")) {
    return {
      title: "System Configuration Pending",
      description:
        "Default Employee role configuration is missing on the server. Please notify your administrator.",
    };
  }
  if (status !== undefined && status >= 500) {
    return {
      title: "Temporary Server Issue",
      description:
        "We could not complete your invitation right now due to a server error. Please try again in a moment or contact HR.",
    };
  }
  if (err instanceof ApiError && status === 400) {
    return {
      title: "Invalid Invitation or Password",
      description: safeRaw,
    };
  }

  return {
    title: "Invitation Acceptance Failed",
    description: safeRaw,
  };
}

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
