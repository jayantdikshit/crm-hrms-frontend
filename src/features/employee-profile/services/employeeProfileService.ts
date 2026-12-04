import { getMyEmployeeProfile } from "@/features/hr/employees/employeesService";
import { getErrorMessage, getErrorStatus } from "@/lib/error/apiError";
import type {
  EmploymentStatus,
  EmploymentType,
  Gender,
  MappedProfileError,
  OnboardingStatus,
  OwnEmployeeProfile,
} from "@/features/employee-profile/types/employeeProfile.types";

export { getMyEmployeeProfile };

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

/**
 * Translates profile loading errors into safe, non-technical messages without
 * leaking raw backend exceptions or stack traces.
 */
export function mapMyEmployeeProfileError(error: unknown): MappedProfileError {
  const status = getErrorStatus(error);
  const rawMessage = getErrorMessage(error, "").toLowerCase();

  if (process.env.NODE_ENV === "development") {
    console.warn("[EmployeeProfile] Failed to load own profile", {
      status,
      error,
    });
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
      title: "Unable to Reach Server",
      message:
        "We couldn't load your profile because of a connection issue. Please check your network and try again.",
      canRetry: true,
    };
  }

  if (status === 401) {
    return {
      kind: "unauthorized",
      title: "Session Expired",
      message:
        "Your session has expired. Please sign in again to view your profile.",
      canRetry: false,
    };
  }

  if (status === 403) {
    return {
      kind: "forbidden",
      title: "Access Restricted",
      message:
        "You don't have permission to view this employee profile. Contact HR if you believe this is unexpected.",
      canRetry: false,
    };
  }

  if (status === 404) {
    return {
      kind: "not_found",
      title: "No Linked Employee Profile",
      message:
        "No employee profile is linked to your user account yet. Please contact your HR administrator.",
      canRetry: false,
    };
  }

  if (status !== undefined && status >= 500) {
    return {
      kind: "server",
      title: "Something Went Wrong",
      message:
        "We couldn't load your profile due to a temporary server issue. Please try again in a moment.",
      canRetry: true,
    };
  }

  return {
    kind: "unknown",
    title: "Unable to Load Profile",
    message:
      "We couldn't load your profile right now. Please try again or contact support.",
    canRetry: true,
  };
}
