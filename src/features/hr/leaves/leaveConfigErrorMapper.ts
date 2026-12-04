import {
  ApiError,
  getErrorMessage,
  getErrorStatus,
  mapValidationIssuesToFields,
} from "@/lib/error/apiError";
import {
  LEAVE_TYPE_CODE_MAX_LENGTH,
  LEAVE_TYPE_DESCRIPTION_MAX_LENGTH,
  LEAVE_TYPE_NAME_MAX_LENGTH,
} from "@/schemas/leave-type.schema";
import {
  HOLIDAY_DESCRIPTION_MAX_LENGTH,
  HOLIDAY_NAME_MAX_LENGTH,
} from "@/schemas/holiday.schema";

export const LEAVE_TYPE_FORM_FIELDS = [
  "name",
  "code",
  "description",
  "isPaid",
  "annualAllocation",
  "allowHalfDay",
  "allowNegativeBalance",
  "allowDuringNoticePeriod",
  "applicableEmploymentStatuses",
  "deductWeekends",
  "deductHolidays",
  "maxConsecutiveDays",
  "requiresAttachment",
  "isCarryForwardEnabled",
  "maxCarryForwardDays",
  "isActive",
] as const;

export type LeaveTypeFormField = (typeof LEAVE_TYPE_FORM_FIELDS)[number];

export const HOLIDAY_FORM_FIELDS = [
  "name",
  "date",
  "type",
  "branchId",
  "description",
  "isActive",
] as const;

export type HolidayFormField = (typeof HOLIDAY_FORM_FIELDS)[number];

export interface MappedSubmissionError<TField extends string> {
  fieldErrors: Partial<Record<TField, string>>;
  toastError: {
    title: string;
    description: string;
  } | null;
}

function sanitizeMessage(message: string): string {
  const firstLine = message.split(/\r?\n/)[0]?.trim() || "";
  return firstLine.replace(/\s+at\s+\S+\s*\(.*\)$/i, "").trim();
}

function humanizeCommonConstraint(
  rawMessage: string,
  fieldLabel: string,
  maxLength?: number,
): string | null {
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes("should not be empty") ||
    lower.includes("is required") ||
    lower.includes("must not be empty")
  ) {
    return `${fieldLabel} is required.`;
  }

  if (
    maxLength &&
    (lower.includes("shorter than or equal to") ||
      lower.includes("cannot exceed") ||
      lower.includes("must not be greater than"))
  ) {
    return `${fieldLabel} cannot exceed ${maxLength} characters.`;
  }

  return null;
}

