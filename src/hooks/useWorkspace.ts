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
  type WorkspaceState,
} from "@/lib/workspace/workspaceState";
import { readStoredWorkspace, useUIStore } from "@/stores/uiStore";

export { evaluateWorkspaceState };
export type { HrmsWorkspace, WorkspaceEligibilityInput, WorkspaceState };

/**
 * Shared hook exposing the active HR / ESS workspace and safe switching actions.
 */
export function useWorkspace() {
  const {
    user,
    isAuthenticated,
    isLoading: isAuthLoading,
    isSuperAdmin,
    isHrAdmin,
    isEmployee,
    hasHrmsAccess,
    hasCrmAccess,
  } = useAuth();
  const {
    isRestricted: isHrmsRestricted,
    isChecking: isCheckingHrmsEligibility,
    employeeProfile,
  } = useHrmsEligibility();
  const {
    canViewMyProfile,
    isCheckingProfile,
    linkedProfile,
  } = useMyProfileEligibility();

  const { activeWorkspace, workspaceUserId, setWorkspace, resetWorkspace } =
    useUIStore();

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
        isEmployee,
        hasHrmsAccess,
        hasCrmAccess,
        isHrmsRestricted,
        isCheckingHrmsEligibility,
        canViewMyProfile,
        isCheckingProfile,
        activeWorkspace,
        workspaceUserId,
      }),
    [
      isAuthenticated,
      userId,
      isSuperAdmin,
      isHrAdmin,
      isEmployee,
      hasHrmsAccess,
      hasCrmAccess,
      isHrmsRestricted,
      isCheckingHrmsEligibility,
      canViewMyProfile,
      isCheckingProfile,
      activeWorkspace,
      workspaceUserId,
    ],
  );

  // If a dual user previously picked ESS but their eligibility resolves to HR-only,
  // clear the stale preference cleanly.
  useEffect(() => {
    if (
      isAuthenticated &&
      userId &&
      !isCheckingProfile &&
      !isCheckingHrmsEligibility &&
      activeWorkspace === "ess" &&
      workspaceState.canAccessHrWorkspace &&
      !workspaceState.canAccessEssWorkspace
    ) {
      setWorkspace("hr", userId);
    }
  }, [
    isAuthenticated,
    userId,
    isCheckingProfile,
    isCheckingHrmsEligibility,
    activeWorkspace,
    workspaceState.canAccessHrWorkspace,
    workspaceState.canAccessEssWorkspace,
    setWorkspace,
  ]);

  const switchWorkspace = useCallback(
    (nextWorkspace: HrmsWorkspace) => {
      if (nextWorkspace === "hr" && !workspaceState.canAccessHrWorkspace) {
        return;
      }
      if (nextWorkspace === "ess" && !workspaceState.canAccessEssWorkspace) {
        return;
      }
      setWorkspace(nextWorkspace, userId);
    },
    [
      workspaceState.canAccessHrWorkspace,
      workspaceState.canAccessEssWorkspace,
      setWorkspace,
      userId,
    ],
  );

  const isWorkspaceHydrated =
    hydratedForUserId === (userId ?? "__none__");

  return {
    ...workspaceState,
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
      (workspaceUserId === null || userId === null || workspaceUserId === userId),
    switchWorkspace,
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
