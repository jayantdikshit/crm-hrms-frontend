export interface RoutePermissionRule {
  prefix: string;
  anyOf: string[];
  /** Permissions permitted only when the caller holds HR workspace eligibility. */
  hrWorkspaceAnyOf?: string[];
  requireHrmsAccess?: boolean;
  /** True when the route requires HR Admin privileges (CRM-scoped employees.view alone is denied). */
  requireHrAdmin?: boolean;
  label: string;
}

export const ROUTE_PERMISSIONS: RoutePermissionRule[] = [
  // CRM Engine
  { prefix: "/crm/leads", anyOf: ["leads.view"], label: "Leads" },
  { prefix: "/crm/contacts", anyOf: ["contacts.view"], label: "Contacts" },
  { prefix: "/crm/companies", anyOf: ["companies.view"], label: "Companies" },
  { prefix: "/crm/deals", anyOf: ["deals.view"], label: "Deals & Pipelines" },
  { prefix: "/crm/tasks", anyOf: ["tasks.view"], label: "Tasks" },
  {
    prefix: "/crm/activities",
    anyOf: ["activities.view"],
    label: "Activities",
  },
  {
    prefix: "/crm/products",
    anyOf: ["products.view"],
    label: "Products & CPQ",
  },
  {
    prefix: "/crm/quotations",
    anyOf: ["quotations.view"],
    label: "Quotations",
  },
  {
    prefix: "/crm/sales-orders",
    anyOf: ["sales_orders.view"],
    label: "Sales Orders",
  },
  {
    prefix: "/crm/reports",
    anyOf: [
      "reports.view",
      "sales.reports.view",
      "sales.performance.view",
      "sales.targets.view",
    ],
    label: "Analytics & Reports",
  },

  // HR & People
  {
    prefix: "/hr/recruitment",
    anyOf: [
      "recruitment.tasks.view",
      "recruitment.clients.view",
      "recruitment.jobs.view",
      "recruitment.candidates.view",
      "recruitment.assignments.view",
      "recruitment.calling.view",
      "recruitment.screening.view",
      "recruitment.interviews.view",
      "recruitment.followups.view",
      "recruitment.internal-followups.view",
      "recruitment.reports.view",
      "recruitment.audit.view",
      "recruitment.settings.manage",
    ],
    requireHrmsAccess: true,
    label: "Recruitment Management",
  },
  {
    prefix: "/hr/employees",
    anyOf: ["employees.view"],
    requireHrmsAccess: true,
    requireHrAdmin: true,
    label: "Employees Directory",
  },
  {
    prefix: "/hr/onboarding",
    anyOf: ["employees.view", "onboarding.approve"],
    requireHrmsAccess: true,
    requireHrAdmin: true,
    label: "Onboarding Review Queue",
  },
  {
    prefix: "/hr/documents",
    anyOf: ["employees.view"],
    requireHrmsAccess: true,
    requireHrAdmin: true,
    label: "Documents Vault",
  },
  {
    prefix: "/hr/attendance",
    anyOf: ["attendance.edit", "attendance.approve"],
    hrWorkspaceAnyOf: ["attendance.view"],
    requireHrmsAccess: true,
    label: "Attendance & Shifts",
  },
  {
    prefix: "/hr/schedules",
    anyOf: ["work_schedules.view"],
    requireHrmsAccess: true,
    label: "Work Schedules",
  },
  {
    prefix: "/hr/leaves",
    anyOf: [
      "leave_requests.apply",
      "leave_requests.view",
      "leave_requests.view_own",
      "leave_requests.view_team",
      "leave_requests.view_pending_approvals",
      "leave_requests.approve",
      "leave_requests.reject",
      "leave_requests.cancel_own",
      "leave_balances.view_own",
      "leave_balances.view_own_transactions",
      "leave_calendar.view_own",
      "leave_calendar.view_team",
      "leave_calendar.view_organization",
      "leave_types.view",
      "comp_off.claim",
      "comp_off.view_own",
      "comp_off.view",
      "comp_off.view_team",
      "comp_off.review",
      "comp_off.config.view",
      "comp_off.config.edit",
      "leaves.view",
      "leaves.approve",
      "leaves.edit",
      "leave_requests.edit",
      "leave_balances.view_team",
      "leave_balances.view_team_transactions",
      "leave_balances.allocate",
      "leave_balances.adjust",
      "leave_balances.carry_forward",
    ],
    requireHrmsAccess: true,
    label: "Leaves & Comp-Off",
  },
  {
    prefix: "/hr/holidays",
    anyOf: ["holidays.create", "holidays.edit", "holidays.delete"],
    hrWorkspaceAnyOf: ["holidays.view"],
    requireHrmsAccess: true,
    label: "Holidays",
  },
  // Employee Self-Service (ESS)
  {
    prefix: "/onboarding",
    anyOf: [],
    requireHrmsAccess: true,
    label: "My Onboarding",
  },
  {
    prefix: "/salary",
    anyOf: [],
    requireHrmsAccess: true,
    label: "My Salary",
  },
  {
    prefix: "/attendance",
    anyOf: ["attendance.create", "attendance.view"],
    requireHrmsAccess: true,
    label: "My Attendance",
  },
  {
    prefix: "/leaves",
    anyOf: [
      "leave_requests.apply",
      "leave_requests.view_own",
      "leave_requests.cancel_own",
      "leave_balances.view_own",
      "leave_balances.view_own_transactions",
      "leave_calendar.view_own",
      "comp_off.claim",
      "comp_off.view_own",
    ],
    requireHrmsAccess: true,
    label: "My Leaves & Comp-Off",
  },
  {
    prefix: "/expenses",
    anyOf: [
      "expenses.view_own",
      "expenses.create",
      "expenses.edit",
      "expenses.delete",
    ],
    requireHrmsAccess: true,
    label: "My Expenses",
  },
  {
    prefix: "/payslips",
    anyOf: ["payslips.view_own", "payroll.history.view_own"],
    requireHrmsAccess: true,
    label: "My Payslips & Payroll",
  },
  {
    prefix: "/hr/expenses",
    anyOf: ["expenses.view", "expenses.hr_approve", "expenses.reimburse"],
    requireHrmsAccess: true,
    label: "HR Expenses",
  },
  {
    prefix: "/hr/payroll",
    anyOf: [
      "salary.components.view",
      "salary.structures.view",
      "employee.salaries.view",
      "employee.salaries.assign",
      "payroll.view",
      "payroll.create",
      "payroll.edit",
      "payroll.approve",
      "payroll.calculations.view",
      "payroll.calculations.create",
      "payroll.settings.view",
      "payroll.settings.edit",
      "payroll.reports.view",
      "payroll.reports.export",
      "payroll.history.view",
      "payslips.view",
      "payslips.create",
      "payslips.export",
    ],
    requireHrmsAccess: true,
    label: "Salary & Payroll",
  },
  {
    prefix: "/hr/departments",
    anyOf: ["departments.view"],
    requireHrmsAccess: true,
    label: "Departments",
  },
  {
    prefix: "/hr/designations",
    anyOf: ["designations.view"],
    requireHrmsAccess: true,
    label: "Designations",
  },
  {
    prefix: "/hr/branches",
    anyOf: ["branches.view"],
    requireHrmsAccess: true,
    label: "Branches",
  },
  {
    prefix: "/hr/teams",
    anyOf: ["teams.view"],
    requireHrmsAccess: true,
    label: "Teams",
  },

  // System Administration
  {
    prefix: "/admin/roles",
    anyOf: ["roles.view", "roles.create", "roles.edit"],
    label: "Roles & Permissions",
  },
  {
    prefix: "/admin/audit-logs",
    anyOf: ["audit_logs.view"],
    label: "Audit Logs",
  },
];

