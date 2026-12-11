import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { QueryClient } from "@tanstack/react-query";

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
  ORG_SEARCH_DEBOUNCE_MS,
  normalizeSearchTerm,
  createDebouncedScheduler,
} = await import("../src/hooks/useDebouncedValue.ts");

const {
  employeeKeys,
  invalidateOnboardingQueries,
  listEmployees,
  normalizeListEmployeesParams,
} = await import("../src/features/hr/employees/employeesService.ts");

const {
  DEFAULT_QUEUE_EMPLOYMENT_FILTER,
  DEFAULT_QUEUE_ONBOARDING_FILTER,
  DEFAULT_QUEUE_SORT_BY,
  DEFAULT_QUEUE_SORT_ORDER,
  apiSortToQueueSorting,
  getOnboardingQueueCountLabel,
  getOnboardingQueueEmptyMessage,
  isAwaitingHrApprovalPreset,
  mapQueueSortingToApiSort,
} = await import("../src/features/hr/employees/onboardingQueueHelpers.ts");

const { getDataTablePaginationState } = await import(
  "../src/components/tables/pagination.ts"
);

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function createFakeTimerHarness() {
  let now = 0;
  let nextId = 1;
  const tasks = new Map<number, { runAt: number; fn: () => void }>();

  return {
    setTimer: (fn: () => void, ms: number) => {
      const id = nextId++;
      tasks.set(id, { runAt: now + ms, fn });
      return id as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimer: (id: ReturnType<typeof setTimeout>) => {
      tasks.delete(id as unknown as number);
    },
    advanceBy: (ms: number) => {
      now += ms;
      const ready = [...tasks.entries()]
        .filter(([, task]) => task.runAt <= now)
        .sort((a, b) => a[1].runAt - b[1].runAt);
      for (const [id, task] of ready) {
        tasks.delete(id);
        task.fn();
      }
    },
  };
}

test("1. Search debounce avoids keystroke storms, trims whitespace, deduplicates identical queries, supports Clear, and resets page", async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    requestedUrls.push(String(input));
    return jsonResponse({
      success: true,
      data: [],
      meta: { total: 42, page: 1, limit: 20, totalPages: 3 },
    });
  }) as typeof fetch;

  const timers = createFakeTimerHarness();
  let page = 3;
  const committed: string[] = [];

  const scheduler = createDebouncedScheduler("", ORG_SEARCH_DEBOUNCE_MS, {
    normalize: normalizeSearchTerm,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    onCommit: (settled) => {
      page = 1;
      committed.push(settled);
      void listEmployees(
        normalizeListEmployeesParams({
          page,
          limit: 20,
          search: settled,
          onboardingStatus: "completed",
          employmentStatus: "pending_approval",
          sortBy: "createdAt",
          sortOrder: "desc",
        }),
      );
    },
  });

  try {
    assert.equal(ORG_SEARCH_DEBOUNCE_MS, 350);

    // Rapid partial typing by name -> 0 requests while typing
    for (const chunk of ["p", "pr", "pri", "priy", "priya"]) {
      scheduler.schedule(chunk);
      timers.advanceBy(80);
    }
    assert.equal(requestedUrls.length, 0);

    timers.advanceBy(350);
    assert.equal(requestedUrls.length, 1);
    assert.equal(page, 1);
    assert.ok(requestedUrls[0].includes("search=priya"));

    // Leading/trailing whitespace producing identical settled value fires 0 extra requests
    scheduler.schedule("  priya   ");
    timers.advanceBy(400);
    assert.equal(requestedUrls.length, 1);

    // Search by code, then quickly replace with email -> only email executes
    scheduler.schedule("EMP-1024");
    timers.advanceBy(100);
    scheduler.schedule("ananya@acme.com");
    timers.advanceBy(350);
    assert.equal(requestedUrls.length, 2);
    assert.ok(requestedUrls[1].includes("search=ananya%40acme.com"));

    // Clear search immediately restores unfiltered queue and resets page to 1
    page = 2;
    scheduler.flushNow("");
    assert.equal(page, 1);
    assert.equal(requestedUrls.length, 3);
    assert.equal(requestedUrls[2].includes("search="), false);
    assert.deepEqual(committed, ["priya", "ananya@acme.com", ""]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("2. Filter combinations, query keys, sorting mapping, and AbortSignal cancellation work together accurately", async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; aborted: boolean }> = [];
  let holdSecondRequest = false;
  let resolveHeld: ((res: Response) => void) | null = null;

  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const entry = { url: String(input), aborted: false };
    requests.push(entry);

    if (holdSecondRequest) {
      return new Promise<Response>((resolve, reject) => {
        resolveHeld = resolve;
        init?.signal?.addEventListener("abort", () => {
          entry.aborted = true;
          reject(new DOMException("The operation was aborted.", "AbortError"));
        });
      });
    }

    return Promise.resolve(
      jsonResponse({
        success: true,
        data: [{ id: "emp-1", employeeCode: "E-1" }],
        meta: { total: 27, page: 1, limit: 20, totalPages: 2 },
      }),
    );
  }) as typeof fetch;

  try {
    // Completed + Pending Approval
    const resBoth = await listEmployees(
      normalizeListEmployeesParams({
        page: 1,
        limit: 20,
        onboardingStatus: "completed",
        employmentStatus: "pending_approval",
        sortBy: "dateOfJoining",
        sortOrder: "asc",
      }),
    );
    assert.equal(resBoth.meta.total, 27);
    assert.ok(requests[0].url.includes("onboardingStatus=completed"));
    assert.ok(requests[0].url.includes("employmentStatus=pending_approval"));
    assert.ok(requests[0].url.includes("sortBy=dateOfJoining"));
    assert.ok(requests[0].url.includes("sortOrder=asc"));

    // Outdated in-flight search request aborted via AbortSignal
    holdSecondRequest = true;
    const ac = new AbortController();
    const inFlightPromise = listEmployees(
      normalizeListEmployeesParams({
        page: 1,
        limit: 20,
        search: "stale",
        onboardingStatus: "completed",
        employmentStatus: "pending_approval",
      }),
      { signal: ac.signal },
    );
    ac.abort();
    await assert.rejects(() => inFlightPromise);
    assert.equal(requests[1].aborted, true);
    holdSecondRequest = false;
    void resolveHeld;

    // Search + Completed only
    await listEmployees(
      normalizeListEmployeesParams({
        page: 1,
        limit: 50,
        search: "rohan",
        onboardingStatus: "completed",
      }),
    );
    assert.ok(requests[2].url.includes("search=rohan"));
    assert.ok(requests[2].url.includes("onboardingStatus=completed"));
    assert.equal(requests[2].url.includes("employmentStatus="), false);

    // Search + Pending Approval only
    await listEmployees(
      normalizeListEmployeesParams({
        page: 1,
        limit: 20,
        search: "rohan",
        employmentStatus: "pending_approval",
      }),
    );
    assert.ok(requests[3].url.includes("search=rohan"));
    assert.ok(requests[3].url.includes("employmentStatus=pending_approval"));
    assert.equal(requests[3].url.includes("onboardingStatus="), false);

    // Query keys incorporate search, both filters, sorting, page, and limit distinctly
    const keyDefault = employeeKeys.list({
      page: 1,
      limit: 20,
      onboardingStatus: "completed",
      employmentStatus: "pending_approval",
      sortBy: "createdAt",
      sortOrder: "desc",
    });
    const keySorted = employeeKeys.list({
      page: 1,
      limit: 20,
      onboardingStatus: "completed",
      employmentStatus: "pending_approval",
      sortBy: "firstName",
      sortOrder: "asc",
    });
    const keyFiltered = employeeKeys.list({
      page: 2,
      limit: 50,
      search: "E-101",
      onboardingStatus: "in_progress",
      employmentStatus: "pending_approval",
      sortBy: "createdAt",
      sortOrder: "desc",
    });
    assert.notDeepEqual(keyDefault, keySorted);
    assert.notDeepEqual(keyDefault, keyFiltered);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("3. Sorting helpers, contextual empty/count labels, and pagination state handle zero and multi-page queues", () => {
  assert.deepEqual(mapQueueSortingToApiSort([{ id: "firstName", desc: false }]), {
    sortBy: "firstName",
    sortOrder: "asc",
  });
  assert.deepEqual(
    mapQueueSortingToApiSort([{ id: "dateOfJoining", desc: true }]),
    { sortBy: "dateOfJoining", sortOrder: "desc" },
  );
  assert.deepEqual(mapQueueSortingToApiSort([]), {
    sortBy: DEFAULT_QUEUE_SORT_BY,
    sortOrder: DEFAULT_QUEUE_SORT_ORDER,
  });
  assert.deepEqual(
    mapQueueSortingToApiSort([{ id: "departmentId", desc: false }]),
    { sortBy: "createdAt", sortOrder: "desc" },
  );
  assert.deepEqual(apiSortToQueueSorting("createdAt", "desc"), []);
  assert.deepEqual(apiSortToQueueSorting("firstName", "asc"), [
    { id: "firstName", desc: false },
  ]);

  assert.equal(
    isAwaitingHrApprovalPreset(
      DEFAULT_QUEUE_ONBOARDING_FILTER,
      DEFAULT_QUEUE_EMPLOYMENT_FILTER,
    ),
    true,
  );
  assert.equal(isAwaitingHrApprovalPreset("in_progress", "pending_approval"), false);

  assert.equal(
    getOnboardingQueueCountLabel(0, true, false),
    "0 Awaiting Approval",
  );
  assert.equal(
    getOnboardingQueueCountLabel(14, true, false),
    "14 Awaiting Approval",
  );
  assert.equal(getOnboardingQueueCountLabel(1, false, false), "1 Record");
  assert.equal(getOnboardingQueueCountLabel(5, true, true), "5 Records");

  assert.equal(
    getOnboardingQueueEmptyMessage({ isDefaultPreset: true, hasSearch: false }),
    "No employees are currently awaiting HR approval.",
  );
  assert.equal(
    getOnboardingQueueEmptyMessage({ isDefaultPreset: false, hasSearch: false }),
    "No employees match the selected search or onboarding filters.",
  );
  assert.equal(
    getOnboardingQueueEmptyMessage({ isDefaultPreset: true, hasSearch: true }),
    "No employees match the selected search or onboarding filters.",
  );

  // Zero-record pagination & multi-page boundary state
  const emptyPg = getDataTablePaginationState({
    totalCount: 0,
    pageIndex: 0,
    pageSize: 20,
    hasManualPagination: true,
    dataLength: 0,
  });
  assert.equal(emptyPg.canPrevPage, false);
  assert.equal(emptyPg.canNextPage, false);

  const page2Pg = getDataTablePaginationState({
    totalCount: 45,
    pageIndex: 1,
    pageSize: 20,
    hasManualPagination: true,
    dataLength: 20,
  });
  assert.equal(page2Pg.pageCount, 3);
  assert.equal(page2Pg.canPrevPage, true);
  assert.equal(page2Pg.canNextPage, true);
});

test("4. Targeted cache invalidation and page/DataTable wiring match optimization and RBAC rules", async () => {
  const qc = new QueryClient();
  const listKey = employeeKeys.list({
    page: 1,
    limit: 20,
    onboardingStatus: "completed",
    employmentStatus: "pending_approval",
  });
  const detailKey = employeeKeys.onboardingDetail("emp-1");
  const unrelatedPayrollKey = ["payroll-employees"];
  const unrelatedAttendanceKey = ["attendance-employees"];

  qc.setQueryData(listKey, { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } });
  qc.setQueryData(detailKey, { employeeId: "emp-1" });
  qc.setQueryData(unrelatedPayrollKey, [{ id: "emp-1" }]);
  qc.setQueryData(unrelatedAttendanceKey, [{ id: "emp-1" }]);

  await invalidateOnboardingQueries(qc, "emp-1");

  assert.equal(qc.getQueryState(listKey)?.isInvalidated, true);
  assert.equal(qc.getQueryState(detailKey)?.isInvalidated, true);
  assert.equal(qc.getQueryState(unrelatedPayrollKey)?.isInvalidated, false);
  assert.equal(qc.getQueryState(unrelatedAttendanceKey)?.isInvalidated, false);

  const queueSrc = readSrc("src/app/(protected)/hr/onboarding/page.tsx");
  assert.ok(queueSrc.includes("manualSorting"));
  assert.ok(queueSrc.includes("getRowId={(emp) => emp.id}"));
  assert.ok(queueSrc.includes("invalidateOnboardingQueries(queryClient, emp.id)"));
  assert.equal(queueSrc.includes("invalidateEmployeeQueries("), false);
  assert.ok(queueSrc.includes("PERMISSIONS.DEPARTMENTS_VIEW"));
  assert.ok(queueSrc.includes("PERMISSIONS.DESIGNATIONS_VIEW"));
  assert.ok(queueSrc.includes("PERMISSIONS.BRANCHES_VIEW"));
  assert.ok(queueSrc.includes("formatEmployeeJoinedDate"));
  assert.ok(queueSrc.includes("handleClearSearch"));

  const dataTableSrc = readSrc("src/components/tables/DataTable.tsx");
  assert.ok(dataTableSrc.includes("manualSorting = false"));
  assert.ok(dataTableSrc.includes("getSortedRowModel: manualSorting ? undefined : getSortedRowModel()"));
  assert.ok(dataTableSrc.includes("getRowId"));
});
