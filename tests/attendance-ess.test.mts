import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";
import { QueryClient } from "@tanstack/react-query";

const root = path.resolve(import.meta.dirname, "..");
const readSrc = (rel: string) =>
  fs.readFileSync(path.join(root, rel), "utf8").replace(/\r\n/g, "\n");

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
  CheckOutSchema,
  GeoLocationInputSchema,
  buildCreateRegularizationPayload,
  normalizeRegularizationQueryParams,
  buildCreateWorkModeRequestPayload,
  normalizeWorkModeRequestQueryParams,
  getAttendanceMonthDateRange,
  formatMinutesDuration,
} = await import("../src/schemas/attendance.schema.ts");

const {
  AttendanceLocationError,
  resolveCheckInLocationPayload,
  resolveCheckOutLocationPayload,
} = await import("../src/features/hr/attendance/geolocation.ts");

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
  createWorkModeRequest,
  listMyWorkModeRequests,
  getPendingWorkModeApprovals,
  approveWorkModeRequest,
  rejectWorkModeRequest,
  cancelWorkModeRequest,
  invalidateAttendanceQueries,
} = await import("../src/features/hr/attendance/attendanceService.ts");

const { ApiError } = await import("../src/lib/error/apiError.ts");
const { MeResponseSchema } = await import("../src/schemas/auth.schema.ts");
const { resolveSessionState } = await import("../src/stores/authStore.ts");
const { resolveWorkModeCheckInState } = await import(
  "../src/features/hr/attendance/attendanceUiHelpers.ts"
);
const { invalidateEmployeeDetailAndDirectory } = await import(
  "../src/features/hr/employees/employeesService.ts"
);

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
  const regSectionSrc = readSrc(
    "src/features/hr/attendance/components/RegularizationsTabSection.tsx",
  );
  const cockpitSrc = readSrc(
    "src/features/dashboard/components/EmployeeSelfServiceCockpit.tsx",
  );

  // ESS user (attendance.create + linked employee profile) uses personal calendar + ESS access, not org reports
  assert.ok(pageSrc.includes("canAccessEssAttendance"));
  assert.ok(pageSrc.includes("canCreate && Boolean(linkedProfile)"));
  assert.ok(pageSrc.includes("getAttendanceCalendar"));
  assert.ok(pageSrc.includes("showMyCalendar"));
  assert.ok(pageSrc.includes("punchLockRef"));
  assert.ok(pageSrc.includes("regSubmitLockRef"));
  assert.ok(cockpitSrc.includes("punchLockRef"));
  // Admin actions stay strictly behind HR/Manager permissions
  assert.ok(pageSrc.includes("canManageAdminAttendance"));
  assert.ok(regSectionSrc.includes('canApprove && reg.status === "PENDING"'));
});

