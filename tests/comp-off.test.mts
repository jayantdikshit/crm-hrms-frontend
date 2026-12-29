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

const { ROUTE_PERMISSIONS } = await import(
  "../src/lib/permissions/routePermissions.ts"
);

const {
  ClaimCompOffFormSchema,
  ReviewCompOffFormSchema,
  ListCompOffQuerySchema,
  buildClaimCompOffPayload,
  buildReviewCompOffPayload,
  buildUpdateCompOffConfigPayload,
  normalizeCompOffQueryParams,
  resolveDefaultCompOffReviewDays,
  UpdateCompOffConfigFormSchema,
  UpdateCompOffConfigSchema,
} = await import("../src/schemas/comp-off.schema.ts");

const {
  mapCompOffClaimError,
  mapCompOffConfigError,
  mapCompOffReviewError,
} = await import(
  "../src/features/hr/leaves/compOffErrorMapper.ts"
);

const {
  compOffKeys,
  invalidateCompOffConfigQueries,
  invalidateCompOffQueries,
  claimCompOff,
  getCompOffConfig,
  getMyCompOff,
  listCompOff,
  getCompOffById,
  reviewCompOff,
  updateCompOffConfig,
} = await import("../src/features/hr/leaves/leavesService.ts");

const { ApiError } = await import("../src/lib/error/apiError.ts");

const COMP_OFF_ID = "65b1c9e8d4a3e2f1a8b9c301";
const EMP_ID = "65b1c9e8d4a3e2f1a8b9c302";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("1. RBAC gating works with comp_off.view_team alone across route guard, sidebar, overview, and page", () => {
  const leavesRule = ROUTE_PERMISSIONS.find((r) => r.prefix === "/hr/leaves");
  assert.ok(leavesRule);
  assert.ok(leavesRule.anyOf.includes("comp_off.view_team"));
  assert.ok(leavesRule.anyOf.includes("comp_off.review"));
  assert.ok(leavesRule.anyOf.includes("comp_off.view"));
  assert.ok(leavesRule.anyOf.includes("comp_off.view_own"));
  assert.ok(leavesRule.anyOf.includes("comp_off.claim"));

  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");
  const overviewSrc = readSrc(
    "src/features/dashboard/components/HrWorkforceOverview.tsx",
  );
  const leavesPageSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  const tabSrc = readSrc(
    "src/features/hr/leaves/components/CompOffTabSection.tsx",
  );

  assert.ok(sidebarSrc.includes('"comp_off.view_team"'));
  assert.ok(sidebarSrc.includes('"comp_off.review"'));
  assert.ok(overviewSrc.includes('"comp_off.view_team"'));
  assert.ok(
    leavesPageSrc.includes("hasPermission(PERMISSIONS.COMP_OFF_VIEW_TEAM)"),
  );
  assert.ok(leavesPageSrc.includes("canViewTeamCompOff"));
  // HR listing does NOT require comp_off.review to load queue
  assert.ok(tabSrc.includes("enabled: canViewTeam"));
});

