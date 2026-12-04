"use client";

import { useMemo } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useMyEmployeeProfile } from "@/features/employee-profile/hooks/useMyEmployeeProfile";
import type {
  EmploymentStatus,
  OnboardingStatus,
  OwnEmployeeProfile,
} from "@/features/hr/employees/types";

export const OPERATIONAL_HRMS_ROUTE_PREFIXES = [
  "/hr/employees",
  "/hr/onboarding",
  "/hr/documents",
  "/hr/attendance",
  "/hr/leaves",
  "/hr/holidays",
  "/hr/payroll",
] as const;

export function isOperationalHrmsRoute(pathname: string): boolean {
  return OPERATIONAL_HRMS_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + "/"),
  );
}

export type HrmsRestrictionReason = "OFFBOARDED" | "PENDING_APPROVAL" | null;

export interface HrmsEligibilityState {
  isEligible: boolean;
  isRestricted: boolean;
  restrictionReason: HrmsRestrictionReason;
  employmentStatus: EmploymentStatus | null;
  onboardingStatus: OnboardingStatus | null;
}

/**
 * Pure evaluator mirroring backend HrmsAccessGuard lifecycle rules:
 * - Unlinked users (null profile) are not restricted (Admin/HR without employee record).
 * - ACTIVE / PROBATION / NOTICE_PERIOD are eligible for HRMS operations.
 * - RESIGNED / TERMINATED are offboarded and restricted from operational HRMS.
 * - PENDING_APPROVAL is restricted from operational HRMS until HR approves onboarding.
 */
export function evaluateHrmsEligibility(
  profile:
    | Pick<OwnEmployeeProfile, "employmentStatus" | "onboardingStatus">
    | null
    | undefined,
  hasHrmsAccess: boolean,
): HrmsEligibilityState {
  if (!hasHrmsAccess) {
    return {
      isEligible: false,
      isRestricted: false,
      restrictionReason: null,
      employmentStatus: null,
      onboardingStatus: null,
    };
  }

  if (!profile) {
    return {
      isEligible: true,
      isRestricted: false,
      restrictionReason: null,
      employmentStatus: null,
      onboardingStatus: null,
    };
  }

  const normalized = String(profile.employmentStatus || "").toLowerCase();
  const isOffboarded = normalized === "resigned" || normalized === "terminated";
  const isPendingApproval = normalized === "pending_approval";

  const restrictionReason: HrmsRestrictionReason = isOffboarded
    ? "OFFBOARDED"
    : isPendingApproval
      ? "PENDING_APPROVAL"
      : null;

  return {
    isEligible: restrictionReason === null,
    isRestricted: restrictionReason !== null,
    restrictionReason,
    employmentStatus: profile.employmentStatus,
    onboardingStatus: profile.onboardingStatus ?? null,
  };
}

/**
 * Shared HRMS UI eligibility hook.
 * Reuses the shared `useMyEmployeeProfile` React Query cache entry (`requireHrmsAccess: true`)
 * so AppSidebar, RoutePermissionGuard, HomePage, and `/profile` never issue duplicate `/employees/me` calls.
 */
export function useHrmsEligibility() {
  const { user, isAuthenticated, hasHrmsAccess } = useAuth();
  const shouldCheck = Boolean(isAuthenticated && hasHrmsAccess && user?.id);

  const { data: employeeProfile, isLoading } = useMyEmployeeProfile({
    requireHrmsAccess: true,
  });

  const eligibility = useMemo(
    () => evaluateHrmsEligibility(employeeProfile, hasHrmsAccess),
    [employeeProfile, hasHrmsAccess],
  );

  return {
    ...eligibility,
    employeeProfile: employeeProfile ?? null,
    isChecking: shouldCheck && isLoading,
  };
}
