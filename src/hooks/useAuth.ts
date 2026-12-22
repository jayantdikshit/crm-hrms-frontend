"use client";

import { useCallback, useMemo } from "react";
import { useAuthStore } from "@/stores/authStore";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import {
  evaluateCapabilities,
  hasAnyCrmCapabilityPermission,
} from "@/lib/workspace/workspaceState";

const HR_ADMIN_ROLE_KEYS = new Set(["hr", "hr-manager", "hr-executive"]);

const ROLE_TITLE_PRECEDENCE: readonly string[] = [
  "super-admin",
  "admin",
  "business-head",
  "business_head",
  "sales-head",
  "sales_head",
  "hr-manager",
  "hr",
  "sales-manager",
  "sales_manager",
  "hr-executive",
  "sales-executive",
  "sales_executive",
];

export interface RoleSummaryLike {
  key?: string | null;
  name?: string | null;
}

/**
 * Evaluates whether an authenticated non-Super-Admin holds true HR Administration privileges.
 * Scoped `employees.view` / `employees.transfer` held alongside CRM access (e.g. Business Head)
 * does NOT classify a commercial sales leader as an HR Administrator.
 */
export function evaluateHasHrAdminPermissions(input: {
  isAuthenticated: boolean;
  hasHrmsAccess: boolean;
  hasCrmAccess: boolean;
  roleKeys: readonly string[];
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (...perms: string[]) => boolean;
}): boolean {
  if (!input.isAuthenticated || !input.hasHrmsAccess) {
    return false;
  }

  const normalizedRoleKeys = input.roleKeys.map((k) => k.toLowerCase());
  if (normalizedRoleKeys.some((k) => HR_ADMIN_ROLE_KEYS.has(k))) {
    return true;
  }

  if (
    input.hasAnyPermission(
      PERMISSIONS.EMPLOYEES_CREATE,
      PERMISSIONS.EMPLOYEES_EDIT,
      PERMISSIONS.EMPLOYEES_DELETE,
      PERMISSIONS.USERS_VIEW,
      PERMISSIONS.WORK_SCHEDULES_VIEW,
      PERMISSIONS.SALARY_STRUCTURES_VIEW,
      PERMISSIONS.SALARY_COMPONENTS_VIEW,
      PERMISSIONS.EMPLOYEE_SALARIES_VIEW,
      PERMISSIONS.PAYROLL_VIEW,
      PERMISSIONS.LEAVE_BALANCES_ALLOCATE,
      PERMISSIONS.LEAVE_TYPES_CREATE,
      PERMISSIONS.DEPARTMENTS_CREATE,
      PERMISSIONS.ONBOARDING_APPROVE,
      PERMISSIONS.ATTENDANCE_VIEW,
      PERMISSIONS.ATTENDANCE_APPROVE,
      PERMISSIONS.LEAVES_APPROVE,
      PERMISSIONS.LEAVE_REQUESTS_APPROVE,
      PERMISSIONS.EXPENSES_HR_APPROVE,
    )
  ) {
    return true;
  }

  return !input.hasCrmAccess && input.hasPermission(PERMISSIONS.EMPLOYEES_VIEW);
}

/**
 * Resolves the highest-precedence display title from the user's active roles
 * so dual-role staff (e.g., Employee + Business Head) display their leadership role first.
 */
export function resolvePrimaryRoleName(
  roles: readonly RoleSummaryLike[] | undefined | null,
): string | null {
  if (!roles || roles.length === 0) return null;

  for (const key of ROLE_TITLE_PRECEDENCE) {
    const matched = roles.find(
      (r) => (r.key ?? "").trim().toLowerCase() === key && r.name,
    );
    if (matched?.name) return matched.name;
  }

  const nonDefaultRole = roles.find(
    (r) => (r.key ?? "").trim().toLowerCase() !== "employee" && r.name,
  );
  if (nonDefaultRole?.name) return nonDefaultRole.name;

  return roles[0]?.name || null;
}

/**
 * useAuth – Central RBAC hook driven strictly by backend /auth/me roles,
 * effective permission keys, and module access summary.
 */