test("2. Comp-Off schemas validate 0.5 and 1 earnedDays, rejection remarks, and strict query filters", () => {
  assert.equal(resolveDefaultCompOffReviewDays(0.5), 0.5);
  assert.equal(resolveDefaultCompOffReviewDays(1), 1);

  const halfDayApprove = buildReviewCompOffPayload({
    status: "APPROVED",
    earnedDays: 0.5,
    remarks: "  Verified half day overtime  ",
  });
  assert.deepEqual(halfDayApprove, {
    status: "APPROVED",
    earnedDays: 0.5,
    remarks: "Verified half day overtime",
  });

  const omittedDaysApprove = buildReviewCompOffPayload({
    status: "APPROVED",
    remarks: "Preserve backend earned days",
  });
  assert.deepEqual(omittedDaysApprove, {
    status: "APPROVED",
    remarks: "Preserve backend earned days",
  });
  assert.equal("earnedDays" in omittedDaysApprove, false);

  const fullDayApprove = buildReviewCompOffPayload({
    status: "APPROVED",
    earnedDays: 1,
    remarks: "",
  });
  assert.deepEqual(fullDayApprove, {
    status: "APPROVED",
    earnedDays: 1,
  });

  const rejectPayload = buildReviewCompOffPayload({
    status: "REJECTED",
    earnedDays: 1, // must be omitted when REJECTED
    remarks: "Attendance log shows regular shift only",
  });
  assert.deepEqual(rejectPayload, {
    status: "REJECTED",
    remarks: "Attendance log shows regular shift only",
  });
  assert.equal("earnedDays" in rejectPayload, false);

  // Disallow unsupported earnedDays values
  assert.throws(() =>
    ReviewCompOffFormSchema.parse({
      status: "APPROVED",
      earnedDays: 2,
    }),
  );

  // Claim schema checks calendar date and min 5 char reason
  assert.throws(() =>
    ClaimCompOffFormSchema.parse({
      attendanceDate: "2026-02-30",
      reason: "Valid reason text",
    }),
  );
  assert.throws(() =>
    ClaimCompOffFormSchema.parse({
      attendanceDate: "2026-03-15",
      reason: "abc",
    }),
  );
  assert.deepEqual(
    buildClaimCompOffPayload({
      attendanceDate: "2026-03-15",
      reason: "  Weekend deployment support  ",
    }),
    {
      attendanceDate: "2026-03-15",
      reason: "Weekend deployment support",
    },
  );

  // Reject unimplemented filter params in strict query schema
  assert.throws(() =>
    ListCompOffQuerySchema.parse({
      status: "PENDING",
      // Non-DTO field must be rejected at runtime by .strict()
      search: "john",
    }),
  );

  assert.deepEqual(
    normalizeCompOffQueryParams({
      employeeId: EMP_ID,
      status: "PENDING",
      page: 2,
      limit: 20,
    }),
    {
      employeeId: EMP_ID,
      status: "PENDING",
      page: 2,
      limit: 20,
    },
  );
});

