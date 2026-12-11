import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";
import { QueryClient } from "@tanstack/react-query";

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

const { evaluateHeaderQuickSearch } = await import(
  "../src/lib/workspace/workspaceState.ts"
);
const { leaveKeys, invalidateLeaveEssQueries } = await import(
  "../src/features/hr/leaves/leavesService.ts"
);
const { invalidateBranchQueries } = await import(
  "../src/features/hr/branches/branchesService.ts"
);
const { PERMISSIONS } = await import("../src/lib/permissions/permissions.ts");

test("1, 2 & 3. Dashboards and CRM modules distinguish loading, error, partial failure and empty states with retry actions", () => {
  const homeSrc = readSrc("src/app/(protected)/page.tsx");
  assert.ok(homeSrc.includes("loadSeqRef"));
  assert.ok(homeSrc.includes("Promise.allSettled(["));
  assert.ok(homeSrc.includes("orgListsError"));
  assert.ok(homeSrc.includes("kpiError"));
  assert.ok(homeSrc.includes("dailySummaryError"));
  assert.ok(homeSrc.includes("funnelError"));
  assert.ok(homeSrc.includes("leaderboardError"));
  assert.ok(homeSrc.includes("onRetry={() => void loadAllData(false)}"));
  assert.equal(homeSrc.includes("// Handled cleanly"), false);

  const cockpitSrc = readSrc(
    "src/features/dashboard/components/EmployeeSelfServiceCockpit.tsx",
  );
  assert.ok(cockpitSrc.includes("extrasSeqRef"));
  assert.ok(cockpitSrc.includes("isLoadingExtras"));
  assert.ok(cockpitSrc.includes("fallbackBalancesError"));
  assert.ok(cockpitSrc.includes("leaveRequestsError"));
  assert.ok(cockpitSrc.includes("holidaysError"));
  assert.ok(cockpitSrc.includes("onClick={() => void loadData()}"));

  for (const relPath of [
    "src/features/dashboard/components/ExecutiveKpiGrid.tsx",
    "src/features/dashboard/components/DailyActionCockpit.tsx",
    "src/features/dashboard/components/FunnelAndPipelineView.tsx",
    "src/features/dashboard/components/SalesLeaderboardCard.tsx",
    "src/features/crm/dashboard/SalesDealsDashboard.tsx",
    "src/features/crm/dashboard/ProductsAnalyticsDashboard.tsx",
    "src/features/crm/dashboard/ContactsCompaniesDashboard.tsx",
  ]) {
    const src = readSrc(relPath);
    assert.ok(src.includes("Retry"), `${relPath} must provide a Retry button`);
  }

  for (const relPath of [
    "src/app/(protected)/crm/deals/page.tsx",
    "src/app/(protected)/crm/leads/page.tsx",
    "src/app/(protected)/crm/quotations/page.tsx",
    "src/app/(protected)/crm/reports/page.tsx",
    "src/app/(protected)/crm/deals/[id]/page.tsx",
    "src/features/crm/products/components/ProductsWorkspaceClient.tsx",
    "src/features/crm/activities/components/ActivitiesWorkspaceClient.tsx",
    "src/features/crm/tasks/components/TasksWorkspaceClient.tsx",
  ]) {
    const src = readSrc(relPath);
    assert.ok(
      src.includes("isError") || src.includes("errorMsg") || src.includes("isSalesDashError"),
      `${relPath} missing error state`,
    );
    assert.ok(src.includes("Retry"), `${relPath} missing Retry control`);
  }
});

test("4. Leave calendar queries use leaveKeys.myCalendar and invalidate cleanly on invalidateLeaveEssQueries", async () => {
  const essLeavesSrc = readSrc("src/app/(protected)/leaves/page.tsx");
  assert.equal(essLeavesSrc.includes('"my-leave-calendar"'), false);
  assert.ok(essLeavesSrc.includes("leaveKeys.myCalendar("));

  const qc = new QueryClient();
  const key = leaveKeys.myCalendar("user-a", {
    startDate: "2026-12-01",
    endDate: "2026-12-31",
  });
  assert.equal(key[0], "leave-calendar");
  assert.equal(key[1], "me");
  assert.equal(key[2], "user-a");

  qc.setQueryData(key, { leaves: [], holidays: [] });
  assert.equal(qc.getQueryState(key)?.isInvalidated, false);

  await invalidateLeaveEssQueries(qc);
  assert.equal(qc.getQueryState(key)?.isInvalidated, true);
  qc.clear();
});

test("5. Holiday branch dropdown uses ['holidays-branches'] and invalidates cleanly on branch mutation", async () => {
  const holidaysSrc = readSrc("src/app/(protected)/hr/holidays/page.tsx");
  assert.equal(holidaysSrc.includes('["holidays", "branches"]'), false);
  assert.ok(holidaysSrc.includes('queryKey: ["holidays-branches"]'));

  const qc = new QueryClient();
  const key = ["holidays-branches"] as const;
  qc.setQueryData(key, [{ id: "b1", name: "HQ" }]);
  assert.equal(qc.getQueryState(key)?.isInvalidated, false);

  await invalidateBranchQueries(qc);
  assert.equal(qc.getQueryState(key)?.isInvalidated, true);
  qc.clear();
});

