import {
  getMyDocumentDownloadUrl,
  getMyEmployeeProfile,
  listMyDocuments,
  MY_DOCUMENTS_DEFAULT_LIMIT,
  normalizeListMyDocumentsParams,
} from "@/features/hr/employees/employeesService";
import { ESS_VISIBLE_DOCUMENT_CATEGORIES } from "@/schemas/employee.schema";
import { getErrorMessage, getErrorStatus } from "@/lib/error/apiError";
import type {
  EmploymentStatus,
  EmploymentType,
  EssVisibleDocumentCategory,
  Gender,
  MappedProfileError,
  OnboardingStatus,
  OwnEmployeeProfile,
} from "@/features/employee-profile/types/employeeProfile.types";

export {
  ESS_VISIBLE_DOCUMENT_CATEGORIES,
  getMyDocumentDownloadUrl,
  getMyEmployeeProfile,
  listMyDocuments,
  MY_DOCUMENTS_DEFAULT_LIMIT,
  normalizeListMyDocumentsParams,
};

const EMPLOYMENT_STATUS_LABELS: Record<EmploymentStatus, string> = {
  active: "Active",
  probation: "Probation",
  notice_period: "Notice Period",
  resigned: "Resigned",
  terminated: "Terminated",
  pending_approval: "Pending Approval",
};

const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  full_time: "Full-Time",
  part_time: "Part-Time",
  contract: "Contract",
  intern: "Intern",
};

const ONBOARDING_STATUS_LABELS: Record<OnboardingStatus, string> = {
  pending_invite: "Pending Invite",
  invited: "Invited",
  in_progress: "In Progress",
  completed: "Completed",
};

const GENDER_LABELS: Record<Gender, string> = {
  male: "Male",
  female: "Female",
  other: "Other",
};

export function formatEmploymentStatusLabel(
  status?: EmploymentStatus | null,
): string {
  if (!status) return "Not provided";
  return EMPLOYMENT_STATUS_LABELS[status] || "Not provided";
}

export function getEmploymentStatusVariant(
  status?: EmploymentStatus | null,
): "success" | "warning" | "secondary" | "destructive" | "info" {
  switch (status) {
    case "active":
      return "success";
    case "probation":
    case "pending_approval":
      return "warning";
    case "notice_period":
      return "info";
    case "terminated":
      return "destructive";
    case "resigned":
    default:
      return "secondary";
  }
}

export function formatEmploymentTypeLabel(
  employmentType?: EmploymentType | null,
): string {
  if (!employmentType) return "Not provided";
  return EMPLOYMENT_TYPE_LABELS[employmentType] || "Not provided";
}

export function formatOnboardingStatusLabel(
  status?: OnboardingStatus | null,
): string {
  if (!status) return "Not provided";
  return ONBOARDING_STATUS_LABELS[status] || "Not provided";
}

export function formatGenderLabel(gender?: Gender | null): string {
  if (!gender) return "Not provided";
  return GENDER_LABELS[gender] || "Not provided";
}

export function formatProfileDate(value?: string | null): string {
  if (!value) return "Not provided";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "Not provided";
  }
  return parsed.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function getEmployeeInitials(
  firstName?: string | null,
  lastName?: string | null,
): string {
  const first = (firstName || "").trim().charAt(0);
  const last = (lastName || "").trim().charAt(0);
  const combined = `${first}${last}`.toUpperCase();
  return combined || "EM";
}

export function resolveRelatedEntityName(
  entity?: { id: string; name: string } | null,
  nameFallback?: string | null,
  emptyFallback = "Not assigned",
): string {
  const value = entity?.name?.trim() || nameFallback?.trim() || "";
  return value || emptyFallback;
}

export function hasEmergencyContact(profile: OwnEmployeeProfile): boolean {
  const ec = profile.emergencyContact;
  if (!ec) return false;
  return Boolean(
    ec.name?.trim() || ec.relationship?.trim() || ec.phoneNumber?.trim(),
  );
}

const DOCUMENT_CATEGORY_LABELS: Record<EssVisibleDocumentCategory, string> = {
  ID_PROOF: "ID Proof",
  RESUME: "Resume / CV",
  ADDRESS_PROOF: "Address Proof",
  EDUCATION_CERTIFICATE: "Education Certificate",
  EXPERIENCE_LETTER: "Experience Letter",
  OFFER_LETTER: "Offer Letter",
  CONTRACT: "Employment Contract",
  CERTIFICATE: "Certificate",
  TAX_DOCUMENT: "Tax Document",
};

