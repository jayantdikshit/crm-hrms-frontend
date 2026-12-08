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

const { PERMISSIONS } = await import("../src/lib/permissions/permissions.ts");
const {
  ApprovePayrollPeriodSchema,
  PayrollPeriodFormSchema,
  UpdatePayrollPeriodStatusSchema,
  analyzePayrollPeriodsForAssignment,
  buildCreatePayrollPeriodPayload,
  buildUpdatePayrollPeriodPayload,
  getPayrollPeriodFormDefaults,
  normalizePayrollFailuresQueryParams,
  normalizePayrollPeriodsQueryParams,
  normalizePayrollReviewRecordsQueryParams,
} = await import("../src/schemas/payrollPeriod.schema.ts");

const {
  approvePayrollPeriod,
  createPayrollPeriod,
  getPayrollPeriodById,
  getPayrollProcessingStatus,
  getPayrollReviewRecordDetail,
  getPayrollReviewSummary,
  invalidatePayrollPeriodQueries,
  listPayrollPeriods,
  listPayrollProcessingFailures,
  listPayrollReviewRecords,
  payrollPeriodKeys,
  processPayrollPeriod,
  updatePayrollPeriod,
  updatePayrollPeriodStatus,
} = await import("../src/features/hr/payroll/payrollPeriodService.ts");

const { shouldPollPayrollProcessingStatus } = await import(
  "../src/features/hr/payroll/hooks/usePayrollPeriodQueries.ts"
);
const { mapAssignSalaryError } = await import(
  "../src/features/hr/salary/salaryAssignmentValidation.ts"
);
const { ApiError } = await import("../src/lib/error/apiError.ts");

const SAMPLE_PERIOD_ID = "65f1a2b3c4d5e6f7a8b9c101";
const SAMPLE_RECORD_ID = "65f1a2b3c4d5e6f7a8b9c202";

function makePeriod(overrides: Record<string, unknown> = {}) {
  return {
    id: SAMPLE_PERIOD_ID,
    periodName: "July 2026 Monthly Payroll",
    periodCode: "PR-2026-07",
    payrollFrequency: "MONTHLY" as const,
    startDate: "2026-07-01",
    endDate: "2026-07-31",
    paymentDate: "2026-08-01",
    month: 7,
    year: 2026,
    status: "DRAFT" as const,
    processing: {
      processingStatus: "NOT_STARTED" as const,
      totalEligibleEmployees: 0,
      processedEmployees: 0,
      successfulEmployees: 0,
      failedEmployees: 0,
      skippedUpToDateEmployees: 0,
      recalculatedEmployees: 0,
      processingAttempts: 0,
      startedAt: null,
      completedAt: null,
      lastAttemptAt: null,
      lastErrorSummary: null,
    },
    approval: null,
    notes: null,
    createdBy: null,
    updatedBy: null,
    createdAt: "2026-06-25T00:00:00.000Z",
    updatedAt: "2026-06-25T00:00:00.000Z",
    version: 0,
    ...overrides,
  };
}

test("1. Permission keys include exact backend payroll period and calculation permissions", () => {
  assert.equal(PERMISSIONS.PAYROLL_VIEW, "payroll.view");
  assert.equal(PERMISSIONS.PAYROLL_CREATE, "payroll.create");
  assert.equal(PERMISSIONS.PAYROLL_EDIT, "payroll.edit");
  assert.equal(PERMISSIONS.PAYROLL_APPROVE, "payroll.approve");
  assert.equal(PERMISSIONS.PAYROLL_CALCULATIONS_VIEW, "payroll.calculations.view");
  assert.equal(
    PERMISSIONS.PAYROLL_CALCULATIONS_CREATE,
    "payroll.calculations.create",
  );
});