test("6. Local-state CRM dashboards & pages track user?.id, prevent stale overwrites, and reset across account switches", () => {
  const localFetchFiles = [
    "src/features/crm/dashboard/SalesDealsDashboard.tsx",
    "src/features/crm/dashboard/ProductsAnalyticsDashboard.tsx",
    "src/features/crm/dashboard/ContactsCompaniesDashboard.tsx",
    "src/app/(protected)/crm/contacts/page.tsx",
    "src/app/(protected)/crm/companies/page.tsx",
    "src/app/(protected)/crm/contacts/[id]/page.tsx",
    "src/app/(protected)/crm/companies/[id]/page.tsx",
    "src/app/(protected)/crm/deals/[id]/page.tsx",
  ];

  for (const relPath of localFetchFiles) {
    const src = readSrc(relPath);
    assert.ok(
      src.includes("user?.id"),
      `Expected user?.id dependency/reset in ${relPath}`,
    );
    assert.ok(
      src.includes("requestSeqRef") || src.includes("let active = true"),
      `Expected stale-request protection in ${relPath}`,
    );
  }

  const activitiesSrc = readSrc(
    "src/features/crm/activities/components/ActivitiesWorkspaceClient.tsx",
  );
  assert.ok(
    activitiesSrc.includes("[enabled, user?.id, crmScopeKey, tab, timelineEntityType]"),
  );
});

test("7. AppHeader quick search visibility is workspace-specific and hides where unsupported", () => {
  const headerSrc = readSrc("src/components/layout/AppHeader.tsx");
  assert.ok(headerSrc.includes("evaluateHeaderQuickSearch("));

  // Hidden in ESS and Manager workspaces even if user holds CRM or HR permissions
  assert.deepEqual(
    evaluateHeaderQuickSearch({
      isAuthenticated: true,
      isSuperAdmin: false,
      effectiveWorkspace: "ess",
      canAccessHrWorkspace: true,
      canAccessCrmWorkspace: true,
      hasEmployeesViewPermission: true,
      hasCrmSearchPermission: true,
    }),
    { visible: false, placeholder: "" },
  );

  assert.deepEqual(
    evaluateHeaderQuickSearch({
      isAuthenticated: true,
      isSuperAdmin: false,
      effectiveWorkspace: "manager",
      canAccessHrWorkspace: true,
      canAccessCrmWorkspace: true,
      hasEmployeesViewPermission: true,
      hasCrmSearchPermission: true,
    }),
    { visible: false, placeholder: "" },
  );

  // Visible in CRM workspace only when holding CRM search permissions
  assert.deepEqual(
    evaluateHeaderQuickSearch({
      isAuthenticated: true,
      isSuperAdmin: false,
      effectiveWorkspace: "crm",
      canAccessHrWorkspace: true,
      canAccessCrmWorkspace: true,
      hasEmployeesViewPermission: true,
      hasCrmSearchPermission: true,
    }),
    { visible: true, placeholder: "Search leads, contacts, deals..." },
  );

  assert.equal(
    evaluateHeaderQuickSearch({
      isAuthenticated: true,
      isSuperAdmin: false,
      effectiveWorkspace: "crm",
      canAccessHrWorkspace: false,
      canAccessCrmWorkspace: true,
      hasEmployeesViewPermission: false,
      hasCrmSearchPermission: false,
    }).visible,
    false,
  );

  // Visible in HR workspace only when holding employees.view
  assert.deepEqual(
    evaluateHeaderQuickSearch({
      isAuthenticated: true,
      isSuperAdmin: false,
      effectiveWorkspace: "hr",
      canAccessHrWorkspace: true,
      canAccessCrmWorkspace: true,
      hasEmployeesViewPermission: true,
      hasCrmSearchPermission: true,
    }),
    { visible: true, placeholder: "Search employees..." },
  );

  assert.equal(
    evaluateHeaderQuickSearch({
      isAuthenticated: true,
      isSuperAdmin: false,
      effectiveWorkspace: "hr",
      canAccessHrWorkspace: true,
      canAccessCrmWorkspace: false,
      hasEmployeesViewPermission: false,
      hasCrmSearchPermission: false,
    }).visible,
    false,
  );

  // Hidden on workspace picker and while resolving; unified for Super Admin
  assert.equal(
    evaluateHeaderQuickSearch({
      isAuthenticated: true,
      isWorkspacePicker: true,
      isSuperAdmin: true,
      effectiveWorkspace: "hr",
      canAccessHrWorkspace: false,
      canAccessCrmWorkspace: false,
      hasEmployeesViewPermission: true,
      hasCrmSearchPermission: true,
    }).visible,
    false,
  );

  assert.equal(
    evaluateHeaderQuickSearch({
      isAuthenticated: true,
      isSuperAdmin: true,
      effectiveWorkspace: "hr",
      canAccessHrWorkspace: false,
      canAccessCrmWorkspace: false,
      hasEmployeesViewPermission: true,
      hasCrmSearchPermission: true,
    }).visible,
    true,
  );
});

