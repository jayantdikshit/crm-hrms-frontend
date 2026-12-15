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
