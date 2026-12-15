export interface RoutePermissionRule {
  prefix: string;
  anyOf: string[];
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
    prefix: "/hr/employees",
    anyOf: ["employees.view"],
    label: "Employees Directory",
  },
  {
    prefix: "/hr/onboarding",
    anyOf: ["employees.view", "onboarding.approve"],
    label: "Onboarding Review Queue",
  },
  {
    prefix: "/hr/documents",
    anyOf: ["employees.view", "employees.edit"],
    label: "Documents Vault",
  },
  {
    prefix: "/hr/attendance",
    anyOf: ["attendance.view", "attendance.create"],
    label: "Attendance & Shifts",
  },
  {
    prefix: "/hr/schedules",
    anyOf: [
      "work_schedules.view",
      "work_schedules.create",
      "work_schedules.edit",
    ],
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
    label: "Leaves & Comp-Off",
  },
  {
    prefix: "/hr/holidays",
    anyOf: ["holidays.view", "holidays.create"],
    label: "Holidays",
  },
  // Employee Self-Service (ESS)
  {
    prefix: "/attendance",
    anyOf: ["attendance.create", "attendance.view"],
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
    label: "My Expenses",
  },
  {
    prefix: "/payslips",
    anyOf: ["payslips.view_own", "payroll.history.view_own"],
    label: "My Payslips & Payroll",
  },
  {
    prefix: "/hr/payroll",
    anyOf: [
      "salary.components.view",
      "salary.structures.view",
      "employee.salaries.view",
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
      "salary.view",
    ],
    label: "Salary & Payroll",
  },
  {
    prefix: "/hr/departments",
    anyOf: ["departments.view"],
    label: "Departments",
  },
  {
    prefix: "/hr/designations",
    anyOf: ["designations.view"],
    label: "Designations",
  },
  { prefix: "/hr/branches", anyOf: ["branches.view"], label: "Branches" },
  { prefix: "/hr/teams", anyOf: ["teams.view"], label: "Teams" },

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
