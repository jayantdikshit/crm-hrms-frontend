"use client";

import { useCallback, useMemo } from "react";
import { useAuthStore } from "@/stores/authStore";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import {
  evaluateCapabilities,
  HR_ADMIN_CAPABILITY_PERMISSIONS,
} from "@/lib/workspace/workspaceState";

const RECRUITMENT_PERMISSION_KEYS = Object.values(PERMISSIONS).filter((perm) =>
  perm.startsWith("recruitment."),
);

const SALES_ROLE_KEYS = new Set([
  "business-head",
  "business_head",
  "sales-executive",
  "sales_executive",
  "sales-lead",
  "sales_lead",
  "sales-manager",
  "sales_manager",
  "sales-head",
  "sales_head",
]);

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

  const matchedHrPermissions = [
    ...HR_ADMIN_CAPABILITY_PERMISSIONS,
    ...RECRUITMENT_PERMISSION_KEYS,
  ].filter((perm) => input.hasPermission(perm));

  return evaluateCapabilities({
    isAuthenticated: input.isAuthenticated,
    isSuperAdmin: false,
    hasHrmsAccess: input.hasHrmsAccess,
    hasCrmAccess: input.hasCrmAccess,
    permissions: matchedHrPermissions,
    roleKeys: input.roleKeys,
  }).hasHrAdminPermissions;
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
    () =>
      (user?.roles || [])
        .map((r) => (r.key ?? "").trim().toLowerCase())
        .filter(Boolean),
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
  const hasSalesRole = roleKeys.some((k) => SALES_ROLE_KEYS.has(k));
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

  const hasCrmPermissions = capabilities.hasCrmPermissions;

  // Employee self-service capability derived directly from workspace capabilities
  const hasEssPermissions = capabilities.hasEssPermissions;
  const isEmployee = Boolean(
    isAuthenticated && !isSuperAdmin && hasHrmsAccess && hasEssPermissions,
  );

  const roleTitle = isSuperAdmin
    ? "Super Admin"
    : isAdmin
      ? "Admin"
      : resolvePrimaryRoleName(user?.roles) || user?.roleTitle || "No Role Assigned";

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
