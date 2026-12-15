"use client";

import React from "react";
import {
  Users,
  Kanban,
  AlertTriangle,
  UserCheck,
  ArrowUpRight,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import Link from "next/link";
import { usePermissions } from "@/hooks/usePermissions";
import type { DashboardKpiData } from "../types";

interface ExecutiveKpiGridProps {
  kpis: DashboardKpiData | null;
  totalEmployees: number;
}

export function ExecutiveKpiGrid({ kpis, totalEmployees }: ExecutiveKpiGridProps) {
  const { isSuperAdmin, employees, reports } = usePermissions();
  const canViewDirectory = isSuperAdmin || employees.canView;
  const leadMetrics = kpis?.leadMetrics;
  const dealMetrics = kpis?.dealMetrics;
  const activityMetrics = kpis?.activityMetrics;

  const totalLeads = leadMetrics?.totalLeads ?? 0;
  const newLeads = leadMetrics?.newLeads ?? 0;
  const totalDeals = dealMetrics?.totalDeals ?? 0;
  const openDeals = dealMetrics?.openDeals ?? 0;
  const winRate = dealMetrics?.winRate ?? 0;
  const overdueTasks = activityMetrics?.tasksOverdue ?? 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* 1. Leads KPI */}
      <Card className="p-4 bg-card border-border shadow-xs hover:border-primary/40 transition-colors">
        <div className="flex items-center justify-between pb-2">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Total Leads
          </span>
          <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
            <Users className="h-4 w-4" />
          </div>
        </div>
        <div className="flex items-baseline justify-between pt-1">
          <span className="text-2xl font-black text-foreground tracking-tight">
            {totalLeads}
          </span>
          <Link
            href="/crm/leads"
            className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-0.5"
          >
            Manage <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          <span className="text-blue-600 dark:text-blue-400 font-semibold">
            {newLeads} Fresh
          </span>{" "}
          leads awaiting qualification
        </p>
      </Card>

      {/* 2. Deals Opportunity Pipeline */}
      <Card className="p-4 bg-card border-border shadow-xs hover:border-primary/40 transition-colors">
        <div className="flex items-center justify-between pb-2">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Commercial Deals
          </span>
          <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
            <Kanban className="h-4 w-4" />
          </div>
        </div>
        <div className="flex items-baseline justify-between pt-1">
          <span className="text-2xl font-black text-foreground tracking-tight">
            {totalDeals}
          </span>
          <Link
            href="/crm/deals"
            className="text-[11px] font-semibold text-amber-600 hover:underline flex items-center gap-0.5"
          >
            Pipeline <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          <span className="text-amber-600 dark:text-amber-400 font-semibold">
            {openDeals} Open
          </span>{" "}
          • Win Rate {winRate}%
        </p>
      </Card>

      {/* 3. Urgent / Overdue Tasks */}
      <Card className="p-4 bg-card border-border shadow-xs hover:border-rose-500/40 transition-colors">
        <div className="flex items-center justify-between pb-2">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Urgent Tasks
          </span>
          <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
            <AlertTriangle className="h-4 w-4" />
          </div>
        </div>
        <div className="flex items-baseline justify-between pt-1">
          <span className="text-2xl font-black text-rose-600 dark:text-rose-400 tracking-tight">
            {overdueTasks} Overdue
          </span>
          <Link
            href="/crm/tasks"
            className="text-[11px] font-semibold text-rose-600 hover:underline flex items-center gap-0.5"
          >
            Resolve <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          Assigned CRM tasks past due date
        </p>
      </Card>

      {/* 4. Workforce Total (HR authorized) or CRM Execution Velocity (CRM-only roles) */}
      {canViewDirectory ? (
        <Card className="p-4 bg-card border-border shadow-xs hover:border-emerald-500/40 transition-colors">
          <div className="flex items-center justify-between pb-2">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Directory Records
            </span>
            <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
              <UserCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between pt-1">
            <span className="text-2xl font-black text-foreground tracking-tight">
              {totalEmployees}
            </span>
            <Link
              href="/hr/employees"
              className="text-[11px] font-semibold text-emerald-600 hover:underline flex items-center gap-0.5"
            >
              Directory <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Active scoped employee profiles
          </p>
        </Card>
      ) : (
        <Card className="p-4 bg-card border-border shadow-xs hover:border-emerald-500/40 transition-colors">
          <div className="flex items-center justify-between pb-2">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Execution Rate
            </span>
            <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
              <UserCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between pt-1">
            <span className="text-2xl font-black text-foreground tracking-tight">
              {activityMetrics?.taskCompletionRate ?? 0}%
            </span>
            <Link
              href={reports.canView ? "/crm/reports" : "/crm/tasks"}
              className="text-[11px] font-semibold text-emerald-600 hover:underline flex items-center gap-0.5"
            >
              {reports.canView ? "Reports" : "Tasks"} <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {activityMetrics?.totalActivities ?? 0} logged CRM activities
          </p>
        </Card>
      )}
    </div>
  );
}
