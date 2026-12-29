import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const readSrc = (rel: string) =>
  fs.readFileSync(path.join(root, rel), "utf8").replace(/\r\n/g, "\n");

test("P2.12/P3.4: /crm and /hrms compatibility landing routes exist and route cleanly", () => {
  const crmPage = readSrc("src/app/(protected)/crm/page.tsx");
  assert.ok(crmPage.includes('router.replace("/")'));

  const hrmsPage = readSrc("src/app/(protected)/hrms/page.tsx");
  assert.ok(hrmsPage.includes("useWorkspace()"));
  assert.ok(hrmsPage.includes('canSwitchWorkspace ? "/workspace" : "/"'));
});

test("P2.12: ExecutiveKpiGrid gates /hr/employees link on showDirectoryCard and employees.view permission", () => {
  const src = readSrc("src/features/dashboard/components/ExecutiveKpiGrid.tsx");
  assert.ok(src.includes("showDirectoryCard = true"));
  assert.ok(src.includes('const canViewEmployees = hasPermission("employees.view");'));
  assert.ok(src.includes("{showDirectoryCard && ("));
  assert.ok(src.includes("{canViewEmployees && ("));
  assert.ok(src.includes('href="/hr/employees"'));
});

test("P2.13: NotificationsBell enables on active CRM workspace + tasks.view, resolves deep links, and surfaces errors", () => {
  const src = readSrc("src/components/layout/NotificationsBell.tsx");
  assert.equal(/\bisHR\b/.test(src), false);
  assert.ok(src.includes("isCrmWorkspaceActive({"));
  assert.ok(src.includes("taskPerms.canView"));
  assert.ok(src.includes("orderPerms.canView"));
  assert.ok(src.includes("toast.error("));
  for (const [entity, href] of [
    ["Lead", "/crm/leads/${id}"],
    ["Deal", "/crm/deals/${id}"],
    ["Quotation", "/crm/quotations"],
    ["DiscountApproval", "/crm/products"],
    ["SalesOrder", "/crm/sales-orders"],
    ["Task", "/crm/tasks"],
  ]) {
    assert.ok(src.includes(`case "${entity}":`), `Missing entity case ${entity}`);
    assert.ok(src.includes(href), `Missing deep link ${href}`);
  }
});

test("P2.9: dashboardService integrates /analytics/performance, /analytics/conversion, and /analytics/export", () => {
  const src = readSrc("src/features/dashboard/dashboardService.ts");
  assert.ok(src.includes("export async function getDashboardPerformance("));
  assert.ok(src.includes('"/analytics/performance"'));
  assert.ok(src.includes("export async function getDashboardConversion("));
  assert.ok(src.includes('"/analytics/conversion"'));
  assert.ok(src.includes("export async function exportAnalyticsReport("));
  assert.ok(src.includes('"/analytics/export"'));
  assert.ok(src.includes('format: "csv" | "xlsx"'));
});

test("P2.11: auditLogsService defines comprehensive targetModel filters and CSV export via triggerApiDownload", () => {
  const src = readSrc("src/features/admin/auditLogsService.ts");
  for (const model of [
    "Lead",
    "Contact",
    "Company",
    "Deal",
    "Task",
    "CrmActivity",
    "Product",
    "DiscountApproval",
    "Quotation",
    "SalesOrder",
    "Employee",
  ]) {
    assert.ok(src.includes(`"${model}"`), `Missing audit target model ${model}`);
  }
  assert.ok(src.includes('triggerApiDownload('));
  assert.ok(src.includes('"/audit-logs/export"'));
});

test("O2C Route Contract: Next.js CRM commercial & portal pages exist and services map to backend endpoints", () => {
  for (const rel of [
    "src/app/(protected)/crm/leads/page.tsx",
    "src/app/(protected)/crm/leads/[id]/page.tsx",
    "src/app/(protected)/crm/deals/[id]/page.tsx",
    "src/app/(protected)/crm/products/page.tsx",
    "src/app/(protected)/crm/quotations/page.tsx",
    "src/app/(protected)/crm/sales-orders/page.tsx",
    "src/app/portal/quotes/[token]/page.tsx",
  ]) {
    assert.ok(fs.existsSync(path.join(root, rel)), `Missing CRM route page: ${rel}`);
  }

  assert.ok(readSrc("src/features/crm/leads/leadsService.ts").includes('"/leads"'));
  assert.ok(readSrc("src/features/crm/deals/dealsService.ts").includes('"/deals"'));
  assert.ok(readSrc("src/features/crm/products/productsService.ts").includes('"/products"'));
  assert.ok(readSrc("src/features/crm/quotations/quotationsService.ts").includes('"/quotes"'));
  assert.ok(readSrc("src/features/crm/quotations/salesOrdersService.ts").includes('"/sales-orders"'));
  assert.ok(readSrc("src/app/portal/quotes/[token]/page.tsx").includes("/api/quotes/portal/"));
});

test("Notification Bell: enables across CRM, Admin, HR, Manager & ESS roles and syncs across tabs", () => {
  const src = readSrc("src/components/layout/NotificationsBell.tsx");
  assert.equal(/\bisHR\b/.test(src), false);
  assert.ok(src.includes("isAdmin"));
  assert.ok(src.includes("hasHrCapability"));
  assert.ok(src.includes("hasManagerCapability"));
  assert.ok(src.includes("hasEssCapability"));
  assert.ok(src.includes('"crm_hrms_notifications_sync"'));
  assert.ok(src.includes("visibilitychange"));
  for (const entity of [
    "AttendanceRegularization",
    "WorkModeRequest",
    "LeaveRequest",
    "LeaveBalance",
    "CompOffRecord",
    "Expense",
    "PayrollPeriod",
    "Payslip",
  ]) {
    assert.ok(src.includes(`case "${entity}":`), `Missing HRMS entity case ${entity}`);
  }
});