test("3. Service methods enforce exact endpoints, pagination, 0.5/1 review payloads, AbortSignal, and cache invalidation", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body?: string; hasSignal: boolean }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = init?.method || "GET";
    const body = typeof init?.body === "string" ? init.body : undefined;
    calls.push({ url, method, body, hasSignal: Boolean(init?.signal) });

    if (url.includes("/leaves/comp-off/me")) {
      return jsonResponse({
        success: true,
        data: [{ id: COMP_OFF_ID, employeeId: EMP_ID, earnedDays: 0.5, status: "PENDING" }],
        meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
      });
    }
    if (url.includes(`/leaves/comp-off/${COMP_OFF_ID}/review`)) {
      return jsonResponse({
        success: true,
        data: {
          id: COMP_OFF_ID,
          employeeId: EMP_ID,
          earnedDays: JSON.parse(body || "{}").earnedDays ?? 0.5,
          status: JSON.parse(body || "{}").status,
        },
      });
    }
    if (url.endsWith(`/leaves/comp-off/${COMP_OFF_ID}`)) {
      return jsonResponse({
        success: true,
        data: { id: COMP_OFF_ID, employeeId: EMP_ID, earnedDays: 0.5, status: "PENDING" },
      });
    }
    if (url.includes("/leaves/comp-off/claim")) {
      return jsonResponse({
        success: true,
        data: { id: COMP_OFF_ID, employeeId: EMP_ID, earnedDays: 0.5, status: "PENDING" },
      });
    }
    return jsonResponse({
      success: true,
      data: [{ id: COMP_OFF_ID, employeeId: EMP_ID, earnedDays: 0.5, status: "PENDING" }],
      meta: { total: 1, page: 2, limit: 10, totalPages: 1, hasNextPage: false, hasPreviousPage: true },
    });
  }) as typeof fetch;

  try {
    const ac = new AbortController();
    const teamPage = await listCompOff(
      { employeeId: EMP_ID, status: "PENDING", page: 2, limit: 10 },
      { signal: ac.signal },
    );
    assert.equal(teamPage.data.length, 1);
    assert.equal(teamPage.meta.page, 2);

    await getMyCompOff({ status: "APPROVED", page: 1, limit: 10 }, { signal: ac.signal });
    const detail = await getCompOffById(COMP_OFF_ID, { signal: ac.signal });
    assert.equal(detail.id, COMP_OFF_ID);

    await claimCompOff({
      attendanceDate: "2026-04-12",
      reason: "Sunday server maintenance work",
    });

    // Preserve 0.5 earnedDays approval
    await reviewCompOff(COMP_OFF_ID, {
      status: "APPROVED",
      earnedDays: 0.5,
      remarks: "Verified half day",
    });

    // Approval with 1 earnedDay
    await reviewCompOff(COMP_OFF_ID, {
      status: "APPROVED",
      earnedDays: 1,
      remarks: "Full day overtime confirmed",
    });

    // Rejection with remarks
    await reviewCompOff(COMP_OFF_ID, {
      status: "REJECTED",
      remarks: "No attendance punch found",
    });

    assert.equal(calls.length, 7);
    assert.ok(calls[0].url.includes(`employeeId=${EMP_ID}`));
    assert.ok(calls[0].url.includes("status=PENDING"));
    assert.ok(calls[0].url.includes("page=2"));
    assert.equal(calls[0].hasSignal, true);
    assert.equal(calls[2].hasSignal, true);
    assert.deepEqual(JSON.parse(calls[4].body!), {
      status: "APPROVED",
      earnedDays: 0.5,
      remarks: "Verified half day",
    });
    assert.deepEqual(JSON.parse(calls[5].body!), {
      status: "APPROVED",
      earnedDays: 1,
      remarks: "Full day overtime confirmed",
    });
    assert.deepEqual(JSON.parse(calls[6].body!), {
      status: "REJECTED",
      remarks: "No attendance punch found",
    });
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Separate query keys for team vs own and comprehensive post-review invalidation
  const myKey = compOffKeys.myList({ status: "PENDING", page: 1, limit: 10 });
  const teamKey = compOffKeys.teamList({ status: "PENDING", page: 1, limit: 10 });
  assert.notDeepEqual(myKey, teamKey);

  const queryClient = new QueryClient();
  queryClient.setQueryData(myKey, { data: [], meta: {} });
  queryClient.setQueryData(teamKey, { data: [], meta: {} });
  queryClient.setQueryData(compOffKeys.detail(COMP_OFF_ID), { id: COMP_OFF_ID });
  queryClient.setQueryData(["my-leave-balances", 2026], []);
  queryClient.setQueryData(["emp-leave-balances", EMP_ID, 2026], []);

  await invalidateCompOffQueries(queryClient, {
    id: COMP_OFF_ID,
    includeLeaveBalances: true,
  });

  assert.equal(queryClient.getQueryState(myKey)?.isInvalidated, true);
  assert.equal(queryClient.getQueryState(teamKey)?.isInvalidated, true);
  assert.equal(
    queryClient.getQueryState(compOffKeys.detail(COMP_OFF_ID))?.isInvalidated,
    true,
  );
  assert.equal(
    queryClient.getQueryState(["my-leave-balances", 2026])?.isInvalidated,
    true,
  );
  assert.equal(
    queryClient.getQueryState(["emp-leave-balances", EMP_ID, 2026])?.isInvalidated,
    true,
  );
});

test("4. Comp-Off error mappers handle self-review 403, review conflicts 409, and claim validation errors", () => {
  const selfReview = mapCompOffReviewError(
    new ApiError({
      status: 403,
      message: "Employees cannot review their own comp-off claims",
    }),
  );
  assert.equal(selfReview.toastError?.title, "Self-review not allowed");

  const alreadyReviewed = mapCompOffReviewError(
    new ApiError({
      status: 409,
      message: "Comp-off status transition conflict",
    }),
  );
  assert.equal(alreadyReviewed.toastError?.title, "Claim already reviewed");

  const dupClaim = mapCompOffClaimError(
    new ApiError({
      status: 409,
      message: "Comp-off has already been claimed for attendance date 2026-04-12",
    }),
  );
  assert.ok(dupClaim.fieldErrors.attendanceDate);
  assert.equal(dupClaim.toastError, null);
});

