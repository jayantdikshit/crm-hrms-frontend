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

const {
  listHrExpenses,
  listHrPendingExpenses,
  getExpenseById,
  processHrExpenseApproval,
  markExpenseReimbursed,
  invalidateHrExpenseQueries,
  expenseKeys,
} = await import("../src/features/hr/expenses/expensesService.ts");
const {
  HrExpenseApprovalSchema,
  ReimburseExpenseSchema,
} = await import("../src/schemas/expense.schema.ts");
const { evaluateCapabilities } = await import(
  "../src/lib/workspace/workspaceState.ts"
);
const { getRoutePermissionRule } = await import(
  "../src/lib/permissions/routePermissions.ts"
);
const { isOperationalHrmsRoute } = await import(
  "../src/hooks/useHrmsEligibility.ts"
);

test("1. HR expenses service calls canonical HR endpoints with params, PATCH bodies, and invalidates HR keys", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body?: string }> = [];

  try {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      const body = typeof init?.body === "string" ? init.body : undefined;
      calls.push({ url, method, body });

      if (url.includes("/expenses/exp-1/hr-approval")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { id: "exp-1", status: "APPROVED" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/expenses/exp-1/reimbursement")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { id: "exp-1", status: "PAID" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/expenses/exp-1")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              id: "exp-1",
              employeeName: "Asha Rao",
              employeeCode: "WEB/2026/01",
              branchName: "Bengaluru HQ",
              status: "PENDING_HR_APPROVAL",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: [],
          meta: { total: 0, page: 1, limit: 20, totalPages: 0 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    await listHrExpenses({
      page: 2,
      limit: 10,
      status: "PENDING_HR_APPROVAL",
      search: "  taxi  ",
      sortBy: "amount",
      sortOrder: "desc",
    });
    assert.ok(calls[0].url.includes("/expenses?"));
    assert.ok(calls[0].url.includes("status=PENDING_HR_APPROVAL"));
    assert.ok(calls[0].url.includes("page=2"));
    assert.ok(calls[0].url.includes("search=taxi"));
    assert.ok(calls[0].url.includes("sortBy=amount"));
    assert.ok(calls[0].url.includes("sortOrder=desc"));

    await listHrPendingExpenses({ page: 1, limit: 20, category: "TRAVEL" });
    assert.ok(calls[1].url.includes("/expenses/hr/pending?"));
    assert.equal(calls[1].url.includes("status="), false);
    assert.equal(calls[1].url.includes("sortBy="), false);

    const detail = await getExpenseById("exp-1");
    assert.equal(detail.employeeName, "Asha Rao");
    assert.equal(detail.branchName, "Bengaluru HQ");

    const approved = await processHrExpenseApproval("exp-1", {
      decision: "APPROVE",
      remarks: "Verified receipt",
    });
    assert.equal(approved.status, "APPROVED");
    assert.equal(calls[3].method, "PATCH");
    assert.deepEqual(JSON.parse(calls[3].body ?? "{}"), {
      decision: "APPROVE",
      remarks: "Verified receipt",
    });

    const paid = await markExpenseReimbursed("exp-1", {
      paidAmount: 450,
      reimbursementDate: "2026-12-28",
      paymentReference: "NEFT-9001",
    });
    assert.equal(paid.status, "PAID");
    assert.equal(calls[4].method, "PATCH");
    assert.deepEqual(JSON.parse(calls[4].body ?? "{}"), {
      paidAmount: 450,
      reimbursementDate: "2026-12-28",
      paymentReference: "NEFT-9001",
    });

    const invalidatedKeys: unknown[] = [];
    const mockQueryClient = {
      invalidateQueries: async ({ queryKey }: { queryKey: unknown }) => {
        invalidatedKeys.push(queryKey);
      },
    };
    await invalidateHrExpenseQueries(mockQueryClient as never, { id: "exp-1" });
    assert.deepEqual(invalidatedKeys, [
      expenseKeys.hrLists(),
      expenseKeys.hrPendingLists(),
      ["hr-dashboard"],
      ["manager-dashboard"],
      ["expenses", "my", "list"],
      ["employee-dashboard"],
      expenseKeys.hrDetail("exp-1"),
      ["expenses", "my", "detail", "exp-1"],
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("2. HR approval & reimbursement Zod schemas validate rejection reason length and payout fields", () => {
  assert.equal(
    HrExpenseApprovalSchema.safeParse({ decision: "APPROVE" }).success,
    true,
  );
  assert.equal(
    HrExpenseApprovalSchema.safeParse({ decision: "REJECT", reason: "no" })
      .success,
    false,
  );
  assert.equal(
    HrExpenseApprovalSchema.safeParse({
      decision: "REJECT",
      reason: "Missing GST tax invoice breakdown",
    }).success,
    true,
  );

  assert.equal(
    ReimburseExpenseSchema.safeParse({
      paidAmount: 250.5,
      reimbursementDate: "2026-12-28",
      paymentReference: "UTR-12345",
    }).success,
    true,
  );
  assert.equal(
    ReimburseExpenseSchema.safeParse({
      paidAmount: 250.5,
      reimbursementDate: "2099-01-01",
      paymentReference: "UTR-12345",
    }).success,
    false,
  );
  assert.equal(
    ReimburseExpenseSchema.safeParse({
      paidAmount: 250.5,
      reimbursementDate: "2026-12-28",
      paymentReference: "   ",
    }).success,
    false,
  );
});

test("3. /hr/expenses route permissions, workspace eligibility, and HR dashboard deep-link targets are consistent", () => {
  const rule = getRoutePermissionRule("/hr/expenses");
  assert.ok(rule);
  assert.deepEqual(rule.anyOf, [
    "expenses.view",
    "expenses.hr_approve",
    "expenses.reimburse",
  ]);
  assert.equal(rule.requireHrmsAccess, true);
  assert.equal(isOperationalHrmsRoute("/hr/expenses"), true);

  // Explicit HR expense permissions unlock HR capability when HRMS access is granted
  const cap = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    permissions: ["expenses.hr_approve"],
    roleKeys: ["custom_finance"],
  });
  assert.equal(cap.hasHrAdminPermissions, true);

  // Destination pages consume the dashboard query parameters cleanly
  const employeesPageSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  const attendancePageSrc = readSrc("src/app/(protected)/hr/attendance/page.tsx");
  const onboardingPageSrc = readSrc("src/app/(protected)/hr/onboarding/page.tsx");
  const hrExpensesPageSrc = readSrc("src/app/(protected)/hr/expenses/page.tsx");
  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");
  const guardSrc = readSrc("src/components/auth/RoutePermissionGuard.tsx");

  assert.ok(employeesPageSrc.includes("useSearchParams"));
  assert.ok(employeesPageSrc.includes("employmentStatus"));
  assert.ok(employeesPageSrc.includes("departmentId"));
  assert.ok(employeesPageSrc.includes("branchId"));
  assert.ok(attendancePageSrc.includes("useSearchParams"));
  assert.ok(attendancePageSrc.includes("isLate"));
  assert.ok(attendancePageSrc.includes("regularizations"));
  assert.ok(attendancePageSrc.includes("work-mode-requests"));
  assert.ok(onboardingPageSrc.includes("useSearchParams"));
  assert.ok(onboardingPageSrc.includes("onboardingStatus"));
  assert.ok(hrExpensesPageSrc.includes("useSearchParams"));
  assert.ok(hrExpensesPageSrc.includes("ExpenseDetailModal"));
  assert.ok(hrExpensesPageSrc.includes("HrExpenseDecisionModal"));
  assert.ok(hrExpensesPageSrc.includes("ReimburseExpenseModal"));
  assert.ok(hrExpensesPageSrc.includes("formatIsoDateToDDMMYYYY"));
  assert.equal(hrExpensesPageSrc.includes("toLocaleDateString"), false);
  assert.ok(hrExpensesPageSrc.includes("normalizeSearchTerm"));
  assert.ok(hrExpensesPageSrc.includes("onSettledChange: handleDebouncedSearchSettled"));
  assert.ok(hrExpensesPageSrc.includes("manualSorting"));
  assert.ok(hrExpensesPageSrc.includes("onSortingChange={handleSortingChange}"));
  assert.ok(hrExpensesPageSrc.includes("showRangeSummary"));
  assert.ok(hrExpensesPageSrc.includes("hideWhenEmpty"));
  assert.ok(hrExpensesPageSrc.includes("clampQueuePage"));
  assert.ok(hrExpensesPageSrc.includes("From Date"));
  assert.ok(hrExpensesPageSrc.includes("To Date"));
  assert.ok(hrExpensesPageSrc.includes("From Date cannot be after To Date."));
  assert.ok(hrExpensesPageSrc.includes('tableClassName="w-full min-w-[820px] xl:min-w-0"'));
  assert.ok(sidebarSrc.includes('href: "/hr/expenses"'));
  assert.ok(guardSrc.includes('"/hr/expenses"'));
});
