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
  CheckInSchema,
  buildCreateRegularizationPayload,
  normalizeRegularizationQueryParams,
  getAttendanceMonthDateRange,
  formatMinutesDuration,
} = await import("../src/schemas/attendance.schema.ts");

const {
  attendanceKeys,
  getTodayAttendance,
  checkIn,
  checkOut,
  startBreak,
  endBreak,
  getAttendanceCalendar,
  getAttendanceSummary,
  createRegularization,
  listRegularizations,
  invalidateAttendanceQueries,
} = await import("../src/features/hr/attendance/attendanceService.ts");

const { ApiError } = await import("../src/lib/error/apiError.ts");

const EMP_ID = "65b1c9e8d4a3e2f1a8b9c310";
const ATT_ID = "65b1c9e8d4a3e2f1a8b9c311";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("1. Attendance Zod schemas reject arbitrary employeeId on check-in and validate regularization payloads cleanly", () => {
  assert.throws(() =>
    CheckInSchema.parse({
      workMode: "OFFICE",
      employeeId: EMP_ID,
    }),
  );

  // Supports check-out-only FORGOT_PUNCH regularization without sending empty strings
  const forgotOutPayload = buildCreateRegularizationPayload({
    attendanceDate: "2026-11-10",
    type: "FORGOT_PUNCH",
    requestedCheckInTime: "  ",
    requestedCheckOutTime: "18:30",
    reason: "  Forgot evening punch at gate  ",
    attendanceId: ATT_ID,
  });
  assert.deepEqual(forgotOutPayload, {
    attendanceDate: "2026-11-10",
    type: "FORGOT_PUNCH",
    requestedCheckOutTime: "18:30",
    reason: "Forgot evening punch at gate",
    attendanceId: ATT_ID,
  });
  assert.equal("requestedCheckInTime" in forgotOutPayload, false);

  // Rejects when both requested times are blank or calendar date is invalid
  assert.throws(() =>
    buildCreateRegularizationPayload({
      attendanceDate: "2026-11-10",
      requestedCheckInTime: "",
      requestedCheckOutTime: "",
      reason: "Valid reason string",
    }),
  );
  assert.throws(() =>
    buildCreateRegularizationPayload({
      attendanceDate: "2025-02-29",
      requestedCheckInTime: "09:00",
      reason: "Valid reason string",
    }),
  );

  // Leap year and duration helpers
  assert.deepEqual(getAttendanceMonthDateRange(2028, 2), {
    startDate: "2028-02-01",
    endDate: "2028-02-29",
  });
  assert.deepEqual(getAttendanceMonthDateRange(2026, 2), {
    startDate: "2026-02-01",
    endDate: "2026-02-28",
  });
  assert.equal(formatMinutesDuration(0), "0m");
  assert.equal(formatMinutesDuration(495), "8h 15m");

  assert.deepEqual(
    normalizeRegularizationQueryParams({
      status: "PENDING",
      startDate: "2026-11-01",
      endDate: "2026-11-30",
      page: 2,
      limit: 20,
    }),
    {
      status: "PENDING",
      startDate: "2026-11-01",
      endDate: "2026-11-30",
      page: 2,
      limit: 20,
    },
  );
});

