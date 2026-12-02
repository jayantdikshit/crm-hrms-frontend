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

  // Legacy aliases preserved for backward compatibility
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

  // Reports / Analytics
  REPORTS_VIEW: "REPORTS_VIEW",
  REPORTS_EXPORT: "REPORTS_EXPORT",

  // HR - Employees
  EMPLOYEE_READ: "EMPLOYEE_READ",
  EMPLOYEE_CREATE: "EMPLOYEE_CREATE",
  EMPLOYEE_UPDATE: "EMPLOYEE_UPDATE",
  EMPLOYEE_DELETE: "EMPLOYEE_DELETE",

  // HR - Attendance
  ATTENDANCE_READ: "ATTENDANCE_READ",
  ATTENDANCE_CREATE: "ATTENDANCE_CREATE",

  // HR - Leaves
  LEAVE_READ: "LEAVE_READ",
  LEAVE_CREATE: "LEAVE_CREATE",
  LEAVE_APPROVE: "LEAVE_APPROVE",

  // HR - Departments / Teams
  DEPT_READ: "DEPT_READ",
  TEAM_READ: "TEAM_READ",
  DESIGNATION_READ: "DESIGNATION_READ",
  HOLIDAY_READ: "HOLIDAY_READ",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