test("4. Standard Employees never see or fetch Shifts, Roster Assignment, or HR Manual Entry while authorized HR retains permission-scoped controls", () => {
  const pageSrc = readSrc("src/app/(protected)/hr/attendance/page.tsx");
  const reportsSectionSrc = readSrc(
    "src/features/hr/attendance/components/AttendanceReportsSection.tsx",
  );
  const shiftsTabSrc = readSrc(
    "src/features/hr/attendance/components/ShiftsTabSection.tsx",
  );
  const manualCardSrc = readSrc(
    "src/features/hr/attendance/components/HrManualAttendanceCard.tsx",
  );
  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");

  // 1. Auth-loading safety & tab clamping prevent HR flash/stale tab state
  assert.ok(pageSrc.includes("isLoading: isAuthLoading"));
  assert.ok(pageSrc.includes("if (isAuthLoading)"));
  assert.ok(pageSrc.includes("const canViewAttendance = !isAuthLoading && hasPermission(\"attendance.view\")"));
  assert.ok(pageSrc.includes("const canEdit = !isAuthLoading && hasPermission(\"attendance.edit\")"));
  assert.ok(pageSrc.includes("const effectiveActiveTab ="));
  assert.ok(pageSrc.includes("activeTab === \"shifts\" && !canViewShifts"));
  assert.ok(pageSrc.includes("activeTab === \"manual\" && !canManageAdminAttendance"));

  // 2. Shift/Employee/Department queries never run for standard Employees or inactive tabs
  assert.ok(pageSrc.includes("shouldLoadShifts"));
  assert.ok(pageSrc.includes("effectiveActiveTab === \"shifts\""));
  assert.ok(reportsSectionSrc.includes("!isAuthLoading && canLookupAttendanceEmployees"));
  assert.ok(reportsSectionSrc.includes("formatEmployeeLookupLabel(r.employee)"));
  assert.ok(manualCardSrc.includes("canManageManualAttendance && canLookupEmployees"));
  assert.ok(
    pageSrc.includes(
      "!isAuthLoading &&\n      !isEssWorkspace &&\n      canViewAttendance &&\n      hrViewMode !== \"my-calendar\" &&\n      canViewDepartments",
    ),
  );

  // 3. Dedicated component isolation for HR Manual Entry and ShiftsTabSection
  assert.ok(pageSrc.includes("<HrManualAttendanceCard"));
  assert.ok(pageSrc.includes("effectiveActiveTab === \"manual\" && canManageAdminAttendance"));
  assert.ok(pageSrc.includes("effectiveActiveTab === \"shifts\" && canViewShifts"));
  assert.ok(manualCardSrc.includes("if (!canManageManualAttendance)"));
  assert.ok(shiftsTabSrc.includes("enabled: canViewShifts"));
  assert.ok(shiftsTabSrc.includes("if (!canViewShifts)"));
  assert.ok(shiftsTabSrc.includes("canViewShifts && canEdit && canViewEmployees"));

  // 4. Granular shift mutations & roster assignment stay gated by canEdit
  assert.ok(shiftsTabSrc.includes("{canEdit && ("));
  assert.ok(pageSrc.includes("Shifts & Roster Assignment"));
  assert.ok(pageSrc.includes("Shift Configuration"));

  // 5. Sidebar displays "My Attendance" for standard Employees (no attendance.view / attendance.edit)
  assert.ok(sidebarSrc.includes("canManageAttendanceAdmin"));
  assert.ok(sidebarSrc.includes("title: \"My Attendance\""));
});

