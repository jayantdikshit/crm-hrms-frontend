import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const readSrc = (rel: string) =>
  fs.readFileSync(path.join(root, rel), "utf8").replace(/\r\n/g, "\n");

if (typeof module.registerHooks === "function") {
  module.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith("@/")) {
        const rel = specifier.slice(2);
        const candidates = [
          path.join(root, "src", `${rel}.ts`),
          path.join(root, "src", `${rel}.tsx`),
          path.join(root, "src", rel, "index.ts"),
        ];
        for (const candidate of candidates) {
          if (fs.existsSync(candidate)) {
            return nextResolve(pathToFileURL(candidate).href, context);
          }
        }
      }
      return nextResolve(specifier, context);
    },
  });
}

const { ApiError } = await import("../src/lib/error/apiError.ts");
const {
  getDashboardKpis,
  getDailySummary,
  getFunnelData,
  getLeaderboard,
  getSystemUsers,
  getSystemRoles,
  getGovernanceAuditLogs,
  getEmployeesCount,
  getEmployeesList,
  getDepartmentsList,
  getDesignationsList,
  getAllPermissionsCatalog,
  getBranchesList,
  getTeamsList,
  getSalesDashboard,
  getDashboardForecast,
  getDashboardQuota,
  getAuditLogsTotalCount,
} = await import("../src/features/dashboard/dashboardService.ts");
const { getContactsCompaniesDashboard } = await import(
  "../src/features/crm/dashboard/analyticsService.ts"
);
const { getProductsAnalyticsDashboard } = await import(
  "../src/features/crm/products/productsService.ts"
);
const { resolveCrmBreadcrumbHref } = await import(
  "../src/lib/workspace/workspaceState.ts"
);

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("M1.1: Dashboard and CRM analytics read services propagate API failures instead of swallowing into null/[]/0", async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async () =>
    jsonResponse({ message: "Upstream database failure" }, 500)) as typeof fetch;

  try {
    const failingCalls: Array<[string, () => Promise<unknown>]> = [
      ["getDashboardKpis", () => getDashboardKpis()],
      ["getDailySummary", () => getDailySummary()],
      ["getFunnelData", () => getFunnelData()],
      ["getLeaderboard", () => getLeaderboard()],
      ["getSystemUsers", () => getSystemUsers()],
      ["getSystemRoles", () => getSystemRoles()],
      ["getDepartmentsList", () => getDepartmentsList()],
      ["getDesignationsList", () => getDesignationsList()],
      ["getAllPermissionsCatalog", () => getAllPermissionsCatalog()],
      ["getBranchesList", () => getBranchesList()],
      ["getSalesDashboard", () => getSalesDashboard({ period: "month" })],
      ["getDashboardForecast", () => getDashboardForecast()],
      ["getDashboardQuota", () => getDashboardQuota({ year: 2026 })],
      ["getAuditLogsTotalCount", () => getAuditLogsTotalCount()],
      ["getContactsCompaniesDashboard", () => getContactsCompaniesDashboard()],
      ["getProductsAnalyticsDashboard", () => getProductsAnalyticsDashboard()],
    ];

    for (const [name, fn] of failingCalls) {
      await assert.rejects(
        fn,
        (err: unknown) =>
          err instanceof ApiError &&
          err.status === 500 &&
          err.message === "Upstream database failure",
        `${name} must propagate 500 ApiError`,
      );
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("M1.2: Transient dashboard failure hits Promise.allSettled error path, preserves partial successes, and recovers on retry", async () => {
  const originalFetch = globalThis.fetch;
  let attempt = 0;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    attempt += 1;

    // First pass: /analytics/kpis succeeds, /analytics/funnel fails 500, /analytics/sales-dashboard fails 503
    if (url.includes("/analytics/kpis")) {
      return jsonResponse({
        success: true,
        data: {
          leadMetrics: { totalLeads: 12, newLeads: 3 },
          dealMetrics: { totalDeals: 4, openDeals: 2, winRate: 50 },
          activityMetrics: { tasksOverdue: 0 },
        },
      });
    }
    if (url.includes("/analytics/funnel")) {
      if (attempt <= 3) {
        return jsonResponse({ message: "Funnel telemetry timeout" }, 500);
      }
      return jsonResponse({
        success: true,
        data: { leadFunnel: { stages: [] }, dealPipeline: { stages: [] } },
      });
    }
    if (url.includes("/analytics/sales-dashboard")) {
      if (attempt <= 3) {
        return jsonResponse({ message: "Sales service restarting" }, 503);
      }
      return jsonResponse({
        success: true,
        data: { roleView: "PERSONAL", period: { currency: "USD" } },
      });
    }
    return jsonResponse({ success: true, data: null });
  }) as typeof fetch;

  try {
    // 1. Initial partial failure in HomePage Promise.allSettled pattern
    const [kpiRes, funnelRes] = await Promise.allSettled([
      getDashboardKpis(),
      getFunnelData(),
    ]);
    assert.equal(kpiRes.status, "fulfilled");
    assert.equal(funnelRes.status, "rejected");
    assert.equal((funnelRes as PromiseRejectedResult).reason.message, "Funnel telemetry timeout");

    // 2. SalesDealsDashboard Promise.allSettled catches rejected getSalesDashboard -> enters error state
    const [salesFirst] = await Promise.allSettled([
      getSalesDashboard({ period: "month" }),
    ]);
    assert.equal(salesFirst.status, "rejected");

    // 3. Retry issues new requests and recovers cleanly after transient errors clear
    const [funnelRetry, salesRetry] = await Promise.allSettled([
      getFunnelData(),
      getSalesDashboard({ period: "month" }),
    ]);
    assert.equal(funnelRetry.status, "fulfilled");
    assert.deepEqual(funnelRetry.value, {
      leadFunnel: { stages: [] },
      dealPipeline: { stages: [] },
    });
    assert.equal(salesRetry.status, "fulfilled");
    assert.deepEqual(salesRetry.value, {
      roleView: "PERSONAL",
      period: { currency: "USD" },
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("M1.3: Genuinely empty 200 responses resolve cleanly and preserved non-dashboard fallbacks retain behavior", async () => {
  const originalFetch = globalThis.fetch;

  try {
    // Empty 200 responses resolve to clean empty values (no false error state)
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/analytics/sales-dashboard")) {
        return jsonResponse({ success: true, data: null });
      }
      if (url.includes("/analytics/products-dashboard")) {
        return jsonResponse({ success: true, data: null });
      }
      if (url.includes("/analytics/contacts-companies")) {
        return jsonResponse({ success: true, data: null });
      }
      if (url.includes("/departments")) {
        return jsonResponse({ success: true, data: [] });
      }
      return jsonResponse({ success: true, data: [] });
    }) as typeof fetch;

    assert.equal(await getSalesDashboard({ period: "month" }), null);
    assert.equal(await getProductsAnalyticsDashboard(), null);
    assert.equal(await getContactsCompaniesDashboard(), null);
    assert.deepEqual(await getDepartmentsList(), []);

    // Preserved non-dashboard fallbacks: getGovernanceAuditLogs, getEmployeesCount, getEmployeesList, getTeamsList
    globalThis.fetch = (async () =>
      jsonResponse({ message: "Temporary failure" }, 500)) as typeof fetch;

    assert.deepEqual(await getGovernanceAuditLogs(), []);
    assert.equal(await getEmployeesCount(), 0);
    assert.deepEqual(await getEmployeesList(), []);
    assert.deepEqual(await getTeamsList(), []);
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Verify HomePage & ReportsPage expose retry banners for propagated errors
  const homeSrc = readSrc("src/app/(protected)/page.tsx");
  const reportsSrc = readSrc("src/app/(protected)/crm/reports/page.tsx");
  const rolesPageSrc = readSrc("src/app/(protected)/admin/roles/page.tsx");
  assert.ok(homeSrc.includes("governanceError"));
  assert.ok(reportsSrc.includes("isFunnelError"));
  assert.ok(reportsSrc.includes("isLeaderboardError"));
  assert.ok(reportsSrc.includes("isForecastError"));
  assert.ok(rolesPageSrc.includes("usersQuery.isError"));
});

test("L1: CRM breadcrumb never generates href='/crm', uses permitted landing route, and renders non-clickable text when none exists", () => {
  // Valid CRM permission -> links to permitted CRM landing route (never `/crm`)
  const salesExecHref = resolveCrmBreadcrumbHref(["deals.view"], false);
  assert.equal(salesExecHref, "/crm/deals");
  assert.notEqual(salesExecHref, "/crm");

  const multiCrmHref = resolveCrmBreadcrumbHref(["leads.view", "deals.view"], false);
  assert.equal(multiCrmHref, "/crm/leads");

  // Super Admin -> links to /crm/leads
  assert.equal(resolveCrmBreadcrumbHref([], true), "/crm/leads");

  // No valid CRM landing route -> null (renders non-clickable span instead of 404 /crm or /)
  assert.equal(resolveCrmBreadcrumbHref([], false), null);
  assert.equal(resolveCrmBreadcrumbHref(["employees.view"], false), null);

  // Breadcrumbs component uses SEGMENT_LABELS.crm = "CRM" and never renders Link href="/crm"
  const breadcrumbsSrc = readSrc("src/components/layout/Breadcrumbs.tsx");
  assert.ok(breadcrumbsSrc.includes('crm: "CRM"'));
  assert.ok(breadcrumbsSrc.includes("resolveCrmBreadcrumbHref("));
  assert.ok(breadcrumbsSrc.includes('href === "/crm" ? ('));
  assert.ok(breadcrumbsSrc.includes("crmRootHref ? ("));
  // Preserves HR, Admin, and Manager breadcrumb rules
  assert.ok(breadcrumbsSrc.includes('href === "/hr" || href === "/admin"'));
  assert.ok(breadcrumbsSrc.includes("isManagerHrRoot"));
});
