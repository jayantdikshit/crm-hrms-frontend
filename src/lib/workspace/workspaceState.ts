import { PERMISSIONS } from "@/lib/permissions/permissions";

export type WorkspaceId = "ess" | "manager" | "hr" | "crm";

export const WORKSPACE_IDS: readonly WorkspaceId[] = [
  "ess",
  "manager",
  "hr",
  "crm",
] as const;

export function isValidWorkspaceId(value: unknown): value is WorkspaceId {
  return (
    typeof value === "string" &&
    (WORKSPACE_IDS as readonly string[]).includes(value)
  );
}

/**
 * Determines whether CRM content and telemetry should be active for the current
 * user in the active workspace without excluding users who also hold HR capability.
 */
export function isCrmWorkspaceActive({
  isSuperAdmin,
  canAccessCrmWorkspace,
  effectiveWorkspace,
}: {
  isSuperAdmin: boolean;
  canAccessCrmWorkspace: boolean;
  effectiveWorkspace: WorkspaceId;
}): boolean {
  return Boolean(
    isSuperAdmin || (canAccessCrmWorkspace && effectiveWorkspace === "crm"),
  );
}

export interface SidebarNavigationInput {
  isAuthenticated: boolean;
  isSuperAdmin: boolean;
  hasHrmsAccess: boolean;
  isHrmsRestricted: boolean;
  effectiveWorkspace: WorkspaceId;
  canAccessHrWorkspace: boolean;
  canAccessManagerWorkspace: boolean;
  canAccessEssWorkspace: boolean;
  canAccessCrmWorkspace: boolean;
}

export interface SidebarNavigationVisibility {
  isHrWorkspaceActive: boolean;
  isManagerWorkspaceActive: boolean;
  isEssWorkspaceActive: boolean;
  isCrmWorkspaceActive: boolean;
  showPersonalEssSection: boolean;
  showEssSection: boolean;
  showManagerSection: boolean;
  showHrSection: boolean;
  showCrmSection: boolean;
  showSystemAdminSection: boolean;
  dashboardLabel: string;
}

/**
 * Pure evaluator determining which sidebar navigation sections are visible for
 * the currently active workspace (`ess`, `manager`, `hr`, `crm`), while keeping
 * Super Admin unified governance mode and restricted HRMS employee fallbacks safe.
 */
export function evaluateSidebarNavigationVisibility({
  isAuthenticated,
  isSuperAdmin,
  hasHrmsAccess,
  isHrmsRestricted,
  effectiveWorkspace,
  canAccessHrWorkspace,
  canAccessManagerWorkspace,
  canAccessEssWorkspace,
  canAccessCrmWorkspace,
}: SidebarNavigationInput): SidebarNavigationVisibility {
  if (!isAuthenticated) {
    return {
      isHrWorkspaceActive: false,
      isManagerWorkspaceActive: false,
      isEssWorkspaceActive: false,
      isCrmWorkspaceActive: false,
      showPersonalEssSection: false,
      showEssSection: false,
      showManagerSection: false,
      showHrSection: false,
      showCrmSection: false,
      showSystemAdminSection: false,
      dashboardLabel: "Dashboard",
    };
  }

  if (isSuperAdmin) {
    return {
      isHrWorkspaceActive: false,
      isManagerWorkspaceActive: false,
      isEssWorkspaceActive: false,
      isCrmWorkspaceActive: false,
      showPersonalEssSection: true,
      showEssSection: false,
      showManagerSection: false,
      showHrSection: true,
      showCrmSection: true,
      showSystemAdminSection: true,
      dashboardLabel: "Dashboard",
    };
  }

  const isHrWorkspaceActive = Boolean(
    canAccessHrWorkspace && effectiveWorkspace === "hr",
  );
  const isManagerWorkspaceActive = Boolean(
    canAccessManagerWorkspace && effectiveWorkspace === "manager",
  );
  const isCrmWorkspaceActive = Boolean(
    canAccessCrmWorkspace && effectiveWorkspace === "crm",
  );

  // Pending-approval / offboarded employees without CRM or HR capability keep
  // non-operational ESS self-service links (e.g. My Onboarding / Expenses / Payslips).
  const isRestrictedEssFallback = Boolean(
    hasHrmsAccess &&
      isHrmsRestricted &&
      !canAccessCrmWorkspace &&
      !canAccessHrWorkspace,
  );
  const isEssWorkspaceActive = Boolean(
    (canAccessEssWorkspace && effectiveWorkspace === "ess") ||
      isRestrictedEssFallback,
  );

  const isOperationalWorkspace =
    isHrWorkspaceActive ||
    isManagerWorkspaceActive ||
    isEssWorkspaceActive ||
    isCrmWorkspaceActive;

  const dashboardLabel = isEssWorkspaceActive
    ? "My Dashboard"
    : isManagerWorkspaceActive
      ? "Team Dashboard"
      : "Dashboard";

  return {
    isHrWorkspaceActive,
    isManagerWorkspaceActive,
    isEssWorkspaceActive,
    isCrmWorkspaceActive,
    showPersonalEssSection: isEssWorkspaceActive,
    showEssSection: isEssWorkspaceActive,
    showManagerSection: isManagerWorkspaceActive,
    showHrSection: isHrWorkspaceActive,
    showCrmSection: isCrmWorkspaceActive,
    showSystemAdminSection: !isOperationalWorkspace,
    dashboardLabel,
  };
}

export type HomeDashboardMode =
  | "SUPER_ADMIN"
  | "HR"
  | "MANAGER"
  | "ESS"
  | "CRM"
  | "RESTRICTED_HRMS"
  | "NONE";

export interface HomeDashboardDispatchInput {
  isAuthenticated: boolean;
  isSuperAdmin: boolean;
  isHrAdmin: boolean;
  isManager?: boolean;
  isEmployee: boolean;
  hasHrmsAccess: boolean;
  hasCrmAccess: boolean;
  isHrmsRestricted: boolean;
  isCheckingHrmsEligibility: boolean;
  isResolvingWorkspace: boolean;
  requiresWorkspaceSelection: boolean;
  effectiveWorkspace: WorkspaceId;
  availableWorkspaces: readonly WorkspaceId[];
  canAccessHrWorkspace: boolean;
  canAccessManagerWorkspace: boolean;
  canAccessEssWorkspace: boolean;
  canAccessCrmWorkspace: boolean;
}

