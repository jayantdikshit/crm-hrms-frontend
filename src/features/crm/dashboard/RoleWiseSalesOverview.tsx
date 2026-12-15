"use client";

import React from "react";
import {
  Award,
  Briefcase,
  Building2,
  CheckCircle2,
  GitBranch,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { SalesDashboardData } from "@/features/dashboard/types";
import type { CrmDashboardPersona } from "@/hooks/usePermissions";

interface RoleWiseSalesOverviewProps {
  persona: CrmDashboardPersona;
  data: SalesDashboardData;
  formatMoney: (val?: number | null, curr?: string) => string;
  onDrillDown: (userId: string, mode: "SELF" | "SUBTREE") => void;
  activeCurrency?: string;
  isMixedCurrency?: boolean;
}

export function RoleWiseSalesOverview({
  persona,
  data,
  formatMoney,
  onDrillDown,
  activeCurrency,
  isMixedCurrency = false,
}: RoleWiseSalesOverviewProps) {
  const scopeCurrencyLabel = isMixedCurrency
    ? activeCurrency
      ? `Headline: ${activeCurrency} (Mixed Currencies)`
      : "Mixed Currencies"
    : activeCurrency || "";
  const isBusinessHead =
    persona === "BUSINESS_HEAD" || data.roleView === "BUSINESS_HEAD";
  const isSalesHead = persona === "SALES_HEAD" || data.roleView === "DEPARTMENT";
  const isSalesManager = persona === "SALES_MANAGER" || data.roleView === "TEAM";
  const isSalesExecutive =
    persona === "SALES_EXECUTIVE" || data.roleView === "PERSONAL";

  return (
    <div className="space-y-4">
      {/* BUSINESS HEAD: Complete Sales Org Command + Sales Head Branch Comparison */}
      {(isBusinessHead || persona === "SUPER_ADMIN") &&
        data.salesHeadComparison &&
        data.salesHeadComparison.length > 0 && (
          <Card className="border-indigo-500/30 bg-card shadow-xs">
            <CardHeader className="pb-3 border-b border-border/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-indigo-600" />
                  Sales Head Branch Performance ({data.salesHeadComparison.length})
                  {scopeCurrencyLabel && (
                    <Badge variant="secondary" className="text-[10px]">
                      {scopeCurrencyLabel}
                    </Badge>
                  )}
                </CardTitle>
                <Badge variant="outline" className="text-[11px]">
                  Click a Sales Head to inspect their reporting subtree
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-3 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[11px] uppercase text-muted-foreground border-b border-border">
                  <tr>
                    <th className="py-2 px-3">Sales Head</th>
                    <th className="py-2 px-3">Managers</th>
                    <th className="py-2 px-3">Team</th>
                    <th className="py-2 px-3">Open Pipeline</th>
                    <th className="py-2 px-3">Closed Revenue</th>
                    <th className="py-2 px-3">Win Rate</th>
                    <th className="py-2 px-3">Quota</th>
                    <th className="py-2 px-3 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.salesHeadComparison.map((sh) => (
                    <tr key={sh.salesHeadId} className="hover:bg-muted/20">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold">{sh.salesHeadName}</div>
                        <div className="text-[10px] text-muted-foreground">
                          {sh.email}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">{sh.managersCount}</td>
                      <td className="py-2.5 px-3">{sh.teamSize}</td>
                      <td className="py-2.5 px-3">
                        {formatMoney(sh.openPipelineValue)}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-emerald-600">
                        {formatMoney(sh.closedWonRevenue)}
                      </td>
                      <td className="py-2.5 px-3">{sh.winRate}%</td>
                      <td className="py-2.5 px-3">
                        {sh.quotaAttainmentPercent !== null
                          ? `${sh.quotaAttainmentPercent}%`
                          : "—"}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-[11px] gap-1"
                          onClick={() => onDrillDown(sh.salesHeadId, "SUBTREE")}
                        >
                          <GitBranch className="h-3 w-3" />
                          Drill Subtree
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}

      {/* SALES HEAD: Assigned Managers & Department Focus */}
      {isSalesHead && !isBusinessHead && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="p-3.5 border-blue-500/20 bg-blue-500/5">
            <div className="text-[11px] font-semibold uppercase text-muted-foreground flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-blue-600" />
              Assigned Managers
            </div>
            <div className="text-xl font-bold mt-1">
              {data.managerComparison?.length ?? 0}
            </div>
          </Card>
          <Card className="p-3.5 border-emerald-500/20 bg-emerald-500/5">
            <div className="text-[11px] font-semibold uppercase text-muted-foreground flex items-center gap-1.5">
              <Briefcase className="h-3.5 w-3.5 text-emerald-600" />
              Reporting Reps
            </div>
            <div className="text-xl font-bold mt-1">
              {data.teamPerformance?.length ?? 0}
            </div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[11px] font-semibold uppercase text-muted-foreground flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5 text-primary" />
              Weighted Pipeline{activeCurrency ? ` (${activeCurrency})` : ""}
            </div>
            <div className="text-xl font-bold mt-1">
              {formatMoney(data.kpis.weightedPipelineValue)}
            </div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[11px] font-semibold uppercase text-muted-foreground flex items-center gap-1.5">
              <Target className="h-3.5 w-3.5 text-amber-600" />
              Branch Attainment
            </div>
            <div className="text-xl font-bold mt-1">
              {data.kpis.quotaAttainmentPercent !== null
                ? `${data.kpis.quotaAttainmentPercent}%`
                : "No target"}
            </div>
          </Card>
        </div>
      )}

      {/* SALES MANAGER: Team Monitoring & Workload Strip */}
      {isSalesManager && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="p-3.5 border-primary/20 bg-primary/5">
            <div className="text-[11px] font-semibold uppercase text-muted-foreground flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-primary" />
              Direct Team Members
            </div>
            <div className="text-xl font-bold mt-1">
              {data.teamPerformance?.length ?? 0}
            </div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[11px] font-semibold uppercase text-muted-foreground flex items-center gap-1.5">
              <Award className="h-3.5 w-3.5 text-emerald-600" />
              Team Closed Revenue{activeCurrency ? ` (${activeCurrency})` : ""}
            </div>
            <div className="text-xl font-bold mt-1">
              {formatMoney(data.kpis.closedWonRevenue)}
            </div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[11px] font-semibold uppercase text-muted-foreground">
              Overdue Deals / Tasks
            </div>
            <div className="text-xl font-bold text-destructive mt-1">
              {data.kpis.overdueDealsCount} / {data.actionCenter.overdueTasksCount}
            </div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[11px] font-semibold uppercase text-muted-foreground">
              Pending Approvals
            </div>
            <div className="text-xl font-bold text-amber-600 mt-1">
              {data.kpis.pendingApprovalsCount}
            </div>
          </Card>
        </div>
      )}

      {/* SALES EXECUTIVE: Clean Personal Focus Strip */}
      {isSalesExecutive && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="p-3.5 border-emerald-500/20 bg-emerald-500/5">
            <div className="text-[11px] font-semibold uppercase text-muted-foreground flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              My Closed Revenue{activeCurrency ? ` (${activeCurrency})` : ""}
            </div>
            <div className="text-xl font-bold mt-1">
              {formatMoney(data.kpis.closedWonRevenue)}
            </div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[11px] font-semibold uppercase text-muted-foreground">
              My Open Pipeline{activeCurrency ? ` (${activeCurrency})` : ""}
            </div>
            <div className="text-xl font-bold mt-1">
              {formatMoney(data.kpis.totalPipelineValue)}
            </div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[11px] font-semibold uppercase text-muted-foreground">
              My Quota Target
            </div>
            <div className="text-xl font-bold mt-1">
              {data.kpis.quotaTarget !== null
                ? `${formatMoney(data.kpis.quotaTarget)} (${data.kpis.quotaAttainmentPercent ?? 0}%)`
                : "Not Assigned"}
            </div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[11px] font-semibold uppercase text-muted-foreground">
              Overdue / Closing Soon
            </div>
            <div className="text-xl font-bold mt-1">
              <span className="text-destructive">{data.kpis.overdueDealsCount}</span>
              {" / "}
              <span className="text-amber-600">{data.kpis.closingThisWeekCount}</span>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
