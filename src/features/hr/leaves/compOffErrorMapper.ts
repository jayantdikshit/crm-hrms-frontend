import {
  ApiError,
  getErrorMessage,
  getErrorStatus,
  mapValidationIssuesToFields,
} from "@/lib/error/apiError";
import {
  COMP_OFF_MINUTES_MAX,
  COMP_OFF_MINUTES_MIN,
  COMP_OFF_REASON_MAX_LENGTH,
  COMP_OFF_REASON_MIN_LENGTH,
  COMP_OFF_REMARKS_MAX_LENGTH,
  COMP_OFF_VALIDITY_DAYS_MAX,
  COMP_OFF_VALIDITY_DAYS_MIN,
} from "@/schemas/comp-off.schema";
import type { MappedSubmissionError } from "@/features/hr/leaves/leaveConfigErrorMapper";

export const COMP_OFF_CONFIG_FORM_FIELDS = [
  "validityDays",
  "minimumQualifyingMinutes",
  "fullDayThresholdMinutes",
] as const;
export type CompOffConfigFormField =
  (typeof COMP_OFF_CONFIG_FORM_FIELDS)[number];

export const CLAIM_COMP_OFF_FORM_FIELDS = ["attendanceDate", "reason"] as const;
export type ClaimCompOffFormField = (typeof CLAIM_COMP_OFF_FORM_FIELDS)[number];

export const REVIEW_COMP_OFF_FORM_FIELDS = [
  "status",
  "earnedDays",
  "remarks",
] as const;
export type ReviewCompOffFormField =
  (typeof REVIEW_COMP_OFF_FORM_FIELDS)[number];

function sanitizeMessage(message: string): string {
  const firstLine = message.split(/\r?\n/)[0]?.trim() || "";
  return firstLine.replace(/\s+at\s+\S+\s*\(.*\)$/i, "").trim();
}

export function humanizeClaimCompOffFieldError(
  field: ClaimCompOffFormField,
  rawMessage: string,
): string {
  const msg = sanitizeMessage(rawMessage);
  const lower = msg.toLowerCase();

  if (
    lower.includes("should not be empty") ||
    lower.includes("is required") ||
    lower.includes("must not be empty")
  ) {
    return field === "attendanceDate"
      ? "Attendance date is required."
      : "Justification is required.";
  }

  if (field === "reason") {
    if (lower.includes("at least") || lower.includes("longer than or equal")) {
      return `Justification must be at least ${COMP_OFF_REASON_MIN_LENGTH} characters.`;
    }
    if (
      lower.includes("cannot exceed") ||
      lower.includes("shorter than or equal")
    ) {
      return `Justification cannot exceed ${COMP_OFF_REASON_MAX_LENGTH} characters.`;
    }
  }

  return msg || "Please check this value.";
}

export function mapCompOffClaimError(
  error: unknown,
): MappedSubmissionError<ClaimCompOffFormField> {
  const { fieldErrors, hasFieldErrors, unmappedMessages } =
    mapValidationIssuesToFields(
      error,
      CLAIM_COMP_OFF_FORM_FIELDS,
      humanizeClaimCompOffFieldError,
    );

  if (hasFieldErrors) {
    return { fieldErrors, toastError: null };
  }

  const status = getErrorStatus(error);
  const apiMessage =
    error instanceof ApiError ? error.message : getErrorMessage(error, "");
  const cleanMessage = sanitizeMessage(apiMessage);
  const lower = cleanMessage.toLowerCase();

  if (status === 409 || lower.includes("already been claimed")) {
    return {
      fieldErrors: {
        attendanceDate:
          cleanMessage ||
          "A comp-off claim has already been submitted for this attendance date.",
      },
      toastError: null,
    };
  }

  if (
    status === 400 &&
    (lower.includes("no attendance") ||
      lower.includes("does not qualify") ||
      lower.includes("cannot claim comp-off"))
  ) {
    return {
      fieldErrors: {
        attendanceDate: cleanMessage,
      },
      toastError: null,
    };
  }

  if (
    status === 403 ||
    lower.includes("permission") ||
    lower.includes("forbidden")
  ) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Claim not permitted",
        description:
          cleanMessage || "You are not permitted to submit a comp-off claim.",
      },
    };
  }

  if (status === 404) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Employee profile required",
        description:
          cleanMessage ||
          "An active employee profile linked to your account is required to claim comp-off.",
      },
    };
  }

  if (status === 400 && unmappedMessages.length > 0) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Invalid comp-off claim",
        description: sanitizeMessage(unmappedMessages[0]),
      },
    };
  }

  return {
    fieldErrors: {},
    toastError: {
      title: "Comp-off claim failed",
      description:
        cleanMessage ||
        "Unable to submit comp-off claim. Please check the date and reason.",
    },
  };
}

export function humanizeReviewCompOffFieldError(
  field: ReviewCompOffFormField,
  rawMessage: string,
): string {
  const msg = sanitizeMessage(rawMessage);
  const lower = msg.toLowerCase();

  if (
    field === "remarks" &&
    (lower.includes("cannot exceed") || lower.includes("shorter than or equal"))
  ) {
    return `Remarks cannot exceed ${COMP_OFF_REMARKS_MAX_LENGTH} characters.`;
  }
  if (field === "earnedDays") {
    return "Earned days must be 0.5 (half day) or 1 (full day).";
  }

  return msg || "Please check this value.";
}

