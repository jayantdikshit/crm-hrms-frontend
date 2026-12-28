import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";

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

const { PERMISSIONS } = await import("../src/lib/permissions/permissions.ts");
const {
  evaluateCapabilities,
  evaluateWorkspaceState,
  evaluateHomeDashboardDispatch,
} = await import("../src/lib/workspace/workspaceState.ts");
const {
  evaluateManagerDashboardCapabilities,
  buildManagerTeamRosterRows,
  MANAGER_ATTENDANCE_KPI_CARDS,
  resolveNextAttendanceCategory,
  resolveAttendanceRowBadgeMeta,
  formatActiveBreakSummary,
  resolvePendingKpiCardState,
  MANAGER_EMPLOYMENT_STATUS_OPTIONS,
  formatManagerEmploymentStatusLabel,
  getManagerEmploymentStatusVariant,
  formatManagerEmploymentTypeLabel,
  formatManagerJoiningDate,
} = await import("../src/features/dashboard/managerDashboardUtils.ts");

function makePermHelpers(
  perms: readonly string[],
  isSuperAdmin = false,
  isAuthenticated = true,
) {
  const permSet = new Set(perms);
  const hasPermission = (p: string) =>
    isAuthenticated && (isSuperAdmin || permSet.has("*") || permSet.has(p));
  const hasAnyPermission = (...ps: string[]) => ps.some(hasPermission);
  return { hasPermission, hasAnyPermission };
}

test("1. Manager with multiple direct reports derives team roster and window leave status strictly from /leaves/calendar/team", () => {
  const rows = buildManagerTeamRosterRows({
    managerId: "emp-mgr",
    startDate: "2026-12-01",
    endDate: "2026-12-31",
    teamMembers: [
      {
        _id: "emp-1",
        employeeCode: "EMP-0101",
        firstName: "Asha",
        lastName: "Rao",
      },
      {
        id: "emp-2",
        employeeCode: "EMP-0102",
        firstName: "Vikram",
        lastName: "Nair",
      },
      {
        _id: "emp-3",
        employeeCode: "EMP-0103",
        firstName: "Neha",
        lastName: "Patel",
      },
    ],
    leaves: [
      {
        id: "lr-1",
        employeeId: "emp-1",
        leaveTypeSnapshot: { name: "Casual Leave", code: "CL" },
        startDate: "2026-12-10",
        endDate: "2026-12-11",
        totalDays: 2,
        status: "APPROVED",
      },
      {
        id: "lr-2",
        employeeId: "emp-2",
        leaveTypeSnapshot: { name: "Earned Leave", code: "EL" },
        startDate: "2026-12-18",
        endDate: "2026-12-19",
        totalDays: 2,
        status: "PENDING",
      },
    ],
    holidays: [
      { id: "hol-1", name: "Christmas", date: "2026-12-25", type: "PUBLIC" },
    ],
  });

  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], {
    id: "emp-1",
    employeeCode: "EMP-0101",
    firstName: "Asha",
    lastName: "Rao",
    fullName: "Asha Rao",
    leaveStatus: "APPROVED_LEAVE",
    leaveCountInWindow: 1,
    latestLeaveSummary: "CL: 2026-12-10 → 2026-12-11",
  });
  assert.equal(rows[1]?.leaveStatus, "PENDING_LEAVE");
  assert.equal(rows[2]?.leaveStatus, "AVAILABLE");
  assert.equal(rows[2]?.latestLeaveSummary, null);
});

test("2 & 3. Manager with zero direct reports and no pending approvals resolves empty cleanly", () => {
  const rows = buildManagerTeamRosterRows({
    managerId: "emp-mgr",
    startDate: "2026-12-01",
    endDate: "2026-12-31",
    teamMembers: [],
    leaves: [],
    holidays: [],
  });
  assert.deepEqual(rows, []);

  const shellSrc = readSrc(
    "src/features/dashboard/components/ManagerWorkspaceShell.tsx",
  );
  const myTeamSrc = readSrc(
    "src/features/dashboard/components/ManagerMyTeamSection.tsx",
  );
  assert.ok(
    myTeamSrc.includes("No direct reports are currently assigned to you."),
  );
  assert.ok(shellSrc.includes("No pending team leave requests."));
});

test("4 & 5. Leave approval permissions gate Approve/Reject actions without blocking read-only pending view", () => {
  const withApproval = makePermHelpers([
    PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM,
    PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
    PERMISSIONS.LEAVE_REQUESTS_APPROVE,
    PERMISSIONS.LEAVE_REQUESTS_REJECT,
    PERMISSIONS.LEAVE_REQUESTS_VIEW_TEAM,
  ]);

  const capsApproved = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...withApproval,
  });

  assert.equal(capsApproved.canQueryTeamApis, true);
  assert.equal(capsApproved.canViewTeamCalendar, true);
  assert.equal(capsApproved.canViewPendingLeaveApprovals, true);
  assert.equal(capsApproved.canApproveLeave, true);
  assert.equal(capsApproved.canRejectLeave, true);
  assert.equal(capsApproved.canViewLeaveRequestDetail, true);

  const withoutApproval = makePermHelpers([
    PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM,
    PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
  ]);
  const capsReadOnly = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...withoutApproval,
  });

  assert.equal(capsReadOnly.canViewPendingLeaveApprovals, true);
  assert.equal(capsReadOnly.canApproveLeave, false);
  assert.equal(capsReadOnly.canRejectLeave, false);
  assert.equal(capsReadOnly.canViewLeaveRequestDetail, true);
});

