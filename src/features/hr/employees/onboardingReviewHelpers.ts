import {
  ApiError,
  extractValidationIssues,
  getErrorMessage,
  getErrorStatus,
} from "@/lib/error/apiError";
import type {
  EmploymentStatus,
  OnboardingDetailsResponse,
  OnboardingStatus,
} from "./types";

export type OnboardingReviewStage =
  | "pending_invite"
  | "invited"
  | "in_progress"
  | "changes_required"
  | "ready_for_verification"
  | "approved"
  | "not_pending_approval";

export type BadgeVariant =
  | "default"
  | "secondary"
  | "destructive"
  | "outline"
  | "success"
  | "warning"
  | "info";

export interface OnboardingReviewGuidance {
  stage: OnboardingReviewStage;
  statusLabel: string;
  statusBadgeVariant: BadgeVariant;
  title: string;
  message: string;
  canApprove: boolean;
  canReject: boolean;
  inviteAction: "send" | "resend" | null;
  pendingItems: string[];
  hasUnresolvedRejection: boolean;
}

export interface MappedOnboardingError {
  title: string;
  message: string;
  shouldRefresh: boolean;
  isPermissionError: boolean;
  isNetworkError: boolean;
}

const ONBOARDING_STATUS_LABELS: Record<OnboardingStatus, string> = {
  pending_invite: "Invitation Pending",
  invited: "Invited",
  in_progress: "In Progress",
  completed: "Submitted for Review",
};

const EMPLOYMENT_STATUS_LABELS: Record<EmploymentStatus, string> = {
  pending_approval: "Pending Approval",
  active: "Active",
  probation: "Probation",
  notice_period: "Notice Period",
  terminated: "Terminated",
  resigned: "Resigned",
};

const SECTION_LABELS: Record<string, string> = {
  account_activated: "Account Activation",
  account: "Account Activation",
  profile: "Profile Details",
  bank_details: "Bank Details",
  bank: "Bank Details",
  documents: "ID Proof Document",
  id_proof: "ID Proof Document",
};

const DOCUMENT_CATEGORY_LABELS: Record<string, string> = {
  ID_PROOF: "ID Proof",
  RESUME: "Resume / CV",
  ADDRESS_PROOF: "Address Proof",
  EDUCATION_CERTIFICATE: "Education Certificate",
  EXPERIENCE_LETTER: "Experience Letter",
  OFFER_LETTER: "Offer Letter",
  CONTRACT: "Employment Contract",
  SALARY_SLIP: "Salary Slip",
  TAX_DOCUMENT: "Tax Document",
  CERTIFICATE: "Certificate",
  OTHER: "Other Document",
};

export function formatOnboardingStatusLabel(status?: OnboardingStatus): string {
  if (!status) return "Invitation Pending";
  return ONBOARDING_STATUS_LABELS[status] || "Invitation Pending";
}

export function formatEmploymentStatusLabel(status?: EmploymentStatus): string {
  if (!status) return "Pending Approval";
  return EMPLOYMENT_STATUS_LABELS[status] || status.replace(/_/g, " ");
}

