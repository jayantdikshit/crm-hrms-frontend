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

const { PERMISSIONS } = await import("../src/lib/permissions/permissions.ts");
const {
  evaluateCapabilities,
  evaluateLeavesPortalScope,
} = await import("../src/lib/workspace/workspaceState.ts");
const { classifyPermissionCategory, grantsCrmWorkspaceAccess } = await import(
  "../src/features/dashboard/rolePermissionGroups.ts"
);
const { isOperationalHrmsRoute } = await import(
  "../src/hooks/useHrmsEligibility.ts"
);
const {
  salaryComponentKeys,
  salaryStructureKeys,
  invalidateSalaryComponentQueries,
} = await import("../src/features/hr/salary/salaryService.ts");
const {
  payrollPeriodKeys,
  invalidatePayrollPeriodQueries,
} = await import("../src/features/hr/payroll/payrollPeriodService.ts");
const {
  attendanceKeys,
  workModeRequestKeys,
  invalidateAttendanceResolutionQueries,
  invalidateWorkModeRequestQueries,
} = await import("../src/features/hr/attendance/attendanceService.ts");
const {
  leaveTypeKeys,
  holidayKeys,
  invalidateLeaveEssQueries,
  invalidateLeaveTypeQueries,
  invalidateHolidayQueries,
} = await import("../src/features/hr/leaves/leavesService.ts");
const {
  employeeKeys,
  invalidateEmployeeSalaryQueries,
} = await import("../src/features/hr/employees/employeesService.ts");
const {
  expenseKeys,
  invalidateManagerExpenseQueries,
  invalidateHrExpenseQueries,
  invalidateMyExpenseQueries,
} = await import("../src/features/hr/expenses/expensesService.ts");

test("1. Workstream A: sales_orders CRM capability classification, HR Admin parity, and case-insensitive role keys", () => {
  assert.equal(grantsCrmWorkspaceAccess(PERMISSIONS.SALES_ORDERS_VIEW), true);
  assert.equal(
    classifyPermissionCategory({
      module: "sales_orders",
      key: PERMISSIONS.SALES_ORDERS_VIEW,
    }),
    "CRM",
  );

  // Reporting manager holding manager leave/attendance/holiday view perms must NOT gain HR Admin capability
  const managerCaps = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    permissions: [
      PERMISSIONS.LEAVE_REQUESTS_APPROVE,
      PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM,
      PERMISSIONS.ATTENDANCE_VIEW,
      PERMISSIONS.HOLIDAYS_VIEW,
    ],
    roleKeys: ["manager"],
  });
  assert.equal(managerCaps.hasHrAdminPermissions, false);
  assert.equal(managerCaps.hasManagerPermissions, true);

  // HR capabilities recognize payroll.reports.view, holidays.create, recruitment.jobs.view, and case-insensitive HR_Manager role key
  assert.equal(
    evaluateCapabilities({
      isAuthenticated: true,
      isSuperAdmin: false,
      hasHrmsAccess: true,
      hasCrmAccess: false,
      permissions: [PERMISSIONS.PAYROLL_REPORTS_VIEW],
      roleKeys: [],
    }).hasHrAdminPermissions,
    true,
  );
  assert.equal(
    evaluateCapabilities({
      isAuthenticated: true,
      isSuperAdmin: false,
      hasHrmsAccess: true,
      hasCrmAccess: false,
      permissions: [PERMISSIONS.HOLIDAYS_CREATE],
      roleKeys: [],
    }).hasHrAdminPermissions,
    true,
  );
  assert.equal(
    evaluateCapabilities({
      isAuthenticated: true,
      isSuperAdmin: false,
      hasHrmsAccess: true,
      hasCrmAccess: false,
      permissions: [PERMISSIONS.RECRUITMENT_JOBS_VIEW],
      roleKeys: [],
    }).hasHrAdminPermissions,
    true,
  );
  assert.equal(
    evaluateCapabilities({
      isAuthenticated: true,
      isSuperAdmin: false,
      hasHrmsAccess: true,
      hasCrmAccess: false,
      permissions: [],
      roleKeys: ["HR_Manager"],
    }).hasHrAdminPermissions,
    true,
  );

  const useAuthSrc = readSrc("src/hooks/useAuth.ts");
  assert.ok(useAuthSrc.includes("evaluateCapabilities({"));
  assert.ok(useAuthSrc.includes('"sales_head"'));
});

