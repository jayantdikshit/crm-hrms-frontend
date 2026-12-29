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
  EMPLOYEES_LOOKUP_DEFAULT_LIMIT,
  EMPLOYEES_MAX_LIMIT,
  buildUpdateEmployeePayload,
  buildUpdateEmploymentStatusPayload,
  employeeKeys,
  getEmployeeBankDetails,
  getEmployeeById,
  getEmployeeStatusHistory,
  invalidateEmployeeBankQueries,
  invalidateEmployeeDetailAndDirectory,
  invalidateEmployeeDocumentQueries,
  invalidateEmployeeQueries,
  invalidateEmployeeSalaryQueries,
  invalidateEmployeeStatusQueries,
  inviteEmployee,
  listEligibleManagers,
  listEmployeeDocuments,
  listEmployees,
  lookupEmployees,
  normalizeListEmployeesParams,
  normalizeLookupEmployeesParams,
  updateEmployeeBankDetails,
} = await import("../src/features/hr/employees/employeesService.ts");
const { getCurrentEmployeeSalary, getEmployeeSalaryHistory } =
  await import("../src/features/hr/salary/salaryService.ts");
const { dedupeEmployeeLookupPages, formatEmployeeLookupLabel } =
  await import("../src/features/hr/shared/components/asyncEmployeeSelectUtils.ts");
const {
  SubmitBankDetailsSchema,
  UpdateEmployeeSchema,
  UpdateEmploymentStatusSchema,
} = await import("../src/schemas/employee.schema.ts");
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
const {
  formatEmployeeCountLabel,
  formatEmployeeJoinedDate,
  getDirectoryOnboardingState,
  getEmployeeFullName,
  getEmployeeInitials,
  shouldShowDirectoryOnboardingReview,
} = await import("../src/features/hr/employees/directoryHelpers.ts");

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
      ["employees-for-docs"],
      ["my-employee-profile"],
      ["attendance-today"],
      ["employee-dashboard"],
      ["hr-dashboard"],
      ["attendance-employees"],
      ["leaves-employees"],
      ["payroll-employees"],
      ["leave-calendar"],
      ["pending-leave-approvals"],
      ["org-leave-requests"],
      ["manager-dashboard"],
      ["comp-off", "team"],
      ["attendance-work-mode-requests"],
    ]);
    assert.equal(
      invalidated.some(
        (k) =>
          Array.isArray(k) &&
          [
            "leads",
            "deals",
            "contacts",
            "companies",
            "quotations",
            "sales-orders",
          ].includes(String(k[0])),
      ),
      false,
    );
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
  assert.ok(
    dashboardPageSrc.includes("empRes.value.meta.total") ||
      dashboardPageSrc.includes("empRes.meta.total"),
  );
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

  // Legacy /hr/users page and LinkEmployeeModal have been removed in favor of Employee Invitations
  assert.equal(
    fs.existsSync(path.join(root, "src/app/(protected)/hr/users/page.tsx")),
    false,
  );
  assert.equal(
    fs.existsSync(
      path.join(
        root,
        "src/features/dashboard/components/LinkEmployeeModal.tsx",
      ),
    ),
    false,
  );
});

