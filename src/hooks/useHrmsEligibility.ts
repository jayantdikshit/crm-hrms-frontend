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
  "/attendance",
  "/leaves",
  "/hr/recruitment",
  "/hr/employees",
  "/hr/onboarding",
  "/hr/documents",
  "/hr/attendance",
  "/hr/leaves",
  "/hr/holidays",
  "/hr/expenses",
  "/hr/payroll",
  "/hr/schedules",
  "/hr/departments",
  "/hr/designations",
  "/hr/branches",
  "/hr/teams",
] as const;

export function isOperationalHrmsRoute(pathname: string): boolean {
  return OPERATIONAL_HRMS_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + "/"),
  );
}

export type HrmsRestrictionReason =
  | "OFFBOARDED"
  | "PENDING_APPROVAL"
  | "VERIFICATION_FAILED"
  | null;

export interface HrmsEligibilityState {
  isEligible: boolean;
  isRestricted: boolean;
  isVerificationError: boolean;
  restrictionReason: HrmsRestrictionReason;
  employmentStatus: EmploymentStatus | null;
  onboardingStatus: OnboardingStatus | null;
}

export interface EvaluateHrmsEligibilityOptions {
  isError?: boolean;
  isChecking?: boolean;
}

export interface MyProfileVisibilityInput {
  isAuthenticated: boolean;
  isAuthLoading?: boolean;
  isLoading?: boolean;
  isError?: boolean;
  profile: OwnEmployeeProfile | null | undefined;
}

export interface MyProfileVisibilityState {
  canViewMyProfile: boolean;
  hasDirectReports: boolean;
  isCheckingProfile: boolean;
  linkedProfile: OwnEmployeeProfile | null;
}

/**
 * Pure evaluator for My Profile sidebar visibility:
 * - Never exposes the link while auth or profile resolution is loading.
 * - Never exposes the link when profile retrieval fails or no employee profile is linked.
 * - Shows the link only when backend `GET /employees/me` resolves a linked employee profile.
 */
export function evaluateMyProfileVisibility({
  isAuthenticated,
  isAuthLoading = false,
  isLoading = false,
  isError = false,
  profile,
}: MyProfileVisibilityInput): MyProfileVisibilityState {
  if (!isAuthenticated || isAuthLoading) {
    return {
      canViewMyProfile: false,
      hasDirectReports: false,
      isCheckingProfile: Boolean(isAuthenticated && isAuthLoading),
      linkedProfile: null,
    };
  }

  if (isLoading && !profile) {
    return {
      canViewMyProfile: false,
      hasDirectReports: false,
      isCheckingProfile: true,
      linkedProfile: null,
    };
  }

  if (isError || !profile) {
    return {
      canViewMyProfile: false,
      hasDirectReports: false,
      isCheckingProfile: false,
      linkedProfile: null,
    };
  }

  return {
    canViewMyProfile: true,
    hasDirectReports: Boolean(profile.hasDirectReports),
    isCheckingProfile: false,
    linkedProfile: profile,
  };
}

/**
 * Pure evaluator mirroring backend HrmsAccessGuard lifecycle rules:
 * - Confirmed 404 / unlinked users (`null` profile, no error) remain eligible as standalone Admin/HR.
 * - Non-404 `/employees/me` verification errors fail closed (`isRestricted: true`,
 *   `restrictionReason: "VERIFICATION_FAILED"`) so transient errors cannot mimic an unlinked admin.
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
  options: EvaluateHrmsEligibilityOptions = {},
): HrmsEligibilityState {
  if (!hasHrmsAccess) {
    return {
      isEligible: false,
      isRestricted: false,
      isVerificationError: false,
      restrictionReason: null,
      employmentStatus: null,
      onboardingStatus: null,
    };
  }

  if (!profile && options.isError) {
    return {
      isEligible: false,
      isRestricted: true,
      isVerificationError: true,
      restrictionReason: "VERIFICATION_FAILED",
      employmentStatus: null,
      onboardingStatus: null,
    };
  }

  if (profile === undefined && options.isChecking) {
    return {
      isEligible: false,
      isRestricted: false,
      isVerificationError: false,
      restrictionReason: null,
      employmentStatus: null,
      onboardingStatus: null,
    };
  }

  if (!profile) {
    return {
      isEligible: true,
      isRestricted: false,
      isVerificationError: false,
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
    isVerificationError: false,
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

  const {
    data: employeeProfile,
    isLoading,
    isError,
    error,
    refetch,
  } = useMyEmployeeProfile({
    requireHrmsAccess: true,
  });

  const eligibility = useMemo(
    () =>
      evaluateHrmsEligibility(employeeProfile, hasHrmsAccess, {
        isError: shouldCheck && isError,
        isChecking: shouldCheck && isLoading,
      }),
    [employeeProfile, hasHrmsAccess, shouldCheck, isError, isLoading],
  );

  return {
    ...eligibility,
    employeeProfile: employeeProfile ?? null,
    isChecking: shouldCheck && isLoading,
    isError: shouldCheck && isError,
    error: shouldCheck ? error : null,
    retryEligibility: refetch,
  };
}

/**
 * Determines whether the authenticated user has a linked employee profile under
 * the existing backend `/employees/me` policy without requiring active HRMS
 * operational module access. Shares the same `useMyEmployeeProfile` cache key.
 */
export function useMyProfileEligibility(): MyProfileVisibilityState {
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();

  const {
    data: profile,
    isLoading,
    isError,
  } = useMyEmployeeProfile({
    requireHrmsAccess: false,
  });

  return useMemo(
    () =>
      evaluateMyProfileVisibility({
        isAuthenticated,
        isAuthLoading,
        isLoading,
        isError,
        profile,
      }),
    [isAuthenticated, isAuthLoading, isLoading, isError, profile],
  );
}
