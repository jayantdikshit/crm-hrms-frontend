"use client";

import { useCallback, useMemo } from "react";
import { useAuthStore } from "@/stores/authStore";

/**
 * useAuth – Central RBAC hook driven strictly by backend roles & permissions.
 */
export function useAuth() {
  const user = useAuthStore((s) => s.user);
  const permissions = useAuthStore((s) => s.permissions);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isLoading = useAuthStore((s) => s.isLoading);
  const error = useAuthStore((s) => s.error);
  const login = useAuthStore((s) => s.login);
  const logout = useAuthStore((s) => s.logout);
  const loadUser = useAuthStore((s) => s.loadUser);
  const clearError = useAuthStore((s) => s.clearError);

  const permList = permissions as string[];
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

  // Strict HR Admin detection (never triggered by self-service leaves/attendance or read-only departments.view)
  const isHR = Boolean(
    isAuthenticated &&
      !isSuperAdmin &&
      (roleKeys.includes("hr-manager") ||
        roleKeys.includes("hr-executive") ||
        permList.some((p) =>
          [
            "employees.view",
            "employees.create",
            "employees.edit",
            "users.view",
            "work_schedules.view",
            "salary.structures.view",
            "salary.components.view",
            "employee.salaries.view",
            "leave_balances.allocate",
            "leave_types.create",
            "departments.create",
          ].includes(p)
        ))
  );

  const isSales = Boolean(
    isAuthenticated &&
      !isSuperAdmin &&
      (roleKeys.some(
        (k) =>
          k === "sales-executive" ||
          k === "sales-lead" ||
          k === "sales-manager" ||
          k === "sales-head"
      ) ||
        permList.some(
          (p) =>
            p.startsWith("leads.") ||
            p.startsWith("sales.") ||
            p.startsWith("deals.") ||
            p.startsWith("contacts.") ||
            p.startsWith("companies.") ||
            p.startsWith("quotations.") ||
            p.startsWith("products.")
        ))
  );

  const isManager = Boolean(
    isAuthenticated &&
      !isSuperAdmin &&
      !isHR &&
      (roleKeys.includes("manager") ||
        permList.some((p) =>
          [
            "leave_requests.view_pending_approvals",
            "leave_requests.approve",
            "leave_requests.view_team",
            "comp_off.review",
            "leave_balances.view_team",
          ].includes(p)
        ))
  );

  const isEmployee = Boolean(
    isAuthenticated &&
      !isSuperAdmin &&
      !isHR &&
      !isSales &&
      !isManager &&
      (roleKeys.includes("employee") ||
        roleKeys.includes("employee-test") ||
        permList.some((p) =>
          [
            "attendance.view",
            "attendance.create",
            "leave_requests.view_own",
            "leave_requests.apply",
            "leave_balances.view_own",
            "comp_off.view_own",
            "holidays.view",
          ].includes(p)
        ))
  );

  const roleTitle =
    user?.roleTitle ||
    (isSuperAdmin
      ? "Super Admin"
      : isAdmin
      ? "Admin"
      : user?.roles?.[0]?.name || "No Role Assigned");

  const hasPermission = useCallback(
    (permission: string): boolean => {
      if (!isAuthenticated) return false;
      if (isSuperAdmin) return true;
      return permList.includes(permission) || permList.includes("*");
    },
    [isAuthenticated, isSuperAdmin, permList]
  );

  const hasAllPermissions = useCallback(
    (...perms: string[]): boolean => perms.every((p) => hasPermission(p)),
    [hasPermission]
  );

  const hasAnyPermission = useCallback(
    (...perms: string[]): boolean => perms.some((p) => hasPermission(p)),
    [hasPermission]
  );

  return {
    user,
    permissions,
    isAuthenticated,
    isLoading,
    isSuperAdmin,
    isAdmin,
    isHR,
    isManager,
    isSales,
    isEmployee,
    roleTitle,
    error,
    login,
    logout,
    loadUser,
    clearError,
    hasPermission,
    hasAllPermissions,
    hasAnyPermission,
  };
}
