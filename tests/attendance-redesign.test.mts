import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";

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
  formatAttendanceDate,
  formatAttendanceTime,
  formatEmployeeDisplayParts,
  formatLateDurationLabel,
  formatWorkModeLabel,
  getAttendanceStatusLabel,
  getAttendanceStatusVariant,
  resolvePunchClockState,
} = await import("../src/features/hr/attendance/attendanceUiHelpers.ts");

test("1. Status variants map Present/Absent/Incomplete/Half Day/Pending cleanly without inventing statuses", () => {
  assert.equal(getAttendanceStatusVariant("PRESENT"), "success");
  assert.equal(getAttendanceStatusVariant("REGULARIZED"), "success");
  assert.equal(getAttendanceStatusVariant("APPROVED"), "success");
  assert.equal(getAttendanceStatusVariant("ABSENT"), "destructive");
  assert.equal(getAttendanceStatusVariant("REJECTED"), "destructive");
  assert.equal(getAttendanceStatusVariant("INCOMPLETE"), "warning");
  assert.equal(getAttendanceStatusVariant("PENDING"), "warning");
  assert.equal(getAttendanceStatusVariant("ON_BREAK"), "warning");
  assert.equal(getAttendanceStatusVariant("HALF_DAY"), "secondary");
  assert.equal(getAttendanceStatusVariant("CHECKED_IN"), "info");

  assert.equal(getAttendanceStatusLabel("INCOMPLETE"), "Incomplete");
  assert.equal(getAttendanceStatusLabel("HALF_DAY"), "Half Day");
  assert.equal(formatWorkModeLabel("OFFICE"), "Office");
  assert.equal(formatWorkModeLabel("WORK_FROM_HOME"), "Work From Home");
  assert.equal(formatWorkModeLabel("ON_DUTY"), "On Duty");
});

test("2. Date, time, employee name/code, and late duration helpers format Rahul Pawar case accurately", () => {
  assert.equal(formatAttendanceDate("2026-12-05"), "Dec 5, 2026");
  assert.equal(formatAttendanceTime(null), "—");
  assert.equal(formatLateDurationLabel(false, 0), "On time");
  assert.equal(formatLateDurationLabel(true, 338), "Late 5h 38m");

  const parts = formatEmployeeDisplayParts({
    employeeId: "emp-1",
    employee: {
      id: "emp-1",
      employeeId: "emp-1",
      employeeCode: "EMP-0042",
      firstName: "Rahul",
      lastName: "Pawar",
    },
  });
  assert.deepEqual(parts, { name: "Rahul Pawar", code: "EMP-0042" });

  const fallback = formatEmployeeDisplayParts({
    employeeId: "emp-2",
    employeeName: "Test User",
  });
  assert.deepEqual(fallback, { name: "Test User", code: null });
});

