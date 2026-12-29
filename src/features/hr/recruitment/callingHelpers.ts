import { ApiError } from "@/lib/error/apiError";
import type { CallOutcomeStatus, CandidateInterest } from "./types";

export const CALL_STATUS_OPTIONS: Array<{
  value: CallOutcomeStatus;
  label: string;
}> = [
  { value: "CONNECTED", label: "Connected" },
  { value: "NO_ANSWER", label: "No Answer" },
  { value: "BUSY", label: "Busy" },
  { value: "SWITCHED_OFF", label: "Switched Off" },
  { value: "INVALID_NUMBER", label: "Invalid Number" },
  { value: "CALL_DISCONNECTED", label: "Call Disconnected" },
  { value: "CALL_BACK_REQUESTED", label: "Call Back Requested" },
  { value: "NOT_INTERESTED", label: "Not Interested" },
];

export const INTEREST_OPTIONS: Array<{
  value: CandidateInterest;
  label: string;
}> = [
  { value: "INTERESTED", label: "Interested" },
  { value: "MAYBE", label: "Maybe / Reviewing" },
  { value: "NOT_INTERESTED", label: "Not Interested" },
  { value: "NOT_APPLICABLE", label: "Not Applicable" },
];

export function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function validateCallOutcomeDraft(draft: {
  callStatus: CallOutcomeStatus;
  remarks: string;
  rejectionReason: string;
  followUpDateTime: string;
}): string | null {
  if (draft.callStatus === "NO_ANSWER" && !draft.remarks.trim()) {
    return "Call remarks are required when Call Status is No Answer.";
  }
  if (draft.callStatus === "CALL_BACK_REQUESTED" && !draft.followUpDateTime) {
    return "Follow-up Date/Time is required when Call Back is requested.";
  }
  if (draft.callStatus === "NOT_INTERESTED" && !draft.rejectionReason.trim()) {
    return "Rejection / non-interest reason is required when candidate is Not Interested.";
  }
  return null;
}

export function extractCooldownSecondsFromError(err: unknown): number | null {
  if (!(err instanceof ApiError)) return null;
  if (err.status !== 429) return null;
  const rawDetails = err.details as
    | {
        details?: { remainingCooldownSeconds?: unknown };
        remainingCooldownSeconds?: unknown;
      }
    | undefined;
  const nested = rawDetails?.details?.remainingCooldownSeconds;
  const flat = rawDetails?.remainingCooldownSeconds;
  const candidate = typeof nested === "number" ? nested : flat;
  return typeof candidate === "number" && Number.isFinite(candidate) && candidate > 0
    ? Math.ceil(candidate)
    : 120;
}

export function extractSubmissionCooldownFromError(err: unknown): {
  blocked: boolean;
  retryAfterSeconds: number;
  cooldownExpiresAt: string | null;
} | null {
  if (!(err instanceof ApiError)) return null;
  if (err.status !== 429) return null;
  const rawDetails = err.details as
    | {
        details?: {
          blocked?: unknown;
          retryAfterSeconds?: unknown;
          remainingCooldownSeconds?: unknown;
          cooldownExpiresAt?: unknown;
        };
        blocked?: unknown;
        retryAfterSeconds?: unknown;
        remainingCooldownSeconds?: unknown;
        cooldownExpiresAt?: unknown;
      }
    | undefined;
  const nested = rawDetails?.details;
  const rawRetry =
    nested?.retryAfterSeconds ??
    nested?.remainingCooldownSeconds ??
    rawDetails?.retryAfterSeconds ??
    rawDetails?.remainingCooldownSeconds;
  const retryAfterSeconds =
    typeof rawRetry === "number" && Number.isFinite(rawRetry) && rawRetry > 0
      ? Math.ceil(rawRetry)
      : 250;
  const rawExpires = nested?.cooldownExpiresAt ?? rawDetails?.cooldownExpiresAt;
  const cooldownExpiresAt =
    typeof rawExpires === "string" && rawExpires.length > 0 ? rawExpires : null;
  return {
    blocked: true,
    retryAfterSeconds,
    cooldownExpiresAt,
  };
}
