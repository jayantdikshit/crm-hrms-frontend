import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../../../..");
const readSrc = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("1. Canonical Module 5.9 RBAC permission keys and legacy aliases are preserved in permissions.ts", () => {
  const content = readSrc("src/lib/permissions/permissions.ts");
  for (const key of [
    '"products.view"',
    '"products.create"',
    '"products.edit"',
    '"products.delete"',
    '"products.export"',
    '"products.cost.view"',
    '"products.margin.view"',
    '"products.floor_price.view"',
    '"products.pricing.manage"',
    '"products.discount.approve"',
    '"products.price.override"',
    '"products.analytics.view"',
    '"PRODUCT_READ"',
    '"PRODUCT_CREATE"',
    '"PRODUCT_UPDATE"',
    '"PRODUCT_DELETE"',
  ]) {
    assert.ok(content.includes(key), `Missing permission key ${key}`);
  }
});

test("2. usePermissions exposes granular products capabilities without role-name cost/margin shortcuts", () => {
  const hook = readSrc("src/hooks/usePermissions.ts");
  assert.ok(hook.includes("canViewCost: hasPermission(PERMISSIONS.PRODUCTS_COST_VIEW)"));
  assert.ok(hook.includes("canViewMargin: hasPermission(PERMISSIONS.PRODUCTS_MARGIN_VIEW)"));
  assert.ok(
    hook.includes("canViewFloorPrice: hasPermission(PERMISSIONS.PRODUCTS_FLOOR_PRICE_VIEW)")
  );
  assert.ok(
    hook.includes("canManagePricing: hasPermission(PERMISSIONS.PRODUCTS_PRICING_MANAGE)")
  );
  assert.ok(
    hook.includes("canApproveDiscount: hasPermission(PERMISSIONS.PRODUCTS_DISCOUNT_APPROVE)")
  );
  assert.ok(
    hook.includes("canViewAnalytics: hasPermission(PERMISSIONS.PRODUCTS_ANALYTICS_VIEW)")
  );
});

test("3. Products service & modal use canonical CreateProductDto fields (no broken billingFrequency)", () => {
  const formModal = readSrc("src/features/crm/products/components/ProductFormModal.tsx");
  const service = readSrc("src/features/crm/products/productsService.ts");

  assert.ok(!formModal.includes("billingFrequency"));
  assert.ok(!service.includes("billingFrequency"));
  assert.ok(formModal.includes("categoryId"));
  assert.ok(formModal.includes("pricingType"));
  assert.ok(formModal.includes("billingCycle"));
  assert.ok(service.includes("/products/active"));
  assert.ok(service.includes("/products/calculate-price"));
  assert.ok(service.includes("/products/discount-approvals"));
  assert.ok(service.includes("/analytics/products-dashboard"));
});

test("4. Products workspace & DiscountApprovalsPanel enforce RBAC, separation-of-duties & INR/currency formatting", () => {
  const workspace = readSrc("src/features/crm/products/components/ProductsWorkspaceClient.tsx");
  const approvals = readSrc("src/features/crm/products/components/DiscountApprovalsPanel.tsx");
  const formatters = readSrc("src/features/crm/utils/formatters.ts");

  assert.ok(workspace.includes("canCreateItem"));
  assert.ok(workspace.includes("canEditMeta"));
  assert.ok(workspace.includes("canRevisePricing"));
  assert.ok(workspace.includes("canDeleteItem"));
  assert.ok(workspace.includes("canExportCatalog"));
  assert.ok(workspace.includes("formatCurrencyAmount"));
  assert.ok(!workspace.includes('$"'));

  assert.ok(approvals.includes("req.requestedBy === currentUserId"));
  assert.ok(approvals.includes("!isOwnRequest || isSuperAdmin"));
  assert.ok(formatters.includes('upper === "INR" ? "en-IN" : "en-US"'));
});

test("5. ProductsAnalyticsDashboard enforces HR isolation, React hook safety & mounts on Home and Reports", () => {
  const dash = readSrc("src/features/crm/dashboard/ProductsAnalyticsDashboard.tsx");
  const homePage = readSrc("src/app/(protected)/page.tsx");
  const reportsPage = readSrc("src/app/(protected)/crm/reports/page.tsx");

  const useMemoIdx = dash.indexOf("const scopeHeader = React.useMemo(");
  const earlyReturnMatch = /\r?\n\s*if \(!canRenderDashboard\) \{\r?\n\s*return null;/.exec(dash);
  assert.ok(dash.includes("crmWorkspaceActive && canAccessProductsAnalytics"));
  assert.ok(useMemoIdx !== -1 && earlyReturnMatch !== null);
  assert.ok(
    useMemoIdx < earlyReturnMatch.index,
    "React.useMemo must appear before component return null"
  );

  assert.ok(homePage.includes("<ProductsAnalyticsDashboard />"));
  assert.ok(reportsPage.includes("<ProductsAnalyticsDashboard />"));
});

test("6. Deals & Quotations integrate active Products catalog and CPQ preview", () => {
  const deal360 = readSrc("src/app/(protected)/crm/deals/[id]/page.tsx");
  const dealModal = readSrc("src/features/crm/deals/DealFormModal.tsx");
  const quotesPage = readSrc("src/app/(protected)/crm/quotations/page.tsx");
  const quotesService = readSrc("src/features/crm/quotations/quotationsService.ts");

  assert.ok(dealModal.includes("getProductsPaginated"));
  assert.ok(dealModal.includes("AsyncCrmLookupSelect"));
  assert.ok(deal360.includes("getActiveCatalogProducts"));
  assert.ok(dealModal.includes("calculateCpqPrice"));
  assert.ok(quotesPage.includes("calculateCpqPrice"));
  assert.ok(quotesPage.includes("getProductsPaginated"));
  assert.ok(quotesPage.includes("AsyncCrmLookupSelect"));
  assert.ok(quotesService.includes("/quotes/${id}/approval"));
});
