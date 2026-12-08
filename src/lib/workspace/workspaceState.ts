export type HrmsWorkspace = "hr" | "ess";

export interface WorkspaceEligibilityInput {
  isAuthenticated: boolean;
  userId?: string | null;
  isSuperAdmin: boolean;
  isHrAdmin: boolean;
  isEmployee: boolean;
  hasHrmsAccess: boolean;
  hasCrmAccess: boolean;
  isHrmsRestricted: boolean;
  isCheckingHrmsEligibility?: boolean;
  canViewMyProfile: boolean;
  isCheckingProfile?: boolean;
  activeWorkspace: HrmsWorkspace | null;
  workspaceUserId?: string | null;
}

export interface WorkspaceState {
  effectiveWorkspace: HrmsWorkspace;
  defaultWorkspace: HrmsWorkspace;
  canAccessHrWorkspace: boolean;
  canAccessEssWorkspace: boolean;
  canSwitchWorkspace: boolean;
  requiresWorkspaceSelection: boolean;
  isWorkspaceVisible: boolean;
}

/**
 * Pure evaluator determining which workspaces the current user can access,
 * whether post-login selection is required, and which workspace is active.
 *
 * Security & UX invariants:
 * - Super Admins keep their unified view and never enter the HR/ESS switcher.
 * - Non-HR employees are strictly locked to `"ess"` and never see HR Management.
 * - Single-workspace users (HR-only or Employee-only) proceed directly without a selection screen.
 * - Dual-role users (HR + Employee) require explicit workspace selection on fresh login
 *   before landing on HR Management or My ESS.
 */
export function evaluateWorkspaceState({
  isAuthenticated,
  userId = null,
  isSuperAdmin,
  isHrAdmin,
  isEmployee,
  hasHrmsAccess,
  hasCrmAccess,
  isHrmsRestricted,
  isCheckingHrmsEligibility = false,
  canViewMyProfile,
  isCheckingProfile = false,
  activeWorkspace,
  workspaceUserId = null,
}: WorkspaceEligibilityInput): WorkspaceState {
  if (!isAuthenticated || isSuperAdmin) {
    return {
      effectiveWorkspace: "hr",
      defaultWorkspace: "hr",
      canAccessHrWorkspace: false,
      canAccessEssWorkspace: false,
      canSwitchWorkspace: false,
      requiresWorkspaceSelection: false,
      isWorkspaceVisible: false,
    };
  }

  const canAccessHrWorkspace = Boolean(isHrAdmin && !isHrmsRestricted);
  const canAccessEssWorkspace = Boolean(
    hasHrmsAccess &&
      !isHrmsRestricted &&
      ((isEmployee && canViewMyProfile) || (!isHrAdmin && !hasCrmAccess)),
  );

  if (
    !canAccessHrWorkspace &&
    !canAccessEssWorkspace &&
    hasCrmAccess &&
    !isEmployee
  ) {
    return {
      effectiveWorkspace: "hr",
      defaultWorkspace: "hr",
      canAccessHrWorkspace: false,
      canAccessEssWorkspace: false,
      canSwitchWorkspace: false,
      requiresWorkspaceSelection: false,
      isWorkspaceVisible: false,
    };
  }

  const canSwitchWorkspace = canAccessHrWorkspace && canAccessEssWorkspace;
  const defaultWorkspace: HrmsWorkspace = canAccessHrWorkspace ? "hr" : "ess";

  const selectionMatchesUser =
    activeWorkspace !== null &&
    (workspaceUserId === null || userId === null || workspaceUserId === userId);

  const requiresWorkspaceSelection = Boolean(
    canSwitchWorkspace && !selectionMatchesUser,
  );

  let effectiveWorkspace: HrmsWorkspace = defaultWorkspace;

  if (!canAccessHrWorkspace) {
    effectiveWorkspace = "ess";
  } else if (
    selectionMatchesUser &&
    activeWorkspace === "ess" &&
    (canAccessEssWorkspace ||
      (isEmployee && (isCheckingProfile || isCheckingHrmsEligibility)))
  ) {
    effectiveWorkspace = "ess";
  } else {
    effectiveWorkspace = "hr";
  }

  return {
    effectiveWorkspace,
    defaultWorkspace,
    canAccessHrWorkspace,
    canAccessEssWorkspace,
    canSwitchWorkspace,
    requiresWorkspaceSelection,
    isWorkspaceVisible: canAccessHrWorkspace || canAccessEssWorkspace,
  };
}
