import {
  hasUnresolvedOnboardingRejection,
  type BadgeVariant,
} from "@/features/hr/employees/onboardingReviewHelpers";
import type { Employee } from "@/features/hr/employees/types";

export type DirectoryOnboardingBadgeVariant = BadgeVariant | "purple";

export interface DirectoryOnboardingState {
  label: string;
  variant: DirectoryOnboardingBadgeVariant;
  tooltip: string;
  needsReview: boolean;
}

/**
 * Returns clean uppercase initials for employee avatars with a safe fallback.
 */
export function getEmployeeInitials(
  firstName?: string | null,
  lastName?: string | null,
): string {
  const first = firstName?.trim()?.[0] ?? "";
  const last = lastName?.trim()?.[0] ?? "";
  const combined = `${first}${last}`.toUpperCase();
  if (combined.length > 0) return combined;
  return "EM";
}

/**
 * Formats an employee's display name cleanly without awkward trailing spaces.
 */
export function getEmployeeFullName(
  firstName?: string | null,
  lastName?: string | null,
): string {
  const full = `${firstName?.trim() ?? ""} ${lastName?.trim() ?? ""}`.trim();
  return full || "Unnamed Employee";
}

const JOINED_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

/**
 * Formats an employee's joining date in a compact, unambiguous format.
 */
export function formatEmployeeJoinedDate(value?: string | null): string {
  if (!value) return "Not set";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Not set";
  return JOINED_DATE_FORMATTER.format(parsed);
}

/**
 * Formats compact employee count badge label (e.g. "3 Employees").
 */
export function formatEmployeeCountLabel(totalCount: number): string {
  const safeCount = Math.max(0, totalCount);
  return `${safeCount.toLocaleString()} ${safeCount === 1 ? "Employee" : "Employees"}`;
}

/**
 * Determines whether the row-level "Review" action is applicable.
 * Only employees in `pending_approval` without a completed verification need review.
 */
export function shouldShowDirectoryOnboardingReview(emp: Employee): boolean {
  return (
    emp.employmentStatus === "pending_approval" &&
    !emp.onboardingChecklist?.verifiedAt
  );
}

/**
 * Maps actual backend employee fields (`onboardingStatus`, `onboardingChecklist`,
 * `employmentStatus`, `userId`) to clear onboarding badges without inventing states.
 */
export function getDirectoryOnboardingState(
  emp: Employee,
): DirectoryOnboardingState {
  const status = emp.onboardingStatus;

  if (status === "completed") {
    if (
      emp.employmentStatus === "pending_approval" &&
      !emp.onboardingChecklist?.verifiedAt
    ) {
      return {
        label: "Needs Review",
        variant: "purple",
        tooltip:
          "Onboarding submitted by employee and awaiting HR approval.",
        needsReview: true,
      };
    }

    return {
      label: "Verified",
      variant: "success",
      tooltip: "Onboarding verified and completed.",
      needsReview: false,
    };
  }

  if (status === "in_progress") {
    if (hasUnresolvedOnboardingRejection(emp.onboardingChecklist)) {
      const reason = emp.onboardingChecklist?.rejectionReason;
      return {
        label: "Changes Req.",
        variant: "destructive",
        tooltip: reason
          ? `Changes requested: ${reason}`
          : "Onboarding returned to employee for corrections.",
        needsReview: true,
      };
    }

    return {
      label: "In Progress",
      variant: "warning",
      tooltip: "Employee activated account and is completing onboarding.",
      needsReview: false,
    };
  }

  if (status === "invited") {
    return {
      label: "Invited",
      variant: "info",
      tooltip: "Onboarding invitation sent; awaiting employee activation.",
      needsReview: false,
    };
  }

  if (status === "pending_invite") {
    return {
      label: "Pending Invite",
      variant: "secondary",
      tooltip: "Employee record created; onboarding invitation not sent yet.",
      needsReview: emp.employmentStatus === "pending_approval",
    };
  }

  // Legacy/direct-provisioned records where `onboardingStatus` is omitted by backend
  if (emp.employmentStatus === "pending_approval") {
    return {
      label: "Pending Invite",
      variant: "secondary",
      tooltip: "Pending HR onboarding verification.",
      needsReview: true,
    };
  }

  if (
    emp.employmentStatus === "resigned" ||
    emp.employmentStatus === "terminated"
  ) {
    return {
      label: "Closed",
      variant: "outline",
      tooltip: "Separated employee record.",
      needsReview: false,
    };
  }

  if (emp.userId) {
    return {
      label: "Account Linked",
      variant: "outline",
      tooltip: "Active user account linked directly without onboarding record.",
      needsReview: false,
    };
  }

  return {
    label: "No Account",
    variant: "secondary",
    tooltip: "No user account linked yet.",
    needsReview: false,
  };
}
