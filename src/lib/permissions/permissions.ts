/**
 * Permission keys – mirror the backend PermissionKeys constants.
 * Keep in sync with: src/modules/permissions/constants/permission.constant.ts
 */
export const PERMISSIONS = {
  // Leads & Sales
  LEAD_READ: "leads.view",
  LEAD_CREATE: "leads.create",
  LEAD_UPDATE: "leads.edit",
  LEAD_DELETE: "leads.delete",
  LEAD_ASSIGN: "leads.assign",
  LEAD_TRANSFER: "leads.transfer",
  LEAD_BULK_ASSIGN: "leads.bulk_assign",
  LEAD_IMPORT: "leads.import",
  LEAD_EXPORT: "leads.export",
  LEAD_RESTORE: "leads.restore",
  SALES_REPORTS_VIEW: "sales.reports.view",
  SALES_PERFORMANCE_VIEW: "sales.performance.view",
  SALES_TARGETS_VIEW: "sales.targets.view",
  SALES_TARGETS_MANAGE: "sales.targets.manage",

  // Contacts (Canonical backend permission keys + backward-compatible aliases)
  CONTACT_READ: "contacts.view",
  CONTACT_CREATE: "contacts.create",
  CONTACT_UPDATE: "contacts.edit",
  CONTACT_DELETE: "contacts.delete",
  CONTACTS_VIEW: "contacts.view",
  CONTACTS_CREATE: "contacts.create",
  CONTACTS_EDIT: "contacts.edit",
  CONTACTS_DELETE: "contacts.delete",
  CONTACTS_ASSIGN: "contacts.assign",
  CONTACTS_EXPORT: "contacts.export",

  // Companies (Canonical backend permission keys + backward-compatible aliases)
  COMPANY_READ: "companies.view",
  COMPANY_CREATE: "companies.create",
  COMPANY_UPDATE: "companies.edit",
  COMPANY_DELETE: "companies.delete",
  COMPANIES_VIEW: "companies.view",
  COMPANIES_CREATE: "companies.create",
  COMPANIES_EDIT: "companies.edit",
  COMPANIES_DELETE: "companies.delete",
  COMPANIES_ASSIGN: "companies.assign",
  COMPANIES_EXPORT: "companies.export",

  // Cross-module CRM & Governance keys
  LEADS_VIEW: "leads.view",
  LEADS_EDIT: "leads.edit",
  LEADS_CREATE: "leads.create",
  LEADS_ASSIGN: "leads.assign",
  LEADS_TRANSFER: "leads.transfer",
  DEALS_VIEW: "deals.view",
  DEALS_CREATE: "deals.create",
  DEALS_EDIT: "deals.edit",
  DEALS_DELETE: "deals.delete",
  DEALS_ASSIGN: "deals.assign",
  DEALS_APPROVE: "deals.approve",
  DEALS_EXPORT: "deals.export",
  QUOTATIONS_VIEW: "quotations.view",
  QUOTATIONS_CREATE: "quotations.create",
  QUOTATIONS_EDIT: "quotations.edit",
  QUOTATIONS_DELETE: "quotations.delete",
  QUOTATIONS_APPROVE: "quotations.approve",
  QUOTATIONS_EXPORT: "quotations.export",
  SALES_ORDERS_VIEW: "sales_orders.view",
  SALES_ORDERS_EDIT: "sales_orders.edit",
  SALES_ORDERS_EXPORT: "sales_orders.export",
  ACTIVITIES_VIEW: "activities.view",
  ACTIVITIES_CREATE: "activities.create",
  ACTIVITIES_EDIT: "activities.edit",
  ACTIVITIES_DELETE: "activities.delete",
  ACTIVITIES_EXPORT: "activities.export",
  TASKS_VIEW: "tasks.view",
  TASKS_CREATE: "tasks.create",
  TASKS_EDIT: "tasks.edit",
  TASKS_DELETE: "tasks.delete",
  TASKS_ASSIGN: "tasks.assign",
  TASKS_EXPORT: "tasks.export",
  TASKS_MANAGE: "tasks.manage",
  PRODUCTS_VIEW: "products.view",
  PRODUCTS_CREATE: "products.create",
  PRODUCTS_EDIT: "products.edit",
  PRODUCTS_DELETE: "products.delete",
  PRODUCTS_EXPORT: "products.export",
  PRODUCTS_COST_VIEW: "products.cost.view",
  PRODUCTS_MARGIN_VIEW: "products.margin.view",
  PRODUCTS_FLOOR_PRICE_VIEW: "products.floor_price.view",
  PRODUCTS_PRICING_MANAGE: "products.pricing.manage",
  PRODUCTS_DISCOUNT_APPROVE: "products.discount.approve",
  PRODUCTS_PRICE_OVERRIDE: "products.price.override",
  PRODUCTS_ANALYTICS_VIEW: "products.analytics.view",
  CRM_REPORTS_VIEW: "reports.view",
  CRM_REPORTS_EXPORT: "reports.export",
  AUDIT_LOGS_VIEW: "audit_logs.view",
  AUDIT_LOGS_EXPORT: "audit_logs.export",

  /**
   * @deprecated Legacy uppercase aliases preserved strictly for test/backward compatibility.
   * All active route guards, sidebars, and UI controls must use canonical lowercase dot-keys above.
   */
  DEAL_READ: "DEAL_READ",
  DEAL_CREATE: "DEAL_CREATE",
  DEAL_UPDATE: "DEAL_UPDATE",
  DEAL_DELETE: "DEAL_DELETE",

  // Tasks
  TASK_READ: "TASK_READ",
  TASK_CREATE: "TASK_CREATE",
  TASK_UPDATE: "TASK_UPDATE",
  TASK_DELETE: "TASK_DELETE",

  // Products
  PRODUCT_READ: "PRODUCT_READ",
  PRODUCT_CREATE: "PRODUCT_CREATE",
  PRODUCT_UPDATE: "PRODUCT_UPDATE",
  PRODUCT_DELETE: "PRODUCT_DELETE",

  // Quotations
  QUOTES_READ: "QUOTES_READ",
  QUOTES_CREATE: "QUOTES_CREATE",
  QUOTES_UPDATE: "QUOTES_UPDATE",
  QUOTES_DELETE: "QUOTES_DELETE",
  QUOTES_APPROVE: "QUOTES_APPROVE",
  QUOTES_EXPORT: "QUOTES_EXPORT",

  // Reports / Analytics (canonical backend keys)
  REPORTS_VIEW: "reports.view",
  REPORTS_EXPORT: "reports.export",

  // HR - Employees (canonical backend keys + aliases)
  EMPLOYEES_VIEW: "employees.view",
  EMPLOYEES_CREATE: "employees.create",
  EMPLOYEES_EDIT: "employees.edit",
  EMPLOYEES_DELETE: "employees.delete",
  EMPLOYEES_ASSIGN: "employees.assign",
  EMPLOYEES_EXPORT: "employees.export",
  EMPLOYEES_TRANSFER: "employees.transfer",
  EMPLOYEE_READ: "employees.view",
  EMPLOYEE_CREATE: "employees.create",
  EMPLOYEE_UPDATE: "employees.edit",
  EMPLOYEE_DELETE: "employees.delete",

  // HR - Attendance
  ATTENDANCE_VIEW: "attendance.view",
  ATTENDANCE_CREATE: "attendance.create",
  ATTENDANCE_EDIT: "attendance.edit",
  ATTENDANCE_DELETE: "attendance.delete",
  ATTENDANCE_APPROVE: "attendance.approve",
  ATTENDANCE_EXPORT: "attendance.export",
  ATTENDANCE_RESOLVE_ALL: "attendance.resolve_all",
  ATTENDANCE_READ: "attendance.view",

  // HR - Work Schedules
  WORK_SCHEDULES_VIEW: "work_schedules.view",
  WORK_SCHEDULES_CREATE: "work_schedules.create",
  WORK_SCHEDULES_EDIT: "work_schedules.edit",
  WORK_SCHEDULES_DELETE: "work_schedules.delete",

  // HR - Leaves & Comp-Off & Holidays
  LEAVES_VIEW: "leaves.view",
  LEAVES_CREATE: "leaves.create",
  LEAVES_EDIT: "leaves.edit",
  LEAVES_APPROVE: "leaves.approve",
  LEAVE_READ: "leaves.view",
  LEAVE_CREATE: "leaves.create",
  LEAVE_APPROVE: "leaves.approve",
  LEAVE_TYPES_VIEW: "leave_types.view",
  LEAVE_TYPES_CREATE: "leave_types.create",
  LEAVE_TYPES_EDIT: "leave_types.edit",
  LEAVE_TYPES_DELETE: "leave_types.delete",
  LEAVE_REQUESTS_APPLY: "leave_requests.apply",
  LEAVE_REQUESTS_EDIT: "leave_requests.edit",
  LEAVE_REQUESTS_VIEW: "leave_requests.view",
  LEAVE_REQUESTS_VIEW_OWN: "leave_requests.view_own",
  LEAVE_REQUESTS_VIEW_TEAM: "leave_requests.view_team",
  LEAVE_REQUESTS_VIEW_PENDING_APPROVALS:
    "leave_requests.view_pending_approvals",
  LEAVE_REQUESTS_APPROVE: "leave_requests.approve",
  LEAVE_REQUESTS_REJECT: "leave_requests.reject",
  LEAVE_REQUESTS_CANCEL_OWN: "leave_requests.cancel_own",
  LEAVE_BALANCES_VIEW_OWN: "leave_balances.view_own",
  LEAVE_BALANCES_VIEW_TEAM: "leave_balances.view_team",
  LEAVE_BALANCES_VIEW_OWN_TRANSACTIONS: "leave_balances.view_own_transactions",
  LEAVE_BALANCES_VIEW_TEAM_TRANSACTIONS:
    "leave_balances.view_team_transactions",
  LEAVE_BALANCES_ALLOCATE: "leave_balances.allocate",
  LEAVE_BALANCES_ADJUST: "leave_balances.adjust",
  LEAVE_BALANCES_CARRY_FORWARD: "leave_balances.carry_forward",
  LEAVE_CALENDAR_VIEW_OWN: "leave_calendar.view_own",
  LEAVE_CALENDAR_VIEW_TEAM: "leave_calendar.view_team",
  LEAVE_CALENDAR_VIEW_ORGANIZATION: "leave_calendar.view_organization",
  COMP_OFF_CLAIM: "comp_off.claim",
  COMP_OFF_VIEW: "comp_off.view",
  COMP_OFF_VIEW_OWN: "comp_off.view_own",
  COMP_OFF_VIEW_TEAM: "comp_off.view_team",
  COMP_OFF_REVIEW: "comp_off.review",
  COMP_OFF_CONFIG_VIEW: "comp_off.config.view",
  COMP_OFF_CONFIG_EDIT: "comp_off.config.edit",
  HOLIDAYS_VIEW: "holidays.view",
  HOLIDAYS_CREATE: "holidays.create",
  HOLIDAYS_EDIT: "holidays.edit",
  HOLIDAYS_DELETE: "holidays.delete",

  // HR - Salary, Payroll, Payslips & Expenses
  SALARY_VIEW: "salary.view",
  SALARY_COMPONENTS_VIEW: "salary.components.view",
  SALARY_COMPONENTS_CREATE: "salary.components.create",
  SALARY_COMPONENTS_EDIT: "salary.components.edit",
  SALARY_COMPONENTS_DELETE: "salary.components.delete",
  SALARY_STRUCTURES_VIEW: "salary.structures.view",
  SALARY_STRUCTURES_CREATE: "salary.structures.create",
  SALARY_STRUCTURES_EDIT: "salary.structures.edit",
  EMPLOYEE_SALARIES_VIEW: "employee.salaries.view",
  EMPLOYEE_SALARIES_ASSIGN: "employee.salaries.assign",
  PAYROLL_VIEW: "payroll.view",
  PAYROLL_CREATE: "payroll.create",
  PAYROLL_EDIT: "payroll.edit",
  PAYROLL_APPROVE: "payroll.approve",
  PAYROLL_CALCULATIONS_VIEW: "payroll.calculations.view",
  PAYROLL_CALCULATIONS_CREATE: "payroll.calculations.create",
  PAYROLL_SETTINGS_VIEW: "payroll.settings.view",
  PAYROLL_SETTINGS_EDIT: "payroll.settings.edit",
  PAYROLL_REPORTS_VIEW: "payroll.reports.view",
  PAYROLL_REPORTS_EXPORT: "payroll.reports.export",
  PAYROLL_HISTORY_VIEW: "payroll.history.view",
  PAYROLL_HISTORY_VIEW_OWN: "payroll.history.view_own",
  PAYSLIPS_VIEW: "payslips.view",
  PAYSLIPS_VIEW_OWN: "payslips.view_own",
  PAYSLIPS_CREATE: "payslips.create",
  PAYSLIPS_EXPORT: "payslips.export",
  EXPENSES_VIEW: "expenses.view",
  EXPENSES_VIEW_OWN: "expenses.view_own",
  EXPENSES_CREATE: "expenses.create",
  EXPENSES_EDIT: "expenses.edit",
  EXPENSES_DELETE: "expenses.delete",
  EXPENSES_MANAGER_APPROVE: "expenses.manager_approve",
  EXPENSES_HR_APPROVE: "expenses.hr_approve",
  EXPENSES_REIMBURSE: "expenses.reimburse",

  // HR - Departments / Teams / Designations / Branches / Users / Roles
  DEPARTMENTS_VIEW: "departments.view",
  DEPARTMENTS_CREATE: "departments.create",
  TEAMS_VIEW: "teams.view",
  DESIGNATIONS_VIEW: "designations.view",
  BRANCHES_VIEW: "branches.view",
  USERS_VIEW: "users.view",
  USERS_CREATE: "users.create",
  USERS_EDIT: "users.edit",
  USERS_ASSIGN: "users.assign",
  ROLES_VIEW: "roles.view",
  ROLES_CREATE: "roles.create",
  ROLES_EDIT: "roles.edit",
  ROLES_DELETE: "roles.delete",
  PERMISSIONS_VIEW: "permissions.view",
  ONBOARDING_APPROVE: "onboarding.approve",
  DEPT_READ: "departments.view",
  TEAM_READ: "teams.view",
  DESIGNATION_READ: "designations.view",
  HOLIDAY_READ: "holidays.view",
  // Recruitment (Enterprise RMS)
  RECRUITMENT_TASKS_VIEW: "recruitment.tasks.view",
  RECRUITMENT_TASKS_CREATE: "recruitment.tasks.create",
  RECRUITMENT_TASKS_UPDATE: "recruitment.tasks.update",
  RECRUITMENT_TASKS_ASSIGN: "recruitment.tasks.assign",
  RECRUITMENT_TASKS_REASSIGN: "recruitment.tasks.reassign",
  RECRUITMENT_TASKS_CANCEL: "recruitment.tasks.cancel",
  RECRUITMENT_TASKS_MONITOR: "recruitment.tasks.monitor",
  RECRUITMENT_CLIENTS_VIEW: "recruitment.clients.view",
  RECRUITMENT_CLIENTS_CREATE: "recruitment.clients.create",
  RECRUITMENT_CLIENTS_UPDATE: "recruitment.clients.update",
  RECRUITMENT_CLIENTS_MANAGE: "recruitment.clients.manage",
  RECRUITMENT_JOBS_VIEW: "recruitment.jobs.view",
  RECRUITMENT_JOBS_CREATE: "recruitment.jobs.create",
  RECRUITMENT_JOBS_UPDATE: "recruitment.jobs.update",
  RECRUITMENT_JOBS_CLOSE: "recruitment.jobs.close",
  RECRUITMENT_CANDIDATES_VIEW: "recruitment.candidates.view",
  RECRUITMENT_CANDIDATES_CREATE: "recruitment.candidates.create",
  RECRUITMENT_CANDIDATES_UPDATE: "recruitment.candidates.update",
  RECRUITMENT_CANDIDATES_IMPORT: "recruitment.candidates.import",
  RECRUITMENT_CANDIDATES_EXPORT: "recruitment.candidates.export",
  RECRUITMENT_ASSIGNMENTS_VIEW: "recruitment.assignments.view",
  RECRUITMENT_ASSIGNMENTS_CREATE: "recruitment.assignments.create",
  RECRUITMENT_ASSIGNMENTS_BULK: "recruitment.assignments.bulk",
  RECRUITMENT_ASSIGNMENTS_REASSIGN: "recruitment.assignments.reassign",
  RECRUITMENT_CALLING_VIEW: "recruitment.calling.view",
  RECRUITMENT_CALLING_SUBMIT: "recruitment.calling.submit",
  RECRUITMENT_SCREENING_VIEW: "recruitment.screening.view",
  RECRUITMENT_SCREENING_CREATE: "recruitment.screening.create",
  RECRUITMENT_SCREENING_UPDATE: "recruitment.screening.update",
  RECRUITMENT_SCREENING_REVIEW: "recruitment.screening.review",
  RECRUITMENT_RESUME_VIEW: "recruitment.resume.view",
  RECRUITMENT_RESUME_UPLOAD: "recruitment.resume.upload",
  RECRUITMENT_RESUME_DOWNLOAD: "recruitment.resume.download",
  RECRUITMENT_INTERVIEWS_VIEW: "recruitment.interviews.view",
  RECRUITMENT_INTERVIEWS_CREATE: "recruitment.interviews.create",
  RECRUITMENT_INTERVIEWS_UPDATE: "recruitment.interviews.update",
  RECRUITMENT_INTERVIEWS_FEEDBACK: "recruitment.interviews.feedback",
  RECRUITMENT_FOLLOWUPS_VIEW: "recruitment.followups.view",
  RECRUITMENT_FOLLOWUPS_CREATE: "recruitment.followups.create",
  RECRUITMENT_FOLLOWUPS_UPDATE: "recruitment.followups.update",
  RECRUITMENT_FOLLOWUPS_ASSIGN: "recruitment.followups.assign",
  RECRUITMENT_FOLLOWUPS_COMPLETE: "recruitment.followups.complete",
  RECRUITMENT_FOLLOWUPS_REASSIGN: "recruitment.followups.reassign",
  RECRUITMENT_INTERNAL_FOLLOWUPS_VIEW: "recruitment.internal-followups.view",
  RECRUITMENT_INTERNAL_FOLLOWUPS_CREATE: "recruitment.internal-followups.create",
  RECRUITMENT_INTERNAL_FOLLOWUPS_RESPOND: "recruitment.internal-followups.respond",
  RECRUITMENT_INTERNAL_FOLLOWUPS_REASSIGN: "recruitment.internal-followups.reassign",
  RECRUITMENT_INTERNAL_FOLLOWUPS_CLOSE: "recruitment.internal-followups.close",
  RECRUITMENT_INTERNAL_FOLLOWUPS_REOPEN: "recruitment.internal-followups.reopen",
  RECRUITMENT_REPORTS_VIEW: "recruitment.reports.view",
  RECRUITMENT_AUDIT_VIEW: "recruitment.audit.view",
  RECRUITMENT_SETTINGS_MANAGE: "recruitment.settings.manage",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const DEAL_APPROVAL_LIMITS = {
  TIER_1_MANAGER_MAX: 500_000,
  TIER_2_HEAD_FINANCE_MAX: 2_500_000,
} as const;

export function resolveDealApprovalAmountLimit(roleKeys: string[]): number {
  const normalized = roleKeys.map((role) => role.trim().toLowerCase());
  if (
    normalized.includes("super_admin") ||
    normalized.includes("super-admin") ||
    normalized.includes("admin") ||
    normalized.includes("business-head") ||
    normalized.includes("business_head")
  ) {
    return Number.POSITIVE_INFINITY;
  }
  if (
    normalized.includes("sales-head") ||
    normalized.includes("sales_head") ||
    normalized.includes("finance")
  ) {
    return DEAL_APPROVAL_LIMITS.TIER_2_HEAD_FINANCE_MAX;
  }
  if (
    normalized.includes("sales-manager") ||
    normalized.includes("sales_manager")
  ) {
    return DEAL_APPROVAL_LIMITS.TIER_1_MANAGER_MAX;
  }
  return 0;
}

export function canApproveDealRecord(params: {
  canApprove: boolean;
  isSuperAdmin: boolean;
  userId?: string | null;
  dealOwnerId?: string | null;
  dealAmount?: number | null;
  approvalStatus?: string | null;
  roleKeys: string[];
}): boolean {
  const {
    canApprove,
    isSuperAdmin,
    userId,
    dealOwnerId,
    dealAmount,
    approvalStatus,
    roleKeys,
  } = params;

  if (!isSuperAdmin && !canApprove) {
    return false;
  }
  if (approvalStatus !== "PENDING_APPROVAL") {
    return false;
  }
  if (isSuperAdmin) {
    return true;
  }
  if (userId && dealOwnerId && userId === dealOwnerId) {
    return false;
  }
  const approvalAmountLimit = resolveDealApprovalAmountLimit(roleKeys);
  const amount = Number(dealAmount ?? 0);
  return amount <= approvalAmountLimit;
}
