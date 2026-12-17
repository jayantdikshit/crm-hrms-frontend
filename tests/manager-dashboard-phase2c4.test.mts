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
      { _id: "emp-1", employeeCode: "EMP-0101", firstName: "Asha", lastName: "Rao" },
      { id: "emp-2", employeeCode: "EMP-0102", firstName: "Vikram", lastName: "Nair" },
      { _id: "emp-3", employeeCode: "EMP-0103", firstName: "Neha", lastName: "Patel" },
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
    holidays: [{ id: "hol-1", name: "Christmas", date: "2026-12-25", type: "PUBLIC" }],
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
  assert.ok(
    shellSrc.includes("No direct reports are currently assigned to you."),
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
  assert.equal(capsReadOnly.canViewLeaveRequestDetail, false);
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
  assert.ok(shellSrc.includes('canViewEmployees={false}'));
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
    permissions: [PERMISSIONS.EMPLOYEES_VIEW, PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM],
    activeWorkspace: "hr",
  });
  assert.equal(hrDispatch.mode, "HR");
  assert.equal(hrDispatch.showHrDashboard, true);
  assert.equal(hrDispatch.showManagerDashboard, false);

  // ESS unchanged
  const essDispatch = resolveDispatch({
    hasHrmsAccess: true,
    canViewMyProfile: true,
    permissions: [PERMISSIONS.ATTENDANCE_CREATE, PERMISSIONS.LEAVE_REQUESTS_APPLY],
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
  assert.ok(shellSrc.includes('aria-label="Loading team count"'));
  assert.ok(shellSrc.includes('aria-label="Loading pending leave approvals"'));
  assert.ok(shellSrc.includes("isCalendarError ? ("));
  assert.ok(shellSrc.includes("isPendingError ? ("));
  assert.ok(shellSrc.includes("Unable to load direct reports"));
  assert.ok(shellSrc.includes("void retryEligibility();"));
  assert.ok(myProfileHookSrc.includes("refetchOnWindowFocus: true"));
});

test("14. ManagerWorkspaceShell integrates Pending WFH / On Duty Approvals cleanly with scope=team, error propagation, and role/HR boundaries", async () => {
  const {
    getPendingWorkModeApprovals,
    workModeRequestKeys,
  } = await import("../src/features/hr/attendance/attendanceService.ts");
  const { normalizeWorkModeRequestQueryParams } = await import(
    "../src/schemas/attendance.schema.ts"
  );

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
  const noAttnPermHelpers = makePermHelpers([PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM]);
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
  assert.deepEqual(
    normalizeWorkModeRequestQueryParams({ scope: "org" }),
    { scope: "org" },
  );

  // Query keys isolate user identity & scope
  const k1 = workModeRequestKeys.pending("mgr-a", { scope: "team", page: 1, limit: 10 });
  const k2 = workModeRequestKeys.pending("mgr-b", { scope: "team", page: 1, limit: 10 });
  const k3 = workModeRequestKeys.pending("mgr-a", { scope: "org", page: 1, limit: 10 });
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
  assert.ok(shellSrc.includes("Please provide a rejection reason (min 5 characters)."));
  assert.ok(shellSrc.includes("Unable to load pending WFH / On Duty approvals:"));
  assert.equal(shellSrc.includes('scope: "org"'), false);
  assert.equal(shellSrc.includes("listWorkModeRequests"), false);
});

test("Manager Workspace Pending Attendance Regularizations capabilities, isolation & review handling", async () => {
  const { evaluateManagerDashboardCapabilities } = await import(
    "../src/features/dashboard/managerDashboardUtils.ts"
  );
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
          message: "You are not authorized to approve this employee regularization request",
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
  assert.ok(shellSrc.includes("Unable to load pending attendance regularizations:"));
  assert.ok(shellSrc.includes("Enter at least 3 characters explaining the rejection."));
  assert.equal(shellSrc.includes('scope: "org"'), false);
});
