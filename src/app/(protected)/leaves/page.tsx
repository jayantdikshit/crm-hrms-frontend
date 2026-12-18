"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarDays,
  CalendarRange,
  Eye,
  History,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Wallet,
} from "lucide-react";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import {
  useHrmsEligibility,
  useMyProfileEligibility,
} from "@/hooks/useHrmsEligibility";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import {
  getMyApplicableLeaveTypes,
  getMyLeaveBalances,
  getMyLeaveCalendar,
  getMyLeaveRequests,
  getMyLeaveTransactions,
  invalidateCompOffQueries,
  invalidateLeaveEssQueries,
  leaveKeys,
  leaveTypeKeys,
} from "@/features/hr/leaves/leavesService";
import { ApplyLeaveModal } from "@/features/hr/leaves/components/ApplyLeaveModal";
import { CancelLeaveModal } from "@/features/hr/leaves/components/CancelLeaveModal";
import { EmployeeCompOffSection } from "@/features/hr/leaves/components/EmployeeCompOffSection";
import {
  LEAVE_STATUS_BADGE_VARIANTS,
  LeaveRequestDetailModal,
} from "@/features/hr/leaves/components/LeaveRequestDetailModal";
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
} from "@/features/hr/leaves/types";

type EssLeavesTab = "requests" | "balances" | "my-compoff" | "calendar";

export default function MyLeavesPage() {
  return (
    <React.Suspense
      fallback={
        <div className="py-16 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Loading your leaves workspace...</span>
        </div>
      }
    >
      <MyLeavesContent />
    </React.Suspense>
  );
}

