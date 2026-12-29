"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import {
  useHrmsEligibility,
  useMyProfileEligibility,
} from "@/hooks/useHrmsEligibility";
import {
  evaluateWorkspaceState,
  type HrmsWorkspace,
  type WorkspaceEligibilityInput,
  type WorkspaceId,
  type WorkspaceState,
} from "@/lib/workspace/workspaceState";
import { readStoredWorkspace, useUIStore } from "@/stores/uiStore";

export { evaluateWorkspaceState };
export type { HrmsWorkspace, WorkspaceEligibilityInput, WorkspaceId, WorkspaceState };

/**
 * Shared hook exposing the active workspace (`hr` | `manager` | `ess` | `crm`)
 * and validated switching/persistence actions across an authenticated session.
 */
export function useWorkspace() {
  const {
    user,
    permissions,
    isAuthenticated,
    isLoading: isAuthLoading,
    isSuperAdmin,
    isHrAdmin,
    hasHrCapability,
    isManager,
    hasManagerCapability,
    hasAttendanceApprovalCapability,
    isEmployee,
    hasEssCapability,
    hasHrmsAccess,
    hasCrmAccess,
    hasCrmPermissions,
  } = useAuth();
  const {
    isRestricted: isHrmsRestricted,
    isChecking: isCheckingHrmsEligibility,
    employeeProfile,
  } = useHrmsEligibility();
  const {
    canViewMyProfile,
    hasDirectReports: profileHasDirectReports,
    isCheckingProfile,
    linkedProfile,
  } = useMyProfileEligibility();
  const hasDirectReports = Boolean(
    profileHasDirectReports || employeeProfile?.hasDirectReports,
  );

  const {
    activeWorkspace,
    workspaceUserId,
    pendingWorkspaceNavigation,
    setWorkspace,
    beginWorkspaceNavigation,
    clearWorkspaceNavigation,
    resetWorkspace,
  } = useUIStore();

  const userId = user?.id ?? null;
  const [hydratedForUserId, setHydratedForUserId] = useState<string | null>(
    null,
  );

  // Hydrate persisted workspace per user after mount to avoid SSR hydration mismatches.
  useEffect(() => {
    if (!isAuthenticated || !userId || isSuperAdmin) {
      if (activeWorkspace !== null || workspaceUserId !== null) {
        resetWorkspace();
      }
      setHydratedForUserId(userId ?? "__none__");
      return;
    }

    if (workspaceUserId && workspaceUserId !== userId) {
      resetWorkspace();
    }

    if (activeWorkspace === null || workspaceUserId !== userId) {
      const stored = readStoredWorkspace(userId);
      if (stored) {
        setWorkspace(stored, userId);
      }
    }
    setHydratedForUserId(userId);
  }, [
    isAuthenticated,
    userId,
    isSuperAdmin,
    activeWorkspace,
    workspaceUserId,
    setWorkspace,
    resetWorkspace,
  ]);

  const workspaceState = useMemo(
    () =>
      evaluateWorkspaceState({
        isAuthenticated,
        userId,
        isSuperAdmin,
        isHrAdmin,
        hasHrCapability,
        isManager,
        hasManagerCapability,
        hasAttendanceApprovalCapability,
        isEmployee,
        hasEssCapability,
        hasHrmsAccess,
        hasCrmAccess,
        hasCrmPermissions,
        isHrmsRestricted,
        isCheckingHrmsEligibility,
        canViewMyProfile,
        hasDirectReports,
        isCheckingProfile,
        activeWorkspace,
        workspaceUserId,
      }),
    [
      isAuthenticated,
      userId,
      isSuperAdmin,
      isHrAdmin,
      hasHrCapability,
      isManager,
      hasManagerCapability,
      hasAttendanceApprovalCapability,
      isEmployee,
      hasEssCapability,
      hasHrmsAccess,
      hasCrmAccess,
      hasCrmPermissions,
      isHrmsRestricted,
      isCheckingHrmsEligibility,
      canViewMyProfile,
      hasDirectReports,
      isCheckingProfile,
      activeWorkspace,
      workspaceUserId,
    ],
  );

  // Clear invalid or revoked stored workspace selections once eligibility settles.
  useEffect(() => {
    if (
      !isAuthenticated ||
      !userId ||
      isSuperAdmin ||
      hydratedForUserId !== userId ||
      isAuthLoading ||
      isCheckingProfile ||
      isCheckingHrmsEligibility
    ) {
      return;
    }

    if (
      activeWorkspace !== null &&
      !workspaceState.availableWorkspaces.includes(activeWorkspace)
    ) {
      resetWorkspace();
    }
  }, [
    isAuthenticated,
    userId,
    isSuperAdmin,
    hydratedForUserId,
    isAuthLoading,
    isCheckingProfile,
    isCheckingHrmsEligibility,
    activeWorkspace,
    workspaceState.availableWorkspaces,
    resetWorkspace,
  ]);

  const switchWorkspace = useCallback(
    (nextWorkspace: WorkspaceId) => {
      if (!isAuthenticated || !userId || isSuperAdmin) {
        return;
      }
      if (!workspaceState.availableWorkspaces.includes(nextWorkspace)) {
        return;
      }
      setWorkspace(nextWorkspace, userId);
    },
    [
      isAuthenticated,
      userId,
      isSuperAdmin,
      workspaceState.availableWorkspaces,
      setWorkspace,
    ],
  );

  const isWorkspaceHydrated =
    hydratedForUserId === (userId ?? "__none__");

  return {
    ...workspaceState,
    permissions,
    userDisplayName: resolveWorkspaceDisplayName(
      linkedProfile ?? employeeProfile,
      user?.email,
    ),
    isResolvingWorkspace:
      !isWorkspaceHydrated ||
      isAuthLoading ||
      isCheckingProfile ||
      isCheckingHrmsEligibility,
    hasExplicitSelection:
      activeWorkspace !== null &&
      workspaceState.availableWorkspaces.includes(activeWorkspace) &&
      (workspaceUserId === null || userId === null || workspaceUserId === userId),
    pendingWorkspaceNavigation,
    switchWorkspace,
    beginWorkspaceNavigation,
    clearWorkspaceNavigation,
    resetWorkspace,
  };
}

function resolveWorkspaceDisplayName(
  profile: { firstName?: string | null; lastName?: string | null } | null | undefined,
  email?: string | null,
): string {
  const first = profile?.firstName?.trim();
  if (first) {
    return first;
  }
  const emailLocal = email?.split("@")[0]?.trim();
  if (emailLocal) {
    const clean = emailLocal.replace(/[._-]+/g, " ").trim();
    const firstWord = clean.split(/\s+/)[0];
    if (firstWord) {
      return firstWord.charAt(0).toUpperCase() + firstWord.slice(1);
    }
  }
  return "there";
}