function mapFallbackApiError<TField extends string>(
  error: unknown,
  entityLabel: string,
  unmappedMessages: string[],
): MappedSubmissionError<TField> {
  const status = getErrorStatus(error);
  const apiMessage =
    error instanceof ApiError ? error.message : getErrorMessage(error, "");
  const cleanMessage = sanitizeMessage(apiMessage);
  const lower = cleanMessage.toLowerCase();

  if (status === 403 || lower.includes("permission") || lower.includes("forbidden")) {
    return {
      fieldErrors: {},
      toastError: {
        title: "Permission denied",
        description:
          cleanMessage ||
          `You do not have permission to manage ${entityLabel.toLowerCase()}.`,
      },
    };
  }

  if (status === 404 || lower.includes("not found")) {
    return {
      fieldErrors: {},
      toastError: {
        title: `${entityLabel} not found`,
        description:
          cleanMessage ||
          `This ${entityLabel.toLowerCase()} may have been removed or is no longer available.`,
      },
    };
  }

  if (status === 400 && unmappedMessages.length > 0) {
    return {
      fieldErrors: {},
      toastError: {
        title: `Invalid ${entityLabel.toLowerCase()} data`,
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
      title: `Failed to save ${entityLabel.toLowerCase()}`,
      description:
        cleanMessage ||
        `Unable to save ${entityLabel.toLowerCase()}. Please review the inputs and try again.`,
    },
  };
}

export function humanizeLeaveTypeFieldError(
  field: LeaveTypeFormField,
  rawMessage: string,
): string {
  const msg = sanitizeMessage(rawMessage);
  const maxByField: Partial<Record<LeaveTypeFormField, number>> = {
    name: LEAVE_TYPE_NAME_MAX_LENGTH,
    code: LEAVE_TYPE_CODE_MAX_LENGTH,
    description: LEAVE_TYPE_DESCRIPTION_MAX_LENGTH,
  };
  const labelByField: Record<LeaveTypeFormField, string> = {
    name: "Leave type name",
    code: "Leave code",
    description: "Description",
    isPaid: "Paid leave setting",
    annualAllocation: "Annual allocation",
    allowHalfDay: "Half-day setting",
    allowNegativeBalance: "Negative balance setting",
    allowDuringNoticePeriod: "Notice period setting",
    applicableEmploymentStatuses: "Applicable employment statuses",
    deductWeekends: "Weekend deduction setting",
    deductHolidays: "Holiday deduction setting",
    maxConsecutiveDays: "Max consecutive days",
    requiresAttachment: "Attachment requirement",
    isCarryForwardEnabled: "Carry forward setting",
    maxCarryForwardDays: "Max carry forward days",
    isActive: "Status",
  };

  const common = humanizeCommonConstraint(
    msg,
    labelByField[field],
    maxByField[field],
  );
  if (common) return common;

  return msg || "Please check this value.";
}

export function mapLeaveTypeSubmissionError(
  error: unknown,
): MappedSubmissionError<LeaveTypeFormField> {
  const { fieldErrors, hasFieldErrors, unmappedMessages } =
    mapValidationIssuesToFields(
      error,
      LEAVE_TYPE_FORM_FIELDS,
      humanizeLeaveTypeFieldError,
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
    lower.includes("already exists") ||
    lower.includes("duplicate")
  ) {
    if (lower.includes("code")) {
      return {
        fieldErrors: {
          code: "A leave type with this code already exists.",
        },
        toastError: null,
      };
    }
    return {
      fieldErrors: {
        name: cleanMessage || "A leave type with this name already exists.",
      },
      toastError: null,
    };
  }

  if (
    lower.includes("carry forward") &&
    (lower.includes("annual") || lower.includes("exceed"))
  ) {
    return {
      fieldErrors: {
        maxCarryForwardDays:
          cleanMessage ||
          "Max carry forward days cannot exceed the annual allocation.",
      },
      toastError: null,
    };
  }

  return mapFallbackApiError<LeaveTypeFormField>(
    error,
    "Leave type",
    unmappedMessages,
  );
}

export function humanizeHolidayFieldError(
  field: HolidayFormField,
  rawMessage: string,
): string {
  const msg = sanitizeMessage(rawMessage);
  const maxByField: Partial<Record<HolidayFormField, number>> = {
    name: HOLIDAY_NAME_MAX_LENGTH,
    description: HOLIDAY_DESCRIPTION_MAX_LENGTH,
  };
  const labelByField: Record<HolidayFormField, string> = {
    name: "Holiday name",
    date: "Holiday date",
    type: "Holiday type",
    branchId: "Branch scope",
    description: "Description",
    isActive: "Status",
  };

  const common = humanizeCommonConstraint(
    msg,
    labelByField[field],
    maxByField[field],
  );
  if (common) return common;

  return msg || "Please check this value.";
}

export function mapHolidaySubmissionError(
  error: unknown,
): MappedSubmissionError<HolidayFormField> {
  const { fieldErrors, hasFieldErrors, unmappedMessages } =
    mapValidationIssuesToFields(
      error,
      HOLIDAY_FORM_FIELDS,
      humanizeHolidayFieldError,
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
    lower.includes("already exists") ||
    lower.includes("duplicate")
  ) {
    return {
      fieldErrors: {
        date:
          cleanMessage ||
          "A holiday already exists for this date and branch scope.",
      },
      toastError: null,
    };
  }

  if (lower.includes("branch") && lower.includes("not found")) {
    return {
      fieldErrors: {
        branchId: "Selected branch was not found or is inactive.",
      },
      toastError: null,
    };
  }

  return mapFallbackApiError<HolidayFormField>(
    error,
    "Holiday",
    unmappedMessages,
  );
}