test("2. PayrollPeriodFormSchema validates dates, month/year alignment, optional code, and create/update payloads", () => {
  const defaults = getPayrollPeriodFormDefaults(
    null,
    new Date("2026-07-10T00:00:00.000Z"),
  );
  assert.equal(defaults.month, 7);
  assert.equal(defaults.year, 2026);
  assert.equal(defaults.startDate, "2026-07-01");
  assert.equal(defaults.endDate, "2026-07-31");
  assert.equal(defaults.paymentDate, "2026-08-01");
  assert.equal(defaults.periodCode, "");

  // Blank periodCode omitted so backend auto-generates PR-YYYY-MM
  const createPayload = buildCreatePayrollPeriodPayload({
    ...defaults,
    periodName: " July 2026 Regular Payroll ",
    periodCode: "",
    notes: " Regular run ",
  });
  assert.deepEqual(createPayload, {
    periodName: "July 2026 Regular Payroll",
    startDate: "2026-07-01",
    endDate: "2026-07-31",
    paymentDate: "2026-08-01",
    month: 7,
    year: 2026,
    payrollFrequency: "MONTHLY",
    notes: "Regular run",
  });
  assert.equal("periodCode" in createPayload, false);

  // Payment date before endDate rejected
  assert.equal(
    PayrollPeriodFormSchema.safeParse({
      ...defaults,
      paymentDate: "2026-07-15",
    }).success,
    false,
  );

  // Month/year mismatch rejected
  assert.equal(
    PayrollPeriodFormSchema.safeParse({
      ...defaults,
      month: 8,
    }).success,
    false,
  );

  // DRAFT update payload omits immutable year/month/periodCode
  const editDefaults = getPayrollPeriodFormDefaults(makePeriod());
  const updatePayload = buildUpdatePayrollPeriodPayload({
    ...editDefaults,
    periodName: "July 2026 Adjusted",
    notes: "",
  });
  assert.deepEqual(updatePayload, {
    periodName: "July 2026 Adjusted",
    startDate: "2026-07-01",
    endDate: "2026-07-31",
    paymentDate: "2026-08-01",
    notes: "",
  });
});