test("5. UI components enforce HR/ESS separation, self-review prevention, duplicate lock, and balance credit disclosure", () => {
  const tabSrc = readSrc("src/features/hr/leaves/components/CompOffTabSection.tsx");
  const essSrc = readSrc("src/features/hr/leaves/components/EmployeeCompOffSection.tsx");
  const cockpitSrc = readSrc("src/features/dashboard/components/EmployeeSelfServiceCockpit.tsx");
  const leavesPageSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  const reviewSrc = readSrc("src/features/hr/leaves/components/CompOffReviewModal.tsx");
  const detailSrc = readSrc("src/features/hr/leaves/components/CompOffDetailModal.tsx");

  // HR tab contains strictly HR management — no ESS claim form or getMyCompOff
  assert.equal(tabSrc.includes("getMyCompOff"), false);
  assert.equal(tabSrc.includes("claimCompOff"), false);
  assert.equal(tabSrc.includes("Claim Compensatory Off"), false);
  assert.ok(leavesPageSrc.includes("<EmployeeCompOffSection"));
  assert.ok(leavesPageSrc.includes("canShowMyCompOffTab"));
  assert.ok(tabSrc.includes("isOwnClaim"));

  // Leaves page retains full EmployeeCompOffSection; ESS dashboard links cleanly to /leaves without embedding the full claim form
  assert.equal(cockpitSrc.includes("<EmployeeCompOffSection"), false);
  assert.ok(cockpitSrc.includes('href="/leaves"'));
  assert.ok(cockpitSrc.includes("Comp-Off"));
  assert.ok(essSrc.includes("claimSubmitLockRef"));
  assert.ok(essSrc.includes("getMyCompOff"));
  assert.ok(essSrc.includes("claimCompOff"));
  assert.equal(essSrc.includes("listCompOff"), false);
  assert.ok(essSrc.includes("canViewEmployees={false}"));

  // Self-review & non-PENDING safeguards + duplicate submit lock + COMP_OFF balance credit disclosure
  assert.ok(reviewSrc.includes("isSelfClaim"));
  assert.ok(reviewSrc.includes("isNotPending"));
  assert.ok(reviewSrc.includes("submitLockRef"));
  assert.ok(reviewSrc.includes("resolveDefaultCompOffReviewDays"));
  assert.ok(reviewSrc.includes("COMP_OFF_CREDIT"));

  // Detail modal fetches via getCompOffById, reflects daily midnight IST auto-expiry & partial redemptions
  assert.ok(detailSrc.includes("getCompOffById"));
  assert.ok(detailSrc.includes("midnight IST by the background expiry job"));
  assert.ok(detailSrc.includes("redeemedDays"));
  assert.ok(detailSrc.includes("remainingDays"));
  assert.ok(detailSrc.includes("expiredDays"));
  assert.ok(detailSrc.includes("redemptions"));
});

