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
  normalizeUniqueBranches,
  buildCreateBranchScopeOptions,
  resolveWeeklyOffScopeLabel,
} = await import("../src/features/hr/schedules/branchOptions.ts");

const { branchKeys, invalidateBranchQueries, getAllBranches } = await import(
  "../src/features/hr/branches/branchesService.ts"
);

const {
  weeklyOffKeys,
  invalidateWeeklyOffQueries,
  listWeeklyOffConfigs,
  getWeeklyOffConfigById,
  getEffectiveWeeklyOff,
  createWeeklyOffConfig,
  updateWeeklyOffConfig,
  toggleWeeklyOffStatus,
  deleteWeeklyOffConfig,
} = await import("../src/features/hr/schedules/schedulesService.ts");

const {
  buildCreateWeeklyOffPayload,
  buildUpdateWeeklyOffPayload,
  WeeklyOffFormSchema,
} = await import("../src/schemas/weekly-off.schema.ts");

const { ApiError } = await import("../src/lib/error/apiError.ts");

const BRANCH_HQ_ID = "66f100000000000000000001";
const BRANCH_MUM_ID = "66f100000000000000000002";
const BRANCH_OLD_ID = "66f100000000000000000003";
const SCHEDULE_ID = "66f200000000000000000010";

test("1. Week Off branch helper deduplicates, sorts, excludes inactive branches on create, supports search, and labels inactive edit scopes", () => {
  const sampleBranches = [
    { id: BRANCH_MUM_ID, name: "Mumbai Branch", isActive: true },
    { id: BRANCH_OLD_ID, name: "Archive Hub", isActive: false },
    { id: BRANCH_HQ_ID, name: "Bengaluru HQ", isActive: true },
    { id: BRANCH_HQ_ID, name: "Bengaluru HQ", isActive: true },
  ];

  const unique = normalizeUniqueBranches(sampleBranches);
  assert.deepEqual(
    unique.map((b) => b.name),
    ["Archive Hub", "Bengaluru HQ", "Mumbai Branch"],
  );

  // Loading state before data arrives
  const loadingOpts = buildCreateBranchScopeOptions({
    branches: [],
    isLoading: true,
  });
  assert.deepEqual(loadingOpts, [
    { value: "", label: "Company-Wide Default (All Branches)" },
    { value: "__loading__", label: "Loading branches...", disabled: true },
  ]);

  // Create mode excludes inactive branches and preserves Company-Wide Default
  const createOpts = buildCreateBranchScopeOptions({
    branches: sampleBranches,
  });
  assert.deepEqual(createOpts, [
    { value: "", label: "Company-Wide Default (All Branches)" },
    { value: BRANCH_HQ_ID, label: "Bengaluru HQ" },
    { value: BRANCH_MUM_ID, label: "Mumbai Branch" },
  ]);

  // Search filters active options while retaining the currently selected branch
  const filteredOpts = buildCreateBranchScopeOptions({
    branches: sampleBranches,
    searchQuery: "mumbai",
    selectedBranchId: BRANCH_HQ_ID,
  });
  assert.deepEqual(filteredOpts, [
    { value: "", label: "Company-Wide Default (All Branches)" },
    { value: BRANCH_HQ_ID, label: "Bengaluru HQ" },
    { value: BRANCH_MUM_ID, label: "Mumbai Branch" },
  ]);

  // Scope label resolution distinguishes company-wide, active, inactive, loading, and fallback IDs
  const branchMap = Object.fromEntries(unique.map((b) => [b.id, b]));
  assert.equal(
    resolveWeeklyOffScopeLabel({ branchId: null, branchMap }),
    "Company-Wide Default",
  );
  assert.equal(
    resolveWeeklyOffScopeLabel({ branchId: BRANCH_HQ_ID, branchMap }),
    "Bengaluru HQ",
  );
  assert.equal(
    resolveWeeklyOffScopeLabel({ branchId: BRANCH_OLD_ID, branchMap }),
    "Archive Hub (Inactive)",
  );
  assert.equal(
    resolveWeeklyOffScopeLabel({
      branchId: "66f900000000000000000099",
      branchMap: {},
      isLoadingBranches: true,
    }),
    "Loading branch...",
  );
  assert.equal(
    resolveWeeklyOffScopeLabel({
      branchId: "66f900000000000000000099",
      branchMap: {},
      isLoadingBranches: false,
    }),
    "Branch 000099",
  );
});

