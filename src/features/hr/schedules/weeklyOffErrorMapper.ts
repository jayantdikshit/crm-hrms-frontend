import {
  ApiError,
  getErrorMessage,
  getErrorStatus,
  mapValidationIssuesToFields,
} from "@/lib/error/apiError";
import {
  WEEKLY_OFF_DESCRIPTION_MAX_LENGTH,
  WEEKLY_OFF_NAME_MAX_LENGTH,
} from "@/schemas/weekly-off.schema";
import type { MappedSubmissionError } from "@/features/hr/leaves/leaveConfigErrorMapper";

export const WEEKLY_OFF_FORM_FIELDS = [
  "name",
  "description",
  "branchId",
  "days",
  "effectiveFrom",
  "effectiveTo",
  "isActive",
] as const;

export type WeeklyOffFormField = (typeof WEEKLY_OFF_FORM_FIELDS)[number];

function sanitizeMessage(message: string): string {
  const firstLine = message.split(/\r?\n/)[0]?.trim() || "";
  return firstLine.replace(/\s+at\s+\S+\s*\(.*\)$/i, "").trim();
}

export function humanizeWeeklyOffFieldError(
  field: WeeklyOffFormField,
  rawMessage: string,
): string {
  const msg = sanitizeMessage(rawMessage);
  const lower = msg.toLowerCase();

  if (
    lower.includes("should not be empty") ||
    lower.includes("is required") ||
    lower.includes("must not be empty")
  ) {
    if (field === "name") return "Schedule name is required.";
    if (field === "effectiveFrom") return "Effective From date is required.";
    if (field === "days") return "Select at least one weekly off day.";
    return "Please check this value.";
  }

  if (
    lower.includes("shorter than or equal to") ||
    lower.includes("cannot exceed") ||
    lower.includes("must not be greater than")
  ) {
    if (field === "name") {
      return `Schedule name cannot exceed ${WEEKLY_OFF_NAME_MAX_LENGTH} characters.`;
    }
    if (field === "description") {
      return `Description cannot exceed ${WEEKLY_OFF_DESCRIPTION_MAX_LENGTH} characters.`;
    }
  }

  return msg || "Please check this value.";
}

export function mapWeeklyOffSubmissionError(
  error: unknown,
): MappedSubmissionError<WeeklyOffFormField> {
  const { fieldErrors, hasFieldErrors, unmappedMessages } =
    mapValidationIssuesToFields(
      error,
      WEEKLY_OFF_FORM_FIELDS,
      humanizeWeeklyOffFieldError,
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
    status === 409 ||
    lower.includes("overlap") ||
    lower.includes("conflict") ||
    lower.includes("already exists")
  ) {
    if (lower.includes("overlap") || lower.includes("effective")) {
      return {
        fieldErrors: {
          effectiveFrom:
            cleanMessage ||
            "Effective dates overlap with an existing weekly off configuration for this scope.",
        },
        toastError: {
          title: "Schedule date overlap",
          description:
            cleanMessage ||
            "Another weekly off configuration already covers this date range for the selected scope.",
        },
      };
    }

    return {
      fieldErrors: {
        name:
          cleanMessage ||
          "A weekly off configuration with this name already exists.",
      },
      toastError: null,
    };
  }

  if (lower.includes("effective") && lower.includes("before")) {
    return {
      fieldErrors: {
        effectiveTo:
          cleanMessage || "Effective To must be on or after Effective From.",
      },
      toastError: null,
    };
  }

  if (lower.includes("branch") && (lower.includes("not found") || lower.includes("invalid"))) {
    return {
      fieldErrors: {
        branchId: cleanMessage || "Selected branch is invalid or not found.",
      },
      toastError: null,
    };
  }

  if (status === 403 || lower.includes("permission") || lower.includes("forbidden")) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Permission denied",
        description:
          cleanMessage ||
          "You do not have permission to manage weekly off configurations.",
      },
    };
  }

  if (status === 404 || lower.includes("not found")) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Configuration not found",
        description:
          cleanMessage ||
          "This weekly off configuration may have been removed or is no longer available.",
      },
    };
  }

  if (status === 400 && unmappedMessages.length > 0) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Invalid weekly off configuration",
        description: sanitizeMessage(unmappedMessages[0]),
      },
    };
  }

  if (status === 0 || lower.includes("network") || lower.includes("failed to fetch")) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Connection failed",
        description: "Unable to reach the server. Please check your connection and try again.",
      },
    };
  }

  return {
    fieldErrors: {},
    toastError: {
      title: "Failed to save weekly off configuration",
      description:
        cleanMessage ||
        "Unable to save weekly off configuration. Please review the form and try again.",
    },
  };
}
