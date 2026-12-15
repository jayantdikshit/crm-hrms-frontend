"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Target, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { getDashboardQuota } from "@/features/dashboard/dashboardService";
import type { AnalyticsQuotaComparisonData } from "@/features/dashboard/types";
import type { Employee } from "@/features/hr/employees/types";
import type { AssignableOwner } from "@/features/crm/companies/types";
import { formatCurrencyAmount } from "../utils/formatters";

const MONTH_OPTIONS = [
  { value: "", label: "Annual Target Only" },
  { value: "1", label: "January" },
  { value: "2", label: "February" },
  { value: "3", label: "March" },
  { value: "4", label: "April" },
  { value: "5", label: "May" },
  { value: "6", label: "June" },
  { value: "7", label: "July" },
  { value: "8", label: "August" },
  { value: "9", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

interface QuotaTargetComparisonPanelProps {
  defaultCurrency?: string;
  owners?: AssignableOwner[];
  employees?: Employee[];
  onAssignQuotaClick?: () => void;
  canManageTargets?: boolean;
  refreshSignal?: number;
}

export function QuotaTargetComparisonPanel({
  defaultCurrency = "INR",
  owners = [],
  employees = [],
  onAssignQuotaClick,
  canManageTargets = false,
  refreshSignal = 0,
}: QuotaTargetComparisonPanelProps) {
  const currentYear = new Date().getUTCFullYear();
  const [year, setYear] = useState<number>(currentYear);
  const [monthStr, setMonthStr] = useState<string>("");
  const [currency, setCurrency] = useState<string>(defaultCurrency || "INR");
  const [quotaData, setQuotaData] =
    useState<AnalyticsQuotaComparisonData | null>(null);
  const [loading, setLoading] = useState(false);

  const loadQuotas = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getDashboardQuota({
        year,
        ...(monthStr ? { month: Number(monthStr) } : {}),
        currency,
      });
      setQuotaData(res);
    } finally {
      setLoading(false);
    }
  }, [year, monthStr, currency]);

  useEffect(() => {
    void loadQuotas();
  }, [loadQuotas, refreshSignal]);

  // Dynamic hierarchy rollup computed strictly from the single selected period
  // (never double-counting Annual month:null + Monthly records together)
  const rollupSummary = useMemo(() => {
    const records = quotaData?.quotaRecords ?? [];
    if (records.length === 0) return null;

    const totalQuota = records.reduce(
      (sum, r) => sum + (r.quotaAmount ?? 0),
      0,
    );
    const totalRevenue = records.reduce(
      (sum, r) => sum + (r.actualRevenue ?? 0),
      0,
    );
    const overallAttainment =
      totalQuota > 0 ? Number(((totalRevenue / totalQuota) * 100).toFixed(2)) : null;

    // Optional manager rollup if owners or employees reporting hierarchy is available
    const ownerByUid = new Map<string, AssignableOwner>();
    for (const o of owners) {
      const uid = o.userId || o.id;
      if (uid) ownerByUid.set(uid, o);
    }
    const empByUid = new Map<string, Employee>();
    const empById = new Map<string, Employee>();
    for (const emp of employees) {
      empById.set(emp.id, emp);
      if (emp.userId) empByUid.set(emp.userId, emp);
    }
    const mgrGroups = new Map<
      string,
      { managerName: string; count: number; quota: number; revenue: number }
    >();
    const recByUid = new Map(records.map((r) => [r.userId, r]));

    for (const r of records) {
      const owner = ownerByUid.get(r.userId);
      const emp = empByUid.get(r.userId);
      const mgrEmp = emp?.reportingManagerId
        ? empById.get(emp.reportingManagerId)
        : undefined;
      const mgrKey = owner?.reportingManagerUserId || mgrEmp?.userId || "UNGROUPED";
      const mgrOwner = mgrKey !== "UNGROUPED" ? ownerByUid.get(mgrKey) : undefined;
      const mgrRec = mgrKey !== "UNGROUPED" ? recByUid.get(mgrKey) : undefined;
      const mgrLabel =
        mgrOwner?.name ||
        (mgrEmp ? `${mgrEmp.firstName} ${mgrEmp.lastName}`.trim() : null) ||
        mgrRec?.name ||
        "Direct / Top-Level";
      const grp = mgrGroups.get(mgrKey) || {
        managerName: mgrLabel,
        count: 0,
        quota: 0,
        revenue: 0,
      };
      grp.count += 1;
      grp.quota += r.quotaAmount ?? 0;
      grp.revenue += r.actualRevenue ?? 0;
      mgrGroups.set(mgrKey, grp);
    }

    return {
      totalQuota,
      totalRevenue,
      overallAttainment,
      managerGroups: Array.from(mgrGroups.entries()).map(([key, v]) => ({
        key,
        ...v,
        attainment:
          v.quota > 0 ? Number(((v.revenue / v.quota) * 100).toFixed(2)) : null,
      })),
    };
  }, [quotaData, owners, employees]);

  const hidden = quotaData?.financialDataHidden ?? false;

  return (
    <Card className="border-border bg-card shadow-xs">
      <CardHeader className="pb-3 border-b border-border/50">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <Target className="h-4 w-4 text-primary" />
              Sales Quota &amp; Attainment Comparison
            </CardTitle>
            <Badge variant="outline" className="text-[11px]">
              {monthStr
                ? `Monthly (${MONTH_OPTIONS.find((m) => m.value === monthStr)?.label} ${year})`
                : `Annual ${year}`}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={String(year)}
              onChange={(e) => setYear(Number(e.target.value))}
              aria-label="Quota Year"
              className="w-24"
            >
              {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </Select>
            <Select
              value={monthStr}
              onChange={(e) => setMonthStr(e.target.value)}
              aria-label="Quota Period Type"
              className="w-40"
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value || "ANNUAL"} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
            <Select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              aria-label="Quota Currency"
              className="w-24"
            >
              {["USD", "INR", "EUR", "GBP"].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void loadQuotas()}
              disabled={loading}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
            </Button>
            {canManageTargets && onAssignQuotaClick && (
              <Button type="button" size="sm" onClick={onAssignQuotaClick}>
                Assign Quota
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-4 space-y-4">
        {rollupSummary && !hidden && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-lg border border-border p-3 bg-muted/20">
              <div className="text-[11px] text-muted-foreground uppercase font-semibold">
                Scoped Team Quota Rollup
              </div>
              <div className="text-lg font-bold mt-0.5">
                {formatCurrencyAmount(rollupSummary.totalQuota, currency)}
              </div>
            </div>
            <div className="rounded-lg border border-border p-3 bg-muted/20">
              <div className="text-[11px] text-muted-foreground uppercase font-semibold">
                Closed Won Revenue ({currency})
              </div>
              <div className="text-lg font-bold text-emerald-600 mt-0.5">
                {formatCurrencyAmount(rollupSummary.totalRevenue, currency)}
              </div>
            </div>
            <div className="rounded-lg border border-border p-3 bg-muted/20">
              <div className="text-[11px] text-muted-foreground uppercase font-semibold">
                Combined Attainment
              </div>
              <div className="text-lg font-bold mt-0.5">
                {rollupSummary.overallAttainment !== null
                  ? `${rollupSummary.overallAttainment}%`
                  : "No target set"}
              </div>
            </div>
          </div>
        )}

        {rollupSummary &&
          rollupSummary.managerGroups.length > 1 &&
          !hidden && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" />
                Dynamic Team Rollup by Reporting Manager
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                {rollupSummary.managerGroups.map((g) => (
                  <div
                    key={g.key}
                    className="rounded-lg border border-border p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">
                        {g.managerName}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {g.count} members • Quota{" "}
                        {formatCurrencyAmount(g.quota, currency)}
                      </div>
                    </div>
                    <Badge variant="outline">
                      {g.attainment !== null ? `${g.attainment}%` : "—"}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-[11px] uppercase text-muted-foreground border-b border-border">
              <tr>
                <th className="py-2 px-3">Representative</th>
                <th className="py-2 px-3">Quota Target</th>
                <th className="py-2 px-3">Closed Revenue</th>
                <th className="py-2 px-3">Attainment</th>
                <th className="py-2 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {!quotaData || quotaData.quotaRecords.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-6 text-center text-muted-foreground"
                  >
                    {loading
                      ? "Loading target data..."
                      : "No sales targets configured for this period."}
                  </td>
                </tr>
              ) : (
                quotaData.quotaRecords.map((row) => (
                  <tr key={row.userId} className="hover:bg-muted/20">
                    <td className="py-2 px-3 font-semibold">{row.name}</td>
                    <td className="py-2 px-3">
                      {hidden
                        ? "Restricted"
                        : row.quotaAmount !== null
                          ? formatCurrencyAmount(row.quotaAmount, currency)
                          : "—"}
                    </td>
                    <td className="py-2 px-3">
                      {hidden
                        ? "Restricted"
                        : formatCurrencyAmount(row.actualRevenue, currency)}
                    </td>
                    <td className="py-2 px-3 font-semibold">
                      {hidden
                        ? "Restricted"
                        : row.attainmentPercent !== null
                          ? `${row.attainmentPercent}%`
                          : "—"}
                    </td>
                    <td className="py-2 px-3">
                      <Badge
                        variant={row.quotaExists ? "success" : "secondary"}
                      >
                        {row.quotaExists ? "Configured" : "Not Set"}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
