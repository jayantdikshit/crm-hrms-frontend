import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");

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
  listManagerPendingExpenses,
  processManagerExpenseApproval,
  getExpenseById,
  invalidateManagerExpenseQueries,
  normalizeManagerPendingExpensesQueryParams,
  expenseKeys,
} = await import("../src/features/hr/expenses/expensesService.ts");
const { ApiError } = await import("../src/lib/error/apiError.ts");
const { evaluateManagerDashboardCapabilities } = await import(
  "../src/features/dashboard/managerDashboardUtils.ts"
);
const { PERMISSIONS } = await import("../src/lib/permissions/permissions.ts");

function makePermHelpers(perms: readonly string[], isAuthenticated = true) {
  const permSet = new Set(perms);
  const hasPermission = (p: string) =>
    isAuthenticated && (permSet.has("*") || permSet.has(p));
  const hasAnyPermission = (...ps: string[]) => ps.some(hasPermission);
  return { hasPermission, hasAnyPermission };
}

test("1. Manager expense service exclusively calls /expenses/manager/pending, /expenses/:id, and /expenses/:id/manager-approval with AbortSignal", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{
    url: string;
    method: string;
    body?: string;
    hasSignal: boolean;
  }> = [];

  try {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      const body = typeof init?.body === "string" ? init.body : undefined;
      calls.push({ url, method, body, hasSignal: Boolean(init?.signal) });

      if (url.includes("/expenses/exp-mgr-1/manager-approval")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              id: "exp-mgr-1",
              status: "PENDING_HR_APPROVAL",
              employeeName: "Alice Verma",
              employeeCode: "ENG/2026/01",
              branchName: "Pune HQ",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.includes("/expenses/exp-mgr-1")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              id: "exp-mgr-1",
              employeeName: "Alice Verma",
              employeeCode: "ENG/2026/01",
              branchName: "Pune HQ",
              status: "PENDING_MANAGER_APPROVAL",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response(
        JSON.stringify({
          success: true,
          data: [
            {
              id: "exp-mgr-1",
              employeeId: "emp-1",
              employeeName: "Alice Verma",
              employeeCode: "ENG/2026/01",
              branchId: "br-1",
              branchName: "Pune HQ",
              status: "PENDING_MANAGER_APPROVAL",
            },
          ],
          meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const ac = new AbortController();
    const pendingRes = await listManagerPendingExpenses(
      {
        page: 1,
        limit: 200,
        category: "TRAVEL",
        employeeId: "65f1a2b3c4d5e6f7a8b9c001",
        search: "  flight ",
      },
      { signal: ac.signal },
    );
    assert.equal(pendingRes.data.length, 1);
    assert.equal(pendingRes.data[0].employeeName, "Alice Verma");
    assert.equal(calls[0].hasSignal, true);
    assert.ok(calls[0].url.includes("/expenses/manager/pending?"));
    assert.equal(calls[0].url.includes("/expenses/hr/pending"), false);
    assert.ok(calls[0].url.includes("limit=100"));
    assert.ok(calls[0].url.includes("search=flight"));
    assert.equal(calls[0].url.includes("status="), false);

    const detail = await getExpenseById("exp-mgr-1", { signal: ac.signal });
    assert.equal(detail.id, "exp-mgr-1");
    assert.equal(calls[1].hasSignal, true);
    assert.ok(calls[1].url.endsWith("/expenses/exp-mgr-1"));

    const decisionRes = await processManagerExpenseApproval("exp-mgr-1", {
      decision: "APPROVE",
      remarks: "Travel pre-approved",
    });
    assert.equal(decisionRes.status, "PENDING_HR_APPROVAL");
    assert.equal(calls[2].method, "PATCH");
    assert.ok(calls[2].url.endsWith("/expenses/exp-mgr-1/manager-approval"));
    assert.equal(calls[2].url.includes("/hr-approval"), false);
    assert.deepEqual(JSON.parse(calls[2].body ?? "{}"), {
      decision: "APPROVE",
      remarks: "Travel pre-approved",
    });

    // Propagates 403/409 errors cleanly
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: false,
          message: "Only the employee’s assigned reporting manager can approve or reject this claim.",
        }),
        { status: 403, headers: { "Content-Type": "application/json" } },
      )) as typeof fetch;

    await assert.rejects(
      () =>
        processManagerExpenseApproval("exp-mgr-1", {
          decision: "REJECT",
          reason: "Unauthorized test",
        }),
      (err: unknown) => err instanceof ApiError && err.status === 403,
    );

    // Query keys include user isolation, filters, and invalidate cleanly
    assert.notDeepEqual(
      expenseKeys.managerPendingList("mgr-1", { page: 1 }),
      expenseKeys.managerPendingList("mgr-2", { page: 1 }),
    );
    assert.deepEqual(normalizeManagerPendingExpensesQueryParams({ limit: 500 }), {
      limit: 100,
    });

    const invalidated: unknown[] = [];
    const mockQueryClient = {
      invalidateQueries: async ({ queryKey }: { queryKey: unknown }) => {
        invalidated.push(queryKey);
      },
    };
    await invalidateManagerExpenseQueries(mockQueryClient as never, {
      id: "exp-mgr-1",
    });
    assert.deepEqual(invalidated, [
      expenseKeys.managerPendingLists(),
      ["manager-dashboard"],
      expenseKeys.hrLists(),
      expenseKeys.hrPendingLists(),
      ["hr-dashboard"],
      ["expenses", "my", "list"],
      ["employee-dashboard"],
      ["expenses", "manager", "detail", "exp-mgr-1"],
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("2. evaluateManagerDashboardCapabilities gates manager expense flags on EXPENSES_MANAGER_APPROVE, linked profile, and unrestricted status", () => {
  const withMgrPerm = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...makePermHelpers([PERMISSIONS.EXPENSES_MANAGER_APPROVE]),
  });
  assert.equal(withMgrPerm.canViewPendingTeamExpenses, true);
  assert.equal(withMgrPerm.canApproveTeamExpenses, true);
  assert.equal(withMgrPerm.canFetchScopedTeamExpenses, true);
  assert.equal(withMgrPerm.canViewMyTeam, true);

  // Without linked employee profile -> UI capability false and fetches blocked
  const withoutProfile = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: false,
    ...makePermHelpers([PERMISSIONS.EXPENSES_MANAGER_APPROVE]),
  });
  assert.equal(withoutProfile.canFetchScopedTeamExpenses, false);

  // Restricted HRMS workspace -> fetches blocked
  const restricted = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: true,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...makePermHelpers([PERMISSIONS.EXPENSES_MANAGER_APPROVE]),
  });
  assert.equal(restricted.canFetchScopedTeamExpenses, false);

  // HR expense permissions alone do NOT unlock Manager expense flags
  const hrOnly = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...makePermHelpers([
      PERMISSIONS.EXPENSES_VIEW,
      PERMISSIONS.EXPENSES_HR_APPROVE,
      PERMISSIONS.EXPENSES_REIMBURSE,
    ]),
  });
  assert.equal(hrOnly.canViewPendingTeamExpenses, false);
  assert.equal(hrOnly.canApproveTeamExpenses, false);
  assert.equal(hrOnly.canFetchScopedTeamExpenses, false);
});