export function getRoutePermissionRule(
  pathname: string,
): RoutePermissionRule | null {
  return (
    ROUTE_PERMISSIONS.find(
      (rule) =>
        pathname === rule.prefix || pathname.startsWith(rule.prefix + "/"),
    ) || null
  );
}

export interface RoutePermissionEvalInput {
  rule: RoutePermissionRule | null;
  isSuperAdmin: boolean;
  hasHrmsAccess: boolean;
  canAccessHrWorkspace: boolean;
  hasHrAdminAccess?: boolean;
  permissions: readonly string[];
}

export interface RoutePermissionEvalResult {
  allowed: boolean;
  reason: "MISSING_HRMS_ACCESS" | "MISSING_PERMISSION" | null;
}

/**
 * Pure evaluator for RoutePermissionRule enforcement:
 * - Enforces `requireHrmsAccess` independently of employment-status eligibility.
 * - Evaluates `anyOf` directly and restricts `hrWorkspaceAnyOf` (e.g. `holidays.view`,
 *   `attendance.view`) so ESS-only holders cannot access HR administration routes.
 */
export function evaluateRoutePermissionRule({
  rule,
  isSuperAdmin,
  hasHrmsAccess,
  canAccessHrWorkspace,
  hasHrAdminAccess,
  permissions,
}: RoutePermissionEvalInput): RoutePermissionEvalResult {
  if (!rule || isSuperAdmin) {
    return { allowed: true, reason: null };
  }

  if (rule.requireHrmsAccess && !hasHrmsAccess) {
    return { allowed: false, reason: "MISSING_HRMS_ACCESS" };
  }

  if (rule.requireHrAdmin && hasHrAdminAccess === false) {
    return { allowed: false, reason: "MISSING_HRMS_ACCESS" };
  }

  const hasPermissionRules =
    rule.anyOf.length > 0 || Boolean(rule.hrWorkspaceAnyOf?.length);
  if (!hasPermissionRules) {
    return { allowed: true, reason: null };
  }

  const permSet = new Set(permissions);
  const matchesDirect = rule.anyOf.some((perm) => permSet.has(perm));
  const matchesHrScoped = Boolean(
    canAccessHrWorkspace &&
      rule.hrWorkspaceAnyOf?.some((perm) => permSet.has(perm)),
  );

  if (matchesDirect || matchesHrScoped) {
    return { allowed: true, reason: null };
  }

  return { allowed: false, reason: "MISSING_PERMISSION" };
}