test("6. Comp-Off Settings RBAC visibility, read-only guard, and tab preservation", () => {
  const leavesRule = ROUTE_PERMISSIONS.find((r) => r.prefix === "/hr/leaves");
  assert.ok(leavesRule);
  assert.equal(leavesRule.anyOf?.includes("comp_off.config.view"), true);
  assert.equal(leavesRule.anyOf?.includes("comp_off.config.edit"), true);

  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");
  assert.ok(sidebarSrc.includes('"comp_off.config.view"'));
  assert.ok(sidebarSrc.includes('"comp_off.config.edit"'));

  const overviewSrc = readSrc(
    "src/features/dashboard/components/HrWorkforceOverview.tsx",
  );
  assert.ok(overviewSrc.includes('"comp_off.config.view"'));

  const pageSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  assert.ok(
    pageSrc.includes("hasPermission(PERMISSIONS.COMP_OFF_CONFIG_VIEW)"),
  );
  assert.ok(
    pageSrc.includes("hasPermission(PERMISSIONS.COMP_OFF_CONFIG_EDIT)"),
  );
  assert.ok(pageSrc.includes("Comp-Off Settings"));
  assert.ok(pageSrc.includes("<CompOffSettingsTabSection"));
  // Preserve existing Comp-Off Queue & Leave Types tabs intact
  assert.ok(pageSrc.includes("<CompOffTabSection"));
  assert.ok(pageSrc.includes("<LeaveTypesTabSection"));
  assert.ok(pageSrc.includes("Leave Types ("));

  const settingsSrc = readSrc(
    "src/features/hr/leaves/components/CompOffSettingsTabSection.tsx",
  );
  // View-only guard disables inputs & hides save actions when !canEdit
  assert.ok(settingsSrc.includes("disabled={!canEdit"));
  assert.ok(settingsSrc.includes("{canEdit && ("));
  assert.ok(settingsSrc.includes("beforeunload"));
  assert.ok(settingsSrc.includes("submitLockRef"));
  // Links to Leave Types rather than duplicating allowHalfDay
  assert.ok(settingsSrc.includes("Configure in Leave Types"));
  // Error & loading states handled explicitly
  assert.ok(settingsSrc.includes("configQuery.isLoading"));
  assert.ok(settingsSrc.includes("configQuery.isError"));
});

test("7. UpdateCompOffConfigFormSchema and UpdateCompOffConfigSchema validate ranges and threshold order", () => {
  const valid = buildUpdateCompOffConfigPayload({
    validityDays: 60,
    minimumQualifyingMinutes: 120,
    fullDayThresholdMinutes: 240,
  });
  assert.deepEqual(valid, {
    validityDays: 60,
    minimumQualifyingMinutes: 120,
    fullDayThresholdMinutes: 240,
  });

  // Invalid negative, zero, decimal, and out-of-range inputs rejected
  assert.equal(
    UpdateCompOffConfigFormSchema.safeParse({
      validityDays: 0,
      minimumQualifyingMinutes: 60,
      fullDayThresholdMinutes: 240,
    }).success,
    false,
  );
  assert.equal(
    UpdateCompOffConfigFormSchema.safeParse({
      validityDays: 366,
      minimumQualifyingMinutes: 60,
      fullDayThresholdMinutes: 240,
    }).success,
    false,
  );
  assert.equal(
    UpdateCompOffConfigFormSchema.safeParse({
      validityDays: 30.5,
      minimumQualifyingMinutes: 60,
      fullDayThresholdMinutes: 240,
    }).success,
    false,
  );

  // fullDayThresholdMinutes < minimumQualifyingMinutes rejected
  const orderMismatch = UpdateCompOffConfigFormSchema.safeParse({
    validityDays: 90,
    minimumQualifyingMinutes: 300,
    fullDayThresholdMinutes: 240,
  });
  assert.equal(orderMismatch.success, false);

  // Empty PATCH payload rejected
  assert.equal(UpdateCompOffConfigSchema.safeParse({}).success, false);
});

