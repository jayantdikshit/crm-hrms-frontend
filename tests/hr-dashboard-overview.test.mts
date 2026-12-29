import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const readSrc = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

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
      if (
        (specifier.startsWith("./") || specifier.startsWith("../")) &&
        !path.extname(specifier) &&
        context.parentURL
      ) {
        const parentDir = path.dirname(fileURLToPath(context.parentURL));
        const candidates = [
          path.resolve(parentDir, `${specifier}.ts`),
          path.resolve(parentDir, `${specifier}.tsx`),
          path.resolve(parentDir, specifier, "index.ts"),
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

const { getHrDashboard, hrDashboardKeys, getEmployeeDashboard } =
  await import("../src/features/dashboard/dashboardService.ts");
const { ApiError } = await import("../src/lib/error/apiError.ts");

test("1. getHrDashboard queries GET /dashboard/hr, passes AbortSignal, and propagates API errors", async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; hasSignal: boolean }> = [];

  const sampleHrDashboard = {
    employeeOverview: {
      totalEmployees: 125,
      active: 110,
      probation: 8,
      noticePeriod: 3,
      pendingApproval: 2,
      resigned: 1,
      terminated: 1,
    },
    todayAttendance: {
      attendanceDate: "2026-12-05",
      present: 98,
      currentlyCheckedIn: 84,
      onBreak: 4,
      late: 3,
      onLeave: 7,
      absentFinalized: 2,
      notCheckedIn: 14,
    },
    leaveOverview: {
      pendingApprovals: 6,
      approvedThisMonth: 19,
      rejectedThisMonth: 2,
    },
    onboardingOverview: {
      awaitingHrApproval: 3,
      inProgress: 5,
      completed: 117,
      pendingInvite: 1,
    },
    payrollOverview: {
      periodId: "65f1a2b3c4d5e6f7a8b9c200",
      periodCode: "PAY-2026-12",
      periodName: "December 2026 Payroll",
      year: 2026,
      month: 12,
      status: "PROCESSING",
      processingStatus: "COMPLETED",
      totalEligibleEmployees: 121,
    },
    expenseOverview: {
      pendingManagerApprovals: 4,
      pendingHrApprovals: 3,
      approved: 12,
      paid: 40,
      totalPendingReimbursementAmount: "14500.50",
      currency: "INR",
      pendingReimbursementsByCurrency: [
        { currency: "INR", amount: "14500.50" },
        { currency: "USD", amount: "250.00" },
      ],
    },
    pendingRegularizations: 5,
  };

  try {
    globalThis.fetch = (async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = typeof input === "string" ? input : input.toString();
      requests.push({ url, hasSignal: Boolean(init?.signal) });
      return new Response(
        JSON.stringify({ success: true, data: sampleHrDashboard }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const ac = new AbortController();
    const result = await getHrDashboard({ signal: ac.signal });

    assert.equal(requests.length, 1);
    assert.ok(requests[0].url.endsWith("/dashboard/hr"));
    assert.equal(requests[0].hasSignal, true);
    assert.equal(result.employeeOverview.totalEmployees, 125);
    assert.equal(result.todayAttendance.present, 98);
    assert.equal(result.todayAttendance.late, 3);
    assert.equal(result.leaveOverview.pendingApprovals, 6);
    assert.equal(result.onboardingOverview.awaitingHrApproval, 3);
    assert.equal(result.payrollOverview?.periodCode, "PAY-2026-12");
    assert.equal(
      result.expenseOverview.pendingReimbursementsByCurrency.length,
      2,
    );
    assert.equal(result.pendingRegularizations, 5);

    // 403 error propagation (must not swallow into null)
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: false,
          message: "Insufficient permissions for HR dashboard",
        }),
        { status: 403, headers: { "Content-Type": "application/json" } },
      )) as typeof fetch;

    await assert.rejects(
      () => getHrDashboard(),
      (err: unknown) => err instanceof ApiError && err.status === 403,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("2. HomePage integrates GET /dashboard/hr via React Query, isolates user keys, and eliminates legacy fan-out queries", () => {
  const keyA = hrDashboardKeys.detail("user-hr-1");
  const keyB = hrDashboardKeys.detail("user-hr-2");
  const keyAnon = hrDashboardKeys.detail(null);

  assert.notDeepEqual(keyA, keyB);
  assert.notDeepEqual(keyA, keyAnon);

  const homeSrc = readSrc("src/app/(protected)/page.tsx");
  assert.ok(homeSrc.includes("useQuery"));
  assert.ok(homeSrc.includes("hrDashboardKeys.detail"));
  assert.ok(homeSrc.includes("getHrDashboard"));
  assert.ok(homeSrc.includes("canFetchHrDashboard"));
  assert.ok(homeSrc.includes("PERMISSIONS.EMPLOYEES_VIEW"));

  // Legacy client-side N-endpoint HR dashboard fan-out must not return
  assert.equal(homeSrc.includes("getPendingLeaveApprovals"), false);
  assert.equal(homeSrc.includes("listRegularizations"), false);
  assert.equal(homeSrc.includes("listAttendanceReports"), false);
  assert.equal(homeSrc.includes("listHolidays"), false);
  assert.equal(homeSrc.includes("listSalaryStructures"), false);
  assert.equal(homeSrc.includes("listWeeklyOffConfigs"), false);

  const kpiSrc = readSrc("src/features/dashboard/components/HrKpiGrid.tsx");
  assert.ok(kpiSrc.includes("pendingReimbursementsByCurrency"));
  assert.ok(kpiSrc.includes("Unable to load HR Dashboard summary"));
  assert.ok(kpiSrc.includes("Retry"));
  assert.ok(kpiSrc.includes("No payroll period initialized yet."));
});

test("3. EmployeeSelfServiceCockpit expects finite numeric netSalary (P0-2 serialization contract) for currency formatting", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: {
            employee: {
              profile: {
                id: "65f1a2b3c4d5e6f7a8b9c001",
                fullName: "Neha Verma",
                employmentStatus: "ACTIVE",
              },
              employmentStatus: "ACTIVE",
              onboardingStatus: "completed",
            },
            attendance: null,
            leave: null,
            salary: null,
            expenses: null,
            payroll: {
              payslipId: "65f1a2b3c4d5e6f7a8b9c999",
              payrollPeriodId: "65f1a2b3c4d5e6f7a8b9c888",
              periodName: "November 2026 Payroll",
              month: 11,
              year: 2026,
              netSalary: 74250.5,
              currency: "INR",
              generatedAt: "2026-12-01T09:00:00.000Z",
            },
            onboarding: null,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )) as typeof fetch;

    const essDashboard = await getEmployeeDashboard();
    assert.equal(typeof essDashboard.payroll?.netSalary, "number");
    assert.equal(Number.isFinite(essDashboard.payroll?.netSalary), true);
    assert.equal(essDashboard.payroll?.netSalary, 74250.5);
    assert.equal(essDashboard.payroll?.currency, "INR");
  } finally {
    globalThis.fetch = originalFetch;
  }

  const cockpitSrc = readSrc(
    "src/features/dashboard/components/EmployeeSelfServiceCockpit.tsx",
  );
  assert.ok(
    cockpitSrc.includes(
      'typeof amount !== "number" || !Number.isFinite(amount)',
    ),
  );
  assert.ok(cockpitSrc.includes("dashboard.payroll.netSalary"));
  assert.ok(cockpitSrc.includes("dashboard.payroll.currency"));
});

