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
  ACTIVE_MANAGER_EMPLOYMENT_STATUSES,
  EMPLOYEES_DEFAULT_LIMIT,
  EMPLOYEES_MAX_LIMIT,
  employeeKeys,
  invalidateEmployeeQueries,
  inviteEmployee,
  listEligibleManagers,
  listEmployees,
  normalizeListEmployeesParams,
  updateEmployeeBankDetails,
} = await import("../src/features/hr/employees/employeesService.ts");
const { SubmitBankDetailsSchema } =
  await import("../src/schemas/employee.schema.ts");
const { getAllDepartments } =
  await import("../src/features/hr/departments/departmentsService.ts");
const { getAllDesignations } =
  await import("../src/features/hr/designations/designationsService.ts");
const { getAllBranches } =
  await import("../src/features/hr/branches/branchesService.ts");
const { getAllTeams } =
  await import("../src/features/hr/teams/teamsService.ts");

const {
  ORG_SEARCH_DEBOUNCE_MS,
  normalizeSearchTerm,
  createDebouncedScheduler,
} = await import("../src/hooks/useDebouncedValue.ts");

const { ApiError } = await import("../src/lib/error/apiError.ts");
const { getDataTablePaginationState } =
  await import("../src/components/tables/pagination.ts");

const DEPT_ID = "65b1c9e8d4a3e2f1a8b9c1a1";
const TEAM_ID = "65b1c9e8d4a3e2f1a8b9c2b1";
const BRANCH_ID = "65b1c9e8d4a3e2f1a8b9c3c1";
const EMP_ID = "65b1c9e8d4a3e2f1a8b9c4d1";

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