test("11.5 Add Employee dropdown lookup pagination, single-request eligible managers, team scoping, and retry invariants", async () => {
  const originalFetch = globalThis.fetch;
  const requests: string[] = [];

  const makeLookupItem = (
    id: string,
    firstName: string,
    lastName: string,
    employmentStatus: string,
  ) => ({
    id,
    employeeId: id,
    employeeCode: `EMP-${id.slice(-3)}`,
    firstName,
    lastName,
    workEmail: `${firstName.toLowerCase()}@company.com`,
    employmentStatus,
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

    if (url.includes("/api/v1/employees/lookup?")) {
      return jsonResponse({
        success: true,
        data: [
          makeLookupItem("m1", "Aarav", "Sharma", "active"),
          makeLookupItem("m3", "Bella", "Rao", "probation"),
          makeLookupItem("m1", "Aarav", "Sharma", "active"), // deduped client-side if repeated
          makeLookupItem("m4", "Kabir", "Mehta", "notice_period"),
        ],
        meta: {
          page: 1,
          limit: EMPLOYEES_LOOKUP_DEFAULT_LIMIT,
          total: 1520,
          totalPages: 61,
          hasNextPage: true,
          hasPreviousPage: false,
        },
      });
    }

    return jsonResponse({
      success: true,
      data: [],
      meta: { page: 1, limit: 100, total: 0, totalPages: 0 },
    });
  }) as typeof fetch;

  try {
    // 1. Verify active + eligible manager lookup uses 1 lightweight /employees/lookup request
    assert.deepEqual(ACTIVE_MANAGER_EMPLOYMENT_STATUSES, [
      "active",
      "probation",
      "notice_period",
    ]);

    const mgrResult = await listEligibleManagers("  aarav ", {
      excludeEmployeeId: EMP_ID,
    });
    const lookupUrls = requests.filter((u) =>
      u.includes("/api/v1/employees/lookup?"),
    );
    assert.equal(lookupUrls.length, 1);
    const parsedUrl = new URL(lookupUrls[0], "http://localhost");
    assert.equal(parsedUrl.searchParams.get("search"), "aarav");
    assert.equal(
      parsedUrl.searchParams.get("employmentStatuses"),
      "active,notice_period,probation",
    );
    assert.equal(parsedUrl.searchParams.get("excludeEmployeeId"), EMP_ID);
    assert.equal(
      parsedUrl.searchParams.get("limit"),
      String(EMPLOYEES_LOOKUP_DEFAULT_LIMIT),
    );

    assert.deepEqual(
      mgrResult.managers.map((m) => `${m.firstName} ${m.lastName}`),
      ["Aarav Sharma", "Bella Rao", "Kabir Mehta"],
    );
    assert.equal(mgrResult.hasMore, true);
    assert.equal(mgrResult.totalMatching, 1520);
    assert.equal(mgrResult.totalPages, 61);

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

  // 3. Static invariants across EmployeeFormModal and employees page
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
  assert.ok(dirSrc.includes('aria-label="Designation"'));
  assert.ok(dirSrc.includes('aria-label="Employment Type"'));
  assert.ok(dirSrc.includes('ariaLabel="Reporting manager"'));
  assert.ok(dirSrc.includes("Sort employees"));
  assert.ok(dirSrc.includes("handleInviteEmployee"));
  assert.ok(dirSrc.includes("employees.assign"));
  assert.ok(dirSrc.includes("enableSorting: false"));

  const docsSrc = readSrc("src/app/(protected)/hr/documents/page.tsx");
  const docsDirSrc = readSrc(
    "src/features/hr/employees/components/documents/DocumentEmployeeDirectory.tsx",
  );
  assert.ok(
    docsSrc.includes("Staff (${totalEmployeesCount.toLocaleString()})"),
  );
  assert.ok(docsDirSrc.includes("totalEmpPages > 1"));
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
  assert.ok(dirSrc.includes("queryKey: employeeKeys.bankDetails(selectedId)"));
  assert.ok(
    dirSrc.includes(
      "invalidateEmployeeBankQueries(queryClient, targetEmployeeId)",
    ),
  );
});

test("11.8 Directory UI/UX helpers: initials, onboarding states without dashes, review visibility, and layout invariants", () => {
  assert.equal(getEmployeeInitials("Aarav", "Sharma"), "AS");
  assert.equal(getEmployeeInitials("  ", " "), "EM");
  assert.equal(getEmployeeFullName("  Aarav ", " Sharma "), "Aarav Sharma");
  assert.equal(getEmployeeFullName("", ""), "Unnamed Employee");

  assert.equal(formatEmployeeCountLabel(0), "0 Employees");
  assert.equal(formatEmployeeCountLabel(1), "1 Employee");
  assert.equal(formatEmployeeCountLabel(3), "3 Employees");
  assert.equal(formatEmployeeCountLabel(1250), "1,250 Employees");

  assert.equal(
    formatEmployeeJoinedDate("2025-05-01T00:00:00.000Z"),
    "May 1, 2025",
  );
  assert.equal(formatEmployeeJoinedDate(null), "Not set");

  const baseEmp = {
    id: EMP_ID,
    userId: null,
    employeeCode: "EMP-1001",
    firstName: "Aarav",
    lastName: "Sharma",
    workEmail: "aarav@company.com",
    dateOfJoining: "2025-05-01T00:00:00.000Z",
    departmentId: DEPT_ID,
    designationId: "65b1c9e8d4a3e2f1a8b9c5e1",
    branchId: BRANCH_ID,
    teamId: TEAM_ID,
    reportingManagerId: null,
    employmentType: "full_time" as const,
    employmentStatus: "active" as const,
    skills: [],
    certifications: [],
  };

  // Review required when submitted and awaiting HR approval
  const pendingApprovalCompleted = {
    ...baseEmp,
    userId: "65b1c9e8d4a3e2f1a8b9c999",
    employmentStatus: "pending_approval" as const,
    onboardingStatus: "completed" as const,
    onboardingChecklist: { verifiedAt: null },
  };
  assert.equal(
    getDirectoryOnboardingState(pendingApprovalCompleted).label,
    "Needs Review",
  );
  assert.equal(
    getDirectoryOnboardingState(pendingApprovalCompleted).needsReview,
    true,
  );
  assert.equal(
    shouldShowDirectoryOnboardingReview(pendingApprovalCompleted),
    true,
  );

  // Verified completed employees no longer show Review action
  const verifiedEmp = {
    ...baseEmp,
    userId: "65b1c9e8d4a3e2f1a8b9c999",
    employmentStatus: "active" as const,
    onboardingStatus: "completed" as const,
    onboardingChecklist: { verifiedAt: "2026-12-01T10:00:00.000Z" },
  };
  assert.equal(getDirectoryOnboardingState(verifiedEmp).label, "Verified");
  assert.equal(shouldShowDirectoryOnboardingReview(verifiedEmp), false);

  // Legacy employees without onboardingStatus display concrete backend-derived labels
  assert.equal(
    getDirectoryOnboardingState({ ...baseEmp, userId: "u1" }).label,
    "Account Linked",
  );
  assert.equal(
    getDirectoryOnboardingState({ ...baseEmp, userId: null }).label,
    "No Account",
  );
  assert.equal(
    getDirectoryOnboardingState({ ...baseEmp, employmentStatus: "resigned" })
      .label,
    "Closed",
  );

  // Unresolved rejection surfaces Changes Req.
  assert.equal(
    getDirectoryOnboardingState({
      ...baseEmp,
      employmentStatus: "pending_approval",
      onboardingStatus: "in_progress",
      onboardingChecklist: {
        rejectedAt: "2026-12-02T10:00:00.000Z",
        resubmittedAt: null,
        rejectionReason: "Upload clearer PAN card",
      },
    }).label,
    "Changes Req.",
  );

  // Layout & UI invariants: responsive full table layout, compact actions, icon refresh, header & filters
  const dirSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  assert.ok(dirSrc.includes('tableClassName="w-full"'));
  assert.ok(dirSrc.includes('title="Refresh employee directory"'));
  assert.ok(dirSrc.includes("formatEmployeeCountLabel(totalCount)"));
  assert.ok(dirSrc.includes("shouldShowDirectoryOnboardingReview(emp)"));
  assert.ok(
    dirSrc.includes(
      "text-destructive/70 hover:bg-destructive/10 hover:text-destructive",
    ),
  );
  assert.ok(dirSrc.includes("clearFilters"));

  const dataTableSrc = readSrc("src/components/tables/DataTable.tsx");
  assert.ok(dataTableSrc.includes("tableClassName"));
  assert.ok(dataTableSrc.includes("getColumnMetaClasses"));
});

test("11.9 Phase 1 fixes: clearing optional teamId/reportingManagerId with null and 360 resigned/terminated date transitions", () => {
  // 1. UpdateEmployeeSchema & buildUpdateEmployeePayload: set, change, clear (null), omit (undefined), reject invalid
  const omitted = buildUpdateEmployeePayload({ firstName: "Aarav" });
  assert.deepEqual(omitted, { firstName: "Aarav" });
  assert.equal("teamId" in omitted, false);
  assert.equal("reportingManagerId" in omitted, false);

  const setRel = buildUpdateEmployeePayload({
    teamId: TEAM_ID,
    reportingManagerId: EMP_ID,
  });
  assert.deepEqual(setRel, { teamId: TEAM_ID, reportingManagerId: EMP_ID });

  const clearedRel = buildUpdateEmployeePayload({
    teamId: null,
    reportingManagerId: null,
  });
  assert.deepEqual(clearedRel, { teamId: null, reportingManagerId: null });
  assert.equal(clearedRel.teamId, null);
  assert.equal(clearedRel.reportingManagerId, null);

  assert.throws(() =>
    UpdateEmployeeSchema.parse({ teamId: "", reportingManagerId: "bad-id" }),
  );

  // 2. EmployeeFormModal sends null when clearing previously assigned teamId/reportingManagerId
  const modalSrc = readSrc(
    "src/features/hr/employees/components/EmployeeFormModal.tsx",
  );
  const helpersSrc = readSrc(
    "src/features/hr/employees/employeeFormHelpers.ts",
  );
  assert.ok(modalSrc.includes("buildEditEmployeeSubmissionPayload"));
  assert.ok(helpersSrc.includes("editingEmployee.teamId"));
  assert.ok(helpersSrc.includes("editingEmployee.reportingManagerId"));
  assert.ok(helpersSrc.includes("? null"));

  // 3. UpdateEmploymentStatusSchema & buildUpdateEmploymentStatusPayload enforce separation dates & emit ISO
  assert.throws(() =>
    UpdateEmploymentStatusSchema.parse({ employmentStatus: "resigned" }),
  );
  assert.throws(() =>
    UpdateEmploymentStatusSchema.parse({ employmentStatus: "terminated" }),
  );
  assert.throws(() =>
    UpdateEmploymentStatusSchema.parse({
      employmentStatus: "terminated",
      terminationDate: "2026-12-01",
      lastWorkingDate: "2026-12-10",
    }),
  );

  const resignedPayload = buildUpdateEmploymentStatusPayload({
    employmentStatus: "resigned",
    lastWorkingDate: "2026-12-31",
    reason: "Voluntary exit",
  });
  assert.equal(resignedPayload.employmentStatus, "resigned");
  assert.equal(resignedPayload.lastWorkingDate, "2026-12-31T00:00:00.000Z");

  const terminatedPayload = buildUpdateEmploymentStatusPayload({
    employmentStatus: "terminated",
    terminationDate: "2026-12-15",
    lastWorkingDate: "2026-12-10",
  });
  assert.equal(terminatedPayload.employmentStatus, "terminated");
  assert.equal(terminatedPayload.terminationDate, "2026-12-15T00:00:00.000Z");
  assert.equal(terminatedPayload.lastWorkingDate, "2026-12-10T00:00:00.000Z");

  // 4. Directory 360 Status History UI renders conditional Last Working Date & Termination Date inputs
  const dirSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  assert.ok(dirSrc.includes('newStatus === "resigned"'));
  assert.ok(dirSrc.includes('newStatus === "terminated"'));
  assert.ok(dirSrc.includes('label="Last Working Date"'));
  assert.ok(dirSrc.includes('label="Termination Date"'));
  assert.ok(dirSrc.includes("UpdateEmploymentStatusSchema.safeParse"));
});

test("11.10 Phase 2 optimization: large-dataset lookup (1500+ staff), debounce, AbortSignal, and cross-module AsyncEmployeeSelect invariants", async () => {
  // 1. Lookup normalization deduplicates statuses, trims search/ids, clamps limit <= 100
  const norm = normalizeLookupEmployeesParams({
    search: "  EMP-1420  ",
    employmentStatuses: ["probation", "active", "active"],
    excludeEmployeeId: ` ${EMP_ID} `,
    departmentId: ` ${DEPT_ID} `,
    unlinkedOnly: true,
    page: 4,
    limit: 250,
  });
  assert.deepEqual(norm, {
    page: 4,
    limit: EMPLOYEES_MAX_LIMIT,
    search: "EMP-1420",
    employmentStatuses: ["active", "probation"],
    excludeEmployeeId: EMP_ID,
    departmentId: DEPT_ID,
    unlinkedOnly: true,
  });

  // 2. Query keys stay cache-isolated by search/statuses/excludeEmployeeId
  assert.notDeepEqual(
    employeeKeys.lookup({ search: "aarav", page: 1 }),
    employeeKeys.lookup({ search: "zoya", page: 1 }),
  );
  assert.notDeepEqual(
    employeeKeys.managerLookup("aarav", { excludeEmployeeId: EMP_ID }),
    employeeKeys.managerLookup("aarav"),
  );

  // 3. Debounced scheduler coalesces rapid typing into 1 request and supports AbortSignal
  let committedTerms: string[] = [];
  let nextTimerId = 1;
  const scheduled = new Map<number, () => void>();
  const scheduler = createDebouncedScheduler("", 350, {
    normalize: (v: string) => v.trim(),
    onCommit: (val) => committedTerms.push(val),
    setTimer: (fn) => {
      const id = nextTimerId++;
      scheduled.set(id, fn);
      return id as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimer: (id) => {
      scheduled.delete(id as unknown as number);
    },
  });
  scheduler.schedule("a");
  scheduler.schedule("aa");
  scheduler.schedule("aar");
  scheduler.schedule("aarav");
  assert.equal(scheduled.size, 1);
  for (const fn of scheduled.values()) fn();
  assert.deepEqual(committedTerms, ["aarav"]);

  const originalFetch = globalThis.fetch;
  let abortedObserved = false;
  let fetchCalledOnPreAborted = false;
  let capturedLookupUrl = "";
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    if (url.includes("pre-aborted")) {
      fetchCalledOnPreAborted = true;
    }
    if (init?.signal && url.includes("in-flight-abort")) {
      return new Promise((_, reject) => {
        init.signal!.addEventListener("abort", () => {
          abortedObserved = true;
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    }
    capturedLookupUrl = url;
    return Promise.resolve(
      jsonResponse({
        success: true,
        data: [],
        meta: { page: 60, limit: 25, total: 1500, totalPages: 60 },
      }),
    );
  }) as typeof fetch;

  try {
    const preAborted = new AbortController();
    preAborted.abort();
    await assert.rejects(() =>
      lookupEmployees({ search: "pre-aborted" }, { signal: preAborted.signal }),
    );
    assert.equal(fetchCalledOnPreAborted, false);

    const inFlightController = new AbortController();
    const pendingLookup = lookupEmployees(
      { search: "in-flight-abort" },
      { signal: inFlightController.signal },
    );
    inFlightController.abort();
    await assert.rejects(() => pendingLookup);
    assert.equal(abortedObserved, true);

    const emptyRes = await lookupEmployees({
      search: "nonexistent-user-xyz",
      unlinkedOnly: true,
      page: 60,
      limit: 25,
    });
    assert.equal(emptyRes.data.length, 0);
    assert.equal(emptyRes.meta.total, 1500);
    assert.ok(capturedLookupUrl.includes("/api/v1/employees/lookup?"));
    assert.ok(capturedLookupUrl.includes("unlinkedOnly=true"));
    assert.ok(capturedLookupUrl.includes("page=60"));
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 4. AsyncEmployeeSelect pure helpers format labels cleanly & dedupe across pages
  const page1 = [
    {
      id: "e1",
      employeeId: "e1",
      employeeCode: "EMP-0001",
      firstName: "Aarav",
      lastName: "Sharma",
      workEmail: "aarav@company.com",
      employmentStatus: "active" as const,
    },
  ];
  const page2 = [
    page1[0],
    {
      id: "e1500",
      employeeId: "e1500",
      employeeCode: "EMP-1500",
      firstName: "Zoya",
      lastName: "Khan",
      workEmail: "zoya@company.com",
      employmentStatus: "probation" as const,
    },
  ];
  const merged = dedupeEmployeeLookupPages([page1, page2]);
  assert.equal(merged.length, 2);
  assert.equal(formatEmployeeLookupLabel(merged[1]), "Zoya Khan (EMP-1500)");

  // 5. Cross-module regression check: no hardcoded limit: 100 selectors in Attendance, Leaves, CompOff, Payroll, Employees Filter, or Home Dashboard
  const attendanceSrc = readSrc("src/app/(protected)/hr/attendance/page.tsx");
  const attendanceReportsSrc = readSrc(
    "src/features/hr/attendance/components/AttendanceReportsSection.tsx",
  );
  const manualAttSrc = readSrc(
    "src/features/hr/attendance/components/HrManualAttendanceCard.tsx",
  );
  const leavesSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  const compOffSrc = readSrc(
    "src/features/hr/leaves/components/CompOffTabSection.tsx",
  );
  const payrollSrc = readSrc("src/app/(protected)/hr/payroll/page.tsx");
  const employeesDirSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  const formModalSrc = readSrc(
    "src/features/hr/employees/components/EmployeeFormModal.tsx",
  );
  const homePageSrc = readSrc("src/app/(protected)/page.tsx");

  for (const [name, src] of [
    ["attendance", attendanceSrc],
    ["manualAtt", manualAttSrc],
    ["leaves", leavesSrc],
    ["compOff", compOffSrc],
    ["payroll", payrollSrc],
    ["homePage", homePageSrc],
  ] as const) {
    assert.equal(
      src.includes("listEmployees({ limit: 100 })"),
      false,
      `${name} must not load hardcoded limit: 100 employees`,
    );
  }

  assert.ok(attendanceReportsSrc.includes("<AsyncEmployeeSelect"));
  assert.ok(
    attendanceReportsSrc.includes("formatEmployeeLookupLabel(r.employee)"),
  );
  assert.equal(attendanceSrc.includes("useEmployeeLabelMap("), false);
  assert.ok(manualAttSrc.includes("<AsyncEmployeeSelect"));
  assert.ok(leavesSrc.includes("<AsyncEmployeeSelect"));
  assert.ok(leavesSrc.includes("formatEmployeeLookupLabel(req.employee)"));
  assert.equal(leavesSrc.includes("useEmployeeLabelMap("), false);
  assert.ok(compOffSrc.includes("<AsyncEmployeeSelect"));
  const payrollTabSrc = readSrc(
    "src/features/hr/salary/components/EmployeeSalaryAssignmentsTab.tsx",
  );
  assert.ok(payrollTabSrc.includes("<AsyncEmployeeSelect"));
  assert.ok(employeesDirSrc.includes("<AsyncEmployeeSelect"));
  assert.ok(formModalSrc.includes("excludeEmployeeId: editingEmployee?.id"));
  assert.ok(homePageSrc.includes("listEmployees({ limit: 1 })"));
  assert.ok(homePageSrc.includes("getHrDashboard"));
});

test("11.11 Phase 2.1 fixes: lookup purpose forwarding, N+1 elimination, user-linked employee mapping, and Payroll explicit selection", async () => {
  // 1. lookupEmployees normalizes and forwards purpose + supports omitted workEmail
  const originalFetch = globalThis.fetch;
  const lookupRequests: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    lookupRequests.push(url);
    return jsonResponse({
      success: true,
      data: [
        {
          id: "e1",
          employeeId: "e1",
          employeeCode: "EMP-101",
          firstName: "Aarav",
          lastName: "Sharma",
          employmentStatus: "active",
        },
      ],
      meta: { page: 1, limit: 25, total: 1, totalPages: 1 },
    });
  }) as typeof fetch;

  try {
    for (const purpose of [
      "attendance",
      "leaves",
      "payroll",
      "linking",
      "directory",
    ] as const) {
      const res = await lookupEmployees({ search: "aarav", purpose });
      assert.equal(res.data[0].workEmail, undefined);
      assert.equal(
        formatEmployeeLookupLabel(res.data[0]),
        "Aarav Sharma (EMP-101)",
      );
    }
    assert.ok(lookupRequests.some((u) => u.includes("purpose=attendance")));
    assert.ok(lookupRequests.some((u) => u.includes("purpose=leaves")));
    assert.ok(lookupRequests.some((u) => u.includes("purpose=payroll")));
    assert.ok(lookupRequests.some((u) => u.includes("purpose=linking")));
    assert.ok(lookupRequests.some((u) => u.includes("purpose=directory")));
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 2. Attendance, Leaves, Org Calendar, and CompOff consume backend-hydrated summaries (no per-ID getEmployeeById row fan-out)
  const attendanceReportsSrc = readSrc(
    "src/features/hr/attendance/components/AttendanceReportsSection.tsx",
  );
  const regSectionSrc = readSrc(
    "src/features/hr/attendance/components/RegularizationsTabSection.tsx",
  );
  const leavesSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  const compOffSrc = readSrc(
    "src/features/hr/leaves/components/CompOffTabSection.tsx",
  );
  assert.ok(attendanceReportsSrc.includes('purpose="attendance"'));
  assert.ok(regSectionSrc.includes("formatEmployeeLookupLabel(reg.employee)"));
  assert.ok(leavesSrc.includes('purpose="leaves"'));
  assert.ok(leavesSrc.includes("formatEmployeeLookupLabel(l.employee)"));
  assert.ok(compOffSrc.includes('purpose="leaves"'));
  assert.ok(compOffSrc.includes("if (claim.employee)"));
  assert.equal(compOffSrc.includes("useQueries("), false);

  // 3. System Admin Roles (/admin/roles), EmployeePermissionMatrix, and SuperAdminGovernancePanel consume u.employee without getEmployeesList() or legacy link buttons
  assert.equal(
    fs.existsSync(path.join(root, "src/app/(protected)/hr/roles/page.tsx")),
    false,
  );
  const adminRolesSrc = readSrc("src/app/(protected)/admin/roles/page.tsx");
  const permMatrixSrc = readSrc(
    "src/features/dashboard/components/EmployeePermissionMatrix.tsx",
  );
  const govPanelSrc = readSrc(
    "src/features/dashboard/components/SuperAdminGovernancePanel.tsx",
  );
  for (const [name, src] of [
    ["admin/roles", adminRolesSrc],
    ["EmployeePermissionMatrix", permMatrixSrc],
    ["SuperAdminGovernancePanel", govPanelSrc],
  ] as const) {
    assert.equal(
      src.includes("getEmployeesList"),
      false,
      `${name} must not call getEmployeesList()`,
    );
  }
  assert.ok(permMatrixSrc.includes("selectedUser.employee"));
  assert.ok(govPanelSrc.includes("if (u.employee)"));
  assert.equal(govPanelSrc.includes("LinkEmployeeModal"), false);
  assert.equal(govPanelSrc.includes("Link Staff"), false);
  assert.equal(adminRolesSrc.includes('href="/hr/users"'), false);

  // 4. Payroll removes autoSelectFirst, keeps queries gated on explicit selection, renders empty state, and clears stale selection
  const payrollSrc = readSrc("src/app/(protected)/hr/payroll/page.tsx");
  const payrollAssignTabSrc = readSrc(
    "src/features/hr/salary/components/EmployeeSalaryAssignmentsTab.tsx",
  );
  assert.ok(payrollSrc.includes("<EmployeeSalaryAssignmentsTab"));
  assert.equal(payrollAssignTabSrc.includes("autoSelectFirst"), false);
  assert.ok(payrollAssignTabSrc.includes('purpose="payroll"'));
  assert.ok(
    payrollAssignTabSrc.includes(
      "Select an employee to manage salary assignment",
    ),
  );
  assert.ok(
    payrollAssignTabSrc.includes("Boolean(selectedEmpId) && canViewSalary"),
  );
  assert.ok(
    payrollAssignTabSrc.includes("canAssignSalary && Boolean(selectedEmpId)"),
  );
  assert.ok(payrollAssignTabSrc.includes("reset("));
});

test("11.12 Phase 3 fixes: Employee 360 fresh fetch, lazy tabs, unified document/salary keys, targeted invalidation, and race isolation", async () => {
  const EMP_A = "65b1c9e8d4a3e2f1a8b9c401";
  const EMP_B = "65b1c9e8d4a3e2f1a8b9c402";

  // 1. Canonical employeeKeys sub-resources isolate per employee without duplicate ad-hoc namespaces
  assert.notDeepEqual(employeeKeys.detail(EMP_A), employeeKeys.detail(EMP_B));
  assert.notDeepEqual(
    employeeKeys.documents(EMP_A, { limit: 50 }),
    employeeKeys.documents(EMP_B, { limit: 50 }),
  );
  assert.notDeepEqual(
    employeeKeys.bankDetails(EMP_A),
    employeeKeys.bankDetails(EMP_B),
  );
  assert.notDeepEqual(
    employeeKeys.statusHistory(EMP_A, { limit: 30 }),
    employeeKeys.statusHistory(EMP_B, { limit: 30 }),
  );
  assert.notDeepEqual(
    employeeKeys.salaryCurrent(EMP_A),
    employeeKeys.salaryCurrent(EMP_B),
  );
  assert.notDeepEqual(
    employeeKeys.salaryHistory(EMP_A, { limit: 20 }),
    employeeKeys.salaryHistory(EMP_B, { limit: 20 }),
  );

  // 2. Targeted invalidation helpers update exact affected queries and leave unrelated caches intact
  const recordInvalidations = async (
    fn: (qc: never) => Promise<void>,
  ): Promise<unknown[]> => {
    const keys: unknown[] = [];
    await fn({
      invalidateQueries: async (opts: { queryKey?: unknown }) => {
        keys.push(opts.queryKey);
      },
    } as never);
    return keys;
  };

  const docInvalidations = await recordInvalidations((qc) =>
    invalidateEmployeeDocumentQueries(qc, EMP_A),
  );
  assert.deepEqual(docInvalidations, [
    employeeKeys.documents(EMP_A),
    employeeKeys.detail(EMP_A),
    employeeKeys.onboardingDetail(EMP_A),
  ]);

  const bankInvalidations = await recordInvalidations((qc) =>
    invalidateEmployeeBankQueries(qc, EMP_A),
  );
  assert.deepEqual(bankInvalidations, [
    employeeKeys.bankDetails(EMP_A),
    employeeKeys.detail(EMP_A),
    employeeKeys.onboardingDetail(EMP_A),
  ]);

  const salaryInvalidations = await recordInvalidations((qc) =>
    invalidateEmployeeSalaryQueries(qc, EMP_A),
  );
  assert.deepEqual(salaryInvalidations, [
    employeeKeys.salaryCurrent(EMP_A),
    employeeKeys.salaryHistory(EMP_A),
    ["my-salary"],
    ["payroll-periods", "review-summary"],
    ["payroll-periods", "attendance-summary"],
  ]);

  const statusInvalidations = await recordInvalidations((qc) =>
    invalidateEmployeeStatusQueries(qc, EMP_A),
  );
  assert.ok(
    statusInvalidations.some(
      (k) =>
        JSON.stringify(k) === JSON.stringify(employeeKeys.statusHistory(EMP_A)),
    ),
  );
  assert.ok(
    statusInvalidations.some(
      (k) => JSON.stringify(k) === JSON.stringify(employeeKeys.detail(EMP_A)),
    ),
  );
  assert.ok(
    statusInvalidations.some(
      (k) => JSON.stringify(k) === JSON.stringify(employeeKeys.lists()),
    ),
  );
  assert.equal(
    statusInvalidations.some(
      (k) =>
        JSON.stringify(k) === JSON.stringify(employeeKeys.documents(EMP_A)),
    ),
    false,
  );

  const profileInvalidations = await recordInvalidations((qc) =>
    invalidateEmployeeDetailAndDirectory(qc, EMP_A),
  );
  assert.equal(
    profileInvalidations.some(
      (k) => JSON.stringify(k) === JSON.stringify(employeeKeys.all),
    ),
    false,
  );
  assert.equal(
    profileInvalidations.some(
      (k) => JSON.stringify(k) === JSON.stringify(employeeKeys.detail(EMP_B)),
    ),
    false,
  );

  // 3. QueryClient runtime test: Employee A -> Employee B switch isolation, AbortSignal cancellation, and fail-closed detail retry
  const originalFetch = globalThis.fetch;
  const requests: string[] = [];
  let empAVersion = 1;
  let failEmpA = false;
  let empADocsCount = 1;

  const makeEmpPayload = (id: string, firstName: string, code: string) => ({
    id,
    userId: null,
    employeeCode: code,
    firstName,
    lastName: "Sharma",
    workEmail: `${firstName.toLowerCase()}@company.com`,
    dateOfJoining: "2025-01-10T00:00:00.000Z",
    departmentId: DEPT_ID,
    designationId: "65b1c9e8d4a3e2f1a8b9c5e1",
    branchId: BRANCH_ID,
    teamId: null,
    reportingManagerId: null,
    shiftId: null,
    employmentType: "full_time",
    employmentStatus: "active",
    skills: [],
    certifications: [],
  });

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    requests.push(url);

    if (url.endsWith(`/api/v1/employees/${EMP_A}`)) {
      if (failEmpA) {
        return jsonResponse({ message: "Server unavailable" }, 500);
      }
      return jsonResponse({
        success: true,
        data: makeEmpPayload(EMP_A, `AaravV${empAVersion}`, "EMP-0401"),
      });
    }
    if (url.endsWith(`/api/v1/employees/${EMP_B}`)) {
      return jsonResponse({
        success: true,
        data: makeEmpPayload(EMP_B, "Zoya", "EMP-0402"),
      });
    }
    if (url.includes(`/api/v1/employees/${EMP_A}/documents`)) {
      return jsonResponse({
        success: true,
        data: Array.from({ length: empADocsCount }, (_, i) => ({
          id: `doc-${i + 1}`,
          employeeId: EMP_A,
          category: "ID_PROOF",
          originalFileName: `id-${i + 1}.pdf`,
          mimeType: "application/pdf",
          fileSize: 1024,
          createdAt: "2026-01-01T00:00:00.000Z",
        })),
        meta: { total: empADocsCount, page: 1, limit: 50, totalPages: 1 },
      });
    }
    if (url.includes(`/api/v1/employees/${EMP_B}/status-history`)) {
      return await new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    }
    if (url.includes(`/api/v1/employees/${EMP_B}/bank-details`)) {
      return jsonResponse({
        success: true,
        data: { bankName: "HDFC Bank", accountNumber: "********9012" },
      });
    }
    if (url.includes(`/api/v1/employees/${EMP_B}/salary-assignments`)) {
      return jsonResponse({ success: true, data: null });
    }
    return jsonResponse({
      success: true,
      data: [],
      meta: { total: 0, page: 1, limit: 20, totalPages: 0 },
    });
  }) as typeof fetch;

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  try {
    // Open A: fetches fresh detail from GET /employees/:id
    const detailA = await queryClient.fetchQuery({
      queryKey: employeeKeys.detail(EMP_A),
      queryFn: ({ signal }) => getEmployeeById(EMP_A, { signal }),
    });
    assert.equal(detailA.firstName, "AaravV1");

    // Switch to B: B cache starts empty before fetch resolves
    assert.equal(
      queryClient.getQueryData(employeeKeys.detail(EMP_B)),
      undefined,
    );
    const detailB = await queryClient.fetchQuery({
      queryKey: employeeKeys.detail(EMP_B),
      queryFn: ({ signal }) => getEmployeeById(EMP_B, { signal }),
    });
    assert.equal(detailB.firstName, "Zoya");

    // Closing & reopening A fetches latest updated employee data
    empAVersion = 2;
    const reopenedA = await queryClient.fetchQuery({
      queryKey: employeeKeys.detail(EMP_A),
      queryFn: ({ signal }) => getEmployeeById(EMP_A, { signal }),
      staleTime: 0,
    });
    assert.equal(reopenedA.firstName, "AaravV2");

    // Failing detail request rejects properly instead of masking failure
    failEmpA = true;
    await assert.rejects(
      () =>
        queryClient.fetchQuery({
          queryKey: employeeKeys.detail(EMP_A),
          queryFn: ({ signal }) => getEmployeeById(EMP_A, { signal }),
          staleTime: 0,
        }),
      (err: unknown) => err instanceof ApiError && err.status === 500,
    );

    // Document upload invalidation updates unified document cache count cleanly without invalidating B
    const docs1 = await queryClient.fetchQuery({
      queryKey: employeeKeys.documents(EMP_A, { limit: 50 }),
      queryFn: ({ signal }) =>
        listEmployeeDocuments(EMP_A, { limit: 50 }, { signal }),
    });
    assert.equal(docs1.meta.total, 1);

    empADocsCount = 2;
    await invalidateEmployeeDocumentQueries(queryClient, EMP_A);
    const docs2 = await queryClient.fetchQuery({
      queryKey: employeeKeys.documents(EMP_A, { limit: 50 }),
      queryFn: ({ signal }) =>
        listEmployeeDocuments(EMP_A, { limit: 50 }, { signal }),
    });
    assert.equal(docs2.meta.total, 2);

    // AbortSignal cancels superseded tab/employee requests cleanly
    const abortCtrl = new AbortController();
    const slowStatusReq = getEmployeeStatusHistory(
      EMP_B,
      { limit: 30 },
      { signal: abortCtrl.signal },
    );
    abortCtrl.abort();
    await assert.rejects(
      () => slowStatusReq,
      (err: unknown) => err instanceof Error && err.name === "AbortError",
    );

    // Salary & bank services propagate AbortSignal and resolve clean keys
    assert.equal(
      await getCurrentEmployeeSalary(EMP_B, undefined, {
        signal: new AbortController().signal,
      }),
      null,
    );
    const salHist = await getEmployeeSalaryHistory(
      EMP_B,
      { limit: 20 },
      { signal: new AbortController().signal },
    );
    assert.deepEqual(salHist.data, []);
    const bankRes = await getEmployeeBankDetails(EMP_B, {
      signal: new AbortController().signal,
    });
    assert.equal(bankRes?.bankName, "HDFC Bank");
  } finally {
    queryClient.clear();
    globalThis.fetch = originalFetch;
  }

  // 4. Static integration invariants across Employees 360, Documents Vault, Payroll, EmployeeFormModal, and OnboardingReviewModal
  const dirSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  const docsSrc = readSrc("src/app/(protected)/hr/documents/page.tsx");
  const payrollSrc = readSrc("src/app/(protected)/hr/payroll/page.tsx");
  const formModalSrc = readSrc(
    "src/features/hr/employees/components/EmployeeFormModal.tsx",
  );
  const reviewModalSrc = readSrc(
    "src/features/hr/employees/components/OnboardingReviewModal.tsx",
  );

  // Fresh GET /employees/:id + loading + error retry + no fallback to stale directory row
  assert.ok(dirSrc.includes("queryKey: employeeKeys.detail(selectedId)"));
  assert.ok(dirSrc.includes("getEmployeeById(selectedId, { signal })"));
  assert.ok(dirSrc.includes("Unable to load employee details"));
  assert.ok(dirSrc.includes("resetEmployee360LocalState"));

  // Lazy tabs & eager lookup removal (shifts/salaryStructures only load inside active tab when permitted)
  const dirNorm = dirSrc.replace(/\r\n/g, "\n");
  assert.ok(
    dirNorm.includes(
      'detailTab === "profile" &&\n      canView &&\n      canAssignShift',
    ),
  );
  assert.ok(
    dirNorm.includes(
      'detailTab === "salary" &&\n      canView &&\n      canAssignSalary',
    ),
  );
  assert.ok(
    dirSrc.includes(
      'enabled: Boolean(selectedId) && detailTab === "status" && canView',
    ),
  );
  assert.ok(
    dirSrc.includes(
      'enabled: Boolean(selectedId) && detailTab === "bank" && canViewBankDetails',
    ),
  );
  assert.ok(
    dirSrc.includes(
      'enabled: Boolean(selectedId) && detailTab === "docs" && canView',
    ),
  );
  assert.ok(
    dirSrc.includes(
      'enabled: Boolean(selectedId) && detailTab === "salary" && canViewSalary',
    ),
  );
  assert.ok(
    dirSrc.includes("hasPermission(PERMISSIONS.EMPLOYEE_SALARIES_VIEW)"),
  );

  // Unified document and salary keys across modules (no duplicate ad-hoc keys remain)
  assert.equal(dirSrc.includes("emp-docs-drawer"), false);
  assert.equal(dirSrc.includes("emp-sal-current"), false);
  assert.equal(dirSrc.includes("emp-sal-history"), false);
  assert.equal(docsSrc.includes('"employee-documents"'), false);
  assert.equal(payrollSrc.includes('"emp-salary-curr"'), false);
  assert.equal(payrollSrc.includes('"emp-salary-hist"'), false);
  assert.ok(dirSrc.includes("employeeKeys.documents(selectedId"));
  assert.ok(docsSrc.includes("employeeKeys.documents(selectedEmployeeId"));
  const salaryQueriesSrc = readSrc(
    "src/features/hr/salary/hooks/useSalaryQueries.ts",
  );
  const payrollAssignTabSrc = readSrc(
    "src/features/hr/salary/components/EmployeeSalaryAssignmentsTab.tsx",
  );
  assert.ok(dirSrc.includes("employeeKeys.salaryCurrent(selectedId)"));
  assert.ok(payrollAssignTabSrc.includes("useEmployeeCurrentSalaryQuery("));
  assert.ok(payrollAssignTabSrc.includes("useEmployeeSalaryHistoryQuery("));
  assert.ok(
    salaryQueriesSrc.includes("employeeKeys.salaryCurrent(employeeId)"),
  );
  assert.ok(salaryQueriesSrc.includes("employeeKeys.salaryHistory(employeeId"));

  // Targeted invalidation in modals
  assert.ok(formModalSrc.includes("invalidateEmployeeDetailAndDirectory"));
  assert.ok(reviewModalSrc.includes("invalidateOnboardingQueries"));
  assert.ok(reviewModalSrc.includes('[...employeeKeys.all, "lookup"]'));
});

test("11.13 Remote attendance configuration in Employee Create/Edit forms and Directory Detail", () => {
  const dirSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  const formModalSrc = readSrc(
    "src/features/hr/employees/components/EmployeeFormModal.tsx",
  );
  assert.ok(formModalSrc.includes("Allow Remote Attendance"));
  assert.ok(formModalSrc.includes("isRemoteAllowed"));
  assert.ok(dirSrc.includes("Remote Attendance"));
  assert.ok(dirSrc.includes("activeDetailEmp.isRemoteAllowed"));
});

test("11.14 Master data fallback hardening prevents raw ObjectId leaks and blank selects for soft-deleted refs", () => {
  const dirSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  const reviewSrc = readSrc(
    "src/features/hr/employees/components/OnboardingReviewModal.tsx",
  );
  const formSrc = readSrc(
    "src/features/hr/employees/components/EmployeeFormModal.tsx",
  );

  assert.equal(
    dirSrc.includes(
      "deptMap[activeDetailEmp.departmentId] ||\n                          activeDetailEmp.departmentId",
    ),
    false,
  );
  assert.equal(reviewSrc.includes("details.profile.departmentId ||"), false);
  assert.ok(formSrc.includes("Unavailable Department ("));
  assert.ok(formSrc.includes("Unavailable Designation ("));
  assert.ok(formSrc.includes("Unavailable Branch ("));
  assert.ok(formSrc.includes("Unavailable Team ("));
});