test("8. Dashboard navigation links are gated by target permissions", () => {
  const hrOpsSrc = readSrc("src/features/dashboard/components/HrOperationsPanel.tsx");
  assert.ok(hrOpsSrc.includes("const canViewEmployees = hasPermission(\"employees.view\");"));
  assert.ok(hrOpsSrc.includes("const canViewDepartments = hasPermission(\"departments.view\");"));
  assert.ok(hrOpsSrc.includes("const canViewBranches = hasPermission(\"branches.view\");"));
  assert.ok(hrOpsSrc.includes("canViewEmployees ? (\n            <Link"));

  const hrKpiSrc = readSrc("src/features/dashboard/components/HrKpiGrid.tsx");
  assert.ok(hrKpiSrc.includes("const canViewEmployees = hasPermission(PERMISSIONS.EMPLOYEES_VIEW);"));
  assert.ok(hrKpiSrc.includes("const canViewPayroll = hasAnyPermission("));
  assert.ok(hrKpiSrc.includes("{canViewEmployees && ("));
  assert.ok(hrKpiSrc.includes("{canViewPayroll && ("));

  const hrWorkSrc = readSrc(
    "src/features/dashboard/components/HrWorkforceOverview.tsx",
  );
  assert.ok(hrWorkSrc.includes("{canViewDepartments && ("));
  assert.ok(hrWorkSrc.includes("{canViewBranches && ("));
  assert.ok(hrWorkSrc.includes(": canViewEmployees ? ("));
  assert.ok(hrWorkSrc.includes("canViewEmployees ? ("));

  const execKpiSrc = readSrc(
    "src/features/dashboard/components/ExecutiveKpiGrid.tsx",
  );
  assert.ok(execKpiSrc.includes("canViewLeads && ("));
  assert.ok(execKpiSrc.includes("canViewDeals && ("));
  assert.ok(execKpiSrc.includes("canViewTasks && ("));
  assert.ok(execKpiSrc.includes("canViewEmployees && ("));

  const dailyCockpitSrc = readSrc(
    "src/features/dashboard/components/DailyActionCockpit.tsx",
  );
  assert.ok(dailyCockpitSrc.includes("canViewTasks && ("));
  assert.ok(dailyCockpitSrc.includes("canViewLeads && ("));
  assert.ok(dailyCockpitSrc.includes("canViewDeals && ("));
  assert.ok(dailyCockpitSrc.includes("canViewActivities && ("));
});

test("9. ManagerWorkspaceShell gates pending leave Details action and Team Leaves header link", () => {
  const shellSrc = readSrc(
    "src/features/dashboard/components/ManagerWorkspaceShell.tsx",
  );

  // Details button in pendingColumns requires caps.canViewLeaveRequestDetail
  assert.ok(
    shellSrc.includes(
      "{caps.canViewLeaveRequestDetail && (\n                <Button\n                  type=\"button\"\n                  size=\"sm\"\n                  variant=\"ghost\"\n                  onClick={() => setDetailLeave(req)}",
    ),
  );

  // Team Leaves & Approvals header link requires resolved linked employee profile
  assert.ok(
    shellSrc.includes(
      "{!isCheckingHrmsEligibility && Boolean(myEmployeeId) && canOpenTeamLeaves && (",
    ),
  );
});

test("10. Breadcrumbs differentiate HR vs Manager workspaces and offboarded payslip links support both payslip and payroll history permissions", () => {
  const breadcrumbsSrc = readSrc("src/components/layout/Breadcrumbs.tsx");
  assert.ok(breadcrumbsSrc.includes('hr: "HR Management"'));
  assert.ok(breadcrumbsSrc.includes('return isManagerWorkspace ? "My Team" : SEGMENT_LABELS.hr;'));
  assert.ok(breadcrumbsSrc.includes('return "Team Leaves & Comp-Off";'));
  assert.ok(breadcrumbsSrc.includes('case "manager":\n      return "My Team Dashboard";'));
  assert.ok(breadcrumbsSrc.includes('case "hr":\n      return "HR Dashboard";'));

  const homeSrc = readSrc("src/app/(protected)/page.tsx");
  assert.ok(
    homeSrc.includes(
      "hasAnyPermission(\n                  PERMISSIONS.PAYSLIPS_VIEW_OWN,\n                  PERMISSIONS.PAYROLL_HISTORY_VIEW_OWN,\n                )",
    ),
  );

  const cockpitSrc = readSrc(
    "src/features/dashboard/components/EmployeeSelfServiceCockpit.tsx",
  );
  assert.ok(
    cockpitSrc.includes(
      "hasAnyPermission(\n    PERMISSIONS.PAYSLIPS_VIEW_OWN,\n    PERMISSIONS.PAYROLL_HISTORY_VIEW_OWN,\n  )",
    ),
  );
  assert.ok(PERMISSIONS.PAYSLIPS_VIEW_OWN && PERMISSIONS.PAYROLL_HISTORY_VIEW_OWN);
});
