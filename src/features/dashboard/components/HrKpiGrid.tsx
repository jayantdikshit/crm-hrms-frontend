"use client";

import React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  Briefcase,
  CalendarCheck2,
  CalendarDays,
  Clock,
  DollarSign,
  Receipt,
  RefreshCw,
  UserCheck,
  Users,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { HrDashboardData } from "../types";

interface HrKpiGridProps {
  hrDashboard?: HrDashboardData;
  totalEmployees: number;
  totalDepartments: number;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
}

function formatPendingReimbursements(hrDashboard?: HrDashboardData): string {
  const breakdown =
    hrDashboard?.expenseOverview?.pendingReimbursementsByCurrency;
  if (breakdown && breakdown.length > 0) {
    return breakdown
      .map((entry) => {
        const numeric = Number(entry.amount);
        const formatted = Number.isFinite(numeric)
          ? numeric.toLocaleString("en-IN", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })
          : entry.amount;
        return `${entry.currency} ${formatted}`;
      })
      .join(" • ");
  }

  const fallbackAmount = Number(
    hrDashboard?.expenseOverview?.totalPendingReimbursementAmount ?? "0",
  );
  const currency = hrDashboard?.expenseOverview?.currency ?? "INR";
  const formattedFallback = Number.isFinite(fallbackAmount)
    ? fallbackAmount.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : "0.00";
  return `${currency} ${formattedFallback}`;
}

