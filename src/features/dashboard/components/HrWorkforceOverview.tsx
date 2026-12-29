"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  CalendarCheck2,
  CalendarDays,
  ClipboardCheck,
  Clock,
  DollarSign,
  FileArchive,
  MapPin,
  Network,
  Palmtree,
  Receipt,
  Users,
  UsersRound,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { BranchItem, DepartmentItem, EmployeeItem } from "../types";

interface HrWorkforceOverviewProps {
  employees?: EmployeeItem[];
  totalEmployees?: number;
  departments: DepartmentItem[];
  branches?: BranchItem[];
}

export function HrWorkforceOverview({
  employees = [],
  totalEmployees,
  departments,
  branches = [],
}: HrWorkforceOverviewProps) {
  const { hasPermission, hasAnyPermission } = useAuth();
  const canViewEmployees = hasPermission("employees.view");
  const canViewDepartments = hasPermission("departments.view");
  const canViewBranches = hasPermission("branches.view");

  const deptCounts: Record<string, number> = {};
  employees.forEach((emp) => {
    const deptId = emp.departmentId || "unassigned";
    deptCounts[deptId] = (deptCounts[deptId] || 0) + 1;
  });

  const resolvedTotal = totalEmployees ?? employees.length;
  const hasCompleteEmployeeSample =
    employees.length > 0 && employees.length >= resolvedTotal;
  const totalEmps = resolvedTotal > 0 ? resolvedTotal : 0;

  const allShortcuts = [
    {
      title: "Employee Directory",
      description: "Staff profiles, employment statuses, and details",
      href: "/hr/employees",
      icon: Users,
      perms: ["employees.view"],
    },
    {
      title: "Onboarding",
      description: "Review onboarding submissions and approvals",
      href: "/hr/onboarding",
      icon: ClipboardCheck,
      perms: ["employees.view", "onboarding.approve"],
    },
    {
      title: "Attendance",
      description: "Daily logs, regularizations, and WFH / On Duty",
      href: "/hr/attendance",
      icon: CalendarCheck2,
      perms: ["attendance.view", "attendance.edit", "attendance.approve"],
    },
    {
      title: "Leaves & Comp-Off",
      description: "Leave requests, balances, and Comp-Off approvals",
      href: "/hr/leaves",
      icon: CalendarDays,
      perms: [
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
        "comp_off.view_team",
        "comp_off.view",
        "comp_off.review",
        "comp_off.config.view",
        "leaves.view",
      ],
    },
    {
      title: "Shifts & Weekly Offs",
      description: "Work schedules, shifts, and branch weekly off rules",
      href: "/hr/schedules",
      icon: Clock,
      perms: ["work_schedules.view"],
    },
    {
      title: "Salary Structures & Payroll",
      description: "Salary components, assignments, and payroll runs",
      href: "/hr/payroll",
      icon: DollarSign,
      perms: [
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
      ],
    },
    {
      title: "Departments & Teams",
      description: "Corporate divisions and reporting teams",
      href: "/hr/departments",
      icon: Network,
      perms: ["departments.view"],
    },
    {
      title: "Teams Master",
      description: "Departmental squads and team hierarchies",
      href: "/hr/teams",
      icon: UsersRound,
      perms: ["teams.view"],
    },
    {
      title: "Designations",
      description: "Job titles and organizational levels",
      href: "/hr/designations",
      icon: Award,
      perms: ["designations.view"],
    },
    {
      title: "Branches",
      description: "Operating locations and attendance verification",
      href: "/hr/branches",
      icon: MapPin,
      perms: ["branches.view"],
    },
    {
      title: "Employee Documents",
      description: "KYC documents, offer letters, and employee vault",
      href: "/hr/documents",
      icon: FileArchive,
      perms: ["employees.view"],
    },
    {
      title: "Holidays Calendar",
      description: "Gazetted and branch-specific holidays",
      href: "/hr/holidays",
      icon: Palmtree,
      perms: [
        "holidays.view",
        "holidays.create",
        "holidays.edit",
        "holidays.delete",
      ],
    },
    {
      title: "HR Expenses",
      description: "Employee expense directory, HR approvals, and payouts",
      href: "/hr/expenses",
      icon: Receipt,
      perms: [
        PERMISSIONS.EXPENSES_VIEW,
        PERMISSIONS.EXPENSES_HR_APPROVE,
        PERMISSIONS.EXPENSES_REIMBURSE,
      ],
    },
  ];

  const hrShortcuts = allShortcuts.filter((s) => hasAnyPermission(...s.perms));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
      {/* Left 2/3: Workforce Distribution (Departments + Branches) */}
      <div className="lg:col-span-2 space-y-4">
        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="p-4 pb-3 border-b border-border/50">
            <div className="flex items-center justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground">
                  <Network className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                  <span>Workforce Departmental Distribution</span>
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  {resolvedTotal} staff members across {departments.length} departments
                </p>
              </div>
              {canViewDepartments && (
                <Link
                  href="/hr/departments"
                  className="text-xs font-medium text-primary hover:underline flex items-center gap-1 shrink-0"
                >
                  All Departments <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              )}
            </div>
          </CardHeader>

          <CardContent className="p-4 space-y-3">
            {departments.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground border border-dashed rounded-lg">
                No departments configured yet.
              </div>
            ) : (
              departments.map((dept) => {
                const count = deptCounts[dept.id] || 0;
                const percentage =
                  totalEmps > 0
                    ? Math.min(100, Math.round((count / totalEmps) * 100))
                    : 0;

                return (
                  <div key={dept.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-medium text-foreground truncate">
                          {dept.name}
                        </span>
                        {!dept.isActive && (
                          <Badge
                            variant="secondary"
                            className="text-[10px] py-0 px-1.5 shrink-0"
                          >
                            Inactive
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground shrink-0">
                        {hasCompleteEmployeeSample ? (
                          <>
                            <span className="font-semibold text-foreground tabular-nums">
                              {count} staff
                            </span>
                            <span className="text-[11px] tabular-nums">
                              ({percentage}%)
                            </span>
                          </>
                        ) : canViewEmployees ? (
                          <Link
                            href={`/hr/employees?departmentId=${dept.id}`}
                            className="text-[11px] font-medium text-primary hover:underline"
                          >
                            View staff
                          </Link>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">
                            Department active
                          </span>
                        )}
                      </div>
                    </div>
                    {hasCompleteEmployeeSample && totalEmps > 0 && (
                      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-300"
                          style={{
                            width: count > 0 ? `${Math.max(percentage, 4)}%` : "0%",
                          }}
                        />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {branches.length > 0 && (
          <Card className="border-border bg-card shadow-xs">
            <CardHeader className="p-4 pb-3 border-b border-border/50">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground">
                  <MapPin className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                  <span>Branch Distribution ({branches.length})</span>
                </CardTitle>
                {canViewBranches && (
                  <Link
                    href="/hr/branches"
                    className="text-xs font-medium text-primary hover:underline flex items-center gap-1 shrink-0"
                  >
                    All Branches <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {branches.map((branch) =>
                  canViewEmployees ? (
                    <Link
                      key={branch.id}
                      href={`/hr/employees?branchId=${branch.id}`}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-border/70 bg-muted/20 hover:bg-muted/40 transition-colors text-xs"
                    >
                      <span className="font-medium text-foreground truncate">
                        {branch.name}
                      </span>
                      <Badge
                        variant={branch.isActive !== false ? "outline" : "secondary"}
                        className="text-[10px] shrink-0"
                      >
                        {branch.isActive !== false ? "Active" : "Inactive"}
                      </Badge>
                    </Link>
                  ) : (
                    <div
                      key={branch.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-border/70 bg-muted/20 text-xs"
                    >
                      <span className="font-medium text-foreground truncate">
                        {branch.name}
                      </span>
                      <Badge
                        variant={branch.isActive !== false ? "outline" : "secondary"}
                        className="text-[10px] shrink-0"
                      >
                        {branch.isActive !== false ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                  ),
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Right 1/3: HR Quick Actions (Permission-gated, no inner scrolling) */}
      <Card className="border-border bg-card shadow-xs">
        <CardHeader className="p-4 pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold flex items-center justify-between gap-2 text-foreground">
            <span>HR Quick Actions</span>
            <Badge variant="outline" className="text-[10px] shrink-0">
              {hrShortcuts.length} Modules
            </Badge>
          </CardTitle>
        </CardHeader>

        <CardContent className="p-2 divide-y divide-border/50">
          {hrShortcuts.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="py-2.5 px-2.5 flex items-center justify-between gap-3 group hover:bg-muted/40 rounded-md transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-1.5 rounded-md bg-primary/10 text-primary shrink-0">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-foreground group-hover:text-primary transition-colors truncate">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {item.description}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary transition-transform group-hover:translate-x-0.5 shrink-0" aria-hidden="true" />
              </Link>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
