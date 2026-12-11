"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getErrorMessage, getErrorStatus } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import {
  downloadMyPayslipPdf,
  essPayrollKeys,
  getMyPayslip,
} from "@/features/hr/payroll/essPayrollService";
import type { EssPayrollHistoryItem } from "@/features/hr/payroll/essPayrollTypes";

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return value;
  return dt.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}

export interface PayslipDetailModalProps {
  isOpen: boolean;
  employeeId: string | null;
  periodItem: EssPayrollHistoryItem | null;
  onClose: () => void;
}

export function PayslipDetailModal({
  isOpen,
  employeeId,
  periodItem,
  onClose,
}: PayslipDetailModalProps) {
  const { user } = useAuth();
  const periodId = periodItem?.periodId ?? "";
  const [downloading, setDownloading] = React.useState(false);

  const {
    data: payslip,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: essPayrollKeys.payslipDetail(user?.id, employeeId, periodId),
    queryFn: ({ signal }) =>
      getMyPayslip(periodId, employeeId!, { signal }),
    enabled:
      isOpen &&
      Boolean(employeeId) &&
      Boolean(periodId) &&
      Boolean(periodItem?.payslipAvailable),
    staleTime: 60 * 1000,
    retry: false,
  });

  const handleDownloadPdf = async () => {
    if (!employeeId || !periodId || downloading) return;
    setDownloading(true);
    try {
      const result = await downloadMyPayslipPdf(periodId, employeeId);
      triggerBlobDownload(result.blob, result.fileName);
      toast.success(`Downloaded ${result.fileName}`);
    } catch (err: unknown) {
      toast.error("Payslip download failed", {
        description: getErrorMessage(
          err,
          "Unable to download payslip PDF for this payroll period.",
        ),
      });
    } finally {
      setDownloading(false);
    }
  };

  if (!periodItem) return null;

  const statusCode = getErrorStatus(error);
  const notGeneratedYet =
    !periodItem.payslipAvailable || statusCode === 404 || statusCode === 409;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Payslip — ${periodItem.periodName}`}
      description={`${periodItem.periodCode} · ${periodItem.startDate} to ${periodItem.endDate}`}
      className="max-w-xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-lg border border-border bg-muted/20 p-3">
            <span className="text-[11px] text-muted-foreground block">
              Gross Earnings
            </span>
            <span className="text-base font-bold font-mono text-foreground">
              {periodItem.currency} {payslip?.grossEarnings ?? periodItem.grossEarnings}
            </span>
          </div>
          <div className="rounded-lg border border-border bg-muted/20 p-3">
            <span className="text-[11px] text-muted-foreground block">
              Total Deductions
            </span>
            <span className="text-base font-bold font-mono text-amber-600">
              {periodItem.currency} {payslip?.totalDeductions ?? periodItem.totalDeductions}
            </span>
          </div>
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
            <span className="text-[11px] text-muted-foreground block">
              Net Pay
            </span>
            <span className="text-base font-extrabold font-mono text-emerald-600">
              {periodItem.currency} {payslip?.netSalary ?? periodItem.netSalary}
            </span>
          </div>
        </div>

        {notGeneratedYet ? (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 flex items-start gap-2.5 text-xs">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">
                Payslip PDF Not Yet Available
              </p>
              <p className="text-muted-foreground">
                This payroll period is finalized, but the official PDF payslip
                document has not been published yet. Please check back later or
                contact HR.
              </p>
            </div>
          </div>
        ) : isLoading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            <span>Loading payslip document metadata...</span>
          </div>
        ) : isError ? (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3.5 py-3 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                {getErrorMessage(error, "Failed to load payslip metadata.")}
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
        ) : payslip ? (
          <div className="rounded-lg border border-border p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-primary" />
                <span className="font-semibold text-foreground">
                  Official Payslip Document
                </span>
              </div>
              <Badge variant="success" className="text-[10px] gap-1">
                <CheckCircle2 className="h-3 w-3" />
                Published
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-border/60">
              <div>
                <span className="text-muted-foreground block">File Name</span>
                <span className="font-mono text-foreground break-all">
                  {payslip.fileName}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block">File Size</span>
                <span className="font-medium text-foreground">
                  {formatBytes(payslip.fileSize)}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block">Payment Date</span>
                <span className="font-mono text-foreground">
                  {periodItem.paymentDate}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block">Generated At</span>
                <span className="text-foreground">
                  {formatDateTime(payslip.generatedAt)}
                </span>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <div className="px-6 py-3.5 border-t border-border bg-muted/20 flex items-center justify-between gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
        {!notGeneratedYet && (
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
