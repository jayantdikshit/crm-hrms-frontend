import { hasAnyCrmCapabilityPermission } from "@/lib/workspace/workspaceState";
import type { PermissionCatalogItem } from "./types";

export type PermissionCategory = "CRM" | "HRMS" | "Core" | "Admin";

export const PERMISSION_CATEGORY_ORDER: readonly PermissionCategory[] = [
  "CRM",
  "HRMS",
  "Core",
  "Admin",
] as const;

export const PERMISSION_CATEGORY_META: Record<
  PermissionCategory,
  { label: string; description: string }
> = {
  CRM: {
    label: "CRM",
    description:
      "Leads, contacts, companies, deals, tasks, activities, products, quotations & sales analytics. Any permission here unlocks the CRM Workspace.",
  },
  HRMS: {
    label: "HRMS",
    description:
      "Employees, attendance, schedules, organization setup, leaves, comp-off, expenses, payroll & onboarding.",
  },
  Core: {
    label: "Core",
    description:
      "Shared platform capabilities (notifications, inbox, files & generic reports). Does not unlock CRM alone.",
  },
  Admin: {
    label: "Admin",
    description:
      "System administration & governance (users, roles, permissions & audit logs).",
  },
};

const ADMIN_MODULES = new Set([
  "users",
  "roles",
  "permissions",
  "audit_logs",
]);

const CORE_MODULES = new Set([
  "notifications",
  "inbox",
  "files",
  "reports",
]);

const CRM_MODULES = new Set([
  "leads",
  "contacts",
  "companies",
  "deals",
  "tasks",
  "activities",
  "products",
  "quotations",
  "sales_orders",
]);

const HRMS_MODULES = new Set([
  "departments",
  "teams",
  "designations",
  "branches",
  "work_schedules",
  "employees",
  "attendance",
  "leaves",
  "leave_types",
  "holidays",
  "leave_balances",
  "leave_requests",
  "leave_calendar",
  "comp_off",
  "performance",
  "expenses",
  "travel",
  "salary",
  "employee.salaries",
  "payroll",
  "payslips",
  "tax",
  "recruitment",
  "onboarding",
  "offboarding",
  "assets",
  "helpdesk",
  "training",
]);

/**
 * Returns true if granting this permission unlocks CRM Workspace eligibility
 * (consistent with backend `CRM_MODULES` + `CRM_PERMISSION_KEYS` and frontend
 * `hasAnyCrmCapabilityPermission`).
 */
export function grantsCrmWorkspaceAccess(key: string): boolean {
  const trimmed = key.trim();
  if (!trimmed || trimmed === "*") {
    return false;
  }
  return hasAnyCrmCapabilityPermission([trimmed]);
}

/**
 * Classifies a permission catalog item into CRM, HRMS, Core, or Admin.
 */
export function classifyPermissionCategory(
  perm: Pick<PermissionCatalogItem, "module" | "key">,
): PermissionCategory {
  const mod = (perm.module || "").trim().toLowerCase();
  const key = (perm.key || "").trim().toLowerCase();

  if (
    CRM_MODULES.has(mod) ||
    mod.startsWith("products.") ||
    mod.startsWith("sales.") ||
    grantsCrmWorkspaceAccess(key)
  ) {
    return "CRM";
  }

  if (ADMIN_MODULES.has(mod)) {
    return "Admin";
  }

  if (
    HRMS_MODULES.has(mod) ||
    mod.startsWith("comp_off.") ||
    mod.startsWith("salary.") ||
    mod.startsWith("payroll.")
  ) {
    return "HRMS";
  }

  if (CORE_MODULES.has(mod)) {
    return "Core";
  }

  return "Core";
}

export interface GroupedPermissionSection<
  T extends Pick<PermissionCatalogItem, "_id" | "module" | "key">,
> {
  category: PermissionCategory;
  label: string;
  description: string;
  permissions: T[];
}

export function groupPermissionsByCategory<
  T extends Pick<PermissionCatalogItem, "_id" | "module" | "key">,
>(permissions: readonly T[]): GroupedPermissionSection<T>[] {
  const buckets: Record<PermissionCategory, T[]> = {
    CRM: [],
    HRMS: [],
    Core: [],
    Admin: [],
  };

  for (const perm of permissions) {
    const category = classifyPermissionCategory(perm);
    buckets[category].push(perm);
  }

  return PERMISSION_CATEGORY_ORDER.filter(
    (category) => buckets[category].length > 0,
  ).map((category) => ({
    category,
    label: PERMISSION_CATEGORY_META[category].label,
    description: PERMISSION_CATEGORY_META[category].description,
    permissions: buckets[category],
  }));
}