export function formatIncompleteSectionLabel(section: string): string {
  const normalized = section.trim().toLowerCase();
  if (SECTION_LABELS[normalized]) {
    return SECTION_LABELS[normalized];
  }
  return section
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatDocumentCategoryLabel(category: string): string {
  if (DOCUMENT_CATEGORY_LABELS[category]) {
    return DOCUMENT_CATEGORY_LABELS[category];
  }
  return category
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Matches backend EmployeeOnboardingService.approveOnboarding() resubmission rule:
 * a submission rejected via rejectedAt stays ineligible until resubmittedAt > rejectedAt.
 */
export function hasUnresolvedOnboardingRejection(
  checklist?: {
    rejectedAt?: string | null;
    resubmittedAt?: string | null;
  } | null,
): boolean {
  if (!checklist?.rejectedAt) {
    return false;
  }
  if (!checklist.resubmittedAt) {
    return true;
  }
  const rejectedMs = Date.parse(checklist.rejectedAt);
  const resubmittedMs = Date.parse(checklist.resubmittedAt);
  if (Number.isNaN(rejectedMs) || Number.isNaN(resubmittedMs)) {
    return !checklist.resubmittedAt;
  }
  return resubmittedMs <= rejectedMs;
}

function collectPendingChecklistItems(details: OnboardingDetailsResponse): string[] {
  const pending: string[] = [];
  const checklist = details.onboardingChecklist;

  if (!checklist.accountActivated) pending.push("Account Activation");
  if (!checklist.profileCompleted) pending.push("Profile Details");
  if (!checklist.documentsSubmitted) pending.push("ID Proof Document");

  for (const rawSection of details.incompleteSections || []) {
    const normalized = rawSection.trim().toLowerCase();
    if (normalized === "bank_details" || normalized === "bank") continue;
    const label = formatIncompleteSectionLabel(rawSection);
    if (!pending.includes(label)) {
      pending.push(label);
    }
  }

  return pending;
}

/**
 * Derives UI guidance, status badge labels, and approval button eligibility
 * directly from live onboarding details + employment status, mirroring backend rules.
 * Bank details are optional and never block approval.
 */
export function resolveOnboardingReviewGuidance(
  details: OnboardingDetailsResponse,
  employmentStatus?: EmploymentStatus | null,
): OnboardingReviewGuidance {
  const checklist = details.onboardingChecklist;
  const unresolvedRejection = hasUnresolvedOnboardingRejection(checklist);
  const pendingItems = collectPendingChecklistItems(details);
  const mandatoryIncompleteSections = (details.incompleteSections || []).filter(
    (s) => {
      const normalized = s.trim().toLowerCase();
      return normalized !== "bank_details" && normalized !== "bank";
    },
  );
  const allChecklistDone =
    checklist.accountActivated &&
    checklist.profileCompleted &&
    checklist.documentsSubmitted &&
    mandatoryIncompleteSections.length === 0;

  if (checklist.verifiedAt) {
    return {
      stage: "approved",
      statusLabel: "Verified",
      statusBadgeVariant: "success",
      title: "Onboarding Verified",
      message:
        "This employee's onboarding details have been verified and approved.",
      canApprove: false,
      canReject: false,
      inviteAction: null,
      pendingItems: [],
      hasUnresolvedRejection: false,
    };
  }

  if (employmentStatus && employmentStatus !== "pending_approval") {
    return {
      stage: "not_pending_approval",
      statusLabel: formatEmploymentStatusLabel(employmentStatus),
      statusBadgeVariant:
        employmentStatus === "terminated" ? "destructive" : "secondary",
      title: "Approval Not Applicable",
      message: `Only employees with Pending Approval status can be approved here. This employee is currently ${formatEmploymentStatusLabel(employmentStatus)}.`,
      canApprove: false,
      canReject: false,
      inviteAction: null,
      pendingItems,
      hasUnresolvedRejection: unresolvedRejection,
    };
  }

  if (details.onboardingStatus === "pending_invite") {
    return {
      stage: "pending_invite",
      statusLabel: "Invitation Pending",
      statusBadgeVariant: "secondary",
      title: "Invitation Pending",
      message:
        "This employee hasn't accepted their invitation yet. They need to accept the invitation and complete their onboarding before you can approve them.",
      canApprove: false,
      canReject: false,
      inviteAction: "send",
      pendingItems,
      hasUnresolvedRejection: false,
    };
  }

  if (details.onboardingStatus === "invited") {
    return {
      stage: "invited",
      statusLabel: "Invitation Sent",
      statusBadgeVariant: "info",
      title: "Invitation Pending",
      message:
        "This employee hasn't accepted their invitation yet. They need to accept the invitation and complete their onboarding before you can approve them.",
      canApprove: false,
      canReject: false,
      inviteAction: "resend",
      pendingItems,
      hasUnresolvedRejection: false,
    };
  }

  if (unresolvedRejection) {
    return {
      stage: "changes_required",
      statusLabel: "Changes Required",
      statusBadgeVariant: "destructive",
      title: "Changes Required",
      message:
        "The previous submission was rejected. The employee must update the requested information and resubmit it before approval.",
      canApprove: false,
      canReject: false,
      inviteAction: null,
      pendingItems,
      hasUnresolvedRejection: true,
    };
  }

  if (details.onboardingStatus === "in_progress" || !allChecklistDone) {
    return {
      stage: "in_progress",
      statusLabel: "In Progress",
      statusBadgeVariant: "warning",
      title: "Onboarding In Progress",
      message:
        "The employee is completing their onboarding details. You can review their progress, but approval will be available once all required information has been submitted.",
      canApprove: false,
      canReject: false,
      inviteAction: null,
      pendingItems,
      hasUnresolvedRejection: false,
    };
  }

  return {
    stage: "ready_for_verification",
    statusLabel: "Ready for Verification",
    statusBadgeVariant: "success",
    title: "Ready for HR Verification",
    message:
      "The employee has submitted all required onboarding information. Please review the submitted details before confirming approval.",
    canApprove: true,
    canReject: true,
    inviteAction: null,
    pendingItems: [],
    hasUnresolvedRejection: false,
  };
}

interface ExtractedApiErrorContext {
  status?: number;
  code?: string;
  rawMessage: string;
  validationMessages: string[];
}

function extractApiErrorContext(error: unknown): ExtractedApiErrorContext {
  const status = getErrorStatus(error);
  const rawMessage = getErrorMessage(error, "").trim();

  let code: string | undefined;
  let detailsPayload: unknown;

  if (error instanceof ApiError) {
    if (error.errorTitle && typeof error.errorTitle === "object") {
      const nested = error.errorTitle as Record<string, unknown>;
      if (typeof nested.code === "string") code = nested.code;
    }
    if (error.details && typeof error.details === "object") {
      const root = error.details as Record<string, unknown>;
      if (!code && root.error && typeof root.error === "object") {
        const errObj = root.error as Record<string, unknown>;
        if (typeof errObj.code === "string") code = errObj.code;
        detailsPayload = errObj.details;
      } else if (!code && typeof root.code === "string") {
        code = root.code;
      }
    }
  } else if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    if (typeof record.code === "string") {
      code = record.code;
    }
    const responseData = (record.response as { data?: unknown } | undefined)
      ?.data;
    if (responseData && typeof responseData === "object") {
      const errObj = (responseData as { error?: unknown }).error;
      if (errObj && typeof errObj === "object") {
        const nestedCode = (errObj as { code?: unknown }).code;
        if (!code && typeof nestedCode === "string") code = nestedCode;
        detailsPayload = (errObj as { details?: unknown }).details;
      }
    }
  }

  const issueMessages = extractValidationIssues(error).map((i) => i.message);
  const rawDetailsList = Array.isArray(detailsPayload)
    ? detailsPayload
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
    : [];

  return {
    status,
    code,
    rawMessage,
    validationMessages:
      issueMessages.length > 0 ? issueMessages : rawDetailsList,
  };
}

function logDevError(contextLabel: string, ctx: ExtractedApiErrorContext, error: unknown): void {
  if (process.env.NODE_ENV === "development") {
    console.warn(`[OnboardingReview] ${contextLabel}`, {
      status: ctx.status,
      code: ctx.code,
      rawMessage: ctx.rawMessage,
      validationMessages: ctx.validationMessages,
      error,
    });
  }
}

function isTechnicalMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    !message ||
    lower.includes("internal server error") ||
    lower.includes("request validation failed") ||
    lower.includes("onboardingstatus") ||
    lower.includes("employmentstatus") ||
    lower.includes("accountactivated") ||
    lower.includes("profilecompleted") ||
    lower.includes("bankdetailssubmitted") ||
    lower.includes("documentssubmitted") ||
    lower.includes("cannot approve onboarding") ||
    lower.includes("cannot reject onboarding") ||
    lower.includes("exception") ||
    message.startsWith("{") ||
    message.startsWith("[")
  );
}

