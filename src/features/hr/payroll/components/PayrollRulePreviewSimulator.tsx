"use client";

import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import {
  AlertCircle,
  Calculator,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAllSalaryComponentsLookupQuery } from "@/features/hr/salary/hooks/useSalaryQueries";
import { calculatePayrollConfigPreview } from "@/features/hr/payroll/payrollPeriodService";
import type {
  CalculatePayrollConfigPreviewInput,
  PayrollConfigPreviewCalculationType,
  PayrollConfigPreviewComponentInput,
  PayrollConfigPreviewResult,
} from "@/features/hr/payroll/payrollPeriodTypes";
import { formatMoneyString } from "@/features/hr/payroll/utils/payrollFormatters";

interface SimulatorRow {
  rowKey: string;
  componentId: string;
  calculationType: PayrollConfigPreviewCalculationType;
  amount: string;
  percentage: string;
  percentageOf: string;
}

export interface PayrollRulePreviewSimulatorProps {
  canViewSettings: boolean;
}

const PERCENTAGE_BASIS_PRESETS = [
  { value: "BASIC", label: "BASIC" },
  { value: "BASIC_AND_DA", label: "BASIC_AND_DA" },
  { value: "GROSS_EARNINGS", label: "GROSS_EARNINGS" },
  { value: "GROSS_SALARY", label: "GROSS_SALARY" },
];

