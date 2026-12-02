"use client";

import React from "react";
import {
  Users,
  CalendarCheck2,
  CalendarDays,
  DollarSign,
  ArrowUpRight,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import Link from "next/link";

interface HrKpiGridProps {
  totalEmployees: number;
  totalDepartments: number;
  todayCheckInsCount?: number;
  pendingRegularizationsCount?: number;
  pendingLeavesCount?: number;
  upcomingHolidaysCount?: number;
  salaryStructuresCount?: number;
  activeWeeklyOffsCount?: number;
}

export function HrKpiGrid({
  totalEmployees,
  totalDepartments,
  todayCheckInsCount = 0,
  pendingRegularizationsCount = 0,
  pendingLeavesCount = 0,
  upcomingHolidaysCount = 0,
  salaryStructuresCount = 0,
  activeWeeklyOffsCount = 0,
}: HrKpiGridProps) {
  return (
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
            {totalEmployees}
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
            {totalDepartments} Departments
          </span>{" "}
          across organization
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
            {todayCheckInsCount}
          </span>
          <Link
            href="/hr/attendance"
            className="text-[11px] font-semibold text-emerald-600 hover:underline flex items-center gap-0.5"
          >
            Logs &amp; Shifts <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          <span className="font-semibold text-foreground">{pendingRegularizationsCount}</span>{" "}
          pending regularization requests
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
          <span className="font-semibold text-foreground">{upcomingHolidaysCount}</span>{" "}
          calendar holidays this year
        </p>
      </Card>

      {/* 4. Salary & Work Schedules */}
      <Card className="p-4 bg-card border-border shadow-xs hover:border-purple-400/50 transition-colors">
        <div className="flex items-center justify-between pb-2">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Salary &amp; Schedules
          </span>
          <div className="p-2 rounded-lg bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400">
            <DollarSign className="h-4 w-4" />
          </div>
        </div>
        <div className="flex items-baseline justify-between pt-1">
          <span className="text-2xl font-black text-purple-600 dark:text-purple-400 tracking-tight">
            {salaryStructuresCount}
          </span>
          <Link
            href="/hr/payroll"
            className="text-[11px] font-semibold text-purple-600 hover:underline flex items-center gap-0.5"
          >
            Structures <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          Structures &bull;{" "}
          <Link href="/hr/schedules" className="text-purple-600 font-semibold hover:underline">
            {activeWeeklyOffsCount} weekly-off policies
          </Link>
        </p>
      </Card>
    </div>
  );
}
