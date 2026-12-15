import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PERMISSIONS } from "../src/lib/permissions/permissions.ts";
import { getRoutePermissionRule } from "../src/lib/permissions/routePermissions.ts";
import { formatMultiCurrencyTotal } from "../src/features/crm/utils/formatters.ts";

const root = path.resolve(import.meta.dirname, "..");
const readSrc = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

test("P2.8: all CRM export/PDF services use triggerApiDownload/apiDownloadBlob and avoid raw fetch()", () => {
  const serviceFiles = [
    "src/features/crm/activities/activitiesService.ts",
    "src/features/crm/companies/companiesService.ts",
    "src/features/crm/contacts/contactsService.ts",
    "src/features/crm/deals/dealsService.ts",
    "src/features/crm/products/productsService.ts",
    "src/features/crm/quotations/quotationsService.ts",
    "src/features/crm/quotations/salesOrdersService.ts",
    "src/features/crm/tasks/tasksService.ts",
    "src/features/admin/auditLogsService.ts",
  ];

  for (const file of serviceFiles) {
    const src = readSrc(file);
    assert.ok(
      src.includes("triggerApiDownload("),
      `${file} should call triggerApiDownload()`,
    );
    assert.equal(
      /\bfetch\s*\(/.test(src),
      false,
      `${file} must not invoke raw fetch()`,
    );
  }
});

test("P2.9: formatMultiCurrencyTotal avoids fake USD fallback on mixed currencies", () => {
  for (const mixed of ["ALL", "all", "MIXED", "", null, undefined]) {
    const label = formatMultiCurrencyTotal(125000, mixed);
    assert.ok(label.includes("Mixed Currencies"));
    assert.equal(label.includes("USD"), false);
    assert.equal(label.includes("$"), false);
  }

  const singleInr = formatMultiCurrencyTotal(5000, "INR");
  assert.ok(singleInr.includes("₹"));
});

test("P2.9: dead reportsService.ts is removed and Reports CSV exports are permission-gated", () => {
  assert.equal(
    fs.existsSync(path.join(root, "src/features/crm/reports/reportsService.ts")),
    false,
  );
  const reportsPage = readSrc("src/app/(protected)/crm/reports/page.tsx");
  assert.ok(reportsPage.includes("taskPerms.canExport"));
  assert.ok(reportsPage.includes("activityPerms.canExport"));
  assert.equal(reportsPage.includes('|| "USD"'), false);
});

test("P2.10: CRM list views use Suspense, useCrmSearchParamsSync, debounced search, and paginated lookups", () => {
  const syncedPages = [
    "src/app/(protected)/crm/quotations/page.tsx",
    "src/app/(protected)/crm/sales-orders/page.tsx",
    "src/app/(protected)/crm/contacts/page.tsx",
    "src/app/(protected)/crm/companies/page.tsx",
    "src/app/(protected)/crm/deals/page.tsx",
    "src/app/(protected)/crm/leads/page.tsx",
    "src/features/crm/products/components/ProductsWorkspaceClient.tsx",
    "src/features/crm/tasks/components/TasksWorkspaceClient.tsx",
    "src/features/crm/activities/components/ActivitiesWorkspaceClient.tsx",
    "src/app/(protected)/admin/audit-logs/page.tsx",
  ];

  for (const file of syncedPages) {
    const src = readSrc(file);
    assert.ok(
      src.includes("useCrmSearchParamsSync("),
      `${file} should wire useCrmSearchParamsSync`,
    );
    assert.ok(
      src.includes("useDebouncedValue("),
      `${file} should debounce search inputs`,
    );
  }

  const lookupConsumers = [
    "src/app/(protected)/crm/quotations/page.tsx",
    "src/app/(protected)/crm/contacts/page.tsx",
    "src/features/crm/deals/DealFormModal.tsx",
    "src/app/(protected)/crm/leads/page.tsx",
    "src/app/(protected)/crm/leads/[id]/page.tsx",
    "src/features/crm/dashboard/ProductsAnalyticsDashboard.tsx",
    "src/features/crm/components/CrmActionModals.tsx",
  ];
  for (const file of lookupConsumers) {
    assert.ok(
      readSrc(file).includes("AsyncCrmLookupSelect"),
      `${file} should use AsyncCrmLookupSelect for cross-entity lookups`,
    );
  }
});

test("P3.11: Audit Logs route, export permission, sidebar link, and Leads 360/bulk/import/restore flows are wired", () => {
  assert.equal(PERMISSIONS.AUDIT_LOGS_EXPORT, "audit_logs.export");
  const auditRule = getRoutePermissionRule("/admin/audit-logs");
  assert.ok(auditRule);
  assert.deepEqual(auditRule.anyOf, ["audit_logs.view"]);

  const sidebar = readSrc("src/components/layout/AppSidebar.tsx");
  assert.ok(sidebar.includes('"/admin/audit-logs"'));
  assert.ok(sidebar.includes('"audit_logs.view"'));

  const auditPage = readSrc("src/app/(protected)/admin/audit-logs/page.tsx");
  assert.ok(auditPage.includes("exportAuditLogsCsv"));
  assert.ok(auditPage.includes("React.Suspense"));

  const leadsService = readSrc("src/features/crm/leads/leadsService.ts");
  for (const fn of [
    "getLeadById",
    "importLeads",
    "bulkAssignLeads",
    "restoreLead",
    "addLeadNote",
    "addLeadFollowUp",
    "attachLeadDocument",
    "getLeadTimeline",
  ]) {
    assert.ok(leadsService.includes(`function ${fn}`), `leadsService missing ${fn}`);
  }

  const leadDetailPage = readSrc("src/app/(protected)/crm/leads/[id]/page.tsx");
  assert.ok(leadDetailPage.includes("LeadDetail360Page"));
  assert.ok(leadDetailPage.includes("addLeadFollowUp"));
  assert.ok(leadDetailPage.includes("attachLeadDocument"));

  const leadsPage = readSrc("src/app/(protected)/crm/leads/page.tsx");
  assert.ok(leadsPage.includes("Bulk Assign"));
  assert.ok(leadsPage.includes("Import Leads"));
  assert.ok(leadsPage.includes("deletedOnly"));

  const quotesPage = readSrc("src/app/(protected)/crm/quotations/page.tsx");
  assert.ok(quotesPage.includes("currentApprovalTier"));
  assert.ok(quotesPage.includes("requiredApprovalTiers"));
});
