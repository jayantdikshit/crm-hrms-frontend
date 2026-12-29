import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";
import ts from "typescript";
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
      if ((specifier.startsWith("./") || specifier.startsWith("../")) && !path.extname(specifier) && context.parentURL) {
        const parentDir = path.dirname(new URL(context.parentURL).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
        for (const ext of [".ts", ".tsx"]) {
          const candidate = path.resolve(parentDir, `${specifier}${ext}`);
          if (fs.existsSync(candidate)) {
            return nextResolve(pathToFileURL(candidate).href, context);
          }
        }
      }
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      if (url.endsWith(".tsx")) {
        const filePath = new URL(url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
        const source = fs.readFileSync(filePath, "utf8");
        const transpiled = ts.transpileModule(source, {
          fileName: filePath,
          compilerOptions: {
            module: ts.ModuleKind.ESNext,
            target: ts.ScriptTarget.ES2022,
            jsx: ts.JsxEmit.ReactJSX,
            esModuleInterop: true,
          },
        });
        return {
          format: "module",
          shortCircuit: true,
          source: transpiled.outputText,
        };
      }
      return nextLoad(url, context);
    },
  });
}

const { PERMISSIONS } = await import("../src/lib/permissions/permissions.ts");
const { ROUTE_PERMISSIONS } = await import(
  "../src/lib/permissions/routePermissions.ts"
);
const {
  LEAVE_REQUEST_STATUSES,
  LEAVE_REQUEST_STATUS_LABELS,
  buildApplyLeavePayload,
  getLeaveCalendarMonthDateRange,
  getLeaveTypeEligibilityHint,
  normalizeLeaveTransactionsQueryParams,
  RejectLeaveSchema,
  ApproveLeaveSchema,
  ProcessCarryForwardSchema,
  normalizePendingApprovalsQueryParams,
  AllocateBalanceFormSchema,
  AdjustBalanceFormSchema,
  ReconcileLeaveSchema,
  enumerateIsoDateRange,
  getReconcilableEligibleDates,
} = await import("../src/schemas/leave.schema.ts");

const {
  leaveKeys,
  getMyLeaveBalances,
  getMyLeaveTransactions,
  getEmployeeLeaveTransactions,
  getPendingLeaveApprovals,
  applyLeave,
  approveLeaveRequest,
  getMyLeaveRequests,
  listLeaveRequests,
  getLeaveRequestById,
  cancelLeaveRequest,
  getMyLeaveCalendar,
  allocateLeaveBalance,
  adjustLeaveBalance,
  processCarryForward,
  rejectLeaveRequest,
  reconcileLeaveCancellation,
  invalidateLeaveEssQueries,
  invalidateHolidayQueries,
  invalidateLeaveTypeQueries,
  leaveTypeKeys,
  getMyApplicableLeaveTypes,
} = await import("../src/features/hr/leaves/leavesService.ts");

const { ApiError } = await import("../src/lib/error/apiError.ts");

const LEAVE_TYPE_ID = "65b1c9e8d4a3e2f1a8b9c401";
const REQ_ID = "65b1c9e8d4a3e2f1a8b9c402";
const EMP_ID = "65b1c9e8d4a3e2f1a8b9c403";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("1. Leave schemas validate half-day, attachment-required, cross-year dates, status enum alignment, and eligibility hints", () => {
  // Status enum matches backend CANCELLATION_REQUESTED exactly
  assert.ok(LEAVE_REQUEST_STATUSES.includes("CANCELLATION_REQUESTED"));
  assert.equal(
    LEAVE_REQUEST_STATUS_LABELS.CANCELLATION_REQUESTED,
    "Cancellation Pending HR Review",
  );
  assert.equal(
    PERMISSIONS.LEAVE_BALANCES_VIEW_OWN_TRANSACTIONS,
    "leave_balances.view_own_transactions",
  );

  // Full calendar month ranges (fixes hardcoded -28 bug)
  assert.deepEqual(getLeaveCalendarMonthDateRange(2028, 2), {
    startDate: "2028-02-01",
    endDate: "2028-02-29",
  });
  assert.deepEqual(getLeaveCalendarMonthDateRange(2026, 3), {
    startDate: "2026-03-01",
    endDate: "2026-03-31",
  });

  // Half-day validation
  const halfDayPayload = buildApplyLeavePayload(
    {
      leaveTypeId: LEAVE_TYPE_ID,
      startDate: "2026-12-10",
      endDate: "2026-12-10",
      isHalfDay: true,
      halfDaySession: "FIRST_HALF",
      reason: "  Morning dental checkup  ",
    },
    { allowHalfDay: true, requiresAttachment: false, isActive: true, name: "Casual Leave" } as never,
  );
  assert.equal(halfDayPayload.isHalfDay, true);
  assert.equal(halfDayPayload.halfDaySession, "FIRST_HALF");

  // Disallow half-day when leave type prohibits it
  assert.throws(() =>
    buildApplyLeavePayload(
      {
        leaveTypeId: LEAVE_TYPE_ID,
        startDate: "2026-12-10",
        endDate: "2026-12-10",
        isHalfDay: true,
        halfDaySession: "FIRST_HALF",
        reason: "Half day request",
      },
      { allowHalfDay: false, requiresAttachment: false, isActive: true, name: "Maternity" } as never,
    ),
  );

  // Disallow missing halfDaySession
  assert.throws(() =>
    buildApplyLeavePayload({
      leaveTypeId: LEAVE_TYPE_ID,
      startDate: "2026-12-10",
      endDate: "2026-12-10",
      isHalfDay: true,
      halfDaySession: null,
      reason: "Half day without session",
    }),
  );

  // Attachment-required enforcement
  assert.throws(() =>
    buildApplyLeavePayload(
      {
        leaveTypeId: LEAVE_TYPE_ID,
        startDate: "2026-12-10",
        endDate: "2026-12-12",
        isHalfDay: false,
        reason: "Medical recovery leave",
        attachmentUrl: "",
      },
      { allowHalfDay: true, requiresAttachment: true, isActive: true, name: "Sick Leave" } as never,
    ),
  );

  const withAttachment = buildApplyLeavePayload(
    {
      leaveTypeId: LEAVE_TYPE_ID,
      startDate: "2026-12-28",
      endDate: "2027-01-03",
      isHalfDay: false,
      reason: "Year-end medical recovery",
      attachmentUrl: "https://storage.example.com/cert.pdf",
    },
    { allowHalfDay: true, requiresAttachment: true, isActive: true, name: "Sick Leave" } as never,
  );
  assert.equal(withAttachment.attachmentUrl, "https://storage.example.com/cert.pdf");
  assert.equal(withAttachment.endDate, "2027-01-03");

  // Employment-status & inactive leave-type hints
  assert.equal(
    getLeaveTypeEligibilityHint(
      { isActive: false, allowDuringNoticePeriod: true, applicableEmploymentStatuses: [] } as never,
      "active",
    ).eligible,
    false,
  );
  assert.equal(
    getLeaveTypeEligibilityHint(
      { isActive: true, allowDuringNoticePeriod: false, applicableEmploymentStatuses: [] } as never,
      "notice_period",
    ).eligible,
    false,
  );
  assert.equal(
    getLeaveTypeEligibilityHint(
      {
        isActive: true,
        allowDuringNoticePeriod: true,
        applicableEmploymentStatuses: ["active"],
      } as never,
      "probation",
    ).eligible,
    false,
  );

  assert.deepEqual(
    normalizeLeaveTransactionsQueryParams({
      year: 2026,
      transactionType: "COMP_OFF_CREDIT",
      page: 1,
      limit: 10,
    }),
    {
      year: 2026,
      transactionType: "COMP_OFF_CREDIT",
      page: 1,
      limit: 10,
    },
  );
});

