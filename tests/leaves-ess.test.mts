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
const {
  LEAVE_REQUEST_STATUSES,
  LEAVE_REQUEST_STATUS_LABELS,
  buildApplyLeavePayload,
  getLeaveCalendarMonthDateRange,
  getLeaveTypeEligibilityHint,
  normalizeLeaveTransactionsQueryParams,
} = await import("../src/schemas/leave.schema.ts");

const {
  leaveKeys,
  getMyLeaveBalances,
  getMyLeaveTransactions,
  applyLeave,
  getMyLeaveRequests,
  getLeaveRequestById,
  cancelLeaveRequest,
  getMyLeaveCalendar,
  invalidateLeaveEssQueries,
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
  // Preserves HR Comp-Off separation tested in comp-off.test.mts
  assert.equal(leavesPageSrc.includes("canClaimCompOff"), false);
  assert.equal(leavesPageSrc.includes("canViewMyCompOff"), false);
});
