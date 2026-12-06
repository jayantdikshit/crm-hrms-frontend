"use client";

import React from "react";
import {
  Network,
  Users,
  Building2,
  Award,
  CalendarDays,
  CalendarCheck2,
  Palmtree,
  ArrowRight,
  ExternalLink,
  ShieldCheck,
  FileArchive,
  Clock,
  DollarSign,
  UsersRound,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import type { DepartmentItem, EmployeeItem } from "../types";

interface HrWorkforceOverviewProps {
  employees?: EmployeeItem[];
  totalEmployees?: number;
  departments: DepartmentItem[];
}

export function HrWorkforceOverview({
  employees = [],
  totalEmployees,
  departments,
}: HrWorkforceOverviewProps) {
  const { hasAnyPermission } = useAuth();

  const deptCounts: Record<string, number> = {};
  employees.forEach((emp) => {
    const deptId = emp.departmentId || "unassigned";
    deptCounts[deptId] = (deptCounts[deptId] || 0) + 1;
  });

  const resolvedTotal = totalEmployees ?? employees.length;
  const hasCompleteEmployeeSample =
    employees.length > 0 && employees.length >= resolvedTotal;
  const totalEmps = resolvedTotal || 1;

  const allShortcuts = [
    {
      title: "Employee Directory",
      description: "Full staff profiles, status history, and bank info",
      href: "/hr/employees",
      icon: Users,
      color: "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40",
      perms: ["employees.view"],
    },
    {
      title: "Employee Documents Vault",
      description: "Upload & verify KYC IDs, offer letters, and contracts",
      href: "/hr/documents",
      icon: FileArchive,
      color: "text-cyan-600 bg-cyan-50 dark:bg-cyan-950/40",
      perms: ["employees.view", "employees.edit"],
    },
    {
      title: "Attendance & Shifts",
      description: "Check-ins, breaks, regularizations, and shift assignment",
      href: "/hr/attendance",
      icon: CalendarCheck2,
      color: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40",
      perms: ["attendance.view"],
    },
    {
      title: "Work Schedules & Weekly Offs",
      description: "Branch overrides & alternate Saturday policies",
      href: "/hr/schedules",
      icon: Clock,
      color: "text-sky-600 bg-sky-50 dark:bg-sky-950/40",
      perms: ["work_schedules.view", "work_schedules.create"],
    },
    {
      title: "Leaves & Comp-Off Portal",
      description: "Leave approvals, balance allocations, and comp-off review",
      href: "/hr/leaves",
      icon: CalendarDays,
      color: "text-amber-600 bg-amber-50 dark:bg-amber-950/40",
      perms: [
        "leave_requests.view_pending_approvals",
        "leave_requests.view_team",
        "leave_types.view",
        "comp_off.view_team",
        "comp_off.view",
        "comp_off.review",
        "comp_off.config.view",
      ],
    },
    {
      title: "Salary Structures & Payroll",
      description: "Components, CTC/Gross templates, and employee revisions",
      href: "/hr/payroll",
      icon: DollarSign,
      color: "text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40",
      perms: [
        "salary.components.view",
        "salary.structures.view",
        "employee.salaries.view",
      ],
    },
    {
      title: "Holidays Calendar",
      description: "Gazetted & branch-specific company holidays",
      href: "/hr/holidays",
      icon: Palmtree,
      color: "text-rose-600 bg-rose-50 dark:bg-rose-950/40",
      perms: ["holidays.view"],
    },
    {
      title: "Departments & Teams",
      description: "Corporate divisions and reporting teams",
      href: "/hr/departments",
      icon: Network,
      color: "text-blue-600 bg-blue-50 dark:bg-blue-950/40",
      perms: ["departments.view"],
    },
    {
      title: "Teams Master",
      description: "Departmental squads and working pods",
      href: "/hr/teams",
      icon: UsersRound,
      color: "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40",
      perms: ["teams.view"],
    },
    {
      title: "Designations & Branches",
      description: "Job titles & operating branch offices",
      href: "/hr/designations",
      icon: Award,
      color: "text-purple-600 bg-purple-50 dark:bg-purple-950/40",
      perms: ["designations.view"],
    },
  ];

  const hrShortcuts = allShortcuts.filter((s) => hasAnyPermission(...s.perms));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {/* 1. Department Breakdown (2/3) */}
      <Card className="lg:col-span-2 border-border bg-card shadow-xs">
        <CardHeader className="pb-3 border-b border-border/40">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Network className="h-4 w-4 text-indigo-600" />
                Workforce Departmental Distribution
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Distribution of {resolvedTotal} staff members across{" "}
                {departments.length} departments.
              </p>
            </div>
            <Link
              href="/hr/departments"
              className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1"
            >
              All Departments <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </CardHeader>

        <CardContent className="pt-4 space-y-4">
          {departments.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground border border-dashed rounded-xl">
              No departments configured yet.
            </div>
          ) : (
            departments.map((dept) => {
              const count = deptCounts[dept.id] || 0;
              const percentage = Math.round((count / totalEmps) * 100);

              return (
                <div key={dept.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {dept.name}
                      </span>
                      {!dept.isActive && (
                        <Badge
                          variant="secondary"
                          className="text-[10px] py-0 px-1.5"
                        >
                          Inactive
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      {hasCompleteEmployeeSample ? (
                        <>
                          <span className="font-bold text-foreground">
                            {count} staff
                          </span>
                          <span className="text-[11px]">({percentage}%)</span>
                        </>
                      ) : (
                        <Link
                          href={`/hr/employees?departmentId=${dept.id}`}
                          className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          View staff
                        </Link>
                      )}
                    </div>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted/60 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-500"
                      style={{
                        width: hasCompleteEmployeeSample
                          ? `${Math.max(percentage, 4)}%`
                          : "100%",
                      }}
                    />
                  </div>
                </div>
              );
            })
          )}

          <div className="p-3 rounded-lg border border-indigo-200/60 dark:border-indigo-800/40 bg-indigo-50/50 dark:bg-indigo-950/20 flex items-center justify-between text-xs text-indigo-900 dark:text-indigo-200">
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              All HRMS, attendance, leave &amp; compensation modules
              synchronized with live API.
            </span>
            <Link
              href="/hr/employees"
              className="font-semibold hover:underline flex items-center gap-0.5 shrink-0"
            >
              View Directory <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* 2. HR Administrative Operations Hub (1/3) */}
      <Card className="border-border bg-card shadow-xs">
        <CardHeader className="pb-3 border-b border-border/40">
          <CardTitle className="text-sm font-bold flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Building2 className="h-4 w-4 text-indigo-600" />
              HR Operational Hub
            </span>
            <Badge variant="outline" className="text-[10px]">
              {hrShortcuts.length} Modules
            </Badge>
          </CardTitle>
        </CardHeader>

        <CardContent className="pt-3 divide-y divide-border/40 max-h-[440px] overflow-y-auto">
          {hrShortcuts.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="py-2.5 flex items-center justify-between gap-3 group hover:bg-muted/30 px-2 rounded-md transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`p-1.5 rounded-md ${item.color} shrink-0`}>
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground group-hover:text-indigo-600 transition-colors truncate">
                      {item.title}
                    </p>
                    <p className="text-[10px] text-muted-foreground truncate">
                      {item.description}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-indigo-600 transition-transform group-hover:translate-x-0.5 shrink-0" />
              </Link>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