test("2. Leaves ESS service covers balances, _id->id transactions, apply, detail ownership 403, insufficient balance, cross-year & Tier 3 cancellation", async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = init?.method || "GET";
    const body = typeof init?.body === "string" ? init.body : undefined;

    if (url.includes("/leaves/balances/me/transactions")) {
      return jsonResponse({
        success: true,
        data: [
          {
            _id: "tx-mongo-1",
            employeeId: EMP_ID,
            leaveTypeId: LEAVE_TYPE_ID,
            year: 2026,
            transactionType: "ALLOCATION",
            days: 12,
            previousAvailable: 0,
            newAvailable: 12,
            referenceId: null,
            actorId: EMP_ID,
            createdAt: "2026-01-01T00:00:00.000Z",
          },
        ],
        meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
      });
    }
    if (url.includes("/leaves/balances/me")) {
      return jsonResponse({
        success: true,
        data: [
          {
            id: "bal-1",
            employeeId: EMP_ID,
            leaveTypeId: LEAVE_TYPE_ID,
            year: 2026,
            allocatedDays: 12,
            carriedForwardDays: 2,
            creditedDays: 1,
            debitedDays: 0,
            pendingDays: 1.5,
            usedDays: 3,
            availableBalance: 10.5,
          },
        ],
      });
    }
    if (url.endsWith("/leaves/requests") && method === "POST") {
      if (body?.includes("insufficient")) {
        return jsonResponse(
          { success: false, message: "Insufficient leave balance for year 2026" },
          400,
        );
      }
      return jsonResponse({
        success: true,
        data: {
          id: REQ_ID,
          employeeId: EMP_ID,
          leaveTypeId: LEAVE_TYPE_ID,
          startDate: "2026-12-30",
          endDate: "2027-01-02",
          totalDays: 4,
          isHalfDay: false,
          halfDaySession: null,
          yearBreakdown: [
            { year: 2026, days: 2 },
            { year: 2027, days: 2 },
          ],
          status: "PENDING",
          approvalTimeline: [],
          appliedAt: "2026-12-01T10:00:00.000Z",
        },
      });
    }
    if (url.includes("/leaves/requests/me")) {
      return jsonResponse({
        success: true,
        data: [
          {
            id: REQ_ID,
            employeeId: EMP_ID,
            leaveTypeId: LEAVE_TYPE_ID,
            startDate: "2026-12-30",
            endDate: "2027-01-02",
            totalDays: 4,
            status: "CANCELLATION_REQUESTED",
            yearBreakdown: [
              { year: 2026, days: 2 },
              { year: 2027, days: 2 },
            ],
            approvalTimeline: [],
            appliedAt: "2026-12-01T10:00:00.000Z",
          },
        ],
        meta: { total: 1, page: 1, limit: 15, totalPages: 1 },
      });
    }
    if (url.endsWith("/leaves/requests/other-emp-req")) {
      return jsonResponse(
        { success: false, message: "Insufficient permission to view this leave request" },
        403,
      );
    }
    if (url.endsWith(`/leaves/requests/${REQ_ID}`) && method === "GET") {
      return jsonResponse({
        success: true,
        data: {
          id: REQ_ID,
          employeeId: EMP_ID,
          leaveTypeId: LEAVE_TYPE_ID,
          startDate: "2026-12-30",
          endDate: "2027-01-02",
          totalDays: 4,
          yearBreakdown: [
            { year: 2026, days: 2 },
            { year: 2027, days: 2 },
          ],
          status: "APPROVED",
          approvalTimeline: [],
          appliedAt: "2026-12-01T10:00:00.000Z",
        },
      });
    }
    if (url.endsWith(`/leaves/requests/${REQ_ID}/cancel`) && method === "PATCH") {
      return jsonResponse({
        success: true,
        data: {
          id: REQ_ID,
          status: "CANCELLATION_REQUESTED",
          cancellationReason: "Reported to work after all",
        },
      });
    }
    if (url.includes("/leaves/calendar/me")) {
      return jsonResponse({
        success: true,
        data: { employeeId: EMP_ID, startDate: "2026-12-01", endDate: "2026-12-31", leaves: [], holidays: [] },
      });
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  try {
    const balances = await getMyLeaveBalances(2026);
    assert.equal(balances[0].carriedForwardDays, 2);
    assert.equal(balances[0].availableBalance, 10.5);

    const txs = await getMyLeaveTransactions({ year: 2026, page: 1, limit: 10 });
    assert.equal(txs.data[0].id, "tx-mongo-1");

    const applied = await applyLeave({
      leaveTypeId: LEAVE_TYPE_ID,
      startDate: "2026-12-30",
      endDate: "2027-01-02",
      reason: "New year family travel",
    });
    assert.equal(applied.yearBreakdown.length, 2);

    await assert.rejects(
      () =>
        applyLeave({
          leaveTypeId: LEAVE_TYPE_ID,
          startDate: "2026-12-15",
          endDate: "2026-12-20",
          reason: "Exceeds available balance (insufficient)",
        }),
      (err: unknown) => err instanceof ApiError && err.status === 400,
    );

    const myReqs = await getMyLeaveRequests({ page: 1, limit: 15 });
    assert.equal(myReqs.data[0].status, "CANCELLATION_REQUESTED");

    const ownDetail = await getLeaveRequestById(REQ_ID);
    assert.equal(ownDetail.id, REQ_ID);

    await assert.rejects(
      () => getLeaveRequestById("other-emp-req"),
      (err: unknown) => err instanceof ApiError && err.status === 403,
    );

    const cancelled = await cancelLeaveRequest(REQ_ID, "Reported to work after all");
    assert.equal(cancelled.status, "CANCELLATION_REQUESTED");

    const cal = await getMyLeaveCalendar({ startDate: "2026-12-01", endDate: "2026-12-31" });
    assert.deepEqual(cal.leaves, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("3. Leaves query keys isolate by user, invalidate cleanly, and UI avoids prompt() & separates ESS vs HR", async () => {
  assert.notDeepEqual(
    leaveKeys.myBalances("user-a", 2026),
    leaveKeys.myBalances("user-b", 2026),
  );
  assert.notDeepEqual(
    leaveKeys.myRequests("user-a", {}),
    leaveKeys.myRequests("user-b", {}),
  );

  const qc = new QueryClient();
  qc.setQueryData(leaveKeys.requestDetail(REQ_ID), { id: REQ_ID });
  qc.setQueryData(["my-leave-transactions"], { data: [], meta: {} });
  await invalidateLeaveEssQueries(qc, { requestId: REQ_ID });
  assert.equal(qc.getQueryState(leaveKeys.requestDetail(REQ_ID))?.isInvalidated, true);
  assert.equal(qc.getQueryState(["my-leave-transactions"])?.isInvalidated, true);

  const leavesPageSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  const leavesTypesSrc = readSrc("src/features/hr/leaves/types.ts");
  assert.equal(leavesTypesSrc.includes("CANCELLATION_PENDING"), false);
  assert.ok(leavesPageSrc.includes("LeaveRequestDetailModal"));
  assert.ok(leavesPageSrc.includes("CancelLeaveModal"));
  assert.ok(leavesPageSrc.includes("getMyLeaveTransactions"));
  assert.equal(leavesPageSrc.includes("handleCancel"), false);
  // Preserves isolated ESS Comp-Off tab vs HR Comp-Off tab on /hr/leaves
  assert.ok(leavesPageSrc.includes("EmployeeCompOffSection"));
  assert.ok(leavesPageSrc.includes("CompOffTabSection"));
});

test("4. Batch 4 schemas, reconciliation API client, AbortSignal forwarding, and dialog wiring", async () => {
  const empId = "65f1a2b3c4d5e6f7a8b9c0d1";
  const ltId = "65f1a2b3c4d5e6f7a8b9c0d2";

  // Schemas: RejectLeaveSchema, AllocateBalanceFormSchema (with isProRata), AdjustBalanceFormSchema, ReconcileLeaveSchema
  assert.throws(() => RejectLeaveSchema.parse({ reason: "no" }));
  assert.equal(RejectLeaveSchema.parse({ reason: "Coverage gap on team" }).reason, "Coverage gap on team");

  const alloc = AllocateBalanceFormSchema.parse({
    employeeId: empId,
    leaveTypeId: ltId,
    year: "2026",
    days: "6.5",
    carriedForwardDays: "0",
    isProRata: true,
    remarks: "Joined in July",
  });
  assert.equal(alloc.isProRata, true);
  assert.equal(alloc.days, 6.5);

  const adj = AdjustBalanceFormSchema.parse({
    employeeId: empId,
    leaveTypeId: ltId,
    year: 2026,
    adjustmentType: "CREDIT",
    days: 2,
    reason: "Manual correction approved by HR",
  });
  assert.equal(adj.adjustmentType, "CREDIT");

  assert.throws(() =>
    ReconcileLeaveSchema.parse({
      action: "APPROVE",
      remarks: "no",
      actualAttendanceDetails: "Present on Dec 1",
    }),
  );
  const partialReconcile = ReconcileLeaveSchema.parse({
    action: "APPROVE",
    remarks: "Partial cancellation verified",
    actualAttendanceDetails: "Biometric punch verified on Dec 1 only",
    refundedDays: 1,
    datesWorked: ["2026-12-01"],
  });
  assert.equal(partialReconcile.refundedDays, 1);
  assert.deepEqual(partialReconcile.datesWorked, ["2026-12-01"]);

  assert.deepEqual(enumerateIsoDateRange("2026-12-01", "2026-12-03"), [
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
  ]);

  // API client: reconcileLeaveCancellation, allocateLeaveBalance (isProRata), rejectLeaveRequest, and AbortSignal
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body?: Record<string, unknown>; hasSignal: boolean }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method || "GET").toUpperCase();
    const body =
      typeof init?.body === "string"
        ? (JSON.parse(init.body) as Record<string, unknown>)
        : undefined;
    calls.push({ url, method, body, hasSignal: Boolean(init?.signal) });
    return new Response(
      JSON.stringify({ success: true, data: { id: REQ_ID, status: "CANCELLED" } }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    const ac = new AbortController();
    await getMyLeaveRequests({ page: 1, limit: 10 }, { signal: ac.signal });
    await getMyLeaveBalances(2026, { signal: ac.signal });
    await reconcileLeaveCancellation(REQ_ID, {
      action: "APPROVE",
      remarks: "Attendance verified",
      actualAttendanceDetails: "Swiped in at 09:30",
      refundedDays: 1,
      datesWorked: ["2026-12-01"],
    });
    await allocateLeaveBalance({
      employeeId: empId,
      leaveTypeId: ltId,
      year: 2026,
      days: 6,
      isProRata: true,
    });
    await adjustLeaveBalance({
      employeeId: empId,
      leaveTypeId: ltId,
      year: 2026,
      adjustmentType: "DEBIT",
      days: 1,
      reason: "Reversed duplicate grant",
    });
    await rejectLeaveRequest(REQ_ID, "Insufficient coverage on shift");

    assert.equal(calls[0].hasSignal, true);
    assert.equal(calls[1].hasSignal, true);
    assert.equal(calls[2].method, "PATCH");
    assert.ok(calls[2].url.includes(`/leaves/requests/${REQ_ID}/reconcile`));
    assert.equal(calls[2].body?.refundedDays, 1);
    assert.deepEqual(calls[2].body?.datesWorked, ["2026-12-01"]);
    assert.equal(calls[3].method, "POST");
    assert.equal(calls[3].body?.isProRata, true);
    assert.equal(calls[5].method, "PATCH");
    assert.ok(calls[5].url.includes(`/leaves/requests/${REQ_ID}/reject`));
  } finally {
    globalThis.fetch = originalFetch;
  }

  // UI wiring, RBAC alignment, and removal of browser prompt()/confirm() for HR actions
  const leavesPageSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  const cockpitSrc = readSrc("src/features/dashboard/components/EmployeeSelfServiceCockpit.tsx");
  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");
  const leavesRule = ROUTE_PERMISSIONS.find((r) => r.prefix === "/hr/leaves");

  assert.equal(leavesPageSrc.includes("prompt("), false);
  assert.equal(cockpitSrc.includes("prompt("), false);
  assert.ok(leavesPageSrc.includes("RejectLeaveModal"));
  assert.ok(leavesPageSrc.includes("ReconcileLeaveCancellationModal"));
  assert.ok(leavesPageSrc.includes("CarryForwardModal"));
  assert.ok(leavesPageSrc.includes("BalanceOperationsSection"));
  assert.equal(cockpitSrc.includes("RejectLeaveModal"), false);
  assert.equal(cockpitSrc.includes("ApproveLeaveModal"), false);
  assert.equal(cockpitSrc.includes("getPendingLeaveApprovals"), false);

  assert.ok(leavesRule?.anyOf?.includes("leaves.approve"));
  assert.ok(leavesRule?.anyOf?.includes("leaves.edit"));
  assert.ok(leavesRule?.anyOf?.includes("leave_requests.edit"));
  assert.ok(leavesRule?.anyOf?.includes("leave_balances.allocate"));
  assert.ok(leavesRule?.anyOf?.includes("leave_balances.carry_forward"));
  assert.ok(leavesRule?.anyOf?.includes("comp_off.view_own"));
  assert.ok(leavesRule?.anyOf?.includes("comp_off.claim"));
  assert.ok(sidebarSrc.includes('"leaves.approve"'));
  assert.ok(sidebarSrc.includes('"leave_requests.edit"'));
});

test("5. HR/ESS leave integration additions: Approve, CarryForward, Employee Ledger, Pending filters, Calendar org filters, and Dashboard invalidation", async () => {
  // Schemas
  assert.equal(ApproveLeaveSchema.parse({ remarks: "  Approved cleanly  " }).remarks, "Approved cleanly");
  assert.throws(() => AdjustBalanceFormSchema.parse({
    employeeId: EMP_ID,
    leaveTypeId: LEAVE_TYPE_ID,
    year: 2026,
    adjustmentType: "CREDIT",
    days: 91,
    reason: "Exceeds backend 90-day adjustment max",
  }));
  assert.throws(() => ProcessCarryForwardSchema.parse({ fromYear: 2026, toYear: 2026 }));
  const cfPayload = ProcessCarryForwardSchema.parse({
    fromYear: 2026,
    toYear: 2027,
    leaveTypeId: LEAVE_TYPE_ID,
    employeeId: EMP_ID,
  });
  assert.equal(cfPayload.employeeId, EMP_ID);
  assert.equal(
    ReconcileLeaveSchema.parse({
      action: "APPROVE",
      remarks: "Payroll log flagged",
      actualAttendanceDetails: "Verified biometric punch log",
      isPayrollProcessed: true,
    }).isPayrollProcessed,
    true,
  );
  assert.deepEqual(
    normalizePendingApprovalsQueryParams({
      employeeId: EMP_ID,
      leaveTypeId: LEAVE_TYPE_ID,
      year: 2026,
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      page: 2,
      limit: 15,
    }),
    {
      employeeId: EMP_ID,
      leaveTypeId: LEAVE_TYPE_ID,
      year: 2026,
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      page: 2,
      limit: 15,
    },
  );

  // Mocked HTTP API contracts
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body?: Record<string, unknown> }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method || "GET").toUpperCase();
    const body =
      typeof init?.body === "string"
        ? (JSON.parse(init.body) as Record<string, unknown>)
        : undefined;
    calls.push({ url, method, body });
    const isList = url.includes("/transactions") || url.includes("/approvals/pending");
    return jsonResponse({
      success: true,
      data: isList ? [] : { id: REQ_ID, status: "APPROVED" },
      meta: { page: 1, limit: 10, total: 0, totalPages: 0 },
    });
  }) as typeof fetch;

  try {
    await getEmployeeLeaveTransactions(EMP_ID, { year: 2026, transactionType: "APPROVAL_DEBIT" });
    await getPendingLeaveApprovals({ employeeId: EMP_ID, year: 2026, startDate: "2026-12-01", endDate: "2026-12-31" });
    await approveLeaveRequest(REQ_ID, "Approved for year-end travel");
    await processCarryForward({ fromYear: 2026, toYear: 2027, employeeId: EMP_ID });
    await reconcileLeaveCancellation(REQ_ID, {
      action: "APPROVE",
      remarks: "Flagged payroll processed",
      actualAttendanceDetails: "Biometric verified",
      refundedDays: 0,
      isPayrollProcessed: true,
    });

    assert.ok(calls[0].url.includes(`/leaves/balances/employees/${EMP_ID}/transactions?`));
    assert.ok(calls[1].url.includes(`/leaves/requests/approvals/pending?`) && calls[1].url.includes(`employeeId=${EMP_ID}`));
    assert.equal(calls[2].method, "PATCH");
    assert.ok(calls[2].url.includes(`/leaves/requests/${REQ_ID}/approve`));
    assert.equal(calls[2].body?.remarks, "Approved for year-end travel");
    assert.equal(calls[3].method, "POST");
    assert.ok(calls[3].url.endsWith("/leaves/balances/carry-forward"));
    assert.equal(calls[3].body?.employeeId, EMP_ID);
    assert.equal(calls[4].body?.isPayrollProcessed, true);
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Query invalidations propagate to dashboards and leave calendar
  const qc = new QueryClient();
  qc.setQueryData(["employee-dashboard", "u1"], { leave: null });
  qc.setQueryData(["hr-dashboard", "u1"], { leaveOverview: null });
  qc.setQueryData(["leave-calendar", "u1"], { leaves: [], holidays: [] });
  await invalidateLeaveEssQueries(qc);
  assert.equal(qc.getQueryState(["employee-dashboard", "u1"])?.isInvalidated, true);
  assert.equal(qc.getQueryState(["hr-dashboard", "u1"])?.isInvalidated, true);
  await invalidateHolidayQueries(qc);
  assert.equal(qc.getQueryState(["leave-calendar", "u1"])?.isInvalidated, true);

  // Structural verification of new modals, permission gating, and Holidays access
  const leavesPageSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  const holidaysPageSrc = readSrc("src/app/(protected)/hr/holidays/page.tsx");
  const applyModalSrc = readSrc("src/features/hr/leaves/components/ApplyLeaveModal.tsx");
  const approveModalSrc = readSrc("src/features/hr/leaves/components/ApproveLeaveModal.tsx");
  const empLedgerSrc = readSrc("src/features/hr/leaves/components/EmployeeLeaveTransactionsSection.tsx");

  assert.ok(leavesPageSrc.includes("ApproveLeaveModal"));
  assert.ok(leavesPageSrc.includes("ApplyLeaveModal"));
  assert.ok(leavesPageSrc.includes("EmployeeLeaveTransactionsSection"));
  assert.ok(leavesPageSrc.includes("calBranchId"));
  assert.ok(leavesPageSrc.includes("calDepartmentId"));
  assert.ok(leavesPageSrc.includes("tab === \"calendar\" && canViewCal"));
  assert.ok(holidaysPageSrc.includes("if (!canView && !canCreate && !canEdit && !canDelete)"));
  assert.ok(holidaysPageSrc.includes("getRowId={(row) => row.id}"));
  assert.ok(applyModalSrc.includes("zodResolver(ApplyLeaveFormSchema)"));
  assert.ok(approveModalSrc.includes("ApproveLeaveSchema"));
  assert.ok(empLedgerSrc.includes("getEmployeeLeaveTransactions"));
});