export function HrKpiGrid({
  hrDashboard,
  totalEmployees,
  totalDepartments,
  isLoading = false,
  isError = false,
  errorMessage,
  onRetry,
}: HrKpiGridProps) {
  const { hasAnyPermission, hasPermission } = useAuth();

  if (isLoading && !hrDashboard) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Card
              key={index}
              className="p-4 bg-card border-border shadow-xs space-y-2.5 animate-pulse"
            >
              <div className="h-3 w-28 bg-muted rounded" />
              <div className="h-7 w-16 bg-muted rounded" />
              <div className="h-3 w-40 bg-muted rounded" />
            </Card>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {Array.from({ length: 2 }).map((_, index) => (
            <Card
              key={index}
              className="p-4 bg-card border-border shadow-xs space-y-2.5 animate-pulse"
            >
              <div className="h-3 w-36 bg-muted rounded" />
              <div className="h-5 w-48 bg-muted rounded" />
              <div className="h-3 w-56 bg-muted rounded" />
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (isError && !hrDashboard) {
    return (
      <Card className="p-4 border-destructive/40 bg-destructive/5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="h-4 w-4 text-destructive mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <div className="space-y-0.5 text-xs">
              <p className="font-semibold text-foreground">
                Unable to load HR Dashboard summary
              </p>
              <p className="text-muted-foreground">
                {errorMessage ||
                  "The aggregated HR metrics request failed. You can retry without leaving the page."}
              </p>
            </div>
          </div>
          {onRetry && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onRetry}
              className="shrink-0 text-xs h-8 gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </Button>
          )}
        </div>
      </Card>
    );
  }

  const empOverview = hrDashboard?.employeeOverview;
  const resolvedTotalEmployees = empOverview?.totalEmployees ?? totalEmployees;
  const activeHeadcount = empOverview?.active ?? 0;
  const probationCount = empOverview?.probation ?? 0;
  const noticePeriodCount = empOverview?.noticePeriod ?? 0;
  const pendingApprovalCount = empOverview?.pendingApproval ?? 0;
  const resignedCount = empOverview?.resigned ?? 0;
  const terminatedCount = empOverview?.terminated ?? 0;

  const att = hrDashboard?.todayAttendance;
  const attendanceDate = att?.attendanceDate;
  const presentCount = att?.present ?? 0;
  const checkedInCount = att?.currentlyCheckedIn ?? 0;
  const onBreakCount = att?.onBreak ?? 0;
  const lateCount = att?.late ?? 0;
  const onLeaveCount = att?.onLeave ?? 0;
  const absentFinalizedCount = att?.absentFinalized ?? 0;
  const notCheckedInCount = att?.notCheckedIn ?? 0;

  const leave = hrDashboard?.leaveOverview;
  const pendingLeavesCount = leave?.pendingApprovals ?? 0;
  const approvedThisMonthCount = leave?.approvedThisMonth ?? 0;
  const rejectedThisMonthCount = leave?.rejectedThisMonth ?? 0;

  const onboarding = hrDashboard?.onboardingOverview;
  const awaitingHrApprovalCount = onboarding?.awaitingHrApproval ?? 0;
  const pendingInviteCount = onboarding?.pendingInvite ?? 0;
  const onboardingInProgressCount = onboarding?.inProgress ?? 0;
  const onboardingCompletedCount = onboarding?.completed ?? 0;

  const payroll = hrDashboard?.payrollOverview ?? null;
  const expense = hrDashboard?.expenseOverview;
  const pendingRegularizationsCount = hrDashboard?.pendingRegularizations ?? 0;
  const approvedExpensesCount = expense?.approved ?? 0;
  const paidExpensesCount = expense?.paid ?? 0;
  const totalPendingExpensesCount =
    (expense?.pendingManagerApprovals ?? 0) +
    (expense?.pendingHrApprovals ?? 0);
  const formattedReimbursements = formatPendingReimbursements(hrDashboard);

  const attendanceBaseHref = attendanceDate
    ? `/hr/attendance?tab=reports&startDate=${attendanceDate}&endDate=${attendanceDate}`
    : "/hr/attendance?tab=reports";
  const attendanceLateHref = attendanceDate
    ? `/hr/attendance?tab=reports&startDate=${attendanceDate}&endDate=${attendanceDate}&isLate=true`
    : "/hr/attendance?tab=reports&isLate=true";
  const attendanceAbsentHref = attendanceDate
    ? `/hr/attendance?tab=reports&startDate=${attendanceDate}&endDate=${attendanceDate}&status=ABSENT`
    : "/hr/attendance?tab=reports&status=ABSENT";

  const canViewEmployees = hasPermission(PERMISSIONS.EMPLOYEES_VIEW);
  const canViewAttendance = hasPermission("attendance.view");
  const canViewPayroll = hasAnyPermission(
    "salary.components.view",
    "salary.structures.view",
    "employee.salaries.view",
    "employee.salaries.assign",
    "payroll.view",
    "payroll.create",
    "payroll.edit",
    "payroll.approve",
    "payroll.calculations.view",
    "payroll.calculations.create",
    "payroll.settings.view",
    "payroll.settings.edit",
    "payroll.reports.view",
    "payroll.reports.export",
    "payroll.history.view",
    "payslips.view",
    "payslips.create",
    "payslips.export",
  );
  const canReviewAttendance = hasAnyPermission(
    "attendance.approve",
    "attendance.view",
  );
  const canViewLeaves = hasAnyPermission(
    "leave_requests.view_pending_approvals",
    "leave_requests.view_team",
    "leave_requests.view",
    "leave_requests.approve",
    "leaves.view",
    "leaves.approve",
  );
  const canViewOnboarding = hasAnyPermission(
    "employees.view",
    "onboarding.approve",
  );
  const canViewExpenses = hasAnyPermission(
    PERMISSIONS.EXPENSES_VIEW,
    PERMISSIONS.EXPENSES_HR_APPROVE,
    PERMISSIONS.EXPENSES_REIMBURSE,
  );

  return (
    <div className="space-y-4">
      {isError && hrDashboard && (
        <Card role="alert" className="p-3 border-destructive/40 bg-destructive/5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-start gap-2">
              <AlertCircle
                className="h-4 w-4 text-destructive shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <span className="font-semibold text-foreground">
                  Unable to refresh HR Dashboard summary:
                </span>{" "}
                <span className="text-muted-foreground">
                  {errorMessage || "Showing last loaded summary."}
                </span>
              </div>
            </div>
            {onRetry && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onRetry}
                className="h-7 px-2.5 text-xs gap-1 shrink-0"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </Button>
            )}
          </div>
        </Card>
      )}
      {/* HR Operational Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        {/* 1. Employee Directory */}
        <Card className="p-4 bg-card border-border shadow-xs flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Employee Directory
            </span>
            <Users className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-foreground tabular-nums">
              {resolvedTotalEmployees}
            </span>
            {canViewEmployees && (
              <Link
                href="/hr/employees"
                className="text-xs font-medium text-primary hover:underline flex items-center gap-0.5 shrink-0"
              >
                Directory <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            )}
          </div>
          <div className="space-y-0.5 text-xs text-muted-foreground">
            <p>
              {activeHeadcount} active &bull; {probationCount} probation &bull;{" "}
              {noticePeriodCount} notice &bull; {totalDepartments} depts
            </p>
            <p className="text-[11px]">
              {pendingApprovalCount} pending &bull; {resignedCount} resigned &bull;{" "}
              {terminatedCount} terminated
            </p>
          </div>
        </Card>

        {/* 2. Today's Attendance */}
        {canViewAttendance && (
          <Card className="p-4 bg-card border-border shadow-xs flex flex-col justify-between gap-2 h-full">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-medium text-muted-foreground">
                  Today&apos;s Attendance
                </span>
                {attendanceDate && (
                  <Badge variant="outline" className="text-[10px] font-mono py-0 px-1.5">
                    {attendanceDate}
                  </Badge>
                )}
              </div>
              <CalendarCheck2
                className="h-4 w-4 text-emerald-600 shrink-0"
                aria-hidden="true"
              />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold text-emerald-600 tabular-nums">
                {presentCount}
              </span>
              <Link
                href={attendanceBaseHref}
                className="text-xs font-medium text-primary hover:underline flex items-center gap-0.5 shrink-0"
              >
                Logs &amp; Shifts{" "}
                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
            <div className="space-y-0.5 text-xs text-muted-foreground">
              <p>
                {checkedInCount} checked in &bull; {onBreakCount} on break &bull;{" "}
                <Link
                  href={attendanceLateHref}
                  className={
                    lateCount > 0
                      ? "font-semibold text-amber-600 hover:underline"
                      : "hover:underline"
                  }
                >
                  {lateCount} late
                </Link>
              </p>
              <p className="text-[11px]">
                {onLeaveCount} on leave &bull;{" "}
                <Link href={attendanceAbsentHref} className="hover:underline">
                  {absentFinalizedCount} absent
                </Link>{" "}
                &bull; {notCheckedInCount} pending
              </p>
            </div>
          </Card>
        )}

        {/* 3. Pending Leave Approvals */}
        {canViewLeaves && (
          <Card className="p-4 bg-card border-border shadow-xs flex flex-col justify-between gap-2 h-full">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                Pending Leave Approvals
              </span>
              <CalendarDays
                className="h-4 w-4 text-amber-600 shrink-0"
                aria-hidden="true"
              />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span
                className={`text-2xl font-bold tabular-nums ${
                  pendingLeavesCount > 0
                    ? "text-amber-600"
                    : "text-foreground"
                }`}
              >
                {pendingLeavesCount}
              </span>
              <Link
                href="/hr/leaves"
                className="text-xs font-medium text-primary hover:underline flex items-center gap-0.5 shrink-0"
              >
                Review Queue{" "}
                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
            <p className="text-xs text-muted-foreground">
              {approvedThisMonthCount} approved &bull; {rejectedThisMonthCount}{" "}
              rejected this month
            </p>
          </Card>
        )}

        {/* 4. Onboarding Pending Reviews */}
        {canViewOnboarding && (
          <Card className="p-4 bg-card border-border shadow-xs flex flex-col justify-between gap-2 h-full">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                Onboarding Pending Reviews
              </span>
              <UserCheck
                className="h-4 w-4 text-primary shrink-0"
                aria-hidden="true"
              />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span
                className={`text-2xl font-bold tabular-nums ${
                  awaitingHrApprovalCount > 0
                    ? "text-amber-600"
                    : "text-foreground"
                }`}
              >
                {awaitingHrApprovalCount}
              </span>
              <Link
                href="/hr/onboarding"
                className="text-xs font-medium text-primary hover:underline flex items-center gap-0.5 shrink-0"
              >
                Review Queue{" "}
                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
            <p className="text-xs text-muted-foreground">
              <Link
                href="/hr/onboarding?onboardingStatus=pending_invite"
                className="hover:underline"
              >
                {pendingInviteCount} pending invite
              </Link>{" "}
              &bull; {onboardingInProgressCount} in progress &bull;{" "}
              {onboardingCompletedCount} completed
            </p>
          </Card>
        )}
      </div>

      {/* Payroll Overview & Pending HR Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Payroll Overview */}
        <Card className="p-4 bg-card border-border shadow-xs flex flex-col justify-between gap-3 h-full">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <DollarSign
                className="h-4 w-4 text-emerald-600 shrink-0"
                aria-hidden="true"
              />
              <span className="text-sm font-semibold text-foreground truncate">
                Current Payroll Overview
              </span>
            </div>
            {canViewPayroll && (
              <Link
                href="/hr/payroll?tab=periods"
                className="text-xs font-medium text-primary hover:underline flex items-center gap-0.5 shrink-0"
              >
                Manage Payroll Periods{" "}
                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            )}
          </div>
          {payroll ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1 min-w-0">
                <div className="text-sm font-semibold text-foreground truncate">
                  {payroll.periodName} ({payroll.periodCode})
                </div>
                <p className="text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground tabular-nums">
                    {payroll.totalEligibleEmployees}
                  </span>{" "}
                  eligible employees &bull; Processing:{" "}
                  {payroll.processingStatus.replace(/_/g, " ")}
                </p>
              </div>
              <Badge variant="outline" className="text-[10px] shrink-0">
                {payroll.status}
              </Badge>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No payroll period initialized yet.
            </p>
          )}
        </Card>

        {/* Pending HR Actions */}
        <Card className="p-4 bg-card border-border shadow-xs flex flex-col gap-3 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-foreground">
              Pending HR Actions
            </span>
            <Badge variant="outline" className="text-[10px] shrink-0">
              Action Queue
            </Badge>
          </div>

          <div className="divide-y divide-border/60 text-xs">
            {canViewLeaves && (
              <Link
                href="/hr/leaves"
                className="py-2 flex items-center justify-between gap-2 hover:bg-muted/30 px-1.5 rounded transition-colors"
              >
                <span className="flex items-center gap-2 text-foreground font-medium">
                  <CalendarDays
                    className="h-3.5 w-3.5 text-amber-600 shrink-0"
                    aria-hidden="true"
                  />
                  Pending Leave Approvals
                </span>
                <Badge
                  variant={pendingLeavesCount > 0 ? "warning" : "secondary"}
                  className="text-[10px] shrink-0"
                >
                  {pendingLeavesCount}
                </Badge>
              </Link>
            )}

            {canViewOnboarding && (
              <Link
                href="/hr/onboarding"
                className="py-2 flex items-center justify-between gap-2 hover:bg-muted/30 px-1.5 rounded transition-colors"
              >
                <span className="flex items-center gap-2 text-foreground font-medium">
                  <UserCheck
                    className="h-3.5 w-3.5 text-primary shrink-0"
                    aria-hidden="true"
                  />
                  Pending Onboarding Reviews
                </span>
                <Badge
                  variant={
                    awaitingHrApprovalCount > 0 ? "warning" : "secondary"
                  }
                  className="text-[10px] shrink-0"
                >
                  {awaitingHrApprovalCount}
                </Badge>
              </Link>
            )}

            {canViewExpenses && expense && (
              <>
                <Link
                  href="/hr/expenses?status=PENDING_HR_APPROVAL"
                  className="py-2 flex items-center justify-between gap-2 hover:bg-muted/30 px-1.5 rounded transition-colors"
                >
                  <div className="min-w-0">
                    <span className="flex items-center gap-2 text-foreground font-medium">
                      <Receipt
                        className="h-3.5 w-3.5 text-amber-600 shrink-0"
                        aria-hidden="true"
                      />
                      Pending Expense Approvals
                    </span>
                    <span className="text-[11px] text-muted-foreground ml-5.5 block truncate">
                      {formattedReimbursements} ({expense.pendingManagerApprovals}{" "}
                      manager &bull; {expense.pendingHrApprovals} HR)
                    </span>
                  </div>
                  <Badge
                    variant={
                      totalPendingExpensesCount > 0 ? "warning" : "secondary"
                    }
                    className="text-[10px] shrink-0"
                  >
                    {totalPendingExpensesCount}
                  </Badge>
                </Link>
                <Link
                  href="/hr/expenses?status=APPROVED"
                  className="py-2 flex items-center justify-between gap-2 hover:bg-muted/30 px-1.5 rounded transition-colors"
                >
                  <div className="min-w-0">
                    <span className="flex items-center gap-2 text-foreground font-medium">
                      <DollarSign
                        className="h-3.5 w-3.5 text-emerald-600 shrink-0"
                        aria-hidden="true"
                      />
                      Expense Reimbursements
                    </span>
                    <span className="text-[11px] text-muted-foreground ml-5.5 block truncate">
                      {approvedExpensesCount} awaiting payout &bull;{" "}
                      {paidExpensesCount} paid
                    </span>
                  </div>
                  <Badge
                    variant={
                      approvedExpensesCount > 0 ? "warning" : "secondary"
                    }
                    className="text-[10px] shrink-0"
                  >
                    {approvedExpensesCount}
                  </Badge>
                </Link>
              </>
            )}

            {canReviewAttendance && (
              <>
                <Link
                  href="/hr/attendance?tab=regularizations&status=PENDING"
                  className="py-2 flex items-center justify-between gap-2 hover:bg-muted/30 px-1.5 rounded transition-colors"
                >
                  <span className="flex items-center gap-2 text-foreground font-medium">
                    <Clock
                      className="h-3.5 w-3.5 text-primary shrink-0"
                      aria-hidden="true"
                    />
                    Attendance Regularizations
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge
                      variant={
                        pendingRegularizationsCount > 0
                          ? "warning"
                          : "secondary"
                      }
                      className="text-[10px]"
                    >
                      {pendingRegularizationsCount}
                    </Badge>
                    <span className="text-[11px] font-medium text-primary flex items-center gap-0.5">
                      Open Queue{" "}
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </span>
                  </div>
                </Link>
                <Link
                  href="/hr/attendance?tab=work-mode-requests&status=PENDING"
                  className="py-2 flex items-center justify-between gap-2 hover:bg-muted/30 px-1.5 rounded transition-colors"
                >
                  <span className="flex items-center gap-2 text-foreground font-medium">
                    <Briefcase
                      className="h-3.5 w-3.5 text-primary shrink-0"
                      aria-hidden="true"
                    />
                    WFH &amp; On Duty Approvals
                  </span>
                  <span className="text-[11px] font-medium text-primary flex items-center gap-0.5 shrink-0">
                    Open Queue{" "}
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </span>
                </Link>
              </>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
