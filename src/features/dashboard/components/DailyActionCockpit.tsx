"use client";

import React from "react";
import {
  AlertCircle,
  Clock,
  PhoneCall,
  Calendar,
  FileText,
  Target,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import Link from "next/link";
import type { DailySummaryData } from "../types";

interface DailyActionCockpitProps {
  summary: DailySummaryData | null;
  isLoading?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
}

export function DailyActionCockpit({
  summary,
  isLoading = false,
  errorMessage = null,
  onRetry,
}: DailyActionCockpitProps) {
  const { hasPermission } = useAuth();
  const canViewTasks = hasPermission("tasks.view");
  const canViewLeads = hasPermission("leads.view");
  const canViewDeals = hasPermission("deals.view");
  const canViewActivities = hasPermission("activities.view");

  if (isLoading && !summary && !errorMessage) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="p-5 animate-pulse space-y-3">
          <div className="h-4 w-40 bg-muted rounded" />
          <div className="h-14 bg-muted rounded" />
          <div className="h-14 bg-muted rounded" />
        </Card>
        <Card className="lg:col-span-2 p-5 animate-pulse space-y-3">
          <div className="h-4 w-48 bg-muted rounded" />
          <div className="h-32 bg-muted rounded" />
        </Card>
      </div>
    );
  }

  if (errorMessage && !summary) {
    return (
      <Card className="p-4 border-destructive/40 bg-destructive/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs">
          <AlertCircle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold text-foreground">Unable to load Daily Focus &amp; Activity Stream</p>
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
  const overdueCount = summary?.tasksOverdue ?? 0;
  const tasksDueToday = summary?.tasksDueToday ?? 0;
  const followUpsDueToday = summary?.followUpsDueToday ?? 0;
  const stalledLeadsCount = summary?.leadsNeedingAttention ?? 0;
  const dealsClosingThisWeek = summary?.dealsExpectedToCloseThisWeek ?? 0;
  const activities = summary?.recentActivities ?? [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {/* Action Alerts Column (1/3) */}
      <Card className="border-border bg-card shadow-xs">
        <CardHeader className="pb-3 border-b border-border/40">
          <CardTitle className="text-sm font-bold flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4 text-amber-500" />
              Daily Focus &amp; Priority Cockpit
            </span>
            <Badge variant="outline" className="text-[10px]">
              {summary?.date ?? "Live"}
            </Badge>
          </CardTitle>
        </CardHeader>

        <CardContent className="pt-4 space-y-3">
          {/* Overdue Tasks Alert */}
          <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/5 flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <h5 className="text-xs font-bold text-rose-700 dark:text-rose-300">
                {overdueCount} Overdue Tasks ({tasksDueToday} due today)
              </h5>
              <p className="text-[11px] text-muted-foreground">
                Follow-ups due today: {followUpsDueToday}
              </p>
            </div>
            {canViewTasks && (
              <Link
                href="/crm/tasks"
                className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline shrink-0"
              >
                Resolve
              </Link>
            )}
          </div>

          {/* Stalled Leads Alert */}
          <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/5 flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <h5 className="text-xs font-bold text-amber-700 dark:text-amber-300">
                {stalledLeadsCount} Leads Needing Attention
              </h5>
              <p className="text-[11px] text-muted-foreground">
                Scoped leads awaiting logged outreach.
              </p>
            </div>
            {canViewLeads && (
              <Link
                href="/crm/leads"
                className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline shrink-0"
              >
                Review
              </Link>
            )}
          </div>

          {/* Deals Expected to Close This Week */}
          <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <h5 className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <Target className="h-3.5 w-3.5" />
                {dealsClosingThisWeek} Deals Closing This Week
              </h5>
              <p className="text-[11px] text-muted-foreground">
                Open deals with expected close date in next 7 days.
              </p>
            </div>
            {canViewDeals && (
              <Link
                href="/crm/deals"
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline shrink-0"
              >
                Open Deals
              </Link>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Live Activity Timeline Column (2/3) */}
      <Card className="lg:col-span-2 border-border bg-card shadow-xs">
        <CardHeader className="pb-3 border-b border-border/40">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-bold flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-primary" />
              Recent Commercial Activity Stream
            </CardTitle>
            {canViewActivities && (
              <Link
                href="/crm/activities"
                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
              >
                Full Timeline <ExternalLink className="h-3 w-3" />
              </Link>
            )}
          </div>
        </CardHeader>

        <CardContent className="pt-3">
          {activities.length > 0 ? (
            <div className="divide-y divide-border/50">
              {activities.map((act) => {
                const isCall = act.type === "CALL";
                const isMeeting = act.type === "MEETING";
                return (
                  <div
                    key={act._id}
                    className="py-2.5 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="flex items-start gap-2.5">
                      <div
                        className={`p-1.5 rounded-md mt-0.5 ${
                          isCall
                            ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400"
                            : isMeeting
                            ? "bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {isCall ? (
                          <PhoneCall className="h-3.5 w-3.5" />
                        ) : isMeeting ? (
                          <Calendar className="h-3.5 w-3.5" />
                        ) : (
                          <FileText className="h-3.5 w-3.5" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-foreground">
                            {act.subject}
                          </span>
                          <Badge variant="outline" className="text-[10px] py-0 px-1">
                            {act.entityType}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Outcome:{" "}
                          <span className="font-medium text-foreground">
                            {act.outcome || "RECORDED"}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[10px] text-muted-foreground">
                        {new Date(act.activityDate).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-muted-foreground">
              No recent activities recorded within your scope.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