test("3. resolvePunchClockState separates Not Punched In, Checked In, On Break, Checked Out, and On Leave", () => {
  const notIn = resolvePunchClockState({
    isCheckedIn: false,
    isOnBreak: false,
    attendance: null,
  });
  assert.equal(notIn.phase, "NOT_PUNCHED_IN");
  assert.equal(notIn.canCheckIn, true);
  assert.equal(notIn.canCheckOut, false);

  const checkedIn = resolvePunchClockState({
    isCheckedIn: true,
    isOnBreak: false,
    attendance: {
      id: "a1",
      employeeId: "e1",
      attendanceDate: "2026-12-06",
      date: "2026-12-06",
      shiftId: "s1",
      checkInTime: "2026-12-06T09:00:00+05:30",
      checkOutTime: null,
      status: "CHECKED_IN",
      workMode: "OFFICE",
      breaks: [],
      totalBreakMinutes: 0,
      totalWorkMinutes: 0,
      isLate: false,
      lateMinutes: 0,
      isEarlyDeparture: false,
      earlyDepartureMinutes: 0,
      overtimeMinutes: 0,
    },
  });
  assert.equal(checkedIn.phase, "CHECKED_IN");
  assert.equal(checkedIn.canStartBreak, true);
  assert.equal(checkedIn.canCheckOut, true);
  assert.equal(checkedIn.canCheckIn, false);

  const onBreak = resolvePunchClockState({
    isCheckedIn: true,
    isOnBreak: true,
    attendance: checkedIn.canCheckOut ? {
      id: "a1",
      employeeId: "e1",
      attendanceDate: "2026-12-06",
      date: "2026-12-06",
      shiftId: "s1",
      checkInTime: "2026-12-06T09:00:00+05:30",
      checkOutTime: null,
      status: "ON_BREAK",
      workMode: "OFFICE",
      breaks: [],
      totalBreakMinutes: 0,
      totalWorkMinutes: 0,
      isLate: false,
      lateMinutes: 0,
      isEarlyDeparture: false,
      earlyDepartureMinutes: 0,
      overtimeMinutes: 0,
    } : null,
  });
  assert.equal(onBreak.phase, "ON_BREAK");
  assert.equal(onBreak.canEndBreak, true);
  assert.equal(onBreak.canStartBreak, false);
  assert.equal(onBreak.canCheckOut, true);

  const checkedOut = resolvePunchClockState({
    isCheckedIn: false,
    isOnBreak: false,
    attendance: {
      id: "a1",
      employeeId: "e1",
      attendanceDate: "2026-12-06",
      date: "2026-12-06",
      shiftId: "s1",
      checkInTime: "2026-12-06T14:38:00+05:30",
      checkOutTime: "2026-12-06T14:46:00+05:30",
      status: "INCOMPLETE",
      workMode: "OFFICE",
      breaks: [],
      totalBreakMinutes: 4,
      totalWorkMinutes: 4,
      isLate: true,
      lateMinutes: 338,
      isEarlyDeparture: true,
      earlyDepartureMinutes: 194,
      overtimeMinutes: 0,
    },
  });
  assert.equal(checkedOut.phase, "CHECKED_OUT");
  assert.equal(checkedOut.variant, "warning");
  assert.equal(checkedOut.canCheckIn, false);
  assert.equal(checkedOut.canCheckOut, false);
});

test("4. Attendance UI architecture enforces tablist accessibility, no prompt(), modal rejection, and responsive views", () => {
  const pageSrc = readSrc("src/app/(protected)/hr/attendance/page.tsx");
  const punchSrc = readSrc(
    "src/features/hr/attendance/components/AttendancePunchClockCard.tsx",
  );
  const reportsSrc = readSrc(
    "src/features/hr/attendance/components/AttendanceReportsSection.tsx",
  );
  const regSrc = readSrc(
    "src/features/hr/attendance/components/RegularizationsTabSection.tsx",
  );
  const manualSrc = readSrc(
    "src/features/hr/attendance/components/HrManualAttendanceCard.tsx",
  );

  // Semantic tablist navigation
  assert.ok(pageSrc.includes('role="tablist"'));
  assert.ok(pageSrc.includes('role="tab"'));
  assert.ok(pageSrc.includes("aria-selected={isActive}"));

  // Personal punch clock restricted to self-attendance permission + linked profile
  assert.ok(pageSrc.includes("useMyProfileEligibility"));
  assert.ok(pageSrc.includes("canCreate && Boolean(linkedProfile)"));
  assert.ok(punchSrc.includes("Today&apos;s Attendance"));

  // Accessible rejection modal replaces window.prompt()
  assert.equal(pageSrc.includes("prompt("), false);
  assert.equal(regSrc.includes("prompt("), false);
  assert.ok(regSrc.includes("Reject Regularization Request"));
  assert.ok(regSrc.includes("<Modal"));

  // Collapsible mobile filter toggle + mobile card views + required empty states
  assert.ok(reportsSrc.includes("mobileFiltersOpen"));
  assert.ok(reportsSrc.includes("hidden sm:block"));
  assert.ok(reportsSrc.includes("sm:hidden"));
  assert.ok(reportsSrc.includes("No attendance records found"));
  assert.ok(regSrc.includes("No regularization requests found"));
  assert.ok(manualSrc.includes("Record Attendance"));
});

