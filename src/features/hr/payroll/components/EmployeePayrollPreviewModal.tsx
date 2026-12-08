"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { AsyncEmployeeSelect } from "@/features/hr/shared/components/AsyncEmployeeSelect";
import { getErrorMessage, getErrorStatus } from "@/lib/error/apiError";
import {
  calculateEmployeePayroll,
  invalidatePayrollPeriodQueries,
  previewEmployeePayroll,
} from "@/features/hr/payroll/payrollPeriodService";
import type {
  PayrollCalculationPreviewResponse,
  PayrollPeriod,
  PayrollRecordCreateResponse,
  PayrollSnapshotComponent,
} from "@/features/hr/payroll/payrollPeriodTypes";
import { formatMoneyString } from "@/features/hr/payroll/utils/payrollFormatters";

export interface EmployeePayrollPreviewModalProps {
  isOpen: boolean;
  period: PayrollPeriod | null;
  onClose: () => void;
  canCreateCalculations: boolean;
}

function PreviewComponentsTable({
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
    <div className="space-y-1">
      <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h4>
      <div className="rounded border border-border overflow-hidden">
        <table className="w-full text-[11px]">
          <thead className="bg-muted/40 border-b border-border text-muted-foreground">
            <tr>
              <th className="py-1.5 px-2.5 text-left">Component</th>
              <th className="py-1.5 px-2.5 text-left">Method</th>
              <th className="py-1.5 px-2.5 text-right">Base</th>
              <th className="py-1.5 px-2.5 text-right">Final</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {items.map((c) => (
              <tr key={`${c.componentId}-${c.componentCode}`}>
                <td className="py-1.5 px-2.5 font-medium">
                  {c.componentName}{" "}
                  <span className="font-mono text-[10px] text-muted-foreground">
                    ({c.componentCode})
                  </span>
                </td>
                <td className="py-1.5 px-2.5 text-muted-foreground">
                  {c.calculationMethod}
                  {c.prorationApplied ? " (Prorated)" : ""}
                </td>
                <td className="py-1.5 px-2.5 text-right font-mono">
                  {formatMoneyString(c.monthlyBaseAmount, currency)}
                </td>
                <td className="py-1.5 px-2.5 text-right font-mono font-semibold">
                  {formatMoneyString(c.finalAmount, currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function EmployeePayrollPreviewModal({
  isOpen,
  period,
  onClose,
  canCreateCalculations,
}: EmployeePayrollPreviewModalProps) {
  const queryClient = useQueryClient();
  const periodId = period?.id ?? "";
  const isPersistAllowed =
    canCreateCalculations &&
    (period?.status === "DRAFT" || period?.status === "PROCESSING");

  const [employeeId, setEmployeeId] = React.useState("");
  const [previewData, setPreviewData] =
    React.useState<PayrollCalculationPreviewResponse | null>(null);
  const [savedRecord, setSavedRecord] =
    React.useState<PayrollRecordCreateResponse | null>(null);
  const [previewError, setPreviewError] = React.useState<string | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = React.useState(false);
  const [confirmSaveMode, setConfirmSaveMode] = React.useState<
    "initial" | "recalculate" | null
  >(null);

  const previewAbortRef = React.useRef<AbortController | null>(null);
  const previewSeqRef = React.useRef(0);

  const runPreview = React.useCallback(
    async (targetEmpId: string) => {
      if (!periodId || !targetEmpId) return;
      previewAbortRef.current?.abort();
      const controller = new AbortController();
      previewAbortRef.current = controller;
      const seq = ++previewSeqRef.current;

      setIsPreviewLoading(true);
      setPreviewError(null);
      setSavedRecord(null);
      setConfirmSaveMode(null);

      try {
        const res = await previewEmployeePayroll(
          { payrollPeriodId: periodId, employeeId: targetEmpId },
          { signal: controller.signal },
        );
        if (controller.signal.aborted || seq !== previewSeqRef.current) {
          return;
        }
        setPreviewData(res);
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === "AbortError") ||
          seq !== previewSeqRef.current
        ) {
          return;
        }
        setPreviewData(null);
        setPreviewError(
          getErrorMessage(err, "Unable to preview employee payroll."),
        );
      } finally {
        if (seq === previewSeqRef.current) {
          setIsPreviewLoading(false);
        }
      }
    },
    [periodId],
  );

  React.useEffect(() => {
    if (!isOpen) {
      previewAbortRef.current?.abort();
      setEmployeeId("");
      setPreviewData(null);
      setSavedRecord(null);
      setPreviewError(null);
      setIsPreviewLoading(false);
      setConfirmSaveMode(null);
    }
  }, [isOpen]);

  const persistMutation = useMutation({
    mutationFn: (recalculate: boolean) =>
      calculateEmployeePayroll({
        payrollPeriodId: periodId,
        employeeId,
        recalculate,
      }),
    onSuccess: async (created) => {
      setSavedRecord(created);
      setConfirmSaveMode(null);
      setPreviewError(null);
      await invalidatePayrollPeriodQueries(queryClient, periodId);
      toast.success(
        `Persisted calculation v${created.calculationVersion} for employee`,
      );
    },
    onError: (err) => {
      const status = getErrorStatus(err);
      const msg = getErrorMessage(
        err,
        "Unable to save employee payroll calculation.",
      );
      if (status === 409 && /already exists/i.test(msg)) {
        setConfirmSaveMode("recalculate");
        setPreviewError(msg);
        return;
      }
      setConfirmSaveMode(null);
      setPreviewError(msg);
      toast.error("Payroll calculation save failed", { description: msg });
    },
  });

  const snap = savedRecord?.calculationSnapshot ?? previewData?.snapshot;
  const currency = snap?.currency ?? "INR";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        period
          ? `Individual Employee Calculation & Preview (${period.periodCode})`
          : "Individual Employee Calculation"
      }
      description="Run a non-persisted backend dry-run preview for any eligible employee, or calculate/recalculate a DRAFT or PROCESSING record."
      disableClose={persistMutation.isPending}
      className="max-w-4xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-8">
            <AsyncEmployeeSelect
              label="Select Employee"
              value={employeeId}
              onChange={(id) => {
                setEmployeeId(id);
                if (id) {
                  void runPreview(id);
                } else {
                  previewAbortRef.current?.abort();
                  setPreviewData(null);
                  setSavedRecord(null);
                  setPreviewError(null);
                }
              }}
              allowClear
              purpose="payroll"
              enabled={isOpen}
              placeholder="Search employee by name, code, or email..."
              searchPlaceholder="Search employee..."
            />
          </div>
          <div className="sm:col-span-4 flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!employeeId || isPreviewLoading}
              onClick={() => void runPreview(employeeId)}
              className="h-9 text-xs gap-1"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  isPreviewLoading ? "animate-spin" : ""
                }`}
              />
              Refresh Preview
            </Button>
          </div>
        </div>

        {!isPersistAllowed && period && (
          <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
            {canCreateCalculations
              ? `Period '${period.periodCode}' is in '${period.status}' status. Persisting individual recalculations is locked once a period is COMPLETED, APPROVED, or FINALIZED (preview remains available).`
              : "You have preview-only permissions; persisting calculations requires 'payroll.calculations.create'."}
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

        {confirmSaveMode && employeeId && isPersistAllowed && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-2.5 text-amber-900 dark:text-amber-300">
            <p className="font-semibold">
              {confirmSaveMode === "recalculate"
                ? "Confirm Replace & Recalculate Existing Record"
                : "Confirm Calculate & Persist Payroll Record"}
            </p>
            <p className="text-[11px]">
              {confirmSaveMode === "recalculate"
                ? "An existing CALCULATED record was found for this employee in this period. Confirming will atomically recalculate and replace it."
                : "This writes a persisted CALCULATED snapshot for this employee in the current payroll period."}
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={persistMutation.isPending}
                onClick={() => setConfirmSaveMode(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={persistMutation.isPending}
                onClick={() =>
                  persistMutation.mutate(confirmSaveMode === "recalculate")
                }
                className="gap-1.5"
              >
                {persistMutation.isPending && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                {confirmSaveMode === "recalculate"
                  ? "Confirm Recalculate"
                  : "Confirm Save"}
              </Button>
            </div>
          </div>
        )}

        {isPreviewLoading ? (
          <div className="py-12 text-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin inline mr-2" />
            Computing backend payroll preview...
          </div>
        ) : !snap ? (
          <div className="rounded-lg border border-dashed border-border py-12 text-center text-muted-foreground space-y-1.5">
            <Calculator className="h-7 w-7 mx-auto opacity-60" />
            <p>
              Select an employee to run an exact backend calculation preview for{" "}
              <strong>{period?.periodCode}</strong>.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 p-3">
              <div className="flex flex-wrap items-center gap-2">
                {savedRecord ? (
                  <Badge variant="success">
                    <CheckCircle2 className="h-3 w-3 mr-1" />
                    Persisted ({savedRecord.status} v{savedRecord.calculationVersion})
                  </Badge>
                ) : (
                  <Badge variant="info">Dry-Run Preview (Not Saved)</Badge>
                )}
                <Badge variant="outline">
                  {snap.salaryStructureName} ({snap.salaryBasis})
                </Badge>
                <Badge variant="outline">
                  Payable {snap.payableDays}/{snap.calendarDays}d (LOP {snap.totalLopDays}d)
                </Badge>
              </div>

              {isPersistAllowed && !confirmSaveMode && (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={persistMutation.isPending}
                    onClick={() =>
                      setConfirmSaveMode(savedRecord ? "recalculate" : "initial")
                    }
                    className="h-7 text-xs gap-1"
                  >
                    <Calculator className="h-3.5 w-3.5" />
                    {savedRecord ? "Recalculate" : "Save Calculation"}
                  </Button>
                </div>
              )}
            </div>

            {snap.attendanceLeaveWarnings.length > 0 && (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-amber-900 dark:text-amber-300 space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Calculation Warnings &amp; Anomalies
                </div>
                <div className="flex flex-wrap gap-1">
                  {snap.attendanceLeaveWarnings.map((w) => (
                    <Badge key={w} variant="warning" className="text-[10px]">
                      {w}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-2.5 rounded border border-border bg-muted/20">
                <span className="text-[10px] text-muted-foreground block">
                  Gross Salary
                </span>
                <strong className="text-sm font-mono">
                  {formatMoneyString(snap.grossEarnings, currency)}
                </strong>
              </div>
              <div className="p-2.5 rounded border border-border bg-muted/20">
                <span className="text-[10px] text-muted-foreground block">
                  Employee Deductions
                </span>
                <strong className="text-sm font-mono text-rose-600">
                  {formatMoneyString(snap.totalDeductions, currency)}
                </strong>
              </div>
              <div className="p-2.5 rounded border border-emerald-500/30 bg-emerald-500/10">
                <span className="text-[10px] text-muted-foreground block">
                  Estimated Net Pay
                </span>
                <strong className="text-sm font-mono text-emerald-700 dark:text-emerald-400">
                  {formatMoneyString(snap.netSalary, currency)}
                </strong>
              </div>
              <div className="p-2.5 rounded border border-border bg-muted/20">
                <span className="text-[10px] text-muted-foreground block">
                  Employer Contributions
                </span>
                <strong className="text-sm font-mono">
                  {formatMoneyString(snap.employerContributionsTotal, currency)}
                </strong>
              </div>
            </div>

            <PreviewComponentsTable
              title="Earnings"
              items={snap.earnings}
              currency={currency}
            />
            <PreviewComponentsTable
              title="Employee Deductions"
              items={snap.deductions}
              currency={currency}
            />
            <PreviewComponentsTable
              title="Employer Contributions"
              items={snap.employerContributions}
              currency={currency}
            />
          </div>
        )}
      </div>

      <div className="shrink-0 flex justify-end px-6 py-3.5 border-t border-border bg-muted/20">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={persistMutation.isPending}
          onClick={onClose}
        >
          Close
        </Button>
      </div>
    </Modal>
  );
}
