import { PERMISSIONS } from "@/lib/permissions/permissions";
import type {
  LeaveCalendarData,
  TeamCalendarMember,
} from "@/features/hr/leaves/leavesService";

export interface ManagerDashboardCapabilityInput {
  isAuthenticated: boolean;
  isHrmsRestricted: boolean;
  isCheckingHrmsEligibility: boolean;
  hasLinkedEmployeeProfile: boolean;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (...permissions: string[]) => boolean;
}

export interface ManagerDashboardCapabilities {
  canQueryTeamApis: boolean;
  canViewTeamCalendar: boolean;
  canViewPendingLeaveApprovals: boolean;
  canApproveLeave: boolean;
  canRejectLeave: boolean;
  canViewLeaveRequestDetail: boolean;
  canViewTeamCompOff: boolean;
  hasOrgCompOffView: boolean;
  canFetchScopedTeamCompOff: boolean;
  canReviewCompOff: boolean;
  canViewCompOffDetail: boolean;
  canViewTeamWorkModeApprovals: boolean;
  canReviewWorkModeApprovals: boolean;
  canFetchScopedTeamWorkMode: boolean;
  canViewTeamRegularizations: boolean;
  canReviewTeamRegularizations: boolean;
  canFetchScopedTeamRegularizations: boolean;
}

/**
 * Pure permission & backend-scoping gate evaluator for the Manager Dashboard MVP.
 *
 * Security invariants enforced by audit:
 * - Never enables `/employees/lookup?purpose=leaves` for the Manager roster.
 * - `GET /leaves/calendar/team` and `GET /leaves/requests/approvals/pending`
 *   are strictly reporting-manager scoped on the backend (requiring a linked employee record).
 * - `GET /leaves/comp-off?scope=team` is strictly direct-report scoped on the backend
 *   (excluding self) even when the caller also holds HR org permissions (`comp_off.view` / `leaves.view`).
 */
export function evaluateManagerDashboardCapabilities({
  isAuthenticated,
  isHrmsRestricted,
  isCheckingHrmsEligibility,
  hasLinkedEmployeeProfile,
  hasPermission,
  hasAnyPermission,
}: ManagerDashboardCapabilityInput): ManagerDashboardCapabilities {
  const canQueryTeamApis = Boolean(
    isAuthenticated &&
      !isHrmsRestricted &&
      !isCheckingHrmsEligibility &&
      hasLinkedEmployeeProfile,
  );

  const canViewTeamCalendar = hasPermission(PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM);
  const canViewPendingLeaveApprovals = hasPermission(
    PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
  );
  const canApproveLeave = hasPermission(PERMISSIONS.LEAVE_REQUESTS_APPROVE);
  const canRejectLeave = hasPermission(PERMISSIONS.LEAVE_REQUESTS_REJECT);
  const canViewLeaveRequestDetail = hasAnyPermission(
    PERMISSIONS.LEAVE_REQUESTS_VIEW_TEAM,
    PERMISSIONS.LEAVE_REQUESTS_VIEW,
    PERMISSIONS.LEAVE_REQUESTS_VIEW_OWN,
  );

  const canViewTeamCompOff = hasPermission(PERMISSIONS.COMP_OFF_VIEW_TEAM);
  const hasOrgCompOffView = hasAnyPermission(
    PERMISSIONS.COMP_OFF_VIEW,
    PERMISSIONS.LEAVES_VIEW,
  );
  const canFetchScopedTeamCompOff = Boolean(
    canQueryTeamApis && canViewTeamCompOff,
  );
  const canReviewCompOff = hasPermission(PERMISSIONS.COMP_OFF_REVIEW);
  const canViewCompOffDetail = hasAnyPermission(
    PERMISSIONS.COMP_OFF_VIEW_TEAM,
    PERMISSIONS.COMP_OFF_VIEW_OWN,
    PERMISSIONS.COMP_OFF_VIEW,
    PERMISSIONS.LEAVES_VIEW,
  );

  const canViewTeamWorkModeApprovals = hasAnyPermission(
    PERMISSIONS.ATTENDANCE_CREATE,
    PERMISSIONS.ATTENDANCE_APPROVE,
    PERMISSIONS.ATTENDANCE_VIEW,
  );
  const canReviewWorkModeApprovals = hasAnyPermission(
    PERMISSIONS.ATTENDANCE_CREATE,
    PERMISSIONS.ATTENDANCE_APPROVE,
  );
  const canFetchScopedTeamWorkMode = Boolean(
    canQueryTeamApis && canViewTeamWorkModeApprovals,
  );

  const canViewTeamRegularizations = hasAnyPermission(
    PERMISSIONS.ATTENDANCE_CREATE,
    PERMISSIONS.ATTENDANCE_APPROVE,
    PERMISSIONS.ATTENDANCE_VIEW,
  );
  const canReviewTeamRegularizations = hasAnyPermission(
    PERMISSIONS.ATTENDANCE_CREATE,
    PERMISSIONS.ATTENDANCE_APPROVE,
  );
  const canFetchScopedTeamRegularizations = Boolean(
    canQueryTeamApis && canViewTeamRegularizations,
  );

  return {
    canQueryTeamApis,
    canViewTeamCalendar,
    canViewPendingLeaveApprovals,
    canApproveLeave,
    canRejectLeave,
    canViewLeaveRequestDetail,
    canViewTeamCompOff,
    hasOrgCompOffView,
    canFetchScopedTeamCompOff,
    canReviewCompOff,
    canViewCompOffDetail,
    canViewTeamWorkModeApprovals,
    canReviewWorkModeApprovals,
    canFetchScopedTeamWorkMode,
    canViewTeamRegularizations,
    canReviewTeamRegularizations,
    canFetchScopedTeamRegularizations,
  };
}

