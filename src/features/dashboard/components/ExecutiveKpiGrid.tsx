"use client";

import React from "react";
import {
  Users,
  Kanban,
  AlertTriangle,
  UserCheck,
  ArrowUpRight,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import Link from "next/link";
import type { DashboardKpiData } from "../types";

interface ExecutiveKpiGridProps {
  kpis: DashboardKpiData | null;
  totalEmployees: number;
  showDirectoryCard?: boolean;
  isLoading?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
}

export function ExecutiveKpiGrid({
  kpis,
  totalEmployees,
  showDirectoryCard = true,
  isLoading = false,
  errorMessage = null,
  onRetry,
}: ExecutiveKpiGridProps) {
  const { hasPermission } = useAuth();
  const canViewLeads = hasPermission("leads.view");
  const canViewDeals = hasPermission("deals.view");
  const canViewTasks = hasPermission("tasks.view");
  const canViewEmployees = hasPermission("employees.view");

  if (isLoading && !kpis && !errorMessage) {
    return (
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          showDirectoryCard ? "lg:grid-cols-4" : "lg:grid-cols-3"
        } gap-4`}
      >
        {Array.from({ length: showDirectoryCard ? 4 : 3 }).map((_, idx) => (
          <Card key={idx} className="p-4 bg-card border-border animate-pulse space-y-2.5">
            <div className="h-3 w-24 bg-muted rounded" />
            <div className="h-7 w-16 bg-muted rounded" />
            <div className="h-3 w-36 bg-muted rounded" />
          </Card>
        ))}
      </div>
    );
  }

  if (errorMessage && !kpis) {
    return (
      <Card className="p-4 border-destructive/40 bg-destructive/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs">
          <AlertCircle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold text-foreground">Unable to load CRM executive KPIs</p>
            <p className="text-muted-foreground">{errorMessage}</p>
          </div>
        </div>
        {onRetry && (
          <Button type="button" size="sm" variant="outline" onClick={onRetry} className="h-8 text-xs gap-1.5 shrink-0">
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        )}
      </Card>
    );
  }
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
    <div
      className={`grid grid-cols-1 sm:grid-cols-2 ${
        showDirectoryCard ? "lg:grid-cols-4" : "lg:grid-cols-3"
      } gap-4`}
    >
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
          {canViewLeads && (
            <Link
              href="/crm/leads"
              className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-0.5"
            >
              Manage <ArrowUpRight className="h-3 w-3" />
            </Link>
          )}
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
          {canViewDeals && (
            <Link
              href="/crm/deals"
              className="text-[11px] font-semibold text-amber-600 hover:underline flex items-center gap-0.5"
            >
              Pipeline <ArrowUpRight className="h-3 w-3" />
            </Link>
          )}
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
          {canViewTasks && (
            <Link
              href="/crm/tasks"
              className="text-[11px] font-semibold text-rose-600 hover:underline flex items-center gap-0.5"
            >
              Resolve <ArrowUpRight className="h-3 w-3" />
            </Link>
          )}
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          Assigned CRM tasks past due date
        </p>
      </Card>

      {/* 4. Workforce Total (Super Admin unified dashboard only; never rendered in CRM workspace) */}
      {showDirectoryCard && (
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
            {canViewEmployees && (
              <Link
                href="/hr/employees"
                className="text-[11px] font-semibold text-emerald-600 hover:underline flex items-center gap-0.5"
              >
                Directory <ArrowUpRight className="h-3 w-3" />
              </Link>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Active scoped employee profiles
          </p>
        </Card>
      )}
    </div>
  );
}
