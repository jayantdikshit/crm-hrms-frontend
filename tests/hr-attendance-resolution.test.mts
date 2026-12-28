import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ts from "typescript";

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
          path.join(root, "src", rel, "index.tsx"),
        ];
        for (const candidate of candidates) {
          if (fs.existsSync(candidate)) {
            return nextResolve(pathToFileURL(candidate).href, context);
          }
        }
      } else if (
        (specifier.startsWith("./") || specifier.startsWith("../")) &&
        !path.extname(specifier) &&
        context.parentURL?.startsWith("file:")
      ) {
        const parentDir = path.dirname(fileURLToPath(context.parentURL));
        const candidates = [
          path.resolve(parentDir, `${specifier}.ts`),
          path.resolve(parentDir, `${specifier}.tsx`),
          path.resolve(parentDir, specifier, "index.ts"),
          path.resolve(parentDir, specifier, "index.tsx"),
        ];
        for (const candidate of candidates) {
          if (fs.existsSync(candidate)) {
            return nextResolve(pathToFileURL(candidate).href, context);
          }
        }
      }
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      if (url.endsWith(".tsx")) {
        const filePath = fileURLToPath(url);
        const sourceText = fs.readFileSync(filePath, "utf8");
        const transpiled = ts.transpileModule(sourceText, {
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

const { ApiError } = await import("../src/lib/error/apiError.ts");
const {
  buildResolveAttendancePayload,
  formatIsoToZonedDateTimeLocal,
  HR_RESOLUTION_SOURCE,
  HrResolveAttendanceFormSchema,
  parseZonedDateTimeLocal,
  validateResolveAttendanceBusinessRules,
} = await import("../src/schemas/attendance.schema.ts");
const {
  canResolveAttendanceRow,
  classifyResolveAttendanceError,
  isHrResolvedAttendance,
} = await import("../src/features/hr/attendance/attendanceUiHelpers.ts");
const {
  invalidateAttendanceResolutionQueries,
  resolveAttendanceRecord,
} = await import("../src/features/hr/attendance/attendanceService.ts");
const { AttendanceReportsSection } = await import(
  "../src/features/hr/attendance/components/AttendanceReportsSection.tsx"
);
const { HrResolveAttendanceModal } = await import(
  "../src/features/hr/attendance/components/HrResolveAttendanceModal.tsx"
);
const { HrAttendanceDetailModal } = await import(
  "../src/features/hr/attendance/components/HrAttendanceDetailModal.tsx"
);

function buildSampleRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: "676000000000000000000101",
    employeeId: "676000000000000000000201",
    employee: {
      id: "676000000000000000000201",
      employeeId: "676000000000000000000201",
      employeeCode: "WEB/2026/07",
      firstName: "Asha",
      lastName: "Verma",
    },
    attendanceDate: "2026-12-10",
    date: "2026-12-10T00:00:00.000Z",
    shiftId: "676000000000000000000301",
    shiftSnapshot: {
      name: "Day Shift",
      code: "DAY",
      startTime: "09:30",
      endTime: "18:30",
      isOvernight: false,
      gracePeriodMinutes: 30,
      breakDurationMinutes: 60,
      minWorkMinutesForFullDay: 480,
      minWorkMinutesForHalfDay: 240,
      overtimeThresholdMinutes: 480,
    },
    checkInTime: null,
    checkOutTime: null,
    status: "ABSENT",
    workMode: "OFFICE",
    breaks: [],
    totalBreakMinutes: 0,
    totalWorkMinutes: 0,
    isLate: false,
    lateMinutes: 0,
    isEarlyDeparture: false,
    earlyDepartureMinutes: 0,
    overtimeMinutes: 0,
    regularizationId: null,
    deletedAt: null,
    ...overrides,
  };
}

test("1. Action visibility: shows Resolve Attendance only for non-deleted ABSENT/INCOMPLETE rows with ATTENDANCE_EDIT in HR Reports", () => {
  assert.equal(
    canResolveAttendanceRow({
      canEditAttendance: true,
      showMyCalendar: false,
      record: { status: "ABSENT", deletedAt: null },
    }),
    true,
  );
  assert.equal(
    canResolveAttendanceRow({
      canEditAttendance: true,
      showMyCalendar: false,
      record: { status: "INCOMPLETE", deletedAt: null },
    }),
    true,
  );

  for (const status of [
    "PRESENT",
    "HALF_DAY",
    "REGULARIZED",
    "ON_LEAVE",
    "WEEK_OFF",
    "HOLIDAY",
    "CHECKED_IN",
    "ON_BREAK",
    "LATE",
  ] as const) {
    assert.equal(
      canResolveAttendanceRow({
        canEditAttendance: true,
        showMyCalendar: false,
        record: { status, deletedAt: null },
      }),
      false,
      `Expected ${status} not to allow HR resolution`,
    );
  }

  assert.equal(
    canResolveAttendanceRow({
      canEditAttendance: false,
      showMyCalendar: false,
      record: { status: "ABSENT", deletedAt: null },
    }),
    false,
  );
  assert.equal(
    canResolveAttendanceRow({
      canEditAttendance: true,
      showMyCalendar: true,
      record: { status: "ABSENT", deletedAt: null },
    }),
    false,
  );
  assert.equal(
    canResolveAttendanceRow({
      canEditAttendance: true,
      showMyCalendar: false,
      record: { status: "ABSENT", deletedAt: "2026-12-11T00:00:00.000Z" },
    }),
    false,
  );

  // Rendered table row verification via SSR markup
  const baseProps = {
    canViewAttendance: true,
    allowMyCalendarToggle: true,
    canViewEmployees: true,
    canLookupAttendanceEmployees: true,
    canViewDepartments: true,
    canCreate: false,
    canEditAttendance: true,
    isAuthLoading: false,
    hrViewMode: "reports" as const,
    onHrViewModeChange: () => {},
    showMyCalendar: false,
    startDate: "2026-12-01",
    endDate: "2026-12-15",
    onStartDateChange: () => {},
    onEndDateChange: () => {},
    employeeFilter: "",
    onEmployeeFilterChange: () => {},
    deptFilter: "",
    onDeptFilterChange: () => {},
    statusFilter: "",
    onStatusFilterChange: () => {},
    workModeFilter: "" as const,
    onWorkModeFilterChange: () => {},
    lateFilter: "" as const,
    onLateFilterChange: () => {},
    summaryMonth: 12,
    summaryYear: 2026,
    onSummaryMonthChange: () => {},
    onSummaryYearChange: () => {},
    hasActiveFilters: false,
    onResetFilters: () => {},
    onSyncWithSummaryMonth: () => {},
    departments: [],
    canFetchSummary: false,
    summaryData: null,
    loadingSummary: false,
    isSummaryError: false,
    summaryError: null,
    onRetrySummary: () => {},
    reportsMeta: { total: 1, page: 1, limit: 20, totalPages: 1 },
    reportsPage: 1,
    onReportsPageChange: () => {},
    loadingReports: false,
    fetchingReports: false,
    isReportsError: false,
    reportsError: null,
    onRetryReports: () => {},
    calendarRecords: [],
    loadingCalendar: false,
    fetchingCalendar: false,
    isCalendarError: false,
    calendarError: null,
    onRetryCalendar: () => {},
    onOpenRegularize: () => {},
    onOpenResolveAttendance: () => {},
    onOpenAttendanceDetails: () => {},
  };

  const reportsQueryClient = new QueryClient();
  const renderReportsHtml = (
    overrideProps: Partial<typeof baseProps> & { reports: unknown[] },
  ) =>
    renderToStaticMarkup(
      React.createElement(
        QueryClientProvider,
        { client: reportsQueryClient },
        React.createElement(AttendanceReportsSection, {
          ...baseProps,
          ...overrideProps,
        } as never),
      ),
    );

  const absentHtml = renderReportsHtml({
    reports: [buildSampleRecord({ status: "ABSENT" })],
  });
  assert.ok(absentHtml.includes("Resolve Attendance"));

  const presentResolvedHtml = renderReportsHtml({
    reports: [
      buildSampleRecord({
        status: "PRESENT",
        resolutionSource: HR_RESOLUTION_SOURCE,
        resolutionReason: "Verified biometric punch log",
      }),
    ],
  });
  assert.equal(presentResolvedHtml.includes("Resolve Attendance"), false);
  assert.ok(presentResolvedHtml.includes("HR Resolved"));
  assert.ok(presentResolvedHtml.includes("Details"));

  const noPermHtml = renderReportsHtml({
    canEditAttendance: false,
    reports: [buildSampleRecord({ status: "INCOMPLETE" })],
  });
  assert.equal(noPermHtml.includes("Resolve Attendance"), false);

  // ESS & Manager workspaces must never expose HR resolution
  const essPageSrc = readSrc("src/app/(protected)/attendance/page.tsx");
  assert.equal(essPageSrc.includes("resolveAttendanceRecord"), false);
  assert.equal(essPageSrc.includes("onOpenResolveAttendance"), false);

  const managerTeamSrc = readSrc(
    "src/features/dashboard/components/ManagerTeamAttendanceSection.tsx",
  );
  assert.equal(managerTeamSrc.includes("resolveAttendanceRecord"), false);
  assert.equal(managerTeamSrc.includes("Resolve Attendance"), false);
});

test("2. Form validation enforces timestamps, overnight support, break rules, reason sanitization, and payload contract", () => {
  const fixedNowMs = Date.parse("2026-12-28T10:00:00+05:30");

  // Missing check-in / checkout
  const missingResult = HrResolveAttendanceFormSchema.safeParse({
    checkInTime: "",
    checkOutTime: "",
    breaks: [],
    workMode: "OFFICE",
    reason: "",
  });
  assert.equal(missingResult.success, false);
  const missingPaths = missingResult.error.issues.map((i) => i.path.join("."));
  assert.ok(missingPaths.includes("checkInTime"));
  assert.ok(missingPaths.includes("checkOutTime"));
  assert.ok(missingPaths.includes("reason"));

  // Reason HTML strip < 5 chars & > 300 chars
  const shortReason = HrResolveAttendanceFormSchema.safeParse({
    checkInTime: "2026-12-10T09:30",
    checkOutTime: "2026-12-10T18:30",
    breaks: [],
    workMode: "OFFICE",
    reason: "<b>hi</b>",
  });
  assert.equal(shortReason.success, false);

  const longReason = HrResolveAttendanceFormSchema.safeParse({
    checkInTime: "2026-12-10T09:30",
    checkOutTime: "2026-12-10T18:30",
    breaks: [],
    workMode: "OFFICE",
    reason: "x".repeat(301),
  });
  assert.equal(longReason.success, false);

  // >3 breaks
  const fourBreaks = HrResolveAttendanceFormSchema.safeParse({
    checkInTime: "2026-12-10T09:30",
    checkOutTime: "2026-12-10T18:30",
    breaks: [1, 2, 3, 4].map((n) => ({
      startTime: `2026-12-10T1${n}:00`,
      endTime: `2026-12-10T1${n}:10`,
      type: "PERSONAL",
      note: "",
    })),
    workMode: "OFFICE",
    reason: "Valid five char reason",
  });
  assert.equal(fourBreaks.success, false);

  // Checkout before check-in
  const revCheck = validateResolveAttendanceBusinessRules(
    {
      checkInTime: "2026-12-10T18:30",
      checkOutTime: "2026-12-10T09:30",
      breaks: [],
      workMode: "OFFICE",
      reason: "Manager confirmed shift hours",
    },
    { attendanceDate: "2026-12-10", timeZone: "Asia/Kolkata", nowMs: fixedNowMs },
  );
  assert.equal(revCheck.valid, false);
  if (!revCheck.valid) assert.equal(revCheck.field, "checkOutTime");

  // Future timestamp rejected
  const futureCheck = validateResolveAttendanceBusinessRules(
    {
      checkInTime: "2026-12-29T09:30",
      checkOutTime: "2026-12-29T18:30",
      breaks: [],
      workMode: "OFFICE",
      reason: "Future check",
    },
    { attendanceDate: "2026-12-29", timeZone: "Asia/Kolkata", nowMs: fixedNowMs },
  );
  assert.equal(futureCheck.valid, false);

  // Invalid break (outside check-out)
  const breakOutOfBounds = validateResolveAttendanceBusinessRules(
    {
      checkInTime: "2026-12-10T09:30",
      checkOutTime: "2026-12-10T18:30",
      breaks: [
        {
          startTime: "2026-12-10T18:00",
          endTime: "2026-12-10T18:45",
          type: "TEA",
          note: "",
        },
      ],
      workMode: "OFFICE",
      reason: "Verified with team lead",
    },
    { attendanceDate: "2026-12-10", timeZone: "Asia/Kolkata", nowMs: fixedNowMs },
  );
  assert.equal(breakOutOfBounds.valid, false);
  if (!breakOutOfBounds.valid) {
    assert.equal(breakOutOfBounds.field, "breaks.0.endTime");
  }

  // Overlapping breaks rejected
  const overlappingBreaks = validateResolveAttendanceBusinessRules(
    {
      checkInTime: "2026-12-10T09:30",
      checkOutTime: "2026-12-10T18:30",
      breaks: [
        {
          startTime: "2026-12-10T13:00",
          endTime: "2026-12-10T13:45",
          type: "LUNCH",
          note: "",
        },
        {
          startTime: "2026-12-10T13:30",
          endTime: "2026-12-10T14:00",
          type: "TEA",
          note: "",
        },
      ],
      workMode: "OFFICE",
      reason: "Overlapping break guard test",
    },
    { attendanceDate: "2026-12-10", timeZone: "Asia/Kolkata", nowMs: fixedNowMs },
  );
  assert.equal(overlappingBreaks.valid, false);
  if (!overlappingBreaks.valid) {
    assert.equal(overlappingBreaks.field, "breaks.1.startTime");
  }

  // Overnight shift payload with branch timezone & next-day break + checkout
  const overnightPayload = buildResolveAttendancePayload(
    {
      checkInTime: "2026-12-10T22:00",
      checkOutTime: "2026-12-11T07:00",
      breaks: [
        {
          startTime: "2026-12-11T02:00",
          endTime: "2026-12-11T02:30",
          type: "LUNCH",
          note: "  <b>Night canteen</b>  ",
        },
      ],
      workMode: "WORK_FROM_HOME",
      reason: "  <i>Attendance verified</i> using manager confirmation.  ",
    },
    {
      attendanceDate: "2026-12-10",
      timeZone: "Asia/Kolkata",
      nowMs: fixedNowMs,
      branchId: "676000000000000000000401",
      shiftSnapshot: {
        name: "Night Shift",
        code: "NIGHT",
        startTime: "22:00",
        endTime: "07:00",
        isOvernight: true,
      },
    },
  );

  assert.deepEqual(overnightPayload, {
    checkInTime: "2026-12-10T22:00:00+05:30",
    checkOutTime: "2026-12-11T07:00:00+05:30",
    breaks: [
      {
        startTime: "2026-12-11T02:00:00+05:30",
        endTime: "2026-12-11T02:30:00+05:30",
        type: "LUNCH",
        note: "Night canteen",
      },
    ],
    workMode: "WORK_FROM_HOME",
    branchId: "676000000000000000000401",
    reason: "Attendance verified using manager confirmation.",
  });

  // Non-local timezone round-trip (America/New_York EST = -05:00 in Dec)
  const nyParsed = parseZonedDateTimeLocal("2026-12-10T09:30", "America/New_York");
  assert.equal(nyParsed?.offsetIso, "2026-12-10T09:30:00-05:00");
  assert.equal(
    formatIsoToZonedDateTimeLocal("2026-12-10T14:30:00.000Z", "America/New_York"),
    "2026-12-10T09:30",
  );
});

test("3. API service integration, HTTP error classification, and targeted query invalidation", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method?: string; body?: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    calls.push({
      url,
      method: init?.method,
      body: typeof init?.body === "string" ? init.body : undefined,
    });
    return new Response(
      JSON.stringify({
        success: true,
        data: buildSampleRecord({
          status: "PRESENT",
          checkInTime: "2026-12-10T09:30:00+05:30",
          checkOutTime: "2026-12-10T18:30:00+05:30",
          totalBreakMinutes: 0,
          effectiveBreakMinutes: 60,
          totalWorkMinutes: 480,
          resolutionSource: HR_RESOLUTION_SOURCE,
          resolutionReason: "Verified attendance",
        }),
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    const updated = await resolveAttendanceRecord("676000000000000000000101", {
      checkInTime: "2026-12-10T09:30:00+05:30",
      checkOutTime: "2026-12-10T18:30:00+05:30",
      breaks: [],
      workMode: "OFFICE",
      reason: "Verified attendance",
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "/api/v1/attendance/676000000000000000000101/resolve");
    assert.equal(calls[0].method, "PATCH");
    assert.equal(updated.status, "PRESENT");
    assert.equal(isHrResolvedAttendance(updated), true);
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Error classification checks
  assert.equal(
    classifyResolveAttendanceError(new ApiError({ status: 400, message: "Bad punches" })).title,
    "Validation failed",
  );
  assert.equal(
    classifyResolveAttendanceError(new ApiError({ status: 403, message: "Cross-branch access denied" })).title,
    "Permission or branch access denied",
  );
  const notFound = classifyResolveAttendanceError(
    new ApiError({ status: 404, message: "Not found" }),
  );
  assert.equal(notFound.requiresRefresh, true);

  const payrollConflict = classifyResolveAttendanceError(
    new ApiError({ status: 409, message: "Falls within FINALIZED payroll period" }),
  );
  assert.equal(payrollConflict.title, "Locked by payroll period");
  assert.equal(payrollConflict.requiresRefresh, false);

  const concurrentConflict = classifyResolveAttendanceError(
    new ApiError({ status: 409, message: "Modified concurrently" }),
  );
  assert.equal(concurrentConflict.title, "Concurrent update conflict");
  assert.equal(concurrentConflict.requiresRefresh, true);

  const serverErr = classifyResolveAttendanceError(
    new ApiError({ status: 500, message: "Internal error" }),
  );
  assert.equal(serverErr.isRetryable, true);

  // Query invalidation scope
  const invalidatedKeys: unknown[][] = [];
  const fakeQueryClient = {
    invalidateQueries: async (opts: { queryKey: unknown[] }) => {
      invalidatedKeys.push(opts.queryKey);
    },
  } as never;

  await invalidateAttendanceResolutionQueries(fakeQueryClient);
  const serialized = invalidatedKeys.map((k) => JSON.stringify(k));
  assert.ok(serialized.includes(JSON.stringify(["attendance-reports"])));
  assert.ok(serialized.includes(JSON.stringify(["attendance-summary"])));
  assert.ok(serialized.includes(JSON.stringify(["attendance-calendar"])));
  assert.ok(serialized.includes(JSON.stringify(["attendance-today"])));
  assert.ok(serialized.includes(JSON.stringify(["hr-dashboard"])));
  assert.ok(serialized.includes(JSON.stringify(["payroll-periods", "attendance-summary"])));
  assert.ok(serialized.includes(JSON.stringify(["payroll-periods", "review-summary"])));
  assert.equal(serialized.includes(JSON.stringify(["employees"])), false);
});

test("4. Resolution modal and detail modal render read-only context, warnings, duplicate-submit guard, and audit metadata", () => {
  const queryClient = new QueryClient();
  const incompleteRec = buildSampleRecord({
    status: "INCOMPLETE",
    checkInTime: "2026-12-10T04:00:00.000Z",
    checkOutTime: null,
  });

  const modalHtml = renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: queryClient },
      React.createElement(HrResolveAttendanceModal, {
        isOpen: true,
        record: incompleteRec as never,
        departments: [],
        canViewEmployees: false,
        canViewBranches: false,
        isSubmitting: false,
        onClose: () => {},
        onSubmit: async () => {},
        onRefreshRecord: async () => {},
      }),
    ),
  );
  assert.ok(
    modalHtml.includes(
      "Resolving attendance will update the employee&#x27;s attendance record. Verify the actual working times before submitting.",
    ) ||
      modalHtml.includes(
        "Resolving attendance will update the employee's attendance record. Verify the actual working times before submitting.",
      ),
  );
  assert.ok(modalHtml.includes("Asha Verma"));
  assert.ok(modalHtml.includes("WEB/2026/07"));
  assert.ok(modalHtml.includes("Day Shift (09:30–18:30)"));
  assert.ok(modalHtml.includes("Review &amp; Resolve"));

  const modalSrc = readSrc(
    "src/features/hr/attendance/components/HrResolveAttendanceModal.tsx",
  );
  assert.ok(modalSrc.includes("submitLockRef"));
  assert.ok(modalSrc.includes("confirmingPayload"));
  assert.ok(modalSrc.includes("showUnsavedPrompt"));

  const detailHtml = renderToStaticMarkup(
    React.createElement(HrAttendanceDetailModal, {
      isOpen: true,
      record: buildSampleRecord({
        status: "PRESENT",
        checkInTime: "2026-12-10T04:00:00.000Z",
        checkOutTime: "2026-12-10T13:00:00.000Z",
        totalWorkMinutes: 480,
        totalBreakMinutes: 30,
        effectiveBreakMinutes: 60,
        resolutionSource: HR_RESOLUTION_SOURCE,
        resolutionReason: "Verified biometric punch log",
        resolvedBy: "676000000000000000000999",
        resolvedAt: "2026-12-28T06:00:00.000Z",
      }) as never,
      onClose: () => {},
    }),
  );
  assert.ok(detailHtml.includes("HR Resolved"));
  assert.ok(detailHtml.includes("HR Resolution Audit Metadata"));
  assert.ok(detailHtml.includes("676000000000000000000999"));
  assert.ok(detailHtml.includes("Verified biometric punch log"));
});