test("6 & 7. Comp-Off review works for team-scoped managers and suppresses org-wide fetch for HR+Manager", () => {
  // Scenario 6: Pure manager with comp_off.view_team + comp_off.review
  const mgrCompOff = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...makePermHelpers([
      PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM,
      PERMISSIONS.COMP_OFF_VIEW_TEAM,
      PERMISSIONS.COMP_OFF_REVIEW,
    ]),
  });
  assert.equal(mgrCompOff.canViewTeamCompOff, true);
  assert.equal(mgrCompOff.hasOrgCompOffView, false);
  assert.equal(mgrCompOff.canFetchScopedTeamCompOff, true);
  assert.equal(mgrCompOff.canReviewCompOff, true);

  // Scenario 7a: Manager with comp_off.view_team WITHOUT comp_off.review
  const mgrCompOffReadOnly = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...makePermHelpers([
      PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM,
      PERMISSIONS.COMP_OFF_VIEW_TEAM,
    ]),
  });
  assert.equal(mgrCompOffReadOnly.canFetchScopedTeamCompOff, true);
  assert.equal(mgrCompOffReadOnly.canReviewCompOff, false);

  // Scenario 7b: Manager without any comp_off.view_team
  const mgrNoCompOff = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...makePermHelpers([
      PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM,
      PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
    ]),
  });
  assert.equal(mgrNoCompOff.canViewTeamCompOff, false);
  assert.equal(mgrNoCompOff.canFetchScopedTeamCompOff, false);

  // HR + Manager holding comp_off.view/leaves.view can fetch /leaves/comp-off?scope=team safely in Manager Dashboard
  const hrPlusManager = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...makePermHelpers([
      PERMISSIONS.EMPLOYEES_VIEW,
      PERMISSIONS.COMP_OFF_VIEW_TEAM,
      PERMISSIONS.COMP_OFF_VIEW,
      PERMISSIONS.COMP_OFF_REVIEW,
    ]),
  });
  assert.equal(hrPlusManager.canViewTeamCompOff, true);
  assert.equal(hrPlusManager.hasOrgCompOffView, true);
  assert.equal(hrPlusManager.canFetchScopedTeamCompOff, true);
});

test("8. Security & strict exclusions: unlinked/restricted guard, no /employees/lookup usage, no HR admin/payroll/ESS duplication", () => {
  // Missing linked employee profile blocks team API queries safely
  const unlinked = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: false,
    ...makePermHelpers([
      PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM,
      PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
      PERMISSIONS.COMP_OFF_VIEW_TEAM,
    ]),
  });
  assert.equal(unlinked.canQueryTeamApis, false);
  assert.equal(unlinked.canFetchScopedTeamCompOff, false);

  // Restricted HRMS lifecycle blocks team API queries safely
  const restricted = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: true,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...makePermHelpers([
      PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM,
      PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
    ]),
  });
  assert.equal(restricted.canQueryTeamApis, false);

  const shellSrc = readSrc(
    "src/features/dashboard/components/ManagerWorkspaceShell.tsx",
  );
  // Must NEVER use unsafe /employees/lookup or org-wide leave requests or HR/ESS admin components
  assert.equal(shellSrc.includes("AsyncEmployeeSelect"), false);
  assert.equal(shellSrc.includes("/employees/lookup"), false);
  assert.equal(shellSrc.includes("listEmployees"), false);
  assert.equal(shellSrc.includes("listLeaveRequests"), false);
  assert.equal(shellSrc.includes("getOrganizationLeaveCalendar"), false);
  assert.equal(shellSrc.includes("BalanceOperationsSection"), false);
  assert.equal(shellSrc.includes("LeaveTypesTabSection"), false);
  assert.equal(shellSrc.includes("HolidayFormModal"), false);
  assert.equal(shellSrc.includes("EmployeeSelfServiceCockpit"), false);
  assert.equal(shellSrc.includes("HrOperationsPanel"), false);
  assert.equal(shellSrc.includes("/hr/payroll"), false);

  // Reuses existing manager-scoped APIs and leave/comp-off review modals
  assert.ok(shellSrc.includes("getTeamLeaveCalendar"));
  assert.ok(shellSrc.includes("getPendingLeaveApprovals"));
  assert.ok(shellSrc.includes("listCompOff"));
  assert.ok(shellSrc.includes("ApproveLeaveModal"));
  assert.ok(shellSrc.includes("RejectLeaveModal"));
  assert.ok(shellSrc.includes("LeaveRequestDetailModal"));
  assert.ok(shellSrc.includes("CompOffReviewModal"));
  assert.ok(shellSrc.includes("CompOffDetailModal"));
  assert.ok(shellSrc.includes("canViewEmployees={false}"));
});