/**
 * Maps approval API errors (HTTP status + backend ErrorCode + structured message/details)
 * into clear, non-technical HR guidance without leaking internal error wording.
 */
export function mapOnboardingApprovalError(
  error: unknown,
): MappedOnboardingError {
  const ctx = extractApiErrorContext(error);
  logDevError("Approval error", ctx, error);

  const lower = ctx.rawMessage.toLowerCase();

  // 1. Network / connection / timeout
  if (
    ctx.status === 0 ||
    ctx.status === 408 ||
    /network error|failed to fetch|load failed|timed out|err_network/i.test(lower)
  ) {
    return {
      title: "Connection Problem",
      message:
        "We couldn't connect to the server. Please check your connection and try again.",
      shouldRefresh: false,
      isPermissionError: false,
      isNetworkError: true,
    };
  }

  // 2. Authentication & Authorization
  if (ctx.status === 401 || ctx.code === "UNAUTHORIZED") {
    return {
      title: "Session Expired",
      message: "Your session has expired. Please sign in again and retry.",
      shouldRefresh: false,
      isPermissionError: true,
      isNetworkError: false,
    };
  }

  if (ctx.status === 403 || ctx.code === "FORBIDDEN") {
    return {
      title: "Permission Required",
      message: "You don't have permission to approve this employee.",
      shouldRefresh: false,
      isPermissionError: true,
      isNetworkError: false,
    };
  }

  // 3. Employee record missing
  if (ctx.status === 404 || ctx.code === "RESOURCE_NOT_FOUND") {
    return {
      title: "Employee Unavailable",
      message:
        "We couldn't find this employee or their linked user account. We've refreshed the latest status.",
      shouldRefresh: true,
      isPermissionError: false,
      isNetworkError: false,
    };
  }

  // 4. Conflict / already verified / concurrent change
  if (
    ctx.status === 409 ||
    ctx.code === "RESOURCE_ALREADY_EXISTS" ||
    ctx.code === "CONCURRENT_MODIFICATION"
  ) {
    return {
      title: "Status Already Updated",
      message:
        "This employee's onboarding status changed or was already approved. We've refreshed the latest details.",
      shouldRefresh: true,
      isPermissionError: false,
      isNetworkError: false,
    };
  }

  // 5. Validation & workflow state conditions (400 / VALIDATION_ERROR)
  if (ctx.status === 400 || ctx.code === "VALIDATION_ERROR") {
    if (lower.includes("pending_invite") || lower.includes("'invited'")) {
      return {
        title: "Invitation Still Pending",
        message:
          "This employee hasn't accepted the invitation yet. Send or resend the invitation to continue.",
        shouldRefresh: true,
        isPermissionError: false,
        isNetworkError: false,
      };
    }

    if (lower.includes("in_progress")) {
      return {
        title: "Onboarding Not Complete",
        message:
          "Onboarding is not complete yet. The employee must submit all required information first.",
        shouldRefresh: true,
        isPermissionError: false,
        isNetworkError: false,
      };
    }

    if (
      lower.includes("rejected") &&
      (lower.includes("resubmitted") || lower.includes("resubmit"))
    ) {
      return {
        title: "Awaiting Employee Resubmission",
        message: "The employee hasn't resubmitted the requested changes yet.",
        shouldRefresh: true,
        isPermissionError: false,
        isNetworkError: false,
      };
    }

    if (
      lower.includes("mandatory onboarding milestones") ||
      lower.includes("accountactivated") ||
      lower.includes("profilecompleted") ||
      lower.includes("bankdetailssubmitted") ||
      lower.includes("documentssubmitted") ||
      lower.includes("incomplete")
    ) {
      return {
        title: "Missing Onboarding Information",
        message:
          "Some onboarding information is still missing. Please review the pending items.",
        shouldRefresh: true,
        isPermissionError: false,
        isNetworkError: false,
      };
    }

    if (lower.includes("expected 'pending_approval'")) {
      return {
        title: "Employee Status Changed",
        message:
          "This employee is no longer in Pending Approval status. We've refreshed the latest details.",
        shouldRefresh: true,
        isPermissionError: false,
        isNetworkError: false,
      };
    }

    if (
      lower.includes("no linked user account") ||
      lower.includes("not active")
    ) {
      return {
        title: "Account Not Ready",
        message:
          "This employee's account isn't active yet. They must accept their invitation before approval.",
        shouldRefresh: true,
        isPermissionError: false,
        isNetworkError: false,
      };
    }

    // Preserve genuine non-technical field validation errors (e.g. DTO field limits)
    const cleanValidation = ctx.validationMessages.find(
      (msg) => !isTechnicalMessage(msg),
    );
    if (cleanValidation) {
      return {
        title: "Review Required",
        message: cleanValidation,
        shouldRefresh: false,
        isPermissionError: false,
        isNetworkError: false,
      };
    }

    if (ctx.rawMessage && !isTechnicalMessage(ctx.rawMessage)) {
      return {
        title: "Approval Not Allowed",
        message: ctx.rawMessage,
        shouldRefresh: true,
        isPermissionError: false,
        isNetworkError: false,
      };
    }

    return {
      title: "Approval Not Ready",
      message:
        "This onboarding submission isn't ready for approval yet. We've refreshed the latest status.",
      shouldRefresh: true,
      isPermissionError: false,
      isNetworkError: false,
    };
  }

  // 6. Rate limiting
  if (ctx.status === 429 || ctx.code === "TOO_MANY_REQUESTS") {
    return {
      title: "Too Many Requests",
      message: "Please wait a moment before trying to approve again.",
      shouldRefresh: false,
      isPermissionError: false,
      isNetworkError: false,
    };
  }

  // 7. Unexpected server error (5xx or unrecognized)
  return {
    title: "Approval Failed",
    message:
      "Something went wrong while processing approval. Please try again or contact support.",
    shouldRefresh: false,
    isPermissionError: false,
    isNetworkError: false,
  };
}

