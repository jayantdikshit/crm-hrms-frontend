"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Building2,
  CalendarCheck2,
  CalendarDays,
  ClipboardCheck,
  DollarSign,
  MapPin,
  Network,
  Receipt,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { HrDashboardEmployeeOverview } from "../types";

interface HrOperationsPanelProps {
  totalEmployees: number;
  employeeOverview?: HrDashboardEmployeeOverview;
  totalDepartments: number;
  totalDesignations: number;
  totalBranches: number;
}

export function HrOperationsPanel({
  totalEmployees,
  employeeOverview,
  totalDepartments,
  totalBranches,
}: HrOperationsPanelProps) {
  const { hasPermission, hasAnyPermission } = useAuth();
  const canViewEmployees = hasPermission("employees.view");
  const canViewDepartments = hasPermission("departments.view");
  const canViewBranches = hasPermission("branches.view");

  const resolvedTotal = employeeOverview?.totalEmployees ?? totalEmployees;
  const activeCount = employeeOverview?.active;
  const probationCount = employeeOverview?.probation;
  const noticeCount = employeeOverview?.noticePeriod;
  const pendingApprovalCount = employeeOverview?.pendingApproval;
  const resignedCount = employeeOverview?.resigned;
  const terminatedCount = employeeOverview?.terminated;

  return (
    <Card className="border-border bg-card shadow-xs">
      <CardHeader className="p-4 pb-3 border-b border-border/50">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <CardTitle className="text-base font-semibold flex items-center gap-2 text-foreground">
              <Users className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
              <span>HR Workforce Overview</span>
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Workforce status, daily operations, payroll readiness, and pending HR approvals.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hasAnyPermission(
              "attendance.view",
              "attendance.edit",
              "attendance.approve",
            ) && (
              <Button asChild size="sm" variant="outline" className="text-xs h-8">
                <Link href="/hr/attendance">
                  <CalendarCheck2 className="h-3.5 w-3.5 mr-1.5 text-emerald-600" aria-hidden="true" />
                  Attendance
                </Link>
              </Button>
            )}
            {hasAnyPermission(
              "leave_requests.view_pending_approvals",
              "leave_requests.view_team",
              "leave_requests.view",
              "leave_requests.approve",
              "leave_requests.reject",
              "leave_requests.edit",
              "leave_types.view",
              "leave_balances.view_team",
              "leave_balances.view_team_transactions",
              "leave_balances.allocate",
              "leave_balances.adjust",
              "leave_balances.carry_forward",
              "leave_calendar.view_team",
              "leave_calendar.view_organization",
              "comp_off.view_team",
              "comp_off.view",
              "comp_off.review",
              "comp_off.config.view",
              "comp_off.config.edit",
              "leaves.view",
              "leaves.approve",
              "leaves.edit",
            ) && (
              <Button asChild size="sm" variant="outline" className="text-xs h-8">
                <Link href="/hr/leaves">
                  <CalendarDays className="h-3.5 w-3.5 mr-1.5 text-amber-600" aria-hidden="true" />
                  Leaves &amp; Comp-Off
                </Link>
              </Button>
            )}
            {hasAnyPermission("employees.view", "onboarding.approve") && (
              <Button asChild size="sm" variant="outline" className="text-xs h-8">
                <Link href="/hr/onboarding">
                  <ClipboardCheck className="h-3.5 w-3.5 mr-1.5 text-primary" aria-hidden="true" />
                  Onboarding
                </Link>
              </Button>
            )}
            {hasAnyPermission(
              PERMISSIONS.EXPENSES_VIEW,
              PERMISSIONS.EXPENSES_HR_APPROVE,
              PERMISSIONS.EXPENSES_REIMBURSE,
            ) && (
              <Button asChild size="sm" variant="outline" className="text-xs h-8">
                <Link href="/hr/expenses">
                  <Receipt className="h-3.5 w-3.5 mr-1.5 text-amber-600" aria-hidden="true" />
                  Expenses
                </Link>
              </Button>
            )}
            {hasAnyPermission(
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
            ) && (
              <Button asChild size="sm" variant="outline" className="text-xs h-8">
                <Link href="/hr/payroll">
                  <DollarSign className="h-3.5 w-3.5 mr-1.5 text-emerald-600" aria-hidden="true" />
                  Payroll
                </Link>
              </Button>
            )}
            {hasPermission("employees.view") && (
              <Button asChild size="sm" className="text-xs h-8">
                <Link href="/hr/employees">
                  <UserPlus className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                  Employees
                </Link>
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* 1. Total Employees */}
          {canViewEmployees ? (
            <Link
              href="/hr/employees"
              className="p-3 rounded-lg border border-border/70 bg-muted/20 hover:bg-muted/40 transition-colors space-y-1 block group"
            >
              <div className="text-[11px] font-medium text-muted-foreground flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Total Employees
                </span>
                <ArrowUpRight className="h-3 w-3 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
              </div>
              <div className="text-xl font-bold text-foreground tabular-nums">
                {resolvedTotal}
              </div>
              {typeof pendingApprovalCount === "number" && (
                <p className="text-[10px] text-muted-foreground truncate">
                  {pendingApprovalCount} pending &middot; {resignedCount ?? 0} res &middot; {terminatedCount ?? 0} term
                </p>
              )}
            </Link>
          ) : (
            <div className="p-3 rounded-lg border border-border/70 bg-muted/20 space-y-1">
              <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Total Employees
              </div>
              <div className="text-xl font-bold text-foreground tabular-nums">
                {resolvedTotal}
              </div>
              {typeof pendingApprovalCount === "number" && (
                <p className="text-[10px] text-muted-foreground truncate">
                  {pendingApprovalCount} pending &middot; {resignedCount ?? 0} res &middot; {terminatedCount ?? 0} term
                </p>
              )}
            </div>
          )}

          {/* 2. Active Employees */}
          {typeof activeCount === "number" && (
            canViewEmployees ? (
              <Link
                href="/hr/employees?employmentStatus=active"
                className="p-3 rounded-lg border border-border/70 bg-muted/20 hover:bg-muted/40 transition-colors space-y-1 block group"
              >
                <div className="text-[11px] font-medium text-muted-foreground flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    Active Staff
                  </span>
                  <ArrowUpRight className="h-3 w-3 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
                </div>
                <div className="text-xl font-bold text-emerald-600 tabular-nums">
                  {activeCount}
                </div>
              </Link>
            ) : (
              <div className="p-3 rounded-lg border border-border/70 bg-muted/20 space-y-1">
                <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  Active Staff
                </div>
                <div className="text-xl font-bold text-emerald-600 tabular-nums">
                  {activeCount}
                </div>
              </div>
            )
          )}

          {/* 3. Probation & Notice */}
          {(typeof probationCount === "number" || typeof noticeCount === "number") && (
            canViewEmployees ? (
              <Link
                href="/hr/employees?employmentStatus=probation"
                className="p-3 rounded-lg border border-border/70 bg-muted/20 hover:bg-muted/40 transition-colors space-y-1 block group"
              >
                <div className="text-[11px] font-medium text-muted-foreground flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                    Probation / Notice
                  </span>
                  <ArrowUpRight className="h-3 w-3 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
                </div>
                <div className="text-xl font-bold text-foreground tabular-nums">
                  {probationCount ?? 0}
                  <span className="text-xs font-medium text-muted-foreground ml-1.5">
                    prob &middot; {noticeCount ?? 0} notice
                  </span>
                </div>
              </Link>
            ) : (
              <div className="p-3 rounded-lg border border-border/70 bg-muted/20 space-y-1">
                <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                  Probation / Notice
                </div>
                <div className="text-xl font-bold text-foreground tabular-nums">
                  {probationCount ?? 0}
                  <span className="text-xs font-medium text-muted-foreground ml-1.5">
                    prob &middot; {noticeCount ?? 0} notice
                  </span>
                </div>
              </div>
            )
          )}

          {/* 4. Departments */}
          {canViewDepartments ? (
            <Link
              href="/hr/departments"
              className="p-3 rounded-lg border border-border/70 bg-muted/20 hover:bg-muted/40 transition-colors space-y-1 block group"
            >
              <div className="text-[11px] font-medium text-muted-foreground flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Network className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                  Departments
                </span>
                <ArrowUpRight className="h-3 w-3 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
              </div>
              <div className="text-xl font-bold text-foreground tabular-nums">
                {totalDepartments}
              </div>
            </Link>
          ) : (
            <div className="p-3 rounded-lg border border-border/70 bg-muted/20 space-y-1">
              <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                <Network className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                Departments
              </div>
              <div className="text-xl font-bold text-foreground tabular-nums">
                {totalDepartments}
              </div>
            </div>
          )}

          {/* 5. Branches */}
          {canViewBranches ? (
            <Link
              href="/hr/branches"
              className="p-3 rounded-lg border border-border/70 bg-muted/20 hover:bg-muted/40 transition-colors space-y-1 block group"
            >
              <div className="text-[11px] font-medium text-muted-foreground flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Branches
                </span>
                <ArrowUpRight className="h-3 w-3 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
              </div>
              <div className="text-xl font-bold text-foreground tabular-nums">
                {totalBranches}
              </div>
            </Link>
          ) : (
            <div className="p-3 rounded-lg border border-border/70 bg-muted/20 space-y-1">
              <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Branches
              </div>
              <div className="text-xl font-bold text-foreground tabular-nums">
                {totalBranches}
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