function MyLeavesContent() {
  const { user, isLoading: isAuthLoading, hasPermission } = useAuth();
  const { canViewMyProfile, isCheckingProfile, linkedProfile } =
    useMyProfileEligibility();
  const { employeeProfile } = useHrmsEligibility();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();

  const canApply = hasPermission(PERMISSIONS.LEAVE_REQUESTS_APPLY);
  const canViewMyReqs = hasPermission(PERMISSIONS.LEAVE_REQUESTS_VIEW_OWN);
  const canCancelOwn = hasPermission(PERMISSIONS.LEAVE_REQUESTS_CANCEL_OWN);
  const canViewMyBal = hasPermission(PERMISSIONS.LEAVE_BALANCES_VIEW_OWN);
  const canViewMyTransactions = hasPermission(
    PERMISSIONS.LEAVE_BALANCES_VIEW_OWN_TRANSACTIONS,
  );
  const canClaimCompOff = hasPermission(PERMISSIONS.COMP_OFF_CLAIM);
  const canViewMyCompOff = hasPermission(PERMISSIONS.COMP_OFF_VIEW_OWN);
  const canShowMyCompOffTab = canClaimCompOff || canViewMyCompOff;
  const canViewCal = hasPermission(PERMISSIONS.LEAVE_CALENDAR_VIEW_OWN);
  const hasLinkedEmployeeProfile = Boolean(linkedProfile?.id || employeeProfile?.id);

  const canShowRequestsTab = canViewMyReqs || canApply;
  const canShowBalancesTab = canViewMyBal || canViewMyTransactions;

  const requestedTab = searchParams.get("tab") as EssLeavesTab | null;

  const defaultTab: EssLeavesTab = canShowRequestsTab
    ? "requests"
    : canShowBalancesTab
      ? "balances"
      : canShowMyCompOffTab
        ? "my-compoff"
        : "calendar";

  const [tab, setTab] = React.useState<EssLeavesTab>(
    requestedTab &&
      ((requestedTab === "requests" && canShowRequestsTab) ||
        (requestedTab === "balances" && canShowBalancesTab) ||
        (requestedTab === "my-compoff" && canShowMyCompOffTab) ||
        (requestedTab === "calendar" && canViewCal))
      ? requestedTab
      : defaultTab,
  );

  React.useEffect(() => {
    if (
      requestedTab &&
      ((requestedTab === "requests" && canShowRequestsTab) ||
        (requestedTab === "balances" && canShowBalancesTab) ||
        (requestedTab === "my-compoff" && canShowMyCompOffTab) ||
        (requestedTab === "calendar" && canViewCal))
    ) {
      setTab(requestedTab);
    }
  }, [
    requestedTab,
    canShowRequestsTab,
    canShowBalancesTab,
    canShowMyCompOffTab,
    canViewCal,
  ]);

  React.useEffect(() => {
    const allowed =
      (tab === "requests" && canShowRequestsTab) ||
      (tab === "balances" && canShowBalancesTab) ||
      (tab === "my-compoff" && canShowMyCompOffTab) ||
      (tab === "calendar" && canViewCal);
    if (!allowed) {
      setTab(defaultTab);
    }
  }, [
    tab,
    defaultTab,
    canShowRequestsTab,
    canShowBalancesTab,
    canShowMyCompOffTab,
    canViewCal,
  ]);

  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = React.useState(currentYear);

  const [myReqPage, setMyReqPage] = React.useState(1);
  const [myReqStatus, setMyReqStatus] = React.useState("");
  const [myReqTypeId, setMyReqTypeId] = React.useState("");
  const [myReqYear, setMyReqYear] = React.useState<number | "">("");

  const [txPage, setTxPage] = React.useState(1);
  const [txTypeFilter, setTxTypeFilter] = React.useState("");
  const [txLeaveTypeFilter, setTxLeaveTypeFilter] = React.useState("");

  const [applyOpen, setApplyOpen] = React.useState(false);
  const [detailRequest, setDetailRequest] =
    React.useState<LeaveRequestItem | null>(null);
  const [cancelTarget, setCancelTarget] =
    React.useState<LeaveRequestItem | null>(null);

  const initialCalRange = getLeaveCalendarMonthDateRange(
    currentYear,
    new Date().getMonth() + 1,
  );
  const [calStart, setCalStart] = React.useState(initialCalRange.startDate);
  const [calEnd, setCalEnd] = React.useState(initialCalRange.endDate);

  const canLoadMyApplicableTypes =
    hasLinkedEmployeeProfile &&
    (canApply || canViewMyBal || canViewMyReqs || canViewMyTransactions);

  const {
    data: applyLeaveTypes = [],
    refetch: refetchMyApplicableTypes,
    isLoading: isLoadingMyApplicableTypes,
    isError: isMyApplicableTypesError,
    error: myApplicableTypesError,
  } = useQuery({
    queryKey: leaveTypeKeys.myApplicable(user?.id),
    queryFn: ({ signal }) => getMyApplicableLeaveTypes({ signal }),
    enabled: canLoadMyApplicableTypes,
  });

  const applyTypeMap = React.useMemo(() => {
    const map: Record<string, EssLeaveTypeItem> = {};
    applyLeaveTypes.forEach((t) => {
      map[t.id] = t;
    });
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
    enabled: canViewMyBal && hasLinkedEmployeeProfile,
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
    enabled: canViewMyTransactions && hasLinkedEmployeeProfile && tab === "balances",
    placeholderData: keepPreviousData,
  });
  const myTransactions = myTxRes?.data || [];
  const myTxMeta = myTxRes?.meta || {
    total: 0,
    page: txPage,
    limit: 10,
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
    enabled: canViewMyReqs && hasLinkedEmployeeProfile,
    placeholderData: keepPreviousData,
  });
  const myRequests = React.useMemo(
    () => myReqsRes?.data || [],
    [myReqsRes?.data],
  );
  const myReqsMeta = myReqsRes?.meta || {
    total: 0,
    page: myReqPage,
    limit: 15,
    totalPages: 1,
  };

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

  const {
    data: calendarData,
    isLoading: loadingCalendar,
    isError: isCalendarError,
    error: calendarError,
    refetch: refetchCalendar,
  } = useQuery({
    queryKey: leaveKeys.myCalendar(user?.id ?? null, {
      startDate: calStart,
      endDate: calEnd,
    }),
    queryFn: ({ signal }) =>
      getMyLeaveCalendar({ startDate: calStart, endDate: calEnd }, { signal }),
    enabled:
      tab === "calendar" &&
      canViewCal &&
      hasLinkedEmployeeProfile &&
      Boolean(calStart) &&
      Boolean(calEnd) &&
      calStart <= calEnd,
  });

  const refreshAll = () => {
    void invalidateLeaveEssQueries(queryClient);
    if (canLoadMyApplicableTypes) void refetchMyApplicableTypes();
    if (canViewMyBal && hasLinkedEmployeeProfile) void refetchMyBal();
    if (canViewMyTransactions && hasLinkedEmployeeProfile && tab === "balances") {
      void refetchMyTx();
    }
    if (canViewMyReqs && hasLinkedEmployeeProfile) void refetchMyReqs();
    if (canShowMyCompOffTab) {
      void invalidateCompOffQueries(queryClient, { scope: "ess" });
    }
    if (tab === "calendar" && canViewCal && hasLinkedEmployeeProfile) {
      void refetchCalendar();
    }
  };

  if (isAuthLoading || isCheckingProfile) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>Loading your leaves workspace...</span>
      </div>
    );
  }

  if (!canViewMyProfile || !hasLinkedEmployeeProfile) {
    return (
      <div className="py-12 flex items-center justify-center">
        <Card className="max-w-lg w-full p-6 border-border text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-foreground">
              Employee Profile Required
            </h1>
            <p className="text-xs text-muted-foreground">
              Personal leave balances, leave applications, and Comp-Off claims require a linked employee profile.
            </p>
          </div>
          <Button asChild size="sm" variant="outline" className="gap-1.5">
            <Link href="/">
              <ArrowLeft className="h-3.5 w-3.5" />
              Return to Dashboard
            </Link>
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            My Leaves &amp; Comp-Off
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Apply for leave, track your request statuses, inspect leave balances, and manage personal Comp-Off claims.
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
              onClick={() => setApplyOpen(true)}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" /> Apply Leave
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
        {canShowRequestsTab && (
          <Button
            size="sm"
            variant={tab === "requests" ? "default" : "outline"}
            onClick={() => setTab("requests")}
            className="text-xs gap-1.5"
          >
            <CalendarDays className="h-3.5 w-3.5" /> Leave Requests
          </Button>
        )}
        {canShowBalancesTab && (
          <Button
            size="sm"
            variant={tab === "balances" ? "default" : "outline"}
            onClick={() => setTab("balances")}
            className="text-xs gap-1.5"
          >
            <Wallet className="h-3.5 w-3.5" /> My Leave Balances &amp; History
          </Button>
        )}
        {canShowMyCompOffTab && (
          <Button
            size="sm"
            variant={tab === "my-compoff" ? "default" : "outline"}
            onClick={() => setTab("my-compoff")}
            className="text-xs gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5" /> My Comp-Off
          </Button>
        )}
        {canViewCal && (
          <Button
            size="sm"
            variant={tab === "calendar" ? "default" : "outline"}
            onClick={() => setTab("calendar")}
            className="text-xs gap-1.5"
          >
            <CalendarRange className="h-3.5 w-3.5" /> My Leave Calendar
          </Button>
        )}
      </div>

      {tab === "requests" && canApply && !canViewMyReqs && (
        <Card className="border-border">
          <CardContent className="py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-foreground">
                Submit a Leave Request
              </h2>
              <p className="text-xs text-muted-foreground">
                You have permission to apply for leave. Your account does not
                include permission to list past leave requests.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => setApplyOpen(true)}
              disabled={!hasLinkedEmployeeProfile}
              className="gap-1.5 shrink-0"
            >
              <Plus className="h-3.5 w-3.5" /> Apply Leave
            </Button>
          </CardContent>
        </Card>
      )}

      {tab === "requests" && canViewMyReqs && (
        <Card className="border-border overflow-hidden">
          <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <CardTitle className="text-sm font-bold">
                My Leave Requests ({myReqsMeta.total})
              </CardTitle>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Track leave status, cross-year splits, approval remarks, and cancellations.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label className="block text-[11px] font-medium mb-1">
                  Status
                </label>
                <select
                  aria-label="Filter personal leave requests by status"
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
              {applyLeaveTypes.length > 0 && (
                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    Leave Type
                  </label>
                  <select
                    aria-label="Filter personal leave requests by leave type"
                    value={myReqTypeId}
                    onChange={(e) => {
                      setMyReqTypeId(e.target.value);
                      setMyReqPage(1);
                    }}
                    className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
                  >
                    <option value="">All Types</option>
                    {applyLeaveTypes.map((lt) => (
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
                  aria-label="Filter personal leave requests by year"
                  value={myReqYear}
                  onChange={(e) => {
                    setMyReqYear(e.target.value ? Number(e.target.value) : "");
                    setMyReqPage(1);
                  }}
                  className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
                >
                  <option value="">All Years</option>
                  {[currentYear + 1, currentYear, currentYear - 1].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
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
                  Unable to load your leave requests: {getErrorMessage(myReqsError)}
                </span>
                <Button size="sm" variant="outline" onClick={() => refetchMyReqs()}>
                  Retry
                </Button>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 border-b border-border uppercase text-muted-foreground">
                      <tr>
                        <th className="py-2.5 px-4 text-left w-[180px]">Leave Type</th>
                        <th className="py-2.5 px-4 text-left w-[190px]">Dates &amp; Duration</th>
                        <th className="py-2.5 px-4 text-left">Reason</th>
                        <th className="py-2.5 px-4 text-left w-[130px]">Status</th>
                        <th className="py-2.5 px-4 text-right w-[160px]">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {loadingMyReqs ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-muted-foreground">
                            Loading your leave requests...
                          </td>
                        </tr>
                      ) : myRequests.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-muted-foreground">
                            No personal leave requests match the selected filters.
                          </td>
                        </tr>
                      ) : (
                        myRequests.map((req) => {
                          const st = req.status as LeaveRequestStatusValue;
                          const isCrossYear = (req.yearBreakdown?.length ?? 0) > 1;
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
                                  {req.startDate} &rarr; {req.endDate} ({req.totalDays}d)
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
                                <p className="line-clamp-2" title={req.reason}>
                                  {req.reason}
                                </p>
                              </td>
                              <td className="py-2 px-4">
                                <Badge variant={LEAVE_STATUS_BADGE_VARIANTS[st] || "secondary"}>
                                  {LEAVE_REQUEST_STATUS_LABELS[st] || req.status}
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
                      Page {myReqsMeta.page} of {myReqsMeta.totalPages} ({myReqsMeta.total} total)
                    </span>
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={myReqPage <= 1}
                        onClick={() => setMyReqPage((p) => Math.max(1, p - 1))}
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

      {tab === "balances" && (
        <div className="space-y-4">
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

          {canViewMyBal && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold">
                My Leave Balances ({selectedYear})
              </h2>
              {loadingMyBalances ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground py-4">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading leave balances...
                </div>
              ) : isMyBalancesError ? (
                <Card className="p-4 border-destructive/40 bg-destructive/5 flex items-center justify-between text-xs text-destructive">
                  <span>
                    Failed to load leave balances: {getErrorMessage(myBalancesError)}
                  </span>
                  <Button size="sm" variant="outline" onClick={() => refetchMyBal()}>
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
                    const leaveTypeName = resolveBalanceLeaveTypeName(b.leaveTypeId);
                    return (
                      <Card key={b.id} className="p-4 border-border space-y-2">
                        <div className="font-bold text-sm">{leaveTypeName}</div>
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
                          {b.creditedDays > 0 && <span>Credited: +{b.creditedDays}</span>}
                          {b.debitedDays > 0 && <span>Debited: -{b.debitedDays}</span>}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {canViewMyTransactions && (
            <Card className="border-border overflow-hidden">
              <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <CardTitle className="text-sm font-bold flex items-center gap-1.5">
                    <History className="h-4 w-4 text-primary" />
                    My Leave Balance Transactions ({myTxMeta.total})
                  </CardTitle>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Audit ledger of allocations, reservations, debits, cancellations, carry-forwards, and Comp-Off credits for {selectedYear}.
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
                      Unable to load leave transactions: {getErrorMessage(myTxError)}
                    </span>
                    <Button size="sm" variant="outline" onClick={() => refetchMyTx()}>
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
                            <th className="py-2.5 px-4 text-left w-[160px]">Leave Type</th>
                            <th className="py-2.5 px-4 text-left w-[140px]">Activity</th>
                            <th className="py-2.5 px-4 text-left w-[90px]">Change</th>
                            <th className="py-2.5 px-4 text-left w-[140px]">Balance</th>
                            <th className="py-2.5 px-4 text-left">Remarks</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {loadingMyTx ? (
                            <tr>
                              <td colSpan={6} className="py-8 text-center text-muted-foreground">
                                <Loader2 className="h-4 w-4 animate-spin inline mr-2" /> Loading transaction history...
                              </td>
                            </tr>
                          ) : myTransactions.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-6 text-center text-muted-foreground">
                                No leave transactions recorded for {selectedYear}.
                              </td>
                            </tr>
                          ) : (
                            myTransactions.map((tx, idx) => {
                              const lt = applyTypeMap[tx.leaveTypeId];
                              const txKey = tx.transactionType as LeaveTransactionTypeValue;
                              return (
                                <tr
                                  key={tx.id || `${tx.leaveTypeId}-${idx}`}
                                  className="hover:bg-muted/20"
                                >
                                  <td className="py-2 px-4 font-mono text-muted-foreground whitespace-nowrap">
                                    {tx.createdAt
                                      ? new Date(tx.createdAt).toLocaleDateString("en-US", {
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
                                      {LEAVE_TRANSACTION_TYPE_LABELS[txKey] || tx.transactionType}
                                    </Badge>
                                  </td>
                                  <td className="py-2 px-4 font-mono font-semibold">
                                    <span
                                      className={
                                        tx.days >= 0 ? "text-emerald-600" : "text-rose-600"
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
                                    <span className="line-clamp-2" title={tx.remarks || undefined}>
                                      {tx.remarks || "—"}
                                    </span>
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
                          Page {myTxMeta.page} of {myTxMeta.totalPages} ({myTxMeta.total} total)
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
        </div>
      )}

      {tab === "my-compoff" && canShowMyCompOffTab && (
        <EmployeeCompOffSection
          canClaim={canClaimCompOff}
          canViewOwn={canViewMyCompOff}
          canViewDetail={hasPermission(PERMISSIONS.COMP_OFF_VIEW_OWN)}
          canViewLeaveBalances={canViewMyBal}
          canViewLeaveTypes={false}
          canApplyLeave={canApply}
          preloadedLeaveTypes={applyLeaveTypes}
          canViewRedeemedLeave={canViewMyReqs}
        />
      )}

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
              <Button size="sm" variant="outline" onClick={() => refetchCalendar()}>
                Retry
              </Button>
            </Card>
          ) : (
            <Card className="p-4 border-border">
              <h2 className="text-sm font-bold mb-2">Calendar Window Entries</h2>
              {loadingCalendar || !calendarData ? (
                <p className="text-xs text-muted-foreground flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading calendar...
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <h3 className="font-semibold mb-2">My Scheduled Leaves</h3>
                    <div className="space-y-1.5">
                      {(calendarData.leaves || []).length === 0 ? (
                        <p className="text-muted-foreground">No leaves in this window.</p>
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
                                  {l.leaveTypeSnapshot?.name || "My Leave"} (
                                  {l.leaveTypeSnapshot?.code || l.code || ""})
                                </div>
                                <div className="font-mono text-muted-foreground">
                                  {l.startDate} &rarr; {l.endDate}
                                  {typeof l.totalDays === "number" ? ` (${l.totalDays}d)` : ""}
                                </div>
                              </div>
                              {l.status && (
                                <Badge
                                  variant={LEAVE_STATUS_BADGE_VARIANTS[st] || "secondary"}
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
                    <h3 className="font-semibold mb-2">Holidays</h3>
                    <div className="space-y-1.5">
                      {(calendarData.holidays || []).length === 0 ? (
                        <p className="text-muted-foreground">No holidays in this window.</p>
                      ) : (
                        (calendarData.holidays || []).map((h, idx) => (
                          <div
                            key={h.id || h._id || idx}
                            className="p-2.5 rounded border border-border flex items-center justify-between gap-2"
                          >
                            <div>
                              <span className="font-medium">{h.name}</span>
                              {h.type && (
                                <Badge variant="outline" className="ml-2 text-[10px]">
                                  {h.type}
                                </Badge>
                              )}
                            </div>
                            <span className="font-mono text-muted-foreground">{h.date}</span>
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
        employmentStatus={(linkedProfile ?? employeeProfile)?.employmentStatus}
        isLoadingTypes={isLoadingMyApplicableTypes}
        isTypesError={isMyApplicableTypesError}
        typesError={myApplicableTypesError}
        onRetryTypes={() => {
          if (canLoadMyApplicableTypes) {
            void refetchMyApplicableTypes();
          }
        }}
        onClose={() => setApplyOpen(false)}
      />

      <LeaveRequestDetailModal
        isOpen={Boolean(detailRequest)}
        request={detailRequest}
        canFetchDetail={canViewMyReqs}
        canCancel={
          canCancelOwn &&
          (!detailRequest ||
            !(linkedProfile?.id || employeeProfile?.id) ||
            detailRequest.employeeId === (linkedProfile?.id || employeeProfile?.id))
        }
        onRequestCancel={(req) => setCancelTarget(req)}
        onClose={() => setDetailRequest(null)}
      />

      <CancelLeaveModal
        isOpen={Boolean(cancelTarget)}
        request={cancelTarget}
        onClose={() => setCancelTarget(null)}
      />
    </div>
  );
}
