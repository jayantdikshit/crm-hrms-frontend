"use client";

import * as React from "react";
import type { Permission } from "@/lib/permissions/permissions";
import { useAuth } from "@/hooks/useAuth";

interface PermissionGateProps {
  /** Single required permission */
  permission?: Permission;
  /** All permissions must be satisfied */
  permissions?: Permission[];
  /** Any one permission is sufficient */
  anyOf?: Permission[];
  /** Rendered when permission check passes */
  children: React.ReactNode;
  /** Optional fallback when permission is denied (default: null) */
  fallback?: React.ReactNode;
}

/**
 * PermissionGate – Conditionally renders children based on the user's permissions.
 *
 * @example
 * // Single permission
 * <PermissionGate permission="LEAD_CREATE">
 *   <Button>Add Lead</Button>
 * </PermissionGate>
 *
 * @example
 * // All must pass
 * <PermissionGate permissions={["LEAD_CREATE", "LEAD_UPDATE"]}>
 *   <AdvancedEditor />
 * </PermissionGate>
 *
 * @example
 * // Any one sufficient
 * <PermissionGate anyOf={["QUOTES_READ", "REPORTS_VIEW"]}>
 *   <AnalyticsPanel />
 * </PermissionGate>
 */
export function PermissionGate({
  permission,
  permissions,
  anyOf,
  children,
  fallback = null,
}: PermissionGateProps) {
  const { hasPermission, hasAllPermissions, hasAnyPermission } = useAuth();

  let allowed = true;

  if (permission) {
    allowed = hasPermission(permission);
  } else if (permissions && permissions.length > 0) {
    allowed = hasAllPermissions(...permissions);
  } else if (anyOf && anyOf.length > 0) {
    allowed = hasAnyPermission(...anyOf);
  }

  return allowed ? <>{children}</> : <>{fallback}</>;
}
