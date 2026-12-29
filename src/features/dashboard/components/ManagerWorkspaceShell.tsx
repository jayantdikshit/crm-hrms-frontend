"use client";

import * as React from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowUpRight,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  Home,
  Info,
  Loader2,
  Receipt,
  RefreshCw,
  Sparkles,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useHrmsEligibility } from "@/hooks/useHrmsEligibility";
import { getErrorMessage, getErrorStatus } from "@/lib/error/apiError";
import { DataTable } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/textarea";
import { WorkModeRequestDetailModal } from "@/features/hr/attendance/components/WorkModeRequestDetailModal";
import { RegularizationDetailModal } from "@/features/hr/attendance/components/RegularizationDetailModal";
import {
  approveRegularization,
  approveWorkModeRequest,
  attendanceKeys,
  getPendingWorkModeApprovals,
  invalidateAttendanceResolutionQueries,
  invalidateWorkModeRequestQueries,
  listRegularizations,
  rejectRegularization,
  rejectWorkModeRequest,
  workModeRequestKeys,
} from "@/features/hr/attendance/attendanceService";
import {
  formatAttendanceDate,
  formatAttendanceDateTime,
  formatEmployeeDisplayParts,
  resolveRegularizationRowActionState,
} from "@/features/hr/attendance/attendanceUiHelpers";
import type {
  AttendanceRegularizationItem,
  WorkModeRequestItem,
} from "@/features/hr/attendance/types";
import {
  REGULARIZATION_STATUS_LABELS,
  REGULARIZATION_TYPE_LABELS,
  WORK_MODE_REQUEST_STATUS_LABELS,
  WORK_MODE_REQUEST_TYPE_LABELS,
  type RegularizationStatusValue,
  type RegularizationTypeValue,
  type WorkModeRequestStatusValue,
  type WorkModeRequestTypeValue,
} from "@/schemas/attendance.schema";
import { ApproveLeaveModal } from "@/features/hr/leaves/components/ApproveLeaveModal";
import { RejectLeaveModal } from "@/features/hr/leaves/components/RejectLeaveModal";
import {
  LEAVE_STATUS_BADGE_VARIANTS,
  LeaveRequestDetailModal,
} from "@/features/hr/leaves/components/LeaveRequestDetailModal";
import {
  COMP_OFF_STATUS_BADGE_VARIANTS,
  CompOffDetailModal,
} from "@/features/hr/leaves/components/CompOffDetailModal";
import {
  CompOffReviewModal,
  type CompOffReviewIntent,
} from "@/features/hr/leaves/components/CompOffReviewModal";
import { formatEmployeeLookupLabel } from "@/features/hr/shared/components/asyncEmployeeSelectUtils";
import {
  compOffKeys,
  getPendingLeaveApprovals,
  getTeamLeaveCalendar,
  listCompOff,
} from "@/features/hr/leaves/leavesService";
import type { CompOffItem, LeaveRequestItem } from "@/features/hr/leaves/types";
import {
  getLeaveCalendarMonthDateRange,
  LEAVE_REQUEST_STATUS_LABELS,
  type LeaveRequestStatusValue,
} from "@/schemas/leave.schema";
import {
  COMP_OFF_STATUS_LABELS,
  type CompOffStatusValue,
} from "@/schemas/comp-off.schema";
import { formatIsoDateToDDMMYYYY } from "@/schemas/date.utils";
import {
  EXPENSE_STATUS_BADGE_VARIANTS,
  ExpenseDetailModal,
} from "@/features/hr/expenses/components/ExpenseDetailModal";
import { ManagerExpenseDecisionModal } from "@/features/hr/expenses/components/ManagerExpenseDecisionModal";
import {
  expenseKeys,
  listManagerPendingExpenses,
} from "@/features/hr/expenses/expensesService";
import type { ExpenseItem } from "@/features/hr/expenses/types";
import {
  EXPENSE_CATEGORY_LABELS,
  EXPENSE_STATUS_LABELS,
  type ExpenseCategoryValue,
} from "@/schemas/expense.schema";
import {
  clampQueuePage,
  evaluateManagerDashboardCapabilities,
  MANAGER_ATTENDANCE_KPI_CARDS,
  resolveManagerOverviewCounts,
  resolveNextAttendanceCategory,
  resolvePendingKpiCardState,
} from "../managerDashboardUtils";
import {
  getManagerDashboard,
  managerDashboardKeys,
} from "../dashboardService";
import { ManagerMyTeamSection } from "./ManagerMyTeamSection";
import { ManagerTeamAttendanceSection } from "./ManagerTeamAttendanceSection";
import type { ManagerTeamAttendanceCategory } from "../types";

/**
 * Manager Workspace Dashboard (`My Team`):
 * - Displays paginated direct-report roster via `GET /dashboard/manager/team`
 *   with safe operational profile modal (`GET /dashboard/manager/team/:employeeId`).
 * - Reviews pending direct-report leave approvals via `/leaves/requests/approvals/pending`
 *   and reuses existing Approve/Reject/Detail modals.
 * - Displays team leave calendar entries & holidays (read-only, zero HR admin controls).
 * - Displays team-scoped pending Comp-Off review requests via `GET /leaves/comp-off?scope=team`.
 * - Displays team-scoped pending expense approvals via `GET /expenses/manager/pending`
 *   using `GET /expenses/:id` and `PATCH /expenses/:id/manager-approval`.
 * - Strictly excludes CRM, Payroll, Recruitment, Salary, HR Admin configuration, and personal ESS tabs.
 */