test("8. getCompOffConfig and updateCompOffConfig send expected HTTP contracts and invalidate cache", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body?: string }> = [];
  const sampleConfig = {
    id: null,
    validityDays: 90,
    minimumQualifyingMinutes: 1,
    fullDayThresholdMinutes: 240,
    isDefault: true,
    leaveTypeHalfDayEnabled: true,
    leaveTypeExists: true,
    updatedBy: null,
    createdAt: null,
    updatedAt: null,
  };

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = init?.method || "GET";
    const body = typeof init?.body === "string" ? init.body : undefined;
    calls.push({ url, method, body });

    if (url.endsWith("/leaves/comp-off/config") && method === "GET") {
      return jsonResponse({ success: true, data: sampleConfig });
    }
    if (url.endsWith("/leaves/comp-off/config") && method === "PATCH") {
      return jsonResponse({
        success: true,
        data: {
          ...sampleConfig,
          id: "65b1c9e8d4a3e2f1a8b9c999",
          validityDays: 45,
          minimumQualifyingMinutes: 120,
          fullDayThresholdMinutes: 300,
          isDefault: false,
        },
      });
    }
    return jsonResponse({ success: false, message: "Unhandled route" }, 500);
  }) as typeof fetch;

  try {
    const controller = new AbortController();
    const loaded = await getCompOffConfig({ signal: controller.signal });
    assert.equal(loaded.validityDays, 90);
    assert.equal(loaded.isDefault, true);

    const saved = await updateCompOffConfig({
      validityDays: 45,
      minimumQualifyingMinutes: 120,
      fullDayThresholdMinutes: 300,
    });
    assert.equal(saved.validityDays, 45);
    assert.equal(saved.isDefault, false);

    assert.equal(calls[0].method, "GET");
    assert.ok(calls[0].url.includes("/leaves/comp-off/config"));
    assert.equal(calls[1].method, "PATCH");
    assert.deepEqual(JSON.parse(calls[1].body || "{}"), {
      validityDays: 45,
      minimumQualifyingMinutes: 120,
      fullDayThresholdMinutes: 300,
    });

    const queryClient = new QueryClient();
    queryClient.setQueryData(compOffKeys.config(), sampleConfig);
    await invalidateCompOffConfigQueries(queryClient);
    assert.equal(
      queryClient.getQueryState(compOffKeys.config())?.isInvalidated,
      true,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("9. mapCompOffConfigError maps validation threshold errors, 403, and generic errors cleanly", () => {
  const thresholdErr = mapCompOffConfigError(
    new ApiError({
      status: 400,
      message:
        "Full-day threshold must be greater than or equal to minimum qualifying minutes",
    }),
  );
  assert.ok(thresholdErr.fieldErrors.fullDayThresholdMinutes);
  assert.equal(thresholdErr.toastError, null);

  const forbidden = mapCompOffConfigError(
    new ApiError({
      status: 403,
      message: "Insufficient permission",
    }),
  );
  assert.equal(forbidden.toastError?.title, "Permission denied");
});

test("10. Claim schema rejects arbitrary employeeId and HomePage preserves dual HR + Employee cockpit access", async () => {
  const safePayload = buildClaimCompOffPayload({
    attendanceDate: "2026-04-12",
    reason: "Weekend incident support work",
    employeeId: EMP_ID,
  } as never);
  assert.equal("employeeId" in safePayload, false);

  const { ClaimCompOffSchema } = await import("../src/schemas/comp-off.schema.ts");
  assert.throws(() =>
    ClaimCompOffSchema.parse({
      attendanceDate: "2026-04-12",
      reason: "Weekend incident support work",
      employeeId: EMP_ID,
    }),
  );

  const homeSrc = readSrc("src/app/(protected)/page.tsx");
  assert.ok(homeSrc.includes("<EmployeeSelfServiceCockpit />"));
  assert.ok(homeSrc.includes("<HrWorkforceOverview"));
  // Dual HR + Employee accounts get isEmployee === true via evaluateCapabilities alongside HR permissions
  const useAuthSrc = readSrc("src/hooks/useAuth.ts");
  const workspaceStateSrc = readSrc("src/lib/workspace/workspaceState.ts");
  assert.ok(useAuthSrc.includes("evaluateCapabilities({"));
  assert.ok(workspaceStateSrc.includes("PERMISSIONS.COMP_OFF_CLAIM"));
  assert.ok(workspaceStateSrc.includes("PERMISSIONS.COMP_OFF_VIEW_OWN"));
});

test("11. Query invalidation supports scoped HR vs ESS updates cleanly without cross-contaminating queries", async () => {
  const queryClient = new QueryClient();
  const hrKey = compOffKeys.teamList({ page: 1, limit: 10 });
  const essKey = compOffKeys.myList({ page: 1, limit: 10 });
  queryClient.setQueryData(hrKey, { data: [], meta: { total: 0, page: 1, limit: 10, totalPages: 0 } });
  queryClient.setQueryData(essKey, { data: [], meta: { total: 0, page: 1, limit: 10, totalPages: 0 } });

  await invalidateCompOffQueries(queryClient, { scope: "hr" });
  assert.equal(queryClient.getQueryState(hrKey)?.isInvalidated, true);
  assert.equal(queryClient.getQueryState(essKey)?.isInvalidated, false);

  await invalidateCompOffQueries(queryClient, { scope: "ess" });
  assert.equal(queryClient.getQueryState(essKey)?.isInvalidated, true);
});

test("12. ESS Comp-Off detail permissions, user-scoped keys, redeemed leave preview, and 403 ownership propagation", async () => {
  const userA = "65f1a2b3c4d5e6f7a8b9c099";
  const userB = "65f1a2b3c4d5e6f7a8b9c0aa";

  // Distinct per-user ESS list & detail cache keys while matching prefix invalidation
  const listA = compOffKeys.myList({ status: "APPROVED", page: 1, limit: 10 }, userA);
  const listB = compOffKeys.myList({ status: "APPROVED", page: 1, limit: 10 }, userB);
  assert.notDeepEqual(listA, listB);

  const detailA = compOffKeys.detail(COMP_OFF_ID, userA);
  const detailB = compOffKeys.detail(COMP_OFF_ID, userB);
  assert.notDeepEqual(detailA, detailB);

  const qc = new QueryClient();
  qc.setQueryData(listA, { data: [], meta: { total: 0, page: 1, limit: 10, totalPages: 0 } });
  qc.setQueryData(detailA, { id: COMP_OFF_ID });
  qc.setQueryData(["my-leave-transactions", userA, {}], { data: [], meta: { total: 0 } });

  await invalidateCompOffQueries(qc, {
    id: COMP_OFF_ID,
    scope: "ess",
    includeLeaveBalances: true,
  });

  assert.equal(qc.getQueryState(listA)?.isInvalidated, true);
  assert.equal(qc.getQueryState(detailA)?.isInvalidated, true);
  assert.equal(
    qc.getQueryState(["my-leave-transactions", userA, {}])?.isInvalidated,
    true,
  );

  // 403 propagation on unauthorized detail inspection (mocked HTTP)
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        success: false,
        message: "Insufficient permissions to view this comp-off record",
        error: {
          code: "FORBIDDEN",
          message: "Insufficient permissions to view this comp-off record",
        },
      }),
      { status: 403, headers: { "Content-Type": "application/json" } },
    )) as typeof fetch;

  try {
    await assert.rejects(
      () => getCompOffById(COMP_OFF_ID),
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 403 &&
        err.message.includes("Insufficient permissions"),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Leaves page passes COMP_OFF balance/leave preview props to EmployeeCompOffSection; ESS Cockpit preserves comp_off.view_own check for quick action
  const leavesPageSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  const cockpitSrc = readSrc(
    "src/features/dashboard/components/EmployeeSelfServiceCockpit.tsx",
  );
  assert.ok(cockpitSrc.includes('"comp_off.view_own"'));
  assert.ok(leavesPageSrc.includes("canViewLeaveBalances={canViewMyBal}"));
  assert.ok(leavesPageSrc.includes("canViewRedeemedLeave={canViewMyReqs}"));

  // ESS section integrates COMP_OFF earned leave balance summary & modal handles redeemed leave details
  const essPageSrc = readSrc("src/app/(protected)/leaves/page.tsx");
  assert.ok(essPageSrc.includes("canApplyLeave={canApply}"));
  assert.ok(essPageSrc.includes("preloadedLeaveTypes={applyLeaveTypes}"));
  assert.ok(leavesPageSrc.includes("canApplyLeave={canApply}"));
  assert.ok(leavesPageSrc.includes("preloadedLeaveTypes={applyLeaveTypes}"));

  const essSrc = readSrc(
    "src/features/hr/leaves/components/EmployeeCompOffSection.tsx",
  );
  assert.ok(essSrc.includes("compOffBalanceSummary"));
  assert.ok(essSrc.includes("getMyLeaveBalances(undefined"));
  assert.ok(essSrc.includes("getMyApplicableLeaveTypes"));

  const detailSrc = readSrc(
    "src/features/hr/leaves/components/CompOffDetailModal.tsx",
  );
  assert.ok(detailSrc.includes("getLeaveRequestById"));
  assert.ok(detailSrc.includes("cancelled from self-service"));
});
