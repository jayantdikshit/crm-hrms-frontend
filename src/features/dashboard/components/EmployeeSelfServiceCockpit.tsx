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
  CheckCircle2,
  XCircle,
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
  approveLeaveRequest,
  getMyLeaveBalances,
  getMyLeaveRequests,
  getPendingLeaveApprovals,
  listHolidays,
  listLeaveTypes,
  rejectLeaveRequest,
} from "@/features/hr/leaves/leavesService";
import type {
  HolidayItem,
  LeaveBalanceItem,
  LeaveRequestItem,
  LeaveTypeItem,
} from "@/features/hr/leaves/types";
import { EmployeeCompOffSection } from "@/features/hr/leaves/components/EmployeeCompOffSection";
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
    roleTitle,
    isSuperAdmin,
    hasPermission,
    hasAnyPermission,
  } = useAuth();
  const { canViewMyProfile: hasProfile, isCheckingProfile } =
    useMyProfileEligibility();
  const queryClient = useQueryClient();
  const punchLockRef = React.useRef(false);

  const canPunch = hasAnyPermission("attendance.view", "attendance.create");
  const canViewMyBal = hasPermission("leave_balances.view_own");
  const canViewMyReqs = hasPermission("leave_requests.view_own");
  const canViewTypes = hasPermission("leave_types.view");
  const canViewHolidays = hasPermission("holidays.view");
  const canViewPending = hasPermission("leave_requests.view_pending_approvals");
  const canApproveLeave = hasPermission("leave_requests.approve");
  const canRejectLeave = hasPermission("leave_requests.reject");
  const canClaimCompOff = hasPermission("comp_off.claim");
  const canViewMyCompOff = hasPermission("comp_off.view_own");
  const canViewDetailCompOff = hasAnyPermission(
    "comp_off.view_own",
    "comp_off.view_team",
    "comp_off.view",
    "leaves.view",
  );
  const canViewExpenses = hasPermission(PERMISSIONS.EXPENSES_VIEW_OWN);
  const canViewPayslips = hasPermission(PERMISSIONS.PAYSLIPS_VIEW_OWN);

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

  const [workMode, setWorkMode] = React.useState<WorkMode>("OFFICE");
  const [detailLeaveRequest, setDetailLeaveRequest] =
    React.useState<LeaveRequestItem | null>(null);
  const [fallbackBalances, setFallbackBalances] = React.useState<
    LeaveBalanceItem[]
  >([]);
  const [myRequests, setMyRequests] = React.useState<LeaveRequestItem[]>([]);
  const [pendingApprovals, setPendingApprovals] = React.useState<
    LeaveRequestItem[]
  >([]);
  const [leaveTypes, setLeaveTypes] = React.useState<LeaveTypeItem[]>([]);
  const [holidays, setHolidays] = React.useState<HolidayItem[]>([]);
  const [busy, setBusy] = React.useState(false);

  const loadData = React.useCallback(async () => {
    if ((permissions as string[]).length === 0) return;

    const year = new Date().getFullYear();
    const shouldFetchBalanceFallback =
      canViewMyBal && !canQueryEmployeeDashboard;
    const [balRes, reqRes, pendRes, typeRes, holRes] =
      await Promise.allSettled([
        shouldFetchBalanceFallback
          ? getMyLeaveBalances(year)
          : Promise.resolve([]),
        canViewMyReqs
          ? getMyLeaveRequests({ limit: 5 })
          : Promise.resolve(null),
        canViewPending
          ? getPendingLeaveApprovals({ limit: 10 })
          : Promise.resolve(null),
        canViewTypes && shouldFetchBalanceFallback
          ? listLeaveTypes({ limit: 50 })
          : Promise.resolve(null),
        canViewHolidays
          ? listHolidays({ year, limit: 10 })
          : Promise.resolve(null),
      ]);

    if (balRes.status === "fulfilled" && balRes.value)
      setFallbackBalances(balRes.value);
    if (reqRes.status === "fulfilled" && reqRes.value)
      setMyRequests(reqRes.value.data);
    if (pendRes.status === "fulfilled" && pendRes.value)
      setPendingApprovals(pendRes.value.data);
    if (typeRes.status === "fulfilled" && typeRes.value)
      setLeaveTypes(typeRes.value.data);
    if (holRes.status === "fulfilled" && holRes.value)
      setHolidays(holRes.value.data);
  }, [
    permissions,
    canQueryEmployeeDashboard,
    canViewMyBal,
    canViewMyReqs,
    canViewPending,
    canViewTypes,
    canViewHolidays,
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
      if (action === "in") await checkIn({ workMode });
      else if (action === "out") await checkOut({});
      else if (action === "break-start") await startBreak({ type: "LUNCH" });
      else await endBreak();
      toast.success("Attendance updated");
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

  const handleApprove = async (id: string) => {
    try {
      await approveLeaveRequest(id, "Approved by Manager");
      toast.success("Leave request approved");
      await Promise.all([
        loadData(),
        queryClient.invalidateQueries({
          queryKey: employeeDashboardKeys.detail(user?.id),
        }),
      ]);
    } catch (err: unknown) {
      toast.error("Failed to approve", { description: getErrorMessage(err) });
    }
  };

  const handleReject = async (id: string) => {
    const reason = prompt("Rejection reason (min 5 characters):");
    if (!reason || reason.trim().length < 5) return;
    try {
      await rejectLeaveRequest(id, reason.trim());
      toast.success("Leave request rejected");
      await Promise.all([
        loadData(),
        queryClient.invalidateQueries({
          queryKey: employeeDashboardKeys.detail(user?.id),
        }),
      ]);
    } catch (err: unknown) {
      toast.error("Failed to reject", { description: getErrorMessage(err) });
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
        carriedForward: 0,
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
    <div className="space-y-6">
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
        <Card className="border-indigo-500/20 bg-gradient-to-r from-indigo-500/5 via-card to-emerald-500/5">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-indigo-600" />
                <span className="text-sm font-bold">
                  My Daily Attendance ({roleTitle})
                </span>
                <Badge
                  variant={
                    isOnBreak
                      ? "warning"
                      : isCheckedIn
                        ? "success"
                        : "secondary"
                  }
                >
                  {isOnBreak
                    ? "On Break"
                    : isCheckedIn
                      ? "Checked In"
                      : dashAtt?.checkOutTime
                        ? "Checked Out"
                        : "Not Punched In"}
                </Badge>
              </div>
              {hasTodayPunch && dashAtt ? (
                <p className="text-xs text-muted-foreground">
                  Check-in:{" "}
                  <strong>
                    {dashAtt.checkInTime
                      ? new Date(dashAtt.checkInTime).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "—"}
                  </strong>{" "}
                  {dashAtt.status && (
                    <>
                      &bull; Status: <strong>{dashAtt.status}</strong>
                    </>
                  )}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {dashboardQuery.isLoading && !dashAtt
                    ? "Loading today's attendance status..."
                    : "Use Check In to record today's shift punch."}
                </p>
              )}
            </div>

            {hasPermission("attendance.create") && (
              <div className="flex flex-wrap items-center gap-2">
                {!isCheckedIn && !dashAtt?.checkOutTime && (
                  <>
                    <select
                      aria-label="Work mode"
                      value={workMode}
                      disabled={busy}
                      onChange={(e) => setWorkMode(e.target.value as WorkMode)}
                      className="h-8 px-2 rounded-md border border-input bg-background text-xs"
                    >
                      <option value="OFFICE">Office</option>
                      <option value="WORK_FROM_HOME">WFH</option>
                      <option value="ON_DUTY">On Duty</option>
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
                  <Link href="/hr/attendance">
                    Logs <ArrowUpRight className="h-3 w-3 ml-1" />
                  </Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Manager Team Approvals Queue */}
      {canViewPending && (
        <Card className="border-amber-500/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-500" />
                Team Pending Leave Approvals
              </span>
              <Link
                href="/hr/leaves"
                className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1"
              >
                Open Leaves Portal <ArrowUpRight className="h-3 w-3" />
              </Link>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {pendingApprovals.length === 0 ? (
              <p className="text-xs text-muted-foreground py-3">
                No pending team leave approvals.
              </p>
            ) : (
              <div className="divide-y divide-border/60 text-xs">
                {pendingApprovals.map((req) => (
                  <div
                    key={req.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-semibold">
                        {req.leaveTypeSnapshot?.name}
                      </span>{" "}
                      &bull;{" "}
                      <span className="font-mono">
                        {req.startDate} &rarr; {req.endDate} ({req.totalDays}d)
                      </span>
                      <p className="text-muted-foreground mt-0.5">
                        {req.reason}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {canApproveLeave && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleApprove(req.id)}
                          className="h-7 px-2 text-emerald-600"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve
                        </Button>
                      )}
                      {canRejectLeave && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleReject(req.id)}
                          className="h-7 px-2 text-rose-600"
                        >
                          <XCircle className="h-3.5 w-3.5 mr-1" /> Reject
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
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
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* My Salary Card */}
                <Card className="border-border">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-bold flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Wallet className="h-4 w-4 text-emerald-600" />
                        My Salary
                      </span>
                      <Link
                        href="/salary"
                        className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1"
                      >
                        Details <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs space-y-1.5">
                    {dashboard.salary === null ? (
                      <p className="text-muted-foreground py-1">
                        No active salary structure assigned yet.
                      </p>
                    ) : (
                      <>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xl font-extrabold text-foreground">
                            {formatDashboardCurrency(
                              dashboard.salary.monthlyNetSalary ??
                                dashboard.salary.salaryAmount,
                            )}
                          </span>
                          <Badge variant="outline" className="text-[10px] capitalize">
                            {dashboard.salary.status.toLowerCase()}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Gross:{" "}
                          {formatDashboardCurrency(
                            dashboard.salary.monthlyGrossSalary,
                          )}{" "}
                          &bull; CTC:{" "}
                          {formatDashboardCurrency(
                            dashboard.salary.monthlyTotalCtc,
                          )}
                        </p>
                      </>
                    )}
                  </CardContent>
                </Card>

                {/* My Expenses Card */}
                <Card className="border-border">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-bold flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Receipt className="h-4 w-4 text-indigo-600" />
                        My Expenses
                      </span>
                      {canViewExpenses && (
                        <Link
                          href="/expenses"
                          className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1"
                        >
                          View All <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs space-y-1.5">
                    {!canViewExpenses || dashboard.expenses === null ? (
                      <p className="text-muted-foreground py-1">
                        Expense summary unavailable for your current access.
                      </p>
                    ) : (
                      <>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xl font-extrabold text-foreground">
                            {dashboard.expenses.pendingCount} Pending
                          </span>
                          <span className="font-semibold text-amber-600">
                            {formatDashboardCurrency(
                              dashboard.expenses.totalPendingAmount,
                            )}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Approved: {dashboard.expenses.approvedCount} &bull;
                          Reimbursed: {dashboard.expenses.reimbursedCount}{" "}
                          &bull; Total: {dashboard.expenses.totalCount}
                        </p>
                      </>
                    )}
                  </CardContent>
                </Card>

                {/* Latest Payslip Card */}
                <Card className="border-border">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-bold flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <FileText className="h-4 w-4 text-sky-600" />
                        Latest Payslip
                      </span>
                      {canViewPayslips && (
                        <Link
                          href="/payslips"
                          className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1"
                        >
                          Payslips <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs space-y-1.5">
                    {!canViewPayslips ? (
                      <p className="text-muted-foreground py-1">
                        Payslip summary unavailable for your current access.
                      </p>
                    ) : dashboard.payroll === null ? (
                      <p className="text-muted-foreground py-1">
                        No finalized payslip generated yet.
                      </p>
                    ) : (
                      <>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xl font-extrabold text-foreground">
                            {formatDashboardCurrency(
                              dashboard.payroll.netSalary,
                              dashboard.payroll.currency,
                            )}
                          </span>
                          <Badge variant="success" className="text-[10px]">
                            {dashboard.payroll.periodName}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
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
            <h2 className="text-sm font-bold flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4 text-indigo-600" /> My Leave
              Balances
              {dashLeave && (
                <Badge variant="outline" className="text-[10px] ml-1">
                  {dashLeave.totalAvailableDays}d Available
                  {dashLeave.totalPendingDays > 0
                    ? ` • ${dashLeave.totalPendingDays}d Pending`
                    : ""}
                </Badge>
              )}
            </h2>
            <Link
              href="/hr/leaves"
              className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1"
            >
              Apply / Manage Leaves <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
          {normalizedLeaveBalances.length === 0 ? (
            <Card className="p-4 text-xs text-muted-foreground">
              {dashboardQuery.isLoading
                ? "Loading leave balances..."
                : "No leave balances allocated yet."}
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {normalizedLeaveBalances.map((b) => (
                <Card key={b.id} className="p-4 border-border">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs">{b.name}</span>
                    <Badge variant="outline" className="text-[10px]">
                      {b.code}
                    </Badge>
                  </div>
                  <p className="text-2xl font-extrabold text-indigo-600 mt-1">
                    {b.available}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Allocated: {b.allocated} &bull; Used: {b.used}
                    {b.pending > 0 ? ` • Pending: ${b.pending}` : ""}
                    {b.carriedForward > 0 ? ` • CF: ${b.carriedForward}` : ""}
                  </p>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Employee Self-Service Comp-Off (Claim & My Claims) */}
      {(canClaimCompOff || canViewMyCompOff) && (
        <EmployeeCompOffSection
          canClaim={canClaimCompOff}
          canViewOwn={canViewMyCompOff}
          canViewDetail={canViewDetailCompOff}
          canViewLeaveBalances={canViewMyBal}
          canViewLeaveTypes={canViewTypes}
          canViewRedeemedLeave={canViewMyReqs}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Recent Leave Requests */}
        {canViewMyReqs && (
          <Card className="border-border">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold flex items-center justify-between">
                <span>My Recent Leave Requests</span>
                <Link
                  href="/hr/leaves"
                  className="text-xs text-indigo-600 hover:underline"
                >
                  View All
                </Link>
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs">
              {myRequests.length === 0 ? (
                <p className="text-muted-foreground py-3">
                  No leave requests submitted.
                </p>
              ) : (
                <div className="divide-y divide-border/60">
                  {myRequests.map((r) => {
                    const st = r.status as LeaveRequestStatusValue;
                    return (
                      <div
                        key={r.id}
                        className="py-2 flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-semibold">
                            {r.leaveTypeSnapshot?.name}
                          </span>
                          <div className="font-mono text-muted-foreground">
                            {r.startDate} &rarr; {r.endDate} ({r.totalDays}d)
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant={
                              LEAVE_STATUS_BADGE_VARIANTS[st] ?? "secondary"
                            }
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
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Palmtree className="h-4 w-4 text-rose-500" /> Company
                  Holidays
                </span>
                <Link
                  href="/hr/holidays"
                  className="text-xs text-indigo-600 hover:underline"
                >
                  Calendar
                </Link>
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs">
              {holidays.length === 0 ? (
                <p className="text-muted-foreground py-3">
                  No holidays declared for this year.
                </p>
              ) : (
                <div className="divide-y divide-border/60">
                  {holidays.slice(0, 5).map((h) => (
                    <div
                      key={h.id}
                      className="py-2 flex items-center justify-between"
                    >
                      <span className="font-medium">{h.name}</span>
                      <span className="font-mono text-muted-foreground">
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
        onClose={() => setDetailLeaveRequest(null)}
      />
    </div>
  );
}
