import {
  ApiError,
  getErrorMessage,
  getErrorStatus,
  mapValidationIssuesToFields,
} from "@/lib/error/apiError";
import {
  TEAM_DESCRIPTION_MAX_LENGTH,
  TEAM_NAME_MAX_LENGTH,
} from "@/schemas/team.schema";

export const TEAM_FORM_FIELDS = ["name", "description", "departmentId"] as const;

export type TeamFormField = (typeof TEAM_FORM_FIELDS)[number];

export interface MappedTeamSubmissionError {
  fieldErrors: Partial<Record<TeamFormField, string>>;
  toastError: {
    title: string;
    description: string;
  } | null;
}

function sanitizeMessage(message: string): string {
  const firstLine = message.split(/\r?\n/)[0]?.trim() || "";
  return firstLine.replace(/\s+at\s+\S+\s*\(.*\)$/i, "").trim();
}

export function humanizeTeamFieldError(
  field: TeamFormField,
  rawMessage: string,
): string {
  const msg = sanitizeMessage(rawMessage);
  const lower = msg.toLowerCase();

  if (
    lower.includes("should not be empty") ||
    lower.includes("is required") ||
    lower.includes("must not be empty")
  ) {
    if (field === "name") return "Team name is required.";
    if (field === "departmentId") return "Please select a parent department.";
    return "Please enter a valid description.";
  }

  if (
    lower.includes("shorter than or equal to") ||
    lower.includes("cannot exceed") ||
    lower.includes("must not be greater than")
  ) {
    if (field === "name") {
      return `Team name cannot exceed ${TEAM_NAME_MAX_LENGTH} characters.`;
    }
    return `Description cannot exceed ${TEAM_DESCRIPTION_MAX_LENGTH} characters.`;
  }

  if (field === "departmentId" && lower.includes("mongodb id")) {
    return "Please select a valid parent department.";
  }

  if (lower.includes("must be a string")) {
    if (field === "name") return "Please enter a valid team name.";
    return "Please enter a valid description.";
  }

  return msg || "Please check this value.";
}

export function mapTeamSubmissionError(
  error: unknown,
): MappedTeamSubmissionError {
  const { fieldErrors, hasFieldErrors, unmappedMessages } =
    mapValidationIssuesToFields(
      error,
      TEAM_FORM_FIELDS,
      humanizeTeamFieldError,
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
        name: "A team with this name already exists in the selected department.",
      },
      toastError: null,
    };
  }

  if (
    lower.includes("inactive department") ||
    lower.includes("department not found")
  ) {
    return {
      fieldErrors: {
        departmentId:
          lower.includes("not found")
            ? "Selected parent department could not be found."
            : "Selected parent department is inactive.",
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
        description: "You do not have permission to save teams.",
      },
    };
  }

  if (status === 404) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Team not found",
        description:
          "This team may have been deleted. Refresh the list and try again.",
      },
    };
  }

  if (status !== undefined && status >= 500) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Server error",
        description:
          "We could not save the team right now. Please try again later.",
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
      title: "Unable to save team",
      description: looksTechnical
        ? "Something went wrong while saving the team. Please review your entries and try again."
        : fallbackDesc,
    },
  };
}