/**
 * Maps onboarding rejection API errors to friendly HR messages + refresh hints.
 */
export function mapOnboardingRejectError(error: unknown): MappedOnboardingError {
  const ctx = extractApiErrorContext(error);
  logDevError("Rejection error", ctx, error);

  const lower = ctx.rawMessage.toLowerCase();

  if (
    ctx.status === 0 ||
    ctx.status === 408 ||
    /network error|failed to fetch|load failed|timed out|err_network/i.test(lower)
  ) {
    return {
      title: "Connection Problem",
      message:
        "We couldn't connect to the server. Please check your connection and try again.",
      shouldRefresh: false,
      isPermissionError: false,
      isNetworkError: true,
    };
  }

  if (ctx.status === 401 || ctx.code === "UNAUTHORIZED") {
    return {
      title: "Session Expired",
      message: "Your session has expired. Please sign in again and retry.",
      shouldRefresh: false,
      isPermissionError: true,
      isNetworkError: false,
    };
  }

  if (ctx.status === 403 || ctx.code === "FORBIDDEN") {
    return {
      title: "Permission Required",
      message: "You don't have permission to reject this employee's onboarding.",
      shouldRefresh: false,
      isPermissionError: true,
      isNetworkError: false,
    };
  }

  if (
    ctx.status === 409 ||
    ctx.code === "RESOURCE_ALREADY_EXISTS" ||
    lower.includes("already been approved")
  ) {
    return {
      title: "Status Already Updated",
      message:
        "This employee's onboarding status changed while you were reviewing it. We've refreshed the latest details.",
      shouldRefresh: true,
      isPermissionError: false,
      isNetworkError: false,
    };
  }

  if (ctx.status === 400 || ctx.code === "VALIDATION_ERROR") {
    if (lower.includes("reason")) {
      return {
        title: "Reason Required",
        message: "Please provide a clear rejection reason for the employee.",
        shouldRefresh: false,
        isPermissionError: false,
        isNetworkError: false,
      };
    }

    if (lower.includes("onboardingstatus") || lower.includes("expected")) {
      return {
        title: "Onboarding Status Changed",
        message:
          "Only completed onboarding submissions awaiting approval can be rejected. We've refreshed the latest details.",
        shouldRefresh: true,
        isPermissionError: false,
        isNetworkError: false,
      };
    }

    const cleanValidation = ctx.validationMessages.find(
      (msg) => !isTechnicalMessage(msg),
    );
    if (cleanValidation) {
      return {
        title: "Unable to Reject",
        message: cleanValidation,
        shouldRefresh: false,
        isPermissionError: false,
        isNetworkError: false,
      };
    }
  }

  return {
    title: "Rejection Failed",
    message:
      "Something went wrong while recording the rejection. Please try again or contact support.",
    shouldRefresh: false,
    isPermissionError: false,
    isNetworkError: false,
  };
}

