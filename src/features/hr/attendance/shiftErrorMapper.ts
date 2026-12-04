import {
  ApiError,
  getErrorMessage,
  getErrorStatus,
  mapValidationIssuesToFields,
} from "@/lib/error/apiError";

export const SHIFT_FORM_FIELDS = [
  "name",
  "code",
  "startTime",
  "endTime",
  "isOvernight",
  "gracePeriodMinutes",
  "breakDurationMinutes",
  "minWorkMinutesForFullDay",
  "minWorkMinutesForHalfDay",
  "overtimeThresholdMinutes",
  "isDefault",
  "isActive",
  "replacementDefaultShiftId",
] as const;

export type ShiftFormField = (typeof SHIFT_FORM_FIELDS)[number];

export interface MappedShiftSubmissionError {
  fieldErrors: Partial<Record<ShiftFormField, string>>;
  toastError: {
    title: string;
    description: string;
  } | null;
}

function sanitizeMessage(message: string): string {
  const firstLine = message.split(/\r?\n/)[0]?.trim() || "";
  return firstLine.replace(/\s+at\s+\S+\s*\(.*\)$/i, "").trim();
}

export function mapShiftSubmissionError(
  error: unknown,
): MappedShiftSubmissionError {
  const { fieldErrors, hasFieldErrors, unmappedMessages } =
    mapValidationIssuesToFields(error, SHIFT_FORM_FIELDS, (_field, msg) =>
      sanitizeMessage(msg),
    );

  if (hasFieldErrors) {
    return {
      fieldErrors,
      toastError: null,
    };
  }

  const status = getErrorStatus(error);
  const apiMessage =
    error instanceof ApiError ? error.message : getErrorMessage(error, "");
  const cleanMessage = sanitizeMessage(apiMessage);
  const lower = cleanMessage.toLowerCase();

  if (
    status === 409 ||
    lower.includes("already exists") ||
    lower.includes("duplicate")
  ) {
    return {
      fieldErrors: lower.includes("default")
        ? { isDefault: cleanMessage }
        : { code: cleanMessage || "A shift with this code already exists." },
      toastError: null,
    };
  }

  if (lower.includes("replacement default")) {
    return {
      fieldErrors: { replacementDefaultShiftId: cleanMessage },
      toastError: null,
    };
  }

  if (lower.includes("unset the default")) {
    return {
      fieldErrors: { replacementDefaultShiftId: cleanMessage },
      toastError: null,
    };
  }

  if (lower.includes("default organization shift must remain active") || lower.includes("assigned to it")) {
    return {
      fieldErrors: { isActive: cleanMessage },
      toastError: null,
    };
  }

  if (lower.includes("overnight") || lower.includes("starttime") || lower.includes("endtime")) {
    return {
      fieldErrors: { endTime: cleanMessage },
      toastError: null,
    };
  }

  if (lower.includes("break duration")) {
    return {
      fieldErrors: { breakDurationMinutes: cleanMessage },
      toastError: null,
    };
  }

  if (lower.includes("half-day")) {
    return {
      fieldErrors: { minWorkMinutesForHalfDay: cleanMessage },
      toastError: null,
    };
  }

  if (lower.includes("full-day")) {
    return {
      fieldErrors: { minWorkMinutesForFullDay: cleanMessage },
      toastError: null,
    };
  }

  if (lower.includes("overtime threshold")) {
    return {
      fieldErrors: { overtimeThresholdMinutes: cleanMessage },
      toastError: null,
    };
  }

  if (status === 0) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Network error",
        description:
          "Unable to reach the server. Please verify your connection and try again.",
      },
    };
  }

  return {
    fieldErrors: {},
    toastError: {
      title: "Unable to save shift",
      description:
        cleanMessage ||
        unmappedMessages[0] ||
        "An unexpected error occurred while saving the shift.",
    },
  };
}
