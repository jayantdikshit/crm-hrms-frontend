import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../../../..");

const readSrc = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

function collectSourceFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      results.push(full);
    }
  }
  return results;
}

test("1. RBAC permissions, routes, and Business Head persona alignment exist", () => {
  const perms = readSrc("src/lib/permissions/permissions.ts");
  for (const key of [
    '"sales_orders.view"',
    '"sales_orders.edit"',
    '"sales_orders.export"',
    '"employees.transfer"',
  ]) {
    assert.ok(perms.includes(key), `Missing permission key ${key}`);
  }

  const routes = readSrc("src/lib/permissions/routePermissions.ts");
  assert.ok(routes.includes('"/crm/sales-orders"'));
  assert.ok(routes.includes('"sales_orders.view"'));

  const useAuth = readSrc("src/hooks/useAuth.ts");
  assert.ok(useAuth.includes("isBusinessHead"));
  assert.ok(useAuth.includes('"business-head"'));

  const usePermissions = readSrc("src/hooks/usePermissions.ts");
  assert.ok(usePermissions.includes('"BUSINESS_HEAD"'));
  assert.ok(usePermissions.includes("salesOrders"));
  assert.ok(usePermissions.includes("canTransfer"));

  const assignRoleModal = readSrc(
    "src/features/dashboard/components/AssignRoleModal.tsx",
  );
  assert.ok(assignRoleModal.includes("Single Active Business Head"));
});

test("2. Unversioned API client bypass handles /sales-orders and SalesOrdersPage enforces transitions", () => {
  const apiClient = readSrc("src/lib/api/apiClient.ts");
  assert.ok(apiClient.includes("sales-orders"));

  const salesOrdersPage = readSrc("src/app/(protected)/crm/sales-orders/page.tsx");
  assert.ok(salesOrdersPage.includes("PENDING_FULFILLMENT"));
  assert.ok(salesOrdersPage.includes("PARTIALLY_DELIVERED"));
  assert.ok(salesOrdersPage.includes("listSalesOrders"));
  assert.ok(salesOrdersPage.includes("exportSalesOrdersCsv"));
});

test("3. Role-wise dashboards, non-impersonation drill-down, and annual/monthly quota UI are wired", () => {
  const salesDash = readSrc(
    "src/features/crm/dashboard/SalesDealsDashboard.tsx",
  );
  assert.ok(salesDash.includes("SalesHierarchyDrilldownView"));
  assert.ok(salesDash.includes("SalesHierarchyTree"));
  assert.ok(salesDash.includes("RoleWiseSalesOverview"));
  assert.ok(salesDash.includes("QuotaTargetComparisonPanel"));
  assert.ok(salesDash.includes("BUSINESS_HEAD"));
  assert.ok(salesDash.includes("scopeMode"));

  const drilldownView = readSrc(
    "src/features/crm/dashboard/SalesHierarchyDrilldownView.tsx",
  );
  assert.ok(drilldownView.includes("No Impersonation"));
  assert.ok(drilldownView.includes("hierarchyPath"));

  const quotaPanel = readSrc(
    "src/features/crm/dashboard/QuotaTargetComparisonPanel.tsx",
  );
  assert.ok(quotaPanel.includes("Annual Target Only"));
});

test("4. Employee transfer and direct-report handover modals are wired into HR directory", () => {
  const employeesPage = readSrc("src/app/(protected)/hr/employees/page.tsx");
  assert.ok(employeesPage.includes("TransferEmployeeModal"));
  assert.ok(employeesPage.includes("ReassignDirectReportsModal"));
  assert.ok(employeesPage.includes("PERMISSIONS.EMPLOYEES_TRANSFER"));
});

test("5. UI/UX hygiene: uncontrolled DataTable pagination, /crm breadcrumbs, and zero browser confirm dialogs", () => {
  const dataTable = readSrc("src/components/tables/DataTable.tsx");
  assert.ok(dataTable.includes("internalPageIndex"));
  assert.ok(dataTable.includes("overflow-x-visible"));

  const breadcrumbs = readSrc("src/components/layout/Breadcrumbs.tsx");
  assert.ok(breadcrumbs.includes('href === "/crm"'));
  assert.ok(breadcrumbs.includes('"sales-orders"'));

  const files = collectSourceFiles(path.join(root, "src"));
  const confirmViolations = [];
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    if (/(?<![\w.])confirm\(/.test(content) || /window\.confirm\(/.test(content)) {
      confirmViolations.push(path.relative(root, file));
    }
  }
  assert.deepEqual(confirmViolations, []);
});
