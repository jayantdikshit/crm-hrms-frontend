import { PERMISSIONS } from "@/lib/permissions/permissions";
import {
  formatAttendanceDuration,
  formatAttendanceTimeWithSeconds,
  getAttendanceStatusLabel,
  getAttendanceStatusVariant,
  type AttendanceBadgeVariant,
} from "@/features/hr/attendance/attendanceUiHelpers";
import {
  BREAK_TYPE_LABELS,
  formatMinutesDuration,
  type BreakTypeValue,
} from "@/schemas/attendance.schema";
import type {
  LeaveCalendarData,
  TeamCalendarMember,
} from "@/features/hr/leaves/leavesService";
import type {
  ManagerDashboardData,
  ManagerTeamAttendanceCategory,
  ManagerTeamAttendanceItem,
  ManagerTeamEmploymentStatus,
  ManagerTeamEmploymentType,
  ManagerTodayAttendance,
} from "./types";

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
  canViewMyTeam: boolean;
  canViewTodayAttendance: boolean;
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
  canViewPendingTeamExpenses: boolean;
  canApproveTeamExpenses: boolean;
  canFetchScopedTeamExpenses: boolean;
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

  const canViewMyTeam = hasAnyPermission(
    PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM,
    PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
    PERMISSIONS.LEAVE_REQUESTS_VIEW_TEAM,
    PERMISSIONS.LEAVE_REQUESTS_APPROVE,
    PERMISSIONS.LEAVE_REQUESTS_REJECT,
    PERMISSIONS.COMP_OFF_VIEW_TEAM,
    PERMISSIONS.COMP_OFF_REVIEW,
    PERMISSIONS.ATTENDANCE_APPROVE,
    PERMISSIONS.ATTENDANCE_VIEW,
    PERMISSIONS.EXPENSES_MANAGER_APPROVE,
  );

  const canViewTodayAttendance = hasAnyPermission(
    PERMISSIONS.ATTENDANCE_APPROVE,
    PERMISSIONS.ATTENDANCE_VIEW,
    PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM,
    PERMISSIONS.LEAVE_REQUESTS_VIEW_TEAM,
  );
  const canViewTeamCalendar = hasPermission(PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM);
  const canViewPendingLeaveApprovals = hasPermission(
    PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
  );
  const canApproveLeave = hasPermission(PERMISSIONS.LEAVE_REQUESTS_APPROVE);
  const canRejectLeave = hasPermission(PERMISSIONS.LEAVE_REQUESTS_REJECT);
  const canViewLeaveRequestDetail = hasAnyPermission(
    PERMISSIONS.LEAVE_REQUESTS_VIEW_TEAM,
    PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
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

  const canViewPendingTeamExpenses = hasPermission(
    PERMISSIONS.EXPENSES_MANAGER_APPROVE,
  );
  const canApproveTeamExpenses = canViewPendingTeamExpenses;
  const canFetchScopedTeamExpenses = Boolean(
    canQueryTeamApis && canViewPendingTeamExpenses,
  );

  return {
    canQueryTeamApis,
    canViewMyTeam,
    canViewTodayAttendance,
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
    canViewPendingTeamExpenses,
    canApproveTeamExpenses,
    canFetchScopedTeamExpenses,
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

/**
 * Resolves decoupled direct-report KPI metrics from `/dashboard/manager`,
 * falling back cleanly when overview data is still loading or unpermitted.
 */
export function resolveManagerOverviewCounts(
  overview?: ManagerDashboardData | null,
): {
  totalDirectReports: number | null;
  activeTeamMembers: number | null;
  pendingApprovalEmployees: number;
  separatedEmployees: number;
} {
  if (!overview) {
    return {
      totalDirectReports: null,
      activeTeamMembers: null,
      pendingApprovalEmployees: 0,
      separatedEmployees: 0,
    };
  }
  return {
    totalDirectReports: overview.teamOverview.totalDirectReports,
    activeTeamMembers: overview.teamOverview.activeTeamMembers,
    pendingApprovalEmployees: overview.teamOverview.pendingApprovalEmployees,
    separatedEmployees: overview.teamOverview.separatedEmployees,
  };
}

/**
 * Clamps a paginated approval queue page index after items are approved/rejected,
 * navigating back to the last valid page when the current page becomes empty.
 */
export function clampQueuePage(page: number, totalPages?: number | null): number {
  if (totalPages === undefined || totalPages === null) {
    return Math.max(1, page);
  }
  if (totalPages <= 1) {
    return 1;
  }
  return page > totalPages ? totalPages : page;
}

export type PendingKpiCardStatus = "loading" | "ready" | "error" | "unpermitted";

export interface ResolvePendingKpiCardInput {
  canQueryQueue: boolean;
  backendCount: number | null | undefined;
  queueTotal: number | undefined;
  isLoadingOverview: boolean;
  hasOverviewData: boolean;
  isLoadingQueue: boolean;
  hasQueueData: boolean;
  isQueueError: boolean;
}

export interface PendingKpiCardState {
  status: PendingKpiCardStatus;
  value: number | null;
}

/**
 * Resolves overview KPI state for pending manager queues without hiding
 * backend-authorized counts behind narrower UI permissions or flashing zero
 * while queue queries are still loading.
 */
export function resolvePendingKpiCardState({
  canQueryQueue,
  backendCount,
  queueTotal,
  isLoadingOverview,
  hasOverviewData,
  isLoadingQueue,
  hasQueueData,
  isQueueError,
}: ResolvePendingKpiCardInput): PendingKpiCardState {
  if (canQueryQueue && isQueueError) {
    return { status: "error", value: null };
  }
  if (hasQueueData && typeof queueTotal === "number") {
    return { status: "ready", value: queueTotal };
  }
  if (typeof backendCount === "number") {
    return { status: "ready", value: backendCount };
  }
  if (
    (canQueryQueue && isLoadingQueue && !hasQueueData) ||
    (isLoadingOverview && !hasOverviewData)
  ) {
    return { status: "loading", value: null };
  }
  if (!canQueryQueue) {
    return { status: "unpermitted", value: null };
  }
  return { status: "loading", value: null };
}

export const MANAGER_EMPLOYMENT_STATUS_OPTIONS: ReadonlyArray<{
  value: ManagerTeamEmploymentStatus;
  label: string;
}> = [
  { value: "active", label: "Active" },
  { value: "probation", label: "Probation" },
  { value: "notice_period", label: "Notice Period" },
  { value: "pending_approval", label: "Pending Approval" },
  { value: "resigned", label: "Resigned" },
  { value: "terminated", label: "Terminated" },
];

const MANAGER_EMPLOYMENT_STATUS_LABELS: Record<
  ManagerTeamEmploymentStatus,
  string
> = {
  active: "Active",
  probation: "Probation",
  notice_period: "Notice Period",
  pending_approval: "Pending Approval",
  resigned: "Resigned",
  terminated: "Terminated",
};

const MANAGER_EMPLOYMENT_TYPE_LABELS: Record<
  ManagerTeamEmploymentType,
  string
> = {
  full_time: "Full Time",
  part_time: "Part Time",
  contract: "Contract",
  intern: "Intern",
};

export function formatManagerEmploymentStatusLabel(
  status?: string | null,
): string {
  if (!status) return "Unknown";
  return (
    MANAGER_EMPLOYMENT_STATUS_LABELS[status as ManagerTeamEmploymentStatus] ??
    status.replace(/_/g, " ")
  );
}

export function getManagerEmploymentStatusVariant(
  status?: string | null,
): AttendanceBadgeVariant {
  switch (status) {
    case "active":
      return "success";
    case "probation":
      return "info";
    case "notice_period":
    case "pending_approval":
      return "warning";
    case "terminated":
    case "resigned":
      return "destructive";
    default:
      return "secondary";
  }
}

export function formatManagerEmploymentTypeLabel(
  employmentType?: string | null,
): string {
  if (!employmentType) return "—";
  return (
    MANAGER_EMPLOYMENT_TYPE_LABELS[
      employmentType as ManagerTeamEmploymentType
    ] ?? employmentType.replace(/_/g, " ")
  );
}

export function formatManagerJoiningDate(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export interface ManagerAttendanceKpiCardMeta {
  category: Exclude<ManagerTeamAttendanceCategory, "ALL">;
  label: string;
  countKey: keyof Pick<
    ManagerTodayAttendance,
    | "present"
    | "late"
    | "currentlyCheckedIn"
    | "onBreak"
    | "onLeave"
    | "notCheckedIn"
    | "absent"
    | "incomplete"
    | "weeklyOffOrHoliday"
  >;
  valueClassName: string;
}

export const MANAGER_ATTENDANCE_KPI_CARDS: readonly ManagerAttendanceKpiCardMeta[] =
  [
    {
      category: "PRESENT",
      label: "Present",
      countKey: "present",
      valueClassName: "text-emerald-600",
    },
    {
      category: "ARRIVED_LATE",
      label: "Arrived Late",
      countKey: "late",
      valueClassName: "text-amber-600",
    },
    {
      category: "CHECKED_IN_NOW",
      label: "Checked In Now",
      countKey: "currentlyCheckedIn",
      valueClassName: "text-sky-600",
    },
    {
      category: "ON_BREAK",
      label: "On Break",
      countKey: "onBreak",
      valueClassName: "text-indigo-600",
    },
    {
      category: "ON_LEAVE",
      label: "On Leave",
      countKey: "onLeave",
      valueClassName: "text-blue-600",
    },
    {
      category: "NOT_CHECKED_IN",
      label: "Not Checked In",
      countKey: "notCheckedIn",
      valueClassName: "text-orange-600",
    },
    {
      category: "ABSENT",
      label: "Absent",
      countKey: "absent",
      valueClassName: "text-rose-600",
    },
    {
      category: "INCOMPLETE",
      label: "Incomplete",
      countKey: "incomplete",
      valueClassName: "text-amber-700",
    },
    {
      category: "OFF_HOLIDAY",
      label: "Off / Holiday",
      countKey: "weeklyOffOrHoliday",
      valueClassName: "text-muted-foreground",
    },
  ];

export const MANAGER_ATTENDANCE_CATEGORY_LABELS: Record<
  ManagerTeamAttendanceCategory,
  string
> = {
  ALL: "All Team Members",
  PRESENT: "Present",
  ARRIVED_LATE: "Arrived Late",
  CHECKED_IN_NOW: "Checked In Now",
  ON_BREAK: "On Break",
  ON_LEAVE: "On Leave",
  NOT_CHECKED_IN: "Not Checked In",
  ABSENT: "Absent",
  INCOMPLETE: "Incomplete",
  OFF_HOLIDAY: "Off / Holiday",
};

export function resolveNextAttendanceCategory(
  current: ManagerTeamAttendanceCategory,
  clicked: Exclude<ManagerTeamAttendanceCategory, "ALL">,
): ManagerTeamAttendanceCategory {
  return current === clicked ? "ALL" : clicked;
}

export function resolveAttendanceRowBadgeMeta(
  row: Pick<
    ManagerTeamAttendanceItem,
    "attendanceStatus" | "category" | "states"
  >,
): { label: string; variant: AttendanceBadgeVariant } {
  if (row.states.isBeforeShift || row.category === "BEFORE_SHIFT") {
    return { label: "Before Shift", variant: "secondary" };
  }
  if (row.states.isNotCheckedIn || row.category === "NOT_CHECKED_IN") {
    return { label: "Not Checked In", variant: "warning" };
  }
  if (row.states.isOnLeave && !row.attendanceStatus) {
    return { label: "On Leave", variant: "secondary" };
  }
  if (row.states.isWeeklyOffOrHoliday && !row.attendanceStatus) {
    return { label: "Off / Holiday", variant: "secondary" };
  }
  if (
    row.attendanceStatus === "HALF_DAY" &&
    row.states.isOnLeave
  ) {
    return { label: "Half Day (On Leave)", variant: "secondary" };
  }
  if (row.attendanceStatus) {
    return {
      label: getAttendanceStatusLabel(row.attendanceStatus),
      variant: getAttendanceStatusVariant(row.attendanceStatus),
    };
  }
  return {
    label:
      row.category in MANAGER_ATTENDANCE_CATEGORY_LABELS
        ? MANAGER_ATTENDANCE_CATEGORY_LABELS[
            row.category as ManagerTeamAttendanceCategory
          ]
        : row.category,
    variant: "secondary",
  };
}

export function formatActiveBreakSummary(
  row: Pick<
    ManagerTeamAttendanceItem,
    "attendanceStatus" | "activeBreak" | "totalBreakMinutes" | "states"
  >,
  options?: {
    referenceTime?: Date | string | null;
    timeZone?: string;
  },
): {
  hasActiveBreak: boolean;
  startTimeLabel: string | null;
  elapsedLabel: string | null;
  typeLabel: string | null;
  closedTotalLabel: string | null;
} {
  const closedTotalLabel =
    row.totalBreakMinutes > 0
      ? formatMinutesDuration(row.totalBreakMinutes)
      : null;

  if (!row.states.isOnBreak || !row.activeBreak) {
    return {
      hasActiveBreak: false,
      startTimeLabel: null,
      elapsedLabel: null,
      typeLabel: null,
      closedTotalLabel,
    };
  }

  const rawType = row.activeBreak.type as BreakTypeValue;
  const computedElapsed = options?.referenceTime
    ? formatAttendanceDuration(row.activeBreak.startTime, null, {
        fallbackEndTime: options.referenceTime,
      })
    : null;
  const elapsedLabel =
    computedElapsed &&
    computedElapsed !== "—" &&
    computedElapsed !== "Active"
      ? computedElapsed
      : formatMinutesDuration(Math.max(0, row.activeBreak.elapsedMinutes));

  return {
    hasActiveBreak: true,
    startTimeLabel: formatAttendanceTimeWithSeconds(
      row.activeBreak.startTime,
      options?.timeZone,
    ),
    elapsedLabel,
    typeLabel: BREAK_TYPE_LABELS[rawType] ?? row.activeBreak.type,
    closedTotalLabel,
  };
}