export interface HomeDashboardDispatchResult {
  mode: HomeDashboardMode;
  shouldWaitForWorkspaceResolution: boolean;
  showSuperAdminDashboard: boolean;
  showHrDashboard: boolean;
  showManagerDashboard: boolean;
  showEssDashboard: boolean;
  showCrmDashboard: boolean;
  showHrmsRestrictionBanner: boolean;
  canFetchHrDashboardData: boolean;
  canFetchHrOrgLists: boolean;
  canFetchCrmDashboardData: boolean;
  roleTitleOverride: string | null;
}

/**
 * Pure four-workspace home dashboard dispatcher for `/`.
 * Ensures active workspace strictly isolates HR, Manager, ESS, and CRM views,
 * preserves Super Admin unified governance, and keeps zero-role accounts safe.
 */
export function evaluateHomeDashboardDispatch({
  isAuthenticated,
  isSuperAdmin,
  isHrAdmin,
  isManager = false,
  isEmployee,
  hasHrmsAccess,
  hasCrmAccess,
  isHrmsRestricted,
  isCheckingHrmsEligibility,
  isResolvingWorkspace,
  requiresWorkspaceSelection,
  effectiveWorkspace,
  availableWorkspaces,
  canAccessHrWorkspace,
  canAccessManagerWorkspace,
  canAccessEssWorkspace,
  canAccessCrmWorkspace,
}: HomeDashboardDispatchInput): HomeDashboardDispatchResult {
  if (!isAuthenticated) {
    return {
      mode: "NONE",
      shouldWaitForWorkspaceResolution: false,
      showSuperAdminDashboard: false,
      showHrDashboard: false,
      showManagerDashboard: false,
      showEssDashboard: false,
      showCrmDashboard: false,
      showHrmsRestrictionBanner: false,
      canFetchHrDashboardData: false,
      canFetchHrOrgLists: false,
      canFetchCrmDashboardData: false,
      roleTitleOverride: null,
    };
  }

  if (isSuperAdmin) {
    return {
      mode: "SUPER_ADMIN",
      shouldWaitForWorkspaceResolution: false,
      showSuperAdminDashboard: true,
      showHrDashboard: false,
      showManagerDashboard: false,
      showEssDashboard: false,
      showCrmDashboard: false,
      showHrmsRestrictionBanner: isHrmsRestricted,
      canFetchHrDashboardData: !isHrmsRestricted && !isCheckingHrmsEligibility,
      canFetchHrOrgLists: true,
      canFetchCrmDashboardData: true,
      roleTitleOverride: null,
    };
  }

  const mayHaveMultipleWorkspaces =
    requiresWorkspaceSelection ||
    availableWorkspaces.length > 1 ||
    (isResolvingWorkspace &&
      ((isHrAdmin && (isEmployee || hasCrmAccess || isManager)) ||
        (isManager && (isEmployee || hasCrmAccess)) ||
        (hasCrmAccess && hasHrmsAccess)));

  const shouldWaitForWorkspaceResolution = Boolean(
    requiresWorkspaceSelection || (isResolvingWorkspace && mayHaveMultipleWorkspaces),
  );

  const showCrmDashboard = Boolean(
    canAccessCrmWorkspace && effectiveWorkspace === "crm",
  );
  const showHrDashboard = Boolean(
    !isHrmsRestricted &&
      !isCheckingHrmsEligibility &&
      canAccessHrWorkspace &&
      effectiveWorkspace === "hr",
  );
  const showManagerDashboard = Boolean(
    !isHrmsRestricted &&
      !isCheckingHrmsEligibility &&
      canAccessManagerWorkspace &&
      effectiveWorkspace === "manager",
  );

  const isZeroWorkspaceFallback = Boolean(
    !isCheckingHrmsEligibility &&
      availableWorkspaces.length === 0 &&
      !hasCrmAccess &&
      !canAccessHrWorkspace &&
      !canAccessManagerWorkspace &&
      !canAccessCrmWorkspace,
  );

  const showEssDashboard = Boolean(
    !isHrmsRestricted &&
      !isCheckingHrmsEligibility &&
      ((canAccessEssWorkspace && effectiveWorkspace === "ess") ||
        isZeroWorkspaceFallback),
  );

  const mode: HomeDashboardMode = showCrmDashboard
    ? "CRM"
    : showHrDashboard
      ? "HR"
      : showManagerDashboard
        ? "MANAGER"
        : showEssDashboard
          ? "ESS"
          : isHrmsRestricted
            ? "RESTRICTED_HRMS"
            : "NONE";

  const roleTitleOverride = showEssDashboard && (isHrAdmin || isManager)
    ? "Employee Self-Service"
    : showManagerDashboard
      ? "Team Manager"
      : showCrmDashboard && isHrAdmin
        ? "CRM Workspace"
        : null;

  return {
    mode,
    shouldWaitForWorkspaceResolution,
    showSuperAdminDashboard: false,
    showHrDashboard,
    showManagerDashboard,
    showEssDashboard,
    showCrmDashboard,
    showHrmsRestrictionBanner: isHrmsRestricted,
    canFetchHrDashboardData: showHrDashboard,
    canFetchHrOrgLists: showHrDashboard,
    canFetchCrmDashboardData: showCrmDashboard,
    roleTitleOverride,
  };
}

export interface LeavesPortalScopeInput {
  isSuperAdmin: boolean;
  effectiveWorkspace: WorkspaceId;
  canAccessHrWorkspace: boolean;
  canAccessManagerWorkspace: boolean;
}

export interface LeavesPortalScopeResult {
  isHrWorkspace: boolean;
  isManagerWorkspace: boolean;
  isEssWorkspace: boolean;
  hrAdminScoped: boolean;
  teamReviewScoped: boolean;
  essScoped: boolean;
}

/**
 * Pure scope evaluator for `/hr/leaves` separating:
 * - `hrAdminScoped`: leave types, balance allocations/adjustments/carry-forward,
 *   comp-off policy config, org calendar, and Tier 3 reconciliation (HR/Super Admin only).
 * - `teamReviewScoped`: pending approvals queue, team requests, team comp-off,
 *   and team calendar (HR, Manager, or Super Admin — never ESS).
 * - `essScoped`: personal leave application & own balances/comp-off (ESS only).
 */
