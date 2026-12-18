"use client";

import * as React from "react";
import Link from "next/link";
import {
  Clock,
  LogIn,
  LogOut,
  Coffee,
  CalendarDays,
  Palmtree,
  ShieldAlert,
  ArrowUpRight,
  Sparkles,
  Wallet,
  Receipt,
  FileText,
  UserCheck,
  AlertCircle,
  RefreshCw,
  Loader2,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  resolveCheckInLocationPayload,
  resolveCheckOutLocationPayload,
} from "@/features/hr/attendance/geolocation";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { useMyProfileEligibility } from "@/hooks/useHrmsEligibility";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import {
  employeeDashboardKeys,
  getEmployeeDashboard,
} from "@/features/dashboard/dashboardService";
import {
  checkIn,
  checkOut,
  endBreak,
  invalidateAttendanceQueries,
  startBreak,
} from "@/features/hr/attendance/attendanceService";
import type { WorkMode } from "@/features/hr/attendance/types";
import {
  getMyLeaveBalances,
  getMyLeaveRequests,
  invalidateLeaveEssQueries,
  listHolidays,
  listLeaveTypes,
} from "@/features/hr/leaves/leavesService";
import type {
  HolidayItem,
  LeaveBalanceItem,
  LeaveRequestItem,
  LeaveTypeItem,
} from "@/features/hr/leaves/types";
import { CancelLeaveModal } from "@/features/hr/leaves/components/CancelLeaveModal";
import {
  LEAVE_STATUS_BADGE_VARIANTS,
  LeaveRequestDetailModal,
} from "@/features/hr/leaves/components/LeaveRequestDetailModal";
import {
  LEAVE_REQUEST_STATUS_LABELS,
  type LeaveRequestStatusValue,
} from "@/schemas/leave.schema";