test("6. ESS Apply Leave loads applicable leave types from /leaves/types/me without leave_types.view warning", async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    calls.push(url);
    return jsonResponse({
      success: true,
      data: [
        {
          id: LEAVE_TYPE_ID,
          name: "Casual Leave",
          code: "CL",
          isPaid: true,
          allowHalfDay: true,
          allowNegativeBalance: false,
          allowDuringNoticePeriod: false,
          deductWeekends: false,
          deductHolidays: false,
          maxConsecutiveDays: 5,
          requiresAttachment: false,
          isActive: true,
        },
      ],
    });
  }) as typeof fetch;

  try {
    const items = await getMyApplicableLeaveTypes();
    assert.equal(calls.length, 1);
    assert.ok(calls[0].endsWith("/leaves/types/me"));
    assert.equal(items.length, 1);
    assert.equal(items[0].code, "CL");
    assert.deepEqual(
      getLeaveTypeEligibilityHint(items[0], "notice_period"),
      { eligible: false, reason: "Not permitted during notice period" },
    );
    const payload = buildApplyLeavePayload(
      {
        leaveTypeId: items[0].id,
        startDate: "2026-08-10",
        endDate: "2026-08-10",
        isHalfDay: false,
        reason: "Personal work",
      },
      items[0],
    );
    assert.equal(payload.leaveTypeId, LEAVE_TYPE_ID);
  } finally {
    globalThis.fetch = originalFetch;
  }

  const qc = new QueryClient();
  qc.setQueryData(leaveTypeKeys.myApplicable("u1"), []);
  await invalidateLeaveTypeQueries(qc);
  assert.equal(
    qc.getQueryState(leaveTypeKeys.myApplicable("u1"))?.isInvalidated,
    true,
  );

  const leavesPageSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  const applyModalSrc = readSrc(
    "src/features/hr/leaves/components/ApplyLeaveModal.tsx",
  );
  assert.ok(leavesPageSrc.includes("getMyApplicableLeaveTypes"));
  assert.ok(leavesPageSrc.includes("leaveTypeKeys.myApplicable(user?.id)"));
  assert.ok(leavesPageSrc.includes("resolveBalanceLeaveTypeName("));
  assert.ok(leavesPageSrc.includes("applyTypeMap[leaveTypeId]?.name"));
  assert.ok(!leavesPageSrc.includes('<Badge variant="outline">{lt?.code || "LT"}</Badge>'));
  assert.ok(!applyModalSrc.includes("leave_types.view"));
  assert.ok(applyModalSrc.includes("Loading applicable leave types..."));
  assert.ok(
    applyModalSrc.includes(
      "No active leave types are currently applicable to your profile.",
    ),
  );
  assert.ok(applyModalSrc.includes("Retry"));
});