export function evaluateLeavesPortalScope({
  isSuperAdmin,
  effectiveWorkspace,
  canAccessHrWorkspace,
  canAccessManagerWorkspace,
}: LeavesPortalScopeInput): LeavesPortalScopeResult {
  if (isSuperAdmin) {
    return {
      isHrWorkspace: false,
      isManagerWorkspace: false,
      isEssWorkspace: false,
      hrAdminScoped: true,
      teamReviewScoped: true,
      essScoped: true,
    };
  }

  const isHrWorkspace = Boolean(
    canAccessHrWorkspace && effectiveWorkspace === "hr",
  );
  const isManagerWorkspace = Boolean(
    canAccessManagerWorkspace && effectiveWorkspace === "manager",
  );
  const isEssWorkspace = effectiveWorkspace === "ess";
  const isCrmWorkspace = effectiveWorkspace === "crm";

  return {
    isHrWorkspace,
    isManagerWorkspace,
    isEssWorkspace,
    hrAdminScoped: !isEssWorkspace && !isManagerWorkspace && !isCrmWorkspace,
    teamReviewScoped: !isEssWorkspace && !isCrmWorkspace,
    essScoped: !isHrWorkspace && !isManagerWorkspace && !isCrmWorkspace,
  };
}

export type LeavesCalendarMode = "org" | "team" | "me";

/**
 * Pure calendar endpoint mode resolver for `/hr/leaves` Calendar tab.
 * Separates organization, manager team, and personal ESS calendars so
 * TanStack Query cache keys can never collide across workspaces.
 */
export function resolveHrLeavesCalendarMode(params: {
  canViewOrgCal: boolean;
  teamReviewScoped: boolean;
  canViewTeamCal: boolean;
}): LeavesCalendarMode {
  if (params.canViewOrgCal) {
    return "org";
  }
  if (params.teamReviewScoped && params.canViewTeamCal) {
    return "team";
  }
  return "me";
}

export interface HrBalanceInspectorPermissionsInput {
  teamReviewScoped: boolean;
  hrAdminScoped: boolean;
  hasAnyPermission: (...permissions: string[]) => boolean;
}

export interface HrBalanceInspectorPermissionsResult {
  canViewEmpBal: boolean;
  canViewEmpTx: boolean;
}

/**
 * Mirrors backend LeavesController balance & transaction inspection guards while keeping
 * Manager workspace restricted to team-scoped direct-report permissions only.
 */
export function evaluateHrBalanceInspectorPermissions({
  teamReviewScoped,
  hrAdminScoped,
  hasAnyPermission,
}: HrBalanceInspectorPermissionsInput): HrBalanceInspectorPermissionsResult {
  const canViewEmpBal =
    teamReviewScoped &&
    hasAnyPermission(
      PERMISSIONS.LEAVE_BALANCES_VIEW_TEAM,
      ...(hrAdminScoped
        ? [
            PERMISSIONS.LEAVE_BALANCES_ALLOCATE,
            PERMISSIONS.LEAVE_BALANCES_ADJUST,
            PERMISSIONS.LEAVE_BALANCES_CARRY_FORWARD,
            PERMISSIONS.LEAVES_VIEW,
            PERMISSIONS.LEAVE_REQUESTS_VIEW,
          ]
        : []),
    );

  const canViewEmpTx =
    teamReviewScoped &&
    hasAnyPermission(
      PERMISSIONS.LEAVE_BALANCES_VIEW_TEAM_TRANSACTIONS,
      PERMISSIONS.LEAVE_BALANCES_VIEW_TEAM,
      ...(hrAdminScoped
        ? [
            PERMISSIONS.LEAVES_VIEW,
            PERMISSIONS.LEAVE_BALANCES_ALLOCATE,
            PERMISSIONS.LEAVE_BALANCES_ADJUST,
            PERMISSIONS.LEAVE_BALANCES_CARRY_FORWARD,
            PERMISSIONS.LEAVE_REQUESTS_VIEW,
          ]
        : []),
    );

  return { canViewEmpBal, canViewEmpTx };
}

export interface HrLeavesDecisionPermissionsInput {
  teamReviewScoped: boolean;
  hrAdminScoped: boolean;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (...permissions: string[]) => boolean;
}

export interface HrLeavesDecisionPermissionsResult {
  canApprove: boolean;
  canReject: boolean;
}

/**
 * Mirrors backend LeavesController + LeavesService authorization for approving and rejecting leaves:
 * Managers require granular team action permissions; Global HR may also use legacy HR override keys.
 */
export function evaluateHrLeavesDecisionPermissions({
  teamReviewScoped,
  hrAdminScoped,
  hasPermission,
  hasAnyPermission,
}: HrLeavesDecisionPermissionsInput): HrLeavesDecisionPermissionsResult {
  const hasHrOverride =
    hrAdminScoped &&
    hasAnyPermission(
      PERMISSIONS.LEAVES_APPROVE,
      PERMISSIONS.LEAVE_REQUESTS_EDIT,
      PERMISSIONS.LEAVES_EDIT,
    );

  return {
    canApprove:
      (teamReviewScoped && hasPermission(PERMISSIONS.LEAVE_REQUESTS_APPROVE)) ||
      hasHrOverride,
    canReject:
      (teamReviewScoped && hasPermission(PERMISSIONS.LEAVE_REQUESTS_REJECT)) ||
      hasHrOverride,
  };
}

export type EmployeeLookupPurpose =
  | "directory"
  | "linking"
  | "attendance"
  | "leaves"
  | "payroll"
  | "sales_hierarchy";

export type EmployeeLookupCacheScope = "org" | "team";

/**
 * Mirrors backend `EmployeesService.lookupForActor` team vs organization scoping
 * so `/employees/lookup` cache keys never mix manager-scoped and org-wide lists.
 */
export function resolveEmployeeLookupScope(params: {
  purpose: EmployeeLookupPurpose;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (...permissions: string[]) => boolean;
}): EmployeeLookupCacheScope {
  const { purpose, hasAnyPermission } = params;
  if (purpose === "leaves") {
    const hasOrgLeavePerm = hasAnyPermission(
      PERMISSIONS.EMPLOYEES_VIEW,
      PERMISSIONS.LEAVE_BALANCES_VIEW_TEAM,
      PERMISSIONS.LEAVE_BALANCES_ALLOCATE,
      PERMISSIONS.LEAVE_BALANCES_ADJUST,
      PERMISSIONS.LEAVE_REQUESTS_VIEW,
      PERMISSIONS.LEAVES_VIEW,
      PERMISSIONS.COMP_OFF_VIEW,
      PERMISSIONS.LEAVE_CALENDAR_VIEW_ORGANIZATION,
    );
    return hasOrgLeavePerm ? "org" : "team";
  }
  if (purpose === "attendance") {
    const hasOrgAttPerm = hasAnyPermission(
      PERMISSIONS.EMPLOYEES_VIEW,
      PERMISSIONS.ATTENDANCE_VIEW,
      PERMISSIONS.ATTENDANCE_EDIT,
    );
    return hasOrgAttPerm ? "org" : "team";
  }
  if (purpose === "sales_hierarchy") {
    return "team";
  }
  return "org";
}

