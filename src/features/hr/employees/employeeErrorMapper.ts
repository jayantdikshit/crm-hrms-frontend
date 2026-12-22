import {
  ApiError,
  getErrorMessage,
  getErrorStatus,
  mapValidationIssuesToFields,
} from "@/lib/error/apiError";

export const EMPLOYEE_FORM_FIELDS = [
  "employeeCode",
  "firstName",
  "lastName",
  "workEmail",
  "dateOfJoining",
  "departmentId",
  "designationId",
  "branchId",
  "teamId",
  "reportingManagerId",
  "employmentType",
] as const;

export type EmployeeFormField = (typeof EMPLOYEE_FORM_FIELDS)[number];

export interface MappedEmployeeSubmissionError {
  fieldErrors: Partial<Record<EmployeeFormField, string>>;
  toastError: {
    title: string;
    description: string;
  } | null;
}

const REQUIRED_FIELD_MESSAGES: Record<EmployeeFormField, string> = {
  employeeCode: "Employee code is required.",
  firstName: "First name is required.",
  lastName: "Last name is required.",
  workEmail: "Work email is required.",
  dateOfJoining: "Date of joining is required.",
  departmentId: "Please select a department.",
  designationId: "Please select a designation.",
  branchId: "Please select a branch.",
  teamId: "Please select a valid team.",
  reportingManagerId: "Please select a valid reporting manager.",
  employmentType: "Please select an employment type.",
};

const INVALID_FIELD_MESSAGES: Partial<Record<EmployeeFormField, string>> = {
  employeeCode:
    "Employee code may only contain letters, numbers, and /, -, _, or . without spaces (max 30 characters).",
  workEmail: "Please enter a valid work email.",
  dateOfJoining: "Please enter a valid date of joining.",
  departmentId: "Please select a valid department.",
  designationId: "Please select a valid designation.",
  branchId: "Please select a valid branch.",
  teamId: "Please select a valid team.",
  reportingManagerId: "Please select a valid reporting manager.",
  employmentType: "Please select a valid employment type.",
};

function sanitizeMessage(message: string): string {
  const firstLine = message.split(/\r?\n/)[0]?.trim() || "";
  return firstLine.replace(/\s+at\s+\S+\s*\(.*\)$/i, "").trim();
}

export function humanizeEmployeeFieldError(
  field: EmployeeFormField,
  rawMessage: string,
): string {
  const msg = sanitizeMessage(rawMessage);
  const lower = msg.toLowerCase();

  if (
    lower.includes("should not be empty") ||
    lower.includes("is required") ||
    lower.includes("must not be empty")
  ) {
    return REQUIRED_FIELD_MESSAGES[field];
  }

  if (lower.includes("must be an email") || lower.includes("valid email")) {
    return "Please enter a valid work email.";
  }

  if (
    lower.includes("must be a mongodb id") ||
    lower.includes("must be a date") ||
    lower.includes("must be a valid") ||
    lower.includes("must be one of the following") ||
    lower.includes("must be a string")
  ) {
    return INVALID_FIELD_MESSAGES[field] || "Please enter a valid value.";
  }

  return msg || INVALID_FIELD_MESSAGES[field] || REQUIRED_FIELD_MESSAGES[field];
}

function matchDomainFieldError(
  message: string,
): { field: EmployeeFormField; message: string } | null {
  const lower = message.toLowerCase();

  if (
    lower.includes("employee code already exists") ||
    (lower.includes("employee code") && lower.includes("exists"))
  ) {
    return {
      field: "employeeCode",
      message: "An employee with this employee code already exists.",
    };
  }
  if (lower.includes("work email already exists")) {
    return {
      field: "workEmail",
      message: "An employee with this work email already exists.",
    };
  }
  if (lower.includes("department not found") || lower.includes("department")) {
    if (lower.includes("team does not belong")) {
      return {
        field: "teamId",
        message: "Selected team does not belong to the chosen department.",
      };
    }
    if (lower.includes("not found") || lower.includes("inactive")) {
      return {
        field: "departmentId",
        message: "Selected department is unavailable or inactive.",
      };
    }
  }
  if (lower.includes("designation not found") || (lower.includes("designation") && lower.includes("inactive"))) {
    return {
      field: "designationId",
      message: "Selected designation is unavailable or inactive.",
    };
  }
  if (lower.includes("branch not found") || (lower.includes("branch") && lower.includes("inactive"))) {
    return {
      field: "branchId",
      message: "Selected branch is unavailable or inactive.",
    };
  }
  if (lower.includes("team not found") || (lower.includes("team") && lower.includes("inactive"))) {
    return {
      field: "teamId",
      message: "Selected team is unavailable or inactive.",
    };
  }
  if (
    lower.includes("reporting manager") ||
    lower.includes("report to themselves") ||
    lower.includes("circular reporting")
  ) {
    return {
      field: "reportingManagerId",
      message:
        lower.includes("report to themselves")
          ? "An employee cannot be assigned as their own reporting manager."
          : lower.includes("circular")
            ? "This manager selection creates a circular reporting hierarchy."
            : "Selected reporting manager is unavailable or inactive.",
    };
  }

  return null;
}

function buildFriendlyToast(
  error: unknown,
  fallbackMessage?: string,
): { title: string; description: string } {
  const status = getErrorStatus(error);

  if (status === 0) {
    return {
      title: "Connection error",
      description:
        "Unable to reach the server. Your entered details have been kept—please check your connection and try again.",
    };
  }

  if (status === 408) {
    return {
      title: "Request timed out",
      description:
        "The request took too long to complete. Your entered details have been kept—please try again.",
    };
  }

  if (status === 403) {
    return {
      title: "Permission required",
      description: "You do not have permission to save employee records.",
    };
  }

  if (status !== undefined && status >= 500) {
    return {
      title: "Server error",
      description:
        "We could not save the employee right now. Your entered details have been kept—please try again.",
    };
  }

  const raw = fallbackMessage || getErrorMessage(error, "");
  const clean = sanitizeMessage(raw);
  const looksTechnical =
    !clean ||
    clean.startsWith("[") ||
    clean.startsWith("{") ||
    /should not exist/i.test(clean) ||
    /request validation failed/i.test(clean) ||
    /internal server error/i.test(clean);

  return {
    title: "Unable to save employee",
    description: looksTechnical
      ? "Something went wrong while saving the employee. Please review your entries and try again."
      : clean,
  };
}

export function mapEmployeeSubmissionError(
  error: unknown,
): MappedEmployeeSubmissionError {
  const { fieldErrors, hasFieldErrors, unmappedMessages } =
    mapValidationIssuesToFields(
      error,
      EMPLOYEE_FORM_FIELDS,
      humanizeEmployeeFieldError,
    );

  if (hasFieldErrors) {
    return {
      fieldErrors,
      toastError: null,
    };
  }

  const apiMessage =
    error instanceof ApiError
      ? error.message
      : getErrorMessage(error, "");

  const domainMatch = apiMessage ? matchDomainFieldError(apiMessage) : null;
  if (domainMatch) {
    return {
      fieldErrors: { [domainMatch.field]: domainMatch.message },
      toastError: null,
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

  return {
    fieldErrors: {},
    toastError: buildFriendlyToast(error, firstSafeUnmapped),
  };
}
