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

const { PERMISSIONS } = await import("../src/lib/permissions/permissions.ts");
const { evaluateHomeDashboardDispatch } = await import(
  "../src/lib/workspace/workspaceState.ts"
);
const {
  OPERATIONAL_HRMS_ROUTE_PREFIXES,
  isOperationalHrmsRoute,
  evaluateHrmsEligibility,
} = await import("../src/hooks/useHrmsEligibility.ts");
const { getMyEmployeeProfile } = await import(
  "../src/features/hr/employees/employeesService.ts"
);

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("1 & 2. CRM-only user and HR+CRM user in CRM workspace never fetch HR master data or render HR dashboard cards", () => {
  const crmOnly = evaluateHomeDashboardDispatch({
    isAuthenticated: true,
    isSuperAdmin: false,
    isHrAdmin: false,
    isManager: false,
    isEmployee: false,
    hasHrmsAccess: false,
    hasCrmAccess: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    isResolvingWorkspace: false,
    requiresWorkspaceSelection: false,
    effectiveWorkspace: "crm",
    availableWorkspaces: ["crm"],
    canAccessHrWorkspace: false,
    canAccessManagerWorkspace: false,
    canAccessEssWorkspace: false,
    canAccessCrmWorkspace: true,
  });

  assert.equal(crmOnly.mode, "CRM");
  assert.equal(crmOnly.showCrmDashboard, true);
  assert.equal(crmOnly.canFetchHrDashboardData, false);
  assert.equal(crmOnly.canFetchHrOrgLists, false);
  assert.equal(crmOnly.canFetchCrmDashboardData, true);

  const hrPlusCrmInCrm = evaluateHomeDashboardDispatch({
    isAuthenticated: true,
    isSuperAdmin: false,
    isHrAdmin: true,
    isManager: false,
    isEmployee: true,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    isResolvingWorkspace: false,
    requiresWorkspaceSelection: false,
    effectiveWorkspace: "crm",
    availableWorkspaces: ["hr", "ess", "crm"],
    canAccessHrWorkspace: true,
    canAccessManagerWorkspace: false,
    canAccessEssWorkspace: true,
    canAccessCrmWorkspace: true,
  });

  assert.equal(hrPlusCrmInCrm.mode, "CRM");
  assert.equal(hrPlusCrmInCrm.showCrmDashboard, true);
  assert.equal(hrPlusCrmInCrm.showHrDashboard, false);
  assert.equal(hrPlusCrmInCrm.canFetchHrDashboardData, false);
  assert.equal(hrPlusCrmInCrm.canFetchHrOrgLists, false);
  assert.equal(hrPlusCrmInCrm.canFetchCrmDashboardData, true);

  const homeSrc = readSrc("src/app/(protected)/page.tsx");
  const adminPanelSrc = readSrc(
    "src/features/dashboard/components/AdminOperationsPanel.tsx",
  );
  const execKpiSrc = readSrc(
    "src/features/dashboard/components/ExecutiveKpiGrid.tsx",
  );

  // HomePage gates HR org list fetches strictly on dispatch.canFetchHrOrgLists (excludes showCrmDashboard)
  assert.ok(homeSrc.includes("if (dispatch.canFetchHrOrgLists)"));
  assert.equal(
    homeSrc.includes(
      "dispatch.showSuperAdminDashboard ||\n          dispatch.showHrDashboard ||\n          dispatch.showCrmDashboard",
    ),
    false,
  );
  // CRM cockpit suppresses HR metrics and Directory card explicitly
  assert.ok(homeSrc.includes("includeHrmsMetrics={false}"));
  assert.ok(homeSrc.includes("showDirectoryCard={false}"));

  // AdminOperationsPanel gates employee/dept/branch metrics on includeHrmsMetrics & HR admin access
  assert.ok(
    adminPanelSrc.includes("includeHrmsMetrics") &&
      adminPanelSrc.includes('hasPermission("employees.view")') &&
      adminPanelSrc.includes("canAccessHrAdminData"),
  );
  assert.ok(adminPanelSrc.includes("includeHrmsMetrics && hasPermission(\"departments.view\")"));
  assert.ok(adminPanelSrc.includes("includeHrmsMetrics && hasPermission(\"branches.view\")"));

  // ExecutiveKpiGrid gates Directory Records card behind showDirectoryCard
  assert.ok(execKpiSrc.includes("{showDirectoryCard && ("));
});