test("5. Regularization approval and rejection dialogs propagate backend errors inline without duplicate error toasts", async () => {
  const { approveRegularization, rejectRegularization } = await import(
    "../src/features/hr/attendance/attendanceService.ts"
  );
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/reg-self/approve") || url.includes("/reg-self/reject")) {
      return new Response(
        JSON.stringify({
          success: false,
          message: "Self-review of regularization requests is strictly prohibited",
        }),
        { status: 403, headers: { "content-type": "application/json" } },
      );
    }
    if (url.includes("/reg-conflict/approve")) {
      return new Response(
        JSON.stringify({
          success: false,
          message: "Regularization request has already been processed",
        }),
        { status: 409, headers: { "content-type": "application/json" } },
      );
    }
    return new Response(
      JSON.stringify({
        success: true,
        data: { id: "reg-ok", status: url.includes("/approve") ? "APPROVED" : "REJECTED" },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    await assert.rejects(
      () => approveRegularization("reg-self", "Approved by HR/Manager"),
      /Self-review of regularization requests is strictly prohibited/,
    );
    await assert.rejects(
      () => rejectRegularization("reg-self", "Invalid timing"),
      /Self-review of regularization requests is strictly prohibited/,
    );
    await assert.rejects(
      () => approveRegularization("reg-conflict"),
      /already been processed/,
    );

    const approved = await approveRegularization("reg-ok", "Verified");
    assert.equal(approved.status, "APPROVED");
    const rejected = await rejectRegularization("reg-ok", "Missing proof");
    assert.equal(rejected.status, "REJECTED");
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Verify no duplicate error toasts in page handlers and dialog preserves input on failure
  const pageSrc = readSrc("src/app/(protected)/hr/attendance/page.tsx");
  const regSrc = readSrc(
    "src/features/hr/attendance/components/RegularizationsTabSection.tsx",
  );
  assert.equal(pageSrc.includes("Failed to approve"), false);
  assert.equal(pageSrc.includes("Failed to reject"), false);
  assert.ok(pageSrc.includes("toast.success(\"Regularization approved\")"));
  assert.ok(pageSrc.includes("toast.success(\"Regularization rejected\")"));
  assert.ok(regSrc.includes("Approve Regularization Request"));
  assert.ok(regSrc.includes("Reject Regularization Request"));
  assert.ok(regSrc.includes("setReviewError(null);"));
  assert.ok(regSrc.includes("setReviewError(getErrorMessage(err));"));
});

test("6. Final Audit fixes: Reports workMode/isLate filters, safe Summary Year Select, Regularization employee/date guards, and inline-only modal/form errors", async () => {
  const { listAttendanceReports, listRegularizations } = await import(
    "../src/features/hr/attendance/attendanceService.ts"
  );
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    return new Response(
      JSON.stringify({
        success: true,
        data: [],
        meta: { total: 0, page: 1, limit: 20, totalPages: 1 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    await listAttendanceReports({
      startDate: "2026-12-01",
      endDate: "2026-12-06",
      workMode: "WORK_FROM_HOME",
      isLate: true,
      departmentId: "66f000000000000000000001",
      employeeId: "66f000000000000000000002",
      page: 1,
      limit: 20,
    });
    assert.ok(
      calls.some(
        (u) =>
          u.includes("/api/v1/attendance/reports") &&
          u.includes("workMode=WORK_FROM_HOME") &&
          u.includes("isLate=true") &&
          u.includes("departmentId=66f000000000000000000001"),
      ),
    );

    await listRegularizations({
      employeeId: "66f000000000000000000002",
      status: "PENDING",
      startDate: "2026-12-01",
      endDate: "2026-12-06",
      page: 1,
      limit: 20,
    });
    assert.ok(
      calls.some(
        (u) =>
          u.includes("/api/v1/attendance/regularizations") &&
          u.includes("employeeId=66f000000000000000000002") &&
          u.includes("status=PENDING"),
      ),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  const pageSrc = readSrc("src/app/(protected)/hr/attendance/page.tsx");
  const reportsSrc = readSrc(
    "src/features/hr/attendance/components/AttendanceReportsSection.tsx",
  );
  const regSrc = readSrc(
    "src/features/hr/attendance/components/RegularizationsTabSection.tsx",
  );
  const manualSrc = readSrc(
    "src/features/hr/attendance/components/HrManualAttendanceCard.tsx",
  );
  const shiftsSrc = readSrc(
    "src/features/hr/attendance/components/ShiftsTabSection.tsx",
  );

  // Reports filters & safe Summary Year Select
  assert.ok(reportsSrc.includes("Filter attendance records by work mode"));
  assert.ok(reportsSrc.includes("Filter attendance records by punctuality"));
  assert.ok(reportsSrc.includes("departmentId={deptFilter || undefined}"));
  assert.equal(reportsSrc.includes('aria-label="Summary year"\n                type="number"'), false);
  assert.ok(pageSrc.includes("summaryYear >= 2000 &&"));
  assert.ok(pageSrc.includes("summaryYear <= 2100"));

  // Regularization employee filter, inverted range guard & no duplicate submit toast
  assert.ok(regSrc.includes("Filter regularizations by employee"));
  assert.ok(regSrc.includes("hasInvalidDateRange"));
  assert.ok(pageSrc.includes("(!regStartDate || !regEndDate || regStartDate <= regEndDate)"));
  assert.equal(pageSrc.includes("Regularization failed"), false);

  // Shift confirm modal inline-only error (no duplicate toast)
  assert.equal(shiftsSrc.includes("Shift action blocked"), false);

  // HR Manual entry inline error, day-shift time validation, and post-success reset
  assert.ok(manualSrc.includes("serverError"));
  assert.ok(manualSrc.includes("Check-out time must be later than check-in time for day shifts."));
  assert.equal(pageSrc.includes("Failed to record attendance"), false);
  assert.ok(pageSrc.includes("setManualFormError(getErrorMessage(err))"));
  assert.ok(pageSrc.includes("keepPreviousData"));
});

test("7. Self-review UI guard hides Approve/Reject on own pending request and query scope=team normalizes properly", async () => {
  const { resolveRegularizationRowActionState } = await import(
    "../src/features/hr/attendance/attendanceUiHelpers.ts"
  );
  const { normalizeRegularizationQueryParams } = await import(
    "../src/schemas/attendance.schema.ts"
  );
  const { listRegularizations } = await import(
    "../src/features/hr/attendance/attendanceService.ts"
  );

  // Own pending request -> no review actions, show own indicator
  assert.deepEqual(
    resolveRegularizationRowActionState({
      canApprove: true,
      status: "PENDING",
      employeeId: "emp-0039",
      currentEmployeeId: "emp-0039",
    }),
    {
      isOwnRequest: true,
      canShowApproveReject: false,
      showOwnPendingIndicator: true,
    },
  );

  // Direct report / another employee pending request -> show review actions
  assert.deepEqual(
    resolveRegularizationRowActionState({
      canApprove: true,
      status: "PENDING",
      employeeId: "emp-0040",
      currentEmployeeId: "emp-0039",
    }),
    {
      isOwnRequest: false,
      canShowApproveReject: true,
      showOwnPendingIndicator: false,
    },
  );

  // Approved / Rejected request -> no review actions or indicator
  assert.deepEqual(
    resolveRegularizationRowActionState({
      canApprove: true,
      status: "REJECTED",
      employeeId: "emp-0039",
      currentEmployeeId: "emp-0039",
    }),
    {
      isOwnRequest: true,
      canShowApproveReject: false,
      showOwnPendingIndicator: false,
    },
  );
  assert.deepEqual(
    resolveRegularizationRowActionState({
      canApprove: true,
      status: "APPROVED",
      employeeId: "emp-0040",
      currentEmployeeId: "emp-0039",
    }),
    {
      isOwnRequest: false,
      canShowApproveReject: false,
      showOwnPendingIndicator: false,
    },
  );

  assert.deepEqual(
    normalizeRegularizationQueryParams({ scope: "team", status: "PENDING" }),
    { scope: "team", status: "PENDING" },
  );

  const originalFetch = globalThis.fetch;
  const calledUrls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    calledUrls.push(String(input));
    return new Response(
      JSON.stringify({
        success: true,
        data: [],
        meta: { total: 0, page: 1, limit: 10, totalPages: 1 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    await listRegularizations({ scope: "team", status: "PENDING", page: 1, limit: 10 });
    assert.ok(calledUrls[0].includes("scope=team"));
    assert.ok(calledUrls[0].includes("status=PENDING"));
  } finally {
    globalThis.fetch = originalFetch;
  }

  const regSectionSrc = readSrc(
    "src/features/hr/attendance/components/RegularizationsTabSection.tsx",
  );
  const hrAttendancePageSrc = readSrc(
    "src/app/(protected)/hr/attendance/page.tsx",
  );
  const essAttendancePageSrc = readSrc(
    "src/app/(protected)/attendance/page.tsx",
  );

  assert.ok(regSectionSrc.includes("currentEmployeeId?: string | null;"));
  assert.ok(regSectionSrc.includes("resolveRegularizationRowActionState"));
  assert.ok(regSectionSrc.includes("Own Request — Awaiting Review"));
  assert.ok(hrAttendancePageSrc.includes("currentEmployeeId={linkedProfile?.id ?? null}"));
  assert.ok(essAttendancePageSrc.includes("currentEmployeeId={linkedProfile?.id ?? null}"));
});

test("8. HR Manual Attendance shift resolution, overnight scoping, Zod schema, and mismatch validation", async () => {
  const {
    buildAdminManualAttendancePayload,
    resolveManualShiftContext,
    validateManualAttendanceAgainstShift,
  } = await import("../src/schemas/attendance.schema.ts");

  const dayShift = {
    id: "66f000000000000000000011",
    name: "General Shift",
    code: "GEN",
    startTime: "09:00",
    endTime: "18:00",
    isOvernight: false,
    isDefault: true,
    isActive: true,
  };
  const nightShift = {
    id: "66f000000000000000000012",
    name: "Night Shift",
    code: "NIGHT",
    startTime: "22:00",
    endTime: "07:00",
    isOvernight: true,
    isDefault: false,
    isActive: true,
  };
  const shifts = [dayShift, nightShift];

  // Day-shift employee must NOT allow overnight checkout just because Night Shift exists
  const dayCtx = resolveManualShiftContext({
    shifts,
    employeeShiftId: dayShift.id,
    overrideShiftId: null,
  });
  assert.equal(dayCtx.effectiveShift?.id, dayShift.id);
  assert.equal(dayCtx.allowOvernightCheckout, false);
  assert.equal(dayCtx.isOverride, false);

  // Night-shift employee defaults to Night Shift and allows overnight checkout
  const nightCtx = resolveManualShiftContext({
    shifts,
    employeeShiftId: nightShift.id,
    overrideShiftId: null,
  });
  assert.equal(nightCtx.effectiveShift?.id, nightShift.id);
  assert.equal(nightCtx.allowOvernightCheckout, true);
  assert.equal(nightCtx.employeeDefaultSource, "ASSIGNED");

  // Explicit Day-shift override on Night-shift employee switches effectiveShift to Day Shift
  const overrideCtx = resolveManualShiftContext({
    shifts,
    employeeShiftId: nightShift.id,
    overrideShiftId: dayShift.id,
  });
  assert.equal(overrideCtx.effectiveShift?.id, dayShift.id);
  assert.equal(overrideCtx.employeeDefaultShift?.id, nightShift.id);
  assert.equal(overrideCtx.isOverride, true);
  assert.equal(overrideCtx.allowOvernightCheckout, false);

  // Normal day shift passes
  assert.deepEqual(
    validateManualAttendanceAgainstShift({
      checkInTime: "09:00",
      checkOutTime: "18:00",
      resolvedShift: dayShift,
    }),
    { valid: true },
  );

  // Normal overnight shift passes
  assert.deepEqual(
    validateManualAttendanceAgainstShift({
      checkInTime: "22:00",
      checkOutTime: "07:00",
      resolvedShift: nightShift,
    }),
    { valid: true },
  );

  // Mismatched 09:00-18:00 against Night Shift is blocked inline
  const mismatch = validateManualAttendanceAgainstShift({
    checkInTime: "09:00",
    checkOutTime: "18:00",
    resolvedShift: nightShift,
  });
  assert.equal(mismatch.valid, false);
  if (!mismatch.valid) {
    assert.ok(mismatch.message.includes("Night Shift (NIGHT, 22:00–07:00)"));
    assert.ok(mismatch.message.includes("Shift Override"));
  }

  // Day-shift checkout <= check-in is blocked cleanly
  const dayChronology = validateManualAttendanceAgainstShift({
    checkInTime: "18:00",
    checkOutTime: "09:00",
    resolvedShift: dayShift,
  });
  assert.equal(dayChronology.valid, false);
  if (!dayChronology.valid) {
    assert.equal(
      dayChronology.message,
      "Check-out time must be later than check-in time for day shifts.",
    );
  }

  // Payload builder strips empty optional strings cleanly
  const payload = buildAdminManualAttendancePayload({
    employeeId: "66f000000000000000000099",
    attendanceDate: "2026-12-17",
    checkInTime: "22:00",
    checkOutTime: "07:00",
    shiftId: "",
    workMode: "OFFICE",
    notes: "  Night shift entry  ",
  });
  assert.deepEqual(payload, {
    employeeId: "66f000000000000000000099",
    attendanceDate: "2026-12-17",
    checkInTime: "22:00",
    checkOutTime: "07:00",
    workMode: "OFFICE",
    notes: "Night shift entry",
  });

  const manualCardSrc = readSrc(
    "src/features/hr/attendance/components/HrManualAttendanceCard.tsx",
  );
  assert.equal(manualCardSrc.includes("hasOvernightOption"), false);
  assert.ok(manualCardSrc.includes("zodResolver(AdminManualAttendanceFormSchema)"));
  assert.ok(manualCardSrc.includes("resolveManualShiftContext"));
  assert.ok(manualCardSrc.includes("validateManualAttendanceAgainstShift"));
  assert.ok(manualCardSrc.includes("Employee Default Shift"));
  assert.ok(manualCardSrc.includes("Active Shift Override"));
});

test("9. Effective break visibility distinguishes Actual Break from Policy Break Deducted without relabeling", async () => {
  const { resolveBreakDisplayMetrics } = await import(
    "../src/features/hr/attendance/attendanceUiHelpers.ts"
  );

  const policyAdjusted = resolveBreakDisplayMetrics({
    totalBreakMinutes: 0,
    effectiveBreakMinutes: 60,
    actualWorkMinutes: 540,
    totalWorkMinutes: 480,
  });
  assert.equal(policyAdjusted.actualBreakMinutes, 0);
  assert.equal(policyAdjusted.policyBreakMinutes, 60);
  assert.equal(policyAdjusted.hasPolicyBreakAdjustment, true);
  assert.equal(policyAdjusted.actualWorkMinutes, 540);
  assert.equal(policyAdjusted.countedWorkMinutes, 480);

  const exactBreak = resolveBreakDisplayMetrics({
    totalBreakMinutes: 60,
    effectiveBreakMinutes: 60,
    actualWorkMinutes: 480,
    totalWorkMinutes: 480,
  });
  assert.equal(exactBreak.hasPolicyBreakAdjustment, false);

  const punchCardSrc = readSrc(
    "src/features/hr/attendance/components/AttendancePunchClockCard.tsx",
  );
  assert.ok(punchCardSrc.includes("resolveBreakDisplayMetrics"));
  assert.ok(punchCardSrc.includes("Actual Break"));
  assert.ok(punchCardSrc.includes("Policy Break Deducted"));
  assert.ok(punchCardSrc.includes("Counted Working Time"));

  const reportsSrc = readSrc(
    "src/features/hr/attendance/components/AttendanceReportsSection.tsx",
  );
  assert.ok(reportsSrc.includes("resolveBreakDisplayMetrics"));
  assert.ok(reportsSrc.includes("Policy Break Deducted:"));
  assert.ok(reportsSrc.includes("Actual Break:"));
});

test("10. Break duration formatter uses FLOOR seconds precision and preserves backend FLOOR minute aggregates", async () => {
  const {
    formatAttendanceDuration,
    formatAttendanceTimeWithSeconds,
    formatBreakSessionDisplay,
  } = await import("../src/features/hr/attendance/attendanceUiHelpers.ts");
  const { formatMinutesDuration } = await import(
    "../src/schemas/attendance.schema.ts"
  );

  const baseMs = Date.parse("2026-12-24T09:00:00.000Z");
  const cases: Array<[number, string]> = [
    [35_000, "35s"],
    [59_000, "59s"],
    [60_000, "1m"],
    [90_000, "1m 30s"],
    [119_760, "1m 59s"],
    [120_000, "2m"],
    [930_000, "15m 30s"],
    [3_600_000, "1h"],
    [4_830_000, "1h 20m 30s"],
  ];

  for (const [elapsedMs, expected] of cases) {
    const start = new Date(baseMs);
    const end = new Date(baseMs + elapsedMs);
    const startSnapshot = start.getTime();
    const endSnapshot = end.getTime();
    assert.equal(formatAttendanceDuration(start, end), expected);
    // Input Date instances remain unmutated
    assert.equal(start.getTime(), startSnapshot);
    assert.equal(end.getTime(), endSnapshot);
  }

  // Zero duration & negative duration protection
  assert.equal(
    formatAttendanceDuration(
      "2026-12-24T09:00:00.000Z",
      "2026-12-24T09:00:00.000Z",
    ),
    "0s",
  );
  assert.equal(
    formatAttendanceDuration(
      "2026-12-24T09:05:00.000Z",
      "2026-12-24T09:00:00.000Z",
    ),
    "0s",
  );

  // Invalid and missing timestamps fail safely
  assert.equal(formatAttendanceDuration(null, "2026-12-24T09:05:00.000Z"), "—");
  assert.equal(
    formatAttendanceDuration(undefined, "2026-12-24T09:05:00.000Z"),
    "—",
  );
  assert.equal(formatAttendanceDuration("", "2026-12-24T09:05:00.000Z"), "—");
  assert.equal(
    formatAttendanceDuration("not-a-date", "2026-12-24T09:05:00.000Z"),
    "—",
  );
  assert.equal(
    formatAttendanceDuration(
      new Date("invalid"),
      "2026-12-24T09:05:00.000Z",
    ),
    "—",
  );
  assert.equal(
    formatAttendanceDuration("2026-12-24T09:00:00.000Z", "invalid"),
    "—",
  );

  // Active break handling (null endTime & synced fallback reference time)
  assert.equal(
    formatAttendanceDuration("2026-12-24T09:58:59.623Z", null),
    "Active",
  );
  assert.equal(
    formatAttendanceDuration("2026-12-24T09:58:59.623Z", null, {
      fallbackEndTime: "2026-12-24T09:59:44.800Z",
    }),
    "45s",
  );

  // Exact production Personal Break example in Asia/Kolkata:
  // start = 2026-12-24T09:58:59.623Z -> 03:28:59 PM IST
  // end   = 2026-12-24T10:00:59.383Z -> 03:30:59 PM IST
  // elapsed = 119.760s -> 1m 59s, while persisted FLOOR durationMinutes = 1
  assert.equal(
    formatAttendanceTimeWithSeconds("2026-12-24T09:58:59.623Z", "Asia/Kolkata"),
    "03:28:59 PM",
  );
  assert.equal(
    formatAttendanceTimeWithSeconds("2026-12-24T10:00:59.383Z", "Asia/Kolkata"),
    "03:30:59 PM",
  );

  const personalDisplay = formatBreakSessionDisplay(
    {
      type: "PERSONAL",
      startTime: "2026-12-24T09:58:59.623Z",
      endTime: "2026-12-24T10:00:59.383Z",
      durationMinutes: 1,
    },
    { timeZone: "Asia/Kolkata" },
  );
  assert.equal(
    personalDisplay.summaryText,
    "Personal Break 03:28:59 PM\u201303:30:59 PM (1m 59s)",
  );
  assert.equal(personalDisplay.elapsedLabel, "1m 59s");
  assert.equal(personalDisplay.completedMinutesLabel, "1m");
  // Persisted business aggregate remains 1m
  assert.equal(formatMinutesDuration(1), "1m");

  // All break types & active break formatting
  const breakSamples = [
    {
      type: "LUNCH" as const,
      startTime: "2026-12-24T07:30:00.000Z",
      endTime: "2026-12-24T07:45:30.000Z",
      durationMinutes: 15,
      expectedType: "Lunch Break",
      expectedElapsed: "15m 30s",
    },
    {
      type: "TEA" as const,
      startTime: "2026-12-24T10:30:00.000Z",
      endTime: "2026-12-24T10:30:40.000Z",
      durationMinutes: 0,
      expectedType: "Tea Break",
      expectedElapsed: "40s",
    },
    {
      type: "OTHER" as const,
      startTime: "2026-12-24T11:00:00.000Z",
      endTime: null,
      durationMinutes: null,
      expectedType: "Other Break",
      expectedElapsed: "2m 5s",
    },
  ];
  for (const sample of breakSamples) {
    const formatted = formatBreakSessionDisplay(sample, {
      timeZone: "Asia/Kolkata",
      activeReferenceTime: "2026-12-24T11:02:05.900Z",
    });
    assert.equal(formatted.typeLabel, sample.expectedType);
    assert.equal(formatted.elapsedLabel, sample.expectedElapsed);
  }

  // UI reuse checks across ESS, HR Reports/Calendar, and pages
  const punchCardSrc = readSrc(
    "src/features/hr/attendance/components/AttendancePunchClockCard.tsx",
  );
  assert.ok(punchCardSrc.includes("formatBreakSessionDisplay"));
  assert.ok(punchCardSrc.includes("completed mins"));

  const reportsSrc = readSrc(
    "src/features/hr/attendance/components/AttendanceReportsSection.tsx",
  );
  assert.ok(reportsSrc.includes("formatBreakSessionDisplay"));

  const essPageSrc = readSrc("src/app/(protected)/attendance/page.tsx");
  const hrPageSrc = readSrc("src/app/(protected)/hr/attendance/page.tsx");
  assert.ok(essPageSrc.includes("breakReferenceTime"));
  assert.ok(hrPageSrc.includes("breakReferenceTime"));
});

test("11. Shared late formatter renders exact hours cleanly and prevents Late 0m across HR, Manager, and ESS", async () => {
  const { formatMinutesDuration } = await import(
    "../src/schemas/attendance.schema.ts"
  );
  const { formatLateDurationLabel } = await import(
    "../src/features/hr/attendance/attendanceUiHelpers.ts"
  );
  assert.equal(formatMinutesDuration(null), "0m");
  assert.equal(formatMinutesDuration(undefined), "0m");
  assert.equal(formatMinutesDuration(-10), "0m");
  assert.equal(formatMinutesDuration(0), "0m");
  assert.equal(formatMinutesDuration(1), "1m");
  assert.equal(formatMinutesDuration(5), "5m");
  assert.equal(formatMinutesDuration(60), "1h");
  assert.equal(formatMinutesDuration(120), "2h");
  assert.equal(formatMinutesDuration(192), "3h 12m");

  assert.equal(formatLateDurationLabel(false, 0), "On time");
  assert.equal(formatLateDurationLabel(true, 0), "On time");
  assert.equal(formatLateDurationLabel(true, null), "On time");
  assert.equal(formatLateDurationLabel(true, -5), "On time");
  assert.equal(formatLateDurationLabel(false, 0, false), "—");
  assert.equal(formatLateDurationLabel(true, 1), "Late 1m");
  assert.equal(formatLateDurationLabel(true, 5), "Late 5m");
  assert.equal(formatLateDurationLabel(true, 60), "Late 1h");
  assert.equal(formatLateDurationLabel(true, 192), "Late 3h 12m");
});