test("2. Workstream A: leaves portal scope in CRM workspace, recruitment operational check, sidebar/guard/UI gating", () => {
  const crmLeavesScope = evaluateLeavesPortalScope({
    isSuperAdmin: false,
    effectiveWorkspace: "crm",
    canAccessHrWorkspace: true,
    canAccessManagerWorkspace: true,
  });
  assert.equal(crmLeavesScope.hrAdminScoped, false);
  assert.equal(crmLeavesScope.teamReviewScoped, false);
  assert.equal(crmLeavesScope.essScoped, false);

  assert.equal(isOperationalHrmsRoute("/hr/recruitment"), true);

  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");
  const essNavBlock = sidebarSrc.slice(
    sidebarSrc.indexOf("const essNav"),
    sidebarSrc.indexOf("const adminNav"),
  );
  assert.equal(essNavBlock.includes('href: "/hr/expenses"'), false);
  assert.ok(essNavBlock.includes('"expenses.edit"'));
  assert.ok(essNavBlock.includes('"expenses.delete"'));

  const guardSrc = readSrc("src/components/auth/RoutePermissionGuard.tsx");
  assert.ok(guardSrc.includes("!isResolvingWorkspace &&"));
  assert.ok(guardSrc.includes('ruleEvaluation.reason === "MISSING_PERMISSION"'));

  const wmrTabSrc = readSrc(
    "src/features/hr/attendance/components/WorkModeRequestsTabSection.tsx",
  );
  assert.ok(wmrTabSrc.includes("const showPendingSubTab = canApprove;"));
  assert.equal(wmrTabSrc.includes("canApprove || pendingApprovals.length"), false);
  assert.ok(
    wmrTabSrc.includes('item.status === "PENDING" && !isOwnRequest && canApprove'),
  );

  const notificationsSrc = readSrc("src/components/layout/NotificationsBell.tsx");
  assert.ok(notificationsSrc.includes("queryKey: crmKeys.notifications(user?.id)"));
  assert.ok(notificationsSrc.includes('case "Expense":'));
  assert.ok(notificationsSrc.includes('case "PayrollPeriod":'));
  assert.ok(notificationsSrc.includes('case "Payslip":'));
});

