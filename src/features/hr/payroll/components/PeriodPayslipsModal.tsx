"use client";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { DataTable } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { OrgSearchInput } from "@/features/hr/shared/components/OrgSearchInput";
import {
  normalizeSearchTerm,
  ORG_SEARCH_DEBOUNCE_MS,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  downloadHrPayslipPdf,
  generateEmployeePayslip,
  payrollPeriodKeys,
} from "@/features/hr/payroll/payrollPeriodService";
import {
  useAllPeriodPayslipsQuery,
  useHrEmployeePayslipQuery,
  usePayrollReviewRecordsQuery,
  usePeriodPayslipsQuery,
} from "@/features/hr/payroll/hooks/usePayrollPeriodQueries";
import type {
  PayrollPeriod,
  PayrollReviewRecordListItem,
  PayslipListItem,
} from "@/features/hr/payroll/payrollPeriodTypes";
import { triggerBlobDownload } from "@/features/hr/payroll/components/PayslipDetailModal";
import { formatMoneyString } from "@/features/hr/payroll/utils/payrollFormatters";

export interface PeriodPayslipsModalProps {
  isOpen: boolean;
  period: PayrollPeriod | null;
  periodCurrency?: string;
  onClose: () => void;
  canViewPayslips: boolean;
  canCreatePayslips: boolean;
  canExportPayslips?: boolean;
  canViewCalculations: boolean;
}

interface PayslipRowView {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  grossEarnings: string;
  totalDeductions: string;
  netSalary: string;
  currency: string;
  payslip: PayslipListItem | null;
  failedError: string | null;
}

