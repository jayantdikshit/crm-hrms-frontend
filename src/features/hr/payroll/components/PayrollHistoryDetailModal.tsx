"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  CalendarDays,
  Download,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import {
  downloadMyPayslipPdf,
  essPayrollKeys,
  getMyPayrollPeriodDetails,
} from "@/features/hr/payroll/essPayrollService";
import type {
  EssPayrollHistoryItem,
  EssPayrollSnapshotComponent,
} from "@/features/hr/payroll/essPayrollTypes";
import { triggerBlobDownload } from "@/features/hr/payroll/components/PayslipDetailModal";

function SnapshotComponentsList({
  title,
  items,
  currency,
}: {
  title: string;
  items: EssPayrollSnapshotComponent[];
  currency: string;
}) {
  return (
    <div className="rounded-lg border border-border p-3.5 space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">None</p>
      ) : (
        <div className="divide-y divide-border/60 text-xs">
          {items.map((item) => (
            <div
              key={`${item.componentId}-${item.componentCode}`}
              className="py-1.5 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <span className="font-medium text-foreground block truncate">
                  {item.componentName}
                </span>
                <span className="text-[10px] text-muted-foreground font-mono">
                  {item.componentCode} &bull; {item.calculationMethod}
                  {item.prorationApplied ? " (Prorated)" : ""}
                </span>
              </div>
              <span className="font-mono font-semibold text-foreground whitespace-nowrap">
                {currency} {item.finalAmount}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export interface PayrollHistoryDetailModalProps {
  isOpen: boolean;
  employeeId: string | null;
  periodItem: EssPayrollHistoryItem | null;
  canDownloadPayslip: boolean;
  onClose: () => void;
}

export function PayrollHistoryDetailModal({
  isOpen,
  employeeId,
  periodItem,
  canDownloadPayslip,
  onClose,
}: PayrollHistoryDetailModalProps) {
  const { user } = useAuth();
  const periodId = periodItem?.periodId ?? "";
  const [downloading, setDownloading] = React.useState(false);

  const {
    data: details,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: essPayrollKeys.historyDetail(user?.id, employeeId, periodId),
    queryFn: ({ signal }) =>
      getMyPayrollPeriodDetails(employeeId!, periodId, { signal }),
    enabled: isOpen && Boolean(employeeId) && Boolean(periodId),
    staleTime: 60 * 1000,
  });

  const handleDownloadPdf = async () => {
    if (!employeeId || !periodId || downloading) return;
    setDownloading(true);
    try {
      const res = await downloadMyPayslipPdf(periodId, employeeId);
      triggerBlobDownload(res.blob, res.fileName);
      toast.success(`Downloaded ${res.fileName}`);
    } catch (err: unknown) {
      toast.error("Failed to download payslip PDF", {
        description: getErrorMessage(
          err,
          "Unable to download associated payslip PDF.",
        ),
      });
    } finally {
      setDownloading(false);
    }
  };

  if (!periodItem) return null;

  const currency = details?.currency ?? periodItem.currency;
  const lop = details?.lopSummary;
  const snap = details?.calculationSnapshot;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Payroll Breakdown — ${periodItem.periodName}`}
      description={`${periodItem.periodCode} · Payment Date ${periodItem.paymentDate}`}
      className="max-w-2xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge variant="success">Finalized</Badge>
            <Badge variant="outline" className="font-mono text-[10px]">
              v{periodItem.payrollCalculationVersion}
            </Badge>
          </div>
          <span className="text-xs text-muted-foreground">
            {periodItem.startDate} to {periodItem.endDate}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-lg border border-border bg-muted/20 p-3">
            <span className="text-[11px] text-muted-foreground block">
              Gross Earnings
            </span>
            <span className="text-base font-bold font-mono text-foreground">
              {currency} {details?.grossEarnings ?? periodItem.grossEarnings}
            </span>
          </div>
          <div className="rounded-lg border border-border bg-muted/20 p-3">
            <span className="text-[11px] text-muted-foreground block">
              Total Deductions
            </span>
            <span className="text-base font-bold font-mono text-amber-600">
              {currency} {details?.totalDeductions ?? periodItem.totalDeductions}
            </span>
          </div>
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
            <span className="text-[11px] text-muted-foreground block">
              Net Salary Paid
            </span>
            <span className="text-base font-extrabold font-mono text-emerald-600">
              {currency} {details?.netSalary ?? periodItem.netSalary}
            </span>
          </div>
        </div>

        {isLoading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            <span>Loading itemized payroll breakdown...</span>
          </div>
        ) : isError ? (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3.5 py-3 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                {getErrorMessage(
                  error,
                  "Unable to load itemized payroll period breakdown.",
                )}
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => refetch()}
              className="gap-1 shrink-0"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </Button>
          </div>
        ) : details ? (
          <>
            {lop && (
              <div className="rounded-lg border border-border p-3.5 space-y-2.5 text-xs">
                <p className="font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                  Attendance &amp; Payable Days Summary
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <span className="text-muted-foreground block">
                      Calendar Days
                    </span>
                    <strong className="font-mono">{lop.calendarDays}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">
                      Payable Days
                    </span>
                    <strong className="font-mono text-primary">
                      {lop.payableDays}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">
                      Paid Leaves
                    </span>
                    <strong className="font-mono">{lop.paidLeaveDays}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">
                      Loss of Pay (LOP)
                    </span>
                    <strong className="font-mono text-amber-600">
                      {lop.totalLopDays}
                    </strong>
                  </div>
                </div>
              </div>
            )}

            {snap && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <SnapshotComponentsList
                  title="Earnings Breakdown"
                  items={snap.earnings}
                  currency={currency}
                />
                <SnapshotComponentsList
                  title="Deductions Breakdown"
                  items={snap.deductions}
                  currency={currency}
                />
              </div>
            )}
          </>
        ) : null}
      </div>

      <div className="px-6 py-3.5 border-t border-border bg-muted/20 flex items-center justify-between gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
        {canDownloadPayslip &&
          (details?.payslipAvailable ?? periodItem.payslipAvailable) && (
            <Button
              type="button"
              size="sm"
              onClick={handleDownloadPdf}
              disabled={downloading || isFetching}
              className="gap-1.5"
            >
              {downloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              {downloading ? "Downloading PDF..." : "Download Payslip PDF"}
            </Button>
          )}
      </div>
    </Modal>
  );
}