test("3. Workstream B: AppProviders retry skips 400/409/422 and React Query invalidations synchronize cross-module views", async () => {
  const providersSrc = readSrc("src/components/providers/AppProviders.tsx");
  for (const code of ["400", "401", "403", "404", "409", "422", "408"]) {
    assert.ok(providersSrc.includes(`status === ${code}`), `Missing ${code} retry handling`);
  }

  const qc = new QueryClient();
  const seededKeys: readonly (readonly unknown[])[] = [
    salaryComponentKeys.list({}),
    salaryStructureKeys.list({}),
    salaryStructureKeys.detail("struct-1"),
    payrollPeriodKeys.list({}),
    payrollPeriodKeys.reports,
    ["hr-dashboard", "overview"],
    ["ess-payroll", "history", "u1", "e1", {}],
    payrollPeriodKeys.payslips("period-1", {}),
    ["attendance-today", "u1"],
    ["attendance-calendar", "u1", { startDate: "2026-12-01", endDate: "2026-12-31" }],
    ["attendance-summary", "u1", { year: 2026, month: 12 }],
    ["attendance-reports", "u1", {}],
    ["attendance-regularizations", "u1", {}],
    ["employee-dashboard", "u1"],
    ["manager-dashboard", "u1"],
    ["payroll-periods", "attendance-summary", "period-1"],
    ["payroll-periods", "review-summary", "period-1"],
    ["comp-off", "config"],
    ["my-salary", "current", "u1", null],
    ["leave-calendar"],
    ["my-leave-balances"],
    expenseKeys.hrList({}),
    expenseKeys.hrPendingList({}),
    expenseKeys.managerPendingList("m1", {}),
    expenseKeys.myList("u1", {}),
    attendanceKeys.today("u1"),
    workModeRequestKeys.all,
  ];
  for (const key of seededKeys) {
    qc.setQueryData(key, { ok: true });
  }

  await invalidateSalaryComponentQueries(qc, "comp-1");
  assert.equal(qc.getQueryState(salaryStructureKeys.list({}))?.isInvalidated, true);
  assert.equal(qc.getQueryState(salaryStructureKeys.detail("struct-1"))?.isInvalidated, true);

  await invalidatePayrollPeriodQueries(qc, "period-1");
  assert.equal(qc.getQueryState(payrollPeriodKeys.reports)?.isInvalidated, true);
  assert.equal(qc.getQueryState(["hr-dashboard", "overview"])?.isInvalidated, true);
  assert.equal(qc.getQueryState(["ess-payroll", "history", "u1", "e1", {}])?.isInvalidated, true);
  assert.equal(qc.getQueryState(payrollPeriodKeys.payslips("period-1", {}))?.isInvalidated, true);

  // Reset and verify leave/attendance/expense/salary cross-invalidations
  for (const key of seededKeys) {
    qc.setQueryData(key, { ok: true });
  }
  await invalidateAttendanceResolutionQueries(qc);
  assert.equal(qc.getQueryState(["attendance-regularizations", "u1", {}])?.isInvalidated, true);
  assert.equal(qc.getQueryState(["employee-dashboard", "u1"])?.isInvalidated, true);
  assert.equal(qc.getQueryState(["manager-dashboard", "u1"])?.isInvalidated, true);

  for (const key of seededKeys) {
    qc.setQueryData(key, { ok: true });
  }
  await invalidateLeaveEssQueries(qc);
  assert.equal(
    qc.getQueryState(["attendance-calendar", "u1", { startDate: "2026-12-01", endDate: "2026-12-31" }])
      ?.isInvalidated,
    true,
  );
  assert.equal(qc.getQueryState(["attendance-summary", "u1", { year: 2026, month: 12 }])?.isInvalidated, true);
  assert.equal(qc.getQueryState(["payroll-periods", "attendance-summary", "period-1"])?.isInvalidated, true);

  for (const key of seededKeys) {
    qc.setQueryData(key, { ok: true });
  }
  await invalidateLeaveTypeQueries(qc, "lt-1");
  assert.equal(qc.getQueryState(["comp-off", "config"])?.isInvalidated, true);
  assert.equal(qc.getQueryState(["hr-dashboard", "overview"])?.isInvalidated, true);

  for (const key of seededKeys) {
    qc.setQueryData(key, { ok: true });
  }
  await invalidateHolidayQueries(qc, "hol-1");
  assert.equal(qc.getQueryState(["manager-dashboard", "u1"])?.isInvalidated, true);
  assert.equal(qc.getQueryState(["hr-dashboard", "overview"])?.isInvalidated, true);

  for (const key of seededKeys) {
    qc.setQueryData(key, { ok: true });
  }
  await invalidateEmployeeSalaryQueries(qc, "emp-1");
  assert.equal(qc.getQueryState(["my-salary", "current", "u1", null])?.isInvalidated, true);
  assert.equal(qc.getQueryState(["payroll-periods", "review-summary", "period-1"])?.isInvalidated, true);
  assert.equal(qc.getQueryState(["payroll-periods", "attendance-summary", "period-1"])?.isInvalidated, true);

  for (const key of seededKeys) {
    qc.setQueryData(key, { ok: true });
  }
  await invalidateManagerExpenseQueries(qc, { id: "exp-1" });
  assert.equal(qc.getQueryState(expenseKeys.hrList({}))?.isInvalidated, true);
  assert.equal(qc.getQueryState(expenseKeys.myList("u1", {}))?.isInvalidated, true);
  assert.equal(qc.getQueryState(["hr-dashboard", "overview"])?.isInvalidated, true);

  for (const key of seededKeys) {
    qc.setQueryData(key, { ok: true });
  }
  await invalidateHrExpenseQueries(qc, { id: "exp-1" });
  assert.equal(qc.getQueryState(["manager-dashboard", "u1"])?.isInvalidated, true);
  assert.equal(qc.getQueryState(expenseKeys.myList("u1", {}))?.isInvalidated, true);

  for (const key of seededKeys) {
    qc.setQueryData(key, { ok: true });
  }
  await invalidateMyExpenseQueries(qc, { id: "exp-1" });
  assert.equal(qc.getQueryState(expenseKeys.managerPendingList("m1", {}))?.isInvalidated, true);
  assert.equal(qc.getQueryState(expenseKeys.hrPendingList({}))?.isInvalidated, true);

  for (const key of seededKeys) {
    qc.setQueryData(key, { ok: true });
  }
  await invalidateWorkModeRequestQueries(qc);
  assert.equal(qc.getQueryState(["hr-dashboard", "overview"])?.isInvalidated, true);
  assert.equal(leaveTypeKeys.lists().length > 0 && holidayKeys.lists().length > 0, true);
  qc.clear();
});