/**
 * Deterministic short digest of sorted permissions (FNV-1a 32-bit) so auth/scope
 * comparisons catch arbitrary permission changes without embedding raw permission
 * arrays in query keys.
 */
export function hashPermissionsDeterministically(
  permissions: readonly string[],
): string {
  const sorted = [...new Set(permissions)].sort();
  let hash = 0x811c9dc5;
  for (const perm of sorted) {
    for (let i = 0; i < perm.length; i++) {
      hash ^= perm.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    hash ^= 0x7c;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Derives a compact, deterministic CRM data-scope discriminator for CRM TanStack Query keys.
 * Captures Super Admin / Admin / Sales Head / Sales Manager / Sales Executive / custom CRM role
 * and effective CRM permission visibility without storing full permission arrays in keys.
 */
export function resolveCrmCacheScopeKey(params: {
  isAuthenticated: boolean;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  roleKeys: readonly string[];
  permissions: readonly string[];
}): string {
  if (!params.isAuthenticated) return "anon";
  if (params.isSuperAdmin || params.permissions.includes("*")) return "sa";
  if (params.isAdmin) return "admin";

  const normalizedRoles = new Set(
    params.roleKeys.map((k) => k.trim().toLowerCase()).filter(Boolean),
  );
  const scopeTier =
    normalizedRoles.has("sales-head") || normalizedRoles.has("sales_head")
      ? "dept"
      : normalizedRoles.has("sales-manager") ||
          normalizedRoles.has("sales_manager")
        ? "team"
        : normalizedRoles.has("sales-executive") ||
            normalizedRoles.has("sales_executive")
          ? "self"
          : "custom";

  const crmPerms = params.permissions.filter(
    (perm) =>
      CRM_EXACT_PERMISSIONS.has(perm) ||
      CRM_PERMISSION_PREFIXES.some((prefix) => perm.startsWith(prefix)) ||
      perm === PERMISSIONS.REPORTS_VIEW ||
      perm === PERMISSIONS.REPORTS_EXPORT ||
      perm === PERMISSIONS.AUDIT_LOGS_VIEW,
  );
  return `${scopeTier}:${hashPermissionsDeterministically(crmPerms)}`;
}

/**
 * Compact visibility discriminator for CRM Product catalog / quotation pricing projections
 * (`cost`, `margin`, `floor_price`, `pricing.manage`).
 */
export function resolveProductPricingScopeKey(params: {
  isSuperAdmin: boolean;
  hasPermission: (permission: string) => boolean;
}): string {
  if (params.isSuperAdmin) return "sa";
  const c = params.hasPermission(PERMISSIONS.PRODUCTS_COST_VIEW) ? 1 : 0;
  const m = params.hasPermission(PERMISSIONS.PRODUCTS_MARGIN_VIEW) ? 1 : 0;
  const f = params.hasPermission(PERMISSIONS.PRODUCTS_FLOOR_PRICE_VIEW) ? 1 : 0;
  const p = params.hasPermission(PERMISSIONS.PRODUCTS_PRICING_MANAGE) ? 1 : 0;
  return `p:${c}${m}${f}${p}`;
}

/**
 * Legacy binary workspace union kept temporarily so Phase 2C UI consumers
 * (`AppSidebar`, `HomePage`) continue compiling while `useWorkspace` supports
 * all four `WorkspaceId` values.
 */
export type HrmsWorkspace = "hr" | "ess";

export const WORKSPACE_ORDER: readonly WorkspaceId[] = [
  "hr",
  "manager",
  "ess",
  "crm",
] as const;

export const UNAMBIGUOUS_HR_ADMIN_CAPABILITY_PERMISSIONS = [
  PERMISSIONS.EMPLOYEES_CREATE,
  PERMISSIONS.EMPLOYEES_EDIT,
  PERMISSIONS.EMPLOYEES_DELETE,
  PERMISSIONS.USERS_VIEW,
  PERMISSIONS.WORK_SCHEDULES_VIEW,
  PERMISSIONS.SALARY_STRUCTURES_VIEW,
  PERMISSIONS.SALARY_COMPONENTS_VIEW,
  PERMISSIONS.EMPLOYEE_SALARIES_VIEW,
  PERMISSIONS.PAYROLL_VIEW,
  PERMISSIONS.PAYROLL_SETTINGS_VIEW,
  PERMISSIONS.PAYROLL_CALCULATIONS_VIEW,
  PERMISSIONS.PAYROLL_REPORTS_VIEW,
  PERMISSIONS.LEAVE_BALANCES_ALLOCATE,
  PERMISSIONS.LEAVE_BALANCES_ADJUST,
  PERMISSIONS.LEAVE_BALANCES_CARRY_FORWARD,
  PERMISSIONS.LEAVE_CALENDAR_VIEW_ORGANIZATION,
  PERMISSIONS.LEAVE_TYPES_CREATE,
  PERMISSIONS.LEAVE_TYPES_EDIT,
  PERMISSIONS.LEAVE_TYPES_DELETE,
  PERMISSIONS.HOLIDAYS_CREATE,
  PERMISSIONS.HOLIDAYS_EDIT,
  PERMISSIONS.HOLIDAYS_DELETE,
  PERMISSIONS.COMP_OFF_CONFIG_VIEW,
  PERMISSIONS.COMP_OFF_CONFIG_EDIT,
  PERMISSIONS.DEPARTMENTS_CREATE,
  PERMISSIONS.ONBOARDING_APPROVE,
  PERMISSIONS.EXPENSES_VIEW,
  PERMISSIONS.EXPENSES_HR_APPROVE,
  PERMISSIONS.EXPENSES_REIMBURSE,
] as const;

export const HR_ADMIN_CAPABILITY_PERMISSIONS = [
  PERMISSIONS.EMPLOYEES_VIEW,
  ...UNAMBIGUOUS_HR_ADMIN_CAPABILITY_PERMISSIONS,
] as const;

export const HR_ADMIN_ROLE_KEYS: ReadonlySet<string> = new Set([
  "admin",
  "hr",
  "hr-manager",
  "hr-executive",
  "hr_manager",
  "hr_executive",
]);

/**
 * Explicit HRMS people-manager team & approval permissions.
 *
 * Intentionally excludes:
 * - CRM `sales-manager` role/permissions (Sales scope != HRMS team manager)
 * - Generic role names (`"manager"`)
 * - Standalone `attendance.approve` (also granted to HR attendance admins without team scope)
 * - HR administration permissions (`employees.view`, `salary.*`, etc.)
 */
export const MANAGER_CAPABILITY_PERMISSIONS = [
  PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
  PERMISSIONS.LEAVE_REQUESTS_APPROVE,
  PERMISSIONS.LEAVE_REQUESTS_REJECT,
  PERMISSIONS.LEAVE_REQUESTS_VIEW_TEAM,
  PERMISSIONS.LEAVE_BALANCES_VIEW_TEAM,
  PERMISSIONS.LEAVE_BALANCES_VIEW_TEAM_TRANSACTIONS,
  PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM,
  PERMISSIONS.COMP_OFF_VIEW_TEAM,
  PERMISSIONS.COMP_OFF_REVIEW,
  PERMISSIONS.EXPENSES_MANAGER_APPROVE,
] as const;

export const ESS_CAPABILITY_PERMISSIONS = [
  PERMISSIONS.ATTENDANCE_CREATE,
  PERMISSIONS.LEAVE_REQUESTS_APPLY,
  PERMISSIONS.LEAVE_REQUESTS_VIEW_OWN,
  PERMISSIONS.LEAVE_REQUESTS_CANCEL_OWN,
  PERMISSIONS.LEAVE_BALANCES_VIEW_OWN,
  PERMISSIONS.LEAVE_BALANCES_VIEW_OWN_TRANSACTIONS,
  PERMISSIONS.LEAVE_CALENDAR_VIEW_OWN,
  PERMISSIONS.COMP_OFF_CLAIM,
  PERMISSIONS.COMP_OFF_VIEW_OWN,
  PERMISSIONS.EXPENSES_VIEW_OWN,
  PERMISSIONS.PAYSLIPS_VIEW_OWN,
  PERMISSIONS.PAYROLL_HISTORY_VIEW_OWN,
] as const;

const CRM_PERMISSION_PREFIXES = [
  "leads.",
  "contacts.",
  "companies.",
  "deals.",
  "tasks.",
  "activities.",
  "products.",
  "quotations.",
  "sales_orders.",
  "sales.",
] as const;

const CRM_EXACT_PERMISSIONS: ReadonlySet<string> = new Set<string>([]);

export function hasAnyCrmCapabilityPermission(
  permissions: readonly string[],
): boolean {
  if (permissions.includes("*")) {
    return true;
  }
  return permissions.some(
    (perm) =>
      CRM_EXACT_PERMISSIONS.has(perm) ||
      CRM_PERMISSION_PREFIXES.some((prefix) => perm.startsWith(prefix)),
  );
}

export interface AuthCapabilityInput {
  isAuthenticated: boolean;
  isSuperAdmin: boolean;
  hasHrmsAccess: boolean;
  hasCrmAccess: boolean;
  permissions: readonly string[];
  roleKeys?: readonly string[];
}

export interface AuthCapabilityResult {
  hasHrAdminPermissions: boolean;
  hasManagerPermissions: boolean;
  hasAttendanceApprovalCapability?: boolean;
  hasEssPermissions: boolean;
  hasCrmPermissions: boolean;
  hasHrCapability: boolean;
  hasManagerCapability: boolean;
  hasEssCapability: boolean;
  hasCrmCapability: boolean;
}

/**
 * Pure permission-driven evaluator for orthogonal application capabilities.
 * Never infers HRMS Manager capability from CRM roles (e.g. `sales-manager`)
 * and never suppresses CRM capability when HR capability is present.
 */
export function evaluateCapabilities({
  isAuthenticated,
  isSuperAdmin,
  hasHrmsAccess,
  hasCrmAccess,
  permissions,
  roleKeys,
}: AuthCapabilityInput): AuthCapabilityResult {
  if (!isAuthenticated) {
    return {
      hasHrAdminPermissions: false,
      hasManagerPermissions: false,
      hasEssPermissions: false,
      hasCrmPermissions: false,
      hasHrCapability: false,
      hasManagerCapability: false,
      hasEssCapability: false,
      hasCrmCapability: false,
    };
  }

  const permSet = new Set(permissions);
  const isWildcard = isSuperAdmin || permSet.has("*");
  const normalizedRoleKeys = (roleKeys ?? [])
    .map((key) => key.trim().toLowerCase())
    .filter(Boolean);
  const hasHrAdminRole = normalizedRoleKeys.some((key) =>
    HR_ADMIN_ROLE_KEYS.has(key),
  );

  // Scoped `employees.view` / `employees.transfer` held alongside CRM access
  // (e.g. Business Head) must NOT unlock HR Administration capabilities.
  const hasHrAdminPermissions = Boolean(
    hasHrmsAccess &&
      (isWildcard ||
        hasHrAdminRole ||
        UNAMBIGUOUS_HR_ADMIN_CAPABILITY_PERMISSIONS.some((perm) =>
          permSet.has(perm),
        ) ||
        permissions.some((perm) => perm.startsWith("recruitment.")) ||
        (!hasCrmAccess && permSet.has(PERMISSIONS.EMPLOYEES_VIEW))),
  );

  const hasManagerPermissions = Boolean(
    !isSuperAdmin &&
      hasHrmsAccess &&
      MANAGER_CAPABILITY_PERMISSIONS.some((perm) => permSet.has(perm)),
  );

  const hasAttendanceApprovalCapability = Boolean(
    !isSuperAdmin && hasHrmsAccess && permSet.has(PERMISSIONS.ATTENDANCE_APPROVE),
  );

  const hasEssPermissions = Boolean(
    !isSuperAdmin &&
      hasHrmsAccess &&
      ESS_CAPABILITY_PERMISSIONS.some((perm) => permSet.has(perm)),
  );

  const hasCrmPermissions = Boolean(
    hasCrmAccess && (isWildcard || hasAnyCrmCapabilityPermission(permissions)),
  );

  return {
    hasHrAdminPermissions,
    hasManagerPermissions,
    hasAttendanceApprovalCapability,
    hasEssPermissions,
    hasCrmPermissions,
    hasHrCapability: Boolean(!isSuperAdmin && hasHrAdminPermissions),
    hasManagerCapability: hasManagerPermissions,
    hasEssCapability: hasEssPermissions,
    hasCrmCapability: Boolean(isSuperAdmin || hasCrmPermissions),
  };
}

export interface WorkspaceCapabilityInput {
  isAuthenticated: boolean;
  isSuperAdmin: boolean;
  hasHrmsAccess: boolean;
  hasCrmAccess: boolean;
  isHrmsRestricted: boolean;
  hasHrCapability: boolean;
  hasManagerCapability: boolean;
  hasAttendanceApprovalCapability?: boolean;
  hasEssCapability: boolean;
  hasLinkedEmployeeProfile: boolean;
  hasDirectReports?: boolean;
  hasCrmPermissions?: boolean;
}

export interface WorkspaceEligibilityModel {
  availableWorkspaces: WorkspaceId[];
  canAccessHr: boolean;
  canAccessManager: boolean;
  canAccessEss: boolean;
  canAccessCrm: boolean;
  hasMultipleWorkspaces: boolean;
  defaultWorkspace: WorkspaceId | null;
  isUnifiedAdminMode: boolean;
}

/**
 * Pure deterministic workspace availability evaluator across all four independent
 * workspaces (`hr`, `manager`, `ess`, `crm`).
 *
 * Rules:
 * - Super Admin retains existing unified governance mode (`isUnifiedAdminMode: true`,
 *   excluded from workspace selector/switcher).
 * - Workspaces are evaluated independently; holding HR or Manager never suppresses CRM,
 *   and holding CRM never suppresses HR, Manager, or ESS.
 * - ESS requires active linked employee eligibility (`hasLinkedEmployeeProfile` and
 *   `!isHrmsRestricted`) in addition to `hasHrmsAccess` and `hasEssCapability`.
 * - Manager workspace availability requires `hasHrmsAccess`, `!isHrmsRestricted`,
 *   `hasManagerCapability`, `hasLinkedEmployeeProfile`, and `hasDirectReports === true`
 *   so HR leave approval permissions alone never expose My Team without direct reports.
 */
export function resolveAvailableWorkspaces({
  isAuthenticated,
  isSuperAdmin,
  hasHrmsAccess,
  hasCrmAccess,
  isHrmsRestricted,
  hasHrCapability,
  hasManagerCapability,
  hasAttendanceApprovalCapability = false,
  hasEssCapability,
  hasLinkedEmployeeProfile,
  hasDirectReports = false,
  hasCrmPermissions = true,
}: WorkspaceCapabilityInput): WorkspaceEligibilityModel {
  if (!isAuthenticated) {
    return {
      availableWorkspaces: [],
      canAccessHr: false,
      canAccessManager: false,
      canAccessEss: false,
      canAccessCrm: false,
      hasMultipleWorkspaces: false,
      defaultWorkspace: null,
      isUnifiedAdminMode: false,
    };
  }

  if (isSuperAdmin) {
    return {
      availableWorkspaces: [],
      canAccessHr: false,
      canAccessManager: false,
      canAccessEss: false,
      canAccessCrm: false,
      hasMultipleWorkspaces: false,
      defaultWorkspace: null,
      isUnifiedAdminMode: true,
    };
  }

  const canAccessHr = Boolean(
    hasHrmsAccess && !isHrmsRestricted && hasHrCapability,
  );
  const canAccessManager = Boolean(
    hasHrmsAccess &&
      !isHrmsRestricted &&
      (hasManagerCapability || hasAttendanceApprovalCapability) &&
      hasLinkedEmployeeProfile &&
      hasDirectReports,
  );
  const canAccessEss = Boolean(
    hasHrmsAccess &&
      !isHrmsRestricted &&
      hasEssCapability &&
      hasLinkedEmployeeProfile,
  );
  const canAccessCrm = Boolean(hasCrmAccess && hasCrmPermissions);

  const eligibilityMap: Record<WorkspaceId, boolean> = {
    hr: canAccessHr,
    manager: canAccessManager,
    ess: canAccessEss,
    crm: canAccessCrm,
  };

  const availableWorkspaces = WORKSPACE_ORDER.filter((id) => eligibilityMap[id]);
  const hasMultipleWorkspaces = availableWorkspaces.length > 1;
  const defaultWorkspace: WorkspaceId | null = availableWorkspaces[0] ?? null;

  return {
    availableWorkspaces,
    canAccessHr,
    canAccessManager,
    canAccessEss,
    canAccessCrm,
    hasMultipleWorkspaces,
    defaultWorkspace,
    isUnifiedAdminMode: false,
  };
}

const CRM_LANDING_ROUTES: ReadonlyArray<{
  route: string;
  permissions: readonly string[];
}> = [
  { route: "/crm/leads", permissions: [PERMISSIONS.LEADS_VIEW] },
  { route: "/crm/deals", permissions: [PERMISSIONS.DEALS_VIEW] },
  { route: "/crm/contacts", permissions: [PERMISSIONS.CONTACTS_VIEW] },
  { route: "/crm/companies", permissions: [PERMISSIONS.COMPANIES_VIEW] },
  {
    route: "/crm/tasks",
    permissions: [PERMISSIONS.TASKS_VIEW],
  },
  { route: "/crm/activities", permissions: [PERMISSIONS.ACTIVITIES_VIEW] },
  {
    route: "/crm/products",
    permissions: [PERMISSIONS.PRODUCTS_VIEW],
  },
  {
    route: "/crm/quotations",
    permissions: [PERMISSIONS.QUOTATIONS_VIEW],
  },
  {
    route: "/crm/sales-orders",
    permissions: [PERMISSIONS.SALES_ORDERS_VIEW],
  },
  {
    route: "/crm/reports",
    permissions: [
      PERMISSIONS.CRM_REPORTS_VIEW,
      PERMISSIONS.SALES_REPORTS_VIEW,
      PERMISSIONS.SALES_PERFORMANCE_VIEW,
      PERMISSIONS.REPORTS_VIEW,
    ],
  },
];

export interface PendingWorkspaceNavigation {
  targetWorkspace: WorkspaceId;
  sourcePathname: string;
  targetPathname: string;
  startedAt: number;
}

export const PENDING_WORKSPACE_NAV_TTL_MS = 3000;

/**
 * Returns true strictly while an explicit WorkspaceSwitcher transition is still
 * sitting on the previous route awaiting Next.js App Router commit.
 * Automatically expires on pathname change, workspace mismatch, or TTL timeout
 * so failed or abandoned navigations never leave the guard stuck.
 */
export function isPendingWorkspaceNavigationActive(
  pending: PendingWorkspaceNavigation | null | undefined,
  pathname: string,
  effectiveWorkspace: WorkspaceId,
  now = Date.now(),
): boolean {
  if (!pending) {
    return false;
  }
  if (pending.targetWorkspace !== effectiveWorkspace) {
    return false;
  }
  if (now - pending.startedAt > PENDING_WORKSPACE_NAV_TTL_MS) {
    return false;
  }
  if (pathname !== pending.sourcePathname) {
    return false;
  }
  if (pending.sourcePathname === pending.targetPathname) {
    return false;
  }
  return true;
}

export interface DeepLinkWorkspaceSyncInput {
  pathname: string;
  isResolvingWorkspace: boolean;
  canSwitchWorkspace: boolean;
  effectiveWorkspace: WorkspaceId;
  canAccessHrWorkspace: boolean;
  canAccessManagerWorkspace: boolean;
  canAccessEssWorkspace: boolean;
  canAccessCrmWorkspace: boolean;
  hrOnlyPrefixes: readonly string[];
  essOnlyPrefixes: readonly string[];
  pendingWorkspaceNavigation?: PendingWorkspaceNavigation | null;
  now?: number;
}

/**
 * Pure deep-link target workspace resolver used by RoutePermissionGuard to both
 * gate pre-sync child rendering and drive `switchWorkspace(target)`.
 */
export function resolveDeepLinkTargetWorkspace({
  pathname,
  isResolvingWorkspace,
  canSwitchWorkspace,
  effectiveWorkspace,
  canAccessHrWorkspace,
  canAccessManagerWorkspace,
  canAccessEssWorkspace,
  canAccessCrmWorkspace,
  hrOnlyPrefixes,
  essOnlyPrefixes,
  pendingWorkspaceNavigation = null,
  now,
}: DeepLinkWorkspaceSyncInput): WorkspaceId | null {
  if (isResolvingWorkspace || !canSwitchWorkspace) {
    return null;
  }

  if (
    isPendingWorkspaceNavigationActive(
      pendingWorkspaceNavigation,
      pathname,
      effectiveWorkspace,
      now,
    )
  ) {
    return null;
  }

  const matches = (prefixes: readonly string[]) =>
    prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (
    matches(hrOnlyPrefixes) &&
    canAccessHrWorkspace &&
    effectiveWorkspace !== "hr"
  ) {
    return "hr";
  }

  if (matches(["/hr/leaves"])) {
    const managerCanStayHere =
      canAccessManagerWorkspace && effectiveWorkspace === "manager";
    const hrCanStayHere =
      canAccessHrWorkspace && effectiveWorkspace === "hr";
    if (!managerCanStayHere && !hrCanStayHere) {
      if (canAccessHrWorkspace) return "hr";
      if (canAccessManagerWorkspace) return "manager";
    }
  }

  if (
    matches(essOnlyPrefixes) &&
    canAccessEssWorkspace &&
    effectiveWorkspace !== "ess"
  ) {
    return "ess";
  }

  if (
    matches(["/crm"]) &&
    canAccessCrmWorkspace &&
    effectiveWorkspace !== "crm"
  ) {
    return "crm";
  }

  return null;
}

/**
 * Resolves the safe landing route when entering or switching to a workspace.
 * Preserves existing routes without creating a new `/manager` route tree in Phase 2B.
 */
export function resolveWorkspaceLandingRoute(
  workspace: WorkspaceId,
  permissions: readonly string[] = [],
): string {
  if (workspace === "crm") {
    if (permissions.includes("*")) {
      return "/crm/leads";
    }
    const permSet = new Set(permissions);
    const match = CRM_LANDING_ROUTES.find((entry) =>
      entry.permissions.some((perm) => permSet.has(perm)),
    );
    return match?.route ?? "/";
  }

  return "/";
}

/**
 * Resolves the safe CRM root breadcrumb href from the caller's permissions.
 * Never links to nonexistent `/crm`; returns `null` when no CRM landing route
 * is permitted so the segment renders as non-clickable text.
 */
export function resolveCrmBreadcrumbHref(
  permissions: readonly string[],
  isSuperAdmin = false,
): string | null {
  const candidate = resolveWorkspaceLandingRoute(
    "crm",
    isSuperAdmin ? ["*"] : permissions,
  );
  return candidate.startsWith("/crm/") ? candidate : null;
}

export interface WorkspaceSwitchPlan {
  targetRoute: string;
  needsNavigation: boolean;
}

/**
 * Resolves the target landing route and whether an outgoing App Router
 * transition is needed when switching workspaces from the current pathname.
 */
export function resolveWorkspaceSwitchPlan(
  workspace: WorkspaceId,
  pathname: string,
  permissions: readonly string[] = [],
): WorkspaceSwitchPlan {
  const targetRoute = resolveWorkspaceLandingRoute(workspace, permissions);
  const needsNavigation =
    workspace === "crm"
      ? !pathname.startsWith("/crm")
      : pathname !== targetRoute;
  return { targetRoute, needsNavigation };
}

export interface WorkspaceEligibilityInput {
  isAuthenticated: boolean;
  userId?: string | null;
  isSuperAdmin: boolean;
  isHrAdmin: boolean;
  hasHrCapability?: boolean;
  isManager?: boolean;
  hasManagerCapability?: boolean;
  hasAttendanceApprovalCapability?: boolean;
  isEmployee: boolean;
  hasEssCapability?: boolean;
  hasHrmsAccess: boolean;
  hasCrmAccess: boolean;
  hasCrmPermissions?: boolean;
  isHrmsRestricted: boolean;
  isCheckingHrmsEligibility?: boolean;
  canViewMyProfile: boolean;
  hasDirectReports?: boolean;
  isCheckingProfile?: boolean;
  activeWorkspace: WorkspaceId | null;
  workspaceUserId?: string | null;
}

export interface WorkspaceState {
  effectiveWorkspace: WorkspaceId;
  defaultWorkspace: WorkspaceId;
  canAccessHrWorkspace: boolean;
  canAccessManagerWorkspace: boolean;
  canAccessEssWorkspace: boolean;
  canAccessCrmWorkspace: boolean;
  availableWorkspaces: WorkspaceId[];
  isUnifiedAdminMode: boolean;
  canSwitchWorkspace: boolean;
  requiresWorkspaceSelection: boolean;
  isWorkspaceVisible: boolean;
}

/**
 * Pure evaluator determining which workspaces the current user can access,
 * whether post-login selection is required, and which workspace is active.
 *
 * Restored/persisted selections are strictly validated against
 * `availableWorkspaces` and `userId` so stale, malformed, cross-user, or
 * revoked workspace selections never leak into active state.
 */
export function evaluateWorkspaceState({
  isAuthenticated,
  userId = null,
  isSuperAdmin,
  isHrAdmin,
  hasHrCapability,
  isManager = false,
  hasManagerCapability,
  hasAttendanceApprovalCapability = false,
  isEmployee,
  hasEssCapability,
  hasHrmsAccess,
  hasCrmAccess,
  hasCrmPermissions = true,
  isHrmsRestricted,
  isCheckingHrmsEligibility = false,
  canViewMyProfile,
  hasDirectReports = false,
  isCheckingProfile = false,
  activeWorkspace,
  workspaceUserId = null,
}: WorkspaceEligibilityInput): WorkspaceState {
  if (!isAuthenticated || isSuperAdmin) {
    return {
      effectiveWorkspace: "hr",
      defaultWorkspace: "hr",
      canAccessHrWorkspace: false,
      canAccessManagerWorkspace: false,
      canAccessEssWorkspace: false,
      canAccessCrmWorkspace: false,
      availableWorkspaces: [],
      isUnifiedAdminMode: Boolean(isAuthenticated && isSuperAdmin),
      canSwitchWorkspace: false,
      requiresWorkspaceSelection: false,
      isWorkspaceVisible: false,
    };
  }

  const resolvedHrCap = hasHrCapability ?? isHrAdmin;
  const resolvedManagerCap = hasManagerCapability ?? isManager;
  const resolvedEssCap = hasEssCapability ?? isEmployee;

  const model = resolveAvailableWorkspaces({
    isAuthenticated,
    isSuperAdmin,
    hasHrmsAccess,
    hasCrmAccess,
    isHrmsRestricted,
    hasHrCapability: resolvedHrCap,
    hasManagerCapability: resolvedManagerCap,
    hasAttendanceApprovalCapability,
    hasEssCapability: resolvedEssCap,
    hasLinkedEmployeeProfile: canViewMyProfile,
    hasDirectReports,
    hasCrmPermissions,
  });

  const canAccessHrWorkspace = model.canAccessHr;
  const canAccessManagerWorkspace = model.canAccessManager;
  const canAccessEssWorkspace = model.canAccessEss;
  const canAccessCrmWorkspace = model.canAccessCrm;
  const availableWorkspaces = model.availableWorkspaces;

  const canSwitchWorkspace = availableWorkspaces.length > 1;
  const defaultWorkspace: WorkspaceId = model.defaultWorkspace ?? "hr";

  const selectionMatchesUser =
    activeWorkspace !== null &&
    isValidWorkspaceId(activeWorkspace) &&
    (workspaceUserId === null || userId === null || workspaceUserId === userId);

  const isValidStoredSelection = Boolean(
    selectionMatchesUser &&
      activeWorkspace !== null &&
      availableWorkspaces.includes(activeWorkspace),
  );

  const isPendingEssSelection = Boolean(
    selectionMatchesUser &&
      activeWorkspace === "ess" &&
      resolvedEssCap &&
      (isCheckingProfile || isCheckingHrmsEligibility),
  );

  const isPendingManagerSelection = Boolean(
    selectionMatchesUser &&
      activeWorkspace === "manager" &&
      hasHrmsAccess &&
      !isHrmsRestricted &&
      (resolvedManagerCap || hasAttendanceApprovalCapability) &&
      (isCheckingProfile || isCheckingHrmsEligibility),
  );

  const requiresWorkspaceSelection = Boolean(
    canSwitchWorkspace &&
      !isValidStoredSelection &&
      !isPendingEssSelection &&
      !isPendingManagerSelection,
  );

  let effectiveWorkspace: WorkspaceId = defaultWorkspace;

  if (isValidStoredSelection && activeWorkspace !== null) {
    effectiveWorkspace = activeWorkspace;
  } else if (isPendingEssSelection) {
    effectiveWorkspace = "ess";
  } else if (isPendingManagerSelection) {
    effectiveWorkspace = "manager";
  } else {
    effectiveWorkspace = defaultWorkspace;
  }

  const isWorkspaceVisible = Boolean(
    availableWorkspaces.length > 1 ||
      canAccessHrWorkspace ||
      canAccessManagerWorkspace ||
      canAccessEssWorkspace,
  );

  return {
    effectiveWorkspace,
    defaultWorkspace,
    canAccessHrWorkspace,
    canAccessManagerWorkspace,
    canAccessEssWorkspace,
    canAccessCrmWorkspace,
    availableWorkspaces,
    isUnifiedAdminMode: false,
    canSwitchWorkspace,
    requiresWorkspaceSelection,
    isWorkspaceVisible,
  };
}

export interface HeaderQuickSearchInput {
  isAuthenticated: boolean;
  isWorkspacePicker?: boolean;
  isSuperAdmin: boolean;
  isResolvingWorkspace?: boolean;
  requiresWorkspaceSelection?: boolean;
  effectiveWorkspace: WorkspaceId;
  canAccessHrWorkspace: boolean;
  canAccessCrmWorkspace: boolean;
  hasEmployeesViewPermission: boolean;
  hasCrmSearchPermission: boolean;
}

export interface HeaderQuickSearchState {
  visible: boolean;
  placeholder: string;
}

/**
 * Resolves workspace-scoped visibility for the header quick search bar.
 * Hides it in ESS, Manager, and workspace-picker routes where global quick search is unsupported.
 */
export function evaluateHeaderQuickSearch({
  isAuthenticated,
  isWorkspacePicker = false,
  isSuperAdmin,
  isResolvingWorkspace = false,
  requiresWorkspaceSelection = false,
  effectiveWorkspace,
  canAccessHrWorkspace,
  canAccessCrmWorkspace,
  hasEmployeesViewPermission,
  hasCrmSearchPermission,
}: HeaderQuickSearchInput): HeaderQuickSearchState {
  if (
    !isAuthenticated ||
    isWorkspacePicker ||
    isResolvingWorkspace ||
    requiresWorkspaceSelection
  ) {
    return { visible: false, placeholder: "" };
  }

  if (isSuperAdmin) {
    return { visible: true, placeholder: "Search leads, employees..." };
  }

  if (
    effectiveWorkspace === "crm" &&
    canAccessCrmWorkspace &&
    hasCrmSearchPermission
  ) {
    return { visible: true, placeholder: "Search leads, contacts, deals..." };
  }

  if (
    effectiveWorkspace === "hr" &&
    canAccessHrWorkspace &&
    hasEmployeesViewPermission
  ) {
    return { visible: true, placeholder: "Search employees..." };
  }

  return { visible: false, placeholder: "" };
}