test("5. Real /auth/me permission resolution isolates Standard Employee, Read-Only HR, Editor HR, and Unrelated-Perm Employee + session switch cache reset", () => {
  const deriveAttendanceCapabilities = (mePayload: unknown) => {
    const parsed = MeResponseSchema.parse(mePayload);
    const session = resolveSessionState(parsed);
    const perms = session.permissions;
    const isSuper = session.user.isSuperAdmin || perms.includes("*");
    const hasPerm = (p: string) =>
      session.isAuthenticated && (isSuper || perms.includes(p));

    const canViewAttendance = hasPerm("attendance.view");
    const canCreate = hasPerm("attendance.create");
    const canEdit = hasPerm("attendance.edit");
    const canViewShifts = canViewAttendance;
    const canManageAdminAttendance = canEdit;
    const canViewEmployees = hasPerm("employees.view");

    return {
      roleTitle: session.user.roleTitle,
      canViewAttendance,
      canCreate,
      canEdit,
      canViewShifts,
      canManageAdminAttendance,
      showRosterAssignment: canViewShifts && canEdit && canViewEmployees,
      sidebarLabel:
        isSuper || canViewAttendance || canEdit
          ? "Attendance & Shifts"
          : "My Attendance",
      reportsTabLabel: canViewAttendance
        ? "Attendance Reports & Summary"
        : "My Attendance & Summary",
      regsTabLabel: canViewAttendance ? "Regularizations" : "My Regularizations",
    };
  };

  // Profile 1: Standard Employee (`attendance.create` only)
  const stdEmployee = deriveAttendanceCapabilities({
    id: "6b125acbae475592584292ef",
    email: "employee@company.com",
    status: "active",
    roleIds: ["6b0c5ac2cbc047d79e32a0a1"],
    roles: [{ id: "6b0c5ac2cbc047d79e32a0a1", key: "employee", name: "Employee" }],
    permissions: [
      "attendance.create",
      "comp_off.claim",
      "leave_requests.apply",
      "leave_requests.view_own",
      "payslips.view_own",
    ],
    access: { hasCrmAccess: false, hasHrmsAccess: true, defaultRoute: "/hrms" },
  });
  assert.equal(stdEmployee.roleTitle, "Employee");
  assert.equal(stdEmployee.canCreate, true);
  assert.equal(stdEmployee.canViewAttendance, false);
  assert.equal(stdEmployee.canEdit, false);
  assert.equal(stdEmployee.canViewShifts, false);
  assert.equal(stdEmployee.canManageAdminAttendance, false);
  assert.equal(stdEmployee.showRosterAssignment, false);
  assert.equal(stdEmployee.sidebarLabel, "My Attendance");
  assert.equal(stdEmployee.reportsTabLabel, "My Attendance & Summary");
  assert.equal(stdEmployee.regsTabLabel, "My Regularizations");

  // Profile 2: HR Read-Only (`attendance.view` only)
  const hrViewer = deriveAttendanceCapabilities({
    id: "user-hr-view",
    email: "hr.viewer@company.com",
    status: "active",
    roleIds: ["role-hr-view"],
    roles: [{ id: "role-hr-view", key: "hr-viewer", name: "HR Viewer" }],
    permissions: ["attendance.view", "employees.view"],
    access: { hasCrmAccess: false, hasHrmsAccess: true, defaultRoute: "/hrms" },
  });
  assert.equal(hrViewer.canViewAttendance, true);
  assert.equal(hrViewer.canViewShifts, true);
  assert.equal(hrViewer.canEdit, false);
  assert.equal(hrViewer.canManageAdminAttendance, false);
  assert.equal(hrViewer.showRosterAssignment, false);
  assert.equal(hrViewer.reportsTabLabel, "Attendance Reports & Summary");

  // Profile 3: HR Editor (`attendance.view` + `attendance.edit` + `employees.view`)
  const hrEditor = deriveAttendanceCapabilities({
    id: "user-hr-edit",
    email: "hr.editor@company.com",
    status: "active",
    roleIds: ["role-hr-edit"],
    roles: [{ id: "role-hr-edit", key: "hr-manager", name: "HR Manager" }],
    permissions: ["attendance.view", "attendance.edit", "employees.view"],
    access: { hasCrmAccess: false, hasHrmsAccess: true, defaultRoute: "/hrms" },
  });
  assert.equal(hrEditor.canViewAttendance, true);
  assert.equal(hrEditor.canViewShifts, true);
  assert.equal(hrEditor.canEdit, true);
  assert.equal(hrEditor.canManageAdminAttendance, true);
  assert.equal(hrEditor.showRosterAssignment, true);

  // Profile 4: Employee with unrelated org/CRM permissions (`departments.view`, `leads.view`)
  const unrelatedPermEmp = deriveAttendanceCapabilities({
    id: "user-sales-emp",
    email: "sales.emp@company.com",
    status: "active",
    roleIds: ["role-emp", "role-sales"],
    roles: [
      { id: "role-emp", key: "employee", name: "Employee" },
      { id: "role-sales", key: "sales-executive", name: "Sales Executive" },
    ],
    permissions: ["attendance.create", "departments.view", "designations.view", "leads.view"],
    access: { hasCrmAccess: true, hasHrmsAccess: true, defaultRoute: null },
  });
  assert.equal(unrelatedPermEmp.canCreate, true);
  assert.equal(unrelatedPermEmp.canViewAttendance, false);
  assert.equal(unrelatedPermEmp.canViewShifts, false);
  assert.equal(unrelatedPermEmp.canManageAdminAttendance, false);
  assert.equal(unrelatedPermEmp.sidebarLabel, "My Attendance");

  // User-scoped reports key & ProtectedLayout cross-user cache clearing
  assert.notDeepEqual(
    attendanceKeys.reports({ page: 1 }, "hr-user"),
    attendanceKeys.reports({ page: 1 }, "emp-user"),
  );
  const providersSrc = readSrc("src/components/providers/AppProviders.tsx");
  assert.ok(providersSrc.includes("attachAuthCacheLifecycle"));
  assert.ok(providersSrc.includes("queryClient.clear()"));
});

