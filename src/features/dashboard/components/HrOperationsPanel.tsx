"use client";

import React from "react";
import {
  Users,
  UserPlus,
  Network,
  Award,
  MapPin,
  CalendarCheck2,
  CalendarDays,
  ArrowUpRight,
  Clock,
  DollarSign,
  FileArchive,
  UserCog,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import Link from "next/link";

interface HrOperationsPanelProps {
  totalEmployees: number;
  totalDepartments: number;
  totalDesignations: number;
  totalBranches: number;
}

export function HrOperationsPanel({
  totalEmployees,
  totalDepartments,
  totalDesignations,
  totalBranches,
}: HrOperationsPanelProps) {
  const { hasPermission, hasAnyPermission } = useAuth();

  return (
    <Card className="border-indigo-500/20 bg-gradient-to-br from-indigo-500/5 via-transparent to-purple-500/5 shadow-xs">
      <CardHeader className="pb-3 border-b border-border/40">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                <Users className="h-4 w-4" />
              </div>
              <CardTitle className="text-base font-bold">
                HR Workforce &amp; Organization Governance
              </CardTitle>
              <Badge variant="purple" className="text-[10px] font-semibold">
                HR Executive Cockpit
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              End-to-end human resource operations across directory, users, KYC documents, shifts, weekly offs, leaves, and salary structures.
            </p>
          </div>

          {/* HR Quick Actions (Permission-Gated) */}
          <div className="flex flex-wrap items-center gap-2">
            {hasPermission("users.view") && (
              <Button asChild size="sm" variant="outline" className="text-xs h-8 border-indigo-200 dark:border-indigo-800">
                <Link href="/hr/users">
                  <UserCog className="h-3.5 w-3.5 mr-1 text-indigo-600" />
                  Users
                </Link>
              </Button>
            )}
            {hasPermission("attendance.view") && (
              <Button asChild size="sm" variant="outline" className="text-xs h-8 border-indigo-200 dark:border-indigo-800">
                <Link href="/hr/attendance">
                  <CalendarCheck2 className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                  Attendance
                </Link>
              </Button>
            )}
            {hasAnyPermission("leave_requests.view_pending_approvals", "leave_requests.view_team", "leave_requests.view_own") && (
              <Button asChild size="sm" variant="outline" className="text-xs h-8 border-indigo-200 dark:border-indigo-800">
                <Link href="/hr/leaves">
                  <CalendarDays className="h-3.5 w-3.5 mr-1 text-amber-500" />
                  Leaves
                </Link>
              </Button>
            )}
            {hasPermission("work_schedules.view") && (
              <Button asChild size="sm" variant="outline" className="text-xs h-8 border-indigo-200 dark:border-indigo-800">
                <Link href="/hr/schedules">
                  <Clock className="h-3.5 w-3.5 mr-1 text-sky-500" />
                  Schedules
                </Link>
              </Button>
            )}
            {hasAnyPermission("salary.structures.view", "employee.salaries.view", "salary.components.view") && (
              <Button asChild size="sm" variant="outline" className="text-xs h-8 border-indigo-200 dark:border-indigo-800">
                <Link href="/hr/payroll">
                  <DollarSign className="h-3.5 w-3.5 mr-1 text-purple-600" />
                  Salary
                </Link>
              </Button>
            )}
            {hasPermission("employees.view") && (
              <Button asChild size="sm" variant="outline" className="text-xs h-8 border-indigo-200 dark:border-indigo-800">
                <Link href="/hr/documents">
                  <FileArchive className="h-3.5 w-3.5 mr-1 text-teal-600" />
                  Docs Vault
                </Link>
              </Button>
            )}
            {hasPermission("employees.view") && (
              <Button asChild size="sm" className="text-xs h-8 bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs">
                <Link href="/hr/employees">
                  <UserPlus className="h-3.5 w-3.5 mr-1" />
                  Onboard Staff
                </Link>
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {/* 1. Active Staff */}
          <Link
            href="/hr/employees"
            className="p-3.5 rounded-lg border border-border/60 bg-card/60 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20 hover:border-indigo-400 transition-all space-y-1 block group"
          >
            <span className="text-[11px] font-medium text-muted-foreground flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Users className="h-3 w-3 text-indigo-500" /> Total Staff
              </span>
              <ArrowUpRight className="h-3 w-3 text-muted-foreground group-hover:text-indigo-600 transition-colors" />
            </span>
            <div className="flex items-baseline justify-between">
              <span className="text-xl font-extrabold text-foreground tracking-tight">
                {totalEmployees}
              </span>
              <span className="text-[11px] text-emerald-600 font-medium">
                Active Profiles
              </span>
            </div>
          </Link>

          {/* 2. Departments */}
          <Link
            href="/hr/departments"
            className="p-3.5 rounded-lg border border-border/60 bg-card/60 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20 hover:border-indigo-400 transition-all space-y-1 block group"
          >
            <span className="text-[11px] font-medium text-muted-foreground flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Network className="h-3 w-3 text-blue-500" /> Departments
              </span>
              <ArrowUpRight className="h-3 w-3 text-muted-foreground group-hover:text-indigo-600 transition-colors" />
            </span>
            <div className="flex items-baseline justify-between">
              <span className="text-xl font-extrabold text-foreground tracking-tight">
                {totalDepartments}
              </span>
              <span className="text-[11px] text-blue-600 font-medium">
                Structured
              </span>
            </div>
          </Link>

          {/* 3. Designations */}
          <Link
            href="/hr/designations"
            className="p-3.5 rounded-lg border border-border/60 bg-card/60 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20 hover:border-indigo-400 transition-all space-y-1 block group"
          >
            <span className="text-[11px] font-medium text-muted-foreground flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Award className="h-3 w-3 text-amber-500" /> Designations
              </span>
              <ArrowUpRight className="h-3 w-3 text-muted-foreground group-hover:text-indigo-600 transition-colors" />
            </span>
            <div className="flex items-baseline justify-between">
              <span className="text-xl font-extrabold text-foreground tracking-tight">
                {totalDesignations}
              </span>
              <span className="text-[11px] text-amber-600 font-medium">
                Roles Defined
              </span>
            </div>
          </Link>

          {/* 4. Operating Branches */}
          <Link
            href="/hr/branches"
            className="p-3.5 rounded-lg border border-border/60 bg-card/60 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20 hover:border-indigo-400 transition-all space-y-1 block group"
          >
            <span className="text-[11px] font-medium text-muted-foreground flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3 w-3 text-purple-500" /> Branches
              </span>
              <ArrowUpRight className="h-3 w-3 text-muted-foreground group-hover:text-indigo-600 transition-colors" />
            </span>
            <div className="flex items-baseline justify-between">
              <span className="text-xl font-extrabold text-foreground tracking-tight">
                {totalBranches}
              </span>
              <span className="text-[11px] text-purple-600 font-medium">
                Locations Active
              </span>
            </div>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
