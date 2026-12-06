"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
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
import { toast } from "sonner";
import { ZodError } from "zod";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { useHrmsEligibility } from "@/hooks/useHrmsEligibility";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import {
  adjustLeaveBalance,
  allocateLeaveBalance,
  applyLeave,
  approveLeaveRequest,
  getEmployeeLeaveBalances,
  getMyLeaveBalances,
  getMyLeaveCalendar,
  getMyLeaveRequests,
  getMyLeaveTransactions,
  getOrganizationLeaveCalendar,
  getPendingLeaveApprovals,
  getTeamLeaveCalendar,
  invalidateCompOffConfigQueries,
  invalidateCompOffQueries,
  invalidateLeaveEssQueries,
  leaveKeys,
  listLeaveRequests,
  listLeaveTypes,
  processCarryForward,
  rejectLeaveRequest,
} from "@/features/hr/leaves/leavesService";
import { CancelLeaveModal } from "@/features/hr/leaves/components/CancelLeaveModal";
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
  buildApplyLeavePayload,
  getLeaveCalendarMonthDateRange,
  getLeaveTypeEligibilityHint,
  LEAVE_REQUEST_STATUS_LABELS,
  LEAVE_REQUEST_STATUSES,
  LEAVE_TRANSACTION_TYPE_LABELS,
  LEAVE_TRANSACTION_TYPES,
  type LeaveRequestStatusValue,
  type LeaveTransactionTypeValue,
} from "@/schemas/leave.schema";
import { getLocalTodayIsoDate } from "@/schemas/date.utils";
import type {
  HalfDaySession,
  LeaveRequestItem,
  LeaveTypeItem,
} from "@/features/hr/leaves/types";

