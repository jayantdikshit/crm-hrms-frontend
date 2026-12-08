"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, Loader2, Lock, ShieldCheck } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { usePayrollHistoryDetailQuery } from "@/features/hr/payroll/hooks/usePayrollPeriodQueries";
import { getErrorMessage } from "@/lib/error/apiError";
import { formatMoneyString } from "@/features/hr/payroll/utils/payrollFormatters";

export interface FinalizedPeriodHistoryModalProps {
  periodId: string | null;
  onClose: () => void;
}

export function FinalizedPeriodHistoryModal({
  periodId,
  onClose,
}: FinalizedPeriodHistoryModalProps) {
  const isOpen = Boolean(periodId);
  const { data, isLoading, isError, error, refetch } =
    usePayrollHistoryDetailQuery(periodId ?? "", isOpen);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        data
          ? `Finalized Payroll History: ${data.periodName} (${data.periodCode})`
          : "Finalized Payroll History Details"
      }
      description={
        data
          ? `${data.startDate} to ${data.endDate} • Payment Date ${data.paymentDate} • ${data.payrollFrequency}`
          : "Finalized period totals, currency summaries, and approval audit metadata."
      }
      className="max-w-3xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4 text-xs">
        {isLoading ? (
          <div className="py-12 text-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin inline mr-2" />
            Loading finalized payroll history...
          </div>
        ) : isError ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 flex items-center justify-between gap-3 text-destructive"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                {getErrorMessage(
                  error,
                  "Unable to load finalized payroll period details.",
                )}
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
        ) : data ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success" className="gap-1">
                  <Lock className="h-3 w-3" />
                  {data.status}
                </Badge>
                <Badge variant="outline">
                  Approved Records: {data.approvedEmployeeCount}
                </Badge>
                <Badge variant="outline">
                  Payslips Published: {data.generatedPayslipsCount}
                </Badge>
                {data.excludedInvalidatedCount > 0 && (
                  <Badge variant="secondary">
                    Excluded Invalidated: {data.excludedInvalidatedCount}
                  </Badge>
                )}
              </div>
              <span className="text-[11px] text-muted-foreground">
                Finalized {new Date(data.finalizedAt).toLocaleString()}
              </span>
            </div>

            {data.totalsByCurrency.length === 0 ? (
              <div className="rounded-lg border border-border bg-muted/20 p-4 text-center text-muted-foreground">
                No approved records in this finalized period.
              </div>
            ) : (
              data.totalsByCurrency.map((row) => (
                <div
                  key={row.currency}
                  className="rounded-lg border border-border p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <Badge variant="outline">{row.currency}</Badge>
                    <span className="text-[11px] text-muted-foreground">
                      {row.approvedEmployees} approved employee(s)
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <div className="p-2 rounded border border-border bg-muted/20">
                      <span className="text-[10px] text-muted-foreground block">
                        Gross Earnings
                      </span>
                      <strong className="font-mono">
                        {formatMoneyString(row.totalGrossEarnings, row.currency)}
                      </strong>
                    </div>
                    <div className="p-2 rounded border border-border bg-muted/20">
                      <span className="text-[10px] text-muted-foreground block">
                        Deductions
                      </span>
                      <strong className="font-mono text-rose-600">
                        {formatMoneyString(row.totalDeductions, row.currency)}
                      </strong>
                    </div>
                    <div className="p-2 rounded border border-emerald-500/30 bg-emerald-500/10">
                      <span className="text-[10px] text-muted-foreground block">
                        Net Salary
                      </span>
                      <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                        {formatMoneyString(row.totalNetSalary, row.currency)}
                      </strong>
                    </div>
                    <div className="p-2 rounded border border-border bg-muted/20">
                      <span className="text-[10px] text-muted-foreground block">
                        Employer Contrib.
                      </span>
                      <strong className="font-mono">
                        {formatMoneyString(
                          row.totalEmployerContributions,
                          row.currency,
                        )}
                      </strong>
                    </div>
                    <div className="p-2 rounded border border-border bg-muted/20">
                      <span className="text-[10px] text-muted-foreground block">
                        Employer Cost
                      </span>
                      <strong className="font-mono text-indigo-600">
                        {formatMoneyString(row.totalEmployerCost, row.currency)}
                      </strong>
                    </div>
                  </div>
                </div>
              ))
            )}

            {data.approval && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-foreground flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    Approval Audit Snapshot
                  </span>
                  {data.approval.approvedAt && (
                    <span className="text-[11px] text-muted-foreground">
                      Approved {new Date(data.approval.approvedAt).toLocaleString()}
                    </span>
                  )}
                </div>
                {data.approval.reason && (
                  <p className="text-[11px] text-foreground">
                    Note: {data.approval.reason}
                  </p>
                )}
                {data.approval.acknowledgeAnomalies && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>
                      Acknowledged {data.approval.acknowledgedAnomalyEmployees}{" "}
                      anomaly employee(s):{" "}
                      {data.approval.acknowledgedWarningCodes.join(", ") || "—"}
                    </span>
                  </div>
                )}
              </div>
            )}
          </>
        ) : null}
      </div>

      <div className="shrink-0 flex justify-end px-6 py-3.5 border-t border-border bg-muted/20">
        <Button type="button" size="sm" variant="outline" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
