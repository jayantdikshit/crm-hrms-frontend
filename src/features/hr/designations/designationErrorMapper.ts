import {
  ApiError,
  getErrorMessage,
  getErrorStatus,
  mapValidationIssuesToFields,
} from "@/lib/error/apiError";
import {
  DESIGNATION_DESCRIPTION_MAX_LENGTH,
  DESIGNATION_NAME_MAX_LENGTH,
} from "@/schemas/designation.schema";

export const DESIGNATION_FORM_FIELDS = ["name", "description"] as const;

export type DesignationFormField = (typeof DESIGNATION_FORM_FIELDS)[number];

export interface MappedDesignationSubmissionError {
  fieldErrors: Partial<Record<DesignationFormField, string>>;
  toastError: {
    title: string;
    description: string;
  } | null;
}

function sanitizeMessage(message: string): string {
  const firstLine = message.split(/\r?\n/)[0]?.trim() || "";
  return firstLine.replace(/\s+at\s+\S+\s*\(.*\)$/i, "").trim();
}

export function humanizeDesignationFieldError(
  field: DesignationFormField,
  rawMessage: string,
): string {
  const msg = sanitizeMessage(rawMessage);
  const lower = msg.toLowerCase();

  if (
    lower.includes("should not be empty") ||
    lower.includes("is required") ||
    lower.includes("must not be empty")
  ) {
    return field === "name"
      ? "Designation name is required."
      : "Please enter a valid description.";
  }

  if (
    lower.includes("shorter than or equal to") ||
    lower.includes("cannot exceed") ||
    lower.includes("must not be greater than")
  ) {
    return field === "name"
      ? `Designation name cannot exceed ${DESIGNATION_NAME_MAX_LENGTH} characters.`
      : `Description cannot exceed ${DESIGNATION_DESCRIPTION_MAX_LENGTH} characters.`;
  }

  if (lower.includes("must be a string")) {
    return field === "name"
      ? "Please enter a valid designation name."
      : "Please enter a valid description.";
  }

  return msg || "Please check this value.";
}

export function mapDesignationSubmissionError(
  error: unknown,
): MappedDesignationSubmissionError {
  const { fieldErrors, hasFieldErrors, unmappedMessages } =
    mapValidationIssuesToFields(
      error,
      DESIGNATION_FORM_FIELDS,
      humanizeDesignationFieldError,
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
      fieldErrors: {
        name: "A designation with this name already exists.",
      },
      toastError: null,
    };
  }

  if (status === 0) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Connection error",
        description:
          "Unable to reach the server. Your entered details have been kept—please check your connection and try again.",
      },
    };
  }

  if (status === 408) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Request timed out",
        description:
          "The request took too long to complete. Please try again.",
      },
    };
  }

  if (status === 403) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Permission required",
        description: "You do not have permission to save designations.",
      },
    };
  }

  if (status === 404) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Designation not found",
        description:
          "This designation may have been deleted. Refresh the list and try again.",
      },
    };
  }

  if (status !== undefined && status >= 500) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Server error",
        description:
          "We could not save the designation right now. Please try again later.",
      },
    };
  }

  const firstSafeUnmapped = unmappedMessages.find((msg) => {
    const clean = sanitizeMessage(msg);
    return (
      Boolean(clean) &&
      !clean.startsWith("{") &&
      !clean.startsWith("[") &&
      !/should not exist/i.test(clean)
    );
  });

  const fallbackDesc = firstSafeUnmapped || cleanMessage;
  const looksTechnical =
    !fallbackDesc ||
    fallbackDesc.startsWith("{") ||
    fallbackDesc.startsWith("[") ||
    /should not exist/i.test(fallbackDesc) ||
    /request validation failed/i.test(fallbackDesc) ||
    /internal server error/i.test(fallbackDesc);

  return {
    fieldErrors: {},
    toastError: {
      title: "Unable to save designation",
      description: looksTechnical
        ? "Something went wrong while saving the designation. Please review your entries and try again."
        : fallbackDesc,
    },
  };
}
