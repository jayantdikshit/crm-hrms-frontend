"use client";

import * as React from "react";
import { AlertCircle, AlertTriangle, Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { usePayrollReviewRecordDetailQuery } from "@/features/hr/payroll/hooks/usePayrollPeriodQueries";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  formatMoneyString,
  recordStatusBadgeVariant,
} from "@/features/hr/payroll/utils/payrollFormatters";
import type { PayrollSnapshotComponent } from "@/features/hr/payroll/payrollPeriodTypes";

export interface PayrollRecordDetailModalProps {
  periodId: string | null;
  recordId: string | null;
  onClose: () => void;
}

function SnapshotComponentTable({
  title,
  items,
  currency,
}: {
  title: string;
  items: PayrollSnapshotComponent[];
  currency: string;
}) {
  if (items.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h4>
      <div className="rounded border border-border overflow-hidden">
        <table className="w-full text-[11px]">
          <thead className="bg-muted/40 border-b border-border text-muted-foreground">
            <tr>
              <th className="py-1.5 px-2.5 text-left">Component</th>
              <th className="py-1.5 px-2.5 text-left">Method</th>
              <th className="py-1.5 px-2.5 text-right">Monthly Base</th>
              <th className="py-1.5 px-2.5 text-right">Final</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {items.map((comp) => (
              <tr key={`${comp.componentId}-${comp.componentCode}`}>
                <td className="py-1.5 px-2.5 font-medium">
                  {comp.componentName}{" "}
                  <span className="font-mono text-[10px] text-muted-foreground">
                    ({comp.componentCode})
                  </span>
                </td>
                <td className="py-1.5 px-2.5 text-muted-foreground">
                  {comp.calculationMethod}
                  {comp.prorationApplied ? " (Prorated)" : ""}
                </td>
                <td className="py-1.5 px-2.5 text-right font-mono">
                  {formatMoneyString(comp.monthlyBaseAmount, currency)}
                </td>
                <td className="py-1.5 px-2.5 text-right font-mono font-semibold">
                  {formatMoneyString(comp.finalAmount, currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PayrollRecordDetailModal({
  periodId,
  recordId,
  onClose,
}: PayrollRecordDetailModalProps) {
  const isOpen = Boolean(periodId && recordId);
  const { data, isLoading, isError, error, refetch } =
    usePayrollReviewRecordDetailQuery(periodId ?? "", recordId ?? "", isOpen);

  const snap = data?.calculationSnapshot;
  const currency = snap?.currency ?? "INR";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        snap
          ? `${snap.employeeName} (${snap.employeeCode})`
          : "Employee Payroll Record"
      }
      description={
        snap
          ? `${snap.periodCode} • ${snap.salaryStructureName} (${snap.salaryBasis})`
          : "Persisted payroll calculation snapshot and LOP summary."
      }
      className="max-w-3xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div className="px-6 py-5 overflow-y-auto space-y-4 text-xs">
        {isLoading ? (
          <div className="py-10 text-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin inline mr-2" />
            Loading persisted calculation snapshot...
          </div>
        ) : isError ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 flex items-center justify-between gap-3 text-destructive"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                {getErrorMessage(error, "Unable to load payroll record details.")}
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void refetch()}
            >
              Retry
            </Button>
          </div>
        ) : data && snap ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={recordStatusBadgeVariant(data.status)}>
                {data.status}
              </Badge>
              <Badge variant="outline">
                Calc v{data.calculationVersion}
              </Badge>
              <Badge variant="outline">
                Payable {snap.payableDays}/{snap.calendarDays} days
              </Badge>
              <Badge variant="outline">LOP {snap.totalLopDays} days</Badge>
              {snap.prorationApplied && (
                <Badge variant="info">
                  Proration ×{snap.prorationFactor}
                </Badge>
              )}
            </div>

            {data.warnings.length > 0 && (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-amber-800 dark:text-amber-300 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Leave / Attendance Warnings
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {data.warnings.map((w) => (
                    <Badge key={w} variant="warning" className="text-[10px]">
                      {w}
                    </Badge>
                  ))}
                </div>
                {data.leaveAttendanceMismatchDates.length > 0 && (
                  <p className="text-[11px]">
                    Mismatch dates: {data.leaveAttendanceMismatchDates.join(", ")}
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-2.5 rounded-lg border border-border bg-muted/20">
                <span className="text-[10px] text-muted-foreground block">
                  Gross Earnings
                </span>
                <strong className="text-sm font-mono">
                  {formatMoneyString(data.grossEarnings, currency)}
                </strong>
              </div>
              <div className="p-2.5 rounded-lg border border-border bg-muted/20">
                <span className="text-[10px] text-muted-foreground block">
                  Employee Deductions
                </span>
                <strong className="text-sm font-mono text-rose-600">
                  {formatMoneyString(data.totalDeductions, currency)}
                </strong>
              </div>
              <div className="p-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10">
                <span className="text-[10px] text-muted-foreground block">
                  Net Salary
                </span>
                <strong className="text-sm font-mono text-emerald-700 dark:text-emerald-400">
                  {formatMoneyString(data.netSalary, currency)}
                </strong>
              </div>
              <div className="p-2.5 rounded-lg border border-border bg-muted/20">
                <span className="text-[10px] text-muted-foreground block">
                  Employer Cost
                </span>
                <strong className="text-sm font-mono">
                  {formatMoneyString(data.employerCost, currency)}
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] rounded-lg border border-border bg-muted/10 p-3">
              <div>
                <span className="text-muted-foreground block">Present</span>
                <strong>{snap.presentDays}d</strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Half Days</span>
                <strong>{snap.halfDays}d</strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Paid Leave</span>
                <strong>{snap.paidLeaveDays}d</strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Unpaid Leave</span>
                <strong>{snap.unpaidLeaveDays}d</strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Policy</span>
                <strong>{snap.prorationPolicy}</strong>
              </div>
            </div>

            <SnapshotComponentTable
              title="Earnings"
              items={snap.earnings}
              currency={currency}
            />
            <SnapshotComponentTable
              title="Employee Deductions"
              items={snap.deductions}
              currency={currency}
            />
            <SnapshotComponentTable
              title="Employer Contributions"
              items={snap.employerContributions}
              currency={currency}
            />
          </>
        ) : null}
      </div>

      <div className="shrink-0 flex justify-end px-6 py-3 border-t border-border bg-muted/20">
        <Button type="button" size="sm" variant="outline" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