test("3 & 4. HR workspace and Super Admin unified dashboard preserve permitted HR & CRM behavior", () => {
  const hrActive = evaluateHomeDashboardDispatch({
    isAuthenticated: true,
    isSuperAdmin: false,
    isHrAdmin: true,
    isManager: false,
    isEmployee: true,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    isResolvingWorkspace: false,
    requiresWorkspaceSelection: false,
    effectiveWorkspace: "hr",
    availableWorkspaces: ["hr", "ess", "crm"],
    canAccessHrWorkspace: true,
    canAccessManagerWorkspace: false,
    canAccessEssWorkspace: true,
    canAccessCrmWorkspace: true,
  });

  assert.equal(hrActive.mode, "HR");
  assert.equal(hrActive.showHrDashboard, true);
  assert.equal(hrActive.showCrmDashboard, false);
  assert.equal(hrActive.canFetchHrDashboardData, true);
  assert.equal(hrActive.canFetchHrOrgLists, true);
  assert.equal(hrActive.canFetchCrmDashboardData, false);

  const superAdmin = evaluateHomeDashboardDispatch({
    isAuthenticated: true,
    isSuperAdmin: true,
    isHrAdmin: true,
    isManager: false,
    isEmployee: false,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    isResolvingWorkspace: false,
    requiresWorkspaceSelection: false,
    effectiveWorkspace: "hr",
    availableWorkspaces: [],
    canAccessHrWorkspace: false,
    canAccessManagerWorkspace: false,
    canAccessEssWorkspace: false,
    canAccessCrmWorkspace: false,
  });

  assert.equal(superAdmin.mode, "SUPER_ADMIN");
  assert.equal(superAdmin.showSuperAdminDashboard, true);
  assert.equal(superAdmin.canFetchHrDashboardData, true);
  assert.equal(superAdmin.canFetchHrOrgLists, true);
  assert.equal(superAdmin.canFetchCrmDashboardData, true);

  const adminPanelSrc = readSrc(
    "src/features/dashboard/components/AdminOperationsPanel.tsx",
  );
  const execKpiSrc = readSrc(
    "src/features/dashboard/components/ExecutiveKpiGrid.tsx",
  );
  assert.ok(adminPanelSrc.includes("includeHrmsMetrics = true"));
  assert.ok(execKpiSrc.includes("showDirectoryCard = true"));
});

test("5. HR dashboard removes dead expense permissions and never links HR users to ESS /expenses", () => {
  const hrKpiSrc = readSrc("src/features/dashboard/components/HrKpiGrid.tsx");
  const hrWorkforceSrc = readSrc(
    "src/features/dashboard/components/HrWorkforceOverview.tsx",
  );
  const essCockpitSrc = readSrc(
    "src/features/dashboard/components/EmployeeSelfServiceCockpit.tsx",
  );

  // Dead non-backend keys removed from HR dashboard
  assert.equal(hrKpiSrc.includes("expenses.view_all"), false);
  assert.equal(hrKpiSrc.includes("expenses.approve"), false);
  assert.equal(hrWorkforceSrc.includes("expenses.view_all"), false);
  assert.equal(hrWorkforceSrc.includes("expenses.approve"), false);

  // Canonical expense keys verified against PERMISSIONS and ROUTE_PERMISSIONS["/hr/expenses"]
  assert.ok(hrKpiSrc.includes("PERMISSIONS.EXPENSES_VIEW"));
  assert.equal(hrKpiSrc.includes("PERMISSIONS.EXPENSES_MANAGER_APPROVE"), false);
  assert.ok(hrKpiSrc.includes("PERMISSIONS.EXPENSES_HR_APPROVE"));
  assert.ok(hrKpiSrc.includes("PERMISSIONS.EXPENSES_REIMBURSE"));

  // HR dashboard components do not link to personal ESS /expenses
  assert.equal(hrKpiSrc.includes('href="/expenses"'), false);
  assert.equal(hrWorkforceSrc.includes('href: "/expenses"'), false);

  // ESS personal expense link remains preserved in EmployeeSelfServiceCockpit
  assert.ok(essCockpitSrc.includes('href="/expenses"'));
  assert.ok(essCockpitSrc.includes("PERMISSIONS.EXPENSES_VIEW_OWN"));
});