test("9, 10, 11 & 12. HR, ESS, CRM, and Super Admin workspace behaviors remain completely unchanged", () => {
  const resolveDispatch = (params: {
    isSuperAdmin?: boolean;
    hasHrmsAccess?: boolean;
    hasCrmAccess?: boolean;
    canViewMyProfile?: boolean;
    permissions: string[];
    activeWorkspace: "hr" | "manager" | "ess" | "crm" | null;
  }) => {
    const isSuperAdmin = params.isSuperAdmin ?? false;
    const hasHrmsAccess = params.hasHrmsAccess ?? false;
    const hasCrmAccess = params.hasCrmAccess ?? false;
    const caps = evaluateCapabilities({
      isAuthenticated: true,
      isSuperAdmin,
      hasHrmsAccess,
      hasCrmAccess,
      permissions: params.permissions,
    });
    const ws = evaluateWorkspaceState({
      isAuthenticated: true,
      userId: "u-1",
      isSuperAdmin,
      isHrAdmin: isSuperAdmin || caps.hasHrAdminPermissions,
      hasHrCapability: caps.hasHrCapability,
      hasManagerCapability: caps.hasManagerCapability,
      isEmployee: caps.hasEssCapability,
      hasEssCapability: caps.hasEssCapability,
      hasHrmsAccess,
      hasCrmAccess,
      hasCrmPermissions: caps.hasCrmPermissions,
      isHrmsRestricted: false,
      canViewMyProfile: params.canViewMyProfile ?? false,
      activeWorkspace: params.activeWorkspace,
      workspaceUserId: params.activeWorkspace ? "u-1" : null,
    });
    return evaluateHomeDashboardDispatch({
      isAuthenticated: true,
      isSuperAdmin,
      isHrAdmin: isSuperAdmin || caps.hasHrAdminPermissions,
      isManager: caps.hasManagerCapability,
      isEmployee: caps.hasEssCapability,
      hasHrmsAccess,
      hasCrmAccess,
      isHrmsRestricted: false,
      isCheckingHrmsEligibility: false,
      isResolvingWorkspace: false,
      requiresWorkspaceSelection: ws.requiresWorkspaceSelection,
      effectiveWorkspace: ws.effectiveWorkspace,
      availableWorkspaces: ws.availableWorkspaces,
      canAccessHrWorkspace: ws.canAccessHrWorkspace,
      canAccessManagerWorkspace: ws.canAccessManagerWorkspace,
      canAccessEssWorkspace: ws.canAccessEssWorkspace,
      canAccessCrmWorkspace: ws.canAccessCrmWorkspace,
    });
  };

  // HR unchanged
  const hrDispatch = resolveDispatch({
    hasHrmsAccess: true,
    permissions: [
      PERMISSIONS.EMPLOYEES_VIEW,
      PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM,
    ],
    activeWorkspace: "hr",
  });
  assert.equal(hrDispatch.mode, "HR");
  assert.equal(hrDispatch.showHrDashboard, true);
  assert.equal(hrDispatch.showManagerDashboard, false);

  // ESS unchanged
  const essDispatch = resolveDispatch({
    hasHrmsAccess: true,
    canViewMyProfile: true,
    permissions: [
      PERMISSIONS.ATTENDANCE_CREATE,
      PERMISSIONS.LEAVE_REQUESTS_APPLY,
    ],
    activeWorkspace: "ess",
  });
  assert.equal(essDispatch.mode, "ESS");
  assert.equal(essDispatch.showEssDashboard, true);
  assert.equal(essDispatch.showManagerDashboard, false);

  // CRM unchanged
  const crmDispatch = resolveDispatch({
    hasCrmAccess: true,
    permissions: [PERMISSIONS.DEALS_VIEW, PERMISSIONS.LEADS_VIEW],
    activeWorkspace: "crm",
  });
  assert.equal(crmDispatch.mode, "CRM");
  assert.equal(crmDispatch.showCrmDashboard, true);
  assert.equal(crmDispatch.showManagerDashboard, false);

  // Super Admin unchanged
  const saDispatch = resolveDispatch({
    isSuperAdmin: true,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    permissions: ["*"],
    activeWorkspace: null,
  });
  assert.equal(saDispatch.mode, "SUPER_ADMIN");
  assert.equal(saDispatch.showSuperAdminDashboard, true);
  assert.equal(saDispatch.showManagerDashboard, false);
});

test("13. ManagerWorkspaceShell renders accessible loading skeletons and explicit KPI error states instead of '...' or silent 0, and refreshes eligibility", () => {
  const shellSrc = readSrc(
    "src/features/dashboard/components/ManagerWorkspaceShell.tsx",
  );
  const myProfileHookSrc = readSrc(
    "src/features/employee-profile/hooks/useMyEmployeeProfile.ts",
  );

  // Never render ambiguous raw ellipsis string in KPI cards
  assert.equal(shellSrc.includes('? "…"'), false);
  assert.ok(shellSrc.includes('aria-label="Loading direct reports count"'));
  assert.ok(shellSrc.includes('aria-label="Loading active team count"'));
  assert.ok(shellSrc.includes('aria-label="Loading pending leave approvals"'));
  assert.ok(shellSrc.includes("isManagerDashboardError ? ("));
  assert.ok(shellSrc.includes("isCalendarError ? ("));
  assert.ok(shellSrc.includes("isPendingError &&"));
  assert.ok(shellSrc.includes("Unable to load team overview"));
  assert.ok(shellSrc.includes("void retryEligibility();"));
  assert.ok(myProfileHookSrc.includes("refetchOnWindowFocus: true"));
});