test("7. Batch 2: listLeaveRequests sends explicit scope=team/org for Manager vs HR and modals disable close during submit", async () => {
  const originalFetch = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    urls.push(String(input));
    return new Response(
      JSON.stringify({
        success: true,
        data: [],
        meta: { page: 1, limit: 15, total: 0, totalPages: 0 },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    await listLeaveRequests({ scope: "team", page: 1, limit: 15 });
    await listLeaveRequests({ scope: "org", page: 1, limit: 15 });
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.ok(urls[0].includes("scope=team"));
  assert.ok(urls[1].includes("scope=org"));

  const leavesPageSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  assert.ok(leavesPageSrc.includes("scope: orgReqScope"));
  assert.ok(leavesPageSrc.includes("Team Leave Requests"));

  for (const modalPath of [
    "src/features/hr/leaves/components/ApplyLeaveModal.tsx",
    "src/features/hr/leaves/components/ApproveLeaveModal.tsx",
    "src/features/hr/leaves/components/RejectLeaveModal.tsx",
    "src/features/hr/leaves/components/CancelLeaveModal.tsx",
    "src/features/hr/leaves/components/ReconcileLeaveCancellationModal.tsx",
    "src/features/hr/leaves/components/CarryForwardModal.tsx",
  ]) {
    const src = readSrc(modalPath);
    assert.ok(
      src.includes("disableClose={"),
      `Expected disableClose guard in ${modalPath}`,
    );
  }
});

test("8. Phase 3: HR balance allocation & adjustment schemas, payloads, invalidation & ESS balance isolation", async () => {
  const validAlloc = AllocateBalanceFormSchema.parse({
    employeeId: EMP_ID,
    leaveTypeId: LEAVE_TYPE_ID,
    year: "2026",
    days: "12",
    carriedForwardDays: "0",
    isProRata: false,
    remarks: "Initial grant",
  });
  assert.equal(validAlloc.year, 2026);
  assert.equal(validAlloc.days, 12);
  assert.equal(validAlloc.carriedForwardDays, 0);
  assert.equal(validAlloc.isProRata, false);

  // Zero and negative allocation days rejected by schema (Loss of Pay 0d cannot be pre-allocated)
  assert.throws(() =>
    AllocateBalanceFormSchema.parse({
      employeeId: EMP_ID,
      leaveTypeId: LEAVE_TYPE_ID,
      year: 2026,
      days: 0,
      carriedForwardDays: 0,
      isProRata: false,
    }),
  );
  assert.throws(() =>
    AllocateBalanceFormSchema.parse({
      employeeId: EMP_ID,
      leaveTypeId: LEAVE_TYPE_ID,
      year: 2026,
      days: -2,
      carriedForwardDays: 0,
      isProRata: false,
    }),
  );

  // Adjustment schema enforces 0.5..90 days and >=5 char reason
  assert.throws(() =>
    AdjustBalanceFormSchema.parse({
      employeeId: EMP_ID,
      leaveTypeId: LEAVE_TYPE_ID,
      year: 2026,
      adjustmentType: "CREDIT",
      days: 95,
      reason: "Too large credit",
    }),
  );
  assert.throws(() =>
    AdjustBalanceFormSchema.parse({
      employeeId: EMP_ID,
      leaveTypeId: LEAVE_TYPE_ID,
      year: 2026,
      adjustmentType: "DEBIT",
      days: 1,
      reason: "abc",
    }),
  );

  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body?: Record<string, unknown> }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || "GET";
    const body =
      typeof init?.body === "string"
        ? (JSON.parse(init.body) as Record<string, unknown>)
        : undefined;
    calls.push({ url, method, body });

    if (url.endsWith("/leaves/balances/allocate")) {
      return jsonResponse({
        success: true,
        data: [
          {
            id: "bal-1",
            employeeId: EMP_ID,
            leaveTypeId: LEAVE_TYPE_ID,
            year: 2026,
            allocatedDays: 12,
            carriedForwardDays: 0,
            creditedDays: 0,
            debitedDays: 0,
            pendingDays: 0,
            usedDays: 0,
            availableBalance: 12,
          },
        ],
      });
    }
    return jsonResponse({
      success: true,
      data: {
        id: "bal-1",
        employeeId: EMP_ID,
        leaveTypeId: LEAVE_TYPE_ID,
        year: 2026,
        allocatedDays: 12,
        carriedForwardDays: 0,
        creditedDays: 2.5,
        debitedDays: 0,
        pendingDays: 0,
        usedDays: 0,
        availableBalance: 14.5,
      },
    });
  }) as typeof fetch;

  try {
    const allocResult = await allocateLeaveBalance({
      employeeId: EMP_ID,
      leaveTypeId: LEAVE_TYPE_ID,
      year: 2026,
      days: 12,
      carriedForwardDays: 0,
      isProRata: false,
    });
    assert.equal(allocResult[0].availableBalance, 12);
    // Preserves 0 carriedForwardDays, omits false isProRata cleanly
    assert.equal(calls[0].body?.carriedForwardDays, 0);
    assert.equal("isProRata" in (calls[0].body ?? {}), false);

    const adjResult = await adjustLeaveBalance({
      employeeId: EMP_ID,
      leaveTypeId: LEAVE_TYPE_ID,
      year: 2026,
      adjustmentType: "CREDIT",
      days: 2.5,
      reason: "Overtime compensation grant",
    });
    assert.equal(adjResult.availableBalance, 14.5);
    assert.equal(calls[1].body?.adjustmentType, "CREDIT");
    assert.equal(calls[1].body?.days, 2.5);
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Verify ESS & HR balance/transaction queries invalidate together after allocation/adjustment
  const qc = new QueryClient();
  qc.setQueryData(leaveKeys.myBalances("u1", 2026), []);
  qc.setQueryData(["emp-leave-balances", "hr1", EMP_ID, 2026], []);
  qc.setQueryData(["emp-leave-transactions", "hr1", EMP_ID, {}], { data: [] });
  await invalidateLeaveEssQueries(qc);
  assert.equal(qc.getQueryState(leaveKeys.myBalances("u1", 2026))?.isInvalidated, true);
  assert.equal(qc.getQueryState(["emp-leave-balances", "hr1", EMP_ID, 2026])?.isInvalidated, true);
  assert.equal(qc.getQueryState(["emp-leave-transactions", "hr1", EMP_ID, {}])?.isInvalidated, true);

  const balOpsSrc = readSrc("src/features/hr/leaves/components/BalanceOperationsSection.tsx");
  assert.ok(balOpsSrc.includes("submitLockRef"));
  assert.ok(balOpsSrc.includes("invalidateLeaveEssQueries"));
});

test("9. Phase 3 fixes: HR Balance Inspector permission gating & Allocation dropdown excludes inactive/0-day Leave Types", async () => {
  const {
    evaluateHrBalanceInspectorPermissions,
    evaluateLeavesPortalScope,
  } = await import("../src/lib/workspace/workspaceState.ts");
  const { filterAllocatableLeaveTypes } = await import(
    "../src/features/hr/leaves/components/BalanceOperationsSection.tsx"
  );

  const checkPerms = (
    workspace: "hr" | "manager" | "ess",
    granted: string[],
    opts?: { canHr?: boolean; canMgr?: boolean },
  ) => {
    const scope = evaluateLeavesPortalScope({
      isSuperAdmin: false,
      effectiveWorkspace: workspace,
      canAccessHrWorkspace: opts?.canHr ?? workspace === "hr",
      canAccessManagerWorkspace: opts?.canMgr ?? workspace === "manager",
    });
    const set = new Set(granted);
    return {
      scope,
      ...evaluateHrBalanceInspectorPermissions({
        teamReviewScoped: scope.teamReviewScoped,
        hrAdminScoped: scope.hrAdminScoped,
        hasAnyPermission: (...perms) => perms.some((p) => set.has(p)),
      }),
    };
  };

  // 1) HR with leave_balances.allocate only -> can inspect balances & ledger
  const hrAlloc = checkPerms("hr", [PERMISSIONS.LEAVE_BALANCES_ALLOCATE]);
  assert.equal(hrAlloc.canViewEmpBal, true);
  assert.equal(hrAlloc.canViewEmpTx, true);

  // 2) HR with leave_balances.adjust only -> can inspect balances & ledger
  const hrAdj = checkPerms("hr", [PERMISSIONS.LEAVE_BALANCES_ADJUST]);
  assert.equal(hrAdj.canViewEmpBal, true);
  assert.equal(hrAdj.canViewEmpTx, true);

  // 3) Read-only HR (leaves.view or leave_requests.view or leave_balances.view_team) -> can inspect
  const hrRo = checkPerms("hr", [PERMISSIONS.LEAVES_VIEW]);
  assert.equal(hrRo.canViewEmpBal, true);
  assert.equal(hrRo.canViewEmpTx, true);
  const hrReqView = checkPerms("hr", [PERMISSIONS.LEAVE_REQUESTS_VIEW]);
  assert.equal(hrReqView.canViewEmpBal, true);
  assert.equal(hrReqView.canViewEmpTx, true);

  // 4) HR with view_team_transactions only -> ledger permitted, balance card hidden
  const hrTxOnly = checkPerms("hr", [PERMISSIONS.LEAVE_BALANCES_VIEW_TEAM_TRANSACTIONS]);
  assert.equal(hrTxOnly.canViewEmpBal, false);
  assert.equal(hrTxOnly.canViewEmpTx, true);

  // 5) Manager workspace never inherits HR org-wide balance permissions (stays direct-report scoped via view_team only)
  const mgrWithTeam = checkPerms("manager", [PERMISSIONS.LEAVE_BALANCES_VIEW_TEAM]);
  assert.equal(mgrWithTeam.scope.hrAdminScoped, false);
  assert.equal(mgrWithTeam.canViewEmpBal, true);
  assert.equal(mgrWithTeam.canViewEmpTx, true);

  const mgrWithoutTeamBal = checkPerms("manager", [
    PERMISSIONS.LEAVE_BALANCES_ALLOCATE,
    PERMISSIONS.LEAVES_VIEW,
    PERMISSIONS.LEAVE_REQUESTS_VIEW_TEAM,
  ], { canHr: true, canMgr: true });
  assert.equal(mgrWithoutTeamBal.scope.hrAdminScoped, false);
  assert.equal(mgrWithoutTeamBal.canViewEmpBal, false);
  assert.equal(mgrWithoutTeamBal.canViewEmpTx, false);

  // 6) ESS employee cannot inspect other employees' balances or ledger
  const emp = checkPerms("ess", [
    PERMISSIONS.LEAVE_BALANCES_VIEW_OWN,
    PERMISSIONS.LEAVE_BALANCES_VIEW_OWN_TRANSACTIONS,
    PERMISSIONS.LEAVE_BALANCES_ALLOCATE,
  ], { canHr: true, canMgr: true });
  assert.equal(emp.scope.teamReviewScoped, false);
  assert.equal(emp.canViewEmpBal, false);
  assert.equal(emp.canViewEmpTx, false);

  // 7) Allocation dropdown filtering keeps active positive types and excludes inactive & 0-day LOP
  const filtered = filterAllocatableLeaveTypes([
    {
      id: "lt-cl",
      name: "Casual Leave",
      code: "CL",
      isPaid: true,
      annualAllocation: 12,
      allowHalfDay: true,
      allowNegativeBalance: false,
      allowDuringNoticePeriod: false,
      applicableEmploymentStatuses: ["active"],
      deductWeekends: false,
      deductHolidays: false,
      maxConsecutiveDays: null,
      requiresAttachment: false,
      isCarryForwardEnabled: false,
      maxCarryForwardDays: 0,
      isActive: true,
    },
    {
      id: "lt-inact",
      name: "Old Leave",
      code: "OLD",
      isPaid: true,
      annualAllocation: 10,
      allowHalfDay: true,
      allowNegativeBalance: false,
      allowDuringNoticePeriod: false,
      applicableEmploymentStatuses: ["active"],
      deductWeekends: false,
      deductHolidays: false,
      maxConsecutiveDays: null,
      requiresAttachment: false,
      isCarryForwardEnabled: false,
      maxCarryForwardDays: 0,
      isActive: false,
    },
    {
      id: "lt-lop",
      name: "Loss of Pay",
      code: "LOP",
      isPaid: false,
      annualAllocation: 0,
      allowHalfDay: true,
      allowNegativeBalance: true,
      allowDuringNoticePeriod: true,
      applicableEmploymentStatuses: ["active"],
      deductWeekends: false,
      deductHolidays: false,
      maxConsecutiveDays: null,
      requiresAttachment: false,
      isCarryForwardEnabled: false,
      maxCarryForwardDays: 0,
      isActive: true,
    },
  ]);
  assert.deepEqual(
    filtered.map((t) => t.code),
    ["CL"],
  );

  // 8) BalanceOperationsSection keeps AdjustCard global & displays zero-allocation explanation
  const balOpsSrc = readSrc("src/features/hr/leaves/components/BalanceOperationsSection.tsx");
  const hrLeavesSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  assert.ok(balOpsSrc.includes("allocatableLeaveTypes.map"));
  assert.ok(balOpsSrc.includes("Unpaid or zero-allocation Leave Types do not require normal leave balance allocation."));
  assert.ok(balOpsSrc.includes("leaveTypes.map((lt) =>"));
  assert.ok(hrLeavesSrc.includes("evaluateHrBalanceInspectorPermissions"));
  assert.ok(hrLeavesSrc.includes("canViewEmpBal || canViewEmpTx"));
});

test("10. Phase 4: excludedDates API response compatibility and Partial refund date exclusion in ReconcileLeaveCancellationModal", async () => {
  // 1) Request containing excludedDates filters holidays & weekly offs out of selectable worked dates
  assert.deepEqual(
    getReconcilableEligibleDates({
      startDate: "2027-02-02",
      endDate: "2027-02-08",
      excludedDates: ["2027-02-03", "2027-02-04", "2027-02-07"],
    }),
    ["2027-02-02", "2027-02-05", "2027-02-06", "2027-02-08"],
  );

  // 2) Request without excludedDates or with empty excludedDates returns full range cleanly
  assert.deepEqual(
    getReconcilableEligibleDates({
      startDate: "2027-02-10",
      endDate: "2027-02-12",
      excludedDates: [],
    }),
    ["2027-02-10", "2027-02-11", "2027-02-12"],
  );
  assert.deepEqual(
    getReconcilableEligibleDates({
      startDate: "2027-02-10",
      endDate: "2027-02-12",
    }),
    ["2027-02-10", "2027-02-11", "2027-02-12"],
  );

  // 3) Reconcile payload schema works cleanly alongside excludedDates-filtered Partial datesWorked
  const partialDates = getReconcilableEligibleDates({
    startDate: "2027-02-02",
    endDate: "2027-02-05",
    excludedDates: ["2027-02-03", "2027-02-04"],
  });
  assert.deepEqual(partialDates, ["2027-02-02", "2027-02-05"]);
  assert.doesNotThrow(() =>
    ReconcileLeaveSchema.parse({
      action: "APPROVE",
      remarks: "Partial worked day verified",
      actualAttendanceDetails: "Biometric punch verified for 2027-02-02",
      datesWorked: [partialDates[0]],
    }),
  );

  // 4) API client preserves excludedDates from GET /leaves/requests/:id and GET /leaves/requests
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    const item = {
      id: REQ_ID,
      employeeId: EMP_ID,
      leaveTypeId: LEAVE_TYPE_ID,
      leaveTypeSnapshot: {
        name: "Casual Leave",
        code: "CL",
        isPaid: true,
        allowHalfDay: true,
        deductWeekends: false,
        deductHolidays: false,
      },
      startDate: "2027-02-02",
      endDate: "2027-02-05",
      totalDays: 2,
      isHalfDay: false,
      halfDaySession: null,
      yearBreakdown: [{ year: 2027, days: 2 }],
      excludedDates: ["2027-02-03", "2027-02-04"],
      reason: "Family trip",
      reportingManagerId: null,
      status: "CANCELLATION_REQUESTED",
      approvalTimeline: [],
      appliedAt: "2027-02-01T09:00:00.000Z",
    };
    if (url.includes(`/leaves/requests/${REQ_ID}`)) {
      return jsonResponse({ success: true, data: item });
    }
    return jsonResponse({
      success: true,
      data: [item],
      meta: { page: 1, limit: 15, total: 1, totalPages: 1 },
    });
  }) as typeof fetch;

  try {
    const detail = await getLeaveRequestById(REQ_ID);
    assert.deepEqual(detail.excludedDates, ["2027-02-03", "2027-02-04"]);
    const listed = await listLeaveRequests({ scope: "org", page: 1, limit: 15 });
    assert.deepEqual(listed.data[0].excludedDates, ["2027-02-03", "2027-02-04"]);
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 5) ReconcileLeaveCancellationModal uses getReconcilableEligibleDates and gates Partial mode on eligibleDates.length <= 1
  const reconcileModalSrc = readSrc(
    "src/features/hr/leaves/components/ReconcileLeaveCancellationModal.tsx",
  );
  assert.ok(reconcileModalSrc.includes("getReconcilableEligibleDates(request)"));
  assert.ok(reconcileModalSrc.includes("eligibleDates.length <= 1"));
});

