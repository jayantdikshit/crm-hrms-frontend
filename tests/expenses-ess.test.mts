import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { QueryClient } from "@tanstack/react-query";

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
  buildExpenseFormData,
  buildUpdateExpenseFormData,
  ExpenseFormSchema,
  validateReceiptFile,
} = await import("../src/schemas/expense.schema.ts");
const {
  cancelMyExpense,
  createMyExpense,
  expenseKeys,
  fetchExpenseReceiptDownloadUrl,
  getMyExpenseById,
  invalidateMyExpenseQueries,
  listMyExpenses,
  updateMyExpense,
} = await import("../src/features/hr/expenses/expensesService.ts");
const { ApiError } = await import("../src/lib/error/apiError.ts");
const { ROUTE_PERMISSIONS } = await import(
  "../src/lib/permissions/routePermissions.ts"
);
const { OPERATIONAL_HRMS_ROUTE_PREFIXES } = await import(
  "../src/hooks/useHrmsEligibility.ts"
);
const { getLocalTodayIsoDate } = await import("../src/schemas/date.utils.ts");

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), "utf8");
}

function isoDaysAgo(days: number): string {
  const [y, m, d] = getLocalTodayIsoDate().split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

test("1. Expense schemas validate currency, 2-decimal money, 90-day calendar dates, receipt files, and strip server-owned fields", () => {
  const today = getLocalTodayIsoDate();

  const valid = ExpenseFormSchema.parse({
    title: "Client Travel Cab",
    category: "TRANSPORT",
    amount: 450.5,
    currency: "usd",
    expenseDate: today,
    description: "Airport ride",
  });
  assert.equal(valid.currency, "USD");
  assert.equal(valid.amount, 450.5);

  // Reject >2 decimals, <=0 amount, unsupported currency, future date, and >90-day date
  assert.throws(() =>
    ExpenseFormSchema.parse({
      title: "Bad decimals",
      category: "MEALS",
      amount: 12.345,
      expenseDate: today,
    }),
  );
  assert.throws(() =>
    ExpenseFormSchema.parse({
      title: "Zero claim",
      category: "MEALS",
      amount: 0,
      expenseDate: today,
    }),
  );
  assert.throws(() =>
    ExpenseFormSchema.parse({
      title: "Unsupported coin",
      category: "MEALS",
      amount: 100,
      currency: "BTC",
      expenseDate: today,
    }),
  );
  assert.throws(() =>
    ExpenseFormSchema.parse({
      title: "Future expense",
      category: "TRAVEL",
      amount: 200,
      expenseDate: isoDaysAgo(-2),
    }),
  );
  assert.throws(() =>
    ExpenseFormSchema.parse({
      title: "Too old expense",
      category: "TRAVEL",
      amount: 200,
      expenseDate: isoDaysAgo(95),
    }),
  );

  // Receipt MIME & size checks (5 MB max, non-empty PDF/JPEG/PNG)
  assert.equal(
    validateReceiptFile({ size: 1024, type: "application/pdf" }),
    null,
  );
  assert.equal(validateReceiptFile({ size: 1024, type: "image/jpg" }), null);
  assert.equal(validateReceiptFile({ size: 1024, type: "image/png" }), null);
  assert.ok(validateReceiptFile({ size: 0, type: "application/pdf" }));
  assert.ok(
    validateReceiptFile({ size: 5 * 1024 * 1024 + 1, type: "application/pdf" }),
  );
  assert.ok(validateReceiptFile({ size: 1024, type: "text/html" }));

  // FormData omits arbitrary client-injected employeeId/status/version
  const fd = buildExpenseFormData({
    title: "Team Lunch",
    category: "MEALS",
    amount: 1200,
    currency: "INR",
    expenseDate: today,
    description: "Sprint retrospective lunch",
    employeeId: "65f1a2b3c4d5e6f7a8b9c001",
    status: "APPROVED",
    version: 99,
  } as never);
  assert.equal(fd.get("employeeId"), null);
  assert.equal(fd.get("status"), null);
  assert.equal(fd.get("version"), null);
  assert.equal(fd.get("amount"), "1200.00");

  assert.throws(() => buildUpdateExpenseFormData({}));
});

test("2. expensesService integrates ESS endpoints, FormData uploads, one-shot receipt URLs, and 403/409 error propagation", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; isFormData: boolean }> = [];
  const today = getLocalTodayIsoDate();

  const sampleExpense = {
    id: "65f1a2b3c4d5e6f7a8b9c010",
    employeeId: "65f1a2b3c4d5e6f7a8b9c001",
    reportingManagerId: "65f1a2b3c4d5e6f7a8b9c002",
    title: "Client Travel Cab",
    category: "TRANSPORT",
    description: "Airport pickup",
    amount: "450.50",
    currency: "INR",
    expenseDate: today,
    receipt: {
      fileName: "cab.pdf",
      mimeType: "application/pdf",
      fileSize: 1024,
      uploadedAt: "2026-12-01T10:00:00.000Z",
    },
    status: "PENDING_MANAGER_APPROVAL",
    managerApproval: null,
    hrApproval: null,
    rejection: null,
    reimbursement: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    version: 0,
  };

  try {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      calls.push({ url, method, isFormData: init?.body instanceof FormData });

      if (url.includes("/expenses/my?")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: [sampleExpense],
            meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.endsWith(`/expenses/my/${sampleExpense.id}`) && method === "GET") {
        return new Response(
          JSON.stringify({ success: true, data: sampleExpense }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.endsWith("/expenses") && method === "POST") {
        return new Response(
          JSON.stringify({ success: true, data: sampleExpense }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        );
      }

      if (
        url.endsWith(`/expenses/my/${sampleExpense.id}`) &&
        method === "PATCH"
      ) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { ...sampleExpense, amount: "500.00" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (
        url.endsWith(`/expenses/my/${sampleExpense.id}`) &&
        method === "DELETE"
      ) {
        return new Response(
          JSON.stringify({
            success: true,
            message: "Expense claim cancelled successfully.",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.endsWith(`/expenses/${sampleExpense.id}/receipt`)) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              url: "https://s3.example.com/signed-receipt-300s",
              fileName: "cab.pdf",
              mimeType: "application/pdf",
              fileSize: 1024,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response(
        JSON.stringify({ success: false, message: "Not found" }),
        { status: 404, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const ac = new AbortController();
    const listRes = await listMyExpenses(
      { page: 1, limit: 20, status: "PENDING_MANAGER_APPROVAL" },
      { signal: ac.signal },
    );
    assert.equal(listRes.data.length, 1);
    assert.equal(listRes.meta.total, 1);

    const detail = await getMyExpenseById(sampleExpense.id, {
      signal: ac.signal,
    });
    assert.equal(detail.id, sampleExpense.id);

    const created = await createMyExpense({
      title: "Client Travel Cab",
      category: "TRANSPORT",
      amount: 450.5,
      currency: "INR",
      expenseDate: today,
      description: "Airport pickup",
    });
    assert.equal(created.amount, "450.50");

    const updated = await updateMyExpense(sampleExpense.id, {
      amount: 500,
    });
    assert.equal(updated.amount, "500.00");

    const cancelled = await cancelMyExpense(sampleExpense.id);
    assert.ok(cancelled.message.includes("cancelled"));

    const receiptInfo = await fetchExpenseReceiptDownloadUrl(sampleExpense.id, {
      signal: ac.signal,
    });
    assert.equal(receiptInfo.fileName, "cab.pdf");
    assert.equal(receiptInfo.url, "https://s3.example.com/signed-receipt-300s");

    assert.equal(calls.find((c) => c.method === "POST")?.isFormData, true);
    assert.equal(calls.find((c) => c.method === "PATCH")?.isFormData, true);

    // Verify 403 cross-employee and 409 status conflict propagate cleanly
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: false,
          message: "You are not authorized to access this expense claim.",
        }),
        { status: 403, headers: { "Content-Type": "application/json" } },
      )) as typeof fetch;

    await assert.rejects(
      () => getMyExpenseById("65f1a2b3c4d5e6f7a8b9c999"),
      (err: unknown) => err instanceof ApiError && err.status === 403,
    );

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: false,
          message:
            "Only claims pending manager approval can be cancelled.",
        }),
        { status: 409, headers: { "Content-Type": "application/json" } },
      )) as typeof fetch;

    await assert.rejects(
      () => cancelMyExpense(sampleExpense.id),
      (err: unknown) => err instanceof ApiError && err.status === 409,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("3. Expenses isolate cache keys by user, avoid signed URL caching/storage, preserve separated read access, and never expose HR approval queues", async () => {
  const qc = new QueryClient();
  const keyA = expenseKeys.myList("user-a", { page: 1 });
  const keyB = expenseKeys.myList("user-b", { page: 1 });
  const detailA = expenseKeys.myDetail("exp-1", "user-a");

  assert.notDeepEqual(keyA, keyB);
  qc.setQueryData(keyA, { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } });
  qc.setQueryData(detailA, { id: "exp-1" });
  qc.setQueryData(["employee-dashboard", "user-a"], { ok: true });

  await invalidateMyExpenseQueries(qc, { id: "exp-1" });
  assert.equal(qc.getQueryState(keyA)?.isInvalidated, true);
  assert.equal(qc.getQueryState(detailA)?.isInvalidated, true);
  assert.equal(
    qc.getQueryState(["employee-dashboard", "user-a"])?.isInvalidated,
    true,
  );

  // Route & separated lifecycle alignment
  const expensesRule = ROUTE_PERMISSIONS.find((r) => r.prefix === "/expenses");
  assert.ok(expensesRule);
  assert.ok(expensesRule.anyOf.includes("expenses.view_own"));
  assert.equal(expensesRule.anyOf.includes("expenses.view"), false);
  assert.equal(
    (OPERATIONAL_HRMS_ROUTE_PREFIXES as readonly string[]).includes("/expenses"),
    false,
  );

  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");
  assert.ok(sidebarSrc.includes('href: "/expenses"'));
  assert.ok(sidebarSrc.includes('restrictionReason === "PENDING_APPROVAL"'));

  const detailSrc = readSrc(
    "src/features/hr/expenses/components/ExpenseDetailModal.tsx",
  );
  assert.equal(detailSrc.includes("localStorage"), false);
  assert.equal(detailSrc.includes("sessionStorage"), false);
  assert.ok(detailSrc.includes("fetchExpenseReceiptDownloadUrl"));

  const pageSrc = readSrc("src/app/(protected)/expenses/page.tsx");
  assert.ok(pageSrc.includes("isSeparated"));
  assert.ok(pageSrc.includes('PENDING_MANAGER_APPROVAL'));
  assert.equal(pageSrc.includes("manager/pending"), false);
  assert.equal(pageSrc.includes("hr/pending"), false);
  assert.equal(pageSrc.includes("/reimburse"), false);
  assert.equal(pageSrc.includes("reimburseExpense"), false);
  assert.equal(pageSrc.includes("window.prompt("), false);
  assert.equal(pageSrc.includes("window.confirm("), false);
});

const { formatIsoDateToDDMMYYYY } = await import("../src/schemas/date.utils.ts");
const { getDataTablePaginationState } = await import(
  "../src/components/tables/pagination.ts"
);
const { normalizeMyExpensesQueryParams } = await import(
  "../src/features/hr/expenses/expensesService.ts"
);

test("4. My Expenses formats dates as DD/MM/YYYY, hides zero-record pagination, shows record ranges, and caps limit at backend max 100", () => {
  assert.equal(formatIsoDateToDDMMYYYY("2026-12-29"), "29/12/2026");
  assert.equal(formatIsoDateToDDMMYYYY("2026-01-05T10:20:00.000Z"), "05/01/2026");
  assert.equal(formatIsoDateToDDMMYYYY(null), "—");

  const emptyPagination = getDataTablePaginationState({
    totalCount: 0,
    pageIndex: 0,
    pageSize: 20,
    hasManualPagination: true,
    dataLength: 0,
    showRangeSummary: true,
    hideWhenEmpty: true,
  });
  assert.equal(emptyPagination.showPagination, false);
  assert.equal(emptyPagination.pageLabel, "");
  assert.equal(emptyPagination.canPrevPage, false);
  assert.equal(emptyPagination.canNextPage, false);

  const populatedPagination = getDataTablePaginationState({
    totalCount: 45,
    pageIndex: 0,
    pageSize: 20,
    hasManualPagination: true,
    dataLength: 20,
    showRangeSummary: true,
    hideWhenEmpty: true,
  });
  assert.equal(populatedPagination.showPagination, true);
  assert.equal(populatedPagination.totalLabel, "Showing 1–20 of 45 records");
  assert.equal(populatedPagination.pageLabel, "Page 1 of 3");
  assert.equal(populatedPagination.canPrevPage, false);
  assert.equal(populatedPagination.canNextPage, true);

  assert.equal(
    normalizeMyExpensesQueryParams({ limit: 500 }).limit,
    100,
  );

  const pageSrc = readSrc("src/app/(protected)/expenses/page.tsx");
  assert.ok(pageSrc.includes("From Date"));
  assert.ok(pageSrc.includes("To Date"));
  assert.ok(pageSrc.includes("From Date cannot be later than To Date."));
  assert.ok(pageSrc.includes("formatIsoDateToDDMMYYYY"));
  assert.ok(pageSrc.includes("getEmployeeDashboard"));
  assert.ok(pageSrc.includes("showRangeSummary"));
  assert.ok(pageSrc.includes("hideWhenEmpty"));
  assert.ok(pageSrc.includes("onSettledChange: handleDebouncedSearch"));
});