test("14. ManagerWorkspaceShell integrates Pending WFH / On Duty Approvals cleanly with scope=team, error propagation, and role/HR boundaries", async () => {
  const { getPendingWorkModeApprovals, workModeRequestKeys } =
    await import("../src/features/hr/attendance/attendanceService.ts");
  const { normalizeWorkModeRequestQueryParams } =
    await import("../src/schemas/attendance.schema.ts");

  // Capability matrix for Manager Work Mode Approvals
  const mgrPermHelpers = makePermHelpers([
    PERMISSIONS.ATTENDANCE_CREATE,
    PERMISSIONS.LEAVE_REQUESTS_APPROVE,
  ]);
  const mgrCaps = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...mgrPermHelpers,
  });
  assert.equal(mgrCaps.canViewTeamWorkModeApprovals, true);
  assert.equal(mgrCaps.canReviewWorkModeApprovals, true);
  assert.equal(mgrCaps.canFetchScopedTeamWorkMode, true);

  // Without attendance permissions -> hidden & disabled
  const noAttnPermHelpers = makePermHelpers([
    PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM,
  ]);
  const noAttnCaps = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...noAttnPermHelpers,
  });
  assert.equal(noAttnCaps.canViewTeamWorkModeApprovals, false);
  assert.equal(noAttnCaps.canFetchScopedTeamWorkMode, false);

  // View-only manager -> sees pending list but cannot approve/reject
  const viewOnlyHelpers = makePermHelpers([PERMISSIONS.ATTENDANCE_VIEW]);
  const viewOnlyCaps = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...viewOnlyHelpers,
  });
  assert.equal(viewOnlyCaps.canViewTeamWorkModeApprovals, true);
  assert.equal(viewOnlyCaps.canReviewWorkModeApprovals, false);

  // Schema normalizes scope=team / scope=org
  assert.deepEqual(
    normalizeWorkModeRequestQueryParams({ scope: "team", page: 1, limit: 10 }),
    { scope: "team", page: 1, limit: 10 },
  );
  assert.deepEqual(normalizeWorkModeRequestQueryParams({ scope: "org" }), {
    scope: "org",
  });

  // Query keys isolate user identity & scope
  const k1 = workModeRequestKeys.pending("mgr-a", {
    scope: "team",
    page: 1,
    limit: 10,
  });
  const k2 = workModeRequestKeys.pending("mgr-b", {
    scope: "team",
    page: 1,
    limit: 10,
  });
  const k3 = workModeRequestKeys.pending("mgr-a", {
    scope: "org",
    page: 1,
    limit: 10,
  });
  assert.notDeepEqual(k1, k2);
  assert.notDeepEqual(k1, k3);

  // Service sends scope=team and propagates 403 instead of swallowing as empty 0
  const originalFetch = globalThis.fetch;
  const calledUrls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calledUrls.push(url);
    if (calledUrls.length === 1) {
      return new Response(
        JSON.stringify({
          success: true,
          data: [],
          meta: { total: 0, page: 1, limit: 10, totalPages: 0 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return new Response(
      JSON.stringify({ message: "Forbidden: team scope required" }),
      { status: 403, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    const okRes = await getPendingWorkModeApprovals({
      scope: "team",
      page: 1,
      limit: 10,
    });
    assert.deepEqual(okRes.data, []);
    assert.ok(calledUrls[0].includes("scope=team"));

    await assert.rejects(
      () => getPendingWorkModeApprovals({ scope: "org" }),
      (err: unknown) =>
        Boolean(
          err &&
          typeof err === "object" &&
          "status" in err &&
          (err as { status?: number }).status === 403,
        ),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  // ManagerWorkspaceShell UI & boundary assertions
  const shellSrc = readSrc(
    "src/features/dashboard/components/ManagerWorkspaceShell.tsx",
  );
  assert.ok(shellSrc.includes("Pending WFH / On Duty"));
  assert.ok(shellSrc.includes("Pending WFH / On Duty Approvals"));
  assert.ok(shellSrc.includes("getPendingWorkModeApprovals(wmrPendingParams"));
  assert.ok(shellSrc.includes('scope: "team"'));
  assert.ok(shellSrc.includes("WorkModeRequestDetailModal"));
  assert.ok(shellSrc.includes("approveWorkModeRequest"));
  assert.ok(shellSrc.includes("rejectWorkModeRequest"));
  assert.ok(shellSrc.includes("invalidateWorkModeRequestQueries"));
  assert.ok(shellSrc.includes("No pending WFH or On Duty requests."));
  assert.ok(
    shellSrc.includes("Please provide a rejection reason (min 5 characters)."),
  );
  assert.ok(
    shellSrc.includes("Unable to load pending WFH / On Duty approvals:"),
  );
  assert.equal(shellSrc.includes('scope: "org"'), false);
  assert.equal(shellSrc.includes("listWorkModeRequests"), false);
});

test("Manager Workspace Pending Attendance Regularizations capabilities, isolation & review handling", async () => {
  const { evaluateManagerDashboardCapabilities } =
    await import("../src/features/dashboard/managerDashboardUtils.ts");
  const {
    attendanceKeys,
    approveRegularization,
    listRegularizations,
    rejectRegularization,
  } = await import("../src/features/hr/attendance/attendanceService.ts");

  const managerCaps = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    hasPermission: (p) => p === "attendance.create",
    hasAnyPermission: (...ps) => ps.includes("attendance.create"),
  });
  assert.equal(managerCaps.canViewTeamRegularizations, true);
  assert.equal(managerCaps.canReviewTeamRegularizations, true);
  assert.equal(managerCaps.canFetchScopedTeamRegularizations, true);

  const restrictedCaps = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: true,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: false,
    hasPermission: () => true,
    hasAnyPermission: () => true,
  });
  assert.equal(restrictedCaps.canFetchScopedTeamRegularizations, false);

  const teamRegKey = attendanceKeys.regularizations("user-mgr-1", {
    scope: "team",
    status: "PENDING",
    page: 1,
    limit: 10,
  });
  assert.equal(teamRegKey[0], "attendance-regularizations");
  assert.equal(teamRegKey[1], "user-mgr-1");
  assert.deepEqual(teamRegKey[2], {
    scope: "team",
    status: "PENDING",
    page: 1,
    limit: 10,
  });

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/reg-403/approve")) {
      return new Response(
        JSON.stringify({
          success: false,
          message:
            "You are not authorized to approve this employee regularization request",
        }),
        { status: 403, headers: { "content-type": "application/json" } },
      );
    }
    if (url.includes("/reg-409/reject")) {
      return new Response(
        JSON.stringify({
          success: false,
          message: "Regularization request has already been processed",
        }),
        { status: 409, headers: { "content-type": "application/json" } },
      );
    }
    if (url.includes("scope=team")) {
      return new Response(
        JSON.stringify({
          success: true,
          data: [],
          meta: { total: 0, page: 1, limit: 10, totalPages: 1 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return new Response(
      JSON.stringify({
        success: false,
        message: "Active linked employee profile required",
      }),
      { status: 403, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    const res = await listRegularizations({
      scope: "team",
      status: "PENDING",
      page: 1,
      limit: 10,
    });
    assert.deepEqual(res.data, []);

    await assert.rejects(
      () => listRegularizations({ scope: "org" }),
      /Active linked employee profile required/,
    );
    await assert.rejects(
      () => approveRegularization("reg-403", "Approved"),
      /not authorized/,
    );
    await assert.rejects(
      () => rejectRegularization("reg-409", "Rejected"),
      /already been processed/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  const shellSrc = readSrc(
    "src/features/dashboard/components/ManagerWorkspaceShell.tsx",
  );
  assert.ok(shellSrc.includes("Pending Regularizations"));
  assert.ok(shellSrc.includes("Pending Attendance Regularizations"));
  assert.ok(shellSrc.includes("listRegularizations(regPendingParams"));
  assert.ok(shellSrc.includes("RegularizationDetailModal"));
  assert.ok(shellSrc.includes("resolveRegularizationRowActionState"));
  assert.ok(shellSrc.includes("approveRegularization("));
  assert.ok(shellSrc.includes("rejectRegularization("));
  assert.ok(shellSrc.includes("invalidateAttendanceQueries(queryClient)"));
  assert.ok(shellSrc.includes("regSubmitLockRef"));
  assert.ok(
    shellSrc.includes("Unable to load pending attendance regularizations:"),
  );
  assert.ok(
    shellSrc.includes("Enter at least 3 characters explaining the rejection."),
  );
  assert.equal(shellSrc.includes('scope: "org"'), false);
});

test("16. Manager Dashboard Overview API service, decoupled KPI helpers, pagination clamping, and manager cache invalidation", async () => {
  const {
    getManagerDashboard,
    getManagerTodayAttendance,
    managerDashboardKeys,
  } = await import("../src/features/dashboard/dashboardService.ts");
  const { clampQueuePage, resolveManagerOverviewCounts } =
    await import("../src/features/dashboard/managerDashboardUtils.ts");
  const { invalidateLeaveEssQueries, invalidateCompOffQueries } =
    await import("../src/features/hr/leaves/leavesService.ts");
  const { invalidateAttendanceQueries, invalidateWorkModeRequestQueries } =
    await import("../src/features/hr/attendance/attendanceService.ts");
  const { QueryClient } = await import("@tanstack/react-query");

  // 1) Pure decoupled overview helper
  assert.deepEqual(resolveManagerOverviewCounts(null), {
    totalDirectReports: null,
    activeTeamMembers: null,
    pendingApprovalEmployees: 0,
    separatedEmployees: 0,
  });

  const sampleOverview = {
    teamOverview: {
      totalDirectReports: 7,
      activeTeamMembers: 5,
      pendingApprovalEmployees: 1,
      separatedEmployees: 1,
    },
    todayAttendance: {
      attendanceDate: "2026-12-22",
      activeTeamMembers: 5,
      eligibleTeamMembers: 5,
      present: 3,
      currentlyCheckedIn: 2,
      onBreak: 0,
      late: 1,
      onLeave: 1,
      absent: 0,
      incomplete: 0,
      notCheckedIn: 1,
      weeklyOffOrHoliday: 0,
      evaluatedAt: "2026-12-22T06:00:00.000Z",
      semantics: {
        presentIncludesLate: true,
        lateIsOverlapCount: true,
        overlappingMetrics: ["late", "currentlyCheckedIn", "onBreak"],
        mutuallyExclusiveStates: [
          "present",
          "incomplete",
          "absent",
          "onLeave",
          "weeklyOffOrHoliday",
          "notCheckedIn",
        ],
      },
    },
    pendingApprovals: {
      leaveRequests: 2,
      workModeRequests: 1,
      regularizations: 1,
      compOffRequests: 0,
      expenseApprovals: null,
    },
    metadata: {
      generatedAt: "2026-12-22T06:00:00.000Z",
      defaultTimezone: "Asia/Kolkata",
    },
  };

  assert.deepEqual(resolveManagerOverviewCounts(sampleOverview), {
    totalDirectReports: 7,
    activeTeamMembers: 5,
    pendingApprovalEmployees: 1,
    separatedEmployees: 1,
  });

  // 2) Queue pagination clamping
  assert.equal(clampQueuePage(1, 3), 1);
  assert.equal(clampQueuePage(2, 1), 1);
  assert.equal(clampQueuePage(4, 2), 2);
  assert.equal(clampQueuePage(2, 0), 1);
  assert.equal(clampQueuePage(2, undefined), 2);

  // 3) User-scoped cache key & HTTP contract + 403 propagation
  assert.notDeepEqual(
    managerDashboardKeys.detail("mgr-1"),
    managerDashboardKeys.detail("mgr-2"),
  );

  const calls: string[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    calls.push(url);
    if (url.endsWith("/dashboard/manager")) {
      return new Response(
        JSON.stringify({ success: true, data: sampleOverview }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url.endsWith("/dashboard/manager/attendance/today")) {
      return new Response(
        JSON.stringify({
          success: false,
          message:
            "Manager dashboard access requires at least one active direct report.",
        }),
        { status: 403, headers: { "content-type": "application/json" } },
      );
    }
    return new Response(JSON.stringify({ success: false }), { status: 404 });
  }) as typeof fetch;

  try {
    const overview = await getManagerDashboard();
    assert.equal(overview.teamOverview.totalDirectReports, 7);
    assert.equal(overview.todayAttendance?.late, 1);
    assert.equal(
      calls.some((c) => c.endsWith("/dashboard/manager")),
      true,
    );

    await assert.rejects(
      () => getManagerTodayAttendance(),
      /at least one active direct report/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 4) Mutation invalidation refreshes Manager Dashboard cache key across all modules
  const qc = new QueryClient();
  const mgrKey = managerDashboardKeys.detail("mgr-1");
  for (const invalidateFn of [
    () => invalidateLeaveEssQueries(qc, { requestId: "req-1" }),
    () => invalidateCompOffQueries(qc, { scope: "hr" }),
    () => invalidateWorkModeRequestQueries(qc),
    () => invalidateAttendanceQueries(qc),
  ]) {
    qc.setQueryData(mgrKey, sampleOverview);
    assert.equal(qc.getQueryState(mgrKey)?.isInvalidated, false);
    await invalidateFn();
    assert.equal(qc.getQueryState(mgrKey)?.isInvalidated, true);
  }
  qc.clear();
});

test("17. ManagerWorkspaceShell source integrates /dashboard/manager, Today Attendance Summary, manager remark string, and pagination clamps", () => {
  const shellSrc = readSrc(
    "src/features/dashboard/components/ManagerWorkspaceShell.tsx",
  );
  assert.ok(shellSrc.includes("getManagerDashboard("));
  assert.ok(shellSrc.includes("managerDashboardKeys.detail("));
  assert.ok(shellSrc.includes("Total Direct Reports"));
  assert.ok(shellSrc.includes("Active Team Members"));
  assert.ok(shellSrc.includes("Today&apos;s Team Attendance"));
  assert.ok(shellSrc.includes('data-testid="manager-today-attendance-card"'));
  assert.ok(shellSrc.includes('"Approved by manager"'));
  assert.equal(shellSrc.includes("Approved by HR/Manager"), false);
  assert.ok(
    shellSrc.includes(
      "clampQueuePage(pendingPage, pendingRes?.meta?.totalPages)",
    ),
  );
  assert.ok(
    shellSrc.includes(
      "clampQueuePage(wmrPage, wmrPendingRes?.meta?.totalPages)",
    ),
  );
  assert.ok(
    shellSrc.includes(
      "clampQueuePage(regPage, regPendingRes?.meta?.totalPages)",
    ),
  );
  assert.ok(
    shellSrc.includes(
      "clampQueuePage(compOffPage, compOffRes?.meta?.totalPages)",
    ),
  );
  assert.ok(shellSrc.includes("resolvePendingKpiCardState("));
  assert.ok(shellSrc.includes('data-testid="manager-no-queues-empty"'));
  assert.equal(shellSrc.includes("expenseApprovals"), false);
});

test("18. Employee-wise team attendance KPI mapping, toggle, break formatting, API contract, and cache isolation", async () => {
  const {
    managerDashboardKeys,
    getManagerTodayTeamAttendance,
    invalidateManagerDashboardQueries,
  } = await import("../src/features/dashboard/dashboardService.ts");
  const { QueryClient } = await import("@tanstack/react-query");

  // 1) All 9 KPI cards map cleanly and support click-toggle back to ALL
  assert.deepEqual(
    MANAGER_ATTENDANCE_KPI_CARDS.map((c) => c.category),
    [
      "PRESENT",
      "ARRIVED_LATE",
      "CHECKED_IN_NOW",
      "ON_BREAK",
      "ON_LEAVE",
      "NOT_CHECKED_IN",
      "ABSENT",
      "INCOMPLETE",
      "OFF_HOLIDAY",
    ],
  );
  assert.equal(resolveNextAttendanceCategory("ALL", "ON_BREAK"), "ON_BREAK");
  assert.equal(resolveNextAttendanceCategory("ON_BREAK", "ON_BREAK"), "ALL");
  assert.equal(resolveNextAttendanceCategory("ON_BREAK", "PRESENT"), "PRESENT");

  // 2) Active break formatting + missing break/timestamp safety
  const breakSummary = formatActiveBreakSummary({
    attendanceStatus: "ON_BREAK",
    totalBreakMinutes: 15,
    states: {
      isPresent: true,
      isLate: false,
      isCheckedInNow: false,
      isOnBreak: true,
      isOnLeave: false,
      isNotCheckedIn: false,
      isAbsent: false,
      isIncomplete: false,
      isWeeklyOffOrHoliday: false,
      isBeforeShift: false,
    },
    activeBreak: {
      startTime: "2026-12-22T07:30:00.000Z",
      type: "LUNCH",
      elapsedMinutes: 25,
    },
  });
  assert.equal(breakSummary.hasActiveBreak, true);
  assert.equal(breakSummary.elapsedLabel, "25m");
  assert.equal(breakSummary.typeLabel, "Lunch Break");
  assert.ok(breakSummary.startTimeLabel && breakSummary.startTimeLabel !== "—");

  // With synchronized query referenceTime and Asia/Kolkata timezone, renders seconds-precision elapsed duration
  const syncedBreakSummary = formatActiveBreakSummary(
    {
      attendanceStatus: "ON_BREAK",
      totalBreakMinutes: 1,
      states: {
        isPresent: true,
        isLate: false,
        isCheckedInNow: false,
        isOnBreak: true,
        isOnLeave: false,
        isNotCheckedIn: false,
        isAbsent: false,
        isIncomplete: false,
        isWeeklyOffOrHoliday: false,
        isBeforeShift: false,
      },
      activeBreak: {
        startTime: "2026-12-24T09:58:59.623Z",
        type: "PERSONAL",
        elapsedMinutes: 1,
      },
    },
    {
      referenceTime: "2026-12-24T10:00:59.383Z",
      timeZone: "Asia/Kolkata",
    },
  );
  assert.equal(syncedBreakSummary.elapsedLabel, "1m 59s");
  assert.equal(syncedBreakSummary.closedTotalLabel, "1m");
  assert.equal(syncedBreakSummary.startTimeLabel, "03:28:59 PM");
  assert.equal(syncedBreakSummary.typeLabel, "Personal Break");

  const nonBreakSummary = formatActiveBreakSummary({
    attendanceStatus: "CHECKED_IN",
    totalBreakMinutes: 0,
    states: {
      isPresent: true,
      isLate: false,
      isCheckedInNow: true,
      isOnBreak: false,
      isOnLeave: false,
      isNotCheckedIn: false,
      isAbsent: false,
      isIncomplete: false,
      isWeeklyOffOrHoliday: false,
      isBeforeShift: false,
    },
    activeBreak: null,
  });
  assert.equal(nonBreakSummary.hasActiveBreak, false);
  assert.equal(nonBreakSummary.startTimeLabel, null);

  // 3) Row status badges including BEFORE_SHIFT, NOT_CHECKED_IN, and HALF_DAY leave placeholder
  assert.deepEqual(
    resolveAttendanceRowBadgeMeta({
      attendanceStatus: null,
      category: "BEFORE_SHIFT",
      states: {
        isPresent: false,
        isLate: false,
        isCheckedInNow: false,
        isOnBreak: false,
        isOnLeave: false,
        isNotCheckedIn: false,
        isAbsent: false,
        isIncomplete: false,
        isWeeklyOffOrHoliday: false,
        isBeforeShift: true,
      },
    }),
    { label: "Before Shift", variant: "secondary" },
  );
  assert.deepEqual(
    resolveAttendanceRowBadgeMeta({
      attendanceStatus: "HALF_DAY",
      category: "ON_LEAVE",
      states: {
        isPresent: false,
        isLate: false,
        isCheckedInNow: false,
        isOnBreak: false,
        isOnLeave: true,
        isNotCheckedIn: false,
        isAbsent: false,
        isIncomplete: false,
        isWeeklyOffOrHoliday: false,
        isBeforeShift: false,
      },
    }),
    { label: "Half Day (On Leave)", variant: "secondary" },
  );

  // 4) User-scoped TanStack Query keys isolate Manager A & Manager B across filter/search/page/date
  assert.notDeepEqual(
    managerDashboardKeys.teamAttendanceToday("mgr-1", {
      attendanceDate: "2026-12-22",
      category: "ON_BREAK",
      search: "Aarav",
      page: 1,
      limit: 25,
    }),
    managerDashboardKeys.teamAttendanceToday("mgr-2", {
      attendanceDate: "2026-12-22",
      category: "ON_BREAK",
      search: "Aarav",
      page: 1,
      limit: 25,
    }),
  );

  const requestedUrls: string[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    requestedUrls.push(url);
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          items: [],
          meta: {
            page: 2,
            limit: 25,
            total: 0,
            totalPages: 0,
            hasNextPage: false,
            hasPreviousPage: true,
          },
        },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    const controller = new AbortController();
    const res = await getManagerTodayTeamAttendance(
      { category: "ON_BREAK", search: "  emp001  ", page: 2, limit: 25 },
      { signal: controller.signal },
    );
    assert.equal(res.meta.page, 2);
    assert.ok(
      requestedUrls[0]?.includes(
        "/dashboard/manager/attendance/today/employees",
      ),
    );
    assert.ok(requestedUrls[0]?.includes("category=ON_BREAK"));
    assert.ok(requestedUrls[0]?.includes("search=emp001"));
    assert.ok(requestedUrls[0]?.includes("page=2"));
    assert.ok(requestedUrls[0]?.includes("limit=25"));
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 5) Capability gate: leave-only approver lacks canViewTodayAttendance
  const leaveOnlyCaps = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...makePermHelpers([PERMISSIONS.LEAVE_REQUESTS_APPROVE]),
  });
  assert.equal(leaveOnlyCaps.canViewTodayAttendance, false);

  const teamViewerCaps = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...makePermHelpers([PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM]),
  });
  assert.equal(teamViewerCaps.canViewTodayAttendance, true);

  // 6) Invalidation refreshes both overview & teamAttendanceToday keys
  const qc = new QueryClient();
  const teamKey = managerDashboardKeys.teamAttendanceToday("mgr-1", {
    attendanceDate: "2026-12-22",
    category: "ON_BREAK",
    page: 1,
    limit: 25,
  });
  qc.setQueryData(teamKey, {
    items: [],
    meta: {
      page: 1,
      limit: 25,
      total: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false,
    },
  });
  await invalidateManagerDashboardQueries(qc);
  assert.equal(qc.getQueryState(teamKey)?.isInvalidated, true);
  qc.clear();
});

test("19. ManagerWorkspaceShell & ManagerTeamAttendanceSection implement KPI buttons, debounce, pagination reset, states, and RBAC gate", () => {
  const shellSrc = readSrc(
    "src/features/dashboard/components/ManagerWorkspaceShell.tsx",
  );
  const sectionSrc = readSrc(
    "src/features/dashboard/components/ManagerTeamAttendanceSection.tsx",
  );

  // KPI buttons, aria-pressed, toggle + page reset + capability gating
  assert.ok(shellSrc.includes("MANAGER_ATTENDANCE_KPI_CARDS.map"));
  assert.ok(shellSrc.includes("aria-pressed={isSelected}"));
  assert.ok(shellSrc.includes("resolveNextAttendanceCategory("));
  assert.ok(shellSrc.includes("setAttendancePage(1)"));
  assert.ok(shellSrc.includes("window.setTimeout("));
  assert.ok(shellSrc.includes("caps.canViewTodayAttendance"));
  assert.ok(shellSrc.includes("todayAttendanceSummary.activeTeamMembers > 0"));

  // Section query, AbortSignal, keepPreviousData, break display, empty/error/retry, pagination
  assert.ok(sectionSrc.includes("managerDashboardKeys.teamAttendanceToday("));
  assert.ok(sectionSrc.includes("getManagerTodayTeamAttendance("));
  assert.ok(sectionSrc.includes("placeholderData: keepPreviousData"));
  assert.ok(
    sectionSrc.includes(
      "refetchInterval: shouldPollBreakState ? 30_000 : false",
    ),
  );
  assert.ok(
    sectionSrc.includes(
      "data-testid={`active-break-${row.original.employee.id}`}",
    ),
  );
  assert.ok(sectionSrc.includes("No employees are currently on break."));
  assert.ok(sectionSrc.includes("Unable to load employee attendance:"));
  assert.ok(sectionSrc.includes("Retry"));
  assert.ok(
    sectionSrc.includes('data-testid="manager-attendance-clear-filter"'),
  );
  assert.ok(sectionSrc.includes("DataTable"));
});

test("20. Batch 2 My Team permissions work independently of leave_calendar.view_team while preserving Team Calendar & ESS isolation", () => {
  const attendanceOnlyMgr = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...makePermHelpers([PERMISSIONS.ATTENDANCE_APPROVE]),
  });
  assert.equal(attendanceOnlyMgr.canViewMyTeam, true);
  assert.equal(attendanceOnlyMgr.canViewTeamCalendar, false);

  const leaveApproveOnlyMgr = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...makePermHelpers([PERMISSIONS.LEAVE_REQUESTS_APPROVE]),
  });
  assert.equal(leaveApproveOnlyMgr.canViewMyTeam, true);
  assert.equal(leaveApproveOnlyMgr.canViewTeamCalendar, false);

  const pureEssUser = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...makePermHelpers([
      PERMISSIONS.ATTENDANCE_CREATE,
      PERMISSIONS.LEAVE_REQUESTS_APPLY,
    ]),
  });
  assert.equal(pureEssUser.canViewMyTeam, false);
  assert.equal(pureEssUser.canViewTeamCalendar, false);
});