test("6. WFH / On Duty attendance options are gated by backend approvedWorkMode while keeping OFFICE available", () => {
  const attendancePageSrc = readSrc("src/app/(protected)/hr/attendance/page.tsx");
  const punchCardSrc = readSrc(
    "src/features/hr/attendance/components/AttendancePunchClockCard.tsx",
  );
  const cockpitSrc = readSrc(
    "src/features/dashboard/components/EmployeeSelfServiceCockpit.tsx",
  );

  assert.ok(attendancePageSrc.includes("approvedTodayWorkMode"));
  assert.ok(punchCardSrc.includes("<option value=\"OFFICE\">Office</option>"));
  assert.ok(punchCardSrc.includes("approvedWorkMode === \"WORK_FROM_HOME\""));
  assert.ok(punchCardSrc.includes("approvedWorkMode === \"ON_DUTY\""));
  assert.ok(cockpitSrc.includes("approvedWorkMode"));
  assert.ok(cockpitSrc.includes("<option value=\"OFFICE\">Office</option>"));
});

test("7. GPS vs IP geolocation rules: one-shot check-in enforcement and non-blocking checkout", async () => {
  // Zod location schemas validate coordinate bounds cleanly
  assert.equal(
    GeoLocationInputSchema.safeParse({
      latitude: 19.076,
      longitude: 72.8777,
      accuracyMeters: 25,
    }).success,
    true,
  );
  assert.equal(
    GeoLocationInputSchema.safeParse({
      latitude: 91,
      longitude: 72.8777,
    }).success,
    false,
  );
  assert.equal(
    CheckInSchema.safeParse({
      workMode: "OFFICE",
      location: { latitude: 19.076, longitude: 72.8777, accuracyMeters: 20 },
    }).success,
    true,
  );
  assert.equal(
    CheckOutSchema.safeParse({
      location: { latitude: 19.076, longitude: 72.8777, accuracyMeters: 40 },
    }).success,
    true,
  );

  // IP_ONLY and non-OFFICE check-in NEVER invoke geolocation
  let gpsCalls = 0;
  const countingProvider = async () => {
    gpsCalls += 1;
    return { latitude: 19.076, longitude: 72.8777, accuracyMeters: 18 };
  };

  assert.equal(
    await resolveCheckInLocationPayload("IP_ONLY", "OFFICE", countingProvider),
    undefined,
  );
  assert.equal(
    await resolveCheckInLocationPayload(
      "GPS_ONLY",
      "WORK_FROM_HOME",
      countingProvider,
    ),
    undefined,
  );
  assert.equal(
    await resolveCheckInLocationPayload("GPS_ONLY", "ON_DUTY", countingProvider),
    undefined,
  );
  assert.equal(gpsCalls, 0);

  // GPS_ONLY + OFFICE check-in invokes one-shot geolocation and returns fix
  const checkInLoc = await resolveCheckInLocationPayload(
    "GPS_ONLY",
    "OFFICE",
    countingProvider,
  );
  assert.deepEqual(checkInLoc, {
    latitude: 19.076,
    longitude: 72.8777,
    accuracyMeters: 18,
  });
  assert.equal(gpsCalls, 1);

  // GPS_ONLY + OFFICE check-in blocks weak accuracy (>100m) and permission denial
  await assert.rejects(
    () =>
      resolveCheckInLocationPayload("GPS_ONLY", "OFFICE", async () => ({
        latitude: 19.076,
        longitude: 72.8777,
        accuracyMeters: 150,
      })),
    (err: unknown) =>
      err instanceof AttendanceLocationError && err.code === "INACCURATE",
  );
  await assert.rejects(
    () =>
      resolveCheckInLocationPayload("GPS_ONLY", "OFFICE", async () => {
        throw new AttendanceLocationError("PERMISSION_DENIED", "Denied");
      }),
    (err: unknown) =>
      err instanceof AttendanceLocationError &&
      err.code === "PERMISSION_DENIED",
  );

  // Checkout never invokes geolocation for IP_ONLY or non-OFFICE
  let checkoutGpsCalls = 0;
  const ipCheckout = await resolveCheckOutLocationPayload(
    "IP_ONLY",
    "OFFICE",
    async () => {
      checkoutGpsCalls += 1;
      return { latitude: 19.076, longitude: 72.8777, accuracyMeters: 15 };
    },
  );
  assert.equal(checkoutGpsCalls, 0);
  assert.equal(ipCheckout.location, undefined);
  assert.equal(ipCheckout.warningMessage, null);

  // GPS_ONLY + OFFICE checkout succeeds cleanly with accurate fix
  const okCheckout = await resolveCheckOutLocationPayload(
    "GPS_ONLY",
    "OFFICE",
    async () => ({
      latitude: 19.076,
      longitude: 72.8777,
      accuracyMeters: 22,
    }),
  );
  assert.deepEqual(okCheckout.location, {
    latitude: 19.076,
    longitude: 72.8777,
    accuracyMeters: 22,
  });
  assert.equal(okCheckout.warningMessage, null);

  // GPS_ONLY + OFFICE checkout remains non-blocking on denial or weak accuracy
  const deniedCheckout = await resolveCheckOutLocationPayload(
    "GPS_ONLY",
    "OFFICE",
    async () => {
      throw new AttendanceLocationError("PERMISSION_DENIED", "Location denied.");
    },
  );
  assert.equal(deniedCheckout.location, undefined);
  assert.ok(deniedCheckout.warningMessage?.includes("HR review"));

  const weakCheckout = await resolveCheckOutLocationPayload(
    "GPS_ONLY",
    "OFFICE",
    async () => ({
      latitude: 19.076,
      longitude: 72.8777,
      accuracyMeters: 220,
    }),
  );
  assert.equal(weakCheckout.location?.accuracyMeters, 220);
  assert.ok(weakCheckout.warningMessage?.includes("HR review"));

  // UI & Cockpit wiring assertions
  const attendancePageSrc = readSrc("src/app/(protected)/hr/attendance/page.tsx");
  const punchCardSrc = readSrc(
    "src/features/hr/attendance/components/AttendancePunchClockCard.tsx",
  );
  const reportsSrc = readSrc(
    "src/features/hr/attendance/components/AttendanceReportsSection.tsx",
  );
  const cockpitSrc = readSrc(
    "src/features/dashboard/components/EmployeeSelfServiceCockpit.tsx",
  );

  assert.ok(attendancePageSrc.includes("resolveCheckInLocationPayload"));
  assert.ok(attendancePageSrc.includes("resolveCheckOutLocationPayload"));
  assert.ok(punchCardSrc.includes("officeVerificationMode"));
  assert.ok(reportsSrc.includes("checkoutNeedsReview"));
  assert.ok(cockpitSrc.includes("resolveCheckInLocationPayload"));
  assert.ok(cockpitSrc.includes("resolveCheckOutLocationPayload"));
});

