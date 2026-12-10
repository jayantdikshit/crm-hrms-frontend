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