test("2. Attendance service handles empty today status, punch lifecycle, calendar history, summary, and API errors", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body?: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = init?.method || "GET";
    const body = typeof init?.body === "string" ? init.body : undefined;
    calls.push({ url, method, body });

    if (url.endsWith("/attendance/today")) {
      return jsonResponse({
        success: true,
        data: { isCheckedIn: false, isOnBreak: false, attendance: null },
      });
    }
    if (url.endsWith("/attendance/check-in")) {
      if (body?.includes("duplicate")) {
        return jsonResponse(
          { success: false, message: "Already checked in for today" },
          409,
        );
      }
      return jsonResponse({
        success: true,
        data: {
          id: ATT_ID,
          employeeId: EMP_ID,
          attendanceDate: "2026-11-12",
          status: "CHECKED_IN",
          workMode: "OFFICE",
          breaks: [],
          totalBreakMinutes: 0,
          totalWorkMinutes: 0,
        },
      });
    }
    if (url.endsWith("/attendance/break/start")) {
      return jsonResponse({
        success: true,
        data: { id: ATT_ID, status: "ON_BREAK" },
      });
    }
    if (url.endsWith("/attendance/break/end")) {
      return jsonResponse({
        success: true,
        data: { id: ATT_ID, status: "CHECKED_IN" },
      });
    }
    if (url.endsWith("/attendance/check-out")) {
      return jsonResponse({
        success: true,
        data: {
          id: ATT_ID,
          status: "PRESENT",
          totalWorkMinutes: 485,
          overtimeMinutes: 5,
        },
      });
    }
    if (url.includes("/attendance/calendar")) {
      return jsonResponse({
        success: true,
        data: [{ id: ATT_ID, attendanceDate: "2026-11-12", status: "PRESENT" }],
      });
    }
    if (url.includes("/attendance/summary")) {
      return jsonResponse({
        success: true,
        data: {
          totalRecords: 18,
          presentDays: 16,
          halfDays: 1,
          absentDays: 1,
          incompleteDays: 0,
          lateDays: 2,
          earlyDepartures: 0,
          totalWorkingMinutes: 7920,
          totalOvertimeMinutes: 45,
          totalBreakMinutes: 900,
        },
      });
    }
    if (url.includes("/attendance/regularizations") && method === "POST") {
      return jsonResponse({
        success: true,
        data: {
          id: "65b1c9e8d4a3e2f1a8b9c399",
          employeeId: EMP_ID,
          attendanceDate: "2026-11-10",
          status: "PENDING",
        },
      });
    }
    if (url.includes("/attendance/regularizations") && method === "GET") {
      return jsonResponse({
        success: true,
        data: [
          {
            id: "65b1c9e8d4a3e2f1a8b9c399",
            employeeId: EMP_ID,
            attendanceDate: "2026-11-10",
            status: "PENDING",
          },
        ],
        meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
      });
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  try {
    const today = await getTodayAttendance();
    assert.equal(today.isCheckedIn, false);
    assert.equal(today.attendance, null);

    const checkedIn = await checkIn({ workMode: "WORK_FROM_HOME" });
    assert.equal(checkedIn.status, "CHECKED_IN");

    // Duplicate punch surfaces 409 conflict cleanly
    await assert.rejects(
      () => checkIn({ workMode: "OFFICE", notes: "duplicate" }),
      (err: unknown) => err instanceof ApiError && err.status === 409,
    );

    const onBreak = await startBreak({ type: "LUNCH", note: "Midday meal" });
    assert.equal(onBreak.status, "ON_BREAK");

    const resumed = await endBreak("Back at desk");
    assert.equal(resumed.status, "CHECKED_IN");

    const out = await checkOut({ notes: "Done for the day" });
    assert.equal(out.totalWorkMinutes, 485);

    const cal = await getAttendanceCalendar({
      startDate: "2026-11-01",
      endDate: "2026-11-30",
    });
    assert.equal(cal.length, 1);

    const summary = await getAttendanceSummary({ year: 2026, month: 11 });
    assert.equal(summary?.presentDays, 16);

    const createdReg = await createRegularization({
      attendanceDate: "2026-11-10",
      type: "FORGOT_PUNCH",
      requestedCheckOutTime: "18:00",
      reason: "Biometric terminal offline during evening check-out",
    });
    assert.equal(createdReg.status, "PENDING");

    const regs = await listRegularizations({
      status: "PENDING",
      startDate: "2026-11-01",
      endDate: "2026-11-30",
      page: 1,
      limit: 20,
    });
    assert.equal(regs.data.length, 1);
    assert.ok(calls.some((c) => c.url.includes("/attendance/regularizations?page=1&limit=20&status=PENDING")));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("3. User-scoped cache keys isolate attendance state and UI separates ESS vs HR Admin capabilities", async () => {
  assert.notDeepEqual(
    attendanceKeys.today("user-a"),
    attendanceKeys.today("user-b"),
  );
  assert.notDeepEqual(
    attendanceKeys.calendar("user-a", {
      startDate: "2026-11-01",
      endDate: "2026-11-30",
    }),
    attendanceKeys.calendar("user-b", {
      startDate: "2026-11-01",
      endDate: "2026-11-30",
    }),
  );

  const queryClient = new QueryClient();
  queryClient.setQueryData(attendanceKeys.today("user-a"), {
    isCheckedIn: true,
    isOnBreak: false,
    attendance: null,
  });
  await invalidateAttendanceQueries(queryClient);
  assert.equal(
    queryClient.getQueryState(attendanceKeys.today("user-a"))?.isInvalidated,
    true,
  );

  const pageSrc = readSrc("src/app/(protected)/hr/attendance/page.tsx");
  const cockpitSrc = readSrc(
    "src/features/dashboard/components/EmployeeSelfServiceCockpit.tsx",
  );

  // ESS user (attendance.create without attendance.view) uses personal calendar + ESS access, not org reports
  assert.ok(pageSrc.includes("canAccessEssAttendance"));
  assert.ok(pageSrc.includes("getAttendanceCalendar"));
  assert.ok(pageSrc.includes("showMyCalendar"));
  assert.ok(pageSrc.includes("punchLockRef"));
  assert.ok(pageSrc.includes("regSubmitLockRef"));
  assert.ok(cockpitSrc.includes("punchLockRef"));
  // Admin actions stay strictly behind HR/Manager permissions
  assert.ok(pageSrc.includes("canManageAdminAttendance"));
  assert.ok(pageSrc.includes("canApprove && reg.status === \"PENDING\""));
});