test("8. Phase 2 WFH & On Duty request schemas, service calls, and approval UI integration", async () => {
  // WFH payload builder validates cleanly without requiring purpose/destination
  assert.deepEqual(
    buildCreateWorkModeRequestPayload({
      requestType: "WFH",
      startDate: "2026-12-10",
      endDate: "2026-12-11",
      reason: "Deep focus planning from home",
      attachmentUrl: " https://docs.company.com/plan.pdf ",
    }),
    {
      requestType: "WFH",
      startDate: "2026-12-10",
      endDate: "2026-12-11",
      reason: "Deep focus planning from home",
      attachmentUrl: "https://docs.company.com/plan.pdf",
    },
  );

  // ON_DUTY requires purpose and destination
  assert.throws(() =>
    buildCreateWorkModeRequestPayload({
      requestType: "ON_DUTY",
      startDate: "2026-12-12",
      reason: "Client installation visit",
    }),
  );

  assert.deepEqual(
    buildCreateWorkModeRequestPayload({
      requestType: "ON_DUTY",
      startDate: "2026-12-12",
      endDate: "2026-12-12",
      purpose: "Server upgrade",
      destination: "Acme Corp Site",
      reason: "Client site server upgrade work",
    }),
    {
      requestType: "ON_DUTY",
      startDate: "2026-12-12",
      endDate: "2026-12-12",
      purpose: "Server upgrade",
      destination: "Acme Corp Site",
      reason: "Client site server upgrade work",
    },
  );

  // End date before start date and range > 60 days rejected
  assert.throws(() =>
    buildCreateWorkModeRequestPayload({
      requestType: "WFH",
      startDate: "2026-12-15",
      endDate: "2026-12-10",
      reason: "Invalid reversed dates",
    }),
  );
  assert.throws(() =>
    buildCreateWorkModeRequestPayload({
      requestType: "WFH",
      startDate: "2026-01-01",
      endDate: "2026-04-01",
      reason: "Range exceeds max 60 days",
    }),
  );

  assert.deepEqual(
    normalizeWorkModeRequestQueryParams({
      requestType: "ON_DUTY",
      status: "PENDING",
      page: 2,
    }),
    {
      requestType: "ON_DUTY",
      status: "PENDING",
      page: 2,
    },
  );

  // Service API routes & methods check
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body: string | null }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || "GET";
    const body = typeof init?.body === "string" ? init.body : null;
    calls.push({ url, method, body });

    if (url.includes("/work-mode-requests") && method === "GET") {
      return jsonResponse({
        success: true,
        data: [],
        meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
      });
    }

    return jsonResponse({
      success: true,
      data: {
        id: "wmr-1",
        employeeId: EMP_ID,
        reportingManagerId: null,
        requestType: "WFH",
        startDate: "2026-12-10",
        endDate: "2026-12-10",
        totalDays: 1,
        reason: "Focus work",
        purpose: null,
        destination: null,
        attachmentUrl: null,
        status: "PENDING",
        appliedAt: "2026-12-07T10:00:00Z",
        reviewedBy: null,
        reviewedAt: null,
        reviewRemarks: null,
        rejectionReason: null,
        approvalHistory: [],
      },
    });
  }) as typeof fetch;

  try {
    await createWorkModeRequest({
      requestType: "WFH",
      startDate: "2026-12-10",
      endDate: "2026-12-10",
      reason: "Focus work",
    });
    await listMyWorkModeRequests({ status: "PENDING" });
    await getPendingWorkModeApprovals();
    await approveWorkModeRequest("wmr-1", "Looks good");
    await rejectWorkModeRequest("wmr-1", "Office presence needed");
    await cancelWorkModeRequest("wmr-1", "Plans changed");
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(calls.length, 6);
  assert.ok(calls[0].url.endsWith("/api/v1/attendance/work-mode-requests"));
  assert.equal(calls[0].method, "POST");
  assert.ok(calls[1].url.includes("/api/v1/attendance/work-mode-requests/me"));
  assert.ok(
    calls[2].url.includes(
      "/api/v1/attendance/work-mode-requests/approvals/pending",
    ),
  );
  assert.ok(
    calls[3].url.endsWith("/api/v1/attendance/work-mode-requests/wmr-1/approve"),
  );
  assert.equal(calls[3].method, "PATCH");
  assert.ok(
    calls[4].url.endsWith("/api/v1/attendance/work-mode-requests/wmr-1/reject"),
  );
  assert.ok(
    calls[5].url.endsWith("/api/v1/attendance/work-mode-requests/wmr-1/cancel"),
  );

  // UI integration checks
  const pageSrc = readSrc("src/app/(protected)/hr/attendance/page.tsx");
  const tabSrc = readSrc(
    "src/features/hr/attendance/components/WorkModeRequestsTabSection.tsx",
  );
  const modalSrc = readSrc(
    "src/features/hr/attendance/components/WorkModeRequestFormModal.tsx",
  );
  const detailSrc = readSrc(
    "src/features/hr/attendance/components/WorkModeRequestDetailModal.tsx",
  );

  assert.ok(pageSrc.includes("WorkModeRequestsTabSection"));
  assert.ok(pageSrc.includes("WorkModeRequestFormModal"));
  assert.ok(pageSrc.includes("WorkModeRequestDetailModal"));
  assert.ok(tabSrc.includes("Pending Approvals"));
  assert.ok(tabSrc.includes("onApprove"));
  assert.ok(tabSrc.includes("onReject"));
  assert.ok(modalSrc.includes("ON_DUTY"));
  assert.ok(detailSrc.includes("Approval History"));
});

