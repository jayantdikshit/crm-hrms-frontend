"use client";

import { useCallback, useMemo } from "react";
import { useAuthStore } from "@/stores/authStore";
import { PERMISSIONS } from "@/lib/permissions/permissions";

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
    [permissions]
  );

  const roleKeys = useMemo(
    () => user?.roles?.map((r) => r.key) || [],
    [user?.roles]
  );

  const isSuperAdmin = Boolean(
    isAuthenticated &&
      (user?.isSuperAdmin ||
        roleKeys.includes("super-admin") ||
        permList.includes("*"))
  );

  const isAdmin = Boolean(
    isAuthenticated && (user?.isAdmin || roleKeys.includes("admin"))
  );

  const hasCrmAccess = Boolean(
    isAuthenticated && (isSuperAdmin || access?.hasCrmAccess)
  );

  const hasHrmsAccess = Boolean(
    isAuthenticated && (isSuperAdmin || access?.hasHrmsAccess)
  );

  const defaultRoute = isAuthenticated ? access?.defaultRoute ?? null : null;

  const hasPermission = useCallback(
    (permission: string): boolean => {
      if (!isAuthenticated || !permission) return false;
      if (isSuperAdmin || permList.includes("*")) return true;
      return permList.includes(permission);
    },
    [isAuthenticated, isSuperAdmin, permList]
  );

  const hasAllPermissions = useCallback(
    (...perms: string[]): boolean =>
      perms.length > 0 && perms.every((p) => hasPermission(p)),
    [hasPermission]
  );

  const hasAnyPermission = useCallback(
    (...perms: string[]): boolean =>
      perms.length > 0 && perms.some((p) => hasPermission(p)),
    [hasPermission]
  );

  const hasHrAdminPermissions = Boolean(
    isAuthenticated &&
      hasHrmsAccess &&
      hasAnyPermission(
        PERMISSIONS.EMPLOYEES_VIEW,
        PERMISSIONS.EMPLOYEES_CREATE,
        PERMISSIONS.EMPLOYEES_EDIT,
        PERMISSIONS.USERS_VIEW,
        PERMISSIONS.WORK_SCHEDULES_VIEW,
        PERMISSIONS.SALARY_STRUCTURES_VIEW,
        PERMISSIONS.SALARY_COMPONENTS_VIEW,
        PERMISSIONS.EMPLOYEE_SALARIES_VIEW,
        PERMISSIONS.LEAVE_BALANCES_ALLOCATE,
        PERMISSIONS.LEAVE_TYPES_CREATE,
        PERMISSIONS.DEPARTMENTS_CREATE
      )
  );

  // HR-only cockpit/restriction flag (mixed CRM+HRMS users retain CRM access)
  const isHR = Boolean(
    isAuthenticated &&
      !isSuperAdmin &&
      hasHrmsAccess &&
      !hasCrmAccess &&
      (hasHrAdminPermissions ||
        roleKeys.includes("hr-manager") ||
        roleKeys.includes("hr-executive") ||
        roleKeys.includes("hr"))
  );

  const isHrAdmin = Boolean(
    isAuthenticated && (isSuperAdmin || hasHrAdminPermissions)
  );

  // Sales classification requires sales role or sales/pipeline permissions (not merely any CRM access)
  const hasSalesRole = roleKeys.some((k) =>
    ["sales-executive", "sales-lead", "sales-manager", "sales-head"].includes(k)
  );
  const hasSalesPermissions = hasAnyPermission(
    PERMISSIONS.LEADS_VIEW,
    PERMISSIONS.DEALS_VIEW,
    PERMISSIONS.QUOTATIONS_VIEW,
    PERMISSIONS.SALES_REPORTS_VIEW,
    PERMISSIONS.SALES_PERFORMANCE_VIEW,
    PERMISSIONS.SALES_TARGETS_VIEW
  );
  const isSales = Boolean(
    isAuthenticated &&
      !isSuperAdmin &&
      hasCrmAccess &&
      (hasSalesRole || hasSalesPermissions)
  );

  const isManager = Boolean(
    isAuthenticated &&
      !isSuperAdmin &&
      hasHrmsAccess &&
      hasAnyPermission(
        PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
        PERMISSIONS.LEAVE_REQUESTS_APPROVE,
        PERMISSIONS.LEAVE_REQUESTS_VIEW_TEAM,
        PERMISSIONS.COMP_OFF_REVIEW,
        PERMISSIONS.LEAVE_BALANCES_VIEW_TEAM,
        PERMISSIONS.EXPENSES_MANAGER_APPROVE
      )
  );

  // Employee self-service eligibility based on true ESS permissions (not admin-shared attendance.view / holidays.view)
  const hasEssPermissions = hasAnyPermission(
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
    PERMISSIONS.PAYROLL_HISTORY_VIEW_OWN
  );
  const isEmployee = Boolean(
    isAuthenticated &&
      !isSuperAdmin &&
      hasHrmsAccess &&
      hasEssPermissions
  );

  const roleTitle =
    user?.roleTitle ||
    (isSuperAdmin
      ? "Super Admin"
      : isAdmin
      ? "Admin"
      : user?.roles?.[0]?.name || "No Role Assigned");

  return {
    user,
    permissions: permList,
    access,
    hasCrmAccess,
    hasHrmsAccess,
    defaultRoute,
    isAuthenticated,
    isLoading,
    isSuperAdmin,
    isAdmin,
    isHR,
    isHrAdmin,
    isManager,
    isSales,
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