test("6. All five previously missing HR operational routes enforce HRMS restrictions while ESS /expenses & /payslips remain exempt", () => {
  for (const route of [
    "/hr/schedules",
    "/hr/departments",
    "/hr/designations",
    "/hr/branches",
    "/hr/teams",
  ]) {
    assert.equal(
      (OPERATIONAL_HRMS_ROUTE_PREFIXES as readonly string[]).includes(route),
      true,
      `Expected ${route} to be listed in OPERATIONAL_HRMS_ROUTE_PREFIXES`,
    );
    assert.equal(isOperationalHrmsRoute(route), true);
    assert.equal(isOperationalHrmsRoute(`${route}/nested`), true);
  }

  // Personal ESS routes for offboarded read-only history remain outside OPERATIONAL_HRMS_ROUTE_PREFIXES
  assert.equal(isOperationalHrmsRoute("/expenses"), false);
  assert.equal(isOperationalHrmsRoute("/payslips"), false);
});

test("7 & 8. /employees/me transient errors fail closed with retry UI while legitimate 404 unlinked HR admin remains eligible", async () => {
  const originalFetch = globalThis.fetch;

  // 7a. Real getMyEmployeeProfile service distinguishes 404 (null) from 500/network (throws)
  try {
    globalThis.fetch = (async () =>
      jsonResponse({ message: "No employee profile linked" }, 404)) as typeof fetch;
    const unlinked = await getMyEmployeeProfile();
    assert.equal(unlinked, null);

    globalThis.fetch = (async () =>
      jsonResponse({ message: "Database temporarily unavailable" }, 503)) as typeof fetch;
    await assert.rejects(() => getMyEmployeeProfile());
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 7b. Transient error fails closed (does not mimic unlinked HR admin)
  const failed = evaluateHrmsEligibility(undefined, true, { isError: true });
  assert.equal(failed.isEligible, false);
  assert.equal(failed.isRestricted, true);
  assert.equal(failed.isVerificationError, true);
  assert.equal(failed.restrictionReason, "VERIFICATION_FAILED");

  // Failed verification suppresses HR, Manager, and ESS dashboards and shows restriction banner
  const dispatchOnError = evaluateHomeDashboardDispatch({
    isAuthenticated: true,
    isSuperAdmin: false,
    isHrAdmin: true,
    isManager: true,
    isEmployee: true,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    isHrmsRestricted: failed.isRestricted,
    isCheckingHrmsEligibility: false,
    isResolvingWorkspace: false,
    requiresWorkspaceSelection: false,
    effectiveWorkspace: "hr",
    availableWorkspaces: ["hr", "manager", "ess", "crm"],
    canAccessHrWorkspace: true,
    canAccessManagerWorkspace: true,
    canAccessEssWorkspace: true,
    canAccessCrmWorkspace: true,
  });
  assert.equal(dispatchOnError.showHrDashboard, false);
  assert.equal(dispatchOnError.showManagerDashboard, false);
  assert.equal(dispatchOnError.showEssDashboard, false);
  assert.equal(dispatchOnError.canFetchHrDashboardData, false);
  assert.equal(dispatchOnError.canFetchHrOrgLists, false);
  assert.equal(dispatchOnError.showHrmsRestrictionBanner, true);

  // Pending check does not prematurely grant eligibility when profile is undefined
  const checking = evaluateHrmsEligibility(undefined, true, { isChecking: true });
  assert.equal(checking.isEligible, false);
  assert.equal(checking.isRestricted, false);
  assert.equal(checking.isVerificationError, false);

  // 8. Legitimate unlinked HR admin (404 -> null, isError: false) remains functional
  const legitimateUnlinked = evaluateHrmsEligibility(null, true, {
    isError: false,
    isChecking: false,
  });
  assert.equal(legitimateUnlinked.isEligible, true);
  assert.equal(legitimateUnlinked.isRestricted, false);
  assert.equal(legitimateUnlinked.isVerificationError, false);
  assert.equal(legitimateUnlinked.restrictionReason, null);

  // Verify RoutePermissionGuard and HomePage surface retry controls on VERIFICATION_FAILED
  const guardSrc = readSrc("src/components/auth/RoutePermissionGuard.tsx");
  const homeSrc = readSrc("src/app/(protected)/page.tsx");
  assert.ok(guardSrc.includes("isVerificationError"));
  assert.ok(guardSrc.includes("Retry Verification"));
  assert.ok(guardSrc.includes("retryEligibility"));
  assert.ok(homeSrc.includes("isHrmsVerificationError"));
  assert.ok(homeSrc.includes("Retry Verification"));
});