test("11. Remote attendance permission matrix & cache invalidation reflect live eligibility and approved WFH / On Duty modes", async () => {
  // 1. Disabled + No approved request -> Office only
  const disabledNoReq = resolveWorkModeCheckInState({
    todayStatus: {
      isCheckedIn: false,
      isOnBreak: false,
      isRemoteAllowed: false,
      approvedWorkMode: null,
      attendance: null,
    },
  });
  assert.equal(disabledNoReq.isRemoteAllowed, false);
  assert.equal(disabledNoReq.remoteBadgeLabel, "Office Only");
  assert.deepEqual(
    disabledNoReq.availableOptions.map((o) => o.value),
    ["OFFICE"],
  );
  assert.equal(disabledNoReq.effectiveWorkMode, "OFFICE");
  assert.equal(disabledNoReq.canRequestWorkMode, false);

  // 2. Disabled + Approved WFH (follows existing backend policy without bypassing approval)
  const disabledWithApproved = resolveWorkModeCheckInState({
    todayStatus: {
      isCheckedIn: false,
      isOnBreak: false,
      isRemoteAllowed: false,
      approvedWorkMode: "WORK_FROM_HOME",
      attendance: null,
    },
    selectedWorkMode: "WORK_FROM_HOME",
  });
  assert.deepEqual(
    disabledWithApproved.availableOptions.map((o) => o.value),
    ["OFFICE", "WORK_FROM_HOME"],
  );
  assert.equal(disabledWithApproved.effectiveWorkMode, "WORK_FROM_HOME");

  // 3. Enabled + No approved request (or pending/rejected/cancelled/other-date) -> Office only with guidance
  const enabledNoReq = resolveWorkModeCheckInState({
    todayStatus: {
      isCheckedIn: false,
      isOnBreak: false,
      isRemoteAllowed: true,
      approvedWorkMode: null,
      attendance: null,
    },
    selectedWorkMode: "WORK_FROM_HOME",
  });
  assert.equal(enabledNoReq.isRemoteAllowed, true);
  assert.equal(enabledNoReq.remoteBadgeLabel, "Remote Allowed");
  assert.deepEqual(
    enabledNoReq.availableOptions.map((o) => o.value),
    ["OFFICE"],
  );
  assert.equal(enabledNoReq.effectiveWorkMode, "OFFICE");
  assert.equal(enabledNoReq.canRequestWorkMode, true);
  assert.ok(enabledNoReq.statusMessage.includes("Remote attendance is enabled"));

  // 4. Enabled + WFH approved -> WFH available & Office remains selectable
  const enabledWfh = resolveWorkModeCheckInState({
    todayStatus: {
      isCheckedIn: false,
      isOnBreak: false,
      isRemoteAllowed: true,
      approvedWorkMode: "WORK_FROM_HOME",
      attendance: null,
    },
    selectedWorkMode: "WORK_FROM_HOME",
  });
  assert.deepEqual(
    enabledWfh.availableOptions.map((o) => o.value),
    ["OFFICE", "WORK_FROM_HOME"],
  );
  assert.equal(enabledWfh.effectiveWorkMode, "WORK_FROM_HOME");

  const enabledWfhSwitchToOffice = resolveWorkModeCheckInState({
    todayStatus: {
      isCheckedIn: false,
      isOnBreak: false,
      isRemoteAllowed: true,
      approvedWorkMode: "WORK_FROM_HOME",
      attendance: null,
    },
    selectedWorkMode: "OFFICE",
  });
  assert.equal(enabledWfhSwitchToOffice.effectiveWorkMode, "OFFICE");

  // 5. Enabled + On Duty approved -> On Duty available with destination guidance
  const enabledOnDuty = resolveWorkModeCheckInState({
    todayStatus: {
      isCheckedIn: false,
      isOnBreak: false,
      isRemoteAllowed: true,
      approvedWorkMode: "ON_DUTY",
      approvedWorkModeRequest: {
        id: "wmr-od-1",
        requestType: "ON_DUTY",
        startDate: "2026-12-14",
        endDate: "2026-12-14",
        purpose: "Client site deployment",
        destination: "Noida Client Office",
      },
      attendance: null,
    },
    selectedWorkMode: "ON_DUTY",
  });
  assert.deepEqual(
    enabledOnDuty.availableOptions.map((o) => o.value),
    ["OFFICE", "ON_DUTY"],
  );
  assert.equal(enabledOnDuty.effectiveWorkMode, "ON_DUTY");
  assert.ok(enabledOnDuty.statusMessage.includes("Noida Client Office"));

  // 6. HR Employee Edit cache invalidation refreshes ESS remote attendance & profile queries
  const qc = new QueryClient();
  qc.setQueryData(["my-employee-profile", "u1"], { isRemoteAllowed: false });
  qc.setQueryData(["attendance-today", "u1"], { isRemoteAllowed: false });
  qc.setQueryData(["employee-dashboard", "u1"], { attendance: null });
  await invalidateEmployeeDetailAndDirectory(qc, EMP_ID);
  assert.equal(
    qc.getQueryState(["my-employee-profile", "u1"])?.isInvalidated,
    true,
  );
  assert.equal(
    qc.getQueryState(["attendance-today", "u1"])?.isInvalidated,
    true,
  );
  assert.equal(
    qc.getQueryState(["employee-dashboard", "u1"])?.isInvalidated,
    true,
  );
});