export function useAuth() {
  const user = useAuthStore((s) => s.user);
  const permissions = useAuthStore((s) => s.permissions);
  const access = useAuthStore((s) => s.access);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isLoading = useAuthStore((s) => s.isLoading);
  const error = useAuthStore((s) => s.error);
  const login = useAuthStore((s) => s.login);
  const acceptInvite = useAuthStore((s) => s.acceptInvite);
  const logout = useAuthStore((s) => s.logout);
  const loadUser = useAuthStore((s) => s.loadUser);
  const clearError = useAuthStore((s) => s.clearError);

  const permList = useMemo(
    () => (Array.isArray(permissions) ? permissions : []),
    [permissions],
  );

  const roleKeys = useMemo(
    () => user?.roles?.map((r) => r.key) || [],
    [user?.roles],
  );

  const isSuperAdmin = Boolean(
    isAuthenticated &&
    (user?.isSuperAdmin ||
      roleKeys.includes("super-admin") ||
      permList.includes("*")),
  );

  const isAdmin = Boolean(
    isAuthenticated && (user?.isAdmin || roleKeys.includes("admin")),
  );

  const hasCrmAccess = Boolean(
    isAuthenticated && (isSuperAdmin || access?.hasCrmAccess),
  );

  const hasHrmsAccess = Boolean(
    isAuthenticated && (isSuperAdmin || access?.hasHrmsAccess),
  );

  const defaultRoute = isAuthenticated ? (access?.defaultRoute ?? null) : null;

  const hasPermission = useCallback(
    (permission: string): boolean => {
      if (!isAuthenticated || !permission) return false;
      if (isSuperAdmin || permList.includes("*")) return true;
      return permList.includes(permission);
    },
    [isAuthenticated, isSuperAdmin, permList],
  );

  const hasAllPermissions = useCallback(
    (...perms: string[]): boolean =>
      perms.length > 0 && perms.every((p) => hasPermission(p)),
    [hasPermission],
  );

  const hasAnyPermission = useCallback(
    (...perms: string[]): boolean =>
      perms.length > 0 && perms.some((p) => hasPermission(p)),
    [hasPermission],
  );

  const capabilities = useMemo(
    () =>
      evaluateCapabilities({
        isAuthenticated,
        isSuperAdmin,
        hasHrmsAccess,
        hasCrmAccess,
        permissions: permList,
        roleKeys,
      }),
    [
      isAuthenticated,
      isSuperAdmin,
      hasHrmsAccess,
      hasCrmAccess,
      permList,
      roleKeys,
    ],
  );

  const hasHrAdminPermissions = capabilities.hasHrAdminPermissions;

  // Orthogonal HR capability: derived from HRMS administration permissions and
  // access.hasHrmsAccess without excluding users who also hold CRM access.
  const isHR = capabilities.hasHrCapability;

  const isHrAdmin = Boolean(
    isAuthenticated && (isSuperAdmin || hasHrAdminPermissions),
  );

  // Sales classification requires sales role or sales/pipeline permissions (not merely any CRM access)
  const isBusinessHead = Boolean(
    isAuthenticated &&
      !isSuperAdmin &&
      (roleKeys.includes("business-head") || roleKeys.includes("business_head")),
  );
  const hasSalesRole = roleKeys.some((k) =>
    [
      "business-head",
      "business_head",
      "sales-executive",
      "sales-lead",
      "sales-manager",
      "sales-head",
    ].includes(k),
  );
  const hasSalesPermissions = hasAnyPermission(
    PERMISSIONS.LEADS_VIEW,
    PERMISSIONS.DEALS_VIEW,
    PERMISSIONS.QUOTATIONS_VIEW,
    PERMISSIONS.SALES_REPORTS_VIEW,
    PERMISSIONS.SALES_PERFORMANCE_VIEW,
    PERMISSIONS.SALES_TARGETS_VIEW,
  );
  const isSales = Boolean(
    isAuthenticated &&
    !isSuperAdmin &&
    hasCrmAccess &&
    (hasSalesRole || hasSalesPermissions),
  );

  // Explicit HRMS Manager capability (team-management / approval permissions only;
  // never inferred from sales-manager, generic role names, or standalone attendance.approve).
  const isManager = capabilities.hasManagerCapability;

  const hasCrmPermissions = useMemo(
    () =>
      Boolean(
        isAuthenticated &&
        (isSuperAdmin || hasAnyCrmCapabilityPermission(permList)),
      ),
    [isAuthenticated, isSuperAdmin, permList],
  );

  // Employee self-service capability based on true ESS permissions (not admin-shared attendance.view / holidays.view)
  const hasEssPermissions =
    capabilities.hasEssPermissions &&
    hasAnyPermission(
      PERMISSIONS.ATTENDANCE_CREATE,
      PERMISSIONS.LEAVE_REQUESTS_APPLY,
      PERMISSIONS.LEAVE_REQUESTS_VIEW_OWN,
      PERMISSIONS.LEAVE_REQUESTS_CANCEL_OWN,
      PERMISSIONS.LEAVE_BALANCES_VIEW_OWN,
      PERMISSIONS.LEAVE_CALENDAR_VIEW_OWN,
      PERMISSIONS.COMP_OFF_CLAIM,
      PERMISSIONS.COMP_OFF_VIEW_OWN,
      PERMISSIONS.EXPENSES_VIEW_OWN,
      PERMISSIONS.PAYSLIPS_VIEW_OWN,
      PERMISSIONS.PAYROLL_HISTORY_VIEW_OWN,
    );
  const isEmployee = Boolean(
    isAuthenticated && !isSuperAdmin && hasHrmsAccess && hasEssPermissions,
  );

  const roleTitle =
    user?.roleTitle ||
    (isSuperAdmin
      ? "Super Admin"
      : isAdmin
        ? "Admin"
        : resolvePrimaryRoleName(user?.roles) || "No Role Assigned");

  return {
    user,
    permissions: permList,
    access,
    hasCrmAccess,
    hasHrmsAccess,
    hasHrCapability: capabilities.hasHrCapability,
    hasManagerCapability: capabilities.hasManagerCapability,
    hasAttendanceApprovalCapability: capabilities.hasAttendanceApprovalCapability,
    hasEssCapability: isEmployee,
    hasCrmCapability: capabilities.hasCrmCapability,
    hasCrmPermissions,
    defaultRoute,
    isAuthenticated,
    isLoading,
    isSuperAdmin,
    isAdmin,
    isHR,
    isHrAdmin,
    isManager,
    isSales,
    isBusinessHead,
    isEmployee,
    roleTitle,
    error,
    login,
    acceptInvite,
    logout,
    loadUser,
    clearError,
    hasPermission,
    hasAllPermissions,
    hasAnyPermission,
  };
}