test("3. Query normalizers and payrollPeriodService endpoints match backend contracts cleanly", async () => {
  assert.deepEqual(
    normalizePayrollPeriodsQueryParams({
      search: "  july ",
      year: 2026,
      status: "COMPLETED",
      sortBy: "startDate",
      sortOrder: "desc",
      page: 2,
      limit: 25,
    }),
    {
      page: 2,
      limit: 25,
      search: "july",
      year: 2026,
      status: "COMPLETED",
      sortBy: "startDate",
      sortOrder: "desc",
    },
  );

  assert.deepEqual(normalizePayrollFailuresQueryParams({ page: 0, limit: 250 }), {
    page: 1,
    limit: 100,
  });

  assert.deepEqual(
    normalizePayrollReviewRecordsQueryParams({
      search: " emp01 ",
      status: "CALCULATED",
      hasAnomalies: true,
      departmentId: "invalid-id",
      page: 1,
      limit: 20,
    }),
    {
      page: 1,
      limit: 20,
      search: "emp01",
      status: "CALCULATED",
      hasAnomalies: true,
    },
  );

  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body?: string }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method ?? "GET").toUpperCase();
    calls.push({
      url,
      method,
      body: typeof init?.body === "string" ? init.body : undefined,
    });
    return new Response(
      JSON.stringify({
        success: true,
        data: url.includes("periods?") || url.includes("failures") || url.includes("records?")
          ? []
          : { id: SAMPLE_PERIOD_ID },
        meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    await listPayrollPeriods({ year: 2026, status: "DRAFT", page: 1, limit: 10 });
    await getPayrollPeriodById(SAMPLE_PERIOD_ID);
    await createPayrollPeriod({
      periodName: "July 2026 Monthly Payroll",
      startDate: "2026-07-01",
      endDate: "2026-07-31",
      paymentDate: "2026-08-01",
      month: 7,
      year: 2026,
    });
    await updatePayrollPeriod(SAMPLE_PERIOD_ID, { periodName: "July Revised" });
    await processPayrollPeriod(SAMPLE_PERIOD_ID, { batchSize: 50 });
    await getPayrollProcessingStatus(SAMPLE_PERIOD_ID);
    await listPayrollProcessingFailures(SAMPLE_PERIOD_ID, { page: 1, limit: 10 });
    await updatePayrollPeriodStatus(SAMPLE_PERIOD_ID, { status: "COMPLETED" });
    await getPayrollReviewSummary(SAMPLE_PERIOD_ID);
    await listPayrollReviewRecords(SAMPLE_PERIOD_ID, {
      page: 1,
      limit: 10,
      hasAnomalies: true,
    });
    await getPayrollReviewRecordDetail(SAMPLE_PERIOD_ID, SAMPLE_RECORD_ID);
    await approvePayrollPeriod(SAMPLE_PERIOD_ID, {
      reason: "Verified all employee totals cleanly",
    });

    assert.equal(calls[0].method, "GET");
    assert.ok(calls[0].url.includes("/api/v1/payroll/periods?"));
    assert.ok(calls[1].url.endsWith(`/api/v1/payroll/periods/${SAMPLE_PERIOD_ID}`));
    assert.equal(calls[2].method, "POST");
    assert.ok(calls[2].url.endsWith("/api/v1/payroll/periods"));
    assert.equal(calls[3].method, "PATCH");
    assert.ok(calls[3].url.endsWith(`/api/v1/payroll/periods/${SAMPLE_PERIOD_ID}`));
    assert.equal(calls[4].method, "POST");
    assert.ok(calls[4].url.endsWith(`/api/v1/payroll/periods/${SAMPLE_PERIOD_ID}/process`));
    assert.ok(calls[5].url.endsWith(`/api/v1/payroll/periods/${SAMPLE_PERIOD_ID}/processing-status`));
    assert.ok(calls[6].url.includes(`/api/v1/payroll/periods/${SAMPLE_PERIOD_ID}/processing-failures?`));
    assert.equal(calls[7].method, "PATCH");
    assert.ok(calls[7].url.endsWith(`/api/v1/payroll/periods/${SAMPLE_PERIOD_ID}/status`));
    assert.ok(calls[8].url.endsWith(`/api/v1/payroll/periods/${SAMPLE_PERIOD_ID}/review-summary`));
    assert.ok(calls[9].url.includes(`/api/v1/payroll/periods/${SAMPLE_PERIOD_ID}/records?`));
    assert.ok(calls[10].url.endsWith(`/api/v1/payroll/periods/${SAMPLE_PERIOD_ID}/records/${SAMPLE_RECORD_ID}`));
    assert.equal(calls[11].method, "POST");
    assert.ok(calls[11].url.endsWith(`/api/v1/payroll/periods/${SAMPLE_PERIOD_ID}/approve`));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("4. Polling predicate runs only while drawer is open and processing is active, and query invalidation is targeted", async () => {
  assert.equal(
    shouldPollPayrollProcessingStatus(
      true,
      { processingStatus: "PROCESSING" },
      null,
      false,
    ),
    true,
  );
  assert.equal(
    shouldPollPayrollProcessingStatus(
      true,
      { processingStatus: "COMPLETED_WITH_ERRORS" },
      null,
      false,
    ),
    false,
  );
  assert.equal(
    shouldPollPayrollProcessingStatus(
      true,
      { processingStatus: "COMPLETED" },
      null,
      false,
    ),
    false,
  );
  assert.equal(
    shouldPollPayrollProcessingStatus(
      false,
      { processingStatus: "PROCESSING" },
      null,
      true,
    ),
    false,
  );

  const qc = new QueryClient();
  const otherId = "65f1a2b3c4d5e6f7a8b9c999";
  qc.setQueryData(payrollPeriodKeys.list({ page: 1 }), { data: [], meta: {} });
  qc.setQueryData(payrollPeriodKeys.detail(SAMPLE_PERIOD_ID), { id: SAMPLE_PERIOD_ID });
  qc.setQueryData(payrollPeriodKeys.detail(otherId), { id: otherId });
  qc.setQueryData(payrollPeriodKeys.processingStatus(SAMPLE_PERIOD_ID), {});
  qc.setQueryData(payrollPeriodKeys.processingStatus(otherId), {});

  await invalidatePayrollPeriodQueries(qc, SAMPLE_PERIOD_ID);
  assert.equal(qc.getQueryState(payrollPeriodKeys.list({ page: 1 }))?.isInvalidated, true);
  assert.equal(
    qc.getQueryState(payrollPeriodKeys.detail(SAMPLE_PERIOD_ID))?.isInvalidated,
    true,
  );
  assert.equal(
    qc.getQueryState(payrollPeriodKeys.processingStatus(SAMPLE_PERIOD_ID))?.isInvalidated,
    true,
  );
  assert.equal(qc.getQueryState(payrollPeriodKeys.detail(otherId))?.isInvalidated, false);
});

test("5. Approval & finalization schemas enforce anomaly acknowledgment reason and lifecycle safeguards", () => {
  assert.equal(
    ApprovePayrollPeriodSchema.safeParse({
      acknowledgeAnomalies: true,
      reason: "ok",
    }).success,
    false,
  );
  assert.equal(
    ApprovePayrollPeriodSchema.safeParse({
      acknowledgeAnomalies: true,
      reason: "Reviewed late attendance regularization",
    }).success,
    true,
  );
  assert.equal(
    UpdatePayrollPeriodStatusSchema.safeParse({
      status: "FINALIZED",
      acknowledgeAnomalies: true,
      reason: "no",
    }).success,
    false,
  );
  assert.equal(
    UpdatePayrollPeriodStatusSchema.safeParse({
      status: "FINALIZED",
      acknowledgeAnomalies: true,
      reason: "Approved with reviewed soft anomalies",
    }).success,
    true,
  );
});

test("6. Salary assignment cycle analyzer detects blocking periods, mid-period drafts, next open boundary, and 409 mapping", () => {
  const periods = [
    makePeriod({
      id: "p1",
      periodCode: "PR-2026-06",
      startDate: "2026-06-01",
      endDate: "2026-06-30",
      month: 6,
      status: "PROCESSING",
    }),
    makePeriod({
      id: "p2",
      periodCode: "PR-2026-07",
      startDate: "2026-07-01",
      endDate: "2026-07-31",
      month: 7,
      status: "DRAFT",
    }),
  ];

  const blocked = analyzePayrollPeriodsForAssignment(periods, "2026-06-15");
  assert.equal(blocked.latestBlockingPeriod?.periodCode, "PR-2026-06");
  assert.equal(blocked.blockingPeriodForSelectedDate?.periodCode, "PR-2026-06");
  assert.equal(blocked.nextOpenDraftPeriod?.periodCode, "PR-2026-07");
  assert.equal(blocked.suggestedCycleStartDate, "2026-07-01");

  const midDraft = analyzePayrollPeriodsForAssignment(periods, "2026-07-10");
  assert.equal(midDraft.blockingPeriodForSelectedDate, null);
  assert.equal(midDraft.isMidPeriodForCoveringDraft, true);
  assert.equal(midDraft.coveringPeriodForSelectedDate?.periodCode, "PR-2026-07");

  const validDraft = analyzePayrollPeriodsForAssignment(periods, "2026-07-01");
  assert.equal(validDraft.blockingPeriodForSelectedDate, null);
  assert.equal(validDraft.isMidPeriodForCoveringDraft, false);

  const err409 = new ApiError({
    status: 409,
    message:
      "Cannot revise salary effective 2026-06-01: payroll period 'PR-2026-06' is currently in 'PROCESSING' status. Assign the salary effective from the next open payroll cycle boundary.",
  });
  const mapped409 = mapAssignSalaryError(err409, "2026-01-01");
  assert.equal(mapped409.shouldToast, false);
  assert.ok(mapped409.fieldErrors.effectiveFrom?.includes("PR-2026-06"));
});

test("7. Payroll Periods UI wires permission gating, backend capability flags, and lifecycle confirmations cleanly", () => {
  const pageSrc = readSrc("src/app/(protected)/hr/payroll/page.tsx");
  const tabSrc = readSrc("src/features/hr/payroll/components/PayrollPeriodsTab.tsx");
  const detailSrc = readSrc(
    "src/features/hr/payroll/components/PayrollPeriodDetailModal.tsx",
  );
  const assignSrc = readSrc(
    "src/features/hr/salary/components/EmployeeSalaryAssignmentsTab.tsx",
  );

  assert.ok(pageSrc.includes("PayrollPeriodsTab"));
  assert.ok(pageSrc.includes("PERMISSIONS.PAYROLL_VIEW"));
  assert.ok(pageSrc.includes("PERMISSIONS.PAYROLL_APPROVE"));
  assert.ok(pageSrc.includes("PERMISSIONS.PAYROLL_CALCULATIONS_CREATE"));

  assert.ok(tabSrc.includes("<DataTable"));
  assert.ok(tabSrc.includes("PayrollPeriodFormModal"));
  assert.ok(tabSrc.includes("PayrollPeriodDetailModal"));

  assert.ok(detailSrc.includes("processingStatus?.canRetry"));
  assert.ok(detailSrc.includes("processingStatus?.canComplete"));
  assert.ok(detailSrc.includes("approvalEligibility.canApprove"));
  assert.ok(detailSrc.includes("blockingReasons"));
  assert.ok(detailSrc.includes("FINALIZED is permanent and irreversible"));

  assert.ok(assignSrc.includes("analyzePayrollPeriodsForAssignment"));
  assert.ok(assignSrc.includes("canViewPayrollPeriods"));
});
