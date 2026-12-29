"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  TrendingUp,
  Users,
  DollarSign,
  Target,
  BarChart2,
  Download,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { usePermissions } from "@/hooks/usePermissions";
import { useWorkspace } from "@/hooks/useWorkspace";
import { isCrmWorkspaceActive } from "@/lib/workspace/workspaceState";
import { crmKeys } from "@/features/crm/crmQueryKeys";
import {
  getDashboardForecast,
  getDashboardPerformance,
  getDashboardConversion,
  exportAnalyticsReport,
  getSalesDashboard,
  getFunnelData,
  getLeaderboard,
} from "@/features/dashboard/dashboardService";
import { exportDealsCsv } from "@/features/crm/deals/dealsService";
import {
  exportTasksCsv,
  getTasksProductivityDashboard,
} from "@/features/crm/tasks/tasksService";
import dynamic from "next/dynamic";
import { exportActivitiesCsv } from "@/features/crm/activities/activitiesService";

const SalesDealsDashboard = dynamic(() =>
  import("@/features/crm/dashboard/SalesDealsDashboard").then(
    (m) => m.SalesDealsDashboard,
  ),
);
const ProductsAnalyticsDashboard = dynamic(() =>
  import("@/features/crm/dashboard/ProductsAnalyticsDashboard").then(
    (m) => m.ProductsAnalyticsDashboard,
  ),
);
import {
  formatCurrencyAmount,
  formatEnumLabel,
  formatMultiCurrencyTotal,
} from "@/features/crm/utils/formatters";