export default function LeavesPage() {
  const { user, hasPermission, hasAnyPermission } = useAuth();
  const { employeeProfile } = useHrmsEligibility();
  const queryClient = useQueryClient();
  const applyLockRef = React.useRef(false);

  const canApprove = hasPermission("leave_requests.approve");
  const canReject = hasPermission("leave_requests.reject");
  const canApply = hasPermission("leave_requests.apply");
  const canViewMyReqs = hasPermission("leave_requests.view_own");
  const canCancelOwn = hasPermission("leave_requests.cancel_own");
  const canViewTeamReqs = hasAnyPermission(
    "leave_requests.view_team",
    "leave_requests.view",
  );
  const canViewPending = hasPermission("leave_requests.view_pending_approvals");
  const canViewTypes = hasPermission("leave_types.view");
  const canCreateTypes = hasPermission("leave_types.create");
  const canEditTypes = hasPermission("leave_types.edit");
  const canDeleteTypes = hasPermission("leave_types.delete");
  const canAllocateBal = hasPermission("leave_balances.allocate");
  const canAdjustBal = hasPermission("leave_balances.adjust");
  const canCarryForward = hasPermission("leave_balances.carry_forward");
  const canViewEmpBal = hasPermission("leave_balances.view_team");
  const canViewMyBal = hasPermission("leave_balances.view_own");
  const canViewMyTransactions = hasPermission(
    "leave_balances.view_own_transactions",
  );
  const canViewTeamCompOff = hasPermission("comp_off.view_team");
  const canViewDetailCompOff = hasPermission("comp_off.view");
  const canReviewCompOff = hasPermission("comp_off.review");
  const canViewCompOffConfig = hasPermission("comp_off.config.view");
  const canEditCompOffConfig = hasPermission("comp_off.config.edit");
  const canAccessHrCompOff =
    canViewTeamCompOff || canReviewCompOff || canViewDetailCompOff;
  const canViewEmployees = hasPermission("employees.view");
  const canLookupLeaveEmployees = hasAnyPermission(
    "employees.view",
    "leave_balances.view_team",
    "leave_balances.allocate",
    "leave_balances.adjust",
    "leave_requests.view",
    "leaves.view",
    "comp_off.view",
    "leave_calendar.view_organization",
    "leave_requests.view_team",
    "leave_requests.view_pending_approvals",
    "leave_calendar.view_team",
    "comp_off.view_team",
  );
  const canViewOrgCal = hasPermission("leave_calendar.view_organization");
  const canViewCal = hasAnyPermission(
    "leave_calendar.view_organization",
    "leave_calendar.view_team",
    "leave_calendar.view_own",
  );

  type LeavesPageTab =
    | "requests"
    | "balances"
    | "compoff"
    | "compoff-settings"
    | "types"
    | "calendar";

  const [tab, setTab] = React.useState<LeavesPageTab>(
    canViewPending || canViewTeamReqs || canViewMyReqs
      ? "requests"
      : canViewMyBal || canViewEmpBal || canAllocateBal || canAdjustBal
        ? "balances"
        : canAccessHrCompOff
          ? "compoff"
          : canViewCompOffConfig
            ? "compoff-settings"
            : canViewTypes
              ? "types"
              : "calendar",
  );
  const compOffConfigDirtyRef = React.useRef(false);
  const selectTab = React.useCallback(
    (nextTab: LeavesPageTab) => {
      if (
        tab === "compoff-settings" &&
        nextTab !== "compoff-settings" &&
        compOffConfigDirtyRef.current &&
        typeof window !== "undefined" &&
        !window.confirm(
          "You have unsaved Comp-Off Settings changes. Leave without saving?",
        )
      ) {
        return;
      }
      setTab(nextTab);
    },
    [tab],
  );

  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = React.useState(currentYear);
  const [selectedEmpId, setSelectedEmpId] = React.useState("");

  // My Leave Requests filters & pagination
  const [myReqPage, setMyReqPage] = React.useState(1);
  const [myReqStatus, setMyReqStatus] = React.useState("");
  const [myReqTypeId, setMyReqTypeId] = React.useState("");
  const [myReqYear, setMyReqYear] = React.useState<number | "">("");

  // My Leave Transactions filters & pagination
  const [txPage, setTxPage] = React.useState(1);
  const [txTypeFilter, setTxTypeFilter] = React.useState("");
  const [txLeaveTypeFilter, setTxLeaveTypeFilter] = React.useState("");

  // Modals
  const [applyOpen, setApplyOpen] = React.useState(false);
  const [applyError, setApplyError] = React.useState<string | null>(null);
  const [detailRequest, setDetailRequest] =
    React.useState<LeaveRequestItem | null>(null);
  const [cancelTarget, setCancelTarget] =
    React.useState<LeaveRequestItem | null>(null);

  const todayStr = getLocalTodayIsoDate();
  const [applyForm, setApplyForm] = React.useState({
    leaveTypeId: "",
    startDate: todayStr,
    endDate: todayStr,
    isHalfDay: false,
    halfDaySession: "FIRST_HALF" as HalfDaySession,
    reason: "",
    attachmentUrl: "",
  });

  const [allocForm, setAllocForm] = React.useState({
    employeeId: "",
    leaveTypeId: "",
    year: currentYear,
    days: 12,
    carriedForwardDays: 0,
    remarks: "",
  });

  const [adjustForm, setAdjustForm] = React.useState({
    employeeId: "",
    leaveTypeId: "",
    year: currentYear,
    adjustmentType: "CREDIT" as "CREDIT" | "DEBIT",
    days: 1,
    reason: "",
  });

  const initialCalRange = getLeaveCalendarMonthDateRange(
    currentYear,
    new Date().getMonth() + 1,
  );
  const [calStart, setCalStart] = React.useState(initialCalRange.startDate);
  const [calEnd, setCalEnd] = React.useState(initialCalRange.endDate);

  // Core queries
  const { data: typesRes, refetch: refetchTypes } = useQuery({
    queryKey: ["leave-types"],
    queryFn: () => listLeaveTypes({ limit: 100 }),
    enabled: canViewTypes,
  });
  const leaveTypes = React.useMemo(
    () => typesRes?.data || [],
    [typesRes?.data],
  );

  const typeMap = React.useMemo(() => {
    const map: Record<string, LeaveTypeItem> = {};
    leaveTypes.forEach((t) => (map[t.id] = t));
    return map;
  }, [leaveTypes]);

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
  });
  const myTransactions = myTxRes?.data || [];
  const myTxMeta = myTxRes?.meta || {
    total: 0,
    page: txPage,
    limit: 10,
    totalPages: 1,
  };

  const { data: empBalances = [], refetch: refetchEmpBal } = useQuery({
    queryKey: ["emp-leave-balances", selectedEmpId, selectedYear],
    queryFn: () => getEmployeeLeaveBalances(selectedEmpId, selectedYear),
    enabled: Boolean(selectedEmpId) && canViewEmpBal,
  });

  const { data: pendingRes, refetch: refetchPending } = useQuery({
    queryKey: ["pending-leave-approvals"],
    queryFn: () => getPendingLeaveApprovals({ limit: 50 }),
    enabled: canViewPending,
  });
  const pendingApprovals = React.useMemo(
    () => pendingRes?.data || [],
    [pendingRes?.data],
  );

  const { data: orgReqsRes, refetch: refetchOrgReqs } = useQuery({
    queryKey: ["org-leave-requests"],
    queryFn: () => listLeaveRequests({ limit: 50 }),
    enabled: canViewTeamReqs,
  });
  const orgRequests = React.useMemo(
    () => orgReqsRes?.data || [],
    [orgReqsRes?.data],
  );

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
  });
  const myRequests = myReqsRes?.data || [];
  const myReqsMeta = myReqsRes?.meta || {
    total: 0,
    page: myReqPage,
    limit: 15,
    totalPages: 1,
  };

  const {
    data: calendarData,
    isLoading: loadingCalendar,
    isError: isCalendarError,
    error: calendarError,
    refetch: refetchCalendar,
  } = useQuery({
    queryKey: ["leave-calendar", user?.id ?? null, calStart, calEnd, canViewOrgCal],
    queryFn: ({ signal }) =>
      canViewOrgCal
        ? getOrganizationLeaveCalendar({ startDate: calStart, endDate: calEnd })
        : hasPermission("leave_calendar.view_team")
          ? getTeamLeaveCalendar({ startDate: calStart, endDate: calEnd })
          : getMyLeaveCalendar({ startDate: calStart, endDate: calEnd }, { signal }),
    enabled:
      tab === "calendar" &&
      canViewCal &&
      Boolean(calStart) &&
      Boolean(calEnd) &&
      calStart <= calEnd,
  });

  const refreshAll = () => {
    void invalidateLeaveEssQueries(queryClient);
    if (canViewTypes) refetchTypes();
    if (canViewMyBal) refetchMyBal();
    if (canViewMyTransactions && tab === "balances") refetchMyTx();
    if (Boolean(selectedEmpId) && canViewEmpBal) refetchEmpBal();
    if (canViewPending) refetchPending();
    if (canViewTeamReqs) refetchOrgReqs();
    if (canViewMyReqs) refetchMyReqs();
    if (canAccessHrCompOff) {
      void invalidateCompOffQueries(queryClient, { scope: "hr" });
    }
    if (canViewCompOffConfig) {
      void invalidateCompOffConfigQueries(queryClient);
    }
  };

  const selectedLeaveType = typeMap[applyForm.leaveTypeId] ?? null;

  // Actions
  const applyMutation = useMutation({
    mutationFn: () => {
      const payload = buildApplyLeavePayload(applyForm, selectedLeaveType);
      return applyLeave(payload);
    },
    onSuccess: async () => {
      toast.success("Leave request submitted");
      setApplyError(null);
      setApplyOpen(false);
      setApplyForm((prev) => ({
        ...prev,
        reason: "",
        attachmentUrl: "",
        isHalfDay: false,
      }));
      await invalidateLeaveEssQueries(queryClient, {
        includeCompOff: selectedLeaveType?.code === "COMP_OFF",
      });
    },
    onError: (err: unknown) => {
      if (err instanceof ZodError) {
        const msg = err.issues[0]?.message || "Please verify the leave request fields.";
        setApplyError(msg);
        return;
      }
      const msg = getErrorMessage(err);
      setApplyError(msg);
      toast.error("Application failed", { description: msg });
    },
    onSettled: () => {
      applyLockRef.current = false;
    },
  });

  const handleApprove = async (id: string) => {
    try {
      await approveLeaveRequest(id, "Approved via HR portal");
      toast.success("Leave request approved");
      refreshAll();
    } catch (err: unknown) {
      toast.error("Approval failed", { description: getErrorMessage(err) });
    }
  };

  const handleReject = async (id: string) => {
    const reason = prompt("Enter rejection reason (min 5 characters):");
    if (!reason || reason.trim().length < 5) {
      if (reason !== null)
        toast.warning("Reason must be at least 5 characters.");
      return;
    }
    try {
      await rejectLeaveRequest(id, reason.trim());
      toast.success("Leave request rejected");
      refreshAll();
    } catch (err: unknown) {
      toast.error("Rejection failed", { description: getErrorMessage(err) });
    }
  };

  const handleAllocate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await allocateLeaveBalance(allocForm);
      toast.success("Leave balance allocated");
      refetchEmpBal();
      refetchMyBal();
    } catch (err: unknown) {
      toast.error("Allocation failed", { description: getErrorMessage(err) });
    }
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adjustLeaveBalance(adjustForm);
      toast.success("Leave balance adjusted");
      refetchEmpBal();
      refetchMyBal();
    } catch (err: unknown) {
      toast.error("Adjustment failed", { description: getErrorMessage(err) });
    }
  };

  const handleCarryForward = async () => {
    const fromYear = selectedYear - 1;
    if (
      !confirm(
        `Process year-end carry forward from ${fromYear} to ${selectedYear}?`,
      )
    )
      return;
    try {
      await processCarryForward({ fromYear, toYear: selectedYear });
      toast.success(`Carry-forward ${fromYear} -> ${selectedYear} completed`);
      refetchEmpBal();
    } catch (err: unknown) {
      toast.error("Carry-forward failed", {
        description: getErrorMessage(err),
      });
    }
  };

  const activeEligibleTypes = React.useMemo(() => {
    return leaveTypes.filter((t) => t.isActive);
  }, [leaveTypes]);

  const canFetchOwnOrTeamDetail = hasAnyPermission(
    "leave_requests.view_own",
    "leave_requests.view_team",
    "leave_requests.view",
  );

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Leaves, Balances &amp; Comp-Off Portal
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Live leave request workflow, employee balance ledgers, carry-forward
            engine, compensatory off claims, and policy configuration.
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
              onClick={() => {
                setApplyError(null);
                if (!applyForm.leaveTypeId) {
                  const firstEligible = activeEligibleTypes.find(
                    (t) =>
                      getLeaveTypeEligibilityHint(
                        t,
                        employeeProfile?.employmentStatus,
                      ).eligible,
                  );
                  if (firstEligible || activeEligibleTypes[0]) {
                    setApplyForm((f) => ({
                      ...f,
                      leaveTypeId: (firstEligible || activeEligibleTypes[0]).id,
                    }));
                  }
                }
                setApplyOpen(true);
              }}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" /> Apply Leave
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {(canViewPending || canViewTeamReqs || canViewMyReqs) && (
          <Button
            size="sm"
            variant={tab === "requests" ? "default" : "outline"}
            onClick={() => selectTab("requests")}
            className="text-xs gap-1.5"
          >
            <CalendarDays className="h-3.5 w-3.5" />{" "}
            {canViewPending
              ? `Requests & Approvals (${pendingApprovals.length})`
              : "Leave Requests"}
          </Button>
        )}
        {(canViewMyBal ||
          canViewMyTransactions ||
          canViewEmpBal ||
          canAllocateBal ||
          canAdjustBal) && (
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
        {canAccessHrCompOff && (
          <Button
            size="sm"
            variant={tab === "compoff" ? "default" : "outline"}
            onClick={() => selectTab("compoff")}
            className="text-xs gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5" /> Comp-Off
          </Button>
        )}
        {canViewCompOffConfig && (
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
        <div className="space-y-6">
          {canViewPending && (
            <Card className="border-amber-500/20">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold flex items-center justify-between">
                  <span>Pending Approvals Queue</span>
                  <Badge variant="warning">
                    {pendingApprovals.length} Pending
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 border-b border-border uppercase text-muted-foreground">
                      <tr>
                        <th className="py-2.5 px-4 text-left">Employee</th>
                        <th className="py-2.5 px-4 text-left">Leave Type</th>
                        <th className="py-2.5 px-4 text-left">
                          Dates &amp; Days
                        </th>
                        <th className="py-2.5 px-4 text-left">Reason</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {pendingApprovals.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="py-6 text-center text-muted-foreground"
                          >
                            No pending approvals in queue.
                          </td>
                        </tr>
                      ) : (
                        pendingApprovals.map((req) => (
                          <tr key={req.id}>
                            <td className="py-2.5 px-4 font-semibold">
                              {req.employee
                                ? formatEmployeeLookupLabel(req.employee)
                                : req.employeeId}
                            </td>
                            <td className="py-2.5 px-4">
                              <Badge variant="outline">
                                {req.leaveTypeSnapshot?.code}
                              </Badge>{" "}
                              {req.leaveTypeSnapshot?.name}
                            </td>
                            <td className="py-2.5 px-4 font-mono">
                              {req.startDate} &rarr; {req.endDate} (
                              {req.totalDays}d)
                            </td>
                            <td className="py-2.5 px-4 max-w-xs">
                              {req.reason}
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              <div className="flex justify-end gap-1">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setDetailRequest(req)}
                                  className="h-7 px-2 text-xs"
                                >
                                  <Eye className="h-3.5 w-3.5 mr-1" /> Details
                                </Button>
                                {canApprove && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleApprove(req.id)}
                                    className="h-7 px-2 text-emerald-600"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5 mr-1" />{" "}
                                    Approve
                                  </Button>
                                )}
                                {canReject && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => handleReject(req.id)}
                                    className="h-7 px-2 text-rose-600"
                                  >
                                    <XCircle className="h-3.5 w-3.5 mr-1" />{" "}
                                    Reject
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}

          {canViewTeamReqs && (
            <Card className="border-border overflow-hidden">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold">
                  Organization Leave Requests
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 border-b border-border uppercase text-muted-foreground">
                      <tr>
                        <th className="py-2.5 px-4 text-left">Employee</th>
                        <th className="py-2.5 px-4 text-left">Type</th>
                        <th className="py-2.5 px-4 text-left">Span</th>
                        <th className="py-2.5 px-4 text-left">Status</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {orgRequests.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="py-6 text-center text-muted-foreground"
                          >
                            No leave requests recorded.
                          </td>
                        </tr>
                      ) : (
                        orgRequests.map((req) => {
                          const st = req.status as LeaveRequestStatusValue;
                          return (
                            <tr key={req.id}>
                              <td className="py-2.5 px-4 font-semibold">
                                {req.employee
                                  ? formatEmployeeLookupLabel(req.employee)
                                  : req.employeeId}
                              </td>
                              <td className="py-2.5 px-4">
                                {req.leaveTypeSnapshot?.name}
                              </td>
                              <td className="py-2.5 px-4 font-mono">
                                {req.startDate} &rarr; {req.endDate} (
                                {req.totalDays}d)
                              </td>
                              <td className="py-2.5 px-4">
                                <Badge
                                  variant={
                                    LEAVE_STATUS_BADGE_VARIANTS[st] ||
                                    "secondary"
                                  }
                                >
                                  {LEAVE_REQUEST_STATUS_LABELS[st] || req.status}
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
                                    <Eye className="h-3.5 w-3.5 mr-1" /> Details
                                  </Button>
                                  {req.status === "PENDING" && canApprove && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => handleApprove(req.id)}
                                      className="h-7 px-2 text-emerald-600"
                                    >
                                      Approve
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
                            <th className="py-2.5 px-4 text-left">
                              Leave Type
                            </th>
                            <th className="py-2.5 px-4 text-left">
                              Dates &amp; Days
                            </th>
                            <th className="py-2.5 px-4 text-left">Reason</th>
                            <th className="py-2.5 px-4 text-left">Status</th>
                            <th className="py-2.5 px-4 text-right">Actions</th>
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
                                  <td className="py-2.5 px-4 font-semibold">
                                    <div>{req.leaveTypeSnapshot?.name}</div>
                                    <div className="text-[11px] font-mono text-muted-foreground">
                                      {req.leaveTypeSnapshot?.code}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-4 font-mono">
                                    <div>
                                      {req.startDate} &rarr; {req.endDate} (
                                      {req.totalDays}d)
                                    </div>
                                    {req.isHalfDay && req.halfDaySession && (
                                      <div className="text-[10px] text-muted-foreground font-sans">
                                        {req.halfDaySession === "FIRST_HALF"
                                          ? "First Half"
                                          : "Second Half"}
                                      </div>
                                    )}
                                    {isCrossYear && (
                                      <div className="text-[10px] text-indigo-600 font-sans">
                                        {req.yearBreakdown
                                          .map((y) => `${y.year}: ${y.days}d`)
                                          .join(" · ")}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-4 max-w-xs">
                                    <p className="line-clamp-2">{req.reason}</p>
                                  </td>
                                  <td className="py-2.5 px-4">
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
        </div>
      )}

      {/* TAB 2: BALANCES, TRANSACTIONS & ALLOCATIONS */}
      {tab === "balances" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium">Year:</label>
              <Input
                type="number"
                min={2000}
                max={2100}
                value={selectedYear}
                onChange={(e) => {
                  setSelectedYear(Number(e.target.value) || currentYear);
                  setTxPage(1);
                }}
                className="w-24 h-8 text-xs"
              />
            </div>
            {canCarryForward && (
              <Button size="sm" variant="outline" onClick={handleCarryForward}>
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
                    const lt = typeMap[b.leaveTypeId];
                    return (
                      <Card key={b.id} className="p-4 border-border space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm">
                            {lt?.name || b.leaveTypeId}
                          </span>
                          <Badge variant="outline">{lt?.code || "LT"}</Badge>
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
                  {leaveTypes.length > 0 && (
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
                      {leaveTypes.map((lt) => (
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
                            <th className="py-2.5 px-4 text-left">Date</th>
                            <th className="py-2.5 px-4 text-left">
                              Leave Type
                            </th>
                            <th className="py-2.5 px-4 text-left">Activity</th>
                            <th className="py-2.5 px-4 text-left">Change</th>
                            <th className="py-2.5 px-4 text-left">Balance</th>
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
                              const lt = typeMap[tx.leaveTypeId];
                              const txKey =
                                tx.transactionType as LeaveTransactionTypeValue;
                              return (
                                <tr
                                  key={tx.id || `${tx.leaveTypeId}-${idx}`}
                                  className="hover:bg-muted/20"
                                >
                                  <td className="py-2.5 px-4 font-mono text-muted-foreground whitespace-nowrap">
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
                                  <td className="py-2.5 px-4 font-medium">
                                    {lt ? `${lt.name} (${lt.code})` : tx.leaveTypeId}
                                  </td>
                                  <td className="py-2.5 px-4">
                                    <Badge variant="outline" className="text-[10px]">
                                      {LEAVE_TRANSACTION_TYPE_LABELS[txKey] ||
                                        tx.transactionType}
                                    </Badge>
                                  </td>
                                  <td className="py-2.5 px-4 font-mono font-semibold">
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
                                  <td className="py-2.5 px-4 font-mono text-muted-foreground">
                                    {tx.previousAvailable} &rarr;{" "}
                                    <strong className="text-foreground">
                                      {tx.newAvailable}
                                    </strong>
                                  </td>
                                  <td className="py-2.5 px-4 max-w-xs text-muted-foreground">
                                    {tx.remarks || "—"}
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

          {canViewEmpBal && (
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
                    enabled={canViewEmpBal && canLookupLeaveEmployees}
                  />
                </div>
              </div>
              {selectedEmpId && (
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
                            Alloc {b.allocatedDays} + CF {b.carriedForwardDays}{" "}
                            | Used {b.usedDays}
                          </div>
                        </Card>
                      );
                    })
                  )}
                </div>
              )}
            </Card>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {canAllocateBal && (
              <Card className="p-4 border-border">
                <h3 className="text-sm font-bold mb-3">Allocate Leave Grant</h3>
                <form onSubmit={handleAllocate} className="space-y-3">
                  <AsyncEmployeeSelect
                    ariaLabel="Select employee for leave grant"
                    required
                    allowClear={false}
                    purpose="leaves"
                    canResolveById={canViewEmployees}
                    value={allocForm.employeeId}
                    onChange={(id) =>
                      setAllocForm({ ...allocForm, employeeId: id })
                    }
                    placeholder="Select Employee..."
                    searchPlaceholder="Search employee by name or code..."
                    enabled={canAllocateBal && canLookupLeaveEmployees}
                  />
                  <select
                    value={allocForm.leaveTypeId}
                    onChange={(e) =>
                      setAllocForm({
                        ...allocForm,
                        leaveTypeId: e.target.value,
                      })
                    }
                    required
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
                  >
                    <option value="">Select Leave Type...</option>
                    {leaveTypes.map((lt) => (
                      <option key={lt.id} value={lt.id}>
                        {lt.name} ({lt.code})
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-3 gap-2">
                    <Input
                      label="Year"
                      type="number"
                      required
                      value={allocForm.year}
                      onChange={(e) =>
                        setAllocForm({
                          ...allocForm,
                          year: Number(e.target.value),
                        })
                      }
                    />
                    <Input
                      label="Days"
                      type="number"
                      step="0.5"
                      min="0.5"
                      required
                      value={allocForm.days}
                      onChange={(e) =>
                        setAllocForm({
                          ...allocForm,
                          days: Number(e.target.value),
                        })
                      }
                    />
                    <Input
                      label="Carry Fwd"
                      type="number"
                      step="0.5"
                      min="0"
                      value={allocForm.carriedForwardDays}
                      onChange={(e) =>
                        setAllocForm({
                          ...allocForm,
                          carriedForwardDays: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                  <Input
                    label="Remarks"
                    value={allocForm.remarks}
                    onChange={(e) =>
                      setAllocForm({ ...allocForm, remarks: e.target.value })
                    }
                  />
                  <Button type="submit" size="sm">
                    Allocate Balance
                  </Button>
                </form>
              </Card>
            )}

            {canAdjustBal && (
              <Card className="p-4 border-border">
                <h3 className="text-sm font-bold mb-3">
                  Credit / Debit Balance Adjustment
                </h3>
                <form onSubmit={handleAdjust} className="space-y-3">
                  <AsyncEmployeeSelect
                    ariaLabel="Select employee for leave balance adjustment"
                    required
                    allowClear={false}
                    purpose="leaves"
                    canResolveById={canViewEmployees}
                    value={adjustForm.employeeId}
                    onChange={(id) =>
                      setAdjustForm({
                        ...adjustForm,
                        employeeId: id,
                      })
                    }
                    placeholder="Select Employee..."
                    searchPlaceholder="Search employee by name or code..."
                    enabled={canAdjustBal && canLookupLeaveEmployees}
                  />
                  <select
                    value={adjustForm.leaveTypeId}
                    onChange={(e) =>
                      setAdjustForm({
                        ...adjustForm,
                        leaveTypeId: e.target.value,
                      })
                    }
                    required
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
                  >
                    <option value="">Select Leave Type...</option>
                    {leaveTypes.map((lt) => (
                      <option key={lt.id} value={lt.id}>
                        {lt.name} ({lt.code})
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-xs font-medium mb-1">
                        Action
                      </label>
                      <select
                        value={adjustForm.adjustmentType}
                        onChange={(e) =>
                          setAdjustForm({
                            ...adjustForm,
                            adjustmentType: e.target.value as
                              | "CREDIT"
                              | "DEBIT",
                          })
                        }
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
                      >
                        <option value="CREDIT">CREDIT (+)</option>
                        <option value="DEBIT">DEBIT (-)</option>
                      </select>
                    </div>
                    <Input
                      label="Year"
                      type="number"
                      required
                      value={adjustForm.year}
                      onChange={(e) =>
                        setAdjustForm({
                          ...adjustForm,
                          year: Number(e.target.value),
                        })
                      }
                    />
                    <Input
                      label="Days"
                      type="number"
                      step="0.5"
                      min="0.5"
                      required
                      value={adjustForm.days}
                      onChange={(e) =>
                        setAdjustForm({
                          ...adjustForm,
                          days: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                  <Input
                    label="Audit Reason (Min 5 chars)"
                    required
                    minLength={5}
                    value={adjustForm.reason}
                    onChange={(e) =>
                      setAdjustForm({ ...adjustForm, reason: e.target.value })
                    }
                  />
                  <Button type="submit" size="sm">
                    Apply Adjustment
                  </Button>
                </form>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: COMP-OFF (HR / MANAGER QUEUE) */}
      {tab === "compoff" && canAccessHrCompOff && (
        <CompOffTabSection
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
      {tab === "calendar" && (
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

      {/* Apply Leave Modal */}
      <Modal
        isOpen={applyOpen}
        onClose={() => {
          setApplyError(null);
          setApplyOpen(false);
        }}
        title="Apply for Leave"
        description="Balance reservation, weekend/holiday exclusions, and cross-year splits are calculated automatically by the server."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (applyLockRef.current || applyMutation.isPending) return;
            setApplyError(null);
            applyLockRef.current = true;
            applyMutation.mutate();
          }}
          className="space-y-3"
        >
          {applyError && (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{applyError}</span>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-1">
              Leave Type *
            </label>
            <select
              value={applyForm.leaveTypeId}
              onChange={(e) => {
                const nextId = e.target.value;
                const nextType = typeMap[nextId];
                setApplyForm((f) => ({
                  ...f,
                  leaveTypeId: nextId,
                  isHalfDay:
                    nextType && !nextType.allowHalfDay ? false : f.isHalfDay,
                }));
              }}
              required
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              <option value="">Select Leave Type...</option>
              {activeEligibleTypes.map((t) => {
                const hint = getLeaveTypeEligibilityHint(
                  t,
                  employeeProfile?.employmentStatus,
                );
                return (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.code})
                    {!hint.eligible && hint.reason ? ` — ${hint.reason}` : ""}
                  </option>
                );
              })}
            </select>
          </div>

          {selectedLeaveType && (
            <div className="rounded-md border border-border bg-muted/20 p-2.5 text-[11px] text-muted-foreground space-y-1">
              <div className="flex flex-wrap gap-2">
                <span>{selectedLeaveType.isPaid ? "Paid" : "Unpaid"}</span>
                <span>&bull;</span>
                <span>
                  Half-day:{" "}
                  {selectedLeaveType.allowHalfDay ? "Allowed" : "Not allowed"}
                </span>
                {selectedLeaveType.maxConsecutiveDays && (
                  <>
                    <span>&bull;</span>
                    <span>
                      Max consecutive: {selectedLeaveType.maxConsecutiveDays}{" "}
                      days
                    </span>
                  </>
                )}
                {selectedLeaveType.requiresAttachment && (
                  <>
                    <span>&bull;</span>
                    <span className="text-amber-600 font-semibold">
                      Supporting attachment required
                    </span>
                  </>
                )}
              </div>
              {(() => {
                const hint = getLeaveTypeEligibilityHint(
                  selectedLeaveType,
                  employeeProfile?.employmentStatus,
                );
                if (!hint.eligible && hint.reason) {
                  return (
                    <p className="text-destructive font-medium">
                      Policy restriction: {hint.reason}
                    </p>
                  );
                }
                return null;
              })()}
            </div>
          )}

          {(!selectedLeaveType || selectedLeaveType.allowHalfDay) && (
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={applyForm.isHalfDay}
                onChange={(e) =>
                  setApplyForm({
                    ...applyForm,
                    isHalfDay: e.target.checked,
                    endDate: e.target.checked
                      ? applyForm.startDate
                      : applyForm.endDate,
                  })
                }
              />
              Half-Day Leave (Single Date Only)
            </label>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Start Date"
              type="date"
              required
              value={applyForm.startDate}
              onChange={(e) =>
                setApplyForm({
                  ...applyForm,
                  startDate: e.target.value,
                  endDate: applyForm.isHalfDay
                    ? e.target.value
                    : applyForm.endDate,
                })
              }
            />
            {applyForm.isHalfDay ? (
              <div>
                <label className="block text-sm font-medium mb-1">
                  Half Day Session
                </label>
                <select
                  value={applyForm.halfDaySession}
                  onChange={(e) =>
                    setApplyForm({
                      ...applyForm,
                      halfDaySession: e.target.value as HalfDaySession,
                    })
                  }
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="FIRST_HALF">First Half (Morning)</option>
                  <option value="SECOND_HALF">Second Half (Afternoon)</option>
                </select>
              </div>
            ) : (
              <Input
                label="End Date"
                type="date"
                required
                min={applyForm.startDate}
                value={applyForm.endDate}
                onChange={(e) =>
                  setApplyForm({ ...applyForm, endDate: e.target.value })
                }
              />
            )}
          </div>

          <Input
            label={
              selectedLeaveType?.requiresAttachment
                ? "Supporting Document URL *"
                : "Supporting Document URL (Optional)"
            }
            type="url"
            required={Boolean(selectedLeaveType?.requiresAttachment)}
            placeholder="https://storage.company.com/docs/certificate.pdf"
            value={applyForm.attachmentUrl}
            onChange={(e) =>
              setApplyForm({ ...applyForm, attachmentUrl: e.target.value })
            }
          />

          <Textarea
            label="Reason (Min 5 chars)"
            required
            minLength={5}
            maxLength={500}
            value={applyForm.reason}
            onChange={(e) =>
              setApplyForm({ ...applyForm, reason: e.target.value })
            }
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setApplyError(null);
                setApplyOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={applyMutation.isPending}>
              {applyMutation.isPending ? "Submitting..." : "Submit Leave"}
            </Button>
          </div>
        </form>
      </Modal>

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
          canCancelOwn &&
          (!detailRequest ||
            !employeeProfile?.id ||
            detailRequest.employeeId === employeeProfile.id)
        }
        onRequestCancel={(req) => setCancelTarget(req)}
        onClose={() => setDetailRequest(null)}
      />

      <CancelLeaveModal
        isOpen={Boolean(cancelTarget)}
        request={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onSuccess={() => {
          void refetchMyReqs();
          void refetchMyBal();
        }}
      />
    </div>
  );
}