test("11.1 Service tests: exact endpoint, param normalization, max limit 100, combined filters, meta, and errors", async () => {
  assert.equal(EMPLOYEES_DEFAULT_LIMIT, 20);
  assert.equal(EMPLOYEES_MAX_LIMIT, 100);

  // Max limit clamping & empty/whitespace parameter omission
  assert.deepEqual(
    normalizeListEmployeesParams({
      page: 0,
      limit: 500,
      search: "   ",
      departmentId: "  ",
      teamId: "",
      branchId: undefined,
    }),
    { page: 1, limit: 100 },
  );

  // Whitelisted sortBy/sortOrder preserved; arbitrary/unsupported sort keys stripped
  assert.deepEqual(
    normalizeListEmployeesParams({
      page: 3,
      limit: 20,
      search: "  Jane ",
      sortBy: "firstName",
      sortOrder: "asc",
    }),
    {
      page: 3,
      limit: 20,
      search: "Jane",
      sortBy: "firstName",
      sortOrder: "asc",
    },
  );
  assert.deepEqual(
    normalizeListEmployeesParams({
      page: 3,
      limit: 20,
      search: "  Jane ",
      sortBy: "arbitraryField",
      sortOrder: "random",
    } as never),
    { page: 3, limit: 20, search: "Jane" },
  );

  const originalFetch = globalThis.fetch;
  const requests: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    requests.push(url);

    if (url.includes("search=forbidden-check")) {
      return jsonResponse(
        { success: false, error: { code: "FORBIDDEN", message: "Forbidden" } },
        403,
      );
    }

    if (url.includes("search=empty-check")) {
      return jsonResponse({
        success: true,
        data: [],
        meta: {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      });
    }

    return jsonResponse({
      success: true,
      data: [
        {
          id: EMP_ID,
          userId: null,
          employeeCode: "EMP-1420",
          firstName: "Aarav",
          lastName: "Sharma",
          workEmail: "aarav.sharma@company.com",
          dateOfJoining: "2025-05-01T00:00:00.000Z",
          departmentId: DEPT_ID,
          designationId: "65b1c9e8d4a3e2f1a8b9c5e1",
          branchId: BRANCH_ID,
          teamId: TEAM_ID,
          reportingManagerId: null,
          employmentType: "full_time",
          employmentStatus: "active",
          onboardingStatus: "completed",
          skills: [],
          certifications: [],
        },
      ],
      meta: {
        page: 2,
        limit: 50,
        total: 2000,
        totalPages: 40,
        hasNextPage: true,
        hasPreviousPage: true,
      },
    });
  }) as typeof fetch;

  try {
    const res = await listEmployees({
      page: 2,
      limit: 50,
      search: "  Aarav ",
      departmentId: DEPT_ID,
      teamId: TEAM_ID,
      branchId: BRANCH_ID,
      employmentStatus: "active",
      onboardingStatus: "completed",
    });

    const reqUrl = requests.at(-1)!;
    assert.ok(reqUrl.includes("/api/v1/employees?"));
    assert.ok(reqUrl.includes("page=2"));
    assert.ok(reqUrl.includes("limit=50"));
    assert.ok(reqUrl.includes("search=Aarav"));
    assert.ok(reqUrl.includes(`departmentId=${DEPT_ID}`));
    assert.ok(reqUrl.includes(`teamId=${TEAM_ID}`));
    assert.ok(reqUrl.includes(`branchId=${BRANCH_ID}`));
    assert.ok(reqUrl.includes("employmentStatus=active"));
    assert.ok(reqUrl.includes("onboardingStatus=completed"));

    assert.equal(res.meta.total, 2000);
    assert.equal(res.meta.totalPages, 40);
    assert.equal(res.meta.page, 2);
    assert.equal(res.meta.limit, 50);
    assert.equal(res.meta.hasNextPage, true);
    assert.equal(res.meta.hasPreviousPage, true);

    const emptyRes = await listEmployees({ search: "empty-check" });
    assert.equal(emptyRes.data.length, 0);
    assert.equal(emptyRes.meta.total, 0);
    assert.equal(emptyRes.meta.totalPages, 0);

    await assert.rejects(
      () => listEmployees({ search: "forbidden-check" }),
      (err: unknown) => err instanceof ApiError && err.status === 403,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("11.2 Pagination tests: 2,000-employee page boundaries, zero total never Page 1 of 0, and limit <= 100", () => {
  const firstPage = getDataTablePaginationState({
    totalCount: 2000,
    pageIndex: 0,
    pageSize: 20,
    hasManualPagination: true,
    dataLength: 20,
  });
  assert.equal(firstPage.pageCount, 100);
  assert.equal(firstPage.pageLabel, "Page 1 of 100");
  assert.equal(firstPage.canPrevPage, false);
  assert.equal(firstPage.canNextPage, true);
  assert.equal(firstPage.totalLabel, "2,000 total records");

  const middlePage = getDataTablePaginationState({
    totalCount: 2000,
    pageIndex: 49,
    pageSize: 20,
    hasManualPagination: true,
    dataLength: 20,
  });
  assert.equal(middlePage.pageLabel, "Page 50 of 100");
  assert.equal(middlePage.canPrevPage, true);
  assert.equal(middlePage.canNextPage, true);

  const lastPage = getDataTablePaginationState({
    totalCount: 2000,
    pageIndex: 99,
    pageSize: 20,
    hasManualPagination: true,
    dataLength: 20,
  });
  assert.equal(lastPage.pageLabel, "Page 100 of 100");
  assert.equal(lastPage.canPrevPage, true);
  assert.equal(lastPage.canNextPage, false);

  const onePageOnly = getDataTablePaginationState({
    totalCount: 12,
    pageIndex: 0,
    pageSize: 20,
    hasManualPagination: true,
    dataLength: 12,
  });
  assert.equal(onePageOnly.pageLabel, "Page 1 of 1");
  assert.equal(onePageOnly.canPrevPage, false);
  assert.equal(onePageOnly.canNextPage, false);

  const zeroPage = getDataTablePaginationState({
    totalCount: 0,
    pageIndex: 0,
    pageSize: 20,
    hasManualPagination: true,
    dataLength: 0,
  });
  assert.equal(zeroPage.pageLabel, "No pages");
  assert.equal(zeroPage.totalLabel, "0 total records");
});

test("11.3 Search tests: 350ms debounce, rapid typing coalescing, AbortSignal, clear, and page-1 reset", async () => {
  const originalFetch = globalThis.fetch;
  const requests: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    requests.push(url);
    if (url.includes("search=slow-old")) {
      return await new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    }
    return jsonResponse({
      success: true,
      data: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
  }) as typeof fetch;

  const timers = createFakeTimerHarness();
  let page = 8;
  const activeDept = DEPT_ID;

  const scheduler = createDebouncedScheduler("", ORG_SEARCH_DEBOUNCE_MS, {
    normalize: normalizeSearchTerm,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    onCommit: (settledValue) => {
      page = 1;
      void listEmployees({
        page,
        limit: 20,
        search: settledValue,
        departmentId: activeDept,
      });
    },
  });

  try {
    scheduler.schedule("A");
    timers.advanceBy(100);
    scheduler.schedule("Aa");
    timers.advanceBy(100);
    scheduler.schedule("Aarav");
    assert.equal(requests.length, 0);

    timers.advanceBy(ORG_SEARCH_DEBOUNCE_MS);
    await Promise.resolve();
    assert.equal(page, 1);
    assert.equal(requests.length, 1);
    assert.ok(requests[0]!.includes("page=1"));
    assert.ok(requests[0]!.includes("search=Aarav"));
    assert.ok(requests[0]!.includes(`departmentId=${DEPT_ID}`));

    // Whitespace edit that resolves to identical trimmed term triggers zero extra requests
    scheduler.schedule("  Aarav  ");
    timers.advanceBy(ORG_SEARCH_DEBOUNCE_MS);
    assert.equal(requests.length, 1);

    // Clearing search restores unfiltered query (search omitted) and resets page
    page = 4;
    scheduler.schedule("");
    timers.advanceBy(ORG_SEARCH_DEBOUNCE_MS);
    await Promise.resolve();
    assert.equal(page, 1);
    assert.equal(requests.length, 2);
    assert.equal(requests[1]!.includes("search="), false);

    // AbortSignal cancels superseded in-flight search request cleanly
    const abortCtrl = new AbortController();
    const slowReq = listEmployees(
      { search: "slow-old", page: 1, limit: 20 },
      { signal: abortCtrl.signal },
    );
    abortCtrl.abort();
    await assert.rejects(
      () => slowReq,
      (err: unknown) => err instanceof Error && err.name === "AbortError",
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("11.4 TanStack Query keys, deduplication, targeted invalidation, Directory UI, and list consumer checks", async () => {
  // Deterministic normalized QueryKeys
  assert.deepEqual(
    employeeKeys.list({ page: 1, limit: 20, search: "  ", departmentId: "" }),
    employeeKeys.list({ page: 1, limit: 20 }),
  );
  assert.deepEqual(
    employeeKeys.list({
      page: 2,
      limit: 50,
      search: "EMP-10",
      departmentId: DEPT_ID,
      teamId: TEAM_ID,
      branchId: BRANCH_ID,
      employmentStatus: "probation",
      onboardingStatus: "in_progress",
    }),
    [
      "employees",
      "list",
      {
        page: 2,
        limit: 50,
        search: "EMP-10",
        departmentId: DEPT_ID,
        teamId: TEAM_ID,
        branchId: BRANCH_ID,
        employmentStatus: "probation",
        onboardingStatus: "in_progress",
      },
    ],
  );

  // Deduplication via QueryClient
  const originalFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = (async () => {
    fetchCount += 1;
    return jsonResponse({
      success: true,
      data: [{ id: EMP_ID, firstName: "Aarav", employeeCode: "EMP-0001" }],
      meta: { total: 2000, page: 1, limit: 20, totalPages: 100 },
    });
  }) as typeof fetch;

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  try {
    const p = normalizeListEmployeesParams({ page: 1, limit: 20 });
    await Promise.all([
      queryClient.fetchQuery({
        queryKey: employeeKeys.list(p),
        queryFn: ({ signal }) => listEmployees(p, { signal }),
      }),
      queryClient.fetchQuery({
        queryKey: employeeKeys.list(p),
        queryFn: ({ signal }) => listEmployees(p, { signal }),
      }),
    ]);
    assert.equal(fetchCount, 1);

    // Targeted invalidation leaves CRM keys untouched
    const invalidated: unknown[] = [];
    await invalidateEmployeeQueries({
      invalidateQueries: async (opts: { queryKey?: unknown }) => {
        invalidated.push(opts.queryKey);
      },
    } as never);
    assert.deepEqual(invalidated, [
      employeeKeys.all,
      ["my-employee-profile"],
      ["hr-users-employees"],
      ["employees-for-docs"],
      ["attendance-employees"],
      ["leaves-employees"],
      ["payroll-employees"],
    ]);
  } finally {
    queryClient.clear();
    globalThis.fetch = originalFetch;
  }

  // Static architectural verification of Phase 1B Directory and consumers
  const directorySrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  assert.ok(directorySrc.includes('hasPermission("employees.view")'));
  assert.ok(directorySrc.includes("Access Restricted"));
  assert.ok(directorySrc.includes("<OrgSearchInput"));
  assert.ok(directorySrc.includes("employeeKeys.list(queryParams)"));
  assert.ok(directorySrc.includes("keepPreviousData"));
  assert.ok(directorySrc.includes("totalCount={totalCount}"));
  assert.ok(directorySrc.includes("onPageChange="));
  assert.ok(directorySrc.includes("onPageSizeChange="));
  assert.ok(directorySrc.includes("EMPLOYMENT_STATUS_FILTER_OPTIONS"));
  assert.ok(directorySrc.includes("ONBOARDING_STATUS_FILTER_OPTIONS"));
  assert.ok(directorySrc.includes("compatibleTeamFilter"));
  assert.ok(directorySrc.includes("Unable to load employees"));
  assert.ok(directorySrc.includes("Retry"));
  assert.equal(directorySrc.includes("filtered.length"), false);

  // Dashboard uses backend meta.total instead of truncated array length
  const dashboardPageSrc = readSrc("src/app/(protected)/page.tsx");
  assert.ok(dashboardPageSrc.includes("empRes.meta.total"));
  assert.equal(
    dashboardPageSrc.includes("setTotalEmployees(empList.length)"),
    false,
  );

  // Async server-searched Reporting Manager selector in EmployeeFormModal
  const modalSrc = readSrc(
    "src/features/hr/employees/components/EmployeeFormModal.tsx",
  );
  assert.ok(modalSrc.includes("employeeKeys.managerLookup("));
  assert.ok(modalSrc.includes("listEligibleManagers("));
  assert.ok(modalSrc.includes("Search managers by name, code, or email..."));

  // Server-searched Document Vault employee selector + backend meta.total count
  const docsSrc = readSrc("src/app/(protected)/hr/documents/page.tsx");
  assert.ok(docsSrc.includes("debouncedEmpSearch"));
  assert.ok(docsSrc.includes("empRes?.meta.total"));

  // Server-search fallback inside LinkEmployeeModal
  const linkModalSrc = readSrc(
    "src/features/dashboard/components/LinkEmployeeModal.tsx",
  );
  assert.ok(linkModalSrc.includes("listEmployees("));
  assert.ok(linkModalSrc.includes("listEligibleManagers("));
});

test("11.5 Add Employee dropdown lookup pagination, eligible managers, team scoping, and retry invariants", async () => {
  const originalFetch = globalThis.fetch;
  const requests: string[] = [];

  const makeEmp = (
    id: string,
    firstName: string,
    lastName: string,
    employmentStatus: string,
  ) => ({
    id,
    userId: null,
    employeeCode: `EMP-${id.slice(-3)}`,
    firstName,
    lastName,
    workEmail: `${firstName.toLowerCase()}@company.com`,
    dateOfJoining: "2025-05-01T00:00:00.000Z",
    departmentId: DEPT_ID,
    designationId: "65b1c9e8d4a3e2f1a8b9c5e1",
    branchId: BRANCH_ID,
    teamId: TEAM_ID,
    reportingManagerId: null,
    employmentType: "full_time",
    employmentStatus,
    onboardingStatus: "completed",
    skills: [],
    certifications: [],
  });

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    requests.push(url);

    if (url.includes("/api/v1/teams?")) {
      if (url.includes("page=1")) {
        return jsonResponse({
          success: true,
          data: [
            {
              id: "t1",
              name: "Core API",
              departmentId: DEPT_ID,
              isActive: true,
            },
          ],
          meta: { page: 1, limit: 100, total: 2, totalPages: 2 },
        });
      }
      return jsonResponse({
        success: true,
        data: [
          {
            id: "t2",
            name: "Sales Ops",
            departmentId: "65b1c9e8d4a3e2f1a8b9c999",
            isActive: true,
          },
        ],
        meta: { page: 2, limit: 100, total: 2, totalPages: 2 },
      });
    }

    if (url.includes("employmentStatus=active")) {
      return jsonResponse({
        success: true,
        data: [
          makeEmp("m2", "Zoya", "Khan", "active"),
          makeEmp("m1", "Aarav", "Sharma", "active"),
        ],
        meta: { page: 1, limit: 100, total: 120, totalPages: 2 },
      });
    }
    if (url.includes("employmentStatus=probation")) {
      return jsonResponse({
        success: true,
        data: [makeEmp("m3", "Bella", "Rao", "probation")],
        meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
      });
    }
    if (url.includes("employmentStatus=notice_period")) {
      return jsonResponse({
        success: true,
        data: [
          makeEmp("m1", "Aarav", "Sharma", "active"), // duplicate across batches deduped
          makeEmp("m4", "Kabir", "Mehta", "notice_period"),
        ],
        meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
      });
    }

    return jsonResponse({
      success: true,
      data: [],
      meta: { page: 1, limit: 100, total: 0, totalPages: 0 },
    });
  }) as typeof fetch;

  try {
    // 1. Verify active + eligible manager lookup queries all 3 eligible statuses at max limit=100
    assert.deepEqual(ACTIVE_MANAGER_EMPLOYMENT_STATUSES, [
      "active",
      "probation",
      "notice_period",
    ]);

    const mgrResult = await listEligibleManagers("  aarav ");
    const empUrls = requests.filter((u) => u.includes("/api/v1/employees?"));
    assert.equal(empUrls.length, 3);
    for (const status of ACTIVE_MANAGER_EMPLOYMENT_STATUSES) {
      assert.ok(
        empUrls.some(
          (u) =>
            u.includes(`employmentStatus=${status}`) &&
            u.includes(`limit=${EMPLOYEES_MAX_LIMIT}`) &&
            u.includes("search=aarav"),
        ),
        `Expected lookup query for status=${status}`,
      );
    }

    // Deduplicates and sorts alphabetically by display name
    assert.deepEqual(
      mgrResult.managers.map((m) => `${m.firstName} ${m.lastName}`),
      ["Aarav Sharma", "Bella Rao", "Kabir Mehta", "Zoya Khan"],
    );
    assert.equal(mgrResult.hasMore, true);
    assert.equal(mgrResult.totalMatching, 122);

    // 2. Verify getAllTeams fetches across multiple pages using limit=100 without truncating at page 1
    assert.equal(typeof getAllDepartments, "function");
    assert.equal(typeof getAllDesignations, "function");
    assert.equal(typeof getAllBranches, "function");
    const allTeams = await getAllTeams(false);
    assert.equal(allTeams.length, 2);
    assert.ok(
      requests.some(
        (u) =>
          u.includes("/api/v1/teams?") &&
          u.includes("page=1") &&
          u.includes("limit=100"),
      ),
    );
    assert.ok(
      requests.some(
        (u) =>
          u.includes("/api/v1/teams?") &&
          u.includes("page=2") &&
          u.includes("limit=100"),
      ),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 3. Static invariants across EmployeeFormModal, employees page, and LinkEmployeeModal
  const employeesPageSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  assert.ok(employeesPageSrc.includes("optionsError"));
  assert.ok(employeesPageSrc.includes("onRetryOptions"));

  const modalSrc = readSrc(
    "src/features/hr/employees/components/EmployeeFormModal.tsx",
  );
  assert.ok(modalSrc.includes("managersFetched && managerLookup"));
  assert.ok(modalSrc.includes("managersError"));
  assert.ok(
    modalSrc.includes("Some organization dropdown options failed to load."),
  );
  assert.ok(modalSrc.includes("(Inactive)"));
  assert.ok(modalSrc.includes("Filtered to selected department"));
  assert.ok(
    modalSrc.includes(
      "Showing all active teams; select a matching department.",
    ),
  );

  const linkModalSrc = readSrc(
    "src/features/dashboard/components/LinkEmployeeModal.tsx",
  );
  assert.ok(linkModalSrc.includes("t.isActive !== false"));
  assert.ok(linkModalSrc.includes("ACTIVE_MANAGER_EMPLOYMENT_STATUSES"));
  assert.ok(linkModalSrc.includes("setNewTeamId"));
});

test("11.6 Employee directory filters, server sorting, invitation API, and Documents Vault invariants", async () => {
  const DESIG_ID = "65b1c9e8d4a3e2f1a8b9c5e1";
  const MANAGER_ID = "65b1c9e8d4a3e2f1a8b9c6f1";

  // 1. Query normalization supports designation, employmentType, reportingManager, joining date range, and whitelisted sorting
  const normalized = normalizeListEmployeesParams({
    page: 3,
    limit: 50,
    search: "  Aarav Sharma ",
    departmentId: ` ${DEPT_ID} `,
    designationId: ` ${DESIG_ID} `,
    reportingManagerId: ` ${MANAGER_ID} `,
    employmentType: "full_time",
    employmentStatus: "active",
    joiningDateFrom: "2025-01-01",
    joiningDateTo: "2025-12-31",
    sortBy: "dateOfJoining",
    sortOrder: "desc",
  });
  assert.equal(normalized.search, "Aarav Sharma");
  assert.equal(normalized.designationId, DESIG_ID);
  assert.equal(normalized.reportingManagerId, MANAGER_ID);
  assert.equal(normalized.employmentType, "full_time");
  assert.equal(normalized.joiningDateFrom, "2025-01-01");
  assert.equal(normalized.joiningDateTo, "2025-12-31");
  assert.equal(normalized.sortBy, "dateOfJoining");
  assert.equal(normalized.sortOrder, "desc");

  // Unknown sort fields are ignored
  const unsafeSort = normalizeListEmployeesParams({
    sortBy: "bankDetails" as never,
    sortOrder: "asc",
  });
  assert.equal(unsafeSort.sortBy, undefined);

  // 2. listEmployees forwards combined filter/sort params and inviteEmployee calls POST /api/v1/employees/:id/invite
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; method: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method || "GET").toUpperCase();
    requests.push({ url, method });

    if (
      method === "POST" &&
      url.endsWith(`/api/v1/employees/${EMP_ID}/invite`)
    ) {
      return jsonResponse({
        success: true,
        data: {
          employeeId: EMP_ID,
          email: "aarav@company.com",
          onboardingStatus: "invited",
          invitationStatus: "PENDING",
          expiresAt: "2026-12-10T00:00:00.000Z",
          emailSent: true,
          message: "Invitation created and email sent successfully.",
        },
      });
    }

    return jsonResponse({
      success: true,
      data: [],
      meta: { page: 3, limit: 50, total: 2000, totalPages: 40 },
    });
  }) as typeof fetch;

  try {
    await listEmployees(normalized);
    const getUrl = requests[0].url;
    assert.ok(getUrl.includes(`designationId=${DESIG_ID}`));
    assert.ok(getUrl.includes(`reportingManagerId=${MANAGER_ID}`));
    assert.ok(getUrl.includes("employmentType=full_time"));
    assert.ok(getUrl.includes("joiningDateFrom=2025-01-01"));
    assert.ok(getUrl.includes("joiningDateTo=2025-12-31"));
    assert.ok(getUrl.includes("sortBy=dateOfJoining"));
    assert.ok(getUrl.includes("sortOrder=desc"));

    const inviteRes = await inviteEmployee(EMP_ID);
    assert.equal(inviteRes.onboardingStatus, "invited");
    assert.equal(inviteRes.emailSent, true);
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 3. Static checks on Directory & Documents Vault pages
  const dirSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  assert.ok(dirSrc.includes("Filter employees by designation"));
  assert.ok(dirSrc.includes("Filter employees by employment type"));
  assert.ok(dirSrc.includes("Filter employees by reporting manager"));
  assert.ok(dirSrc.includes("Sort employees"));
  assert.ok(dirSrc.includes("handleInviteEmployee"));
  assert.ok(dirSrc.includes("employees.assign"));
  assert.ok(dirSrc.includes("enableSorting: false"));

  const docsSrc = readSrc("src/app/(protected)/hr/documents/page.tsx");
  assert.ok(docsSrc.includes("Staff ({totalEmployeesCount.toLocaleString()})"));
  assert.ok(docsSrc.includes("totalEmpPages > 1"));
});

test("11.7 Admin/HR bank details update validates IFSC/account number, calls PATCH /employees/:id/bank-details, and integrates with 360 Inspector", async () => {
  // 1. Zod schema validation matches SubmitBankDetailsDto
  const valid = SubmitBankDetailsSchema.parse({
    accountHolderName: "  Aarav Sharma ",
    accountNumber: " 123456789012 ",
    ifscCode: " hdfc0001234 ",
    bankName: " HDFC Bank ",
    branchName: " ",
  });
  assert.equal(valid.accountHolderName, "Aarav Sharma");
  assert.equal(valid.ifscCode, "HDFC0001234");
  assert.equal(valid.branchName, undefined);

  assert.throws(() =>
    SubmitBankDetailsSchema.parse({
      accountHolderName: "Aarav Sharma",
      accountNumber: "********9012",
      ifscCode: "HDFC0001234",
      bankName: "HDFC Bank",
    }),
  );
  assert.throws(() =>
    SubmitBankDetailsSchema.parse({
      accountHolderName: "Aarav Sharma",
      accountNumber: "123456789012",
      ifscCode: "INVALID123",
      bankName: "HDFC Bank",
    }),
  );

  // 2. Service sends PATCH /api/v1/employees/:id/bank-details with normalized uppercase IFSC
  const originalFetch = globalThis.fetch;
  let capturedUrl = "";
  let capturedMethod = "";
  let capturedBody = "";

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = typeof input === "string" ? input : input.toString();
    capturedMethod = (init?.method || "GET").toUpperCase();
    capturedBody = typeof init?.body === "string" ? init.body : "";
    return jsonResponse({
      success: true,
      data: {
        accountHolderName: "Aarav Sharma",
        bankName: "HDFC Bank",
        accountNumber: "********9012",
        ifscCode: "HDFC0001234",
      },
    });
  }) as typeof fetch;

  try {
    const res = await updateEmployeeBankDetails(EMP_ID, {
      accountHolderName: "Aarav Sharma",
      accountNumber: "123456789012",
      ifscCode: "hdfc0001234",
      bankName: "HDFC Bank",
    });
    assert.ok(capturedUrl.endsWith(`/api/v1/employees/${EMP_ID}/bank-details`));
    assert.equal(capturedMethod, "PATCH");
    const parsedBody = JSON.parse(capturedBody) as Record<string, unknown>;
    assert.equal(parsedBody.ifscCode, "HDFC0001234");
    assert.equal(res?.accountNumber, "********9012");
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 3. Employee 360 Inspector UI includes RBAC-gated edit controls
  const dirSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  assert.ok(dirSrc.includes("Edit Bank Details"));
  assert.ok(dirSrc.includes("handleSaveBankDetails"));
  assert.ok(dirSrc.includes("SubmitBankDetailsSchema"));
  assert.ok(dirSrc.includes('queryKey: ["emp-bank", selectedEmp.id]'));
});