function formatDashboardCurrency(
  amount: number | null | undefined,
  currency = "INR",
): string {
  if (typeof amount !== "number" || !Number.isFinite(amount)) {
    return "—";
  }
  const normalizedCurrency = (currency || "INR").toUpperCase();
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: normalizedCurrency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${normalizedCurrency} ${amount.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
}

const ONBOARDING_SECTION_LABELS: Record<string, string> = {
  profile: "Personal Profile",
  bank_details: "Bank Details",
  documents: "Identity Documents",
};

export function EmployeeSelfServiceCockpit() {
  const {
    user,
    permissions,
    isSuperAdmin,
    hasPermission,
    hasAnyPermission,
  } = useAuth();
  const {
    canViewMyProfile: hasProfile,
    isCheckingProfile,
    linkedProfile,
  } = useMyProfileEligibility();
  const queryClient = useQueryClient();
  const punchLockRef = React.useRef(false);

  const canPunch = hasAnyPermission("attendance.view", "attendance.create");
  const canViewMyBal = hasPermission("leave_balances.view_own");
  const canViewMyReqs = hasPermission("leave_requests.view_own");
  const canViewTypes = hasPermission("leave_types.view");
  const canViewHolidays = hasPermission("holidays.view");
  const canCancelOwn = hasPermission(PERMISSIONS.LEAVE_REQUESTS_CANCEL_OWN);
  const canClaimCompOff = hasPermission("comp_off.claim");
  const canViewMyCompOff = hasPermission("comp_off.view_own");
  const canViewExpenses = hasPermission(PERMISSIONS.EXPENSES_VIEW_OWN);
  const canViewPayslips = hasAnyPermission(
    PERMISSIONS.PAYSLIPS_VIEW_OWN,
    PERMISSIONS.PAYROLL_HISTORY_VIEW_OWN,
  );

  const canQueryEmployeeDashboard = Boolean(
    !isSuperAdmin &&
      user?.id &&
      (permissions as string[]).length > 0 &&
      hasProfile,
  );

  const dashboardQuery = useQuery({
    queryKey: employeeDashboardKeys.detail(user?.id),
    queryFn: ({ signal }) => getEmployeeDashboard({ signal }),
    enabled: canQueryEmployeeDashboard,
    retry: false,
  });

  const dashboard = dashboardQuery.data ?? null;

  const approvedWorkMode = dashboardQuery.data?.attendance?.approvedWorkMode ?? null;
  const isRemoteAllowed =
    dashboardQuery.data?.attendance?.isRemoteAllowed ??
    linkedProfile?.isRemoteAllowed ??
    false;
  const [workMode, setWorkMode] = React.useState<WorkMode>("OFFICE");
  const prevApprovedWorkModeRef = React.useRef<WorkMode | null | undefined>(
    undefined,
  );
  React.useEffect(() => {
    const prev = prevApprovedWorkModeRef.current;
    prevApprovedWorkModeRef.current = approvedWorkMode;
    if (
      (approvedWorkMode === "WORK_FROM_HOME" ||
        approvedWorkMode === "ON_DUTY") &&
      prev !== approvedWorkMode
    ) {
      setWorkMode(approvedWorkMode);
    } else if (!approvedWorkMode) {
      setWorkMode((curr) => (curr !== "OFFICE" ? "OFFICE" : curr));
    }
  }, [approvedWorkMode]);
  const [detailLeaveRequest, setDetailLeaveRequest] =
    React.useState<LeaveRequestItem | null>(null);
  const [cancelLeaveTarget, setCancelLeaveTarget] =
    React.useState<LeaveRequestItem | null>(null);
  const [fallbackBalances, setFallbackBalances] = React.useState<
    LeaveBalanceItem[]
  >([]);
  const [myRequests, setMyRequests] = React.useState<LeaveRequestItem[]>([]);
  const [leaveTypes, setLeaveTypes] = React.useState<LeaveTypeItem[]>([]);
  const [holidays, setHolidays] = React.useState<HolidayItem[]>([]);
  const [isLoadingExtras, setIsLoadingExtras] = React.useState(false);
  const [fallbackBalancesError, setFallbackBalancesError] = React.useState<
    string | null
  >(null);
  const [leaveRequestsError, setLeaveRequestsError] = React.useState<
    string | null
  >(null);
  const [holidaysError, setHolidaysError] = React.useState<string | null>(null);
  const extrasSeqRef = React.useRef(0);
  const [busy, setBusy] = React.useState(false);

  const loadData = React.useCallback(async () => {
    const reqId = ++extrasSeqRef.current;

    if (!user?.id || (permissions as string[]).length === 0) {
      setFallbackBalances([]);
      setMyRequests([]);
      setLeaveTypes([]);
      setHolidays([]);
      setFallbackBalancesError(null);
      setLeaveRequestsError(null);
      setHolidaysError(null);
      setIsLoadingExtras(false);
      return;
    }

    const year = new Date().getFullYear();
    const shouldFetchBalanceFallback =
      canViewMyBal && !canQueryEmployeeDashboard;
    setIsLoadingExtras(true);
    const [balRes, reqRes, typeRes, holRes] =
      await Promise.allSettled([
        shouldFetchBalanceFallback
          ? getMyLeaveBalances(year)
          : Promise.resolve(null),
        canViewMyReqs
          ? getMyLeaveRequests({ limit: 5 })
          : Promise.resolve(null),
        canViewTypes
          ? listLeaveTypes({ limit: 50 })
          : Promise.resolve(null),
        canViewHolidays && !isCheckingProfile
          ? listHolidays({
              year,
              limit: 10,
              isActive: true,
              ...(linkedProfile?.branch?.id
                ? { branchId: linkedProfile.branch.id }
                : hasProfile
                  ? { branchId: "company" }
                  : {}),
            })
          : Promise.resolve(null),
      ]);

    if (extrasSeqRef.current !== reqId) return;

    if (balRes.status === "fulfilled") {
      setFallbackBalancesError(null);
      if (balRes.value) setFallbackBalances(balRes.value);
    } else if (shouldFetchBalanceFallback) {
      setFallbackBalancesError(
        getErrorMessage(balRes.reason, "Unable to load leave balances."),
      );
    }

    if (reqRes.status === "fulfilled") {
      setLeaveRequestsError(null);
      if (reqRes.value) setMyRequests(reqRes.value.data);
    } else if (canViewMyReqs) {
      setLeaveRequestsError(
        getErrorMessage(reqRes.reason, "Unable to load recent leave requests."),
      );
    }

    if (typeRes.status === "fulfilled" && typeRes.value) {
      setLeaveTypes(typeRes.value.data);
    }

    if (holRes.status === "fulfilled") {
      setHolidaysError(null);
      if (holRes.value) setHolidays(holRes.value.data);
    } else if (canViewHolidays) {
      setHolidaysError(
        getErrorMessage(holRes.reason, "Unable to load company holidays."),
      );
    }

    setIsLoadingExtras(false);
  }, [
    user?.id,
    permissions,
    canQueryEmployeeDashboard,
    canViewMyBal,
    canViewMyReqs,
    canViewTypes,
    canViewHolidays,
    isCheckingProfile,
    hasProfile,
    linkedProfile?.branch?.id,
  ]);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  // Zero-Role / Pending Onboarding User View
  if ((permissions as string[]).length === 0) {
    return (
      <Card className="border-amber-500/30 bg-amber-500/5 p-6 max-w-2xl mx-auto">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-amber-500/15 text-amber-600 shrink-0">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-2">
            <h2 className="text-base font-bold text-foreground">
              Account Active — Pending RBAC Role Assignment
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              You are signed in as <strong>{user?.email}</strong>, but no active
              RBAC role or module permission is currently assigned to your
              account.
            </p>
            <p className="text-xs text-muted-foreground">
              Please contact your <strong>Super Admin</strong> to assign your
              role (Employee, Manager, HR Manager, or Sales Executive).
            </p>
          </div>
        </div>
      </Card>
    );
  }

  const typeMap = Object.fromEntries(leaveTypes.map((t) => [t.id, t]));
  const dashAtt = dashboard?.attendance ?? null;
  const isCheckedIn = Boolean(dashAtt?.isCheckedIn);
  const isOnBreak = Boolean(dashAtt?.isOnBreak);
  const hasTodayPunch = Boolean(dashAtt?.checkInTime || dashAtt?.status);

  const handlePunch = async (
    action: "in" | "out" | "break-start" | "break-end",
  ) => {
    if (punchLockRef.current || busy) return;
    punchLockRef.current = true;
    setBusy(true);
    try {
      const verificationMode = dashAtt?.officeVerificationMode;
      if (action === "in") {
        const location = await resolveCheckInLocationPayload(
          verificationMode,
          workMode,
        );
        await checkIn({
          workMode,
          ...(location ? { location } : {}),
        });
        toast.success("Attendance updated");
      } else if (action === "out") {
        const activeWorkMode = (dashAtt?.workMode ?? "OFFICE") as WorkMode;
        const { location, warningMessage } =
          await resolveCheckOutLocationPayload(
            verificationMode,
            activeWorkMode,
          );
        await checkOut(location ? { location } : {});
        if (warningMessage) {
          toast.warning("Checked out (Verification Pending Review)", {
            description: warningMessage,
          });
        } else {
          toast.success("Attendance updated");
        }
      } else if (action === "break-start") {
        await startBreak({ type: "LUNCH" });
        toast.success("Attendance updated");
      } else {
        await endBreak();
        toast.success("Attendance updated");
      }
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: employeeDashboardKeys.detail(user?.id),
        }),
        invalidateAttendanceQueries(queryClient),
      ]);
    } catch (err: unknown) {
      toast.error("Action failed", { description: getErrorMessage(err) });
    } finally {
      punchLockRef.current = false;
      setBusy(false);
    }
  };

  const dashLeave = dashboard?.leave ?? null;
  const normalizedLeaveBalances = dashLeave
    ? dashLeave.balances.map((b) => ({
        id: b.leaveTypeId,
        name: b.leaveTypeName,
        code: typeMap[b.leaveTypeId]?.code ?? "LT",
        available: b.available,
        allocated: b.allocated,
        used: b.used,
        pending: b.pending,
        carriedForward: b.carriedForward ?? 0,
      }))
    : fallbackBalances.map((b) => {
        const lt = typeMap[b.leaveTypeId];
        return {
          id: b.id,
          name: lt?.name || "Leave",
          code: lt?.code || "LT",
          available: b.availableBalance,
          allocated: b.allocatedDays,
          used: b.usedDays,
          pending: b.pendingDays,
          carriedForward: b.carriedForwardDays,
        };
      });

  return (
    <div className="space-y-4">
      {/* Onboarding & Profile Completion Summary */}
      {dashboard?.onboarding &&
        dashboard.onboarding.incompleteSections.length > 0 && (
          <Card className="border-amber-500/30 bg-amber-500/5">
            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-amber-500/15 text-amber-600 shrink-0">
                  <UserCheck className="h-4 w-4" />
                </div>
                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-foreground">
                      Complete Your Onboarding Profile
                    </span>
                    <Badge variant="outline" className="capitalize">
                      {dashboard.onboarding.onboardingStatus.replace("_", " ")}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">
                    Pending sections:{" "}
                    {dashboard.onboarding.incompleteSections
                      .map((s) => ONBOARDING_SECTION_LABELS[s] ?? s)
                      .join(", ")}
                  </p>
                </div>
              </div>
              <Button asChild size="sm" variant="outline" className="shrink-0 text-xs">
                <Link href="/profile">
                  Update Profile <ArrowUpRight className="h-3.5 w-3.5 ml-1" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        )}

      {/* Daily Attendance Self-Punch */}
      {canPunch && (
        <Card className="border-border">
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Clock className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="text-sm font-semibold text-foreground">
                    Daily Attendance
                  </span>
                  <Badge
                    variant={
                      isOnBreak
                        ? "warning"
                        : isCheckedIn
                          ? "success"
                          : "secondary"
                    }
                    className="text-[11px]"
                  >
                    {isOnBreak
                      ? "On Break"
                      : isCheckedIn
                        ? "Checked In"
                        : dashAtt?.checkOutTime
                          ? "Checked Out"
                          : "Not Punched In"}
                  </Badge>
                  {approvedWorkMode === "WORK_FROM_HOME" && (
                    <Badge variant="info" className="text-[10px]">WFH Approved</Badge>
                  )}
                  {approvedWorkMode === "ON_DUTY" && (
                    <Badge variant="info" className="text-[10px]">On Duty Approved</Badge>
                  )}
                </div>
                {hasTodayPunch && dashAtt ? (
                  <p className="text-xs text-muted-foreground">
                    Check-in:{" "}
                    <span className="font-medium text-foreground">
                      {dashAtt.checkInTime
                        ? new Date(dashAtt.checkInTime).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "—"}
                    </span>
                    {dashAtt.status && (
                      <>
                        {" · "}
                        <span className="font-medium text-foreground">{dashAtt.status}</span>
                      </>
                    )}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {dashboardQuery.isLoading && !dashAtt
                      ? "Loading attendance status…"
                      : isRemoteAllowed && !approvedWorkMode
                        ? "Remote attendance enabled. Submit an approved WFH / On Duty request for today to check in remotely."
                        : "Use Check In to record today's shift."}
                  </p>
                )}
              </div>

              {hasPermission("attendance.create") && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!isCheckedIn && !dashAtt?.checkOutTime && (
                    <>
                      <select
                        aria-label="Work mode"
                        value={
                          workMode === "OFFICE" || workMode === approvedWorkMode
                            ? workMode
                            : "OFFICE"
                        }
                        disabled={busy}
                        onChange={(e) => setWorkMode(e.target.value as WorkMode)}
                        className="h-8 px-2 rounded-md border border-input bg-background text-xs"
                      >
                        <option value="OFFICE">Office</option>
                        {approvedWorkMode === "WORK_FROM_HOME" && (
                          <option value="WORK_FROM_HOME">WFH (Approved)</option>
                        )}
                        {approvedWorkMode === "ON_DUTY" && (
                          <option value="ON_DUTY">On Duty (Approved)</option>
                        )}
                      </select>
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => handlePunch("in")}
                        className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        <LogIn className="h-3.5 w-3.5" /> Check In
                      </Button>
                    </>
                  )}
                  {isCheckedIn && !isOnBreak && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => handlePunch("break-start")}
                        className="gap-1.5"
                      >
                        <Coffee className="h-3.5 w-3.5" /> Start Break
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={busy}
                        onClick={() => handlePunch("out")}
                        className="gap-1.5"
                      >
                        <LogOut className="h-3.5 w-3.5" /> Check Out
                      </Button>
                    </>
                  )}
                  {isCheckedIn && isOnBreak && (
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => handlePunch("break-end")}
                      className="gap-1.5 bg-amber-600 text-white"
                    >
                      <Coffee className="h-3.5 w-3.5" /> End Break
                    </Button>
                  )}
                  <Button asChild size="sm" variant="outline" className="text-xs">
                    <Link href="/attendance">
                      Logs <ArrowUpRight className="h-3 w-3 ml-1" />
                    </Link>
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* ESS Compensation, Expenses & Payslip Overview (from GET /dashboard/employee) */}
      {(canQueryEmployeeDashboard || isCheckingProfile) && (
        <div className="space-y-3">
          {dashboardQuery.isError ? (
            <Card className="border-amber-500/30 bg-amber-500/5 p-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs">
                  <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-foreground">
                      Unable to load your self-service summary
                    </p>
                    <p className="text-muted-foreground">
                      {getErrorMessage(dashboardQuery.error)}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => dashboardQuery.refetch()}
                  className="shrink-0 gap-1.5 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry
                </Button>
              </div>
            </Card>
          ) : (dashboardQuery.isLoading || isCheckingProfile) && !dashboard ? (
            <Card className="p-4 text-xs text-muted-foreground flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Loading your salary, expense, and payslip summaries...
            </Card>
          ) : (
            dashboard && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* My Salary Card */}
                <Card className="border-border flex flex-col">
                  <CardHeader className="pb-2 pt-4 px-4">
                    <CardTitle className="text-xs font-semibold text-muted-foreground flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Wallet className="h-3.5 w-3.5 text-emerald-600" />
                        My Salary
                      </span>
                      <Link
                        href="/salary"
                        className="text-xs font-semibold text-primary hover:underline flex items-center gap-0.5"
                      >
                        Details <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 flex-1 flex flex-col justify-end">
                    {dashboard.salary === null ? (
                      <p className="text-xs text-muted-foreground">
                        No active salary structure assigned yet.
                      </p>
                    ) : (
                      <>
                        <div className="flex items-end justify-between gap-2 mt-1">
                          <span className="text-xl font-bold text-foreground leading-tight">
                            {formatDashboardCurrency(
                              dashboard.salary.monthlyNetSalary ??
                                dashboard.salary.salaryAmount,
                            )}
                          </span>
                          <Badge variant="outline" className="text-[10px] capitalize shrink-0 mb-0.5">
                            {dashboard.salary.status.toLowerCase()}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-1.5">
                          Gross:{" "}
                          {formatDashboardCurrency(
                            dashboard.salary.monthlyGrossSalary,
                          )}{" "}
                          · CTC:{" "}
                          {formatDashboardCurrency(
                            dashboard.salary.monthlyTotalCtc,
                          )}
                        </p>
                      </>
                    )}
                  </CardContent>
                </Card>

                {/* My Expenses Card */}
                <Card className="border-border flex flex-col">
                  <CardHeader className="pb-2 pt-4 px-4">
                    <CardTitle className="text-xs font-semibold text-muted-foreground flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Receipt className="h-3.5 w-3.5 text-indigo-600" />
                        My Expenses
                      </span>
                      {canViewExpenses && (
                        <Link
                          href="/expenses"
                          className="text-xs font-semibold text-primary hover:underline flex items-center gap-0.5"
                        >
                          View All <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 flex-1 flex flex-col justify-end">
                    {!canViewExpenses || dashboard.expenses === null ? (
                      <p className="text-xs text-muted-foreground">
                        Expense summary unavailable for your current access.
                      </p>
                    ) : (
                      <>
                        <div className="flex items-end justify-between gap-2 mt-1">
                          <span className="text-xl font-bold text-foreground leading-tight">
                            {dashboard.expenses.pendingCount}{" "}
                            <span className="text-sm font-semibold">Pending</span>
                          </span>
                          <span className="text-sm font-semibold text-amber-600 shrink-0 mb-0.5">
                            {formatDashboardCurrency(
                              dashboard.expenses.totalPendingAmount,
                            )}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-1.5">
                          Approved: {dashboard.expenses.approvedCount} · Reimbursed:{" "}
                          {dashboard.expenses.reimbursedCount} · Total:{" "}
                          {dashboard.expenses.totalCount}
                        </p>
                      </>
                    )}
                  </CardContent>
                </Card>

                {/* Latest Payslip Card */}
                <Card className="border-border flex flex-col">
                  <CardHeader className="pb-2 pt-4 px-4">
                    <CardTitle className="text-xs font-semibold text-muted-foreground flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 text-sky-600" />
                        Latest Payslip
                      </span>
                      {canViewPayslips && (
                        <Link
                          href="/payslips"
                          className="text-xs font-semibold text-primary hover:underline flex items-center gap-0.5"
                        >
                          Payslips <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 flex-1 flex flex-col justify-end">
                    {!canViewPayslips ? (
                      <p className="text-xs text-muted-foreground">
                        Payslip summary unavailable for your current access.
                      </p>
                    ) : dashboard.payroll === null ? (
                      <p className="text-xs text-muted-foreground">
                        No finalized payslip generated yet.
                      </p>
                    ) : (
                      <>
                        <div className="flex items-end justify-between gap-2 mt-1">
                          <span className="text-xl font-bold text-foreground leading-tight">
                            {formatDashboardCurrency(
                              dashboard.payroll.netSalary,
                              dashboard.payroll.currency,
                            )}
                          </span>
                          <Badge variant="success" className="text-[10px] shrink-0 mb-0.5">
                            {dashboard.payroll.periodName}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-1.5">
                          Generated{" "}
                          {new Date(
                            dashboard.payroll.generatedAt,
                          ).toLocaleDateString()}
                        </p>
                      </>
                    )}
                  </CardContent>
                </Card>
              </div>
            )
          )}
        </div>
      )}

      {/* Leave Balances Grid */}
      {canViewMyBal && (
        <div className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-sm font-semibold flex items-center gap-1.5 text-foreground">
              <CalendarDays className="h-4 w-4 text-primary" /> Leave Balances
              {dashLeave && dashLeave.totalAvailableDays > 0 && (
                <Badge variant="outline" className="text-[10px] ml-1 font-normal">
                  {dashLeave.totalAvailableDays}d available
                  {dashLeave.totalPendingDays > 0
                    ? ` · ${dashLeave.totalPendingDays}d pending`
                    : ""}
                </Badge>
              )}
            </h2>
            <Link
              href="/leaves"
              className="text-xs font-medium text-primary hover:underline flex items-center gap-1"
            >
              Apply / Manage Leaves <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
          {canQueryEmployeeDashboard && dashboardQuery.isError && normalizedLeaveBalances.length === 0 ? (
            <Card className="p-4 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-3 text-xs">
              <span className="text-destructive">
                Unable to load leave balances: {getErrorMessage(dashboardQuery.error)}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void dashboardQuery.refetch()}
                className="h-7 px-2.5 text-xs shrink-0"
              >
                Retry
              </Button>
            </Card>
          ) : !canQueryEmployeeDashboard && fallbackBalancesError && normalizedLeaveBalances.length === 0 ? (
            <Card className="p-4 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-3 text-xs">
              <span className="text-destructive">{fallbackBalancesError}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void loadData()}
                className="h-7 px-2.5 text-xs shrink-0"
              >
                Retry
              </Button>
            </Card>
          ) : normalizedLeaveBalances.length === 0 ? (
            <Card className="p-4 text-xs text-muted-foreground">
              {(canQueryEmployeeDashboard ? dashboardQuery.isLoading : isLoadingExtras)
                ? "Loading leave balances…"
                : "No leave balances allocated yet."}
            </Card>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {normalizedLeaveBalances.map((b) => (
                <Card key={b.id} className="p-4 border-border">
                  <div className="flex items-start justify-between gap-1 mb-2">
                    <span className="text-xs font-medium text-foreground leading-snug">{b.name}</span>
                    <Badge variant="outline" className="text-[10px] shrink-0 font-normal">
                      {b.code}
                    </Badge>
                  </div>
                  <p className="text-2xl font-bold text-primary leading-none">
                    {b.available}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1.5">
                    of {b.allocated} allocated · {b.used} used
                    {b.carriedForward > 0
                      ? ` · ${b.carriedForward} carried forward`
                      : ""}
                    {b.pending > 0 ? ` · ${b.pending} pending` : ""}
                  </p>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Comp-Off Quick Action */}
      {(canClaimCompOff || canViewMyCompOff) && (
        <Card className="border-border">
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 rounded-lg bg-primary/10 text-primary shrink-0">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">Compensatory Off</p>
                <p className="text-xs text-muted-foreground">
                  Claim Comp-Off for worked weekends, holidays, or eligible overtime.
                </p>
              </div>
            </div>
            <Button asChild size="sm" variant="outline" className="shrink-0 text-xs gap-1.5">
              <Link href="/leaves?tab=my-compoff">
                Manage Comp-Off <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Recent Leave Requests */}
        {canViewMyReqs && (
          <Card className="border-border">
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-sm font-semibold flex items-center justify-between">
                <span>Recent Leave Requests</span>
                <Link
                  href="/leaves"
                  className="text-xs font-medium text-primary hover:underline flex items-center gap-0.5"
                >
                  View All <ArrowUpRight className="h-3 w-3" />
                </Link>
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4 text-xs">
              {leaveRequestsError && myRequests.length === 0 ? (
                <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center justify-between gap-2 text-destructive">
                  <span>{leaveRequestsError}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void loadData()}
                    className="h-7 px-2.5 text-xs shrink-0"
                  >
                    Retry
                  </Button>
                </div>
              ) : isLoadingExtras && myRequests.length === 0 ? (
                <p className="text-muted-foreground py-3">
                  Loading recent leave requests…
                </p>
              ) : myRequests.length === 0 ? (
                <p className="text-muted-foreground py-3">
                  No leave requests submitted.
                </p>
              ) : (
                <div className="divide-y divide-border/60">
                  {myRequests.slice(0, 3).map((r) => {
                    const st = r.status as LeaveRequestStatusValue;
                    return (
                      <div
                        key={r.id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-foreground truncate">
                            {r.leaveTypeSnapshot?.name}
                          </p>
                          <p className="text-muted-foreground font-mono text-[11px] mt-0.5">
                            {r.startDate} → {r.endDate}
                            <span className="font-sans ml-1 text-foreground/70">({r.totalDays}d)</span>
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Badge
                            variant={
                              LEAVE_STATUS_BADGE_VARIANTS[st] ?? "secondary"
                            }
                            className="text-[10px]"
                          >
                            {LEAVE_REQUEST_STATUS_LABELS[st] ?? r.status}
                          </Badge>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-6 px-2 text-[11px]"
                            onClick={() => setDetailLeaveRequest(r)}
                          >
                            Details
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Holidays */}
        {canViewHolidays && (
          <Card className="border-border">
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-sm font-semibold flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Palmtree className="h-4 w-4 text-rose-500" /> Company
                  Holidays
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4 text-xs">
              {holidaysError && holidays.length === 0 ? (
                <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center justify-between gap-2 text-destructive">
                  <span>{holidaysError}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void loadData()}
                    className="h-7 px-2.5 text-xs shrink-0"
                  >
                    Retry
                  </Button>
                </div>
              ) : isLoadingExtras && holidays.length === 0 ? (
                <p className="text-muted-foreground py-3">
                  Loading company holidays…
                </p>
              ) : holidays.length === 0 ? (
                <p className="text-muted-foreground py-3">
                  No holidays declared for this year.
                </p>
              ) : (
                <div className="divide-y divide-border/60">
                  {holidays.slice(0, 5).map((h) => (
                    <div
                      key={h.id}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <span className="font-medium text-foreground">{h.name}</span>
                      <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                        {h.date}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <LeaveRequestDetailModal
        isOpen={Boolean(detailLeaveRequest)}
        request={detailLeaveRequest}
        canFetchDetail={canViewMyReqs}
        canCancel={
          canCancelOwn &&
          (!detailLeaveRequest ||
            !linkedProfile?.id ||
            detailLeaveRequest.employeeId === linkedProfile.id)
        }
        onRequestCancel={(req) => setCancelLeaveTarget(req)}
        onClose={() => setDetailLeaveRequest(null)}
      />

      <CancelLeaveModal
        isOpen={Boolean(cancelLeaveTarget)}
        request={cancelLeaveTarget}
        onClose={() => setCancelLeaveTarget(null)}
        onSuccess={() => {
          void Promise.all([
            loadData(),
            invalidateLeaveEssQueries(queryClient),
            queryClient.invalidateQueries({
              queryKey: employeeDashboardKeys.detail(user?.id),
            }),
          ]);
        }}
      />
    </div>
  );
}