export function PayrollRulePreviewSimulator({
  canViewSettings,
}: PayrollRulePreviewSimulatorProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [rows, setRows] = React.useState<SimulatorRow[]>([
    {
      rowKey: "row-1",
      componentId: "",
      calculationType: "FIXED",
      amount: "30000",
      percentage: "",
      percentageOf: "BASIC",
    },
  ]);
  const [totalDaysInPeriod, setTotalDaysInPeriod] = React.useState("30");
  const [payableDays, setPayableDays] = React.useState("30");
  const [previewError, setPreviewError] = React.useState<string | null>(null);
  const [previewResult, setPreviewResult] =
    React.useState<PayrollConfigPreviewResult | null>(null);

  const componentsQ = useAllSalaryComponentsLookupQuery(
    canViewSettings && isOpen,
  );
  const activeComponents = React.useMemo(
    () => (componentsQ.data?.data ?? []).filter((c) => c.isActive),
    [componentsQ.data?.data],
  );

  const previewMutation = useMutation({
    mutationFn: (dto: CalculatePayrollConfigPreviewInput) =>
      calculatePayrollConfigPreview(dto),
    onSuccess: (res) => {
      setPreviewError(null);
      setPreviewResult(res);
    },
    onError: (err) => {
      setPreviewResult(null);
      setPreviewError(
        getErrorMessage(err, "Unable to compute payroll calculation preview."),
      );
    },
  });

  const handleAddRow = () => {
    setRows((prev) => [
      ...prev,
      {
        rowKey: `row-${Date.now()}-${prev.length + 1}`,
        componentId: "",
        calculationType: "PERCENTAGE",
        amount: "",
        percentage: "50",
        percentageOf: "BASIC",
      },
    ]);
  };

  const handleRemoveRow = (rowKey: string) => {
    setRows((prev) =>
      prev.length > 1 ? prev.filter((r) => r.rowKey !== rowKey) : prev,
    );
  };

  const handleRunPreview = () => {
    setPreviewError(null);
    const parsedComponents: PayrollConfigPreviewComponentInput[] = [];
    for (const row of rows) {
      if (!row.componentId) {
        setPreviewError("Select a salary component for every simulator line.");
        return;
      }
      if (row.calculationType === "FIXED") {
        const amt = Number(row.amount);
        if (!Number.isFinite(amt) || amt < 0) {
          setPreviewError("Fixed component amounts must be >= 0.");
          return;
        }
        parsedComponents.push({
          componentId: row.componentId,
          calculationType: "FIXED",
          amount: amt,
        });
      } else {
        const pct = Number(row.percentage);
        if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
          setPreviewError("Percentage rates must be between 0 and 100.");
          return;
        }
        const basis = row.percentageOf.trim().toUpperCase();
        if (!basis) {
          setPreviewError("Percentage basis or component code is required.");
          return;
        }
        parsedComponents.push({
          componentId: row.componentId,
          calculationType: "PERCENTAGE",
          percentage: pct,
          percentageOf: basis,
        });
      }
    }

    const totalDaysNum = totalDaysInPeriod.trim()
      ? Number(totalDaysInPeriod)
      : undefined;
    const payableDaysNum = payableDays.trim() ? Number(payableDays) : undefined;

    previewMutation.mutate({
      components: parsedComponents,
      ...(totalDaysNum !== undefined ? { totalDaysInPeriod: totalDaysNum } : {}),
      ...(payableDaysNum !== undefined ? { payableDays: payableDaysNum } : {}),
    });
  };

  if (!canViewSettings) return null;

  return (
    <Card className="border-border">
      <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
        <div>
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <Calculator className="h-4 w-4 text-primary" />
            Calculation Rule &amp; Proration Simulator
          </CardTitle>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Test saved payroll settings, proration policies, rounding, and component order using the server preview engine without saving records.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setIsOpen((v) => !v)}
          className="h-8 text-xs gap-1"
        >
          {isOpen ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" /> Hide Simulator
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" /> Open Simulator
            </>
          )}
        </Button>
      </CardHeader>

      {isOpen && (
        <CardContent className="pt-2 space-y-4 text-xs border-t border-border/60">
          {componentsQ.isError && (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center justify-between gap-2 text-destructive"
            >
              <span>
                {getErrorMessage(
                  componentsQ.error,
                  "Unable to load active salary components.",
                )}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs shrink-0"
                onClick={() => void componentsQ.refetch()}
              >
                Retry
              </Button>
            </div>
          )}

          {previewError && (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-start gap-2 text-destructive"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{previewError}</span>
            </div>
          )}

          <div className="space-y-2.5">
            {rows.map((row, idx) => (
              <div
                key={row.rowKey}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end rounded-lg border border-border/70 bg-muted/15 p-2.5"
              >
                <div className="sm:col-span-4">
                  <Select
                    label={idx === 0 ? "Salary Component" : undefined}
                    aria-label={`Simulator component ${idx + 1}`}
                    value={row.componentId}
                    onChange={(e) => {
                      const compId = e.target.value;
                      const master = activeComponents.find((c) => c.id === compId);
                      setRows((prev) =>
                        prev.map((r) =>
                          r.rowKey === row.rowKey
                            ? {
                                ...r,
                                componentId: compId,
                                calculationType:
                                  master?.calculationType === "PERCENTAGE"
                                    ? "PERCENTAGE"
                                    : master?.calculationType === "FIXED"
                                      ? "FIXED"
                                      : r.calculationType,
                                amount:
                                  master?.defaultValue !== null &&
                                  master?.defaultValue !== undefined
                                    ? String(master.defaultValue)
                                    : r.amount,
                                percentageOf:
                                  master?.percentageOf ?? r.percentageOf,
                              }
                            : r,
                        ),
                      );
                    }}
                    options={[
                      {
                        value: "",
                        label: componentsQ.isLoading
                          ? "Loading components..."
                          : "Select component...",
                      },
                      ...activeComponents.map((c) => ({
                        value: c.id,
                        label: `${c.name} (${c.code}) — ${c.type}`,
                      })),
                    ]}
                  />
                </div>

                <div className="sm:col-span-2">
                  <Select
                    label={idx === 0 ? "Method" : undefined}
                    aria-label={`Simulator calculation method ${idx + 1}`}
                    value={row.calculationType}
                    onChange={(e) => {
                      const nextMethod = e.target
                        .value as PayrollConfigPreviewCalculationType;
                      setRows((prev) =>
                        prev.map((r) =>
                          r.rowKey === row.rowKey
                            ? { ...r, calculationType: nextMethod }
                            : r,
                        ),
                      );
                    }}
                    options={[
                      { value: "FIXED", label: "FIXED" },
                      { value: "PERCENTAGE", label: "PERCENTAGE" },
                    ]}
                  />
                </div>

                {row.calculationType === "FIXED" ? (
                  <div className="sm:col-span-5">
                    <Input
                      label={idx === 0 ? "Fixed Amount" : undefined}
                      type="number"
                      min={0}
                      step="0.01"
                      value={row.amount}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((r) =>
                            r.rowKey === row.rowKey
                              ? { ...r, amount: e.target.value }
                              : r,
                          ),
                        )
                      }
                    />
                  </div>
                ) : (
                  <>
                    <div className="sm:col-span-2">
                      <Input
                        label={idx === 0 ? "Percent %" : undefined}
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        value={row.percentage}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.rowKey === row.rowKey
                                ? { ...r, percentage: e.target.value }
                                : r,
                            ),
                          )
                        }
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Select
                        label={idx === 0 ? "Percentage Of" : undefined}
                        value={row.percentageOf}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.rowKey === row.rowKey
                                ? { ...r, percentageOf: e.target.value }
                                : r,
                            ),
                          )
                        }
                        options={[
                          ...PERCENTAGE_BASIS_PRESETS,
                          ...activeComponents
                            .filter(
                              (c) =>
                                !PERCENTAGE_BASIS_PRESETS.some(
                                  (p) => p.value === c.code,
                                ),
                            )
                            .map((c) => ({ value: c.code, label: c.code })),
                        ]}
                      />
                    </div>
                  </>
                )}

                <div className="sm:col-span-1 flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={rows.length <= 1}
                    aria-label="Remove simulator component"
                    onClick={() => handleRemoveRow(row.rowKey)}
                    className="h-9 px-2 text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-2.5">
              <div className="w-36">
                <Input
                  label="Total Period Days"
                  type="number"
                  min={1}
                  max={31}
                  value={totalDaysInPeriod}
                  onChange={(e) => setTotalDaysInPeriod(e.target.value)}
                />
              </div>
              <div className="w-36">
                <Input
                  label="Payable Days"
                  type="number"
                  min={0}
                  max={31}
                  value={payableDays}
                  onChange={(e) => setPayableDays(e.target.value)}
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleAddRow}
                className="h-9 gap-1 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Component
              </Button>
            </div>

            <Button
              type="button"
              size="sm"
              disabled={previewMutation.isPending}
              onClick={handleRunPreview}
              className="h-9 gap-1.5 text-xs"
            >
              {previewMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Calculator className="h-3.5 w-3.5" />
              )}
              Run Rule Preview
            </Button>
          </div>

          {previewResult && (
            <div className="rounded-lg border border-border bg-muted/15 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline">{previewResult.currency}</Badge>
                  <Badge variant="outline">
                    {previewResult.proration.policy} (×
                    {previewResult.proration.factor})
                  </Badge>
                  <Badge variant="outline">
                    {previewResult.roundingMode} ({previewResult.roundingPrecision}d)
                  </Badge>
                  {previewResult.summary.netPayClamped && (
                    <Badge variant="warning">Net Clamped to 0</Badge>
                  )}
                </div>
                <span className="text-[11px] font-mono text-muted-foreground">
                  Order: {previewResult.executionOrder.join(" → ")}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-2 rounded border border-border bg-background">
                  <span className="text-[10px] text-muted-foreground block">
                    Gross Earnings
                  </span>
                  <strong className="font-mono">
                    {formatMoneyString(
                      previewResult.summary.grossEarnings.toFixed(
                        previewResult.roundingPrecision,
                      ),
                      previewResult.currency,
                    )}
                  </strong>
                </div>
                <div className="p-2 rounded border border-border bg-background">
                  <span className="text-[10px] text-muted-foreground block">
                    Employee Deductions
                  </span>
                  <strong className="font-mono text-rose-600">
                    {formatMoneyString(
                      previewResult.summary.totalDeductions.toFixed(
                        previewResult.roundingPrecision,
                      ),
                      previewResult.currency,
                    )}
                  </strong>
                </div>
                <div className="p-2 rounded border border-emerald-500/30 bg-emerald-500/10">
                  <span className="text-[10px] text-muted-foreground block">
                    Estimated Net Pay
                  </span>
                  <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                    {formatMoneyString(
                      previewResult.summary.netSalary.toFixed(
                        previewResult.roundingPrecision,
                      ),
                      previewResult.currency,
                    )}
                  </strong>
                </div>
                <div className="p-2 rounded border border-border bg-background">
                  <span className="text-[10px] text-muted-foreground block">
                    Employer Contrib.
                  </span>
                  <strong className="font-mono">
                    {formatMoneyString(
                      previewResult.summary.employerContributions.toFixed(
                        previewResult.roundingPrecision,
                      ),
                      previewResult.currency,
                    )}
                  </strong>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}
