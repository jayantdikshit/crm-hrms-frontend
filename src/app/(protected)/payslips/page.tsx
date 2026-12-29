"use client";

import * as React from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import {
  useHrmsEligibility,
  useMyProfileEligibility,
} from "@/hooks/useHrmsEligibility";
import { ORG_LIST_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import { DataTable } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  downloadMyPayslipPdf,
  essPayrollKeys,
  getMyPayrollHistory,
} from "@/features/hr/payroll/essPayrollService";
import type { EssPayrollHistoryItem } from "@/features/hr/payroll/essPayrollTypes";
import {
  PayslipDetailModal,
  triggerBlobDownload,
} from "@/features/hr/payroll/components/PayslipDetailModal";
import { PayrollHistoryDetailModal } from "@/features/hr/payroll/components/PayrollHistoryDetailModal";

const MONTHS = [
  { value: "", label: "All Months" },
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

export default function MyPayslipsPage() {
  const { user, hasPermission } = useAuth();
  const { linkedProfile, isCheckingProfile } = useMyProfileEligibility();
  const { restrictionReason } = useHrmsEligibility();

  const isPendingApproval = restrictionReason === "PENDING_APPROVAL";
  const isSeparated = restrictionReason === "OFFBOARDED";

  const canViewPayslips = hasPermission("payslips.view_own") && !isPendingApproval;
  const canViewHistory =
    hasPermission("payroll.history.view_own") && !isPendingApproval;
  const employeeId = linkedProfile?.id ?? null;

  const currentYear = React.useMemo(() => new Date().getFullYear(), []);
  const yearOptions = React.useMemo(
    () => [
      { value: "", label: "All Years" },
      ...Array.from({ length: 5 }, (_, idx) => {
        const yr = String(currentYear - idx);
        return { value: yr, label: yr };
      }),
    ],
    [currentYear],
  );

  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(20);
  const [yearFilter, setYearFilter] = React.useState("");
  const [monthFilter, setMonthFilter] = React.useState("");
  const [selectedPayslipPeriod, setSelectedPayslipPeriod] =
    React.useState<EssPayrollHistoryItem | null>(null);
  const [selectedHistoryPeriod, setSelectedHistoryPeriod] =
    React.useState<EssPayrollHistoryItem | null>(null);
  const [downloadingPeriodId, setDownloadingPeriodId] = React.useState<
    string | null
  >(null);

  const queryParams = React.useMemo(
    () => ({
      page,
      limit,
      ...(yearFilter ? { year: Number(yearFilter) } : {}),
      ...(monthFilter ? { month: Number(monthFilter) } : {}),
    }),
    [page, limit, yearFilter, monthFilter],
  );

  const {
    data: historyRes,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: essPayrollKeys.historyList(user?.id, employeeId, queryParams),
    queryFn: ({ signal }) =>
      getMyPayrollHistory(employeeId!, queryParams, { signal }),
    enabled: !isCheckingProfile && Boolean(employeeId) && canViewHistory,
    placeholderData: keepPreviousData,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  const periods = React.useMemo(() => historyRes?.data ?? [], [historyRes?.data]);
  const meta = React.useMemo(
    () =>
      historyRes?.meta ?? {
        total: 0,
        page,
        limit,
        totalPages: 0,
      },
    [historyRes?.meta, page, limit],
  );

  React.useEffect(() => {
    if (
      !isLoading &&
      !isFetching &&
      !isError &&
      meta.totalPages > 0 &&
      page > meta.totalPages
    ) {
      setPage(meta.totalPages);
    }
  }, [isLoading, isFetching, isError, meta.totalPages, page]);

  const handleDirectDownload = React.useCallback(
    async (item: EssPayrollHistoryItem) => {
      if (!employeeId || !item.payslipAvailable || downloadingPeriodId) return;
      setDownloadingPeriodId(item.periodId);
      try {
        const res = await downloadMyPayslipPdf(item.periodId, employeeId);
        triggerBlobDownload(res.blob, res.fileName);
        toast.success(`Downloaded ${res.fileName}`);
      } catch (err: unknown) {
        toast.error("Failed to download payslip PDF", {
          description: getErrorMessage(
            err,
            "Unable to download payslip. Please check payslip details and retry.",
          ),
        });
      } finally {
        setDownloadingPeriodId(null);
      }
    },
    [employeeId, downloadingPeriodId],
  );

  const columns = React.useMemo<ColumnDef<EssPayrollHistoryItem, unknown>[]>(
    () => [
      {
        id: "period",
        header: "Payroll Period",
        enableSorting: false,
        meta: {
          headerClassName: "min-w-[200px]",
        },
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-foreground">
                {item.periodName}
              </p>
              <p className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                {item.periodCode} &bull; {item.startDate} to {item.endDate}
              </p>
            </div>
          );
        },
      },
      {
        id: "paymentDate",
        header: "Payment Date",
        enableSorting: false,
        meta: {
          headerClassName: "min-w-[110px]",
        },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-foreground whitespace-nowrap">
            {row.original.paymentDate}
          </span>
        ),
      },
      {
        id: "gross",
        header: "Gross Earnings",
        enableSorting: false,
        meta: {
          headerClassName: "min-w-[120px]",
        },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-foreground whitespace-nowrap">
            {row.original.currency} {row.original.grossEarnings}
          </span>
        ),
      },
      {
        id: "deductions",
        header: "Deductions",
        enableSorting: false,
        meta: {
          headerClassName: "min-w-[115px]",
        },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-amber-600 whitespace-nowrap">
            {row.original.currency} {row.original.totalDeductions}
          </span>
        ),
      },
      {
        id: "netPay",
        header: "Net Pay",
        enableSorting: false,
        meta: {
          headerClassName: "min-w-[120px]",
        },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-bold text-emerald-600 whitespace-nowrap">
            {row.original.currency} {row.original.netSalary}
          </span>
        ),
      },
      {
        id: "payslipStatus",
        header: "Payslip",
        enableSorting: false,
        meta: {
          headerClassName: "min-w-[95px]",
        },
        cell: ({ row }) =>
          row.original.payslipAvailable ? (
            <Badge variant="success" className="text-[10px]">
              Available
            </Badge>
          ) : (
            <Badge variant="secondary" className="text-[10px]">
              Pending
            </Badge>
          ),
      },
      {
        id: "actions",
        header: () => <div className="text-right">Actions</div>,
        enableSorting: false,
        meta: {
          headerClassName: "min-w-[200px] text-right",
        },
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex items-center justify-end gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 gap-1 text-xs"
                onClick={() => setSelectedHistoryPeriod(item)}
                title="View detailed earnings and deductions breakdown"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                Breakdown
              </Button>
              {canViewPayslips && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 gap-1 text-xs"
                  onClick={() => setSelectedPayslipPeriod(item)}
                  title="View payslip details"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Payslip
                </Button>
              )}
              {canViewPayslips && item.payslipAvailable && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 gap-1 text-xs"
                  disabled={downloadingPeriodId === item.periodId}
                  onClick={() => handleDirectDownload(item)}
                  title="Download PDF payslip"
                >
                  {downloadingPeriodId === item.periodId ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  PDF
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [canViewPayslips, downloadingPeriodId, handleDirectDownload],
  );

  if (isCheckingProfile) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>Loading payslips workspace...</span>
      </div>
    );
  }

  if (isPendingApproval) {
    return (
      <div className="py-12 flex items-center justify-center">
        <Card className="max-w-lg w-full p-6 border-amber-500/30 bg-amber-500/5 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-full bg-amber-500/15 text-amber-600 flex items-center justify-center">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-foreground">
              Payslips Unavailable Pending Onboarding Approval
            </h1>
            <p className="text-xs text-muted-foreground">
              Payroll records and payslips are generated only after your profile
              is approved and payroll periods are finalized.
            </p>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link href="/">Return to Dashboard</Link>
          </Button>
        </Card>
      </div>
    );
  }

  if (!employeeId) {
    return (
      <div className="py-12 flex items-center justify-center">
        <Card className="max-w-lg w-full p-6 border-border text-center space-y-3">
          <FileSpreadsheet className="h-8 w-8 mx-auto text-muted-foreground/60" />
          <p className="text-sm font-semibold text-foreground">
            Linked Employee Profile Required
          </p>
          <p className="text-xs text-muted-foreground">
            Payslips and payroll history belong to linked employee accounts.
          </p>
        </Card>
      </div>
    );
  }

  const hasFilters = Boolean(yearFilter || monthFilter);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <FileSpreadsheet
              className="h-5 w-5 text-primary"
              aria-hidden="true"
            />
            My Payslips &amp; Payroll History
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Inspect finalized monthly payroll breakdowns, payment dates, and
            securely download official PDF payslips.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching || !canViewHistory}
          className="gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh
        </Button>
      </div>

      {isSeparated && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs flex items-start gap-2.5">
          <FileText className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-foreground">
              Separated Account — Historical Finalized Payslips
            </p>
            <p className="text-muted-foreground mt-0.5">
              Read-only access to your published payslip PDFs from finalized
              payroll periods.
            </p>
          </div>
        </div>
      )}

      {!canViewHistory ? (
        <Card className="p-6 text-center text-xs text-muted-foreground space-y-2">
          <p className="font-semibold text-foreground">
            Payroll Period Listing Permission Not Assigned
          </p>
          <p>
            Viewing period history requires the{" "}
            <code>payroll.history.view_own</code> permission on your role.
          </p>
        </Card>
      ) : (
        <Card className="border-border overflow-hidden">
          <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <CardTitle className="text-sm font-bold">
                Payroll History ({meta.total})
              </CardTitle>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Only finalized and approved payroll periods are shown.
              </p>
            </div>

            <div className="flex flex-wrap items-end gap-2">
              <div className="w-28">
                <label className="block text-[11px] font-medium mb-1 text-muted-foreground">
                  Year
                </label>
                <select
                  aria-label="Filter by year"
                  value={yearFilter}
                  onChange={(e) => {
                    setYearFilter(e.target.value);
                    setPage(1);
                  }}
                  className="h-9 w-full px-2.5 rounded-md border border-input bg-background text-xs"
                >
                  {yearOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="w-32">
                <label className="block text-[11px] font-medium mb-1 text-muted-foreground">
                  Month
                </label>
                <select
                  aria-label="Filter by month"
                  value={monthFilter}
                  onChange={(e) => {
                    setMonthFilter(e.target.value);
                    setPage(1);
                  }}
                  className="h-9 w-full px-2.5 rounded-md border border-input bg-background text-xs"
                >
                  {MONTHS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              {hasFilters && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setYearFilter("");
                    setMonthFilter("");
                    setPage(1);
                  }}
                  className="gap-1 text-xs h-9"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="pt-0">
            {isError ? (
              <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3.5 py-3 flex items-center justify-between gap-3">
                <div className="flex items-start gap-2 text-xs text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    {getErrorMessage(error, "Unable to load your payslips.")}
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
              </div>
            ) : (
              <DataTable
                columns={columns}
                data={periods}
                isLoading={isLoading}
                isUpdating={isFetching && !isLoading}
                totalCount={meta.total}
                pageIndex={Math.max(0, page - 1)}
                pageSize={limit}
                onPageChange={(nextIndex) => setPage(nextIndex + 1)}
                onPageSizeChange={(nextSize) => {
                  setLimit(nextSize);
                  setPage(1);
                }}
                bodyCellClassName="py-2.5"
                emptyMessage={
                  hasFilters
                    ? "No payslips match the selected filters."
                    : "No finalized payslips available yet."
                }
                skeletonRows={4}
              />
            )}
          </CardContent>
        </Card>
      )}

      <PayslipDetailModal
        isOpen={Boolean(selectedPayslipPeriod)}
        employeeId={employeeId}
        periodItem={selectedPayslipPeriod}
        onClose={() => setSelectedPayslipPeriod(null)}
      />

      <PayrollHistoryDetailModal
        isOpen={Boolean(selectedHistoryPeriod)}
        employeeId={employeeId}
        periodItem={selectedHistoryPeriod}
        canDownloadPayslip={canViewPayslips}
        onClose={() => setSelectedHistoryPeriod(null)}
      />
    </div>
  );
}
