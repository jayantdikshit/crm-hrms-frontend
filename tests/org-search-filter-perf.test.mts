import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";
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
  ORG_LIST_STALE_TIME_MS,
  ORG_LOOKUP_STALE_TIME_MS,
  normalizeOrgListParams,
} = await import("../src/features/hr/shared/orgQueryParams.ts");

const {
  departmentKeys,
  listDepartments,
  invalidateDepartmentQueries,
} = await import("../src/features/hr/departments/departmentsService.ts");

const {
  designationKeys,
  listDesignations,
  invalidateDesignationQueries,
} = await import("../src/features/hr/designations/designationsService.ts");

const {
  branchKeys,
  listBranches,
  invalidateBranchQueries,
} = await import("../src/features/hr/branches/branchesService.ts");

const {
  teamKeys,
  listTeams,
  invalidateTeamQueries,
} = await import("../src/features/hr/teams/teamsService.ts");

const { getDataTablePaginationState } =
  await import("../src/components/tables/pagination.ts");

const DEPT_ID = "65b1c9e8d4a3e2f1a8b9c1a1";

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
    pendingCount: () => tasks.size,
  };
}

test("7.1 Debounce tests: no premature requests, rapid typing settles once, clearing & unchanged trimmed text avoid extra calls", async () => {
  const originalFetch = globalThis.fetch;
  const requests: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    requests.push(String(input));
    return jsonResponse({
      success: true,
      data: [{ id: DEPT_ID, name: "Platform", isActive: true }],
      meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
    });
  }) as typeof fetch;

  const timers = createFakeTimerHarness();
  let page = 5;
  const committedValues: string[] = [];

  const scheduler = createDebouncedScheduler("", ORG_SEARCH_DEBOUNCE_MS, {
    normalize: normalizeSearchTerm,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    onCommit: (settledValue) => {
      page = 1; // Mirrors handleDebouncedSearchChange in all 4 pages
      committedValues.push(settledValue);
      void listDepartments(
        normalizeOrgListParams({ page, limit: 20, search: settledValue }),
      );
    },
  });

  try {
    // Rapid typing: "p" -> "pl" -> "pla" -> "plat" every 100ms (all before 350ms settle window)
    scheduler.schedule("p");
    timers.advanceBy(100);
    scheduler.schedule("pl");
    timers.advanceBy(100);
    scheduler.schedule("pla");
    timers.advanceBy(100);
    scheduler.schedule("plat");

    // Still zero requests fired before debounce settles
    assert.equal(requests.length, 0);
    assert.equal(committedValues.length, 0);

    // Advance just shy of 350ms since last keystroke: still zero requests
    timers.advanceBy(ORG_SEARCH_DEBOUNCE_MS - 1);
    assert.equal(requests.length, 0);

    // Cross the 350ms settle boundary -> exactly ONE API request with page=1&search=plat
    timers.advanceBy(1);
    await Promise.resolve();

    assert.deepEqual(committedValues, ["plat"]);
    assert.equal(page, 1);
    assert.equal(requests.length, 1);
    assert.ok(requests[0]!.includes("page=1"));
    assert.ok(requests[0]!.includes("search=plat"));

    // Trailing/leading whitespace that normalizes to the same "plat" does NOT trigger another request
    scheduler.schedule("  plat  ");
    timers.advanceBy(ORG_SEARCH_DEBOUNCE_MS + 10);
    assert.equal(requests.length, 1);

    // Clearing search backspaces to empty -> debounces and omits obsolete `search` parameter
    page = 3;
    scheduler.schedule("");
    timers.advanceBy(ORG_SEARCH_DEBOUNCE_MS);
    await Promise.resolve();

    assert.equal(page, 1);
    assert.equal(requests.length, 2);
    assert.equal(requests[1]!.includes("search="), false);
    assert.ok(requests[1]!.includes("page=1"));

    // Immediate clear button (flushNow) cancels pending typing without waiting for timer
    scheduler.flushNow("ops");
    timers.advanceBy(ORG_SEARCH_DEBOUNCE_MS);
    await Promise.resolve();
    assert.equal(requests.length, 3);
    assert.ok(requests[2]!.includes("search=ops"));

    scheduler.schedule("ops-next");
    timers.advanceBy(100);
    page = 4;
    scheduler.flushNow("");
    timers.advanceBy(ORG_SEARCH_DEBOUNCE_MS);
    await Promise.resolve();
    assert.equal(timers.pendingCount(), 0);
    assert.equal(page, 1);
    // Only the immediate clear dispatched (search omitted), never "ops-next"
    assert.equal(requests.length, 4);
    assert.equal(requests[3]!.includes("search="), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("7.2 Filter normalization & combinations preserve peer filters and exclude unsupported params across all 4 modules", async () => {
  const originalFetch = globalThis.fetch;
  const requests: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    requests.push(String(input));
    return jsonResponse({
      success: true,
      data: [],
      meta: { total: 0, page: 1, limit: 20, totalPages: 0 },
    });
  }) as typeof fetch;

  try {
    // Normalization omits undefined, blank search, and empty departmentId
    assert.deepEqual(
      normalizeOrgListParams({
        page: 1,
        limit: 20,
        search: "   ",
        isActive: undefined,
        departmentId: "",
      }),
      { page: 1, limit: 20 },
    );

    // Departments: search + isActive only (no departmentId leaked even if passed via cast)
    await listDepartments({
      search: "  Finance ",
      isActive: true,
      page: 1,
      limit: 20,
      departmentId: DEPT_ID,
    } as never);
    assert.ok(requests.at(-1)!.includes("/api/v1/departments?"));
    assert.ok(requests.at(-1)!.includes("search=Finance"));
    assert.ok(requests.at(-1)!.includes("isActive=true"));
    assert.equal(requests.at(-1)!.includes("departmentId="), false);

    // Designations: search + isActive only
    await listDesignations({
      search: " Lead ",
      isActive: false,
      page: 2,
      limit: 10,
      departmentId: DEPT_ID,
    } as never);
    assert.ok(requests.at(-1)!.includes("/api/v1/designations?"));
    assert.ok(requests.at(-1)!.includes("search=Lead"));
    assert.ok(requests.at(-1)!.includes("isActive=false"));
    assert.equal(requests.at(-1)!.includes("departmentId="), false);

    // Branches: search + isActive only (no unsupported timezone/country param)
    await listBranches({
      search: " Mumbai ",
      isActive: true,
      page: 1,
      limit: 50,
      timezone: "Asia/Kolkata",
    } as never);
    assert.ok(requests.at(-1)!.includes("/api/v1/branches?"));
    assert.ok(requests.at(-1)!.includes("search=Mumbai"));
    assert.ok(requests.at(-1)!.includes("isActive=true"));
    assert.equal(requests.at(-1)!.includes("timezone="), false);

    // Teams: preserves combined search + departmentId + isActive + page + limit
    await listTeams({
      search: " Core ",
      departmentId: DEPT_ID,
      isActive: true,
      page: 3,
      limit: 20,
    });
    const teamUrl = requests.at(-1)!;
    assert.ok(teamUrl.includes("/api/v1/teams?"));
    assert.ok(teamUrl.includes("search=Core"));
    assert.ok(teamUrl.includes(`departmentId=${DEPT_ID}`));
    assert.ok(teamUrl.includes("isActive=true"));
    assert.ok(teamUrl.includes("page=3"));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("7.3 Pagination boundary, empty state, and previous/next checks", () => {
  const zeroState = getDataTablePaginationState({
    totalCount: 0,
    pageIndex: 0,
    pageSize: 20,
    hasManualPagination: true,
    dataLength: 0,
  });
  assert.equal(zeroState.pageCount, 0);
  assert.equal(zeroState.pageLabel, "No pages");
  assert.equal(zeroState.canPrevPage, false);
  assert.equal(zeroState.canNextPage, false);
  assert.equal(zeroState.totalLabel, "0 total records");

  const midState = getDataTablePaginationState({
    totalCount: 45,
    pageIndex: 1,
    pageSize: 20,
    hasManualPagination: true,
    dataLength: 20,
  });
  assert.equal(midState.pageCount, 3);
  assert.equal(midState.pageLabel, "Page 2 of 3");
  assert.equal(midState.canPrevPage, true);
  assert.equal(midState.canNextPage, true);

  const lastState = getDataTablePaginationState({
    totalCount: 45,
    pageIndex: 2,
    pageSize: 20,
    hasManualPagination: true,
    dataLength: 5,
  });
  assert.equal(lastState.canPrevPage, true);
  assert.equal(lastState.canNextPage, false);
});

test("7.4 TanStack Query keys, deduplication, AbortSignal cancellation, and targeted invalidation", async () => {
  // Normalized query keys produce identical structures when optional filters are omitted vs blank
  assert.deepEqual(
    departmentKeys.list({ page: 1, limit: 20, search: "  ", isActive: undefined }),
    departmentKeys.list({ page: 1, limit: 20 }),
  );
  assert.deepEqual(
    designationKeys.list({ page: 2, limit: 10, search: "Eng", isActive: true }),
    ["designations", "list", { page: 2, limit: 10, search: "Eng", isActive: true }],
  );
  assert.deepEqual(
    branchKeys.list({ page: 1, limit: 50, isActive: false }),
    ["branches", "list", { page: 1, limit: 50, isActive: false }],
  );
  assert.deepEqual(
    teamKeys.list({
      page: 1,
      limit: 20,
      search: "API",
      departmentId: DEPT_ID,
      isActive: true,
    }),
    [
      "teams",
      "list",
      { page: 1, limit: 20, search: "API", isActive: true, departmentId: DEPT_ID },
    ],
  );

  // Deduplication and result isolation across QueryClient caches
  const originalFetch = globalThis.fetch;
  let fetchCount = 0;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    fetchCount += 1;

    if (init?.signal?.aborted) {
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    }

    if (url.includes("search=abort-test")) {
      return await new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    }

    if (url.includes("search=Alpha")) {
      return jsonResponse({
        success: true,
        data: [{ id: DEPT_ID, name: "Alpha", isActive: true }],
        meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
      });
    }

    return jsonResponse({
      success: true,
      data: [{ id: "65b1c9e8d4a3e2f1a8b9c1a9", name: "Beta", isActive: true }],
      meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
    });
  }) as typeof fetch;

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  try {
    const paramsA = normalizeOrgListParams({ page: 1, limit: 20, search: "Alpha" });
    const paramsB = normalizeOrgListParams({ page: 1, limit: 20, search: "Beta" });

    // Parallel callers sharing same queryKey deduplicate into ONE network fetch
    const [resA1, resA2, resB] = await Promise.all([
      queryClient.fetchQuery({
        queryKey: departmentKeys.list(paramsA),
        queryFn: ({ signal }) => listDepartments(paramsA, { signal }),
        staleTime: ORG_LIST_STALE_TIME_MS,
      }),
      queryClient.fetchQuery({
        queryKey: departmentKeys.list(paramsA),
        queryFn: ({ signal }) => listDepartments(paramsA, { signal }),
        staleTime: ORG_LIST_STALE_TIME_MS,
      }),
      queryClient.fetchQuery({
        queryKey: designationKeys.list(paramsB),
        queryFn: ({ signal }) => listDesignations(paramsB, { signal }),
        staleTime: ORG_LIST_STALE_TIME_MS,
      }),
    ]);

    assert.equal(fetchCount, 2);
    assert.equal(resA1.data[0]?.name, "Alpha");
    assert.equal(resA2.data[0]?.name, "Alpha");
    assert.equal(resB.data[0]?.name, "Beta");

    // External AbortSignal cancels apiClient cleanly as AbortError (NOT 408 timeout)
    const abortCtrl = new AbortController();
    const pendingPromise = listBranches(
      { page: 1, limit: 20, search: "abort-test" },
      { signal: abortCtrl.signal },
    );
    abortCtrl.abort();
    await assert.rejects(
      () => pendingPromise,
      (err: unknown) => err instanceof Error && err.name === "AbortError",
    );

    // Targeted invalidation verification (only relevant org & lookup keys)
    const invalidatedKeys: unknown[] = [];
    const spyClient = {
      invalidateQueries: async (opts: { queryKey?: unknown }) => {
        invalidatedKeys.push(opts.queryKey);
      },
    } as unknown as QueryClient;

    await invalidateDepartmentQueries(spyClient);
    assert.deepEqual(invalidatedKeys, [
      departmentKeys.all,
      ["departments-active"],
      ["teams-departments"],
      ["attendance-departments"],
    ]);

    invalidatedKeys.length = 0;
    await invalidateDesignationQueries(spyClient);
    assert.deepEqual(invalidatedKeys, [
      designationKeys.all,
      ["designations-active"],
    ]);

    invalidatedKeys.length = 0;
    await invalidateBranchQueries(spyClient);
    assert.deepEqual(invalidatedKeys, [
      branchKeys.all,
      ["branches-active"],
      ["branches-list"],
      ["holidays-branches"],
    ]);

    invalidatedKeys.length = 0;
    await invalidateTeamQueries(spyClient);
    assert.deepEqual(invalidatedKeys, [teamKeys.all, ["teams-active"]]);
  } finally {
    queryClient.clear();
    globalThis.fetch = originalFetch;
  }
});

test("7.5 All 4 org pages and detail modals integrate debounce, keepPreviousData, signal forwarding, staleTime, and boundary clamp", () => {
  assert.ok(ORG_SEARCH_DEBOUNCE_MS >= 350 && ORG_SEARCH_DEBOUNCE_MS <= 400);
  assert.equal(ORG_LIST_STALE_TIME_MS, 2 * 60 * 1000);
  assert.equal(ORG_LOOKUP_STALE_TIME_MS, 5 * 60 * 1000);

  const pages = [
    "src/app/(protected)/hr/departments/page.tsx",
    "src/app/(protected)/hr/designations/page.tsx",
    "src/app/(protected)/hr/branches/page.tsx",
    "src/app/(protected)/hr/teams/page.tsx",
  ];

  for (const pagePath of pages) {
    const src = readSrc(pagePath);
    assert.ok(src.includes("useDebouncedValue("), `${pagePath} uses useDebouncedValue`);
    assert.ok(src.includes("keepPreviousData"), `${pagePath} uses keepPreviousData`);
    assert.ok(src.includes("isUpdating={isFetching && !isLoading}"), `${pagePath} passes isUpdating`);
    assert.ok(src.includes("staleTime: ORG_LIST_STALE_TIME_MS"), `${pagePath} sets ORG_LIST_STALE_TIME_MS`);
    assert.ok(src.includes("{ signal }"), `${pagePath} forwards AbortSignal`);
    assert.ok(src.includes("setDebouncedSearchImmediate(\"\")"), `${pagePath} supports clean immediate clear/reset`);
    assert.ok(src.includes("page > listResponse.meta.totalPages"), `${pagePath} clamps out-of-range page`);
  }

  const modals = [
    "src/features/hr/departments/components/DepartmentDetailModal.tsx",
    "src/features/hr/designations/components/DesignationDetailModal.tsx",
    "src/features/hr/branches/components/BranchDetailModal.tsx",
    "src/features/hr/teams/components/TeamDetailModal.tsx",
  ];

  for (const modalPath of modals) {
    const src = readSrc(modalPath);
    assert.ok(src.includes("({ signal }) =>"), `${modalPath} forwards AbortSignal`);
    assert.ok(src.includes("staleTime: ORG_LIST_STALE_TIME_MS"), `${modalPath} sets ORG_LIST_STALE_TIME_MS`);
  }
});

test("7.6 Search inputs across all 4 org pages use non-collapsing OrgSearchInput and shrink-protected filter dropdowns", () => {
  const orgSearchInputSrc = readSrc(
    "src/features/hr/shared/components/OrgSearchInput.tsx",
  );
  const inputUiSrc = readSrc("src/components/ui/input.tsx");
  const selectUiSrc = readSrc("src/components/ui/select.tsx");

  // UI primitives enforce full width inside flex parents
  assert.ok(inputUiSrc.includes("flex w-full flex-col gap-1.5"));
  assert.ok(selectUiSrc.includes("flex w-full flex-col gap-1.5"));

  // OrgSearchInput renders a real text <input> directly with non-collapsing mobile + min-width desktop rules
  assert.ok(orgSearchInputSrc.includes('type="text"'));
  assert.ok(
    orgSearchInputSrc.includes(
      "relative flex-none w-full sm:w-auto sm:flex-1 sm:min-w-[260px] sm:max-w-md",
    ),
  );
  assert.ok(orgSearchInputSrc.includes("h-9 w-full min-w-0"));
  assert.ok(orgSearchInputSrc.includes("pointer-events-none"));
  assert.ok(orgSearchInputSrc.includes('aria-label="Clear search"'));

  const pages = [
    "src/app/(protected)/hr/departments/page.tsx",
    "src/app/(protected)/hr/designations/page.tsx",
    "src/app/(protected)/hr/branches/page.tsx",
    "src/app/(protected)/hr/teams/page.tsx",
  ];

  for (const pagePath of pages) {
    const src = readSrc(pagePath);
    assert.ok(src.includes("<OrgSearchInput"), `${pagePath} renders OrgSearchInput`);
    assert.ok(
      src.includes("flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3"),
      `${pagePath} uses wrap-safe responsive filter row`,
    );
    assert.ok(
      src.includes("w-full sm:w-44 sm:shrink-0"),
      `${pagePath} protects status select width with sm:shrink-0`,
    );
  }

  const teamsSrc = readSrc("src/app/(protected)/hr/teams/page.tsx");
  assert.ok(teamsSrc.includes("w-full sm:w-52 sm:shrink-0"));
});