/**
 * Maps send/resend invitation errors inside the onboarding review modal.
 */
export function mapOnboardingInviteError(error: unknown): MappedOnboardingError {
  const ctx = extractApiErrorContext(error);
  logDevError("Invitation error", ctx, error);

  const lower = ctx.rawMessage.toLowerCase();

  if (
    ctx.status === 0 ||
    ctx.status === 408 ||
    /network error|failed to fetch|load failed|timed out|err_network/i.test(lower)
  ) {
    return {
      title: "Connection Problem",
      message:
        "We couldn't connect to the server. Please check your connection and try again.",
      shouldRefresh: false,
      isPermissionError: false,
      isNetworkError: true,
    };
  }

  if (ctx.status === 403 || ctx.code === "FORBIDDEN") {
    return {
      title: "Permission Required",
      message:
        "You don't have permission to send or resend onboarding invitations.",
      shouldRefresh: false,
      isPermissionError: true,
      isNetworkError: false,
    };
  }

  if (ctx.status === 409 || ctx.code === "RESOURCE_ALREADY_EXISTS") {
    return {
      title: "Invitation State Changed",
      message:
        "An active invitation or linked user already exists for this employee. We've refreshed the latest status.",
      shouldRefresh: true,
      isPermissionError: false,
      isNetworkError: false,
    };
  }

  if (ctx.status === 400 || ctx.code === "VALIDATION_ERROR") {
    if (lower.includes("work email")) {
      return {
        title: "Work Email Required",
        message:
          "Add a valid work email address on the employee's profile before sending an invitation.",
        shouldRefresh: false,
        isPermissionError: false,
        isNetworkError: false,
      };
    }

    return {
      title: "Invitation Unavailable",
      message:
        "This employee is already in onboarding or not eligible for an invitation. We've refreshed the latest details.",
      shouldRefresh: true,
      isPermissionError: false,
      isNetworkError: false,
    };
  }

  return {
    title: "Invitation Failed",
    message:
      "Something went wrong while sending the invitation. Please try again or contact support.",
    shouldRefresh: false,
    isPermissionError: false,
    isNetworkError: false,
  };
}