test("11. Phase 5: HR Leave Operations filters, pagination clamp, LEAVES_VIEW detail fetch, HR cancel, 409 error banners & invalidations", async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    requestedUrls.push(`${init?.method ?? "GET"} ${url}`);
    if (url.includes("/approve")) {
      return jsonResponse(
        {
          success: false,
          error: {
            code: "RESOURCE_ALREADY_EXISTS",
            message:
              "Cannot approve leave request: employee already has punched attendance recorded on 2027-02-22.",
          },
        },
        409,
      );
    }
    return jsonResponse({
      success: true,
      data: [],
      meta: { page: 2, limit: 15, total: 18, totalPages: 2 },
    });
  }) as typeof fetch;

  try {
    const res = await listLeaveRequests({
      scope: "org",
      employeeId: EMP_ID,
      status: "CANCELLATION_REQUESTED",
      leaveTypeId: LEAVE_TYPE_ID,
      year: 2027,
      startDate: "2027-02-01",
      endDate: "2027-02-28",
      page: 2,
      limit: 15,
    });
    assert.equal(res.meta.total, 18);
    assert.equal(res.meta.totalPages, 2);
    assert.ok(requestedUrls[0].includes("scope=org"));
    assert.ok(requestedUrls[0].includes(`employeeId=${EMP_ID}`));
    assert.ok(requestedUrls[0].includes("status=CANCELLATION_REQUESTED"));
    assert.ok(requestedUrls[0].includes(`leaveTypeId=${LEAVE_TYPE_ID}`));
    assert.ok(requestedUrls[0].includes("year=2027"));
    assert.ok(requestedUrls[0].includes("startDate=2027-02-01"));
    assert.ok(requestedUrls[0].includes("endDate=2027-02-28"));
    assert.ok(requestedUrls[0].includes("page=2"));

    await assert.rejects(
      () => approveLeaveRequest(REQ_ID, "Approve attempt"),
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 409 &&
        err.message.includes("2027-02-22"),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Query invalidations propagate to all HR request, approval, balance, ledger, detail, and dashboard keys
  const qc = new QueryClient();
  qc.setQueryData(["org-leave-requests", "org", "hr1", {}], { data: [] });
  qc.setQueryData(["pending-leave-approvals", "hr1", {}], { data: [] });
  qc.setQueryData(["emp-leave-balances", "hr1", EMP_ID, 2027], []);
  qc.setQueryData(["emp-leave-transactions", "hr1", EMP_ID, {}], { data: [] });
  qc.setQueryData(leaveKeys.requestDetail(REQ_ID), { id: REQ_ID });
  qc.setQueryData(["hr-dashboard", "hr1"], { leaveOverview: null });
  await invalidateLeaveEssQueries(qc, { requestId: REQ_ID });
  assert.equal(
    qc.getQueryState(["org-leave-requests", "org", "hr1", {}])?.isInvalidated,
    true,
  );
  assert.equal(
    qc.getQueryState(["pending-leave-approvals", "hr1", {}])?.isInvalidated,
    true,
  );
  assert.equal(
    qc.getQueryState(["emp-leave-balances", "hr1", EMP_ID, 2027])?.isInvalidated,
    true,
  );
  assert.equal(
    qc.getQueryState(["emp-leave-transactions", "hr1", EMP_ID, {}])?.isInvalidated,
    true,
  );
  assert.equal(
    qc.getQueryState(leaveKeys.requestDetail(REQ_ID))?.isInvalidated,
    true,
  );
  assert.equal(
    qc.getQueryState(["hr-dashboard", "hr1"])?.isInvalidated,
    true,
  );

  // Structural verification of Phase 5 HR Operations UI fixes
  const hrLeavesSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  const approveModalSrc = readSrc(
    "src/features/hr/leaves/components/ApproveLeaveModal.tsx",
  );
  const rejectModalSrc = readSrc(
    "src/features/hr/leaves/components/RejectLeaveModal.tsx",
  );
  const cancelModalSrc = readSrc(
    "src/features/hr/leaves/components/CancelLeaveModal.tsx",
  );
  const reconcileModalSrc2 = readSrc(
    "src/features/hr/leaves/components/ReconcileLeaveCancellationModal.tsx",
  );

  assert.ok(hrLeavesSrc.includes("PERMISSIONS.LEAVES_VIEW"));
  assert.ok(hrLeavesSrc.includes("canHrCancel"));
  assert.ok(hrLeavesSrc.includes("Start date cannot be after end date in Pending Approvals filter."));
  assert.ok(hrLeavesSrc.includes("Start date cannot be after end date in Leave Requests filter."));
  assert.ok(hrLeavesSrc.includes("orgReqPage > orgReqsMeta.totalPages"));
  assert.ok(hrLeavesSrc.includes("pendingPage > pendingMeta.totalPages"));
  assert.ok(hrLeavesSrc.includes("Loading leave requests..."));
  assert.ok(hrLeavesSrc.includes("No leave requests match the selected filters."));
  assert.ok(approveModalSrc.includes('role="alert"'));
  assert.ok(rejectModalSrc.includes('role="alert"'));
  assert.ok(cancelModalSrc.includes('role="alert"'));
  assert.ok(reconcileModalSrc2.includes('role="alert"'));
});

test("HR vs Manager leave decision permissions keep manager actions separate from legacy HR overrides", async () => {
  const { evaluateHrLeavesDecisionPermissions } = await import(
    "../src/lib/workspace/workspaceState.ts"
  );

  // Manager with granular team permissions
  assert.deepEqual(
    evaluateHrLeavesDecisionPermissions({
      teamReviewScoped: true,
      hrAdminScoped: false,
      hasPermission: (p) =>
        p === PERMISSIONS.LEAVE_REQUESTS_APPROVE ||
        p === PERMISSIONS.LEAVES_APPROVE, // even if passed, hrAdminScoped=false ignores HR override
      hasAnyPermission: (...ps) => ps.includes(PERMISSIONS.LEAVES_APPROVE),
    }),
    { canApprove: true, canReject: false },
  );

  // Global HR with legacy LEAVES_APPROVE override
  assert.deepEqual(
    evaluateHrLeavesDecisionPermissions({
      teamReviewScoped: true,
      hrAdminScoped: true,
      hasPermission: () => false,
      hasAnyPermission: (...ps) => ps.includes(PERMISSIONS.LEAVES_APPROVE),
    }),
    { canApprove: true, canReject: true },
  );
});
