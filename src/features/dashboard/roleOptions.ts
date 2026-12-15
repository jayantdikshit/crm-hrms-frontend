import type { RoleItem } from "./types";

const ROLE_DISPLAY_ORDER: readonly string[] = [
  "business-head",
  "business_head",
  "sales-head",
  "sales_head",
  "sales-manager",
  "sales_manager",
  "sales-executive",
  "sales_executive",
  "hr-manager",
  "hr",
  "hr-executive",
  "finance",
  "admin",
  "employee",
  "super-admin",
];

const ROLE_SCOPE_HINT: Readonly<Record<string, string>> = {
  "business-head": "Sales Organization",
  business_head: "Sales Organization",
  "sales-head": "Sales Department",
  sales_head: "Sales Department",
  "sales-manager": "Team",
  sales_manager: "Team",
  "sales-executive": "Self",
  sales_executive: "Self",
  "super-admin": "Organization (Protected Single Slot)",
};

export function isSuperAdminRoleKey(role: Pick<RoleItem, "key">): boolean {
  return role.key.trim().toLowerCase() === "super-admin";
}

export function isBusinessHeadRoleKey(role: Pick<RoleItem, "key">): boolean {
  const k = role.key.trim().toLowerCase();
  return k === "business-head" || k === "business_head";
}

export function getRoleScopeHint(key: string): string | null {
  return ROLE_SCOPE_HINT[key.trim().toLowerCase()] ?? null;
}

/**
 * Orders backend-fetched roles deterministically so CRM Sales Hierarchy roles appear first,
 * followed by HR/general/custom roles, with protected Super Admin last.
 * Never synthesizes or hardcodes roles missing from the backend catalog.
 */
export function orderRolesForAssignment(roles: readonly RoleItem[]): RoleItem[] {
  const rankOf = (key: string): number => {
    const idx = ROLE_DISPLAY_ORDER.indexOf(key.trim().toLowerCase());
    return idx === -1 ? ROLE_DISPLAY_ORDER.length - 1 : idx;
  };

  return [...roles].sort((a, b) => {
    const ra = rankOf(a.key);
    const rb = rankOf(b.key);
    if (ra !== rb) return ra - rb;
    return a.name.localeCompare(b.name);
  });
}