export function mapCompOffReviewError(
  error: unknown,
): MappedSubmissionError<ReviewCompOffFormField> {
  const { fieldErrors, hasFieldErrors, unmappedMessages } =
    mapValidationIssuesToFields(
      error,
      REVIEW_COMP_OFF_FORM_FIELDS,
      humanizeReviewCompOffFieldError,
    );

  if (hasFieldErrors) {
    return { fieldErrors, toastError: null };
  }

  const status = getErrorStatus(error);
  const apiMessage =
    error instanceof ApiError ? error.message : getErrorMessage(error, "");
  const cleanMessage = sanitizeMessage(apiMessage);
  const lower = cleanMessage.toLowerCase();

  if (status === 403 && lower.includes("own comp-off")) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Self-review not allowed",
        description:
          cleanMessage || "Employees cannot review their own comp-off claims.",
      },
    };
  }

  if (
    status === 403 ||
    lower.includes("permission") ||
    lower.includes("forbidden")
  ) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Permission denied",
        description:
          cleanMessage ||
          "You do not have permission to review this comp-off claim.",
      },
    };
  }

  if (
    status === 409 ||
    lower.includes("already been reviewed") ||
    lower.includes("transition conflict")
  ) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Claim already reviewed",
        description:
          cleanMessage ||
          "This comp-off claim was already processed. The list has been refreshed.",
      },
    };
  }

  if (status === 404 || lower.includes("not found")) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Claim not found",
        description:
          cleanMessage ||
          "This comp-off claim or employee record could not be found.",
      },
    };
  }

  if (status === 400 && unmappedMessages.length > 0) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Invalid review input",
        description: sanitizeMessage(unmappedMessages[0]),
      },
    };
  }

  return {
    fieldErrors: {},
    toastError: {
      title: "Review failed",
      description:
        cleanMessage || "Unable to complete comp-off review. Please try again.",
    },
  };
}

function humanizeCompOffConfigFieldError(
  field: CompOffConfigFormField,
  rawMessage: string,
): string {
  const msg = sanitizeMessage(rawMessage);
  const lower = msg.toLowerCase();

  if (field === "validityDays") {
    if (lower.includes("integer") || lower.includes("whole number")) {
      return "Validity days must be a whole number.";
    }
    return `Validity days must be between ${COMP_OFF_VALIDITY_DAYS_MIN} and ${COMP_OFF_VALIDITY_DAYS_MAX}.`;
  }

  if (field === "minimumQualifyingMinutes") {
    if (lower.includes("integer") || lower.includes("whole number")) {
      return "Minimum qualifying minutes must be a whole number.";
    }
    return `Minimum qualifying minutes must be between ${COMP_OFF_MINUTES_MIN} and ${COMP_OFF_MINUTES_MAX}.`;
  }

  if (field === "fullDayThresholdMinutes") {
    if (lower.includes("greater than or equal")) {
      return "Full-day threshold must be greater than or equal to minimum qualifying minutes.";
    }
    if (lower.includes("integer") || lower.includes("whole number")) {
      return "Full-day threshold must be a whole number.";
    }
    return `Full-day threshold must be between ${COMP_OFF_MINUTES_MIN} and ${COMP_OFF_MINUTES_MAX}.`;
  }

  return msg || "Please check this value.";
}

export function mapCompOffConfigError(
  error: unknown,
): MappedSubmissionError<CompOffConfigFormField> {
  const { fieldErrors, hasFieldErrors, unmappedMessages } =
    mapValidationIssuesToFields(
      error,
      COMP_OFF_CONFIG_FORM_FIELDS,
      humanizeCompOffConfigFieldError,
    );

  if (hasFieldErrors) {
    return { fieldErrors, toastError: null };
  }

  const status = getErrorStatus(error);
  const apiMessage =
    error instanceof ApiError ? error.message : getErrorMessage(error, "");
  const cleanMessage = sanitizeMessage(apiMessage);
  const lower = cleanMessage.toLowerCase();

  if (
    lower.includes("full-day threshold") ||
    lower.includes("minimum qualifying")
  ) {
    return {
      fieldErrors: {
        fullDayThresholdMinutes:
          "Full-day threshold must be greater than or equal to minimum qualifying minutes.",
      },
      toastError: null,
    };
  }

  if (
    status === 403 ||
    lower.includes("permission") ||
    lower.includes("forbidden")
  ) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Permission denied",
        description:
          cleanMessage ||
          "You do not have permission to update Comp-Off configuration.",
      },
    };
  }

  if (status === 404 || lower.includes("not found")) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Configuration endpoint unavailable",
        description:
          cleanMessage || "Comp-Off configuration could not be found.",
      },
    };
  }

  if (status === 400 && unmappedMessages.length > 0) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Invalid configuration",
        description: sanitizeMessage(unmappedMessages[0]),
      },
    };
  }

  return {
    fieldErrors: {},
    toastError: {
      title: "Failed to save Comp-Off settings",
      description:
        cleanMessage ||
        "Unable to save Comp-Off configuration. Please try again.",
    },
  };
}
