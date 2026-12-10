"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Calendar,
  FileText,
  IndianRupee,
  Loader2,
  RefreshCw,
  RotateCcw,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { ORG_LIST_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  getMySalaryAssignment,
  mySalaryKeys,
} from "@/features/hr/salary/salaryService";
import type { EmployeeSalarySnapshotComponent } from "@/features/hr/salary/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

function formatMoney(value?: number | null): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatCalculationRule(item: EmployeeSalarySnapshotComponent): string {
  if (item.calculationType === "PERCENTAGE") {
    const rawBasis = item.percentageOf ?? "";
    const basis =
      rawBasis === "BASIC"
        ? "Basic"
        : rawBasis === "BASIC_AND_DA"
          ? "Basic + DA"
          : rawBasis === "GROSS_SALARY" || rawBasis === "GROSS_EARNINGS"
            ? "Gross Salary"
            : rawBasis || "Gross Salary";
    return `${item.percentage ?? 0}% of ${basis}`;
  }
  if (item.calculationType === "BALANCE") {
    return "Balance Component";
  }
  return "Fixed";
}

function ComponentBreakdownTable({
  title,
  items,
  emptyLabel,
}: {
  title: string;
  items: EmployeeSalarySnapshotComponent[];
  emptyLabel: string;
}) {
  return (
    <Card className="border-border overflow-hidden">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-bold">{title}</CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        {items.length === 0 ? (
          <p className="text-xs text-muted-foreground py-3">{emptyLabel}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Component</th>
                  <th className="py-2 px-3 font-medium">Calculation</th>
                  <th className="py-2 px-3 font-medium text-right">Monthly</th>
                  <th className="py-2 pl-3 font-medium text-right">Annual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {items.map((item) => (
                  <tr key={`${item.componentId}-${item.code}`}>
                    <td className="py-2.5 pr-3">
                      <span className="font-medium text-foreground block">
                        {item.name}
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {item.code}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-muted-foreground">
                      {formatCalculationRule(item)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium text-foreground">
                      {formatMoney(item.monthlyAmount)}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono text-muted-foreground">
                      {formatMoney(item.annualAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export interface MySalarySectionProps {
  isSeparated?: boolean;
}

export function MySalarySection({ isSeparated = false }: MySalarySectionProps) {
  const { user, hasHrmsAccess } = useAuth();
  const [asOfDate, setAsOfDate] = React.useState("");

  const {
    data: salary,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: mySalaryKeys.current(user?.id, asOfDate || undefined),
    queryFn: ({ signal }) =>
      getMySalaryAssignment(asOfDate || undefined, { signal }),
    enabled: Boolean(user?.id && hasHrmsAccess),
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  const snapshot = salary?.salarySnapshot;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2 text-foreground">
            <Wallet className="h-5 w-5 text-primary" aria-hidden="true" />
            My Salary Structure
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            View your effective compensation structure, fixed and percentage
            earnings, deductions, and CTC breakdown.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="w-44">
            <Input
              label="Effective As Of"
              type="date"
              value={asOfDate}
              onChange={(e) => setAsOfDate(e.target.value)}
            />
          </div>
          {asOfDate && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setAsOfDate("")}
              className="gap-1"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Current
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-1.5"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </Button>
        </div>
      </div>

      {isSeparated && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs flex items-start gap-2.5">
          <FileText className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-foreground">
              Historical Compensation Record (Separated Account)
            </p>
            <p className="text-muted-foreground mt-0.5">
              Showing your salary assignment effective on{" "}
              {asOfDate || "your separation record"}. You can change{" "}
              <strong>Effective As Of</strong> to inspect earlier dates.
            </p>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Loading your salary assignment...</span>
        </div>
      ) : isError ? (
        <Card className="p-5 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2 text-xs text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {getErrorMessage(error, "Unable to load your salary assignment.")}
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => refetch()}
          >
            Retry
          </Button>
        </Card>
      ) : !salary || !snapshot ? (
        <Card className="p-6 text-center space-y-2 border-border">
          <IndianRupee
            className="h-8 w-8 mx-auto text-muted-foreground/60"
            aria-hidden="true"
          />
          <p className="text-sm font-semibold text-foreground">
            No Salary Assignment Found
          </p>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            {asOfDate
              ? `No salary structure assignment was effective on ${asOfDate}. Try resetting the date or selecting an active tenure date.`
              : "HR has not assigned an active salary structure to your employee profile yet."}
          </p>
        </Card>
      ) : (
        <>
          <Card className="p-4 border-border">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={salary.status === "ACTIVE" ? "success" : "secondary"}>
                  {salary.status}
                </Badge>
                <Badge variant="outline">
                  Basis: {salary.salaryBasis} ({salary.salaryFrequency})
                </Badge>
                <Badge variant="outline">
                  Structure v{salary.salaryStructureVersion}
                </Badge>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Effective:{" "}
                  <strong className="font-mono text-foreground">
                    {salary.effectiveFrom}
                  </strong>{" "}
                  to{" "}
                  <strong className="font-mono text-foreground">
                    {salary.effectiveTo || "Present"}
                  </strong>
                </span>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Card className="p-4 border-border">
              <p className="text-[11px] font-medium text-muted-foreground">
                Monthly Gross Salary
              </p>
              <p className="text-xl font-extrabold text-foreground mt-1 font-mono">
                {formatMoney(snapshot.grossSalaryMonthly)}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                Annual: {formatMoney(snapshot.grossSalaryAnnual)}
              </p>
            </Card>

            <Card className="p-4 border-border">
              <p className="text-[11px] font-medium text-muted-foreground">
                Estimated Monthly Net
              </p>
              <p className="text-xl font-extrabold text-emerald-600 mt-1 font-mono">
                {formatMoney(snapshot.estimatedNetSalaryMonthly)}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                Annual: {formatMoney(snapshot.estimatedNetSalaryAnnual)}
              </p>
            </Card>

            <Card className="p-4 border-border">
              <p className="text-[11px] font-medium text-muted-foreground">
                Employee Deductions (Monthly)
              </p>
              <p className="text-xl font-extrabold text-amber-600 mt-1 font-mono">
                {formatMoney(snapshot.totalEmployeeDeductionsMonthly)}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                Annual: {formatMoney(snapshot.totalEmployeeDeductionsAnnual)}
              </p>
            </Card>

            <Card className="p-4 border-border">
              <p className="text-[11px] font-medium text-muted-foreground">
                Annual CTC
              </p>
              <p className="text-xl font-extrabold text-primary mt-1 font-mono">
                {formatMoney(snapshot.totalCtcAnnual)}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                Monthly CTC: {formatMoney(snapshot.totalCtcMonthly)}
              </p>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ComponentBreakdownTable
              title="Earnings Components"
              items={snapshot.earnings || []}
              emptyLabel="No earnings components configured."
            />
            <ComponentBreakdownTable
              title="Employee Deductions"
              items={snapshot.employeeDeductions || []}
              emptyLabel="No recurring employee deductions in this structure."
            />
          </div>

          {(snapshot.employerContributions?.length ?? 0) > 0 && (
            <ComponentBreakdownTable
              title="Employer Contributions (Part of CTC)"
              items={snapshot.employerContributions}
              emptyLabel="No employer contributions configured."
            />
          )}
        </>
      )}
    </div>
  );
}
