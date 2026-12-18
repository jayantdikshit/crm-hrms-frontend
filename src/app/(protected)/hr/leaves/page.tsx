"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  AlertCircle,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Eye,
  History,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Wallet,
  XCircle,
} from "lucide-react";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { useHrmsEligibility } from "@/hooks/useHrmsEligibility";
import { useWorkspace } from "@/hooks/useWorkspace";
import {
  evaluateHrBalanceInspectorPermissions,
  evaluateLeavesPortalScope,
  resolveHrLeavesCalendarMode,
} from "@/lib/workspace/workspaceState";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { ORG_LOOKUP_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import { branchKeys, getAllBranches } from "@/features/hr/branches/branchesService";
import {
  departmentKeys,
  getAllDepartments,
} from "@/features/hr/departments/departmentsService";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { ConfirmActionModal } from "@/components/ui/confirm-modal";
import {
  getEmployeeLeaveBalances,
  getMyLeaveBalances,
  getMyLeaveCalendar,
  getMyLeaveRequests,
  getMyApplicableLeaveTypes,
  getMyLeaveTransactions,
  getOrganizationLeaveCalendar,
  getPendingLeaveApprovals,
  getTeamLeaveCalendar,
  invalidateCompOffConfigQueries,
  invalidateCompOffQueries,
  invalidateLeaveEssQueries,
  leaveKeys,
  leaveTypeKeys,
  listLeaveRequests,
  listLeaveTypes,
} from "@/features/hr/leaves/leavesService";
import { ApplyLeaveModal } from "@/features/hr/leaves/components/ApplyLeaveModal";
import { ApproveLeaveModal } from "@/features/hr/leaves/components/ApproveLeaveModal";
import { BalanceOperationsSection } from "@/features/hr/leaves/components/BalanceOperationsSection";
import { CancelLeaveModal } from "@/features/hr/leaves/components/CancelLeaveModal";
import { CarryForwardModal } from "@/features/hr/leaves/components/CarryForwardModal";
import { EmployeeCompOffSection } from "@/features/hr/leaves/components/EmployeeCompOffSection";
import { EmployeeLeaveTransactionsSection } from "@/features/hr/leaves/components/EmployeeLeaveTransactionsSection";
import { ReconcileLeaveCancellationModal } from "@/features/hr/leaves/components/ReconcileLeaveCancellationModal";
import { RejectLeaveModal } from "@/features/hr/leaves/components/RejectLeaveModal";
import { AsyncEmployeeSelect } from "@/features/hr/shared/components/AsyncEmployeeSelect";
import { formatEmployeeLookupLabel } from "@/features/hr/shared/components/asyncEmployeeSelectUtils";
import { CompOffSettingsTabSection } from "@/features/hr/leaves/components/CompOffSettingsTabSection";
import { CompOffTabSection } from "@/features/hr/leaves/components/CompOffTabSection";
import {
  LEAVE_STATUS_BADGE_VARIANTS,
  LeaveRequestDetailModal,
} from "@/features/hr/leaves/components/LeaveRequestDetailModal";
import { LeaveTypesTabSection } from "@/features/hr/leaves/components/LeaveTypesTabSection";
import {
  getLeaveCalendarMonthDateRange,
  LEAVE_REQUEST_STATUS_LABELS,
  LEAVE_REQUEST_STATUSES,
  LEAVE_TRANSACTION_TYPE_LABELS,
  LEAVE_TRANSACTION_TYPES,
  type LeaveRequestStatusValue,
  type LeaveTransactionTypeValue,
} from "@/schemas/leave.schema";
import type {
  EssLeaveTypeItem,
  LeaveRequestItem,
  LeaveTypeItem,
} from "@/features/hr/leaves/types";

export default function LeavesPage() {
  return (
    <React.Suspense
      fallback={
        <div className="py-16 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Loading leaves portal...</span>
        </div>
      }
    >
      <LeavesPageContent />
    </React.Suspense>
  );
}

function LeavesPageContent() {
  const searchParams = useSearchParams();
  const { user, isSuperAdmin, hasPermission, hasAnyPermission } = useAuth();
  const {
    employeeProfile,
    isChecking: isCheckingEmployeeProfile,
  } = useHrmsEligibility();
  const {
    effectiveWorkspace,
    canAccessHrWorkspace,
    canAccessManagerWorkspace,
  } = useWorkspace();
  const queryClient = useQueryClient();

  const {
    isHrWorkspace,
    isManagerWorkspace,
    isEssWorkspace,
    hrAdminScoped,
    teamReviewScoped,
    essScoped,
  } = evaluateLeavesPortalScope({
    isSuperAdmin,
    effectiveWorkspace,
    canAccessHrWorkspace,
    canAccessManagerWorkspace,
  });

  const canApprove =
    teamReviewScoped &&
    hasPermission(PERMISSIONS.LEAVE_REQUESTS_APPROVE);
  const canReject =
    teamReviewScoped && hasPermission(PERMISSIONS.LEAVE_REQUESTS_REJECT);
  const canReconcile =
    hrAdminScoped && hasPermission(PERMISSIONS.LEAVE_REQUESTS_APPROVE);
  const canApply =
    essScoped && hasPermission(PERMISSIONS.LEAVE_REQUESTS_APPLY);
  const hasLinkedEmployeeProfile = Boolean(employeeProfile?.id);
  const canViewMyReqs =
    essScoped && hasPermission(PERMISSIONS.LEAVE_REQUESTS_VIEW_OWN);
  const canCancelOwn =
    essScoped && hasPermission(PERMISSIONS.LEAVE_REQUESTS_CANCEL_OWN);
  const canHrCancel =
    hrAdminScoped &&
    hasAnyPermission(
      PERMISSIONS.LEAVE_REQUESTS_EDIT,
      PERMISSIONS.LEAVES_EDIT,
    );
  const canViewTeamReqs =
    teamReviewScoped &&
    hasAnyPermission(
      PERMISSIONS.LEAVE_REQUESTS_VIEW_TEAM,
      ...(hrAdminScoped
        ? [PERMISSIONS.LEAVE_REQUESTS_VIEW, PERMISSIONS.LEAVES_VIEW]
        : []),
    );
  const canViewPending =
    teamReviewScoped &&
    hasPermission(PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS);
  const canViewTypes =
    hrAdminScoped && hasPermission(PERMISSIONS.LEAVE_TYPES_VIEW);
  const canLoadLeaveTypes =
    (hrAdminScoped || teamReviewScoped) &&
    hasPermission(PERMISSIONS.LEAVE_TYPES_VIEW);
  const canCreateTypes =
    hrAdminScoped && hasPermission(PERMISSIONS.LEAVE_TYPES_CREATE);
  const canEditTypes =
    hrAdminScoped && hasPermission(PERMISSIONS.LEAVE_TYPES_EDIT);
  const canDeleteTypes =
    hrAdminScoped && hasPermission(PERMISSIONS.LEAVE_TYPES_DELETE);
  const canAllocateBal =
    hrAdminScoped && hasPermission(PERMISSIONS.LEAVE_BALANCES_ALLOCATE);
  const canAdjustBal =
    hrAdminScoped && hasPermission(PERMISSIONS.LEAVE_BALANCES_ADJUST);
  const canCarryForward =
    hrAdminScoped && hasPermission(PERMISSIONS.LEAVE_BALANCES_CARRY_FORWARD);
  const { canViewEmpBal, canViewEmpTx } =
    evaluateHrBalanceInspectorPermissions({
      teamReviewScoped,
      hrAdminScoped,
      hasAnyPermission,
    });
  const canViewMyBal =
    essScoped && hasPermission(PERMISSIONS.LEAVE_BALANCES_VIEW_OWN);
  const canViewMyTransactions =
    essScoped &&
    hasPermission(PERMISSIONS.LEAVE_BALANCES_VIEW_OWN_TRANSACTIONS);
  const canClaimCompOff =
    essScoped && hasPermission(PERMISSIONS.COMP_OFF_CLAIM);
  const canViewMyCompOff =
    essScoped && hasPermission(PERMISSIONS.COMP_OFF_VIEW_OWN);
  const canShowMyCompOffTab = canClaimCompOff || canViewMyCompOff;
  const canViewTeamCompOff =
    teamReviewScoped && hasPermission(PERMISSIONS.COMP_OFF_VIEW_TEAM);
  const canViewDetailCompOff = isEssWorkspace
    ? hasPermission(PERMISSIONS.COMP_OFF_VIEW_OWN)
    : isHrWorkspace
      ? hasAnyPermission(
          PERMISSIONS.COMP_OFF_VIEW_TEAM,
          PERMISSIONS.COMP_OFF_VIEW,
          PERMISSIONS.LEAVES_VIEW,
        )
      : isManagerWorkspace
        ? hasPermission(PERMISSIONS.COMP_OFF_VIEW_TEAM)
        : hasAnyPermission(
            PERMISSIONS.COMP_OFF_VIEW_OWN,
            PERMISSIONS.COMP_OFF_VIEW_TEAM,
            PERMISSIONS.COMP_OFF_VIEW,
            PERMISSIONS.LEAVES_VIEW,
          );
  const canReviewCompOff =
    teamReviewScoped && hasPermission(PERMISSIONS.COMP_OFF_REVIEW);
  const canViewCompOffConfig =
    hrAdminScoped && hasPermission(PERMISSIONS.COMP_OFF_CONFIG_VIEW);
  const canEditCompOffConfig =
    hrAdminScoped && hasPermission(PERMISSIONS.COMP_OFF_CONFIG_EDIT);
  const canAccessHrCompOff =
    teamReviewScoped &&
    (canViewTeamCompOff || canReviewCompOff || canViewDetailCompOff);
  const canViewEmployees =
    hrAdminScoped && hasPermission(PERMISSIONS.EMPLOYEES_VIEW);
  const canLookupLeaveEmployees =
    teamReviewScoped &&
    hasAnyPermission(
      PERMISSIONS.LEAVE_REQUESTS_VIEW_TEAM,
      PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
      PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM,
      PERMISSIONS.COMP_OFF_VIEW_TEAM,
      PERMISSIONS.LEAVE_BALANCES_VIEW_TEAM,
      PERMISSIONS.LEAVE_BALANCES_VIEW_TEAM_TRANSACTIONS,
      ...(hrAdminScoped
        ? [
            PERMISSIONS.EMPLOYEES_VIEW,
            PERMISSIONS.LEAVE_BALANCES_ALLOCATE,
            PERMISSIONS.LEAVE_BALANCES_ADJUST,
            PERMISSIONS.LEAVE_BALANCES_CARRY_FORWARD,
            PERMISSIONS.LEAVE_REQUESTS_VIEW,
            PERMISSIONS.LEAVES_VIEW,
            PERMISSIONS.COMP_OFF_VIEW,
            PERMISSIONS.LEAVE_CALENDAR_VIEW_ORGANIZATION,
          ]
        : []),
    );
  const canViewOrgCal =
    hrAdminScoped &&
    hasPermission(PERMISSIONS.LEAVE_CALENDAR_VIEW_ORGANIZATION);
  const canViewBranches =
    canViewOrgCal && hasPermission(PERMISSIONS.BRANCHES_VIEW);
  const canViewDepartments =
    canViewOrgCal && hasPermission(PERMISSIONS.DEPARTMENTS_VIEW);
  const canViewTeamCal = hasPermission(PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM);
  const calendarMode = resolveHrLeavesCalendarMode({
    canViewOrgCal,
    teamReviewScoped,
    canViewTeamCal,
  });
  const canViewCal = isEssWorkspace
    ? hasPermission(PERMISSIONS.LEAVE_CALENDAR_VIEW_OWN)
    : isManagerWorkspace
      ? hasPermission(PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM)
      : isHrWorkspace
        ? hasAnyPermission(
            PERMISSIONS.LEAVE_CALENDAR_VIEW_ORGANIZATION,
            PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM,
          )
        : hasAnyPermission(
            PERMISSIONS.LEAVE_CALENDAR_VIEW_ORGANIZATION,
            PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM,
            PERMISSIONS.LEAVE_CALENDAR_VIEW_OWN,
          );
  const orgReqScope: "org" | "team" =
    hrAdminScoped &&
    hasAnyPermission(PERMISSIONS.LEAVE_REQUESTS_VIEW, PERMISSIONS.LEAVES_VIEW)
      ? "org"
      : "team";
  const compOffScope: "org" | "team" =
    hrAdminScoped &&
    hasAnyPermission(PERMISSIONS.COMP_OFF_VIEW, PERMISSIONS.LEAVES_VIEW)
      ? "org"
      : "team";

  type LeavesPageTab =
    | "requests"
    | "balances"
    | "my-compoff"
    | "compoff"
    | "compoff-settings"
    | "types"
    | "calendar";

  const canShowRequestsTab =
    canViewPending ||
    canViewTeamReqs ||
    canViewMyReqs ||
    canApply;
  const canShowBalancesTab =
    canViewMyBal ||
    canViewMyTransactions ||
    canViewEmpBal ||
    canViewEmpTx ||
    canAllocateBal ||
    canAdjustBal ||
    canCarryForward;
  const canShowCompOffConfigTab = canViewCompOffConfig;

  const defaultTab: LeavesPageTab = canShowRequestsTab
    ? "requests"
    : canShowBalancesTab
      ? "balances"
      : canShowMyCompOffTab
        ? "my-compoff"
        : canAccessHrCompOff
          ? "compoff"
          : canShowCompOffConfigTab
            ? "compoff-settings"
            : canViewTypes
              ? "types"
              : "calendar";

  const requestedTab = searchParams.get("tab") as LeavesPageTab | null;

  const isTabAllowed = React.useCallback(
    (candidate: LeavesPageTab | null): candidate is LeavesPageTab =>
      Boolean(
        (candidate === "requests" && canShowRequestsTab) ||
          (candidate === "balances" && canShowBalancesTab) ||
          (candidate === "my-compoff" && canShowMyCompOffTab) ||
          (candidate === "compoff" && canAccessHrCompOff) ||
          (candidate === "compoff-settings" && canShowCompOffConfigTab) ||
          (candidate === "types" && canViewTypes) ||
          (candidate === "calendar" && canViewCal),
      ),
    [
      canShowRequestsTab,
      canShowBalancesTab,
      canShowMyCompOffTab,
      canAccessHrCompOff,
      canShowCompOffConfigTab,
      canViewTypes,
      canViewCal,
    ],
  );

  const [tab, setTab] = React.useState<LeavesPageTab>(() =>
    isTabAllowed(requestedTab) ? requestedTab : defaultTab,
  );

  React.useEffect(() => {
    if (isTabAllowed(requestedTab)) {
      setTab((prev) => (prev === requestedTab ? prev : requestedTab));
      return;
    }
    if (!isTabAllowed(tab)) {
      setTab(defaultTab);
    }
  }, [requestedTab, tab, defaultTab, isTabAllowed]);
  const compOffConfigDirtyRef = React.useRef(false);
  const [pendingLeaveTab, setPendingLeaveTab] =
    React.useState<LeavesPageTab | null>(null);
  const selectTab = React.useCallback(
    (nextTab: LeavesPageTab) => {
      if (
        tab === "compoff-settings" &&
        nextTab !== "compoff-settings" &&
        compOffConfigDirtyRef.current
      ) {
        setPendingLeaveTab(nextTab);
        return;
      }
      setTab(nextTab);
    },
    [tab],
  );

  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = React.useState(currentYear);
  const [selectedEmpId, setSelectedEmpId] = React.useState("");

  // Pending Approvals filters & pagination
  const [pendingPage, setPendingPage] = React.useState(1);
  const [pendingEmpId, setPendingEmpId] = React.useState("");
  const [pendingLeaveTypeId, setPendingLeaveTypeId] = React.useState("");
  const [pendingYear, setPendingYear] = React.useState<number | "">("");
  const [pendingStartDate, setPendingStartDate] = React.useState("");
  const [pendingEndDate, setPendingEndDate] = React.useState("");

  // Organization Leave Requests filters & pagination
  const [orgReqPage, setOrgReqPage] = React.useState(1);
  const [orgReqStatus, setOrgReqStatus] = React.useState("");
  const [orgReqTypeId, setOrgReqTypeId] = React.useState("");
  const [orgReqEmpId, setOrgReqEmpId] = React.useState("");
  const [orgReqYear, setOrgReqYear] = React.useState<number | "">("");
  const [orgReqStartDate, setOrgReqStartDate] = React.useState("");
  const [orgReqEndDate, setOrgReqEndDate] = React.useState("");

  // My Leave Requests filters & pagination
  const [myReqPage, setMyReqPage] = React.useState(1);
  const [myReqStatus, setMyReqStatus] = React.useState("");
  const [myReqTypeId, setMyReqTypeId] = React.useState("");
  const [myReqYear, setMyReqYear] = React.useState<number | "">("");

  // My Leave Transactions filters & pagination
  const [txPage, setTxPage] = React.useState(1);
  const [txTypeFilter, setTxTypeFilter] = React.useState("");
  const [txLeaveTypeFilter, setTxLeaveTypeFilter] = React.useState("");

  // Modals & action state
  const [applyOpen, setApplyOpen] = React.useState(false);
  const [detailRequest, setDetailRequest] =
    React.useState<LeaveRequestItem | null>(null);
  const [approveTarget, setApproveTarget] =
    React.useState<LeaveRequestItem | null>(null);
  const [cancelTarget, setCancelTarget] =
    React.useState<LeaveRequestItem | null>(null);
  const [rejectTarget, setRejectTarget] =
    React.useState<LeaveRequestItem | null>(null);
  const [reconcileTarget, setReconcileTarget] =
    React.useState<LeaveRequestItem | null>(null);
  const [carryForwardOpen, setCarryForwardOpen] = React.useState(false);

  const initialCalRange = getLeaveCalendarMonthDateRange(
    currentYear,
    new Date().getMonth() + 1,
  );
  const [calStart, setCalStart] = React.useState(initialCalRange.startDate);
  const [calEnd, setCalEnd] = React.useState(initialCalRange.endDate);
  const [calBranchId, setCalBranchId] = React.useState("");
  const [calDepartmentId, setCalDepartmentId] = React.useState("");

  // Core queries
  const canLoadMyApplicableTypes =
    !canViewTypes && canApply && hasLinkedEmployeeProfile;
  const {
    data: typesRes,
    refetch: refetchTypes,
    isLoading: isLoadingHrTypes,
    isError: isHrTypesError,
    error: hrTypesError,
  } = useQuery({
    queryKey: ["leave-types"],
    queryFn: ({ signal }) => listLeaveTypes({ limit: 100 }, { signal }),
    enabled: canLoadLeaveTypes,
  });
  const {
    data: myApplicableTypesRes,
    refetch: refetchMyApplicableTypes,
    isLoading: isLoadingMyApplicableTypes,
    isError: isMyApplicableTypesError,
    error: myApplicableTypesError,
  } = useQuery({
    queryKey: leaveTypeKeys.myApplicable(user?.id),
    queryFn: ({ signal }) => getMyApplicableLeaveTypes({ signal }),
    enabled: canLoadMyApplicableTypes,
  });
  const leaveTypes = React.useMemo(
    () => typesRes?.data || [],
    [typesRes?.data],
  );
  const applyLeaveTypes = React.useMemo<Array<EssLeaveTypeItem | LeaveTypeItem>>(
    () => (canViewTypes ? leaveTypes : myApplicableTypesRes || []),
    [canViewTypes, leaveTypes, myApplicableTypesRes],
  );

  const typeMap = React.useMemo(() => {
    const map: Record<string, LeaveTypeItem> = {};
    leaveTypes.forEach((t) => (map[t.id] = t));
    return map;
  }, [leaveTypes]);

  const applyTypeMap = React.useMemo(() => {
    const map: Record<string, EssLeaveTypeItem | LeaveTypeItem> = {};
    applyLeaveTypes.forEach((t) => (map[t.id] = t));
    return map;
  }, [applyLeaveTypes]);

  const {
    data: myBalances = [],
    isLoading: loadingMyBalances,
    isError: isMyBalancesError,
    error: myBalancesError,
    refetch: refetchMyBal,
  } = useQuery({
    queryKey: leaveKeys.myBalances(user?.id, selectedYear),
    queryFn: ({ signal }) => getMyLeaveBalances(selectedYear, { signal }),
    enabled: canViewMyBal,
  });

  const txQueryParams = React.useMemo(
    () => ({
      year: selectedYear,
      page: txPage,
      limit: 10,
      ...(txTypeFilter ? { transactionType: txTypeFilter } : {}),
      ...(txLeaveTypeFilter ? { leaveTypeId: txLeaveTypeFilter } : {}),
    }),
    [selectedYear, txPage, txTypeFilter, txLeaveTypeFilter],
  );

  const {
    data: myTxRes,
    isLoading: loadingMyTx,
    isError: isMyTxError,
    error: myTxError,
    refetch: refetchMyTx,
  } = useQuery({
    queryKey: leaveKeys.myTransactions(user?.id, txQueryParams),
    queryFn: ({ signal }) => getMyLeaveTransactions(txQueryParams, { signal }),
    enabled: canViewMyTransactions && tab === "balances",
    placeholderData: keepPreviousData,
  });
  const myTransactions = myTxRes?.data || [];
  const myTxMeta = myTxRes?.meta || {
    total: 0,
    page: txPage,
    limit: 10,
    totalPages: 1,
  };

  const {
    data: empBalances = [],
    isLoading: loadingEmpBal,
    isError: isEmpBalError,
    error: empBalError,
    refetch: refetchEmpBal,
  } = useQuery({
    queryKey: [
      "emp-leave-balances",
      user?.id ?? null,
      selectedEmpId,
      selectedYear,
    ],
    queryFn: ({ signal }) =>
      getEmployeeLeaveBalances(selectedEmpId, selectedYear, { signal }),
    enabled: Boolean(selectedEmpId) && canViewEmpBal,
  });

  const invalidPendingDateRange = Boolean(
    pendingStartDate && pendingEndDate && pendingStartDate > pendingEndDate,
  );
  const pendingParams = React.useMemo(
    () => ({
      page: pendingPage,
      limit: 15,
      ...(pendingEmpId ? { employeeId: pendingEmpId } : {}),
      ...(pendingLeaveTypeId ? { leaveTypeId: pendingLeaveTypeId } : {}),
      ...(pendingYear ? { year: pendingYear } : {}),
      ...(pendingStartDate && !invalidPendingDateRange
        ? { startDate: pendingStartDate }
        : {}),
      ...(pendingEndDate && !invalidPendingDateRange
        ? { endDate: pendingEndDate }
        : {}),
    }),
    [
      pendingPage,
      pendingEmpId,
      pendingLeaveTypeId,
      pendingYear,
      pendingStartDate,
      pendingEndDate,
      invalidPendingDateRange,
    ],
  );

  const {
    data: pendingRes,
    isLoading: loadingPending,
    isError: isPendingError,
    error: pendingError,
    refetch: refetchPending,
  } = useQuery({
    queryKey: ["pending-leave-approvals", user?.id ?? null, pendingParams],
    queryFn: ({ signal }) => getPendingLeaveApprovals(pendingParams, { signal }),
    enabled: canViewPending && !invalidPendingDateRange,
    placeholderData: keepPreviousData,
    staleTime: isManagerWorkspace ? 30_000 : undefined,
    refetchOnWindowFocus: isManagerWorkspace,
  });
  const pendingApprovals = React.useMemo(
    () => pendingRes?.data || [],
    [pendingRes?.data],
  );
  const pendingMeta = pendingRes?.meta || {
    total: pendingApprovals.length,
    page: pendingPage,
    limit: 15,
    totalPages: 1,
  };

  const invalidOrgReqDateRange = Boolean(
    orgReqStartDate && orgReqEndDate && orgReqStartDate > orgReqEndDate,
  );
  const orgReqParams = React.useMemo(
    () => ({
      scope: orgReqScope,
      page: orgReqPage,
      limit: 15,
      ...(orgReqStatus ? { status: orgReqStatus } : {}),
      ...(orgReqTypeId ? { leaveTypeId: orgReqTypeId } : {}),
      ...(orgReqEmpId ? { employeeId: orgReqEmpId } : {}),
      ...(orgReqYear ? { year: orgReqYear } : {}),
      ...(orgReqStartDate && !invalidOrgReqDateRange
        ? { startDate: orgReqStartDate }
        : {}),
      ...(orgReqEndDate && !invalidOrgReqDateRange
        ? { endDate: orgReqEndDate }
        : {}),
    }),
    [
      orgReqScope,
      orgReqPage,
      orgReqStatus,
      orgReqTypeId,
      orgReqEmpId,
      orgReqYear,
      orgReqStartDate,
      orgReqEndDate,
      invalidOrgReqDateRange,
    ],
  );

  const {
    data: orgReqsRes,
    isLoading: loadingOrgReqs,
    isError: isOrgReqsError,
    error: orgReqsError,
    refetch: refetchOrgReqs,
  } = useQuery({
    queryKey: [
      "org-leave-requests",
      orgReqScope,
      user?.id ?? null,
      orgReqParams,
    ],
    queryFn: ({ signal }) => listLeaveRequests(orgReqParams, { signal }),
    enabled: canViewTeamReqs && !invalidOrgReqDateRange,
    placeholderData: keepPreviousData,
    staleTime: isManagerWorkspace ? 30_000 : undefined,
    refetchOnWindowFocus: isManagerWorkspace,
  });
  const orgRequests = React.useMemo(
    () => orgReqsRes?.data || [],
    [orgReqsRes?.data],
  );
  const orgReqsMeta = orgReqsRes?.meta || {
    total: orgRequests.length,
    page: orgReqPage,
    limit: 15,
    totalPages: 1,
  };

  const myReqParams = React.useMemo(
    () => ({
      page: myReqPage,
      limit: 15,
      ...(myReqStatus ? { status: myReqStatus } : {}),
      ...(myReqTypeId ? { leaveTypeId: myReqTypeId } : {}),
      ...(myReqYear ? { year: myReqYear } : {}),
    }),
    [myReqPage, myReqStatus, myReqTypeId, myReqYear],
  );

  const {
    data: myReqsRes,
    isLoading: loadingMyReqs,
    isError: isMyReqsError,
    error: myReqsError,
    refetch: refetchMyReqs,
  } = useQuery({
    queryKey: leaveKeys.myRequests(user?.id, myReqParams),
    queryFn: ({ signal }) => getMyLeaveRequests(myReqParams, { signal }),
    enabled: canViewMyReqs,
    placeholderData: keepPreviousData,
  });
  const myRequests = React.useMemo(
    () => myReqsRes?.data || [],
    [myReqsRes?.data],
  );
  const requestTypeNameMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    myRequests.forEach((req) => {
      if (
        req.leaveTypeId &&
        req.leaveTypeSnapshot?.name &&
        !map[req.leaveTypeId]
      ) {
        map[req.leaveTypeId] = req.leaveTypeSnapshot.name;
      }
    });
    return map;
  }, [myRequests]);
  const resolveBalanceLeaveTypeName = React.useCallback(
    (leaveTypeId: string) =>
      applyTypeMap[leaveTypeId]?.name ||
      requestTypeNameMap[leaveTypeId] ||
      leaveTypeId,
    [applyTypeMap, requestTypeNameMap],
  );
  const myReqsMeta = myReqsRes?.meta || {
    total: 0,
    page: myReqPage,
    limit: 15,
    totalPages: 1,
  };

  React.useEffect(() => {
    if (
      !loadingPending &&
      !isPendingError &&
      pendingMeta.totalPages >= 1 &&
      pendingPage > pendingMeta.totalPages
    ) {
      setPendingPage(pendingMeta.totalPages);
    }
  }, [loadingPending, isPendingError, pendingMeta.totalPages, pendingPage]);

  React.useEffect(() => {
    if (
      !loadingOrgReqs &&
      !isOrgReqsError &&
      orgReqsMeta.totalPages >= 1 &&
      orgReqPage > orgReqsMeta.totalPages
    ) {
      setOrgReqPage(orgReqsMeta.totalPages);
    }
  }, [loadingOrgReqs, isOrgReqsError, orgReqsMeta.totalPages, orgReqPage]);

  React.useEffect(() => {
    if (
      !loadingMyReqs &&
      !isMyReqsError &&
      myReqsMeta.totalPages >= 1 &&
      myReqPage > myReqsMeta.totalPages
    ) {
      setMyReqPage(myReqsMeta.totalPages);
    }
  }, [loadingMyReqs, isMyReqsError, myReqsMeta.totalPages, myReqPage]);

  const { data: calBranches = [] } = useQuery({
    queryKey: [...branchKeys.lists(), "all", "org-calendar"],
    queryFn: ({ signal }) => getAllBranches(false, { signal }),
    enabled: tab === "calendar" && canViewBranches,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });

  const { data: calDepts = [] } = useQuery({
    queryKey: [...departmentKeys.lists(), "all", "org-calendar"],
    queryFn: ({ signal }) => getAllDepartments(false, { signal }),
    enabled: tab === "calendar" && canViewDepartments,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });

  const {
    data: calendarData,
    isLoading: loadingCalendar,
    isError: isCalendarError,
    error: calendarError,
    refetch: refetchCalendar,
  } = useQuery({
    queryKey: [
      "leave-calendar",
      calendarMode,
      user?.id ?? null,
      calStart,
      calEnd,
      calendarMode === "org" ? calBranchId : "",
      calendarMode === "org" ? calDepartmentId : "",
    ],
    queryFn: ({ signal }) =>
      calendarMode === "org"
        ? getOrganizationLeaveCalendar(
            {
              startDate: calStart,
              endDate: calEnd,
              ...(calBranchId ? { branchId: calBranchId } : {}),
              ...(calDepartmentId ? { departmentId: calDepartmentId } : {}),
            },
            { signal },
          )
        : calendarMode === "team"
          ? getTeamLeaveCalendar(
              { startDate: calStart, endDate: calEnd },
              { signal },
            )
          : getMyLeaveCalendar(
              { startDate: calStart, endDate: calEnd },
              { signal },
            ),
    enabled:
      tab === "calendar" &&
      canViewCal &&
      Boolean(calStart) &&
      Boolean(calEnd) &&
      calStart <= calEnd,
    staleTime: calendarMode === "team" ? 30_000 : undefined,
    refetchOnWindowFocus: calendarMode === "team",
  });

  const refreshAll = () => {
    void invalidateLeaveEssQueries(queryClient);
    if (canViewTypes) void refetchTypes();
    else if (canLoadMyApplicableTypes) void refetchMyApplicableTypes();
    if (canViewMyBal) void refetchMyBal();
    if (canViewMyTransactions && tab === "balances") void refetchMyTx();
    if (Boolean(selectedEmpId) && canViewEmpBal) void refetchEmpBal();
    if (canViewPending) void refetchPending();
    if (canViewTeamReqs) void refetchOrgReqs();
    if (canViewMyReqs) void refetchMyReqs();
    if (canShowMyCompOffTab) {
      void invalidateCompOffQueries(queryClient, { scope: "ess" });
    }
    if (canAccessHrCompOff) {
      void invalidateCompOffQueries(queryClient, { scope: "hr" });
    }
    if (canViewCompOffConfig) {
      void invalidateCompOffConfigQueries(queryClient);
    }
  };

  const canFetchOwnOrTeamDetail = isEssWorkspace
    ? hasPermission(PERMISSIONS.LEAVE_REQUESTS_VIEW_OWN)
    : hasAnyPermission(
        PERMISSIONS.LEAVE_REQUESTS_VIEW_OWN,
        PERMISSIONS.LEAVE_REQUESTS_VIEW_TEAM,
        PERMISSIONS.LEAVE_REQUESTS_VIEW,
        ...(hrAdminScoped ? [PERMISSIONS.LEAVES_VIEW] : []),
      );

  return (
    <div className="space-y-4 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {isEssWorkspace
              ? "My Leaves, Balances & Comp-Off"
              : isManagerWorkspace
                ? "Team Leaves & Approvals"
                : "Leaves, Balances & Comp-Off Portal"}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {isEssWorkspace
              ? "Apply for leave, track your request statuses, inspect leave balances, and manage personal Comp-Off claims."
              : isManagerWorkspace
                ? "Review direct-report leave approvals, team leave requests, team Comp-Off reviews, and your team leave calendar."
                : "Manage employee leave approvals, balance allocations, carry-forward engine, team Comp-Off reviews, and policy configuration."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={refreshAll}
            className="gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
          {canApply && (
            <Button
              size="sm"
              disabled={!isCheckingEmployeeProfile && !hasLinkedEmployeeProfile}
              title={
                !isCheckingEmployeeProfile && !hasLinkedEmployeeProfile
                  ? "Link your account to an Employee record before applying for leave"
                  : undefined
              }
              onClick={() => setApplyOpen(true)}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" /> Apply Leave
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
        {canShowRequestsTab && (
          <Button
            size="sm"
            variant={tab === "requests" ? "default" : "outline"}
            onClick={() => selectTab("requests")}
            className="text-xs gap-1.5"
          >
            <CalendarDays className="h-3.5 w-3.5" />{" "}
            {canViewPending
              ? `Requests & Approvals (${pendingMeta.total})`
              : "Leave Requests"}
          </Button>
        )}
        {canShowBalancesTab && (
          <Button
            size="sm"
            variant={tab === "balances" ? "default" : "outline"}
            onClick={() => selectTab("balances")}
            className="text-xs gap-1.5"
          >
            <Wallet className="h-3.5 w-3.5" />{" "}
            {canAllocateBal || canAdjustBal || canViewEmpBal
              ? "Leave Balances & Allocations"
              : "My Leave Balances & History"}
          </Button>
        )}
        {canShowMyCompOffTab && (
          <Button
            size="sm"
            variant={tab === "my-compoff" ? "default" : "outline"}
            onClick={() => selectTab("my-compoff")}
            className="text-xs gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5" /> My Comp-Off
          </Button>
        )}
        {canAccessHrCompOff && (
          <Button
            size="sm"
            variant={tab === "compoff" ? "default" : "outline"}
            onClick={() => selectTab("compoff")}
            className="text-xs gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5" />{" "}
            {canShowMyCompOffTab ? "Team Comp-Off Review" : "Comp-Off"}
          </Button>
        )}
        {canShowCompOffConfigTab && (
          <Button
            size="sm"
            variant={tab === "compoff-settings" ? "default" : "outline"}
            onClick={() => selectTab("compoff-settings")}
            className="text-xs gap-1.5"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" /> Comp-Off Settings
          </Button>
        )}
        {canViewTypes && (
          <Button
            size="sm"
            variant={tab === "types" ? "default" : "outline"}
            onClick={() => selectTab("types")}
            className="text-xs gap-1.5"
          >
            <Settings className="h-3.5 w-3.5" /> Leave Types (
            {typesRes?.meta?.total ?? leaveTypes.length})
          </Button>
        )}
        {canViewCal && (
          <Button
            size="sm"
            variant={tab === "calendar" ? "default" : "outline"}
            onClick={() => selectTab("calendar")}
            className="text-xs gap-1.5"
          >
            <CalendarRange className="h-3.5 w-3.5" /> Leave Calendar
          </Button>
        )}
      </div>

      {/* TAB 1: REQUESTS & APPROVALS */}
      {tab === "requests" && (
        <div className="space-y-4">
          {canApply &&
            !isCheckingEmployeeProfile &&
            !hasLinkedEmployeeProfile && (
              <div className="rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-700 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>
                  Your login does not have a linked Employee profile. Self-service
                  leave application is disabled for non-employee accounts.
                </span>
              </div>
            )}

          {canViewPending && (
            <Card className="border-amber-500/20">
              <CardHeader className="pb-2 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <span>Pending Approvals Queue</span>
                  <Badge variant="warning">{pendingMeta.total} Pending</Badge>
                </CardTitle>
                <div className="flex flex-wrap items-end gap-2">
                  {canLookupLeaveEmployees && (
                    <div className="min-w-[190px]">
                      <label className="block text-[11px] font-medium mb-1">
                        Employee
                      </label>
                      <AsyncEmployeeSelect
                        ariaLabel="Filter pending approvals by employee"
                        allowClear
                        purpose="leaves"
                        canResolveById={canViewEmployees}
                        value={pendingEmpId}
                        onChange={(id) => {
                          setPendingEmpId(id);
                          setPendingPage(1);
                        }}
                        placeholder="All Employees"
                        searchPlaceholder="Search employee..."
                        enabled={canViewPending && canLookupLeaveEmployees}
                      />
                    </div>
                  )}
                  {leaveTypes.length > 0 && (
                    <div>
                      <label className="block text-[11px] font-medium mb-1">
                        Leave Type
                      </label>
                      <select
                        aria-label="Filter pending approvals by leave type"
                        value={pendingLeaveTypeId}
                        onChange={(e) => {
                          setPendingLeaveTypeId(e.target.value);
                          setPendingPage(1);
                        }}
                        className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
                      >
                        <option value="">All Leave Types</option>
                        {leaveTypes.map((lt) => (
                          <option key={lt.id} value={lt.id}>
                            {lt.name} ({lt.code})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] font-medium mb-1">
                      Year
                    </label>
                    <select
                      aria-label="Filter pending approvals by year"
                      value={pendingYear}
                      onChange={(e) => {
                        setPendingYear(
                          e.target.value ? Number(e.target.value) : "",
                        );
                        setPendingPage(1);
                      }}
                      className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
                    >
                      <option value="">All Years</option>
                      {[currentYear + 1, currentYear, currentYear - 1].map(
                        (y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium mb-1">
                      From
                    </label>
                    <input
                      aria-label="Pending approvals start date"
                      type="date"
                      value={pendingStartDate}
                      onChange={(e) => {
                        setPendingStartDate(e.target.value);
                        setPendingPage(1);
                      }}
                      className="h-8 px-2 rounded-md border border-input bg-background text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium mb-1">
                      To
                    </label>
                    <input
                      aria-label="Pending approvals end date"
                      type="date"
                      value={pendingEndDate}
                      onChange={(e) => {
                        setPendingEndDate(e.target.value);
                        setPendingPage(1);
                      }}
                      className="h-8 px-2 rounded-md border border-input bg-background text-xs"
                    />
                  </div>
                  {(pendingEmpId ||
                    pendingLeaveTypeId ||
                    pendingYear !== "" ||
                    pendingStartDate ||
                    pendingEndDate) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setPendingEmpId("");
                        setPendingLeaveTypeId("");
                        setPendingYear("");
                        setPendingStartDate("");
                        setPendingEndDate("");
                        setPendingPage(1);
                      }}
                      className="h-8 px-2 text-xs gap-1"
                    >
                      <RotateCcw className="h-3 w-3" /> Reset
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {invalidPendingDateRange ? (
                  <div
                    role="alert"
                    className="p-4 flex items-center gap-2 text-xs text-destructive"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      Start date cannot be after end date in Pending Approvals filter.
                    </span>
                  </div>
                ) : isPendingError ? (
                  <div className="p-4 flex items-center justify-between text-xs text-destructive">
                    <span>
                      Unable to load pending approvals:{" "}
                      {getErrorMessage(pendingError)}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => refetchPending()}
                    >
                      Retry
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-muted/50 border-b border-border uppercase text-muted-foreground">
                          <tr>
                            <th className="py-2.5 px-4 text-left w-[180px]">Employee</th>
                            <th className="py-2.5 px-4 text-left w-[160px]">
                              Leave Type
                            </th>
                            <th className="py-2.5 px-4 text-left w-[180px]">
                              Dates &amp; Days
                            </th>
                            <th className="py-2.5 px-4 text-left">Reason</th>
                            <th className="py-2.5 px-4 text-right w-[200px]">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {loadingPending ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="py-6 text-center text-muted-foreground"
                              >
                                Loading pending approvals...
                              </td>
                            </tr>
                          ) : pendingApprovals.length === 0 ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="py-6 text-center text-muted-foreground"
                              >
                                No pending approvals in queue.
                              </td>
                            </tr>
                          ) : (
                            pendingApprovals.map((req) => {
                              const isOwn = Boolean(
                                employeeProfile?.id &&
                                  req.employeeId === employeeProfile.id,
                              );
                              return (
                                <tr key={req.id}>
                                  <td className="py-2 px-4 font-semibold">
                                    {req.employee
                                      ? formatEmployeeLookupLabel(req.employee)
                                      : req.employeeId}
                                  </td>
                                  <td className="py-2 px-4">
                                    <Badge variant="outline">
                                      {req.leaveTypeSnapshot?.code}
                                    </Badge>{" "}
                                    {req.leaveTypeSnapshot?.name}
                                  </td>
                                  <td className="py-2 px-4 font-mono">
                                    {req.startDate} &rarr; {req.endDate} (
                                    {req.totalDays}d)
                                  </td>
                                  <td className="py-2 px-4 max-w-[280px]">
                                    <p className="line-clamp-2" title={req.reason}>{req.reason}</p>
                                  </td>
                                  <td className="py-2 px-4 text-right">
                                    <div className="flex justify-end gap-1">
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => setDetailRequest(req)}
                                        className="h-7 px-2 text-xs"
                                      >
                                        <Eye className="h-3.5 w-3.5 mr-1" />{" "}
                                        Details
                                      </Button>
                                      {canApprove && !isOwn && (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() => setApproveTarget(req)}
                                          className="h-7 px-2 text-emerald-600"
                                        >
                                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                                          Approve
                                        </Button>
                                      )}
                                      {canReject && !isOwn && (
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          onClick={() => setRejectTarget(req)}
                                          className="h-7 px-2 text-rose-600"
                                        >
                                          <XCircle className="h-3.5 w-3.5 mr-1" />{" "}
                                          Reject
                                        </Button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                    {pendingMeta.totalPages > 1 && (
                      <div className="flex items-center justify-between px-4 py-2.5 border-t border-border text-xs">
                        <span className="text-muted-foreground">
                          Page {pendingMeta.page} of {pendingMeta.totalPages} (
                          {pendingMeta.total} total)
                        </span>
                        <div className="flex gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={pendingPage <= 1}
                            onClick={() =>
                              setPendingPage((p) => Math.max(1, p - 1))
                            }
                            className="h-7 px-2 text-xs"
                          >
                            Prev
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={pendingPage >= pendingMeta.totalPages}
                            onClick={() => setPendingPage((p) => p + 1)}
                            className="h-7 px-2 text-xs"
                          >
                            Next
                          </Button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {canViewTeamReqs && (
            <Card className="border-border overflow-hidden">
              <CardHeader className="pb-3 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
                <div>
                  <CardTitle className="text-sm font-bold">
                    {orgReqScope === "team"
                      ? "Team Leave Requests"
                      : "Organization Leave Requests"}{" "}
                    ({orgReqsMeta.total})
                  </CardTitle>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {orgReqScope === "team"
                      ? "Review, approve, or reject leave requests from your active direct reports."
                      : "Review, approve, reject, or reconcile post-approval cancellation requests."}
                  </p>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  {canLookupLeaveEmployees && (
                    <div className="min-w-[200px]">
                      <label className="block text-[11px] font-medium mb-1">
                        Employee
                      </label>
                      <AsyncEmployeeSelect
                        ariaLabel="Filter organization requests by employee"
                        allowClear
                        purpose="leaves"
                        canResolveById={canViewEmployees}
                        value={orgReqEmpId}
                        onChange={(id) => {
                          setOrgReqEmpId(id);
                          setOrgReqPage(1);
                        }}
                        placeholder="All Employees"
                        searchPlaceholder="Search employee..."
                        enabled={canViewTeamReqs && canLookupLeaveEmployees}
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] font-medium mb-1">
                      Status
                    </label>
                    <select
                      aria-label="Filter organization requests by status"
                      value={orgReqStatus}
                      onChange={(e) => {
                        setOrgReqStatus(e.target.value);
                        setOrgReqPage(1);
                      }}
                      className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
                    >
                      <option value="">All Statuses</option>
                      {LEAVE_REQUEST_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {LEAVE_REQUEST_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                  {leaveTypes.length > 0 && (
                    <div>
                      <label className="block text-[11px] font-medium mb-1">
                        Leave Type
                      </label>
                      <select
                        aria-label="Filter organization requests by leave type"
                        value={orgReqTypeId}
                        onChange={(e) => {
                          setOrgReqTypeId(e.target.value);
                          setOrgReqPage(1);
                        }}
                        className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
                      >
                        <option value="">All Types</option>
                        {leaveTypes.map((lt) => (
                          <option key={lt.id} value={lt.id}>
                            {lt.name} ({lt.code})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] font-medium mb-1">
                      Year
                    </label>
                    <select
                      aria-label="Filter organization requests by year"
                      value={orgReqYear}
                      onChange={(e) => {
                        setOrgReqYear(
                          e.target.value ? Number(e.target.value) : "",
                        );
                        setOrgReqPage(1);
                      }}
                      className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
                    >
                      <option value="">All Years</option>
                      {[currentYear + 1, currentYear, currentYear - 1].map(
                        (y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium mb-1">
                      From
                    </label>
                    <input
                      aria-label="Organization requests start date"
                      type="date"
                      value={orgReqStartDate}
                      onChange={(e) => {
                        setOrgReqStartDate(e.target.value);
                        setOrgReqPage(1);
                      }}
                      className="h-8 px-2 rounded-md border border-input bg-background text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium mb-1">
                      To
                    </label>
                    <input
                      aria-label="Organization requests end date"
                      type="date"
                      value={orgReqEndDate}
                      onChange={(e) => {
                        setOrgReqEndDate(e.target.value);
                        setOrgReqPage(1);
                      }}
                      className="h-8 px-2 rounded-md border border-input bg-background text-xs"
                    />
                  </div>
                  {(orgReqStatus ||
                    orgReqTypeId ||
                    orgReqEmpId ||
                    orgReqYear !== "" ||
                    orgReqStartDate ||
                    orgReqEndDate) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setOrgReqStatus("");
                        setOrgReqTypeId("");
                        setOrgReqEmpId("");
                        setOrgReqYear("");
                        setOrgReqStartDate("");
                        setOrgReqEndDate("");
                        setOrgReqPage(1);
                      }}
                      className="h-8 px-2 text-xs gap-1"
                    >
                      <RotateCcw className="h-3 w-3" /> Reset
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {invalidOrgReqDateRange ? (
                  <div
                    role="alert"
                    className="p-4 flex items-center gap-2 text-xs text-destructive"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      Start date cannot be after end date in Leave Requests filter.
                    </span>
                  </div>
                ) : isOrgReqsError ? (
                  <div className="p-4 flex items-center justify-between text-xs text-destructive">
                    <span>
                      Unable to load leave requests:{" "}
                      {getErrorMessage(orgReqsError)}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => refetchOrgReqs()}
                    >
                      Retry
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-muted/50 border-b border-border uppercase text-muted-foreground">
                          <tr>
                            <th className="py-2.5 px-4 text-left w-[180px]">Employee</th>
                            <th className="py-2.5 px-4 text-left w-[140px]">Type</th>
                            <th className="py-2.5 px-4 text-left w-[180px]">Span</th>
                            <th className="py-2.5 px-4 text-left w-[110px]">Status</th>
                            <th className="py-2.5 px-4 text-right w-[180px]">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {loadingOrgReqs ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="py-6 text-center text-muted-foreground"
                              >
                                Loading leave requests...
                              </td>
                            </tr>
                          ) : orgRequests.length === 0 ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="py-6 text-center text-muted-foreground"
                              >
                                No leave requests match the selected filters.
                              </td>
                            </tr>
                          ) : (
                            orgRequests.map((req) => {
                              const st = req.status as LeaveRequestStatusValue;
                              const isOwn = Boolean(
                                employeeProfile?.id &&
                                  req.employeeId === employeeProfile.id,
                              );
                              return (
                                <tr key={req.id}>
                                  <td className="py-2 px-4 font-semibold">
                                    {req.employee
                                      ? formatEmployeeLookupLabel(req.employee)
                                      : req.employeeId}
                                  </td>
                                  <td className="py-2 px-4">
                                    {req.leaveTypeSnapshot?.name}
                                  </td>
                                  <td className="py-2 px-4 font-mono">
                                    {req.startDate} &rarr; {req.endDate} (
                                    {req.totalDays}d)
                                  </td>
                                  <td className="py-2 px-4">
                                    <Badge
                                      variant={
                                        LEAVE_STATUS_BADGE_VARIANTS[st] ||
                                        "secondary"
                                      }
                                    >
                                      {LEAVE_REQUEST_STATUS_LABELS[st] ||
                                        req.status}
                                    </Badge>
                                  </td>
                                  <td className="py-2.5 px-4 text-right">
                                    <div className="flex justify-end gap-1">
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => setDetailRequest(req)}
                                        className="h-7 px-2 text-xs"
                                      >
                                        <Eye className="h-3.5 w-3.5 mr-1" />{" "}
                                        Details
                                      </Button>
                                      {req.status === "PENDING" &&
                                        canApprove &&
                                        !isOwn && (
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => setApproveTarget(req)}
                                            className="h-7 px-2 text-emerald-600"
                                          >
                                            Approve
                                          </Button>
                                        )}
                                      {req.status === "PENDING" &&
                                        canReject &&
                                        !isOwn && (
                                          <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => setRejectTarget(req)}
                                            className="h-7 px-2 text-rose-600"
                                          >
                                            Reject
                                          </Button>
                                        )}
                                      {req.status ===
                                        "CANCELLATION_REQUESTED" &&
                                        canReconcile &&
                                        !isOwn && (
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() =>
                                              setReconcileTarget(req)
                                            }
                                            className="h-7 px-2 text-amber-700 border-amber-500/40"
                                          >
                                            Reconcile
                                          </Button>
                                        )}
                                      {(req.status === "PENDING" ||
                                        req.status === "APPROVED") &&
                                        canHrCancel &&
                                        !isOwn && (
                                          <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => setCancelTarget(req)}
                                            className="h-7 px-2 text-rose-600"
                                          >
                                            Cancel
                                          </Button>
                                        )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                    {orgReqsMeta.totalPages > 1 && (
                      <div className="flex items-center justify-between px-4 py-2.5 border-t border-border text-xs">
                        <span className="text-muted-foreground">
                          Page {orgReqsMeta.page} of {orgReqsMeta.totalPages} (
                          {orgReqsMeta.total} total)
                        </span>
                        <div className="flex gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={orgReqPage <= 1}
                            onClick={() =>
                              setOrgReqPage((p) => Math.max(1, p - 1))
                            }
                            className="h-7 px-2 text-xs"
                          >
                            Prev
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={orgReqPage >= orgReqsMeta.totalPages}
                            onClick={() => setOrgReqPage((p) => p + 1)}
                            className="h-7 px-2 text-xs"
                          >
                            Next
                          </Button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {/* My Leave Requests (ESS) */}
          {canViewMyReqs && (
            <Card className="border-border overflow-hidden">
              <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <CardTitle className="text-sm font-bold">
                    My Leave Requests ({myReqsMeta.total})
                  </CardTitle>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Track leave status, cross-year splits, approval remarks, and
                    cancellations.
                  </p>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <div>
                    <label className="block text-[11px] font-medium mb-1">
                      Status
                    </label>
                    <select
                      value={myReqStatus}
                      onChange={(e) => {
                        setMyReqStatus(e.target.value);
                        setMyReqPage(1);
                      }}
                      className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
                    >
                      <option value="">All Statuses</option>
                      {LEAVE_REQUEST_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {LEAVE_REQUEST_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                  {leaveTypes.length > 0 && (
                    <div>
                      <label className="block text-[11px] font-medium mb-1">
                        Leave Type
                      </label>
                      <select
                        value={myReqTypeId}
                        onChange={(e) => {
                          setMyReqTypeId(e.target.value);
                          setMyReqPage(1);
                        }}
                        className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
                      >
                        <option value="">All Types</option>
                        {leaveTypes.map((lt) => (
                          <option key={lt.id} value={lt.id}>
                            {lt.name} ({lt.code})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] font-medium mb-1">
                      Year
                    </label>
                    <select
                      value={myReqYear}
                      onChange={(e) => {
                        setMyReqYear(
                          e.target.value ? Number(e.target.value) : "",
                        );
                        setMyReqPage(1);
                      }}
                      className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
                    >
                      <option value="">All Years</option>
                      {[currentYear - 1, currentYear, currentYear + 1].map(
                        (y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                  {(myReqStatus || myReqTypeId || myReqYear !== "") && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setMyReqStatus("");
                        setMyReqTypeId("");
                        setMyReqYear("");
                        setMyReqPage(1);
                      }}
                      className="h-8 px-2 text-xs gap-1"
                    >
                      <RotateCcw className="h-3 w-3" /> Reset
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {isMyReqsError ? (
                  <div className="p-4 flex items-center justify-between text-xs text-destructive">
                    <span>
                      Unable to load leave requests:{" "}
                      {getErrorMessage(myReqsError)}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => refetchMyReqs()}
                    >
                      Retry
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-muted/50 border-b border-border uppercase text-muted-foreground">
                          <tr>
                            <th className="py-2.5 px-4 text-left w-[160px]">
                              Leave Type
                            </th>
                            <th className="py-2.5 px-4 text-left w-[200px]">
                              Dates &amp; Days
                            </th>
                            <th className="py-2.5 px-4 text-left">Reason</th>
                            <th className="py-2.5 px-4 text-left w-[120px]">Status</th>
                            <th className="py-2.5 px-4 text-right w-[140px]">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {loadingMyReqs ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="py-8 text-center text-muted-foreground"
                              >
                                <Loader2 className="h-4 w-4 animate-spin inline mr-2" />{" "}
                                Loading your leave requests...
                              </td>
                            </tr>
                          ) : myRequests.length === 0 ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="py-6 text-center text-muted-foreground"
                              >
                                No personal leave requests match the selected
                                filters.
                              </td>
                            </tr>
                          ) : (
                            myRequests.map((req) => {
                              const st = req.status as LeaveRequestStatusValue;
                              const isCrossYear =
                                (req.yearBreakdown?.length ?? 0) > 1;
                              return (
                                <tr key={req.id} className="hover:bg-muted/20">
                                  <td className="py-2 px-4 font-semibold">
                                    <div>{req.leaveTypeSnapshot?.name}</div>
                                    <div className="text-[11px] font-mono text-muted-foreground">
                                      {req.leaveTypeSnapshot?.code}
                                    </div>
                                  </td>
                                  <td className="py-2 px-4 font-mono">
                                    <div>
                                      {req.startDate} &rarr; {req.endDate} (
                                      {req.totalDays}d)
                                    </div>
                                    {req.isHalfDay && req.halfDaySession && (
                                      <div className="text-[10px] text-muted-foreground font-sans mt-0.5">
                                        {req.halfDaySession === "FIRST_HALF"
                                          ? "First Half"
                                          : "Second Half"}
                                      </div>
                                    )}
                                    {isCrossYear && (
                                      <div className="text-[10px] text-indigo-600 font-sans font-medium mt-0.5">
                                        {req.yearBreakdown
                                          .map((y) => `${y.year}: ${y.days}d`)
                                          .join(" · ")}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2 px-4 max-w-[280px]">
                                    <p className="line-clamp-2" title={req.reason}>{req.reason}</p>
                                  </td>
                                  <td className="py-2 px-4">
                                    <Badge
                                      variant={
                                        LEAVE_STATUS_BADGE_VARIANTS[st] ||
                                        "secondary"
                                      }
                                    >
                                      {LEAVE_REQUEST_STATUS_LABELS[st] ||
                                        req.status}
                                    </Badge>
                                  </td>
                                  <td className="py-2.5 px-4 text-right">
                                    <div className="flex items-center justify-end gap-1">
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => setDetailRequest(req)}
                                        className="h-7 px-2 text-xs gap-1"
                                      >
                                        <Eye className="h-3.5 w-3.5" /> Details
                                      </Button>
                                      {canCancelOwn &&
                                        (req.status === "PENDING" ||
                                          req.status === "APPROVED") && (
                                          <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => setCancelTarget(req)}
                                            className="h-7 px-2 text-rose-600"
                                          >
                                            Cancel
                                          </Button>
                                        )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                    {myReqsMeta.totalPages > 1 && (
                      <div className="flex items-center justify-between px-4 py-2.5 border-t border-border text-xs text-muted-foreground">
                        <span>
                          Page {myReqsMeta.page} of {myReqsMeta.totalPages} (
                          {myReqsMeta.total} total)
                        </span>
                        <div className="flex gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={myReqPage <= 1}
                            onClick={() =>
                              setMyReqPage((p) => Math.max(1, p - 1))
                            }
                            className="h-7 px-2 text-xs"
                          >
                            Previous
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={myReqPage >= myReqsMeta.totalPages}
                            onClick={() => setMyReqPage((p) => p + 1)}
                            className="h-7 px-2 text-xs"
                          >
                            Next
                          </Button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {canApply &&
            !canViewPending &&
            !canViewTeamReqs &&
            !canViewMyReqs && (
              <Card className="border-border">
                <CardContent className="py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-foreground">
                      Submit a Leave Request
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      You have permission to apply for leave. Your account does
                      not include permission to view leave request lists.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => setApplyOpen(true)}
                    disabled={!hasLinkedEmployeeProfile}
                    className="gap-1.5 shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" /> Apply for Leave
                  </Button>
                </CardContent>
              </Card>
            )}
        </div>
      )}

      {/* TAB 2: BALANCES, TRANSACTIONS & ALLOCATIONS */}
      {tab === "balances" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium">Year:</label>
              <Input
                type="number"
                min={2000}
                max={2100}
                value={selectedYear}
                onChange={(e) => {
                  const raw = Number(e.target.value);
                  const nextYear = Number.isFinite(raw)
                    ? Math.min(2100, Math.max(2000, Math.trunc(raw)))
                    : currentYear;
                  setSelectedYear(nextYear);
                  setTxPage(1);
                }}
                className="w-24 h-8 text-xs"
              />
            </div>
            {canCarryForward && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setCarryForwardOpen(true)}
              >
                Run Year-End Carry Forward ({selectedYear - 1} &rarr;{" "}
                {selectedYear})
              </Button>
            )}
          </div>

          {canViewMyBal && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold">
                My Leave Balances ({selectedYear})
              </h3>
              {loadingMyBalances ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground py-4">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading leave
                  balances...
                </div>
              ) : isMyBalancesError ? (
                <Card className="p-4 border-destructive/40 bg-destructive/5 flex items-center justify-between text-xs text-destructive">
                  <span>
                    Failed to load leave balances:{" "}
                    {getErrorMessage(myBalancesError)}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => refetchMyBal()}
                  >
                    Retry
                  </Button>
                </Card>
              ) : myBalances.length === 0 ? (
                <Card className="p-4 border-border text-xs text-muted-foreground">
                  No leave balances allocated for {selectedYear} yet.
                </Card>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {myBalances.map((b) => {
                    const leaveTypeName = resolveBalanceLeaveTypeName(
                      b.leaveTypeId,
                    );
                    return (
                      <Card key={b.id} className="p-4 border-border space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm">
                            {leaveTypeName}
                          </span>
                        </div>
                        <p className="text-2xl font-extrabold text-indigo-600">
                          {b.availableBalance}{" "}
                          <span className="text-xs font-normal text-muted-foreground">
                            available
                          </span>
                        </p>
                        <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-muted-foreground border-t border-border/60 pt-2">
                          <span>Allocated: {b.allocatedDays}</span>
                          <span>Used: {b.usedDays}</span>
                          <span>Reserved: {b.pendingDays}</span>
                          <span>Carried Fwd: {b.carriedForwardDays}</span>
                          {b.creditedDays > 0 && (
                            <span>Credited: +{b.creditedDays}</span>
                          )}
                          {b.debitedDays > 0 && (
                            <span>Debited: -{b.debitedDays}</span>
                          )}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* My Leave Balance Ledger / Transactions (ESS) */}
          {canViewMyTransactions && (
            <Card className="border-border overflow-hidden">
              <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <CardTitle className="text-sm font-bold flex items-center gap-1.5">
                    <History className="h-4 w-4 text-primary" />
                    My Leave Balance Transactions ({myTxMeta.total})
                  </CardTitle>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Audit ledger of allocations, reservations, debits,
                    cancellations, carry-forwards, and Comp-Off credits for{" "}
                    {selectedYear}.
                  </p>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  {applyLeaveTypes.length > 0 && (
                    <select
                      aria-label="Filter transactions by leave type"
                      value={txLeaveTypeFilter}
                      onChange={(e) => {
                        setTxLeaveTypeFilter(e.target.value);
                        setTxPage(1);
                      }}
                      className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
                    >
                      <option value="">All Leave Types</option>
                      {applyLeaveTypes.map((lt) => (
                        <option key={lt.id} value={lt.id}>
                          {lt.name} ({lt.code})
                        </option>
                      ))}
                    </select>
                  )}
                  <select
                    aria-label="Filter transactions by type"
                    value={txTypeFilter}
                    onChange={(e) => {
                      setTxTypeFilter(e.target.value);
                      setTxPage(1);
                    }}
                    className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
                  >
                    <option value="">All Activity Types</option>
                    {LEAVE_TRANSACTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {LEAVE_TRANSACTION_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                  {(txTypeFilter || txLeaveTypeFilter) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setTxTypeFilter("");
                        setTxLeaveTypeFilter("");
                        setTxPage(1);
                      }}
                      className="h-8 px-2 text-xs"
                    >
                      Reset
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {isMyTxError ? (
                  <div className="p-4 flex items-center justify-between text-xs text-destructive">
                    <span>
                      Unable to load leave transactions:{" "}
                      {getErrorMessage(myTxError)}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => refetchMyTx()}
                    >
                      Retry
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-muted/50 border-b border-border uppercase text-muted-foreground">
                          <tr>
                            <th className="py-2.5 px-4 text-left w-[110px]">Date</th>
                            <th className="py-2.5 px-4 text-left w-[160px]">
                              Leave Type
                            </th>
                            <th className="py-2.5 px-4 text-left w-[140px]">Activity</th>
                            <th className="py-2.5 px-4 text-left w-[90px]">Change</th>
                            <th className="py-2.5 px-4 text-left w-[140px]">Balance</th>
                            <th className="py-2.5 px-4 text-left">Remarks</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {loadingMyTx ? (
                            <tr>
                              <td
                                colSpan={6}
                                className="py-8 text-center text-muted-foreground"
                              >
                                <Loader2 className="h-4 w-4 animate-spin inline mr-2" />{" "}
                                Loading transaction history...
                              </td>
                            </tr>
                          ) : myTransactions.length === 0 ? (
                            <tr>
                              <td
                                colSpan={6}
                                className="py-6 text-center text-muted-foreground"
                              >
                                No leave transactions recorded for{" "}
                                {selectedYear}.
                              </td>
                            </tr>
                          ) : (
                            myTransactions.map((tx, idx) => {
                              const lt = applyTypeMap[tx.leaveTypeId];
                              const txKey =
                                tx.transactionType as LeaveTransactionTypeValue;
                              return (
                                <tr
                                  key={tx.id || `${tx.leaveTypeId}-${idx}`}
                                  className="hover:bg-muted/20"
                                >
                                  <td className="py-2 px-4 font-mono text-muted-foreground whitespace-nowrap">
                                    {tx.createdAt
                                      ? new Date(
                                          tx.createdAt,
                                        ).toLocaleDateString("en-US", {
                                          year: "numeric",
                                          month: "short",
                                          day: "numeric",
                                        })
                                      : String(tx.year)}
                                  </td>
                                  <td className="py-2 px-4 font-medium">
                                    {lt ? `${lt.name} (${lt.code})` : tx.leaveTypeId}
                                  </td>
                                  <td className="py-2 px-4">
                                    <Badge variant="outline" className="text-[10px]">
                                      {LEAVE_TRANSACTION_TYPE_LABELS[txKey] ||
                                        tx.transactionType}
                                    </Badge>
                                  </td>
                                  <td className="py-2 px-4 font-mono font-semibold">
                                    <span
                                      className={
                                        tx.days >= 0
                                          ? "text-emerald-600"
                                          : "text-rose-600"
                                      }
                                    >
                                      {tx.days > 0 ? `+${tx.days}` : tx.days}d
                                    </span>
                                  </td>
                                  <td className="py-2 px-4 font-mono text-muted-foreground">
                                    {tx.previousAvailable} &rarr;{" "}
                                    <strong className="text-foreground">
                                      {tx.newAvailable}
                                    </strong>
                                  </td>
                                  <td className="py-2 px-4 max-w-[240px] text-muted-foreground">
                                    <span className="line-clamp-2" title={tx.remarks || undefined}>{tx.remarks || "—"}</span>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                    {myTxMeta.totalPages > 1 && (
                      <div className="flex items-center justify-between px-4 py-2.5 border-t border-border text-xs text-muted-foreground">
                        <span>
                          Page {myTxMeta.page} of {myTxMeta.totalPages} (
                          {myTxMeta.total} total)
                        </span>
                        <div className="flex gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={txPage <= 1}
                            onClick={() => setTxPage((p) => Math.max(1, p - 1))}
                            className="h-7 px-2 text-xs"
                          >
                            Previous
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={txPage >= myTxMeta.totalPages}
                            onClick={() => setTxPage((p) => p + 1)}
                            className="h-7 px-2 text-xs"
                          >
                            Next
                          </Button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {(canViewEmpBal || canViewEmpTx) && (
            <Card className="p-4 border-border space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-bold">
                  Employee Balance Inspector:
                </span>
                <div className="min-w-[260px]">
                  <AsyncEmployeeSelect
                    ariaLabel="Select employee for balance inspector"
                    purpose="leaves"
                    canResolveById={canViewEmployees}
                    value={selectedEmpId}
                    onChange={(id) => setSelectedEmpId(id)}
                    placeholder="Select Employee..."
                    searchPlaceholder="Search employee by name or code..."
                    enabled={(canViewEmpBal || canViewEmpTx) && canLookupLeaveEmployees}
                  />
                </div>
              </div>
              {canViewEmpBal &&
                selectedEmpId &&
                (loadingEmpBal ? (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading
                    employee balances...
                  </div>
                ) : isEmpBalError ? (
                  <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center justify-between text-xs text-destructive">
                    <span>
                      Failed to load employee balances:{" "}
                      {getErrorMessage(empBalError)}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => refetchEmpBal()}
                    >
                      Retry
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {empBalances.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No leave balances allocated for {selectedYear}.
                      </p>
                    ) : (
                      empBalances.map((b) => {
                        const lt = typeMap[b.leaveTypeId];
                        return (
                          <Card
                            key={b.id}
                            className="p-3 border-border bg-muted/20"
                          >
                            <div className="font-semibold text-xs">
                              {lt?.name || b.leaveTypeId}
                            </div>
                            <div className="text-xl font-bold text-indigo-600">
                              {b.availableBalance} days
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              Alloc {b.allocatedDays} + CF{" "}
                              {b.carriedForwardDays} | Used {b.usedDays}
                            </div>
                          </Card>
                        );
                      })
                    )}
                  </div>
                ))}
              {selectedEmpId && (
                <EmployeeLeaveTransactionsSection
                  employeeId={selectedEmpId}
                  year={selectedYear}
                  leaveTypes={leaveTypes}
                  typeMap={typeMap}
                  canViewTransactions={canViewEmpTx}
                />
              )}
            </Card>
          )}

          {(canAllocateBal || canAdjustBal) && (
            <BalanceOperationsSection
              leaveTypes={leaveTypes}
              defaultYear={selectedYear}
              canAllocate={canAllocateBal}
              canAdjust={canAdjustBal}
              canLookupEmployees={canLookupLeaveEmployees}
              canResolveById={canViewEmployees}
            />
          )}
        </div>
      )}

      {/* TAB 2B: MY COMP-OFF (EMPLOYEE SELF-SERVICE) */}
      {tab === "my-compoff" && canShowMyCompOffTab && (
        <EmployeeCompOffSection
          canClaim={canClaimCompOff}
          canViewOwn={canViewMyCompOff}
          canViewDetail={canViewDetailCompOff}
          canViewLeaveBalances={canViewMyBal}
          canViewLeaveTypes={canViewTypes}
          canApplyLeave={canApply}
          preloadedLeaveTypes={applyLeaveTypes}
          canViewRedeemedLeave={canViewMyReqs}
        />
      )}

      {/* TAB 3: COMP-OFF (HR / MANAGER QUEUE) */}
      {tab === "compoff" && canAccessHrCompOff && (
        <CompOffTabSection
          scope={compOffScope}
          canViewTeam={canViewTeamCompOff}
          canViewDetail={canViewDetailCompOff}
          canReview={canReviewCompOff}
          canViewEmployees={canViewEmployees}
          canLookupEmployees={canLookupLeaveEmployees}
        />
      )}

      {/* TAB 3B: COMP-OFF SETTINGS */}
      {tab === "compoff-settings" && canViewCompOffConfig && (
        <CompOffSettingsTabSection
          canView={canViewCompOffConfig}
          canEdit={canEditCompOffConfig}
          onOpenLeaveTypes={canViewTypes ? () => selectTab("types") : undefined}
          onDirtyChange={(dirty) => {
            compOffConfigDirtyRef.current = dirty;
          }}
        />
      )}

      {/* TAB 4: LEAVE TYPES MASTER */}
      {tab === "types" && canViewTypes && (
        <LeaveTypesTabSection
          canCreate={canCreateTypes}
          canEdit={canEditTypes}
          canDelete={canDeleteTypes}
        />
      )}

      {/* TAB 5: LEAVE CALENDAR */}
      {tab === "calendar" && canViewCal && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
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
            {canViewOrgCal && (
              <>
                {canViewBranches && (
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Branch
                    </label>
                    <select
                      aria-label="Filter calendar by branch"
                      value={calBranchId}
                      onChange={(e) => setCalBranchId(e.target.value)}
                      className="h-9 px-2.5 rounded-md border border-input bg-background text-xs"
                    >
                      <option value="">All Branches</option>
                      {calBranches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                          {b.isActive === false ? " (Inactive)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {canViewDepartments && (
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Department
                    </label>
                    <select
                      aria-label="Filter calendar by department"
                      value={calDepartmentId}
                      onChange={(e) => setCalDepartmentId(e.target.value)}
                      className="h-9 px-2.5 rounded-md border border-input bg-background text-xs"
                    >
                      <option value="">All Departments</option>
                      {calDepts.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                          {d.isActive === false ? " (Inactive)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </>
            )}
          </div>
          {calStart > calEnd ? (
            <Card className="p-4 border-destructive/40 bg-destructive/5 text-xs text-destructive">
              Start date cannot be after End date.
            </Card>
          ) : isCalendarError ? (
            <Card className="p-4 border-destructive/40 bg-destructive/5 flex items-center justify-between text-xs text-destructive">
              <span>
                Unable to load leave calendar: {getErrorMessage(calendarError)}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => refetchCalendar()}
              >
                Retry
              </Button>
            </Card>
          ) : (
            <Card className="p-4 border-border">
              <h3 className="text-sm font-bold mb-2">
                Calendar Window Entries
              </h3>
              {loadingCalendar || !calendarData ? (
                <p className="text-xs text-muted-foreground flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading
                  calendar...
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <h4 className="font-semibold mb-2">Scheduled Leaves</h4>
                    <div className="space-y-1.5">
                      {(calendarData.leaves || []).length === 0 ? (
                        <p className="text-muted-foreground">
                          No leaves in this window.
                        </p>
                      ) : (
                        (calendarData.leaves || []).map((l, idx) => {
                          const st = l.status as LeaveRequestStatusValue;
                          return (
                            <div
                              key={l.id || l._id || idx}
                              className="p-2.5 rounded border border-border flex items-center justify-between gap-2"
                            >
                              <div className="space-y-0.5">
                                <div className="font-medium">
                                  {l.employee
                                    ? formatEmployeeLookupLabel(l.employee)
                                    : l.employeeName ||
                                      l.employeeId ||
                                      l.leaveTypeSnapshot?.name ||
                                      "My Leave"}{" "}
                                  ({l.leaveTypeSnapshot?.code || l.code || ""})
                                </div>
                                <div className="font-mono text-muted-foreground">
                                  {l.startDate} &rarr; {l.endDate}
                                  {typeof l.totalDays === "number"
                                    ? ` (${l.totalDays}d)`
                                    : ""}
                                </div>
                              </div>
                              {l.status && (
                                <Badge
                                  variant={
                                    LEAVE_STATUS_BADGE_VARIANTS[st] ||
                                    "secondary"
                                  }
                                  className="text-[10px]"
                                >
                                  {LEAVE_REQUEST_STATUS_LABELS[st] || l.status}
                                </Badge>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                  <div>
                    <h4 className="font-semibold mb-2">Holidays</h4>
                    <div className="space-y-1.5">
                      {(calendarData.holidays || []).length === 0 ? (
                        <p className="text-muted-foreground">
                          No holidays in this window.
                        </p>
                      ) : (
                        (calendarData.holidays || []).map((h, idx) => (
                          <div
                            key={h.id || h._id || idx}
                            className="p-2.5 rounded border border-border flex items-center justify-between gap-2"
                          >
                            <div>
                              <span className="font-medium">{h.name}</span>
                              {h.type && (
                                <Badge
                                  variant="outline"
                                  className="ml-2 text-[10px]"
                                >
                                  {h.type}
                                </Badge>
                              )}
                            </div>
                            <span className="font-mono text-muted-foreground">
                              {h.date}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      <ApplyLeaveModal
        isOpen={applyOpen}
        leaveTypes={applyLeaveTypes}
        typeMap={applyTypeMap}
        myBalances={myBalances}
        employmentStatus={employeeProfile?.employmentStatus}
        isLoadingTypes={
          canViewTypes ? isLoadingHrTypes : isLoadingMyApplicableTypes
        }
        isTypesError={canViewTypes ? isHrTypesError : isMyApplicableTypesError}
        typesError={canViewTypes ? hrTypesError : myApplicableTypesError}
        onRetryTypes={() => {
          if (canViewTypes) {
            void refetchTypes();
          } else if (canLoadMyApplicableTypes) {
            void refetchMyApplicableTypes();
          }
        }}
        onClose={() => setApplyOpen(false)}
      />

      <LeaveRequestDetailModal
        isOpen={Boolean(detailRequest)}
        request={detailRequest}
        canFetchDetail={canFetchOwnOrTeamDetail}
        employeeLabel={
          detailRequest && (canViewTeamReqs || canViewPending)
            ? detailRequest.employee
              ? formatEmployeeLookupLabel(detailRequest.employee)
              : detailRequest.employeeId
            : undefined
        }
        canCancel={
          (canCancelOwn &&
            (!detailRequest ||
              !employeeProfile?.id ||
              detailRequest.employeeId === employeeProfile.id)) ||
          (canHrCancel &&
            Boolean(
              detailRequest &&
                (!employeeProfile?.id ||
                  detailRequest.employeeId !== employeeProfile.id),
            ))
        }
        canApprove={
          canApprove &&
          Boolean(
            detailRequest &&
              (!employeeProfile?.id ||
                detailRequest.employeeId !== employeeProfile.id),
          )
        }
        canReject={
          canReject &&
          Boolean(
            detailRequest &&
              (!employeeProfile?.id ||
                detailRequest.employeeId !== employeeProfile.id),
          )
        }
        canReconcile={
          canReconcile &&
          Boolean(
            detailRequest &&
              (!employeeProfile?.id ||
                detailRequest.employeeId !== employeeProfile.id),
          )
        }
        onRequestCancel={(req) => setCancelTarget(req)}
        onRequestApprove={(req) => setApproveTarget(req)}
        onRequestReject={(req) => setRejectTarget(req)}
        onRequestReconcile={(req) => setReconcileTarget(req)}
        onClose={() => setDetailRequest(null)}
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

      <CancelLeaveModal
        isOpen={Boolean(cancelTarget)}
        request={cancelTarget}
        onClose={() => setCancelTarget(null)}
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

      <ReconcileLeaveCancellationModal
        isOpen={Boolean(reconcileTarget)}
        request={reconcileTarget}
        employeeLabel={
          reconcileTarget?.employee
            ? formatEmployeeLookupLabel(reconcileTarget.employee)
            : reconcileTarget?.employeeId
        }
        onClose={() => setReconcileTarget(null)}
      />

      <CarryForwardModal
        isOpen={carryForwardOpen}
        fromYear={selectedYear - 1}
        toYear={selectedYear}
        leaveTypes={leaveTypes}
        canLookupEmployees={canLookupLeaveEmployees}
        canResolveById={canViewEmployees}
        onClose={() => setCarryForwardOpen(false)}
      />

      <ConfirmActionModal
        isOpen={Boolean(pendingLeaveTab)}
        onClose={() => setPendingLeaveTab(null)}
        onConfirm={() => {
          if (pendingLeaveTab) {
            compOffConfigDirtyRef.current = false;
            setTab(pendingLeaveTab);
            setPendingLeaveTab(null);
          }
        }}
        title="Discard Unsaved Comp-Off Settings?"
        description="You have unsaved Comp-Off Settings changes. Leave this tab without saving?"
        confirmLabel="Discard & Switch Tab"
      />
    </div>
  );
}