export default function ReportsPage() {
  const {
    user,
    crmScopeKey,
    deals: dealPerms,
    tasks: taskPerms,
    activities: activityPerms,
    reports: reportPerms,
    salesTargets,
    isSuperAdmin,
  } = usePermissions();
  const { effectiveWorkspace, canAccessCrmWorkspace, isResolvingWorkspace } =
    useWorkspace();
  const crmWorkspaceActive = isCrmWorkspaceActive({
    isSuperAdmin,
    canAccessCrmWorkspace,
    effectiveWorkspace,
  });
  const canViewCrmReports =
    isSuperAdmin || reportPerms.canView || salesTargets.canView;
  const reportsEnabled = crmWorkspaceActive && canViewCrmReports;
  const [exporting, setExporting] = React.useState(false);
  const [exportingTasks, setExportingTasks] = React.useState(false);
  const [exportingActivities, setExportingActivities] = React.useState(false);
  const [analyticsEntity, setAnalyticsEntity] = React.useState<
    "leads" | "deals" | "activities" | "tasks"
  >("deals");
  const [analyticsFormat, setAnalyticsFormat] = React.useState<"csv" | "xlsx">(
    "csv",
  );
  const [exportingAnalytics, setExportingAnalytics] = React.useState(false);

  const {
    data: salesDash,
    isLoading,
    isError: isSalesDashError,
    error: salesDashError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: crmKeys.report("reports-sales-dashboard", user?.id, crmScopeKey),
    queryFn: () => getSalesDashboard({ period: "month" }),
    enabled: reportsEnabled,
  });

  const {
    data: forecast,
    isError: isForecastError,
    refetch: refetchForecast,
  } = useQuery({
    queryKey: crmKeys.report("reports-forecast", user?.id, crmScopeKey),
    queryFn: () => getDashboardForecast(),
    enabled: reportsEnabled,
  });

  const {
    data: funnel,
    isError: isFunnelError,
    error: funnelError,
    refetch: refetchFunnel,
  } = useQuery({
    queryKey: crmKeys.report("reports-funnel", user?.id, crmScopeKey),
    queryFn: () => getFunnelData(),
    enabled: reportsEnabled,
  });

  const {
    data: leaderboard,
    isError: isLeaderboardError,
    error: leaderboardError,
    refetch: refetchLeaderboard,
  } = useQuery({
    queryKey: crmKeys.report("reports-leaderboard", user?.id, crmScopeKey),
    queryFn: () => getLeaderboard(),
    enabled: reportsEnabled,
  });

  const { data: productivity, refetch: refetchProductivity } = useQuery({
    queryKey: crmKeys.report("reports-tasks-productivity", user?.id, crmScopeKey),
    queryFn: () => getTasksProductivityDashboard(),
    enabled: reportsEnabled,
  });

  const { data: conversion, refetch: refetchConversion } = useQuery({
    queryKey: ["reports-conversion", user?.id, crmScopeKey],
    queryFn: () => getDashboardConversion(),
    enabled: reportsEnabled && (isSuperAdmin || reportPerms.canView),
  });

  const { data: performance, refetch: refetchPerformance } = useQuery({
    queryKey: ["reports-performance", user?.id, crmScopeKey],
    queryFn: () => getDashboardPerformance({ granularity: "month" }),
    enabled: reportsEnabled && (isSuperAdmin || reportPerms.canView),
  });

  const handleExportAnalytics = async () => {
    setExportingAnalytics(true);
    try {
      await exportAnalyticsReport({
        entity: analyticsEntity,
        format: analyticsFormat,
      });
      toast.success(
        `Exported ${analyticsEntity} report (${analyticsFormat.toUpperCase()})`,
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to export analytics report",
      );
    } finally {
      setExportingAnalytics(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      await exportDealsCsv();
      toast.success("Deals analytics CSV exported");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to export CSV");
    } finally {
      setExporting(false);
    }
  };

  const handleExportTasks = async () => {
    setExportingTasks(true);
    try {
      await exportTasksCsv();
      toast.success("Tasks CSV downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to export tasks CSV");
    } finally {
      setExportingTasks(false);
    }
  };

  const handleExportActivities = async () => {
    setExportingActivities(true);
    try {
      await exportActivitiesCsv();
      toast.success("Activities CSV downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to export activities CSV");
    } finally {
      setExportingActivities(false);
    }
  };

  if (!crmWorkspaceActive && (isResolvingWorkspace || canAccessCrmWorkspace)) {
    return (
      <div className="p-6">
        <Card className="p-6 text-xs text-muted-foreground">
          Preparing CRM Reports workspace…
        </Card>
      </div>
    );
  }

  if (!reportsEnabled) {
    return (
      <div className="p-6">
        <Card className="p-6">
          <CardTitle className="text-base">Restricted Commercial Reports</CardTitle>
          <p className="text-xs text-muted-foreground mt-2">
            You do not have CRM analytics permissions or an active CRM workspace to view commercial sales revenue reports.
          </p>
        </Card>
      </div>
    );
  }

  const hidden = salesDash?.financialDataHidden ?? false;
  const currencyBreakdown = salesDash?.currencyBreakdown ?? [];
  const hasMixedCurrencies = currencyBreakdown.length > 1;
  const currency =
    salesDash?.period.currency && salesDash.period.currency !== "ALL"
      ? salesDash.period.currency
      : currencyBreakdown.length === 1
        ? currencyBreakdown[0].currency
        : "";
  const formatMoney = (val?: number | null, curr?: string) =>
    hidden || val === null || val === undefined
      ? "Restricted"
      : formatMultiCurrencyTotal(val, curr !== undefined ? curr : currency);
  const forecastCurrency =
    forecast?.currency && forecast.currency !== "ALL"
      ? forecast.currency
      : currency;
  const forecastCurrencyEntries = Object.entries(
    forecast?.weightedByCurrency ?? {},
  ).filter(([, amt]) => typeof amt === "number");

  const leadStages = funnel?.leadFunnel?.stages ?? [];
  const rankings = leaderboard?.rankings ?? [];

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Analytics &amp; Executive Reports
            </h1>
            {salesDash && (
              <Badge variant="outline" className="text-[11px]">
                {formatEnumLabel(salesDash.scopeLevel)} Scope
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Live MongoDB pipeline performance, conversion telemetry, weighted forecasts, and role-scoped attainment.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void Promise.all([
                refetch(),
                refetchForecast(),
                refetchFunnel(),
                refetchLeaderboard(),
                refetchProductivity(),
                ...(isSuperAdmin || reportPerms.canView
                  ? [refetchConversion(), refetchPerformance()]
                  : []),
              ]);
            }}
            disabled={isFetching}
            className="gap-1.5"
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          {(isSuperAdmin || reportPerms.canExport) && (
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Analytics export entity"
                value={analyticsEntity}
                onChange={(e) =>
                  setAnalyticsEntity(
                    e.target.value as "leads" | "deals" | "activities" | "tasks",
                  )
                }
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              >
                <option value="deals">Deals</option>
                <option value="leads">Leads</option>
                <option value="tasks">Tasks</option>
                <option value="activities">Activities</option>
              </select>
              <select
                aria-label="Analytics export format"
                value={analyticsFormat}
                onChange={(e) =>
                  setAnalyticsFormat(e.target.value as "csv" | "xlsx")
                }
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              >
                <option value="csv">CSV</option>
                <option value="xlsx">XLSX</option>
              </select>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleExportAnalytics()}
                disabled={exportingAnalytics}
                className="gap-1.5"
              >
                <Download className="h-4 w-4" />
                {exportingAnalytics ? "Exporting..." : "Analytics Export"}
              </Button>
            </div>
          )}
          {(isSuperAdmin || dealPerms.canExport) && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void handleExportCsv()}
              disabled={exporting}
              className="gap-1.5"
            >
              <Download className="h-4 w-4" />
              {exporting ? "Exporting..." : "Export Deals (CSV)"}
            </Button>
          )}
        </div>
      </div>

      {/* Top Live KPI Cards */}
      {isSalesDashError && !salesDash && (
        <Card className="p-4 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-3 text-xs">
          <span className="text-destructive font-medium">
            {salesDashError instanceof Error
              ? salesDashError.message
              : "Failed to load executive revenue summary."}
          </span>
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            Retry
          </Button>
        </Card>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Closed Won Revenue{currency ? ` (${currency})` : ""}
            </CardTitle>
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">
              {isLoading ? "…" : formatMoney(salesDash?.kpis.closedWonRevenue ?? 0)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {salesDash?.kpis.wonDeals ?? 0} won deals • Avg cycle {salesDash?.kpis.avgSalesCycleDays ?? 0}d
            </p>
            {hasMixedCurrencies && !hidden && (
              <p className="text-[10px] text-amber-600 mt-1">
                Mixed currencies ({currency || "Multi"}):{" "}
                {currencyBreakdown
                  .map((cb) => `${cb.currency}: ${formatCurrencyAmount(cb.wonAmount, cb.currency)}`)
                  .join(" • ")}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Weighted Pipeline Forecast{currency ? ` (${currency})` : ""}
            </CardTitle>
            <Target className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">
              {isLoading ? "…" : formatMoney(salesDash?.kpis.weightedPipelineValue ?? 0)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Raw: {formatMoney(salesDash?.kpis.totalPipelineValue ?? 0)} ({salesDash?.kpis.openDeals ?? 0} open)
            </p>
            {hasMixedCurrencies && !hidden && (
              <p className="text-[10px] text-muted-foreground mt-1">
                Open by currency:{" "}
                {currencyBreakdown
                  .map((cb) => `${cb.currency}: ${formatCurrencyAmount(cb.openAmount, cb.currency)}`)
                  .join(" • ")}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Quarter Forecast ({forecast?.forecastPeriod || "Current"})
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            {isForecastError && !forecast ? (
              <div className="flex items-center justify-between gap-2 text-xs text-destructive">
                <span>Forecast unavailable</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void refetchForecast()}
                  className="h-7 px-2 text-xs"
                >
                  Retry
                </Button>
              </div>
            ) : (
              <>
                <div className="text-2xl font-bold text-foreground">
                  {forecast
                    ? formatMoney(forecast.weightedForecast, forecastCurrency)
                    : formatMoney(0, forecastCurrency)}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Confidence: {forecast?.confidence ?? "N/A"} • Closing Qtr: {forecast?.closingThisQuarter.count ?? 0}
                </p>
                {forecastCurrencyEntries.length > 1 && !hidden && (
                  <p className="text-[10px] text-amber-600 mt-1">
                    By currency:{" "}
                    {forecastCurrencyEntries
                      .map(([curr, amt]) => `${curr}: ${formatCurrencyAmount(amt, curr)}`)
                      .join(" • ")}
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Deal Win Rate
            </CardTitle>
            <Users className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">
              {salesDash?.kpis.winRate ?? 0}%
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Won {salesDash?.kpis.wonDeals ?? 0} / Lost {salesDash?.kpis.lostDeals ?? 0} closed deals
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Full Role-Scoped Sales & Deals Dashboard */}
      <SalesDealsDashboard />

      {/* Lead Conversion Funnel & Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <BarChart2 className="h-4 w-4 text-primary" /> Lead Funnel Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {isFunnelError && !funnel ? (
              <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 flex items-center justify-between gap-3 text-xs">
                <span className="text-destructive">
                  {funnelError instanceof Error
                    ? funnelError.message
                    : "Unable to load lead funnel data."}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void refetchFunnel()}
                  className="h-7 px-2.5 text-xs shrink-0"
                >
                  Retry
                </Button>
              </div>
            ) : leadStages.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">
                No lead records found inside your data scope.
              </p>
            ) : (
              leadStages.map((s) => (
                <div key={s.stage} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-foreground">{formatEnumLabel(s.stage)}</span>
                    <span className="text-muted-foreground">
                      {s.count} leads ({s.percentOfTotal}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all"
                      style={{ width: `${Math.max(s.percentOfTotal, s.count > 0 ? 5 : 0)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold flex items-center justify-between">
              <span>Live Sales Leaderboard</span>
              <Link href="/crm/deals" className="text-xs text-primary hover:underline">
                View Pipeline
              </Link>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {isLeaderboardError && !leaderboard ? (
              <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 flex items-center justify-between gap-3 text-xs">
                <span className="text-destructive">
                  {leaderboardError instanceof Error
                    ? leaderboardError.message
                    : "Unable to load sales leaderboard."}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void refetchLeaderboard()}
                  className="h-7 px-2.5 text-xs shrink-0"
                >
                  Retry
                </Button>
              </div>
            ) : rankings.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">
                No leaderboard activity recorded yet.
              </p>
            ) : (
              rankings.map((rep) => (
                <div
                  key={rep.userId}
                  className="flex items-center justify-between text-xs p-2 rounded-md border border-border/50"
                >
                  <div>
                    <span className="font-semibold text-foreground">
                      #{rep.rank} {rep.name}
                    </span>
                    <span className="text-muted-foreground ml-2">
                      {rep.activitiesCompleted} activities • {rep.leadsConverted} won leads
                    </span>
                  </div>
                  <div className="text-right font-semibold">
                    {rep.dealsWon} won (
                    {rep.revenueByCurrency && Object.keys(rep.revenueByCurrency).length > 1
                      ? Object.entries(rep.revenueByCurrency)
                          .map(([c, amt]) => formatCurrencyAmount(amt, c))
                          .join(" + ")
                      : formatMoney(
                          rep.revenueGenerated,
                          rep.currency || leaderboard?.currency,
                        )}
                    )
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Module 5.8: Sales Task & Activity Productivity Report */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-border/60">
          <div>
            <CardTitle className="text-sm font-semibold">
              CRM Tasks &amp; Activity Execution Report ({productivity?.scopeLevel ?? "SCOPED"})
            </CardTitle>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Completion Rate: {productivity?.summary.completionRate ?? 0}% • Overdue Tasks:{" "}
              {productivity?.summary.overdueCount ?? 0} • Due Today:{" "}
              {productivity?.summary.dueTodayCount ?? 0}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(isSuperAdmin || taskPerms.canExport) && (
              <Button
                size="sm"
                variant="outline"
                disabled={exportingTasks}
                onClick={() => void handleExportTasks()}
              >
                <Download className="h-3.5 w-3.5 mr-1.5" />
                {exportingTasks ? "Exporting..." : "Export Tasks CSV"}
              </Button>
            )}
            {(isSuperAdmin || activityPerms.canExport) && (
              <Button
                size="sm"
                variant="outline"
                disabled={exportingActivities}
                onClick={() => void handleExportActivities()}
              >
                <Download className="h-3.5 w-3.5 mr-1.5" />
                {exportingActivities ? "Exporting..." : "Export Activities CSV"}
              </Button>
            )}
            <Link href="/crm/tasks">
              <Button size="sm">Open Tasks Workspace</Button>
            </Link>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                <th className="p-3">Representative</th>
                <th className="p-3 text-right">Open Tasks</th>
                <th className="p-3 text-right">Overdue</th>
                <th className="p-3 text-right">Completed</th>
                <th className="p-3 text-right">Activities (7d)</th>
                <th className="p-3 text-right">Calls / Meetings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {(productivity?.teamWorkload ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-5 text-center text-muted-foreground">
                    No activity metrics available in current scope.
                  </td>
                </tr>
              ) : (
                productivity!.teamWorkload.map((row) => (
                  <tr key={row.userId}>
                    <td className="p-3 font-medium">
                      {row.name}
                      <span className="block text-[10px] text-muted-foreground">{row.email}</span>
                    </td>
                    <td className="p-3 text-right">{row.openTasks}</td>
                    <td className="p-3 text-right text-rose-600 font-semibold">{row.overdueTasks}</td>
                    <td className="p-3 text-right text-emerald-600 font-semibold">{row.completedTasks}</td>
                    <td className="p-3 text-right">{row.activitiesLast7Days}</td>
                    <td className="p-3 text-right">
                      {row.callsLogged} / {row.meetingsHeld}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {(conversion || performance) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {conversion && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-semibold">
                  Lead Conversion Telemetry
                </CardTitle>
                <p className="text-[11px] text-muted-foreground">
                  Qualified Rate: {conversion.leadToQualifiedRate}% • Won Rate:{" "}
                  {conversion.leadToWonRate}%
                </p>
              </CardHeader>
              <CardContent className="space-y-2">
                {conversion.conversionBySource.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">
                    No lead source conversion data in current scope.
                  </p>
                ) : (
                  conversion.conversionBySource.map((item) => (
                    <div
                      key={item.source}
                      className="flex items-center justify-between text-xs border-b border-border/40 pb-1.5 last:border-b-0"
                    >
                      <span className="font-medium">
                        {formatEnumLabel(item.source)}
                      </span>
                      <span className="text-muted-foreground">
                        {item.wonDeals}/{item.totalLeads} won ({item.conversionRate}%)
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          )}
          {performance && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-semibold">
                  Monthly Performance Trends ({performance.granularity})
                </CardTitle>
                <p className="text-[11px] text-muted-foreground">
                  Peak Period: {performance.summary.peakPeriod || "N/A"} •{" "}
                  {performance.financialDataHidden
                    ? "Revenue Restricted"
                    : performance.isMixedCurrency
                      ? `Mixed currencies (${performance.currencies.join(", ")})`
                      : `Currency: ${performance.currency}`}
                </p>
              </CardHeader>
              <CardContent className="space-y-2">
                {performance.trends.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">
                    No closed deal performance trends recorded yet.
                  </p>
                ) : (
                  performance.trends.slice(-6).map((row) => {
                    const multiEntries = Object.entries(
                      row.revenueByCurrency ?? {},
                    );
                    const revenueLabel = performance.financialDataHidden
                      ? "Restricted"
                      : multiEntries.length > 1
                        ? multiEntries
                            .map(
                              ([curr, amt]) =>
                                `${curr}: ${formatCurrencyAmount(amt, curr)}`,
                            )
                            .join(" • ")
                        : formatMoney(
                            row.revenueWon,
                            multiEntries[0]?.[0] || performance.currency,
                          );
                    return (
                      <div
                        key={row.period}
                        className="flex items-center justify-between text-xs border-b border-border/40 pb-1.5 last:border-b-0"
                      >
                        <span className="font-mono font-medium">
                          {row.period}
                        </span>
                        <span className="text-muted-foreground">
                          {row.dealsWon}/{row.dealsCreated} won • {revenueLabel}
                        </span>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Module 5.9: Role-Scoped Products & CPQ Performance */}
      <ProductsAnalyticsDashboard />
    </div>
  );
}