test("2. Week Off reuses existing Branch API & branchKeys so invalidateBranchQueries refreshes Week Off branches without stale data", async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    requestedUrls.push(url);

    if (url.includes("/api/v1/branches")) {
      const parsed = new URL(url, "http://localhost");
      const page = Number(parsed.searchParams.get("page") || "1");
      if (page === 1) {
        return new Response(
          JSON.stringify({
            success: true,
            data: [
              { _id: BRANCH_HQ_ID, name: "Bengaluru HQ", isActive: true },
              { _id: BRANCH_OLD_ID, name: "Archive Hub", isActive: false },
            ],
            meta: { total: 3, page: 1, limit: 100, totalPages: 2 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: [{ _id: BRANCH_MUM_ID, name: "Mumbai Branch", isActive: true }],
          meta: { total: 3, page: 2, limit: 100, totalPages: 2 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }

    return new Response(JSON.stringify({ success: true, data: [] }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;

  try {
    const allBranches = await getAllBranches(false);
    assert.equal(allBranches.length, 3);
    assert.ok(
      requestedUrls.some((u) => u.includes("/api/v1/branches?page=1&limit=100")),
    );
    assert.ok(
      requestedUrls.some((u) => u.includes("/api/v1/branches?page=2&limit=100")),
    );

    const queryClient = new QueryClient();
    const sharedBranchLookupKey = [...branchKeys.lists(), "all"] as const;
    queryClient.setQueryData(sharedBranchLookupKey, allBranches);

    await invalidateBranchQueries(queryClient);
    assert.equal(
      queryClient.getQueryState(sharedBranchLookupKey)?.isInvalidated,
      true,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("3. Work Schedule & Week Off API contracts cover list filters, effective lookup, create/update/status/delete, invalidation, and errors", async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; method: string; body?: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method || "GET").toUpperCase();
    const body = typeof init?.body === "string" ? init.body : undefined;
    requests.push({ url, method, body });

    if (
      method === "POST" &&
      url.endsWith("/api/v1/work-schedules/weekly-offs") &&
      body?.includes("Duplicate")
    ) {
      return new Response(
        JSON.stringify({
          success: false,
          message:
            "An active weekly off configuration 'Existing' already overlaps with effective dates [2026-01-01 to ongoing] for this scope.",
        }),
        { status: 409, headers: { "content-type": "application/json" } },
      );
    }

    if (url.includes("/api/v1/work-schedules/weekly-offs/effective")) {
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            isWeeklyOff: true,
            date: "2026-12-12",
            source: "BRANCH_OVERRIDE",
            configuration: { id: SCHEDULE_ID, name: "Mumbai 2nd Sat Off" },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }

    if (
      method === "GET" &&
      url.includes(`/api/v1/work-schedules/weekly-offs/${SCHEDULE_ID}`)
    ) {
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            id: SCHEDULE_ID,
            name: "Mumbai 2nd Sat Off",
            description: "2nd Sat + All Sun",
            branchId: BRANCH_MUM_ID,
            days: [
              { dayOfWeek: 0, occurrences: [1, 2, 3, 4, 5] },
              { dayOfWeek: 6, occurrences: [2] },
            ],
            effectiveFrom: "2026-01-01",
            effectiveTo: null,
            isActive: true,
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }

    if (method === "GET" && url.includes("/api/v1/work-schedules/weekly-offs")) {
      return new Response(
        JSON.stringify({
          success: true,
          data: [],
          meta: {
            total: 0,
            page: 1,
            limit: 10,
            totalPages: 1,
            hasNextPage: false,
            hasPreviousPage: false,
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }

    if (method === "DELETE") {
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          id: SCHEDULE_ID,
          name: "Mumbai 2nd Sat Off",
          branchId: BRANCH_MUM_ID,
          days: [{ dayOfWeek: 0, occurrences: [1, 2, 3, 4, 5] }],
          effectiveFrom: "2026-01-01",
          effectiveTo: null,
          isActive: true,
        },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    // Filter combinations: branchId + isActive + pagination
    await listWeeklyOffConfigs({
      branchId: BRANCH_MUM_ID,
      isActive: true,
      page: 2,
      limit: 10,
    });
    assert.ok(
      requests.some(
        (r) =>
          r.url.includes("/api/v1/work-schedules/weekly-offs") &&
          r.url.includes(`branchId=${BRANCH_MUM_ID}`) &&
          r.url.includes("isActive=true") &&
          r.url.includes("page=2"),
      ),
    );

    await listWeeklyOffConfigs({ branchId: "company", isActive: false, page: 1 });
    assert.ok(
      requests.some(
        (r) =>
          r.url.includes("branchId=company") && r.url.includes("isActive=false"),
      ),
    );

    const eff = await getEffectiveWeeklyOff({
      date: "2026-12-12",
      branchId: BRANCH_MUM_ID,
    });
    assert.equal(eff.source, "BRANCH_OVERRIDE");
    assert.equal(eff.isWeeklyOff, true);

    const detail = await getWeeklyOffConfigById(SCHEDULE_ID);
    assert.equal(detail.branchId, BRANCH_MUM_ID);

    const createPayload = buildCreateWeeklyOffPayload(
      WeeklyOffFormSchema.parse({
        name: "Mumbai Policy",
        description: "Branch rule",
        branchId: BRANCH_MUM_ID,
        days: [
          { dayOfWeek: 0, occurrences: [1, 2, 3, 4, 5] },
          { dayOfWeek: 6, occurrences: [2, 4] },
        ],
        effectiveFrom: "2026-01-01",
        effectiveTo: "",
        isActive: true,
      }),
    );
    await createWeeklyOffConfig(createPayload);

    // Update payload strips immutable branchId
    const updatePayload = buildUpdateWeeklyOffPayload(
      WeeklyOffFormSchema.parse({
        name: "Mumbai Policy v2",
        description: "",
        branchId: BRANCH_MUM_ID,
        days: [{ dayOfWeek: 0, occurrences: [1, 2, 3, 4, 5] }],
        effectiveFrom: "2026-01-01",
        effectiveTo: "",
        isActive: true,
      }),
    );
    assert.equal("branchId" in updatePayload, false);
    await updateWeeklyOffConfig(SCHEDULE_ID, updatePayload);

    await toggleWeeklyOffStatus(SCHEDULE_ID, false);
    await deleteWeeklyOffConfig(SCHEDULE_ID);

    // 409 overlap propagation
    await assert.rejects(
      () =>
        createWeeklyOffConfig({
          name: "Duplicate Overlap",
          branchId: BRANCH_MUM_ID,
          days: [{ dayOfWeek: 0, occurrences: [1, 2, 3, 4, 5] }],
          effectiveFrom: "2026-01-15",
        }),
      (err: unknown) => err instanceof ApiError && err.status === 409,
    );

    // Scoped cache invalidation
    const qc = new QueryClient();
    qc.setQueryData(weeklyOffKeys.list({ page: 1 }), { data: [] });
    qc.setQueryData(weeklyOffKeys.detail(SCHEDULE_ID), { id: SCHEDULE_ID });
    qc.setQueryData(
      weeklyOffKeys.effective({ date: "2026-12-12", branchId: BRANCH_MUM_ID }),
      eff,
    );
    await invalidateWeeklyOffQueries(qc, SCHEDULE_ID);
    assert.equal(
      qc.getQueryState(weeklyOffKeys.list({ page: 1 }))?.isInvalidated,
      true,
    );
    assert.equal(
      qc.getQueryState(weeklyOffKeys.detail(SCHEDULE_ID))?.isInvalidated,
      true,
    );
    assert.equal(
      qc.getQueryState(
        weeklyOffKeys.effective({ date: "2026-12-12", branchId: BRANCH_MUM_ID }),
      )?.isInvalidated,
      true,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("4. Schedules UI enforces auth loading guard, shared branchKeys, loading/error/search UI, inline confirmation errors, and untouched Branch Management", () => {
  const schedulesPageSrc = readSrc("src/app/(protected)/hr/schedules/page.tsx");
  const formModalSrc = readSrc(
    "src/features/hr/schedules/components/WeeklyOffFormModal.tsx",
  );
  const confirmModalSrc = readSrc(
    "src/features/hr/schedules/components/WeeklyOffConfirmModal.tsx",
  );

  // Shared branchKeys query + auth loading guard + page clamp
  assert.ok(schedulesPageSrc.includes("isLoading: isAuthLoading"));
  assert.ok(schedulesPageSrc.includes("[...branchKeys.lists(), \"all\"]"));
  assert.ok(schedulesPageSrc.includes("Retry Branches"));
  assert.ok(schedulesPageSrc.includes("page > meta.totalPages"));

  // Inline errors only (no duplicate error toasts on Effective Checker or Confirm Modal)
  assert.equal(schedulesPageSrc.includes("Effective check failed"), false);
  assert.equal(schedulesPageSrc.includes("Action failed"), false);
  assert.ok(confirmModalSrc.includes('role="alert"'));

  // Form modal fresh detail revalidation + searchable branches + branch loading/error/empty states
  assert.ok(formModalSrc.includes("placeholderData: editingSchedule ?? undefined"));
  assert.ok(formModalSrc.includes("Filter active branches"));
  assert.ok(formModalSrc.includes("No active branches available"));
  assert.ok(formModalSrc.includes("Loading active organization branches"));
  assert.ok(formModalSrc.includes("Failed to fetch branch list."));
});