export function PeriodPayslipsModal({
  isOpen,
  period,
  periodCurrency,
  onClose,
  canViewPayslips,
  canCreatePayslips,
  canExportPayslips = false,
  canViewCalculations,
}: PeriodPayslipsModalProps) {
  const queryClient = useQueryClient();
  const periodId = period?.id ?? "";
  const isFinalized = period?.status === "FINALIZED";

  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(20);
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch] = useDebouncedValue(
    searchInput,
    ORG_SEARCH_DEBOUNCE_MS,
    {
      normalize: normalizeSearchTerm,
      onSettledChange: () => setPage(1),
    },
  );
  const [failedByEmpId, setFailedByEmpId] = React.useState<
    Record<string, string>
  >({});
  const [downloadingEmpId, setDownloadingEmpId] = React.useState<string | null>(
    null,
  );
  const [inspectEmpId, setInspectEmpId] = React.useState<string | null>(null);
  const [batchProgress, setBatchProgress] = React.useState<{
    total: number;
    done: number;
  } | null>(null);

  React.useEffect(() => {
    setPage(1);
    setSearchInput("");
    setFailedByEmpId({});
    setInspectEmpId(null);
    setBatchProgress(null);
  }, [periodId, isOpen]);

  const useRecordsDrivenView = isFinalized && canViewCalculations;

  const payslipsQ = usePeriodPayslipsQuery(
    periodId,
    { page, limit, ...(debouncedSearch ? { search: debouncedSearch } : {}) },
    isOpen && Boolean(periodId) && canViewPayslips && !useRecordsDrivenView,
  );

  // Fetch all generated payslips when records-driven view is active so page sorting mismatch
  // between /records (by employeeCode) and /payslips (by generatedAt) never mislabels Generated as Missing.
  const allPayslipsQ = useAllPeriodPayslipsQuery(
    periodId,
    debouncedSearch || undefined,
    isOpen && Boolean(periodId) && canViewPayslips && useRecordsDrivenView,
  );

  // When HR also has calculations.view on a finalized period, fetch APPROVED records to detect missing payslips.
  const approvedRecordsQ = usePayrollReviewRecordsQuery(
    periodId,
    {
      page,
      limit,
      status: "APPROVED",
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
    },
    isOpen && Boolean(periodId) && useRecordsDrivenView,
  );

  const inspectPayslipQ = useHrEmployeePayslipQuery(
    periodId,
    inspectEmpId ?? "",
    isOpen && Boolean(periodId) && Boolean(inspectEmpId) && canViewPayslips,
  );

  const payslipByEmployeeId = React.useMemo(() => {
    const map = new Map<string, PayslipListItem>();
    const source = useRecordsDrivenView
      ? (allPayslipsQ.data ?? [])
      : (payslipsQ.data?.data ?? []);
    for (const p of source) {
      map.set(p.employeeId, p);
    }
    return map;
  }, [useRecordsDrivenView, allPayslipsQ.data, payslipsQ.data?.data]);

  const fallbackCurrency =
    periodCurrency ??
    (allPayslipsQ.data?.[0]?.currency ?? payslipsQ.data?.data?.[0]?.currency) ??
    "INR";

  const rows = React.useMemo<PayslipRowView[]>(() => {
    const records: PayrollReviewRecordListItem[] =
      approvedRecordsQ.data?.data ?? [];
    if (useRecordsDrivenView && records.length > 0) {
      return records.map((rec) => {
        const matchedPayslip = payslipByEmployeeId.get(rec.employeeId) ?? null;
        return {
          employeeId: rec.employeeId,
          employeeCode: rec.employeeCode,
          employeeName: rec.employeeName,
          grossEarnings: rec.grossEarnings,
          totalDeductions: rec.employeeDeductions,
          netSalary: rec.netSalary,
          currency: matchedPayslip?.currency ?? fallbackCurrency,
          payslip: matchedPayslip,
          failedError: failedByEmpId[rec.employeeId] ?? null,
        };
      });
    }

    return (payslipsQ.data?.data ?? []).map((p) => ({
      employeeId: p.employeeId,
      employeeCode: p.employeeCode,
      employeeName: p.employeeName,
      grossEarnings: p.grossEarnings,
      totalDeductions: p.totalDeductions,
      netSalary: p.netSalary,
      currency: p.currency,
      payslip: p,
      failedError: failedByEmpId[p.employeeId] ?? null,
    }));
  }, [
    approvedRecordsQ.data?.data,
    useRecordsDrivenView,
    payslipByEmployeeId,
    fallbackCurrency,
    payslipsQ.data?.data,
    failedByEmpId,
  ]);

  const generateMutation = useMutation({
    mutationFn: (employeeId: string) =>
      generateEmployeePayslip(periodId, employeeId),
    onSuccess: async (generated, employeeId) => {
      setFailedByEmpId((prev) => {
        const next = { ...prev };
        delete next[employeeId];
        return next;
      });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: [...payrollPeriodKeys.all, "payslips", periodId],
        }),
        queryClient.invalidateQueries({
          queryKey: payrollPeriodKeys.payslipsAll(periodId),
        }),
        queryClient.invalidateQueries({
          queryKey: payrollPeriodKeys.payslipDetail(periodId, employeeId),
        }),
        queryClient.invalidateQueries({
          queryKey: payrollPeriodKeys.historyList(),
        }),
        queryClient.invalidateQueries({
          queryKey: payrollPeriodKeys.historyDetail(periodId),
        }),
        queryClient.invalidateQueries({ queryKey: ["ess-payroll"] }),
      ]);
      toast.success(`Payslip ready for ${generated.employeeCode}`);
    },
    onError: (err, employeeId) => {
      const msg = getErrorMessage(err, "Payslip generation failed.");
      setFailedByEmpId((prev) => ({ ...prev, [employeeId]: msg }));
      toast.error("Failed to generate payslip", { description: msg });
    },
  });

  const handleBatchGenerateMissing = async () => {
    if (!canCreatePayslips || !isFinalized || batchProgress) return;
    const targets = rows.filter((r) => !r.payslip || r.failedError);
    if (targets.length === 0) {
      toast.info("All visible approved employees already have generated payslips.");
      return;
    }

    setBatchProgress({ total: targets.length, done: 0 });
    let nextIdx = 0;
    const concurrency = Math.min(3, targets.length);
    let succeeded = 0;
    let failed = 0;

    await Promise.all(
      Array.from({ length: concurrency }, async () => {
        while (nextIdx < targets.length) {
          const item = targets[nextIdx++];
          try {
            await generateEmployeePayslip(periodId, item.employeeId);
            succeeded += 1;
            setFailedByEmpId((prev) => {
              const copy = { ...prev };
              delete copy[item.employeeId];
              return copy;
            });
          } catch (err) {
            failed += 1;
            const msg = getErrorMessage(err, "Generation failed.");
            setFailedByEmpId((prev) => ({ ...prev, [item.employeeId]: msg }));
          } finally {
            setBatchProgress((prev) =>
              prev ? { ...prev, done: prev.done + 1 } : null,
            );
          }
        }
      }),
    );

    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: [...payrollPeriodKeys.all, "payslips", periodId],
      }),
      queryClient.invalidateQueries({
        queryKey: payrollPeriodKeys.payslipsAll(periodId),
      }),
      queryClient.invalidateQueries({
        queryKey: [...payrollPeriodKeys.all, "payslip-detail", periodId],
      }),
      queryClient.invalidateQueries({
        queryKey: payrollPeriodKeys.historyList(),
      }),
      queryClient.invalidateQueries({
        queryKey: payrollPeriodKeys.historyDetail(periodId),
      }),
      queryClient.invalidateQueries({ queryKey: ["ess-payroll"] }),
    ]);
    setBatchProgress(null);
    toast.success(
      `Payslip batch finished: ${succeeded} generated${
        failed > 0 ? `, ${failed} failed` : ""
      }`,
    );
  };

  const handleDownload = React.useCallback(
    async (row: PayslipRowView) => {
      if (!canExportPayslips || downloadingEmpId) return;
      setDownloadingEmpId(row.employeeId);
      try {
        const res = await downloadHrPayslipPdf(periodId, row.employeeId);
        triggerBlobDownload(res.blob, res.fileName);
        toast.success(`Downloaded ${res.fileName}`);
      } catch (err) {
        toast.error("Unable to download payslip PDF", {
          description: getErrorMessage(err, "Download failed."),
        });
      } finally {
        setDownloadingEmpId(null);
      }
    },
    [canExportPayslips, downloadingEmpId, periodId],
  );

  const generatedCount = rows.filter((r) => Boolean(r.payslip)).length;
  const totalCount =
    useRecordsDrivenView
      ? approvedRecordsQ.data?.meta.total ?? rows.length
      : payslipsQ.data?.meta.total ?? rows.length;
  const totalStoredPayslips = useRecordsDrivenView
    ? (allPayslipsQ.data?.length ?? null)
    : (payslipsQ.data?.meta.total ?? null);

  const columns = React.useMemo<ColumnDef<PayslipRowView>[]>(
    () => [
      {
        accessorKey: "employeeCode",
        header: "Employee",
        cell: ({ row }) => (
          <div>
            <span className="font-semibold text-foreground block">
              {row.original.employeeName}
            </span>
            <span className="font-mono text-[10px] text-muted-foreground">
              {row.original.employeeCode}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "grossEarnings",
        header: () => <div className="text-right">Gross</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono">
            {formatMoneyString(row.original.grossEarnings, row.original.currency)}
          </div>
        ),
      },
      {
        accessorKey: "totalDeductions",
        header: () => <div className="text-right">Deductions</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-rose-600">
            {formatMoneyString(
              row.original.totalDeductions,
              row.original.currency,
            )}
          </div>
        ),
      },
      {
        accessorKey: "netSalary",
        header: () => <div className="text-right">Net Pay</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
            {formatMoneyString(row.original.netSalary, row.original.currency)}
          </div>
        ),
      },
      {
        id: "payslipStatus",
        header: "Payslip Status",
        cell: ({ row }) => {
          if (row.original.failedError) {
            return (
              <div className="space-y-0.5 max-w-xs">
                <Badge variant="destructive" className="text-[10px]">
                  Failed
                </Badge>
                <p className="text-[10px] text-destructive">
                  {row.original.failedError}
                </p>
              </div>
            );
          }
          if (row.original.payslip) {
            return (
              <div className="space-y-0.5">
                <Badge variant="success" className="text-[10px]">
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  Generated
                </Badge>
                <span className="block text-[10px] text-muted-foreground">
                  v{row.original.payslip.payrollCalculationVersion} •{" "}
                  {(row.original.payslip.fileSize / 1024).toFixed(1)} KB
                </span>
              </div>
            );
          }
          return (
            <Badge variant="warning" className="text-[10px]">
              Missing
            </Badge>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => {
          const item = row.original;
          const isGenPending =
            generateMutation.isPending &&
            generateMutation.variables === item.employeeId;
          const isDlPending = downloadingEmpId === item.employeeId;
          return (
            <div className="flex justify-end gap-1">
              {canCreatePayslips && isFinalized && (
                <Button
                  type="button"
                  size="sm"
                  variant={item.payslip ? "ghost" : "outline"}
                  disabled={isGenPending || Boolean(batchProgress)}
                  onClick={() => generateMutation.mutate(item.employeeId)}
                  className="h-7 px-2 text-xs gap-1"
                >
                  {isGenPending ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3 w-3" />
                  )}
                  {item.failedError
                    ? "Retry"
                    : item.payslip
                      ? "Sync PDF"
                      : "Generate"}
                </Button>
              )}
              {canViewPayslips && item.payslip && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setInspectEmpId(item.employeeId)}
                  className="h-7 px-2 text-xs gap-1"
                >
                  <Eye className="h-3 w-3" />
                  Details
                </Button>
              )}
              {canExportPayslips && item.payslip && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isDlPending}
                  onClick={() => void handleDownload(item)}
                  className="h-7 px-2 text-xs gap-1"
                >
                  {isDlPending ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Download className="h-3 w-3" />
                  )}
                  PDF
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [
      canCreatePayslips,
      canViewPayslips,
      canExportPayslips,
      isFinalized,
      generateMutation,
      downloadingEmpId,
      batchProgress,
      handleDownload,
    ],
  );

  return (
    <>
      <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        period
          ? `Payslip Management: ${period.periodCode}`
          : "Payslip Management"
      }
      description={
        period
          ? `${period.periodName} (${period.startDate} to ${period.endDate}) • Status: ${period.status}`
          : "Generate and download immutable payslip PDFs."
      }
      disableClose={Boolean(batchProgress)}
      className="max-w-5xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4 text-xs">
        {!isFinalized ? (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-2.5 text-amber-900 dark:text-amber-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                Payslips Require a FINALIZED Period
              </p>
              <p className="text-[11px] mt-0.5">
                Current period status is <strong>{period?.status}</strong>. Complete review, approve, and finalize the payroll period before generating or downloading immutable payslips.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 p-3">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="h-4 w-4 text-primary" />
                <div>
                  <p className="font-semibold text-foreground">
                    Visible Page Coverage: {generatedCount}/{rows.length} generated
                    {totalStoredPayslips !== null
                      ? ` • Total Payslips Stored: ${totalStoredPayslips}`
                      : ""}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Generating payslips reads immutable FINALIZED snapshots without modifying payroll calculations. Bulk ZIP download is not supported by the backend; download individual PDFs per row.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (useRecordsDrivenView) {
                      void allPayslipsQ.refetch();
                      void approvedRecordsQ.refetch();
                    } else {
                      void payslipsQ.refetch();
                    }
                  }}
                  disabled={
                    payslipsQ.isFetching ||
                    allPayslipsQ.isFetching ||
                    approvedRecordsQ.isFetching
                  }
                  className="h-8 text-xs gap-1"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      payslipsQ.isFetching ||
                      allPayslipsQ.isFetching ||
                      approvedRecordsQ.isFetching
                        ? "animate-spin"
                        : ""
                    }`}
                  />
                  Refresh
                </Button>
                {canCreatePayslips && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={Boolean(batchProgress) || rows.length === 0}
                    onClick={() => void handleBatchGenerateMissing()}
                    className="h-8 text-xs gap-1.5"
                  >
                    {batchProgress && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    {batchProgress
                      ? `Generating ${batchProgress.done}/${batchProgress.total}...`
                      : "Generate Missing (Page)"}
                  </Button>
                )}
              </div>
            </div>

            <div className="max-w-sm">
              <OrgSearchInput
                value={searchInput}
                onChange={setSearchInput}
                onClear={() => {
                  setSearchInput("");
                  setPage(1);
                }}
                ariaLabel="Search employees in payslips list"
                placeholder="Search employee code or name..."
              />
            </div>

            {(payslipsQ.isError ||
              allPayslipsQ.isError ||
              approvedRecordsQ.isError) && (
              <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-destructive flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>
                  {getErrorMessage(
                    allPayslipsQ.error ??
                      approvedRecordsQ.error ??
                      payslipsQ.error,
                    "Unable to load period payslips.",
                  )}
                </span>
              </div>
            )}

            <DataTable
              columns={columns}
              data={rows}
              isLoading={
                payslipsQ.isLoading ||
                allPayslipsQ.isLoading ||
                approvedRecordsQ.isLoading
              }
              isUpdating={
                payslipsQ.isFetching ||
                allPayslipsQ.isFetching ||
                approvedRecordsQ.isFetching
              }
              totalCount={totalCount}
              pageIndex={page - 1}
              pageSize={limit}
              onPageChange={(idx) => setPage(idx + 1)}
              onPageSizeChange={(sz) => {
                setLimit(sz);
                setPage(1);
              }}
              getRowId={(r) => r.employeeId}
              emptyMessage="No approved employees or generated payslips found."
              skeletonRows={6}
            />
          </>
        )}
      </div>

      <div className="shrink-0 flex justify-end px-6 py-3.5 border-t border-border bg-muted/20">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={Boolean(batchProgress)}
          onClick={onClose}
        >
          Close
        </Button>
      </div>
    </Modal>

    <Modal
      isOpen={Boolean(inspectEmpId)}
      onClose={() => setInspectEmpId(null)}
      title={
        inspectPayslipQ.data
          ? `Payslip Metadata: ${inspectPayslipQ.data.employeeName}`
          : "Payslip Metadata"
      }
      description={
        inspectPayslipQ.data
          ? `${inspectPayslipQ.data.periodCode} (${inspectPayslipQ.data.periodName})`
          : "Official published payslip metadata."
      }
      className="max-w-lg p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div className="px-6 py-5 overflow-y-auto space-y-4 text-xs">
        {inspectPayslipQ.isLoading ? (
          <div className="py-8 text-center text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin inline mr-2" />
            Loading payslip metadata...
          </div>
        ) : inspectPayslipQ.isError ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-destructive flex items-center justify-between gap-2"
          >
            <span>
              {getErrorMessage(
                inspectPayslipQ.error,
                "Unable to load payslip metadata.",
              )}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void inspectPayslipQ.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : inspectPayslipQ.data ? (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-2.5 rounded border border-border bg-muted/20">
                <span className="text-[10px] text-muted-foreground block">
                  Gross
                </span>
                <strong className="font-mono">
                  {formatMoneyString(
                    inspectPayslipQ.data.grossEarnings,
                    inspectPayslipQ.data.currency,
                  )}
                </strong>
              </div>
              <div className="p-2.5 rounded border border-border bg-muted/20">
                <span className="text-[10px] text-muted-foreground block">
                  Deductions
                </span>
                <strong className="font-mono text-rose-600">
                  {formatMoneyString(
                    inspectPayslipQ.data.totalDeductions,
                    inspectPayslipQ.data.currency,
                  )}
                </strong>
              </div>
              <div className="p-2.5 rounded border border-emerald-500/30 bg-emerald-500/10">
                <span className="text-[10px] text-muted-foreground block">
                  Net Pay
                </span>
                <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                  {formatMoneyString(
                    inspectPayslipQ.data.netSalary,
                    inspectPayslipQ.data.currency,
                  )}
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-border p-3">
              <div>
                <span className="text-muted-foreground block">File Name</span>
                <span className="font-mono break-all text-foreground">
                  {inspectPayslipQ.data.fileName}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block">File Size</span>
                <span className="font-medium text-foreground">
                  {(inspectPayslipQ.data.fileSize / 1024).toFixed(1)} KB
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block">
                  Calculation / Template
                </span>
                <span className="font-mono text-foreground">
                  v{inspectPayslipQ.data.payrollCalculationVersion} &bull;{" "}
                  {inspectPayslipQ.data.templateVersion}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block">Generated At</span>
                <span className="text-foreground">
                  {new Date(inspectPayslipQ.data.generatedAt).toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        ) : null}
      </div>
      <div className="shrink-0 flex justify-end gap-2 px-6 py-3.5 border-t border-border bg-muted/20">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setInspectEmpId(null)}
        >
          Close
        </Button>
        {canExportPayslips && inspectPayslipQ.data && (
          <Button
            type="button"
            size="sm"
            onClick={() => {
              const matchedRow = rows.find(
                (r) => r.employeeId === inspectPayslipQ.data?.employeeId,
              );
              if (matchedRow) void handleDownload(matchedRow);
            }}
            className="gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            Download PDF
          </Button>
        )}
      </div>
    </Modal>
  </>
  );
}
