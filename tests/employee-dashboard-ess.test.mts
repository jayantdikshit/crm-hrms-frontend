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

const { getEmployeeDashboard, employeeDashboardKeys } = await import(
  "@/features/dashboard/dashboardService"
);

function installMockFetch(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = handler as typeof globalThis.fetch;
  return () => {
    globalThis.fetch = originalFetch;
  };
}

test("employeeDashboardKeys scopes cache entries by userId", () => {
  assert.deepEqual(employeeDashboardKeys.detail("user-a"), [
    "employee-dashboard",
    "detail",
    "user-a",
  ]);
  assert.deepEqual(employeeDashboardKeys.detail("user-b"), [
    "employee-dashboard",
    "detail",
    "user-b",
  ]);
  assert.notDeepEqual(
    employeeDashboardKeys.detail("user-a"),
    employeeDashboardKeys.detail("user-b"),
  );
  assert.deepEqual(employeeDashboardKeys.detail(undefined), [
    "employee-dashboard",
    "detail",
    null,
  ]);
});

test("getEmployeeDashboard fetches /dashboard/employee, passes AbortSignal, and preserves null sections without fabricating zeros", async () => {
  const controller = new AbortController();
  let capturedUrl = "";
  let capturedAbortedBeforeCancel: boolean | undefined;
  let capturedAbortedAfterCancel: boolean | undefined;

  const restore = installMockFetch(async (url, init) => {
    capturedUrl = String(url);
    capturedAbortedBeforeCancel = init?.signal?.aborted;
    controller.abort();
    capturedAbortedAfterCancel = init?.signal?.aborted;
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          employee: {
            profile: {
              id: "emp-1",
              firstName: "Asha",
              lastName: "Rao",
              employmentStatus: "ACTIVE",
            },
            employmentStatus: "ACTIVE",
            onboardingStatus: "COMPLETED",
          },
          attendance: {
            isCheckedIn: true,
            isOnBreak: false,
            checkInTime: "2026-12-05T04:00:00.000Z",
            checkOutTime: null,
            status: "CHECKED_IN",
            attendanceDate: "2026-12-05",
          },
          leave: null,
          salary: null,
          expenses: null,
          payroll: null,
          onboarding: {
            onboardingStatus: "COMPLETED",
            accountActivated: true,
            profileCompleted: true,
            bankDetailsSubmitted: true,
            documentsSubmitted: true,
            incompleteSections: [],
          },
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  });

  try {
    const res = await getEmployeeDashboard({ signal: controller.signal });
    assert.ok(capturedUrl.endsWith("/dashboard/employee"));
    assert.equal(capturedAbortedBeforeCancel, false);
    assert.equal(capturedAbortedAfterCancel, true);
    assert.equal(res.employee.employmentStatus, "ACTIVE");
    assert.equal(res.attendance?.isCheckedIn, true);
    assert.equal(res.leave, null);
    assert.equal(res.salary, null);
    assert.equal(res.expenses, null);
    assert.equal(res.payroll, null);
  } finally {
    restore();
  }
});

test("getEmployeeDashboard propagates API error instead of returning fake empty metrics", async () => {
  const restore = installMockFetch(async () => {
    return new Response(
      JSON.stringify({
        success: false,
        message: "Dashboard temporarily unavailable",
      }),
      { status: 503, headers: { "Content-Type": "application/json" } },
    );
  });

  try {
    await assert.rejects(() => getEmployeeDashboard(), /temporarily unavailable/);
  } finally {
    restore();
  }
});