test("4. Workstream B/C: Modals use placeholderData, search clears immediately, payslips clamp page, and AbortSignal propagates", () => {
  for (const modalRel of [
    "src/features/hr/expenses/components/ExpenseDetailModal.tsx",
    "src/features/hr/leaves/components/LeaveRequestDetailModal.tsx",
    "src/features/hr/leaves/components/CompOffDetailModal.tsx",
    "src/features/hr/leaves/components/HolidayFormModal.tsx",
    "src/features/hr/leaves/components/LeaveTypeFormModal.tsx",
  ]) {
    const src = readSrc(modalRel);
    assert.ok(src.includes("placeholderData:"), `${modalRel} must use placeholderData`);
    assert.equal(src.includes("initialData:"), false, `${modalRel} must avoid initialData + staleTime trap`);
  }

  const periodsTabSrc = readSrc(
    "src/features/hr/payroll/components/PayrollPeriodsTab.tsx",
  );
  assert.ok(periodsTabSrc.includes('setDebouncedSearch("")'));

  const payslipsSrc = readSrc("src/app/(protected)/payslips/page.tsx");
  assert.ok(payslipsSrc.includes("page > meta.totalPages"));
  assert.ok(payslipsSrc.includes("setPage(meta.totalPages)"));

  const periodQueriesSrc = readSrc(
    "src/features/hr/payroll/hooks/usePayrollPeriodQueries.ts",
  );
  assert.ok(periodQueriesSrc.includes("placeholderData: keepPreviousData"));
  assert.ok(periodQueriesSrc.includes("getMyPayrollHistory(employeeId, normalized, { signal })"));
});