const DOCUMENT_CATEGORY_BADGE_VARIANTS: Record<
  EssVisibleDocumentCategory,
  "secondary" | "outline" | "success" | "warning" | "info" | "purple"
> = {
  OFFER_LETTER: "info",
  CONTRACT: "info",
  ID_PROOF: "purple",
  ADDRESS_PROOF: "purple",
  TAX_DOCUMENT: "warning",
  EDUCATION_CERTIFICATE: "success",
  EXPERIENCE_LETTER: "success",
  CERTIFICATE: "success",
  RESUME: "secondary",
};

const DOCUMENT_TITLE_ACRONYMS = new Set([
  "ID",
  "CV",
  "HR",
  "PF",
  "ESI",
  "PAN",
  "UAN",
  "CTC",
  "NDA",
  "GST",
  "ITR",
  "TDS",
  "KYC",
  "PDF",
  "SSN",
]);

const GENERIC_DOCUMENT_STEMS = new Set([
  "file",
  "doc",
  "document",
  "scan",
  "image",
  "img",
  "upload",
  "attachment",
  "unnamed",
]);

export function formatDocumentCategoryLabel(
  category?: string | null,
): string {
  const normalized = category?.trim().toUpperCase();
  if (!normalized) return "Document";
  return (
    DOCUMENT_CATEGORY_LABELS[normalized as EssVisibleDocumentCategory] ||
    normalized
      .toLowerCase()
      .split("_")
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ")
  );
}

export function getDocumentCategoryBadgeVariant(
  category?: string | null,
): "secondary" | "outline" | "success" | "warning" | "info" | "purple" {
  const normalized = category?.trim().toUpperCase();
  if (!normalized) return "outline";
  return (
    DOCUMENT_CATEGORY_BADGE_VARIANTS[
      normalized as EssVisibleDocumentCategory
    ] || "outline"
  );
}

