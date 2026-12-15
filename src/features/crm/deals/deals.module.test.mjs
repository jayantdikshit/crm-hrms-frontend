import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../../../..");

const readSrc = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("1. Canonical Deal & Sales RBAC permission keys and legacy aliases are preserved in permissions.ts", () => {
  const content = readSrc("src/lib/permissions/permissions.ts");
  for (const key of [
    '"deals.view"',
    '"deals.create"',
    '"deals.edit"',
    '"deals.delete"',
    '"deals.assign"',
    '"deals.approve"',
    '"deals.export"',
    '"sales.reports.view"',
    '"sales.performance.view"',
    '"sales.targets.view"',
    '"sales.targets.manage"',
    '"DEAL_READ"',
    '"DEAL_CREATE"',
  ]) {
    assert.ok(content.includes(key), `Missing permission key ${key}`);
  }
});

test("2. AppSidebar allows Sales roles into Analytics & Reports via sales.* permissions", () => {
  const sidebar = readSrc("src/components/layout/AppSidebar.tsx");
  assert.ok(sidebar.includes('"sales.reports.view"'));
  assert.ok(sidebar.includes('"sales.performance.view"'));
  assert.ok(sidebar.includes('"sales.targets.view"'));
  assert.ok(sidebar.includes('"reports.view"'));
});

test("3. Deal types define all 7 canonical backend pipeline stages and use amount (not value-only)", () => {
  const typesFile = readSrc("src/features/crm/deals/types.ts");
  for (const stage of [
    '"NEW"',
    '"QUALIFIED"',
    '"DEMO_MEETING"',
    '"PROPOSAL_SENT"',
    '"NEGOTIATION"',
    '"CLOSED_WON"',
    '"CLOSED_LOST"',
  ]) {
    assert.ok(typesFile.includes(stage), `Missing canonical stage ${stage}`);
  }
  assert.ok(typesFile.includes("amount: number;"));
});

test("4. Hardcoded fake dashboard/report numbers have been eliminated", () => {
  assert.equal(
    fs.existsSync(path.join(root, "src/features/crm/reports/reportsService.ts")),
    false,
  );
  const reportsPage = readSrc("src/app/(protected)/crm/reports/page.tsx");
  const kpiGrid = readSrc("src/features/dashboard/components/ExecutiveKpiGrid.tsx");
  const cockpit = readSrc("src/features/dashboard/components/DailyActionCockpit.tsx");
  const funnel = readSrc("src/features/dashboard/components/FunnelAndPipelineView.tsx");
  const homePage = readSrc("src/app/(protected)/page.tsx");
  const dashService = readSrc("src/features/dashboard/dashboardService.ts");

  assert.ok(!reportsPage.includes("245000"));
  assert.ok(!reportsPage.includes("480000"));
  assert.ok(!reportsPage.includes("Industry benchmark"));
  assert.ok(!kpiGrid.includes("?? 4"));
  assert.ok(!kpiGrid.includes("across 3 branches"));
  assert.ok(!cockpit.includes("Port 3000 / 3001"));
  assert.ok(!funnel.includes('stage: "new", count: 3'));
  assert.ok(!homePage.includes("totalAuditLogs={305}"));
  assert.ok(!dashService.includes("return 7;"));
});

test("5. Deals Kanban routes terminal stages through Close/Reopen workflows and links to Deal 360", () => {
  const dealsPage = readSrc("src/app/(protected)/crm/deals/page.tsx");
  const deal360Page = readSrc("src/app/(protected)/crm/deals/[id]/page.tsx");
  const contact360 = readSrc("src/app/(protected)/crm/contacts/[id]/page.tsx");
  const company360 = readSrc("src/app/(protected)/crm/companies/[id]/page.tsx");
  const leadsPage = readSrc("src/app/(protected)/crm/leads/page.tsx");

  assert.ok(dealsPage.includes("CloseDealModal"));
  assert.ok(dealsPage.includes("ReopenDealModal"));
  assert.ok(dealsPage.includes("ApproveDealModal"));
  assert.ok(dealsPage.includes("BulkAssignDealsModal"));
  assert.ok(dealsPage.includes("/crm/deals/${id}"));
  assert.ok(deal360Page.includes('"overview"') && deal360Page.includes('"audit"'));
  assert.ok(contact360.includes("/crm/deals/${d.id}"));
  assert.ok(company360.includes("/crm/deals/${d.id}"));
  assert.ok(leadsPage.includes("convertLead"));
});

test("6. assignDealOwner uses PATCH /deals/:id/owner with optional reason and exportDealsCsv uses triggerApiDownload('/deals/export/csv')", () => {
  const dealsService = readSrc("src/features/crm/deals/dealsService.ts");
  const deal360Page = readSrc("src/app/(protected)/crm/deals/[id]/page.tsx");
  const dealsPage = readSrc("src/app/(protected)/crm/deals/page.tsx");

  assert.ok(dealsService.includes("`/deals/${id}/owner`"));
  assert.ok(!dealsService.includes("`/deals/${id}/assign`"));
  assert.ok(dealsService.includes("reason?.trim()"));
  assert.ok(dealsService.includes("triggerApiDownload("));
  assert.ok(dealsService.includes('"/deals/export/csv"'));
  assert.ok(!dealsService.includes("/api/v1/deals/export/csv"));
  assert.ok(deal360Page.includes("assignDealOwner(deal.id, newOwnerId, reason)"));
  assert.match(dealsPage, /assignDealOwner\(\s*assignDealTarget\.id \|\| assignDealTarget\._id \|\| "",\s*newOwnerId,\s*reason/);
});