test("5. Workstream D/F: Dynamic splits, SuperAdminGovernancePanel dedup & roleByIdMap, leads memo deps, and Retry UIs", () => {
  for (const rel of [
    "src/app/(protected)/page.tsx",
    "src/features/crm/products/components/ProductsWorkspaceClient.tsx",
    "src/app/(protected)/crm/reports/page.tsx",
  ]) {
    const src = readSrc(rel);
    assert.ok(src.includes('from "next/dynamic"'), `${rel} should use next/dynamic`);
  }

  const govPanelSrc = readSrc(
    "src/features/dashboard/components/SuperAdminGovernancePanel.tsx",
  );
  assert.ok(govPanelSrc.includes("skipAuxFetch = false"));
  assert.ok(govPanelSrc.includes("if (!skipAuxFetch)"));
  assert.ok(govPanelSrc.includes("roleByIdMap"));

  const leadsSrc = readSrc("src/app/(protected)/crm/leads/page.tsx");
  assert.ok(leadsSrc.includes("mutateLeadStatus,"));
  assert.ok(leadsSrc.includes("isRestoringLead,"));
  assert.ok(leadsSrc.includes("mutateRestoreLead,"));
  assert.equal(/\n\s*statusMutation,\r?\n\s*restoreMutation,/.test(leadsSrc), false);

  for (const [rel, pattern] of [
    ["src/features/hr/payroll/components/PayrollPeriodDetailModal.tsx", "Retry"],
    ["src/features/hr/payroll/components/PayrollReportsTab.tsx", "Retry"],
    ["src/features/hr/attendance/components/HrResolveAttendanceModal.tsx", "isEmployeeDetailError"],
    ["src/features/hr/payroll/components/PayrollRulePreviewSimulator.tsx", "componentsQ.isError"],
    ["src/features/hr/salary/components/EmployeeSalaryAssignmentsTab.tsx", "refetchPayrollPeriods"],
  ] as const) {
    const src = readSrc(rel);
    assert.ok(src.includes(pattern), `${rel} missing expected error/retry handler (${pattern})`);
  }
});

test("6. Final Cross-Batch Audit Fixes: notifications key/signal sync, reg payroll invalidation, batch payslip detail invalidation, filter reset/clamp, and roleTitle precedence", () => {
  const bellSrc = readSrc("src/components/layout/NotificationsBell.tsx");
  assert.ok(bellSrc.includes("refetchOnWindowFocus: true"));
  assert.ok(bellSrc.includes("getActivityNotifications(30, { signal })"));
  assert.equal(bellSrc.includes('queryKey: ["crm-activity-notifications"]'), false);

  const hrAttSrc = readSrc("src/app/(protected)/hr/attendance/page.tsx");
  assert.ok(hrAttSrc.includes("await invalidateAttendanceResolutionQueries(queryClient);"));
  assert.equal(hrAttSrc.includes("await refetchRegs();"), false);

  const mgrShellSrc = readSrc("src/features/dashboard/components/ManagerWorkspaceShell.tsx");
  assert.ok(mgrShellSrc.includes("await invalidateAttendanceResolutionQueries(queryClient);"));

  const payslipModalSrc = readSrc(
    "src/features/hr/payroll/components/PeriodPayslipsModal.tsx",
  );
  assert.ok(payslipModalSrc.includes('[...payrollPeriodKeys.all, "payslip-detail", periodId]'));

  const productsSrc = readSrc(
    "src/features/crm/products/components/ProductsWorkspaceClient.tsx",
  );
  assert.ok(productsSrc.includes("debouncedMinPrice"));
  assert.ok(productsSrc.includes("debouncedMaxPrice"));
  assert.ok(productsSrc.includes("page > meta.totalPages"));

  const reportsSrc = readSrc("src/app/(protected)/crm/reports/page.tsx");
  assert.ok(reportsSrc.includes("refetchConversion()"));
  assert.ok(reportsSrc.includes("refetchPerformance()"));

  const docsSectionSrc = readSrc(
    "src/features/hr/employees/components/documents/StoredDocumentsSection.tsx",
  );
  assert.ok(
    docsSectionSrc.indexOf('categoryFilter !== "ALL"') <
      docsSectionSrc.indexOf("No documents stored yet"),
  );

  const hrExpensesSrc = readSrc("src/app/(protected)/hr/expenses/page.tsx");
  assert.ok(hrExpensesSrc.includes("!canViewDirectory && !canHrApprove && canReimburse"));

  const useAuthSrc = readSrc("src/hooks/useAuth.ts");
  assert.ok(
    useAuthSrc.includes(
      'resolvePrimaryRoleName(user?.roles) || user?.roleTitle || "No Role Assigned"',
    ),
  );
});