test("21. Batch 2 My Team & Profile service contracts, cache isolation, filter params, and formatting helpers", async () => {
  const { QueryClient } = await import("@tanstack/react-query");
  const { getManagerTeam, getManagerTeamMemberProfile, managerDashboardKeys } =
    await import("../src/features/dashboard/dashboardService.ts");
  const { invalidateEmployeeQueries } =
    await import("../src/features/hr/employees/employeesService.ts");

  // User-scoped cache keys with filter & pagination parameters
  assert.notDeepEqual(
    managerDashboardKeys.team("mgr-1", { search: "alice", page: 1 }),
    managerDashboardKeys.team("mgr-2", { search: "alice", page: 1 }),
  );
  assert.notDeepEqual(
    managerDashboardKeys.team("mgr-1", { departmentId: "dept-1", page: 1 }),
    managerDashboardKeys.team("mgr-1", { departmentId: "dept-1", page: 2 }),
  );
  assert.notDeepEqual(
    managerDashboardKeys.teamMember("mgr-1", "emp-1"),
    managerDashboardKeys.teamMember("mgr-2", "emp-1"),
  );

  // Formatting helpers
  assert.equal(MANAGER_EMPLOYMENT_STATUS_OPTIONS.length, 6);
  assert.equal(
    formatManagerEmploymentStatusLabel("notice_period"),
    "Notice Period",
  );
  assert.equal(getManagerEmploymentStatusVariant("active"), "success");
  assert.equal(getManagerEmploymentStatusVariant("resigned"), "destructive");
  assert.equal(formatManagerEmploymentTypeLabel("full_time"), "Full Time");
  assert.ok(
    formatManagerJoiningDate("2026-01-15T00:00:00.000Z").includes("2026"),
  );

  const urls: string[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    urls.push(url);
    if (url.includes("/dashboard/manager/team/emp-1")) {
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            employeeId: "emp-1",
            employeeCode: "EMP-001",
            firstName: "Aarav",
            lastName: "Sharma",
            fullName: "Aarav Sharma",
            workEmail: "aarav@company.com",
            department: { id: "d1", name: "Engineering" },
            designation: { id: "g1", name: "Senior Engineer" },
            branch: { id: "b1", name: "HQ" },
            team: { id: "t1", name: "Core" },
            employmentStatus: "active",
            employmentType: "full_time",
            dateOfJoining: "2026-01-15T00:00:00.000Z",
            shift: null,
            isRemoteAllowed: true,
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          items: [],
          availableDepartments: [{ id: "d1", name: "Engineering" }],
          meta: {
            page: 2,
            limit: 25,
            total: 30,
            totalPages: 2,
            hasNextPage: false,
            hasPreviousPage: true,
          },
        },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    const teamRes = await getManagerTeam({
      search: "  Aarav  ",
      employmentStatus: "active",
      departmentId: "d1",
      page: 2,
      limit: 25,
    });
    assert.equal(teamRes.availableDepartments[0]?.name, "Engineering");
    assert.ok(urls[0]?.includes("/dashboard/manager/team?"));
    assert.ok(urls[0]?.includes("search=Aarav"));
    assert.ok(urls[0]?.includes("employmentStatus=active"));
    assert.ok(urls[0]?.includes("departmentId=d1"));
    assert.ok(urls[0]?.includes("page=2"));
    assert.ok(urls[0]?.includes("limit=25"));

    const profileRes = await getManagerTeamMemberProfile("emp-1");
    assert.equal(profileRes.employeeCode, "EMP-001");
    assert.equal(profileRes.isRemoteAllowed, true);
    assert.ok(urls[1]?.includes("/dashboard/manager/team/emp-1"));
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Employee mutations invalidate manager dashboard & my-team cache
  const qc = new QueryClient();
  const rosterKey = managerDashboardKeys.team("mgr-1", { page: 1, limit: 25 });
  qc.setQueryData(rosterKey, {
    items: [],
    availableDepartments: [],
    meta: {
      page: 1,
      limit: 25,
      total: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false,
    },
  });
  await invalidateEmployeeQueries(qc);
  assert.equal(qc.getQueryState(rosterKey)?.isInvalidated, true);
  qc.clear();
});

test("22. Batch 3 KPI visibility/fallback states and Batch 2/3 component wiring", () => {
  assert.deepEqual(
    resolvePendingKpiCardState({
      canQueryQueue: false,
      backendCount: 4,
      queueTotal: undefined,
      isLoadingOverview: false,
      hasOverviewData: true,
      isLoadingQueue: false,
      hasQueueData: false,
      isQueueError: false,
    }),
    { status: "ready", value: 4 },
  );

  assert.deepEqual(
    resolvePendingKpiCardState({
      canQueryQueue: false,
      backendCount: null,
      queueTotal: undefined,
      isLoadingOverview: false,
      hasOverviewData: true,
      isLoadingQueue: false,
      hasQueueData: false,
      isQueueError: false,
    }),
    { status: "unpermitted", value: null },
  );

  assert.deepEqual(
    resolvePendingKpiCardState({
      canQueryQueue: true,
      backendCount: 3,
      queueTotal: undefined,
      isLoadingOverview: false,
      hasOverviewData: true,
      isLoadingQueue: true,
      hasQueueData: false,
      isQueueError: false,
    }),
    { status: "ready", value: 3 },
  );

  assert.deepEqual(
    resolvePendingKpiCardState({
      canQueryQueue: true,
      backendCount: null,
      queueTotal: undefined,
      isLoadingOverview: true,
      hasOverviewData: false,
      isLoadingQueue: true,
      hasQueueData: false,
      isQueueError: false,
    }),
    { status: "loading", value: null },
  );

  const shellSrc = readSrc(
    "src/features/dashboard/components/ManagerWorkspaceShell.tsx",
  );
  const myTeamSrc = readSrc(
    "src/features/dashboard/components/ManagerMyTeamSection.tsx",
  );
  const profileModalSrc = readSrc(
    "src/features/dashboard/components/ManagerTeamMemberProfileModal.tsx",
  );

  assert.ok(shellSrc.includes("isFetchingManagerDashboard ||"));
  assert.ok(shellSrc.includes("isFetchingMyTeam ||"));
  assert.ok(shellSrc.includes("<ManagerMyTeamSection"));
  assert.equal(shellSrc.includes("teamMembers"), false);
  assert.equal(shellSrc.includes("expenseApprovals"), false);

  assert.ok(myTeamSrc.includes("managerDashboardKeys.team("));
  assert.ok(myTeamSrc.includes("getManagerTeam("));
  assert.ok(myTeamSrc.includes("window.setTimeout("));
  assert.ok(myTeamSrc.includes("handleClearFilters"));
  assert.ok(myTeamSrc.includes("ManagerTeamMemberProfileModal"));

  assert.ok(profileModalSrc.includes("managerDashboardKeys.teamMember("));
  assert.ok(profileModalSrc.includes("getManagerTeamMemberProfile("));
  assert.equal(profileModalSrc.includes("keepPreviousData"), false);
  assert.equal(profileModalSrc.includes("bankDetails"), false);
  assert.equal(profileModalSrc.includes("emergencyContact"), false);
});
