import {
  ApiError,
  getErrorMessage,
  getErrorStatus,
  mapValidationIssuesToFields,
} from "@/lib/error/apiError";
import {
  BRANCH_ADDRESS_MAX_LENGTH,
  BRANCH_NAME_MAX_LENGTH,
  BRANCH_TIMEZONE_MAX_LENGTH,
} from "@/schemas/branch.schema";

export const BRANCH_FORM_FIELDS = [
  "name",
  "address",
  "timezone",
  "latitude",
  "longitude",
  "radiusMeters",
  "allowedIps",
  "verificationMode",
] as const;

export type BranchFormField = (typeof BRANCH_FORM_FIELDS)[number];

export interface MappedBranchSubmissionError {
  fieldErrors: Partial<Record<BranchFormField, string>>;
  toastError: {
    title: string;
    description: string;
  } | null;
}

function sanitizeMessage(message: string): string {
  const firstLine = message.split(/\r?\n/)[0]?.trim() || "";
  return firstLine.replace(/\s+at\s+\S+\s*\(.*\)$/i, "").trim();
}

export function humanizeBranchFieldError(
  field: BranchFormField,
  rawMessage: string,
): string {
  const msg = sanitizeMessage(rawMessage);
  const lower = msg.toLowerCase();

  if (
    lower.includes("should not be empty") ||
    lower.includes("is required") ||
    lower.includes("must not be empty")
  ) {
    if (field === "name") return "Branch name is required.";
    if (field === "address") return "Please enter a valid address.";
    return "Please enter a valid timezone.";
  }

  if (
    lower.includes("shorter than or equal to") ||
    lower.includes("cannot exceed") ||
    lower.includes("must not be greater than")
  ) {
    if (field === "name") {
      return `Branch name cannot exceed ${BRANCH_NAME_MAX_LENGTH} characters.`;
    }
    if (field === "address") {
      return `Address cannot exceed ${BRANCH_ADDRESS_MAX_LENGTH} characters.`;
    }
    return `Timezone cannot exceed ${BRANCH_TIMEZONE_MAX_LENGTH} characters.`;
  }

  if (lower.includes("must be a string")) {
    if (field === "name") return "Please enter a valid branch name.";
    if (field === "address") return "Please enter a valid address.";
    return "Please enter a valid timezone.";
  }

  if (field === "timezone" && lower.includes("iana timezone")) {
    return "Please enter a valid IANA timezone (e.g. Asia/Kolkata).";
  }

  if (field === "allowedIps") {
    return msg || "Enter valid IPv4, IPv6, or CIDR addresses.";
  }

  if (field === "latitude") {
    return msg || "Enter a valid latitude between -90 and 90.";
  }

  if (field === "longitude") {
    return msg || "Enter a valid longitude between -180 and 180.";
  }

  if (field === "radiusMeters") {
    return msg || "Enter a valid geofence radius in metres.";
  }

  return msg || "Please check this value.";
}

export function mapBranchSubmissionError(
  error: unknown,
): MappedBranchSubmissionError {
  const { fieldErrors, hasFieldErrors, unmappedMessages } =
    mapValidationIssuesToFields(
      error,
      BRANCH_FORM_FIELDS,
      humanizeBranchFieldError,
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
        name: "A branch with this name already exists.",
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
        description: "You do not have permission to save branches.",
      },
    };
  }

  if (status === 404) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Branch not found",
        description:
          "This branch may have been deleted. Refresh the list and try again.",
      },
    };
  }

  if (status !== undefined && status >= 500) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Server error",
        description:
          "We could not save the branch right now. Please try again later.",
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
      title: "Unable to save branch",
      description: looksTechnical
        ? "Something went wrong while saving the branch. Please review your entries and try again."
        : fallbackDesc,
    },
  };
}
