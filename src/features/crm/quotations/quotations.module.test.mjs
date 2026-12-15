import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const ROOT = path.resolve(process.cwd(), "src");

function readSrc(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Quotations, Portal, Contacts/Companies Contracts & Multi-Currency Audit Fixes", () => {
  it("F-05 & F-16: Quotations service & page support full lifecycle actions and customer portal page", () => {
    const svc = readSrc("features/crm/quotations/quotationsService.ts");
    for (const fn of [
      "getQuotationsPaginated",
      "getQuotationById",
      "updateQuotation",
      "deleteQuotation",
      "sendQuotationEmail",
      "resendQuotationEmail",
      "duplicateQuotation",
      "getQuotationRevisions",
      "spawnQuotationRevision",
      "extendQuotationValidity",
      "convertQuotationToOrder",
      "getQuotationEmails",
    ]) {
      assert.ok(svc.includes(`export async function ${fn}`), `Missing ${fn} in quotationsService.ts`);
    }

    const portalPage = readSrc("app/portal/quotes/[token]/page.tsx");
    assert.ok(portalPage.includes("/api/quotes/portal/"), "Portal page must query unversioned /api/quotes/portal/");
    assert.ok(portalPage.includes("/respond"), "Portal page must submit respond action");
  });

  it("F-06: Deal modals match backend Create/Update/Close/Reopen DTO constraints", () => {
    const formModal = readSrc("features/crm/deals/DealFormModal.tsx");
    assert.ok(formModal.includes("Math.min(99,"), "Probability must cap at 99");
    assert.ok(formModal.includes("!isEdit && canAssign && ownerId"), "UpdateDealDto must not receive ownerId");

    const actionModals = readSrc("features/crm/deals/DealActionModals.tsx");
    assert.ok(!actionModals.includes("actualCloseDate:"), "CloseDealDto must not receive actualCloseDate");
    assert.ok(actionModals.includes("reopenReason.trim().length < 5"), "ReopenReason must require min 5 chars");
  });

  it("F-13: Contact/Company document download reads downloadUrl ?? url and Company/Deal 360 use quoteNumber", () => {
    const contactsSvc = readSrc("features/crm/contacts/contactsService.ts");
    const companiesSvc = readSrc("features/crm/companies/companiesService.ts");
    assert.ok(contactsSvc.includes("unwrapped.downloadUrl ?? unwrapped.url"));
    assert.ok(companiesSvc.includes("unwrapped.downloadUrl ?? unwrapped.url"));

    const company360 = readSrc("app/(protected)/crm/companies/[id]/page.tsx");
    const deal360 = readSrc("app/(protected)/crm/deals/[id]/page.tsx");
    assert.ok(company360.includes("q.quoteNumber") && !company360.includes("q.quotationNumber"));
    assert.ok(deal360.includes("q.quoteNumber") && !deal360.includes("q.quotationNumber"));
  });

  it("F-14 & F-15 & F-18: Home page respects effectiveWorkspace CRM visibility, reports separate currencies, and route permissions match backend keys", () => {
    const homePage = readSrc("app/(protected)/page.tsx");
    assert.ok(homePage.includes('effectiveWorkspace !== "hr"'));

    assert.equal(
      fs.existsSync(path.join(ROOT, "features/crm/reports/reportsService.ts")),
      false,
    );
    const reportsPage = readSrc("app/(protected)/crm/reports/page.tsx");
    assert.ok(!reportsPage.includes('|| "USD"'));
    assert.ok(reportsPage.includes("revenueByCurrency"));

    const routePerms = readSrc("lib/permissions/routePermissions.ts");
    assert.ok(routePerms.includes('"quotations.view"'));
    assert.ok(routePerms.includes('"sales_orders.view"'));
  });
});