test("4. HR Dashboard excludes CRM sections & CRM API fan-out while preserving pure CRM/SuperAdmin views and HR-only cards", () => {
  const homeSrc = readSrc("src/app/(protected)/page.tsx");
  const hrOpsSrc = readSrc(
    "src/features/dashboard/components/HrOperationsPanel.tsx",
  );
  const hrKpiSrc = readSrc("src/features/dashboard/components/HrKpiGrid.tsx");
  const hrWorkforceSrc = readSrc(
    "src/features/dashboard/components/HrWorkforceOverview.tsx",
  );

  // HomePage dispatches via evaluateHomeDashboardDispatch (workspace-isolated HR, Manager, ESS, CRM, and SuperAdmin sections)
  assert.ok(homeSrc.includes("evaluateHomeDashboardDispatch({"));
  assert.ok(homeSrc.includes("dispatch.canFetchHrDashboardData"));
  assert.ok(homeSrc.includes("dispatch.canFetchCrmDashboardData"));
  assert.ok(homeSrc.includes("{dispatch.showSuperAdminDashboard && ("));
  assert.ok(homeSrc.includes("{dispatch.showHrDashboard && ("));
  assert.ok(homeSrc.includes("{dispatch.showCrmDashboard && ("));
  assert.equal(homeSrc.includes("!isHR && !isHrAdmin"), false);

  // HR sections cover overview, operations, payroll, pending actions, distribution, and shortcuts cleanly
  assert.ok(hrOpsSrc.includes("HR Workforce Overview"));
  assert.ok(hrOpsSrc.includes("Total Employees"));
  assert.ok(hrOpsSrc.includes("Active Staff"));
  assert.ok(hrOpsSrc.includes("Probation / Notice"));

  assert.ok(hrKpiSrc.includes("Pending Leave Approvals"));
  assert.ok(hrKpiSrc.includes("Onboarding Pending Reviews"));
  assert.ok(hrKpiSrc.includes("Current Payroll Overview"));
  assert.ok(hrKpiSrc.includes("Pending HR Actions"));
  assert.ok(hrKpiSrc.includes("Attendance Regularizations"));
  assert.ok(hrKpiSrc.includes("WFH &amp; On Duty Approvals"));
  assert.ok(hrKpiSrc.includes("/hr/onboarding"));
  assert.equal(hrKpiSrc.includes('href="/expenses"'), false);
  assert.equal(hrKpiSrc.includes("expenses.view_all"), false);
  assert.equal(hrKpiSrc.includes("expenses.approve"), false);
  assert.equal(hrWorkforceSrc.includes('href: "/expenses"'), false);
  assert.equal(hrWorkforceSrc.includes("expenses.view_all"), false);

  assert.ok(hrWorkforceSrc.includes("Workforce Departmental Distribution"));
  assert.ok(hrWorkforceSrc.includes("Branch Distribution"));
  assert.ok(hrWorkforceSrc.includes("HR Quick Actions"));
  assert.equal(hrWorkforceSrc.includes("overflow-y-auto"), false);
  assert.equal(hrWorkforceSrc.includes('"100%"'), false);
  assert.equal(hrWorkforceSrc.includes("/crm/"), false);
  assert.equal(hrOpsSrc.includes("/crm/"), false);
  assert.equal(hrKpiSrc.includes("/crm/"), false);

  // Batch 2 HR Dashboard deep-links and unrendered metrics
  assert.ok(hrKpiSrc.includes("/hr/expenses?status=PENDING_HR_APPROVAL"));
  assert.ok(hrKpiSrc.includes("/hr/expenses?status=APPROVED"));
  assert.ok(hrKpiSrc.includes("/hr/attendance?tab=regularizations&status=PENDING"));
  assert.ok(hrKpiSrc.includes("/hr/attendance?tab=work-mode-requests&status=PENDING"));
  assert.ok(hrKpiSrc.includes("/hr/onboarding?onboardingStatus=pending_invite"));
  assert.ok(hrKpiSrc.includes("Unable to refresh HR Dashboard summary"));
  assert.equal(homeSrc.includes("retry: 1,"), false);

  const recruitmentCardSrc = readSrc(
    "src/features/hr/recruitment/components/RecruitmentSummaryCard.tsx",
  );
  assert.ok(recruitmentCardSrc.includes("Unable to load recruitment summary."));
  assert.ok(recruitmentCardSrc.includes("Retry"));
});