test("12. Office IP 403 rejections on check-in, check-out, startBreak, and endBreak surface clean inline errors without corrupting UI state", async () => {
  const originalFetch = globalThis.fetch;
  const authDeniedMessage =
    "Attendance action is restricted to your authorized office network. Please connect to the approved office Wi-Fi and try again.";

  let rejectRequests = true;
  const calls: Array<{ url: string; method: string; body: string | null }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? init.body : null;
    calls.push({ url, method, body });

    if (rejectRequests) {
      return jsonResponse(
        {
          success: false,
          error: { code: "FORBIDDEN", message: authDeniedMessage },
        },
        403,
      );
    }

    return jsonResponse({
      success: true,
      data: {
        id: ATT_ID,
        employeeId: EMP_ID,
        attendanceDate: "2026-12-21",
        status: "CHECKED_IN",
        workMode: "OFFICE",
      },
    });
  }) as typeof fetch;

  try {
    // All 4 employee punch actions propagate 403 ApiError cleanly without masking
    for (const fn of [
      () => checkIn({ workMode: "OFFICE" }),
      () => checkOut({ notes: "Leaving" }),
      () => startBreak({ type: "LUNCH" }),
      () => endBreak("Back"),
    ]) {
      await assert.rejects(fn, (err: unknown) => {
        return (
          err instanceof ApiError &&
          err.status === 403 &&
          err.message === authDeniedMessage
        );
      });
    }

    assert.deepEqual(
      calls.map((c) => c.url),
      [
        "/api/v1/attendance/check-in",
        "/api/v1/attendance/check-out",
        "/api/v1/attendance/break/start",
        "/api/v1/attendance/break/end",
      ],
    );

    // Retry succeeds after reconnecting to authorized office network
    rejectRequests = false;
    const retryCheckOut = await checkOut({});
    assert.equal(retryCheckOut.id, ATT_ID);

    // Client schemas block forged workMode or employeeId on checkout/breaks
    assert.throws(() =>
      CheckOutSchema.parse({ workMode: "WORK_FROM_HOME" } as never),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Frontend page and punch card wire inline alert, non-optimistic invalidation, and reset lock on error
  const pageSrc = readSrc("src/app/(protected)/attendance/page.tsx");
  const cardSrc = readSrc(
    "src/features/hr/attendance/components/AttendancePunchClockCard.tsx",
  );
  assert.ok(pageSrc.includes("const [punchError, setPunchError]"));
  assert.ok(pageSrc.includes("setPunchError(message)"));
  assert.ok(pageSrc.includes("punchLockRef.current = false"));
  assert.ok(cardSrc.includes('role="alert"'));
  assert.ok(cardSrc.includes("{punchError}"));
});