export function ManagerWorkspaceShell() {
  const queryClient = useQueryClient();
  const { user, isAuthenticated, hasPermission, hasAnyPermission } = useAuth();
  const {
    isRestricted: isHrmsRestricted,
    isChecking: isCheckingHrmsEligibility,
    employeeProfile,
    retryEligibility,
  } = useHrmsEligibility();

  const myEmployeeId = employeeProfile?.id ?? null;

  const caps = React.useMemo(
    () =>
      evaluateManagerDashboardCapabilities({
        isAuthenticated,
        isHrmsRestricted,
        isCheckingHrmsEligibility,
        hasLinkedEmployeeProfile: Boolean(myEmployeeId),
        hasPermission,
        hasAnyPermission,
      }),
    [
      isAuthenticated,
      isHrmsRestricted,
      isCheckingHrmsEligibility,
      myEmployeeId,
      hasPermission,
      hasAnyPermission,
    ],
  );

  // ── Pagination & Calendar Window State ──────────────────────────────────────
  const [pendingPage, setPendingPage] = React.useState(1);
  const [pendingLimit, setPendingLimit] = React.useState(10);
  const [wmrPage, setWmrPage] = React.useState(1);
  const [wmrLimit, setWmrLimit] = React.useState(10);
  const [regPage, setRegPage] = React.useState(1);
  const [regLimit, setRegLimit] = React.useState(10);
  const [compOffPage, setCompOffPage] = React.useState(1);
  const [compOffLimit, setCompOffLimit] = React.useState(10);
  const [expensePage, setExpensePage] = React.useState(1);
  const [expenseLimit, setExpenseLimit] = React.useState(20);

  const [attendanceCategory, setAttendanceCategory] =
    React.useState<ManagerTeamAttendanceCategory>("ALL");
  const [attendanceSearchInput, setAttendanceSearchInput] = React.useState("");
  const [debouncedAttendanceSearch, setDebouncedAttendanceSearch] =
    React.useState("");
  const [attendancePage, setAttendancePage] = React.useState(1);
  const [attendanceLimit, setAttendanceLimit] = React.useState(25);
  const teamAttendanceRefetchRef = React.useRef<(() => Promise<unknown>) | null>(
    null,
  );
  const myTeamRefetchRef = React.useRef<(() => Promise<unknown>) | null>(null);
  const [isFetchingMyTeam, setIsFetchingMyTeam] = React.useState(false);

  React.useEffect(() => {
    const trimmed = attendanceSearchInput.trim();
    const timer = window.setTimeout(() => {
      setDebouncedAttendanceSearch((prev) => {
        if (prev !== trimmed) {
          setAttendancePage(1);
        }
        return trimmed;
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [attendanceSearchInput]);

  const [{ startDate: defaultCalStart, endDate: defaultCalEnd }] = React.useState(
    () => {
      const d = new Date();
      return getLeaveCalendarMonthDateRange(d.getFullYear(), d.getMonth() + 1);
    },
  );
  const [calStart, setCalStart] = React.useState(defaultCalStart);
  const [calEnd, setCalEnd] = React.useState(defaultCalEnd);
  const isInvalidCalendarRange = Boolean(calStart && calEnd && calStart > calEnd);

  // ── Modal State ─────────────────────────────────────────────────────────────
  const [detailLeave, setDetailLeave] =
    React.useState<LeaveRequestItem | null>(null);
  const [approveTarget, setApproveTarget] =
    React.useState<LeaveRequestItem | null>(null);
  const [rejectTarget, setRejectTarget] =
    React.useState<LeaveRequestItem | null>(null);

  const [detailCompOff, setDetailCompOff] =
    React.useState<CompOffItem | null>(null);
  const [reviewCompOffIntent, setReviewCompOffIntent] =
    React.useState<CompOffReviewIntent | null>(null);

  const [detailWmr, setDetailWmr] =
    React.useState<WorkModeRequestItem | null>(null);
  const [reviewWmrIntent, setReviewWmrIntent] = React.useState<{
    item: WorkModeRequestItem;
    action: "approve" | "reject";
  } | null>(null);
  const [wmrReviewText, setWmrReviewText] = React.useState("");
  const [wmrReviewError, setWmrReviewError] = React.useState<string | null>(
    null,
  );
  const [isSubmittingWmrReview, setIsSubmittingWmrReview] =
    React.useState(false);
  const wmrSubmitLockRef = React.useRef(false);

  const [detailReg, setDetailReg] =
    React.useState<AttendanceRegularizationItem | null>(null);
  const [reviewRegIntent, setReviewRegIntent] = React.useState<{
    item: AttendanceRegularizationItem;
    action: "approve" | "reject";
  } | null>(null);
  const [regReviewText, setRegReviewText] = React.useState("");
  const [regReviewError, setRegReviewError] = React.useState<string | null>(
    null,
  );
  const [isSubmittingRegReview, setIsSubmittingRegReview] =
    React.useState(false);
  const regSubmitLockRef = React.useRef(false);

  const [detailExpense, setDetailExpense] =
    React.useState<ExpenseItem | null>(null);
  const [expenseDecisionIntent, setExpenseDecisionIntent] = React.useState<{
    expense: ExpenseItem;
    decision: "APPROVE" | "REJECT";
  } | null>(null);

  // ── Queries (Strictly Scoped) ───────────────────────────────────────────────
  const {
    data: managerDashboardData,
    isLoading: isLoadingManagerDashboard,
    isFetching: isFetchingManagerDashboard,
    isError: isManagerDashboardError,
    error: managerDashboardError,
    refetch: refetchManagerDashboard,
  } = useQuery({
    queryKey: managerDashboardKeys.detail(user?.id ?? null),
    queryFn: ({ signal }) => getManagerDashboard({ signal }),
    enabled: caps.canQueryTeamApis,
    retry: (failureCount, err) =>
      getErrorStatus(err) === 403 ? false : failureCount < 1,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  const teamCalendarEnabled = Boolean(
    caps.canQueryTeamApis &&
      caps.canViewTeamCalendar &&
      calStart &&
      calEnd &&
      !isInvalidCalendarRange,
  );

  const {
    data: teamCalendarData,
    isLoading: isLoadingCalendar,
    isFetching: isFetchingCalendar,
    isError: isCalendarError,
    error: calendarError,
    refetch: refetchCalendar,
  } = useQuery({
    queryKey: [
      "leave-calendar",
      "team",
      user?.id ?? null,
      calStart,
      calEnd,
    ],
    queryFn: ({ signal }) =>
      getTeamLeaveCalendar({ startDate: calStart, endDate: calEnd }, { signal }),
    enabled: teamCalendarEnabled,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  const pendingParams = React.useMemo(
    () => ({ page: pendingPage, limit: pendingLimit }),
    [pendingPage, pendingLimit],
  );

  const pendingEnabled = Boolean(
    caps.canQueryTeamApis && caps.canViewPendingLeaveApprovals,
  );

  const {
    data: pendingRes,
    isLoading: isLoadingPending,
    isFetching: isFetchingPending,
    isError: isPendingError,
    error: pendingError,
    refetch: refetchPending,
  } = useQuery({
    queryKey: ["pending-leave-approvals", user?.id ?? null, pendingParams],
    queryFn: ({ signal }) => getPendingLeaveApprovals(pendingParams, { signal }),
    enabled: pendingEnabled,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  const wmrPendingParams = React.useMemo(
    () => ({
      scope: "team" as const,
      page: wmrPage,
      limit: wmrLimit,
    }),
    [wmrPage, wmrLimit],
  );

  const {
    data: wmrPendingRes,
    isLoading: isLoadingWmrPending,
    isFetching: isFetchingWmrPending,
    isError: isWmrPendingError,
    error: wmrPendingError,
    refetch: refetchWmrPending,
  } = useQuery({
    queryKey: workModeRequestKeys.pending(user?.id ?? null, wmrPendingParams),
    queryFn: ({ signal }) =>
      getPendingWorkModeApprovals(wmrPendingParams, { signal }),
    enabled: caps.canFetchScopedTeamWorkMode,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  const regPendingParams = React.useMemo(
    () => ({
      scope: "team" as const,
      status: "PENDING" as const,
      page: regPage,
      limit: regLimit,
    }),
    [regPage, regLimit],
  );

  const {
    data: regPendingRes,
    isLoading: isLoadingRegPending,
    isFetching: isFetchingRegPending,
    isError: isRegPendingError,
    error: regPendingError,
    refetch: refetchRegPending,
  } = useQuery({
    queryKey: attendanceKeys.regularizations(
      user?.id ?? null,
      regPendingParams,
    ),
    queryFn: ({ signal }) => listRegularizations(regPendingParams, { signal }),
    enabled: caps.canFetchScopedTeamRegularizations,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  const compOffParams = React.useMemo(
    () => ({
      scope: "team" as const,
      status: "PENDING" as const,
      page: compOffPage,
      limit: compOffLimit,
    }),
    [compOffPage, compOffLimit],
  );

  const {
    data: compOffRes,
    isLoading: isLoadingCompOff,
    isFetching: isFetchingCompOff,
    isError: isCompOffError,
    error: compOffError,
    refetch: refetchCompOff,
  } = useQuery({
    queryKey: compOffKeys.teamList(compOffParams, user?.id ?? null, "team"),
    queryFn: ({ signal }) => listCompOff(compOffParams, { signal }),
    enabled: caps.canFetchScopedTeamCompOff,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  const expensePendingParams = React.useMemo(
    () => ({ page: expensePage, limit: expenseLimit }),
    [expensePage, expenseLimit],
  );

  const {
    data: expensePendingRes,
    isLoading: isLoadingExpensePending,
    isFetching: isFetchingExpensePending,
    isError: isExpensePendingError,
    error: expensePendingError,
    refetch: refetchExpensePending,
  } = useQuery({
    queryKey: expenseKeys.managerPendingList(
      user?.id ?? null,
      expensePendingParams,
    ),
    queryFn: ({ signal }) =>
      listManagerPendingExpenses(expensePendingParams, { signal }),
    enabled: caps.canFetchScopedTeamExpenses,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  // ── Derived View Models ─────────────────────────────────────────────────────
  const overviewCounts = React.useMemo(
    () => resolveManagerOverviewCounts(managerDashboardData),
    [managerDashboardData],
  );
  const todayAttendanceSummary = managerDashboardData?.todayAttendance ?? null;
  const dashboardPending = managerDashboardData?.pendingApprovals;

  const teamLeaves = React.useMemo(
    () => teamCalendarData?.leaves ?? [],
    [teamCalendarData?.leaves],
  );
  const teamHolidays = React.useMemo(
    () => teamCalendarData?.holidays ?? [],
    [teamCalendarData?.holidays],
  );

  const pendingApprovals = React.useMemo(
    () => pendingRes?.data ?? [],
    [pendingRes?.data],
  );
  const pendingTotal =
    pendingRes?.meta?.total ??
    dashboardPending?.leaveRequests ??
    pendingApprovals.length;

  const pendingWorkModeRequests = React.useMemo(
    () => wmrPendingRes?.data ?? [],
    [wmrPendingRes?.data],
  );
  const pendingWorkModeTotal =
    wmrPendingRes?.meta?.total ??
    dashboardPending?.workModeRequests ??
    pendingWorkModeRequests.length;

  const pendingRegularizations = React.useMemo(
    () => regPendingRes?.data ?? [],
    [regPendingRes?.data],
  );
  const pendingRegularizationsTotal =
    regPendingRes?.meta?.total ??
    dashboardPending?.regularizations ??
    pendingRegularizations.length;

  const compOffClaims = React.useMemo(
    () => compOffRes?.data ?? [],
    [compOffRes?.data],
  );
  const compOffTotal =
    compOffRes?.meta?.total ??
    dashboardPending?.compOffRequests ??
    compOffClaims.length;

  const expensePendingClaims = React.useMemo(
    () => expensePendingRes?.data ?? [],
    [expensePendingRes?.data],
  );
  const expensePendingTotal =
    expensePendingRes?.meta?.total ??
    dashboardPending?.expenseApprovals ??
    expensePendingClaims.length;

  const leaveKpiState = React.useMemo(
    () =>
      resolvePendingKpiCardState({
        canQueryQueue: caps.canViewPendingLeaveApprovals,
        backendCount: dashboardPending?.leaveRequests,
        queueTotal: pendingRes?.meta?.total,
        isLoadingOverview: isLoadingManagerDashboard,
        hasOverviewData: Boolean(managerDashboardData),
        isLoadingQueue: isLoadingPending,
        hasQueueData: Boolean(pendingRes),
        isQueueError: isPendingError,
      }),
    [
      caps.canViewPendingLeaveApprovals,
      dashboardPending?.leaveRequests,
      pendingRes,
      isLoadingManagerDashboard,
      managerDashboardData,
      isLoadingPending,
      isPendingError,
    ],
  );

  const wmrKpiState = React.useMemo(
    () =>
      resolvePendingKpiCardState({
        canQueryQueue: caps.canViewTeamWorkModeApprovals,
        backendCount: dashboardPending?.workModeRequests,
        queueTotal: wmrPendingRes?.meta?.total,
        isLoadingOverview: isLoadingManagerDashboard,
        hasOverviewData: Boolean(managerDashboardData),
        isLoadingQueue: isLoadingWmrPending,
        hasQueueData: Boolean(wmrPendingRes),
        isQueueError: isWmrPendingError,
      }),
    [
      caps.canViewTeamWorkModeApprovals,
      dashboardPending?.workModeRequests,
      wmrPendingRes,
      isLoadingManagerDashboard,
      managerDashboardData,
      isLoadingWmrPending,
      isWmrPendingError,
    ],
  );

  const regKpiState = React.useMemo(
    () =>
      resolvePendingKpiCardState({
        canQueryQueue: caps.canViewTeamRegularizations,
        backendCount: dashboardPending?.regularizations,
        queueTotal: regPendingRes?.meta?.total,
        isLoadingOverview: isLoadingManagerDashboard,
        hasOverviewData: Boolean(managerDashboardData),
        isLoadingQueue: isLoadingRegPending,
        hasQueueData: Boolean(regPendingRes),
        isQueueError: isRegPendingError,
      }),
    [
      caps.canViewTeamRegularizations,
      dashboardPending?.regularizations,
      regPendingRes,
      isLoadingManagerDashboard,
      managerDashboardData,
      isLoadingRegPending,
      isRegPendingError,
    ],
  );

  const compOffKpiState = React.useMemo(
    () =>
      resolvePendingKpiCardState({
        canQueryQueue: caps.canViewTeamCompOff,
        backendCount: dashboardPending?.compOffRequests,
        queueTotal: compOffRes?.meta?.total,
        isLoadingOverview: isLoadingManagerDashboard,
        hasOverviewData: Boolean(managerDashboardData),
        isLoadingQueue: isLoadingCompOff,
        hasQueueData: Boolean(compOffRes),
        isQueueError: isCompOffError,
      }),
    [
      caps.canViewTeamCompOff,
      dashboardPending?.compOffRequests,
      compOffRes,
      isLoadingManagerDashboard,
      managerDashboardData,
      isLoadingCompOff,
      isCompOffError,
    ],
  );

  const expenseKpiState = React.useMemo(
    () =>
      resolvePendingKpiCardState({
        canQueryQueue: caps.canViewPendingTeamExpenses,
        backendCount: dashboardPending?.expenseApprovals,
        queueTotal: expensePendingRes?.meta?.total,
        isLoadingOverview: isLoadingManagerDashboard,
        hasOverviewData: Boolean(managerDashboardData),
        isLoadingQueue: isLoadingExpensePending,
        hasQueueData: Boolean(expensePendingRes),
        isQueueError: isExpensePendingError,
      }),
    [
      caps.canViewPendingTeamExpenses,
      dashboardPending?.expenseApprovals,
      expensePendingRes,
      isLoadingManagerDashboard,
      managerDashboardData,
      isLoadingExpensePending,
      isExpensePendingError,
    ],
  );

  React.useEffect(() => {
    const nextPage = clampQueuePage(pendingPage, pendingRes?.meta?.totalPages);
    if (nextPage !== pendingPage) {
      setPendingPage(nextPage);
    }
  }, [pendingPage, pendingRes?.meta?.totalPages]);

  React.useEffect(() => {
    const nextPage = clampQueuePage(wmrPage, wmrPendingRes?.meta?.totalPages);
    if (nextPage !== wmrPage) {
      setWmrPage(nextPage);
    }
  }, [wmrPage, wmrPendingRes?.meta?.totalPages]);

  React.useEffect(() => {
    const nextPage = clampQueuePage(regPage, regPendingRes?.meta?.totalPages);
    if (nextPage !== regPage) {
      setRegPage(nextPage);
    }
  }, [regPage, regPendingRes?.meta?.totalPages]);

  React.useEffect(() => {
    const nextPage = clampQueuePage(compOffPage, compOffRes?.meta?.totalPages);
    if (nextPage !== compOffPage) {
      setCompOffPage(nextPage);
    }
  }, [compOffPage, compOffRes?.meta?.totalPages]);

  React.useEffect(() => {
    const nextPage = clampQueuePage(
      expensePage,
      expensePendingRes?.meta?.totalPages,
    );
    if (nextPage !== expensePage) {
      setExpensePage(nextPage);
    }
  }, [expensePage, expensePendingRes?.meta?.totalPages]);

  const compOffEmployeeLabelMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    if (employeeProfile) {
      map[employeeProfile.id] = formatEmployeeLookupLabel(employeeProfile);
    }
    for (const claim of compOffClaims) {
      if (claim.employee) {
        map[claim.employeeId] = formatEmployeeLookupLabel(claim.employee);
      }
    }
    return map;
  }, [employeeProfile, compOffClaims]);

  const canOpenTeamLeaves =
    caps.canViewPendingLeaveApprovals ||
    caps.canApproveLeave ||
    caps.canRejectLeave ||
    caps.canViewTeamCalendar ||
    caps.canViewTeamCompOff ||
    caps.canReviewCompOff ||
    hasPermission("leave_requests.view_team");

  const isRefreshingAny =
    isFetchingManagerDashboard ||
    isFetchingMyTeam ||
    isFetchingCalendar ||
    isFetchingPending ||
    isFetchingWmrPending ||
    isFetchingRegPending ||
    isFetchingCompOff ||
    isFetchingExpensePending;

  const handleRefreshAll = () => {
    void retryEligibility();
    void refetchManagerDashboard();
    if (myTeamRefetchRef.current) {
      void myTeamRefetchRef.current();
    }
    if (teamAttendanceRefetchRef.current) {
      void teamAttendanceRefetchRef.current();
    }
    if (teamCalendarEnabled) void refetchCalendar();
    if (pendingEnabled) void refetchPending();
    if (caps.canFetchScopedTeamWorkMode) void refetchWmrPending();
    if (caps.canFetchScopedTeamRegularizations) void refetchRegPending();
    if (caps.canFetchScopedTeamCompOff) void refetchCompOff();
    if (caps.canFetchScopedTeamExpenses) void refetchExpensePending();
  };

  const handleExposeMyTeamRefetch = React.useCallback(
    (fn: () => Promise<unknown>) => {
      myTeamRefetchRef.current = fn;
    },
    [],
  );

  const handleAttendanceCategoryChange = React.useCallback(
    (next: ManagerTeamAttendanceCategory) => {
      setAttendanceCategory(next);
      setAttendancePage(1);
    },
    [],
  );

  const handleClearAttendanceFilters = React.useCallback(() => {
    setAttendanceCategory("ALL");
    setAttendanceSearchInput("");
    setDebouncedAttendanceSearch("");
    setAttendancePage(1);
  }, []);

  const handleExposeTeamAttendanceRefetch = React.useCallback(
    (fn: () => Promise<unknown>) => {
      teamAttendanceRefetchRef.current = fn;
    },
    [],
  );

  const openWmrReviewModal = React.useCallback(
    (item: WorkModeRequestItem, action: "approve" | "reject") => {
      setReviewWmrIntent({ item, action });
      setWmrReviewText(action === "approve" ? "Approved" : "");
      setWmrReviewError(null);
    },
    [],
  );

  const handleSubmitWmrReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewWmrIntent || wmrSubmitLockRef.current || isSubmittingWmrReview) {
      return;
    }
    setWmrReviewError(null);

    const trimmed = wmrReviewText.trim();
    if (reviewWmrIntent.action === "reject" && trimmed.length < 5) {
      setWmrReviewError(
        "Please provide a rejection reason (min 5 characters).",
      );
      return;
    }

    wmrSubmitLockRef.current = true;
    setIsSubmittingWmrReview(true);
    try {
      if (reviewWmrIntent.action === "approve") {
        await approveWorkModeRequest(
          reviewWmrIntent.item.id,
          trimmed || undefined,
        );
        toast.success("Work mode request approved");
      } else {
        await rejectWorkModeRequest(reviewWmrIntent.item.id, trimmed);
        toast.success("Work mode request rejected");
      }
      await invalidateWorkModeRequestQueries(queryClient);
      setReviewWmrIntent(null);
    } catch (err: unknown) {
      setWmrReviewError(getErrorMessage(err));
    } finally {
      wmrSubmitLockRef.current = false;
      setIsSubmittingWmrReview(false);
    }
  };

  const openRegReviewModal = React.useCallback(
    (item: AttendanceRegularizationItem, action: "approve" | "reject") => {
      setReviewRegIntent({ item, action });
      setRegReviewText(action === "approve" ? "Approved by manager" : "");
      setRegReviewError(null);
    },
    [],
  );

  const handleSubmitRegReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewRegIntent || regSubmitLockRef.current || isSubmittingRegReview) {
      return;
    }
    setRegReviewError(null);

    const trimmed = regReviewText.trim();
    if (reviewRegIntent.action === "reject" && trimmed.length < 3) {
      setRegReviewError(
        "Enter at least 3 characters explaining the rejection.",
      );
      return;
    }

    regSubmitLockRef.current = true;
    setIsSubmittingRegReview(true);
    try {
      if (reviewRegIntent.action === "approve") {
        await approveRegularization(
          reviewRegIntent.item.id,
          trimmed || "Approved by manager",
        );
        toast.success("Regularization approved");
      } else {
        await rejectRegularization(reviewRegIntent.item.id, trimmed);
        toast.success("Regularization rejected");
      }
      await invalidateAttendanceResolutionQueries(queryClient);
      setReviewRegIntent(null);
      setRegReviewText("");
      setRegReviewError(null);
    } catch (err: unknown) {
      setRegReviewError(getErrorMessage(err));
    } finally {
      regSubmitLockRef.current = false;
      setIsSubmittingRegReview(false);
    }
  };

  // ── DataTable Columns ───────────────────────────────────────────────────────
  const pendingColumns = React.useMemo<ColumnDef<LeaveRequestItem>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        enableSorting: false,
        cell: ({ row }) => {
          const req = row.original;
          return (
            <div className="font-semibold text-foreground min-w-[150px]">
              {req.employee
                ? formatEmployeeLookupLabel(req.employee)
                : req.employeeId}
            </div>
          );
        },
      },
      {
        id: "leaveType",
        header: "Leave Type",
        enableSorting: false,
        cell: ({ row }) => {
          const req = row.original;
          return (
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              {req.leaveTypeSnapshot?.code && (
                <Badge variant="outline" className="text-[10px]">
                  {req.leaveTypeSnapshot.code}
                </Badge>
              )}
              <span className="text-foreground">
                {req.leaveTypeSnapshot?.name ?? "Leave"}
              </span>
            </div>
          );
        },
      },
      {
        id: "dates",
        header: "Date Range & Days",
        enableSorting: false,
        cell: ({ row }) => {
          const req = row.original;
          return (
            <span className="font-mono text-xs text-foreground whitespace-nowrap">
              {req.startDate} &rarr; {req.endDate} ({req.totalDays}d)
            </span>
          );
        },
      },
      {
        id: "reason",
        header: "Reason",
        enableSorting: false,
        cell: ({ row }) => (
          <p
            className="line-clamp-2 max-w-[240px] text-muted-foreground"
            title={row.original.reason}
          >
            {row.original.reason || "—"}
          </p>
        ),
      },
      {
        id: "actions",
        header: () => <div className="text-right">Actions</div>,
        enableSorting: false,
        cell: ({ row }) => {
          const req = row.original;
          const isOwn = Boolean(
            myEmployeeId && req.employeeId === myEmployeeId,
          );
          return (
            <div className="flex justify-end gap-1 whitespace-nowrap">
              {caps.canViewLeaveRequestDetail && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setDetailLeave(req)}
                  className="h-7 px-2 text-xs"
                >
                  <Eye className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                  Details
                </Button>
              )}
              {caps.canApproveLeave && !isOwn && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setApproveTarget(req)}
                  className="h-7 px-2 text-xs text-emerald-600"
                >
                  <CheckCircle2
                    className="h-3.5 w-3.5 mr-1"
                    aria-hidden="true"
                  />
                  Approve
                </Button>
              )}
              {caps.canRejectLeave && !isOwn && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setRejectTarget(req)}
                  className="h-7 px-2 text-xs text-rose-600"
                >
                  <XCircle className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                  Reject
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [
      myEmployeeId,
      caps.canViewLeaveRequestDetail,
      caps.canApproveLeave,
      caps.canRejectLeave,
    ],
  );

  const wmrColumns = React.useMemo<ColumnDef<WorkModeRequestItem>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        enableSorting: false,
        cell: ({ row }) => {
          const req = row.original;
          const empName = req.employee
            ? `${req.employee.firstName} ${req.employee.lastName}`.trim()
            : `Employee #${req.employeeId.slice(-6)}`;
          const empCode = req.employee?.employeeCode;
          const isOwn = Boolean(
            myEmployeeId && req.employeeId === myEmployeeId,
          );
          return (
            <div className="min-w-[160px] space-y-0.5">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-foreground">
                  {empName}
                </span>
                {isOwn && (
                  <Badge variant="outline" className="text-[10px]">
                    Own
                  </Badge>
                )}
              </div>
              {empCode && (
                <div className="font-mono text-[11px] text-muted-foreground">
                  {empCode}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: "requestType",
        header: "Type",
        enableSorting: false,
        cell: ({ row }) => {
          const type = row.original.requestType as WorkModeRequestTypeValue;
          const TypeIcon = type === "WFH" ? Home : Briefcase;
          return (
            <Badge
              variant="secondary"
              className="gap-1 whitespace-nowrap text-[11px] font-medium"
            >
              <TypeIcon className="h-3 w-3" aria-hidden="true" />
              {WORK_MODE_REQUEST_TYPE_LABELS[type] ?? type}
            </Badge>
          );
        },
      },
      {
        id: "dates",
        header: "Dates",
        enableSorting: false,
        cell: ({ row }) => {
          const req = row.original;
          return (
            <div className="text-xs whitespace-nowrap space-y-0.5">
              <div className="font-mono text-foreground">
                {req.startDate === req.endDate
                  ? req.startDate
                  : `${req.startDate} to ${req.endDate}`}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {req.totalDays} day{req.totalDays === 1 ? "" : "s"}
              </div>
            </div>
          );
        },
      },
      {
        id: "reason",
        header: "Reason & Purpose",
        enableSorting: false,
        cell: ({ row }) => {
          const req = row.original;
          return (
            <div className="max-w-[260px] space-y-0.5 text-xs">
              <p className="text-foreground line-clamp-2" title={req.reason}>
                {req.reason}
              </p>
              {req.purpose && (
                <p
                  className="text-[11px] text-muted-foreground line-clamp-1"
                  title={req.purpose}
                >
                  Purpose: {req.purpose}
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: "appliedAt",
        header: "Applied",
        enableSorting: false,
        cell: ({ row }) => {
          const raw = row.original.appliedAt;
          const parsed = raw ? new Date(raw) : null;
          const formatted =
            parsed && !Number.isNaN(parsed.getTime())
              ? parsed.toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })
              : raw || "—";
          return (
            <span className="text-xs text-muted-foreground whitespace-nowrap">
              {formatted}
            </span>
          );
        },
      },
      {
        id: "status",
        header: "Status",
        enableSorting: false,
        cell: ({ row }) => {
          const st = row.original.status as WorkModeRequestStatusValue;
          return (
            <Badge variant="warning" className="text-[10px]">
              {WORK_MODE_REQUEST_STATUS_LABELS[st] ?? st}
            </Badge>
          );
        },
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row }) => {
          const req = row.original;
          const isOwn = Boolean(
            myEmployeeId && req.employeeId === myEmployeeId,
          );
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setDetailWmr(req)}
                className="h-7 px-2 text-xs"
              >
                <Eye className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                Details
              </Button>
              {caps.canReviewWorkModeApprovals && !isOwn && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => openWmrReviewModal(req, "approve")}
                    className="h-7 px-2 text-xs text-emerald-600"
                  >
                    <CheckCircle2
                      className="h-3.5 w-3.5 mr-1"
                      aria-hidden="true"
                    />
                    Approve
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => openWmrReviewModal(req, "reject")}
                    className="h-7 px-2 text-xs text-rose-600"
                  >
                    <XCircle
                      className="h-3.5 w-3.5 mr-1"
                      aria-hidden="true"
                    />
                    Reject
                  </Button>
                </>
              )}
            </div>
          );
        },
      },
    ],
    [myEmployeeId, caps.canReviewWorkModeApprovals, openWmrReviewModal],
  );

  const regularizationColumns = React.useMemo<
    ColumnDef<AttendanceRegularizationItem>[]
  >(
    () => [
      {
        id: "employee",
        header: "Employee",
        enableSorting: false,
        cell: ({ row }) => {
          const req = row.original;
          const empParts = formatEmployeeDisplayParts(req);
          const isOwn = Boolean(
            myEmployeeId && req.employeeId === myEmployeeId,
          );
          return (
            <div className="min-w-[160px] space-y-0.5">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-foreground">
                  {empParts.name}
                </span>
                {isOwn && (
                  <Badge variant="outline" className="text-[10px]">
                    Own
                  </Badge>
                )}
              </div>
              {empParts.code && (
                <div className="font-mono text-[11px] text-muted-foreground">
                  {empParts.code}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: "dateAndType",
        header: "Date & Type",
        enableSorting: false,
        cell: ({ row }) => {
          const req = row.original;
          const typeKey = req.type as RegularizationTypeValue;
          return (
            <div className="text-xs whitespace-nowrap space-y-0.5">
              <div className="font-medium text-foreground">
                {formatAttendanceDate(req.attendanceDate)}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {REGULARIZATION_TYPE_LABELS[typeKey] ?? req.type}
              </div>
            </div>
          );
        },
      },
      {
        id: "requestedTimes",
        header: "Requested Times",
        enableSorting: false,
        cell: ({ row }) => {
          const req = row.original;
          return (
            <div className="text-xs font-mono whitespace-nowrap text-foreground">
              {formatAttendanceDateTime(req.requestedCheckInTime)}{" "}
              <span className="text-muted-foreground">&rarr;</span>{" "}
              {formatAttendanceDateTime(req.requestedCheckOutTime)}
            </div>
          );
        },
      },
      {
        id: "reason",
        header: "Reason",
        enableSorting: false,
        cell: ({ row }) => (
          <p
            className="max-w-[240px] text-xs text-foreground line-clamp-2"
            title={row.original.reason}
          >
            {row.original.reason}
          </p>
        ),
      },
      {
        id: "status",
        header: "Status",
        enableSorting: false,
        cell: ({ row }) => {
          const st = row.original.status as RegularizationStatusValue;
          return (
            <Badge variant="warning" className="text-[10px]">
              {REGULARIZATION_STATUS_LABELS[st] ?? st}
            </Badge>
          );
        },
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row }) => {
          const req = row.original;
          const rowActions = resolveRegularizationRowActionState({
            canApprove: caps.canReviewTeamRegularizations,
            status: req.status,
            employeeId: req.employeeId,
            currentEmployeeId: myEmployeeId,
          });
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setDetailReg(req)}
                className="h-7 px-2 text-xs"
              >
                <Eye className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                Details
              </Button>
              {rowActions.canShowApproveReject ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => openRegReviewModal(req, "approve")}
                    className="h-7 px-2 text-xs text-emerald-600"
                  >
                    <CheckCircle2
                      className="h-3.5 w-3.5 mr-1"
                      aria-hidden="true"
                    />
                    Approve
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => openRegReviewModal(req, "reject")}
                    className="h-7 px-2 text-xs text-rose-600"
                  >
                    <XCircle className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                    Reject
                  </Button>
                </>
              ) : rowActions.showOwnPendingIndicator ? (
                <Badge
                  variant="secondary"
                  className="text-[10px]"
                  title="Self-review is not allowed"
                >
                  Own Request — Awaiting Review
                </Badge>
              ) : null}
            </div>
          );
        },
      },
    ],
    [myEmployeeId, caps.canReviewTeamRegularizations, openRegReviewModal],
  );

  const compOffColumns = React.useMemo<ColumnDef<CompOffItem>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const label = item.employee
            ? formatEmployeeLookupLabel(item.employee)
            : `Employee #${item.employeeId.slice(-6)}`;
          const isOwn = Boolean(
            myEmployeeId && item.employeeId === myEmployeeId,
          );
          return (
            <div className="flex items-center gap-1.5 min-w-[150px]">
              <span className="font-semibold text-foreground">{label}</span>
              {isOwn && (
                <Badge variant="outline" className="text-[10px]">
                  Own
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: "attendanceDate",
        header: "Worked Date",
        enableSorting: false,
        cell: ({ row }) => (
          <span className="font-mono text-xs text-foreground whitespace-nowrap">
            {row.original.attendanceDate}
          </span>
        ),
      },
      {
        id: "credits",
        header: "Claimed",
        enableSorting: false,
        cell: ({ row }) => (
          <span className="text-xs font-semibold text-foreground whitespace-nowrap">
            {row.original.earnedDays}d ({row.original.overtimeMinutes}m)
          </span>
        ),
      },
      {
        id: "status",
        header: "Status",
        enableSorting: false,
        cell: ({ row }) => {
          const st = row.original.status as CompOffStatusValue;
          return (
            <Badge
              variant={COMP_OFF_STATUS_BADGE_VARIANTS[st] ?? "secondary"}
              className="text-[10px]"
            >
              {COMP_OFF_STATUS_LABELS[st] ?? row.original.status}
            </Badge>
          );
        },
      },
      {
        id: "reason",
        header: "Reason",
        enableSorting: false,
        cell: ({ row }) => (
          <p
            className="line-clamp-2 max-w-[220px] text-muted-foreground"
            title={row.original.reason}
          >
            {row.original.reason || "—"}
          </p>
        ),
      },
      {
        id: "actions",
        header: () => <div className="text-right">Actions</div>,
        enableSorting: false,
        cell: ({ row }) => {
          const claim = row.original;
          const isOwn = Boolean(
            myEmployeeId && claim.employeeId === myEmployeeId,
          );
          const canAct =
            caps.canReviewCompOff && !isOwn && claim.status === "PENDING";

          return (
            <div className="flex justify-end gap-1 whitespace-nowrap">
              {caps.canViewCompOffDetail && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setDetailCompOff(claim)}
                  className="h-7 px-2 text-xs"
                >
                  <Eye className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                  Details
                </Button>
              )}
              {canAct && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setReviewCompOffIntent({
                        claim,
                        initialDecision: "APPROVED",
                      })
                    }
                    className="h-7 px-2 text-xs text-emerald-600"
                  >
                    <CheckCircle2
                      className="h-3.5 w-3.5 mr-1"
                      aria-hidden="true"
                    />
                    Approve
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setReviewCompOffIntent({
                        claim,
                        initialDecision: "REJECTED",
                      })
                    }
                    className="h-7 px-2 text-xs text-rose-600"
                  >
                    <XCircle
                      className="h-3.5 w-3.5 mr-1"
                      aria-hidden="true"
                    />
                    Reject
                  </Button>
                </>
              )}
            </div>
          );
        },
      },
    ],
    [myEmployeeId, caps.canReviewCompOff, caps.canViewCompOffDetail],
  );

  const expenseColumns = React.useMemo<ColumnDef<ExpenseItem>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        enableSorting: false,
        meta: {
          headerClassName: "w-[18%]",
          cellClassName: "max-w-[165px]",
        },
        cell: ({ row }) => {
          const item = row.original;
          const isOwn = Boolean(myEmployeeId && item.employeeId === myEmployeeId);
          const empName = item.employeeName || "Employee";
          const empCode = item.employeeCode || item.employeeId.slice(-8);
          return (
            <div className="min-w-0 max-w-[155px]">
              <div className="flex items-center gap-1 min-w-0">
                <span
                  className="truncate font-semibold text-foreground text-xs"
                  title={empName}
                >
                  {empName}
                </span>
                {isOwn && (
                  <Badge
                    variant="outline"
                    className="text-[10px] shrink-0 px-1.5 py-0"
                  >
                    Own
                  </Badge>
                )}
              </div>
              <p
                className="text-[11px] font-mono text-muted-foreground truncate"
                title={item.employeeCode || item.employeeId}
              >
                {empCode}
              </p>
            </div>
          );
        },
      },
      {
        id: "branch",
        header: "Branch",
        enableSorting: false,
        meta: {
          headerClassName: "w-[12%]",
          cellClassName: "max-w-[120px]",
        },
        cell: ({ row }) => (
          <span
            className="block max-w-[110px] truncate text-xs text-muted-foreground"
            title={row.original.branchName || "—"}
          >
            {row.original.branchName || "—"}
          </span>
        ),
      },
      {
        id: "title",
        header: "Expense",
        enableSorting: false,
        meta: {
          headerClassName: "w-[22%]",
          cellClassName: "max-w-[205px]",
        },
        cell: ({ row }) => {
          const item = row.original;
          const catLabel =
            EXPENSE_CATEGORY_LABELS[item.category as ExpenseCategoryValue] ??
            item.category;
          return (
            <div className="min-w-[110px] max-w-[195px]">
              <p
                className="font-medium text-xs text-foreground truncate"
                title={item.title}
              >
                {item.title}
              </p>
              <p
                className="text-[11px] text-muted-foreground truncate"
                title={catLabel}
              >
                {catLabel}
              </p>
            </div>
          );
        },
      },
      {
        id: "expenseDate",
        header: "Date",
        enableSorting: false,
        meta: {
          headerClassName: "whitespace-nowrap w-[10%]",
          cellClassName: "whitespace-nowrap",
        },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-foreground whitespace-nowrap">
            {formatIsoDateToDDMMYYYY(row.original.expenseDate)}
          </span>
        ),
      },
      {
        id: "amount",
        header: "Amount",
        enableSorting: false,
        meta: {
          headerClassName: "whitespace-nowrap w-[11%]",
          cellClassName: "whitespace-nowrap",
        },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-foreground whitespace-nowrap">
            {row.original.currency} {row.original.amount}
          </span>
        ),
      },
      {
        id: "status",
        header: "Status",
        enableSorting: false,
        meta: {
          headerClassName: "whitespace-nowrap w-[14%]",
          cellClassName: "whitespace-nowrap",
        },
        cell: ({ row }) => {
          const st = row.original.status;
          return (
            <Badge
              variant={EXPENSE_STATUS_BADGE_VARIANTS[st] ?? "secondary"}
              className="px-2 py-0.5 text-[10px] whitespace-nowrap"
            >
              {EXPENSE_STATUS_LABELS[st] ?? st}
            </Badge>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-right">Actions</div>,
        enableSorting: false,
        meta: {
          headerClassName: "text-right whitespace-nowrap w-[1%]",
          cellClassName: "text-right whitespace-nowrap",
        },
        cell: ({ row }) => {
          const item = row.original;
          const isOwn = Boolean(myEmployeeId && item.employeeId === myEmployeeId);
          const canAct =
            caps.canApproveTeamExpenses &&
            !isOwn &&
            item.status === "PENDING_MANAGER_APPROVAL";

          return (
            <div className="inline-flex items-center justify-end gap-1 whitespace-nowrap">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setDetailExpense(item)}
                className="h-7 px-2 text-xs shrink-0"
              >
                <Eye className="h-3 w-3 mr-1" aria-hidden="true" />
                Details
              </Button>
              {canAct ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setExpenseDecisionIntent({
                        expense: item,
                        decision: "APPROVE",
                      })
                    }
                    className="h-7 px-2 text-xs text-emerald-600 shrink-0"
                  >
                    <CheckCircle2
                      className="h-3 w-3 mr-1"
                      aria-hidden="true"
                    />
                    Approve
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setExpenseDecisionIntent({
                        expense: item,
                        decision: "REJECT",
                      })
                    }
                    className="h-7 px-2 text-xs text-rose-600 shrink-0"
                  >
                    <XCircle
                      className="h-3 w-3 mr-1"
                      aria-hidden="true"
                    />
                    Reject
                  </Button>
                </>
              ) : isOwn ? (
                <Badge
                  variant="secondary"
                  className="text-[10px] shrink-0"
                  title="Managers cannot approve their own expense claims"
                >
                  Own Claim
                </Badge>
              ) : null}
            </div>
          );
        },
      },
    ],
    [myEmployeeId, caps.canApproveTeamExpenses],
  );

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-5" data-testid="manager-workspace-shell">
      {/* Header Banner */}
      <Card className="border-amber-500/30 bg-card shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <Users className="h-4 w-4" aria-hidden="true" />
                </div>
                <CardTitle className="text-base font-bold text-foreground">
                  Manager — My Team Workspace
                </CardTitle>
                <Badge variant="outline" className="text-[10px]">
                  Team Scope
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Track your direct reports, review pending team leave approvals,
                and check your team leave calendar without mixing HR
                administration or personal ESS.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleRefreshAll}
                disabled={isRefreshingAny || !caps.canQueryTeamApis}
                className="gap-1.5 text-xs"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isRefreshingAny ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                Refresh
              </Button>
              {!isCheckingHrmsEligibility && Boolean(myEmployeeId) && canOpenTeamLeaves && (
                <Button asChild size="sm" className="gap-1.5 text-xs">
                  <Link href="/hr/leaves">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                    Team Leaves &amp; Approvals
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Profile Resolution / Unlinked Guard */}
      {isCheckingHrmsEligibility ? (
        <Card className="p-6 border-border">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            <span>Verifying linked employee profile for team scoping…</span>
          </div>
        </Card>
      ) : !myEmployeeId ? (
        <Card className="p-4 border-amber-500/30 bg-amber-500/5">
          <div className="flex items-start gap-2.5 text-xs">
            <Info
              className="h-4 w-4 text-amber-600 mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">
                No Linked Employee Profile
              </p>
              <p className="text-muted-foreground">
                Reporting-manager team rosters, leave approvals, and team
                calendars require a linked employee record to resolve your
                direct reports.
              </p>
            </div>
          </div>
        </Card>
      ) : (
        <>
          {/* 1. Compact Overview KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-7 gap-4">
            <Card className="p-4 border-border shadow-xs">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Total Direct Reports</span>
                <Users className="h-4 w-4 text-amber-600" aria-hidden="true" />
              </div>
              <div className="text-2xl font-bold text-foreground mt-1.5">
                {isLoadingManagerDashboard && !managerDashboardData ? (
                  <span
                    className="inline-block h-7 w-12 animate-pulse rounded bg-muted align-middle"
                    role="status"
                    aria-label="Loading direct reports count"
                  />
                ) : isManagerDashboardError ? (
                  <span className="text-base font-semibold text-destructive">
                    Error
                  </span>
                ) : (
                  (overviewCounts.totalDirectReports ?? "—")
                )}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                {isManagerDashboardError
                  ? "Unable to load team overview"
                  : overviewCounts.pendingApprovalEmployees > 0 ||
                      overviewCounts.separatedEmployees > 0
                    ? `${overviewCounts.pendingApprovalEmployees} pending onboarding · ${overviewCounts.separatedEmployees} separated`
                    : "All assigned direct reports"}
              </p>
            </Card>

            <Card className="p-4 border-border shadow-xs">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Active Team Members</span>
                <CheckCircle2
                  className="h-4 w-4 text-teal-600"
                  aria-hidden="true"
                />
              </div>
              <div className="text-2xl font-bold text-foreground mt-1.5">
                {isLoadingManagerDashboard && !managerDashboardData ? (
                  <span
                    className="inline-block h-7 w-12 animate-pulse rounded bg-muted align-middle"
                    role="status"
                    aria-label="Loading active team count"
                  />
                ) : isManagerDashboardError ? (
                  <span className="text-base font-semibold text-destructive">
                    Error
                  </span>
                ) : (
                  (overviewCounts.activeTeamMembers ?? "—")
                )}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                {isManagerDashboardError
                  ? "Unable to load active team count"
                  : "Active, probation & notice period"}
              </p>
            </Card>

            <Card className="p-4 border-border shadow-xs">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Pending Leave Approvals</span>
                <CheckCircle2
                  className="h-4 w-4 text-emerald-600"
                  aria-hidden="true"
                />
              </div>
              <div
                className="text-2xl font-bold text-foreground mt-1.5"
                data-testid="manager-kpi-pending-leaves"
              >
                {leaveKpiState.status === "loading" ? (
                  <span
                    className="inline-block h-7 w-12 animate-pulse rounded bg-muted align-middle"
                    role="status"
                    aria-label="Loading pending leave approvals"
                  />
                ) : leaveKpiState.status === "error" ? (
                  <span className="text-base font-semibold text-destructive">
                    Error
                  </span>
                ) : leaveKpiState.status === "unpermitted" ? (
                  "—"
                ) : (
                  leaveKpiState.value
                )}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                {leaveKpiState.status === "unpermitted"
                  ? "Requires leave_requests.view_pending_approvals"
                  : leaveKpiState.status === "error"
                    ? "Unable to load pending approvals"
                    : !caps.canViewPendingLeaveApprovals &&
                        leaveKpiState.status === "ready"
                      ? "Overview count from your approval scope"
                      : "Awaiting your decision"}
              </p>
            </Card>

            <Card className="p-4 border-border shadow-xs">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Team Leave Window</span>
                <CalendarDays
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
              </div>
              <div className="text-2xl font-bold text-foreground mt-1.5">
                {!caps.canViewTeamCalendar ? (
                  "—"
                ) : isLoadingCalendar && !teamCalendarData ? (
                  <span
                    className="inline-block h-7 w-12 animate-pulse rounded bg-muted align-middle"
                    role="status"
                    aria-label="Loading team leave window"
                  />
                ) : isCalendarError ? (
                  <span className="text-base font-semibold text-destructive">
                    Error
                  </span>
                ) : (
                  teamLeaves.length
                )}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                {!caps.canViewTeamCalendar
                  ? "Requires leave_calendar.view_team"
                  : isCalendarError
                    ? "Unable to load team leave window"
                    : `${teamHolidays.length} holiday(s) in selected window`}
              </p>
            </Card>

            {caps.canViewTeamWorkModeApprovals && (
              <Card className="p-4 border-border shadow-xs">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Pending WFH / On Duty</span>
                  <Clock
                    className="h-4 w-4 text-sky-600"
                    aria-hidden="true"
                  />
                </div>
                <div
                  className="text-2xl font-bold text-foreground mt-1.5"
                  data-testid="manager-kpi-pending-wmr"
                >
                  {wmrKpiState.status === "loading" ? (
                    <span
                      className="inline-block h-7 w-12 animate-pulse rounded bg-muted align-middle"
                      role="status"
                      aria-label="Loading pending WFH and On Duty requests"
                    />
                  ) : wmrKpiState.status === "error" ? (
                    <span className="text-base font-semibold text-destructive">
                      Error
                    </span>
                  ) : wmrKpiState.status === "unpermitted" ? (
                    "—"
                  ) : (
                    wmrKpiState.value
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {wmrKpiState.status === "error"
                    ? "Unable to load WFH / On Duty approvals"
                    : "Direct-report remote attendance requests"}
                </p>
              </Card>
            )}

            {caps.canViewTeamRegularizations && (
              <Card className="p-4 border-border shadow-xs">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Pending Regularizations</span>
                  <Clock
                    className="h-4 w-4 text-violet-600"
                    aria-hidden="true"
                  />
                </div>
                <div
                  className="text-2xl font-bold text-foreground mt-1.5"
                  data-testid="manager-kpi-pending-reg"
                >
                  {regKpiState.status === "loading" ? (
                    <span
                      className="inline-block h-7 w-12 animate-pulse rounded bg-muted align-middle"
                      role="status"
                      aria-label="Loading pending attendance regularizations"
                    />
                  ) : regKpiState.status === "error" ? (
                    <span className="text-base font-semibold text-destructive">
                      Error
                    </span>
                  ) : regKpiState.status === "unpermitted" ? (
                    "—"
                  ) : (
                    regKpiState.value
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {regKpiState.status === "error"
                    ? "Unable to load team regularizations"
                    : "Direct-report punch correction requests"}
                </p>
              </Card>
            )}

            {(caps.canViewTeamCompOff ||
              typeof dashboardPending?.compOffRequests === "number") && (
              <Card className="p-4 border-border shadow-xs">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Pending Comp-Off</span>
                  <Sparkles
                    className="h-4 w-4 text-indigo-600"
                    aria-hidden="true"
                  />
                </div>
                <div
                  className="text-2xl font-bold text-foreground mt-1.5"
                  data-testid="manager-kpi-pending-compoff"
                >
                  {compOffKpiState.status === "loading" ? (
                    <span
                      className="inline-block h-7 w-12 animate-pulse rounded bg-muted align-middle"
                      role="status"
                      aria-label="Loading pending comp-off reviews"
                    />
                  ) : compOffKpiState.status === "error" ? (
                    <span className="text-base font-semibold text-destructive">
                      Error
                    </span>
                  ) : compOffKpiState.status === "unpermitted" ? (
                    "—"
                  ) : (
                    compOffKpiState.value
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {compOffKpiState.status === "error"
                    ? "Unable to load pending team claims"
                    : "Pending team claim reviews"}
                </p>
              </Card>
            )}

            {caps.canViewPendingTeamExpenses && (
              <Card className="p-4 border-border shadow-xs">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Pending Expense Approvals</span>
                  <Receipt
                    className="h-4 w-4 text-amber-600"
                    aria-hidden="true"
                  />
                </div>
                <div
                  className="text-2xl font-bold text-foreground mt-1.5"
                  data-testid="manager-kpi-pending-expenses"
                >
                  {expenseKpiState.status === "loading" ? (
                    <span
                      className="inline-block h-7 w-12 animate-pulse rounded bg-muted align-middle"
                      role="status"
                      aria-label="Loading pending expense approvals"
                    />
                  ) : expenseKpiState.status === "error" ? (
                    <span className="text-base font-semibold text-destructive">
                      Error
                    </span>
                  ) : expenseKpiState.status === "unpermitted" ? (
                    "—"
                  ) : (
                    expenseKpiState.value
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {expenseKpiState.status === "error"
                    ? "Unable to load pending expenses"
                    : "Direct-report expense claims awaiting Stage 1"}
                </p>
              </Card>
            )}
          </div>

          {/* 1b. Today's Team Attendance Summary (Manager Scoped) */}
          {(isLoadingManagerDashboard ||
            isManagerDashboardError ||
            Boolean(todayAttendanceSummary)) && (
            <Card
              className="border-border overflow-hidden shadow-xs"
              data-testid="manager-today-attendance-card"
            >
              <CardHeader className="py-3 px-4 border-b border-border bg-muted/20 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                  <CardTitle className="text-sm font-semibold">
                    Today&apos;s Team Attendance
                  </CardTitle>
                  {todayAttendanceSummary && (
                    <Badge variant="outline" className="text-[11px]">
                      {todayAttendanceSummary.attendanceDate}
                    </Badge>
                  )}
                  {todayAttendanceSummary && (
                    <Badge variant="secondary" className="text-[11px]">
                      Eligible: {todayAttendanceSummary.eligibleTeamMembers} /{" "}
                      {todayAttendanceSummary.activeTeamMembers}
                    </Badge>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs self-start sm:self-auto"
                  onClick={() => {
                    void refetchManagerDashboard();
                    if (teamAttendanceRefetchRef.current) {
                      void teamAttendanceRefetchRef.current();
                    }
                  }}
                  disabled={isFetchingManagerDashboard}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 mr-1 ${
                      isFetchingManagerDashboard ? "animate-spin" : ""
                    }`}
                    aria-hidden="true"
                  />
                  Refresh
                </Button>
              </CardHeader>
              <CardContent className="p-4">
                {isLoadingManagerDashboard && !managerDashboardData ? (
                  <div
                    className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3"
                    role="status"
                    aria-label="Loading today team attendance summary"
                  >
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="h-16 rounded-md bg-muted animate-pulse"
                      />
                    ))}
                  </div>
                ) : isManagerDashboardError ? (
                  <div
                    role="alert"
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
                  >
                    <span className="flex items-center gap-1.5">
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {getErrorMessage(managerDashboardError)}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2.5 text-xs shrink-0"
                      onClick={() => void refetchManagerDashboard()}
                    >
                      Retry
                    </Button>
                  </div>
                ) : todayAttendanceSummary ? (
                  todayAttendanceSummary.activeTeamMembers === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No active direct reports scheduled for today.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-3">
                        {MANAGER_ATTENDANCE_KPI_CARDS.map((card) => {
                          const isSelected =
                            attendanceCategory === card.category;
                          return (
                            <button
                              key={card.category}
                              type="button"
                              aria-pressed={isSelected}
                              data-testid={`manager-attendance-kpi-${card.category}`}
                              onClick={() =>
                                handleAttendanceCategoryChange(
                                  resolveNextAttendanceCategory(
                                    attendanceCategory,
                                    card.category,
                                  ),
                                )
                              }
                              className={`rounded-md border p-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                isSelected
                                  ? "border-primary bg-primary/5 ring-1 ring-primary/40"
                                  : "border-border bg-background hover:bg-muted/40"
                              }`}
                            >
                              <div className="text-[11px] text-muted-foreground">
                                {card.label}
                              </div>
                              <div
                                className={`text-lg font-bold mt-0.5 ${card.valueClassName}`}
                              >
                                {todayAttendanceSummary[card.countKey]}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Present includes active checked-in, on-break, completed,
                        regularized, and late arrivals. Arrived Late, Checked In
                        Now, and On Break are overlap sub-metrics rather than
                        separate headcount buckets. Click any card to filter
                        employees below.
                      </p>

                      <ManagerTeamAttendanceSection
                        userId={user?.id ?? null}
                        enabled={Boolean(
                          caps.canQueryTeamApis &&
                            caps.canViewTodayAttendance &&
                            todayAttendanceSummary &&
                            todayAttendanceSummary.activeTeamMembers > 0,
                        )}
                        summary={todayAttendanceSummary}
                        category={attendanceCategory}
                        onCategoryChange={handleAttendanceCategoryChange}
                        searchInput={attendanceSearchInput}
                        onSearchInputChange={setAttendanceSearchInput}
                        debouncedSearch={debouncedAttendanceSearch}
                        page={attendancePage}
                        limit={attendanceLimit}
                        onPageChange={setAttendancePage}
                        onLimitChange={(nextLimit) => {
                          setAttendanceLimit(nextLimit);
                          setAttendancePage(1);
                        }}
                        onClearFilters={handleClearAttendanceFilters}
                        onRefetchExpose={handleExposeTeamAttendanceRefetch}
                      />
                    </div>
                  )
                ) : null}
              </CardContent>
            </Card>
          )}

          {/* 2. Pending Leave Approvals */}
          {caps.canViewPendingLeaveApprovals && (
            <Card className="border-border overflow-hidden shadow-xs">
              <CardHeader className="pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-bold">
                    Pending Team Leave Approvals ({pendingTotal})
                  </CardTitle>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Requests from your direct reports awaiting approval or
                    rejection.
                  </p>
                </div>
                {isPendingError && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void refetchPending()}
                    className="h-7 px-2.5 text-xs"
                  >
                    Retry
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-4">
                {isPendingError ? (
                  <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center gap-2 text-xs text-destructive">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      Unable to load pending approvals:{" "}
                      {getErrorMessage(pendingError)}
                    </span>
                  </div>
                ) : (
                  <DataTable
                    columns={pendingColumns}
                    data={pendingApprovals}
                    isLoading={isLoadingPending && !pendingRes}
                    isUpdating={isFetchingPending}
                    totalCount={pendingTotal}
                    pageIndex={pendingPage - 1}
                    pageSize={pendingLimit}
                    onPageChange={(idx) => setPendingPage(idx + 1)}
                    onPageSizeChange={(size) => {
                      setPendingLimit(size);
                      setPendingPage(1);
                    }}
                    getRowId={(row) => row.id}
                    skeletonRows={3}
                    emptyMessage="No pending team leave requests."
                  />
                )}
              </CardContent>
            </Card>
          )}

          {/* 2.5 Pending WFH / On Duty Approvals */}
          {caps.canViewTeamWorkModeApprovals && (
            <Card className="border-border overflow-hidden shadow-xs">
              <CardHeader className="pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-bold">
                    Pending WFH / On Duty Approvals ({pendingWorkModeTotal})
                  </CardTitle>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Pending remote attendance and on-duty requests from your
                    direct reports.
                  </p>
                </div>
                {isWmrPendingError && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void refetchWmrPending()}
                    className="h-7 px-2.5 text-xs"
                  >
                    Retry
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-4">
                {isWmrPendingError ? (
                  <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center gap-2 text-xs text-destructive">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      Unable to load pending WFH / On Duty approvals:{" "}
                      {getErrorMessage(wmrPendingError)}
                    </span>
                  </div>
                ) : (
                  <DataTable
                    columns={wmrColumns}
                    data={pendingWorkModeRequests}
                    isLoading={isLoadingWmrPending && !wmrPendingRes}
                    isUpdating={isFetchingWmrPending}
                    totalCount={pendingWorkModeTotal}
                    pageIndex={wmrPage - 1}
                    pageSize={wmrLimit}
                    onPageChange={(idx) => setWmrPage(idx + 1)}
                    onPageSizeChange={(size) => {
                      setWmrLimit(size);
                      setWmrPage(1);
                    }}
                    getRowId={(row) => row.id}
                    skeletonRows={3}
                    emptyMessage="No pending WFH or On Duty requests."
                  />
                )}
              </CardContent>
            </Card>
          )}

          {/* 2.6 Pending Attendance Regularizations */}
          {caps.canViewTeamRegularizations && (
            <Card className="border-border overflow-hidden shadow-xs">
              <CardHeader className="pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-bold">
                    Pending Attendance Regularizations (
                    {pendingRegularizationsTotal})
                  </CardTitle>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Pending attendance punch regularization requests from your
                    direct reports.
                  </p>
                </div>
                {isRegPendingError && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void refetchRegPending()}
                    className="h-7 px-2.5 text-xs"
                  >
                    Retry
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-4">
                {isRegPendingError ? (
                  <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center gap-2 text-xs text-destructive">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      Unable to load pending attendance regularizations:{" "}
                      {getErrorMessage(regPendingError)}
                    </span>
                  </div>
                ) : (
                  <DataTable
                    columns={regularizationColumns}
                    data={pendingRegularizations}
                    isLoading={isLoadingRegPending && !regPendingRes}
                    isUpdating={isFetchingRegPending}
                    totalCount={pendingRegularizationsTotal}
                    pageIndex={regPage - 1}
                    pageSize={regLimit}
                    onPageChange={(idx) => setRegPage(idx + 1)}
                    onPageSizeChange={(size) => {
                      setRegLimit(size);
                      setRegPage(1);
                    }}
                    getRowId={(row) => row.id}
                    skeletonRows={3}
                    emptyMessage="No pending attendance regularization requests."
                  />
                )}
              </CardContent>
            </Card>
          )}

          {/* 3. My Team (Independent Paginated Roster) & Team Leave Calendar */}
          {caps.canViewMyTeam && (
            <ManagerMyTeamSection
              userId={user?.id ?? null}
              enabled={Boolean(caps.canQueryTeamApis && caps.canViewMyTeam)}
              onRefetchExpose={handleExposeMyTeamRefetch}
              onFetchingChange={setIsFetchingMyTeam}
            />
          )}

          {caps.canViewTeamCalendar && (
            <Card className="border-border overflow-hidden shadow-xs">
              <CardHeader className="pb-3 border-b border-border/60 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm font-bold">
                      Team Leave Calendar
                    </CardTitle>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Scheduled team leaves and applicable holidays for the
                      selected date range.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Start Date"
                    type="date"
                    value={calStart}
                    onChange={(e) => setCalStart(e.target.value)}
                  />
                  <Input
                    label="End Date"
                    type="date"
                    value={calEnd}
                    onChange={(e) => setCalEnd(e.target.value)}
                  />
                </div>
              </CardHeader>
              <CardContent className="p-4 space-y-4 text-xs">
                {isInvalidCalendarRange ? (
                  <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-destructive">
                    Start date cannot be after End date.
                  </div>
                ) : isCalendarError ? (
                  <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center justify-between gap-2 text-destructive">
                    <span>
                      Unable to load team calendar:{" "}
                      {getErrorMessage(calendarError)}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void refetchCalendar()}
                    >
                      Retry
                    </Button>
                  </div>
                ) : isLoadingCalendar && !teamCalendarData ? (
                  <div className="flex items-center gap-2 text-muted-foreground py-4">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Loading team leave calendar…</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                    <div>
                      <h4 className="font-semibold text-foreground mb-2">
                        Scheduled Team Leaves ({teamLeaves.length})
                      </h4>
                      {teamLeaves.length === 0 ? (
                        <p className="text-muted-foreground">
                          No scheduled team leaves in this window.
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                          {teamLeaves.map((entry, idx) => {
                            const st = entry.status as LeaveRequestStatusValue;
                            return (
                              <div
                                key={entry.id || entry._id || idx}
                                className="p-2.5 rounded-md border border-border flex items-center justify-between gap-2"
                              >
                                <div className="space-y-0.5">
                                  <div className="font-medium text-foreground">
                                    {entry.employee
                                      ? formatEmployeeLookupLabel(entry.employee)
                                      : entry.employeeName ||
                                        entry.employeeId}{" "}
                                    ({entry.leaveTypeSnapshot?.code || entry.code || "Leave"})
                                  </div>
                                  <div className="font-mono text-muted-foreground">
                                    {entry.startDate} &rarr; {entry.endDate}
                                    {typeof entry.totalDays === "number"
                                      ? ` (${entry.totalDays}d)`
                                      : ""}
                                  </div>
                                </div>
                                {entry.status && (
                                  <Badge
                                    variant={
                                      LEAVE_STATUS_BADGE_VARIANTS[st] ??
                                      "secondary"
                                    }
                                    className="text-[10px]"
                                  >
                                    {LEAVE_REQUEST_STATUS_LABELS[st] ??
                                      entry.status}
                                  </Badge>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div>
                      <h4 className="font-semibold text-foreground mb-2">
                        Applicable Holidays ({teamHolidays.length})
                      </h4>
                      {teamHolidays.length === 0 ? (
                        <p className="text-muted-foreground">
                          No holidays in this window.
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                          {teamHolidays.map((holiday, idx) => (
                            <div
                              key={holiday.id || holiday._id || idx}
                              className="p-2.5 rounded-md border border-border flex items-center justify-between gap-2"
                            >
                              <div>
                                <span className="font-medium text-foreground">
                                  {holiday.name}
                                </span>
                                {holiday.type && (
                                  <Badge
                                    variant="outline"
                                    className="ml-2 text-[10px]"
                                  >
                                    {holiday.type}
                                  </Badge>
                                )}
                              </div>
                              <span className="font-mono text-muted-foreground">
                                {holiday.date}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* 4. Pending Comp-Off Reviews (Manager-Scoped Only) */}
          {caps.canViewTeamCompOff && (
            <Card className="border-border overflow-hidden shadow-xs">
              <CardHeader className="pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-bold">
                    Pending Comp-Off Reviews ({compOffTotal})
                  </CardTitle>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Pending compensatory-off claims for direct-report review.
                  </p>
                </div>
                {isCompOffError && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void refetchCompOff()}
                    className="h-7 px-2.5 text-xs"
                  >
                    Retry
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-4">
                {isCompOffError ? (
                  <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center gap-2 text-xs text-destructive">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      Unable to load pending Comp-Off claims:{" "}
                      {getErrorMessage(compOffError)}
                    </span>
                  </div>
                ) : (
                  <DataTable
                    columns={compOffColumns}
                    data={compOffClaims}
                    isLoading={isLoadingCompOff && !compOffRes}
                    isUpdating={isFetchingCompOff}
                    totalCount={compOffTotal}
                    pageIndex={compOffPage - 1}
                    pageSize={compOffLimit}
                    onPageChange={(idx) => setCompOffPage(idx + 1)}
                    onPageSizeChange={(size) => {
                      setCompOffLimit(size);
                      setCompOffPage(1);
                    }}
                    getRowId={(row) => row.id}
                    skeletonRows={3}
                    emptyMessage="No pending team Comp-Off claims."
                  />
                )}
              </CardContent>
            </Card>
          )}

          {/* 5. Pending Expense Approvals (Manager-Scoped Only) */}
          {caps.canViewPendingTeamExpenses && (
            <Card
              className="border-border overflow-hidden shadow-xs"
              data-testid="manager-pending-expenses-section"
            >
              <CardHeader className="pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-bold flex items-center gap-2">
                    <Receipt
                      className="h-4 w-4 text-amber-600"
                      aria-hidden="true"
                    />
                    Pending Expense Approvals ({expensePendingTotal})
                  </CardTitle>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Reimbursable expense claims from your direct reports awaiting
                    Stage 1 manager review.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void refetchExpensePending()}
                    disabled={isFetchingExpensePending}
                    className="h-7 px-2.5 text-xs gap-1"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${isFetchingExpensePending ? "animate-spin" : ""}`}
                      aria-hidden="true"
                    />
                    Refresh
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-3 sm:p-4">
                {isExpensePendingError ? (
                  <div
                    role="alert"
                    className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center justify-between gap-3 text-xs text-destructive"
                  >
                    <div className="flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>
                        Unable to load pending team expense claims:{" "}
                        {getErrorMessage(expensePendingError)}
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void refetchExpensePending()}
                      className="h-7 px-2.5 text-xs shrink-0"
                    >
                      Retry
                    </Button>
                  </div>
                ) : (
                  <DataTable
                    columns={expenseColumns}
                    data={expensePendingClaims}
                    isLoading={isLoadingExpensePending && !expensePendingRes}
                    isUpdating={
                      isFetchingExpensePending && !isLoadingExpensePending
                    }
                    totalCount={expensePendingTotal}
                    pageIndex={expensePage - 1}
                    pageSize={expenseLimit}
                    showRangeSummary
                    hideWhenEmpty
                    tableClassName="w-full min-w-[760px] lg:min-w-0"
                    headerCellClassName="px-2.5 py-2.5 text-[11px]"
                    bodyCellClassName="px-2.5 py-2.5"
                    onPageChange={(idx) => setExpensePage(idx + 1)}
                    onPageSizeChange={(size) => {
                      setExpenseLimit(size);
                      setExpensePage(1);
                    }}
                    getRowId={(row) => row.id}
                    skeletonRows={3}
                    emptyMessage="No pending team expense claims."
                  />
                )}
              </CardContent>
            </Card>
          )}

          {!isLoadingManagerDashboard &&
            !isManagerDashboardError &&
            !todayAttendanceSummary &&
            !caps.canViewMyTeam &&
            !caps.canViewPendingLeaveApprovals &&
            !caps.canViewTeamWorkModeApprovals &&
            !caps.canViewTeamRegularizations &&
            !caps.canViewTeamCompOff &&
            !caps.canViewPendingTeamExpenses &&
            !caps.canViewTeamCalendar && (
              <Card
                className="p-6 border-border shadow-xs"
                data-testid="manager-no-queues-empty"
              >
                <div className="flex items-start gap-3 text-sm text-muted-foreground">
                  <Info className="h-4 w-4 mt-0.5 shrink-0 text-primary" />
                  <div>
                    <p className="font-medium text-foreground">
                      No team queues or calendar views enabled for your role
                    </p>
                    <p className="text-xs mt-1">
                      You have team oversight access, but your current permissions
                      do not include leave, attendance, regularization, comp-off,
                      or expense queues.
                    </p>
                  </div>
                </div>
              </Card>
            )}
        </>
      )}

      {/* Reused Modals (Existing Leaves & Comp-Off Workflows) */}
      <LeaveRequestDetailModal
        isOpen={Boolean(detailLeave)}
        request={detailLeave}
        canFetchDetail={caps.canViewLeaveRequestDetail}
        employeeLabel={
          detailLeave?.employee
            ? formatEmployeeLookupLabel(detailLeave.employee)
            : detailLeave?.employeeId
        }
        canApprove={
          caps.canApproveLeave &&
          Boolean(
            detailLeave &&
              (!myEmployeeId || detailLeave.employeeId !== myEmployeeId),
          )
        }
        canReject={
          caps.canRejectLeave &&
          Boolean(
            detailLeave &&
              (!myEmployeeId || detailLeave.employeeId !== myEmployeeId),
          )
        }
        onRequestApprove={(req) => setApproveTarget(req)}
        onRequestReject={(req) => setRejectTarget(req)}
        onClose={() => setDetailLeave(null)}
      />

      <ApproveLeaveModal
        isOpen={Boolean(approveTarget)}
        request={approveTarget}
        employeeLabel={
          approveTarget?.employee
            ? formatEmployeeLookupLabel(approveTarget.employee)
            : approveTarget?.employeeId
        }
        onClose={() => setApproveTarget(null)}
      />

      <RejectLeaveModal
        isOpen={Boolean(rejectTarget)}
        request={rejectTarget}
        employeeLabel={
          rejectTarget?.employee
            ? formatEmployeeLookupLabel(rejectTarget.employee)
            : rejectTarget?.employeeId
        }
        onClose={() => setRejectTarget(null)}
      />

      <CompOffDetailModal
        isOpen={Boolean(detailCompOff)}
        claim={detailCompOff}
        canFetchDetail={caps.canViewCompOffDetail}
        canViewEmployees={false}
        canViewRedeemedLeave={caps.canViewLeaveRequestDetail}
        employeeLabelMap={compOffEmployeeLabelMap}
        onClose={() => setDetailCompOff(null)}
      />

      <CompOffReviewModal
        intent={reviewCompOffIntent}
        employeeLabel={
          reviewCompOffIntent
            ? (compOffEmployeeLabelMap[reviewCompOffIntent.claim.employeeId] ??
              `Employee #${reviewCompOffIntent.claim.employeeId.slice(-6)}`)
            : ""
        }
        myEmployeeId={myEmployeeId}
        onClose={() => setReviewCompOffIntent(null)}
      />

      {/* Reused Work Mode Request Detail & Review Modals */}
      <WorkModeRequestDetailModal
        isOpen={Boolean(detailWmr)}
        request={detailWmr}
        employeeLabel={
          detailWmr?.employee
            ? `${detailWmr.employee.firstName} ${detailWmr.employee.lastName}${detailWmr.employee.employeeCode ? ` (${detailWmr.employee.employeeCode})` : ""}`.trim()
            : detailWmr?.employeeId
        }
        onClose={() => setDetailWmr(null)}
      />

      <Modal
        isOpen={Boolean(reviewWmrIntent)}
        onClose={() => !isSubmittingWmrReview && setReviewWmrIntent(null)}
        title={
          reviewWmrIntent?.action === "approve"
            ? "Approve WFH / On Duty Request"
            : "Reject WFH / On Duty Request"
        }
        description={
          reviewWmrIntent
            ? `${WORK_MODE_REQUEST_TYPE_LABELS[reviewWmrIntent.item.requestType]} · ${reviewWmrIntent.item.startDate}${reviewWmrIntent.item.endDate !== reviewWmrIntent.item.startDate ? ` to ${reviewWmrIntent.item.endDate}` : ""}`
            : undefined
        }
        className="max-w-md p-0 shadow-lg"
        headerClassName="px-6 py-4"
        bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
      >
        <form onSubmit={handleSubmitWmrReview} className="flex flex-col">
          <div className="px-6 py-4 space-y-3">
            {wmrReviewError && (
              <div
                role="alert"
                className="rounded-md bg-destructive/10 border border-destructive/20 p-3 flex items-start gap-2 text-xs text-destructive"
              >
                <AlertCircle
                  className="h-4 w-4 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{wmrReviewError}</span>
              </div>
            )}
            <Textarea
              label={
                reviewWmrIntent?.action === "reject"
                  ? "Rejection Reason * (Min 5 chars)"
                  : "Approval Remarks (Optional)"
              }
              value={wmrReviewText}
              disabled={isSubmittingWmrReview}
              maxLength={500}
              onChange={(e) => setWmrReviewText(e.target.value)}
              placeholder={
                reviewWmrIntent?.action === "reject"
                  ? "Explain why this request is rejected..."
                  : "Optional notes for the employee..."
              }
              className="min-h-[85px] text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 px-6 py-4 border-t border-border bg-muted/20">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmittingWmrReview}
              onClick={() => setReviewWmrIntent(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={
                reviewWmrIntent?.action === "reject" ? "destructive" : "default"
              }
              disabled={isSubmittingWmrReview}
              className="gap-1.5"
            >
              {isSubmittingWmrReview && (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              )}
              {reviewWmrIntent?.action === "approve"
                ? "Confirm Approval"
                : "Confirm Rejection"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reused Attendance Regularization Detail & Review Modals */}
      <RegularizationDetailModal
        isOpen={Boolean(detailReg)}
        regularization={detailReg}
        employeeLabel={
          detailReg?.employee
            ? formatEmployeeLookupLabel(detailReg.employee)
            : detailReg?.employeeId
        }
        onClose={() => setDetailReg(null)}
      />

      <Modal
        isOpen={Boolean(reviewRegIntent)}
        onClose={() => !isSubmittingRegReview && setReviewRegIntent(null)}
        title={
          reviewRegIntent?.action === "approve"
            ? "Approve Regularization Request"
            : "Reject Regularization Request"
        }
        description={
          reviewRegIntent
            ? `${formatEmployeeDisplayParts(reviewRegIntent.item).name} · ${formatAttendanceDate(reviewRegIntent.item.attendanceDate)} · ${REGULARIZATION_TYPE_LABELS[reviewRegIntent.item.type as RegularizationTypeValue] ?? reviewRegIntent.item.type}`
            : undefined
        }
        className="max-w-md p-0 shadow-lg"
        headerClassName="px-6 py-4"
        bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
      >
        <form onSubmit={handleSubmitRegReview} className="flex flex-col">
          <div className="px-6 py-4 space-y-3">
            {regReviewError && (
              <div
                role="alert"
                className="rounded-md bg-destructive/10 border border-destructive/20 p-3 flex items-start gap-2 text-xs text-destructive"
              >
                <AlertCircle
                  className="h-4 w-4 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{regReviewError}</span>
              </div>
            )}
            <Textarea
              label={
                reviewRegIntent?.action === "reject"
                  ? "Rejection Reason * (Min 3 chars)"
                  : "Approval Remarks (Optional)"
              }
              value={regReviewText}
              disabled={isSubmittingRegReview}
              maxLength={500}
              onChange={(e) => setRegReviewText(e.target.value)}
              placeholder={
                reviewRegIntent?.action === "reject"
                  ? "Explain why this request is rejected..."
                  : "Optional notes for the employee..."
              }
              className="min-h-[85px] text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 px-6 py-4 border-t border-border bg-muted/20">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmittingRegReview}
              onClick={() => setReviewRegIntent(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={
                reviewRegIntent?.action === "reject" ? "destructive" : "default"
              }
              disabled={isSubmittingRegReview}
              className="gap-1.5"
            >
              {isSubmittingRegReview && (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              )}
              {reviewRegIntent?.action === "approve"
                ? "Confirm Approval"
                : "Confirm Rejection"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Manager Expense Detail & Stage-1 Decision Modals */}
      <ExpenseDetailModal
        isOpen={Boolean(detailExpense)}
        expense={detailExpense}
        mode="manager"
        onClose={() => setDetailExpense(null)}
        renderFooterActions={(record) => {
          const isOwn = Boolean(
            myEmployeeId && record.employeeId === myEmployeeId,
          );
          if (
            !caps.canApproveTeamExpenses ||
            isOwn ||
            record.status !== "PENDING_MANAGER_APPROVAL"
          ) {
            return null;
          }
          return (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setExpenseDecisionIntent({
                    expense: record,
                    decision: "APPROVE",
                  })
                }
                className="h-8 text-xs gap-1 text-emerald-700 border-emerald-500/40 hover:bg-emerald-500/10"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Approve
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setExpenseDecisionIntent({
                    expense: record,
                    decision: "REJECT",
                  })
                }
                className="h-8 text-xs gap-1 text-destructive border-destructive/40 hover:bg-destructive/10"
              >
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Reject
              </Button>
            </>
          );
        }}
      />

      <ManagerExpenseDecisionModal
        isOpen={Boolean(expenseDecisionIntent)}
        expense={expenseDecisionIntent?.expense ?? null}
        decision={expenseDecisionIntent?.decision ?? "APPROVE"}
        onClose={() => setExpenseDecisionIntent(null)}
        onSuccess={(updated) => {
          if (detailExpense?.id === updated.id) {
            setDetailExpense(updated);
          }
        }}
      />
    </div>
  );
}