export type TeamMemberLeaveWindowStatus =
  | "APPROVED_LEAVE"
  | "PENDING_LEAVE"
  | "CANCELLATION_REQUESTED"
  | "AVAILABLE";

export interface ManagerTeamRosterRow {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  leaveStatus: TeamMemberLeaveWindowStatus;
  leaveCountInWindow: number;
  latestLeaveSummary: string | null;
}

function resolveMemberId(member: TeamCalendarMember): string {
  return String(member.id ?? member._id ?? "");
}

/**
 * Derives direct-report roster rows strictly from `GET /leaves/calendar/team`
 * (`teamMembers` + `leaves`), without fabricating unreturned fields like
 * department, designation, or employmentStatus.
 */
export function buildManagerTeamRosterRows(
  calendarData?: LeaveCalendarData | null,
): ManagerTeamRosterRow[] {
  const members = calendarData?.teamMembers ?? [];
  const leaves = calendarData?.leaves ?? [];

  const leavesByEmployeeId = new Map<
    string,
    LeaveCalendarData["leaves"]
  >();

  for (const leave of leaves) {
    const empId = String(leave.employeeId ?? leave.employee?.id ?? "");
    if (!empId) continue;
    const list = leavesByEmployeeId.get(empId) ?? [];
    list.push(leave);
    leavesByEmployeeId.set(empId, list);
  }

  return members.map((member) => {
    const id = resolveMemberId(member);
    const memberLeaves = leavesByEmployeeId.get(id) ?? [];

    const approved = memberLeaves.find((l) => l.status === "APPROVED");
    const cancellation = memberLeaves.find(
      (l) => l.status === "CANCELLATION_REQUESTED",
    );
    const pending = memberLeaves.find((l) => l.status === "PENDING");
    const primary = approved ?? cancellation ?? pending ?? memberLeaves[0] ?? null;

    const leaveStatus: TeamMemberLeaveWindowStatus = approved
      ? "APPROVED_LEAVE"
      : cancellation
        ? "CANCELLATION_REQUESTED"
        : pending
          ? "PENDING_LEAVE"
          : "AVAILABLE";

    const leaveCode =
      primary?.leaveTypeSnapshot?.code || primary?.code || "Leave";
    const latestLeaveSummary = primary?.startDate
      ? `${leaveCode}: ${primary.startDate} → ${primary.endDate ?? primary.startDate}`
      : null;

    return {
      id,
      employeeCode: member.employeeCode,
      firstName: member.firstName,
      lastName: member.lastName,
      fullName: `${member.firstName} ${member.lastName}`.trim(),
      leaveStatus,
      leaveCountInWindow: memberLeaves.length,
      latestLeaveSummary,
    };
  });
}