export function formatDocumentDisplayName(
  originalFileName?: string | null,
  category?: string | null,
): string {
  const raw = (originalFileName || "").trim();
  const categoryFallback = formatDocumentCategoryLabel(category);
  if (!raw) return categoryFallback;

  const withoutExt = raw.replace(/\.[^/.]+$/, "").trim();
  const withoutStoragePrefix = withoutExt
    .replace(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[-_.\s]*/i,
      "",
    )
    .replace(/^\d{8,}[-_.\s]+/, "")
    .trim();

  const spaced = withoutStoragePrefix
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (
    !spaced ||
    /^\d+$/.test(spaced) ||
    GENERIC_DOCUMENT_STEMS.has(spaced.toLowerCase())
  ) {
    return categoryFallback;
  }

  return spaced
    .split(" ")
    .map((word) => {
      const upper = word.toUpperCase();
      if (DOCUMENT_TITLE_ACRONYMS.has(upper)) return upper;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

export function formatDocumentFileSize(bytes?: number | null): string {
  if (bytes === undefined || bytes === null || !Number.isFinite(bytes) || bytes < 0) {
    return "Unknown size";
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

export function formatDocumentFileType(
  mimeType?: string | null,
  fileName?: string | null,
): string {
  const normalized = (mimeType || "").trim().toLowerCase();
  if (normalized === "application/pdf") return "PDF";
  if (normalized === "image/jpeg" || normalized === "image/jpg") return "JPEG";
  if (normalized === "image/png") return "PNG";

  const ext = (fileName || "").split(".").pop()?.trim().toUpperCase();
  if (ext && ext.length <= 6) {
    return ext;
  }
  return "File";
}

interface ErrorMappingMessages {
  logContext: string;
  networkTitle: string;
  networkMessage: string;
  unauthorizedMessage: string;
  forbiddenMessage: string;
  notFoundTitle: string;
  notFoundMessage: string;
  notFoundCanRetry?: boolean;
  serverMessage: string;
  unknownTitle: string;
  unknownMessage: string;
}

function mapErrorWithMessages(
  error: unknown,
  messages: ErrorMappingMessages,
): MappedProfileError {
  const status = getErrorStatus(error);
  const rawMessage = getErrorMessage(error, "").toLowerCase();

  if (process.env.NODE_ENV === "development") {
    console.warn(messages.logContext, { status, error });
  }

  if (
    status === 0 ||
    status === 408 ||
    /network error|failed to fetch|load failed|timed out|err_network/i.test(
      rawMessage,
    )
  ) {
    return {
      kind: "network",
      title: messages.networkTitle,
      message: messages.networkMessage,
      canRetry: true,
    };
  }

  if (status === 401) {
    return {
      kind: "unauthorized",
      title: "Session Expired",
      message: messages.unauthorizedMessage,
      canRetry: false,
    };
  }

  if (status === 403) {
    return {
      kind: "forbidden",
      title: "Access Restricted",
      message: messages.forbiddenMessage,
      canRetry: false,
    };
  }

  if (status === 404) {
    return {
      kind: "not_found",
      title: messages.notFoundTitle,
      message: messages.notFoundMessage,
      canRetry: Boolean(messages.notFoundCanRetry),
    };
  }

  if (status !== undefined && status >= 500) {
    return {
      kind: "server",
      title: "Something Went Wrong",
      message: messages.serverMessage,
      canRetry: true,
    };
  }

  return {
    kind: "unknown",
    title: messages.unknownTitle,
    message: messages.unknownMessage,
    canRetry: true,
  };
}

/**
 * Translates profile loading errors into safe, non-technical messages without
 * leaking raw backend exceptions or stack traces.
 */
export function mapMyEmployeeProfileError(error: unknown): MappedProfileError {
  return mapErrorWithMessages(error, {
    logContext: "[EmployeeProfile] Failed to load own profile",
    networkTitle: "Unable to Reach Server",
    networkMessage:
      "We couldn't load your profile because of a connection issue. Please check your network and try again.",
    unauthorizedMessage:
      "Your session has expired. Please sign in again to view your profile.",
    forbiddenMessage:
      "You don't have permission to view this employee profile. Contact HR if you believe this is unexpected.",
    notFoundTitle: "No Linked Employee Profile",
    notFoundMessage:
      "No employee profile is linked to your user account yet. Please contact your HR administrator.",
    serverMessage:
      "We couldn't load your profile due to a temporary server issue. Please try again in a moment.",
    unknownTitle: "Unable to Load Profile",
    unknownMessage:
      "We couldn't load your profile right now. Please try again or contact support.",
  });
}

export function mapMyDocumentsError(error: unknown): MappedProfileError {
  return mapErrorWithMessages(error, {
    logContext: "[EmployeeDocuments] Failed to load own documents",
    networkTitle: "Unable to Reach Server",
    networkMessage:
      "We couldn't load your documents because of a connection issue. Please check your network and try again.",
    unauthorizedMessage:
      "Your session has expired. Please sign in again to view your documents.",
    forbiddenMessage:
      "You don't have permission to view these documents. Contact HR if you believe this is unexpected.",
    notFoundTitle: "Documents Unavailable",
    notFoundMessage:
      "No employee document records were found for your account.",
    serverMessage:
      "We couldn't load your documents due to a temporary server issue. Please try again in a moment.",
    unknownTitle: "Unable to Load Documents",
    unknownMessage:
      "We couldn't load your documents right now. Please try again.",
  });
}

export function mapDocumentDownloadError(error: unknown): MappedProfileError {
  return mapErrorWithMessages(error, {
    logContext: "[EmployeeDocuments] Failed to download document",
    networkTitle: "Download Link Unavailable",
    networkMessage:
      "Could not generate a secure download link due to a connection issue. Click Download again to retry.",
    unauthorizedMessage:
      "Your session has expired. Please sign in again to download this document.",
    forbiddenMessage:
      "You are not authorized to download this document, or the link has expired. Click Download again to request a fresh link.",
    notFoundTitle: "Document Unavailable",
    notFoundMessage:
      "This document is no longer available or is restricted from self-service access.",
    serverMessage:
      "The download service is temporarily unavailable. Click Download again in a moment.",
    unknownTitle: "Download Failed",
    unknownMessage:
      "Unable to open a fresh download link right now. Please click Download to try again.",
  });
}