test("EmployeeSelfServiceCockpit integrates GET /dashboard/employee safely and keeps HR dashboard isolated", () => {
  const src = readSrc(
    "src/features/dashboard/components/EmployeeSelfServiceCockpit.tsx",
  );

  // Uses aggregated /dashboard/employee React Query service
  assert.ok(src.includes("getEmployeeDashboard"));
  assert.ok(src.includes("employeeDashboardKeys.detail(user?.id)"));
  assert.ok(src.includes("useMyProfileEligibility"));

  // Handles null, unavailable, error/retry, and onboarding states cleanly
  assert.ok(src.includes("No active salary structure assigned yet."));
  assert.ok(src.includes("No finalized payslip generated yet."));
  assert.ok(src.includes("Expense summary unavailable for your current access."));
  assert.ok(src.includes("Unable to load your self-service summary"));
  assert.ok(src.includes("dashboardQuery.refetch()"));
  assert.ok(src.includes("Complete Your Onboarding Profile"));

  // Links to completed ESS sub-pages
  assert.ok(src.includes('href="/salary"'));
  assert.ok(src.includes('href="/expenses"'));
  assert.ok(src.includes('href="/payslips"'));
  assert.ok(src.includes('href="/profile"'));

  // Eliminates redundant initial getTodayAttendance call
  assert.ok(!src.includes("getTodayAttendance()"));

  // Must never import or render HR Dashboard / org KPIs
  assert.ok(!src.includes("HrWorkforceOverview"));
  assert.ok(!src.includes("HrOperationsPanel"));
  assert.ok(!src.includes("HrKpiGrid"));
  assert.ok(!src.includes("/dashboard/hr"));

  // ESS cleanup contracts: Comp-Off quick link to /leaves without embedding form, max 3 recent leave requests, no Team Leave Approvals
  assert.ok(!src.includes("<EmployeeCompOffSection"));
  assert.ok(!src.includes("getPendingLeaveApprovals"));
  assert.ok(!src.includes("Team Pending Leave Approvals"));
  assert.ok(src.includes('href="/leaves"'));
  assert.ok(src.includes("myRequests.slice(0, 3)"));

  const headerSrc = readSrc("src/features/dashboard/components/DashboardHeader.tsx");
  assert.ok(headerSrc.includes("Welcome,"));
  assert.ok(headerSrc.includes("Refresh"));
  assert.ok(!headerSrc.includes("NestJS REST API"));
});

test("HomePage provides read-only historical ESS shortcuts for offboarded users while keeping operational cockpit hidden", () => {
  const pageSrc = readSrc("src/app/(protected)/page.tsx");
  assert.ok(pageSrc.includes('restrictionReason === "PENDING_APPROVAL"'));
  assert.ok(pageSrc.includes('href="/profile">My Profile'));
  assert.ok(pageSrc.includes('href="/salary">My Salary'));
  assert.ok(pageSrc.includes("PERMISSIONS.EXPENSES_VIEW_OWN"));
  assert.ok(pageSrc.includes("PERMISSIONS.PAYSLIPS_VIEW_OWN"));
  assert.ok(pageSrc.includes("!isHrmsRestricted"));
});

test("getEmployeeDashboard preserves non-zero carriedForward days and cockpit renders carried forward summary", async () => {
  const restore = installMockFetch(async () => {
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          employee: {
            profile: {
              id: "emp-1",
              firstName: "Asha",
              lastName: "Rao",
              employmentStatus: "ACTIVE",
            },
            employmentStatus: "ACTIVE",
            onboardingStatus: "COMPLETED",
          },
          attendance: null,
          leave: {
            totalAvailableDays: 17,
            totalPendingDays: 1,
            pendingRequestsCount: 1,
            balances: [
              {
                leaveTypeId: "lt-el",
                leaveTypeName: "Earned Leave",
                allocated: 15,
                carriedForward: 5,
                used: 2,
                pending: 1,
                available: 17,
              },
            ],
          },
          salary: null,
          expenses: null,
          payroll: null,
          onboarding: null,
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  });

  try {
    const res = await getEmployeeDashboard();
    assert.equal(res.leave?.balances[0].carriedForward, 5);
    assert.equal(res.leave?.balances[0].available, 17);
  } finally {
    restore();
  }

  const cockpitSrc = readSrc(
    "src/features/dashboard/components/EmployeeSelfServiceCockpit.tsx",
  );
  assert.equal(cockpitSrc.includes("carriedForward: 0"), false);
  assert.ok(cockpitSrc.includes("carriedForward: b.carriedForward ?? 0"));
  assert.ok(cockpitSrc.includes("carried forward"));
});
