"use client";

import React from "react";
import {
  Users,
  CalendarCheck2,
  CalendarDays,
  DollarSign,
  ArrowUpRight,
  UserCheck,
  Receipt,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Link from "next/link";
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
  if (isLoading && !hrDashboard) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Card
              key={index}
              className="p-4 bg-card border-border shadow-xs space-y-3 animate-pulse"
            >
              <div className="h-3 w-28 bg-muted rounded" />
              <div className="h-7 w-16 bg-muted rounded" />
              <div className="h-3 w-40 bg-muted rounded" />
            </Card>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
            <AlertCircle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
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
              <RefreshCw className="h-3.5 w-3.5" />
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

  const att = hrDashboard?.todayAttendance;
  const presentCount = att?.present ?? 0;
  const checkedInCount = att?.currentlyCheckedIn ?? 0;
  const onLeaveCount = att?.onLeave ?? 0;
  const notCheckedInCount = att?.notCheckedIn ?? 0;

  const leave = hrDashboard?.leaveOverview;
  const pendingLeavesCount = leave?.pendingApprovals ?? 0;
  const approvedThisMonthCount = leave?.approvedThisMonth ?? 0;

  const onboarding = hrDashboard?.onboardingOverview;
  const awaitingHrApprovalCount = onboarding?.awaitingHrApproval ?? 0;
  const onboardingInProgressCount = onboarding?.inProgress ?? 0;
  const onboardingCompletedCount = onboarding?.completed ?? 0;

  const payroll = hrDashboard?.payrollOverview ?? null;
  const expense = hrDashboard?.expenseOverview;
  const totalPendingExpensesCount =
    (expense?.pendingManagerApprovals ?? 0) +
    (expense?.pendingHrApprovals ?? 0);
  const formattedReimbursements = formatPendingReimbursements(hrDashboard);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Workforce Directory */}
        <Card className="p-4 bg-card border-border shadow-xs hover:border-indigo-400/50 transition-colors">
          <div className="flex items-center justify-between pb-2">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Employee Directory
            </span>
            <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between pt-1">
            <span className="text-2xl font-black text-foreground tracking-tight">
              {resolvedTotalEmployees}
            </span>
            <Link
              href="/hr/employees"
              className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5"
            >
              Directory <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
              {activeHeadcount} active
            </span>{" "}
            &bull; {probationCount} probation &bull; {noticePeriodCount} notice
            &bull; {totalDepartments} depts
          </p>
        </Card>

        {/* 2. Daily Attendance */}
        <Card className="p-4 bg-card border-border shadow-xs hover:border-emerald-400/50 transition-colors">
          <div className="flex items-center justify-between pb-2">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Today&apos;s Attendance
            </span>
            <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
              <CalendarCheck2 className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between pt-1">
            <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tracking-tight">
              {presentCount}
            </span>
            <Link
              href="/hr/attendance"
              className="text-[11px] font-semibold text-emerald-600 hover:underline flex items-center gap-0.5"
            >
              Logs &amp; Shifts <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            <span className="font-semibold text-foreground">
              {checkedInCount}
            </span>{" "}
            checked in &bull; {onLeaveCount} on leave &bull; {notCheckedInCount}{" "}
            pending
          </p>
        </Card>

        {/* 3. Pending Leave Approvals */}
        <Card className="p-4 bg-card border-border shadow-xs hover:border-amber-400/50 transition-colors">
          <div className="flex items-center justify-between pb-2">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Pending Leaves
            </span>
            <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
              <CalendarDays className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between pt-1">
            <span className="text-2xl font-black text-amber-600 dark:text-amber-400 tracking-tight">
              {pendingLeavesCount}
            </span>
            <Link
              href="/hr/leaves"
              className="text-[11px] font-semibold text-amber-600 hover:underline flex items-center gap-0.5"
            >
              Review Queue <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            <span className="font-semibold text-foreground">
              {approvedThisMonthCount}
            </span>{" "}
            approved this month
          </p>
        </Card>

        {/* 4. Onboarding Pipeline */}
        <Card className="p-4 bg-card border-border shadow-xs hover:border-purple-400/50 transition-colors">
          <div className="flex items-center justify-between pb-2">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Onboarding Review
            </span>
            <div className="p-2 rounded-lg bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400">
              <UserCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between pt-1">
            <span className="text-2xl font-black text-purple-600 dark:text-purple-400 tracking-tight">
              {awaitingHrApprovalCount}
            </span>
            <Link
              href="/hr/employees"
              className="text-[11px] font-semibold text-purple-600 hover:underline flex items-center gap-0.5"
            >
              Awaiting Approval <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            <span className="font-semibold text-foreground">
              {onboardingInProgressCount}
            </span>{" "}
            in progress &bull; {onboardingCompletedCount} completed
          </p>
        </Card>
      </div>

      {/* Secondary Operational Summary: Current Payroll Period & Expense Reimbursements */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-4 bg-card border-border shadow-xs">
          <div className="flex items-center justify-between gap-2 pb-1.5">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                <DollarSign className="h-3.5 w-3.5" />
              </div>
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Current Payroll Period
              </span>
            </div>
            <Link
              href="/hr/payroll"
              className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5"
            >
              Salary &amp; Structures <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
          {payroll ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div>
                <div className="text-sm font-bold text-foreground">
                  {payroll.periodName} ({payroll.periodCode})
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  <span className="font-semibold text-foreground">
                    {payroll.totalEligibleEmployees}
                  </span>{" "}
                  eligible employees &bull; Processing:{" "}
                  {payroll.processingStatus.replace(/_/g, " ")}
                </p>
              </div>
              <Badge variant="outline" className="text-[10px]">
                {payroll.status}
              </Badge>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground pt-1">
              No payroll period initialized yet.
            </p>
          )}
        </Card>

        <Card className="p-4 bg-card border-border shadow-xs">
          <div className="flex items-center justify-between gap-2 pb-1.5">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                <Receipt className="h-3.5 w-3.5" />
              </div>
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Pending Expense Claims
              </span>
            </div>
            <Badge variant="outline" className="text-[10px]">
              {totalPendingExpensesCount} Awaiting Action
            </Badge>
          </div>
          <div className="pt-1">
            <div className="text-sm font-bold text-foreground">
              {formattedReimbursements}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {expense?.pendingManagerApprovals ?? 0} manager queue &bull;{" "}
              {expense?.pendingHrApprovals ?? 0} HR queue &bull;{" "}
              {expense?.approved ?? 0} approved &bull; {expense?.paid ?? 0} paid
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
