"use client";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { AlertCircle, Eye, RefreshCw } from "lucide-react";
import { DataTable } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useHrEmployeePayrollHistoryQuery } from "@/features/hr/payroll/hooks/usePayrollPeriodQueries";
import type { EssPayrollHistoryItem } from "@/features/hr/payroll/essPayrollTypes";
import { PayrollHistoryDetailModal } from "@/features/hr/payroll/components/PayrollHistoryDetailModal";
import { getErrorMessage } from "@/lib/error/apiError";
import { formatMoneyString } from "@/features/hr/payroll/utils/payrollFormatters";

export interface HrEmployeePayrollHistoryModalProps {
  isOpen: boolean;
  employeeId: string | null;
  employeeCode?: string | null;
  employeeName?: string | null;
  canDownloadPayslip?: boolean;
  onClose: () => void;
}

const MONTH_OPTIONS = [
  { value: "", label: "All months" },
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

export function HrEmployeePayrollHistoryModal({
  isOpen,
  employeeId,
  employeeCode,
  employeeName,
  canDownloadPayslip = false,
  onClose,
}: HrEmployeePayrollHistoryModalProps) {
  const currentYear = React.useMemo(() => new Date().getUTCFullYear(), []);
  const yearOptions = React.useMemo(
    () => [
      { value: "", label: "All years" },
      ...[currentYear + 1, currentYear, currentYear - 1, currentYear - 2].map(
        (y) => ({ value: String(y), label: String(y) }),
      ),
    ],
    [currentYear],
  );

  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(10);
  const [yearFilter, setYearFilter] = React.useState("");
  const [monthFilter, setMonthFilter] = React.useState("");
  const [selectedItem, setSelectedItem] =
    React.useState<EssPayrollHistoryItem | null>(null);

  React.useEffect(() => {
    setPage(1);
    setYearFilter("");
    setMonthFilter("");
    setSelectedItem(null);
  }, [employeeId, isOpen]);

  const queryParams = React.useMemo(
    () => ({
      page,
      limit,
      ...(yearFilter ? { year: Number(yearFilter) } : {}),
      ...(monthFilter ? { month: Number(monthFilter) } : {}),
    }),
    [page, limit, yearFilter, monthFilter],
  );

  const historyQ = useHrEmployeePayrollHistoryQuery(
    employeeId ?? "",
    queryParams,
    isOpen && Boolean(employeeId),
  );

  const columns = React.useMemo<ColumnDef<EssPayrollHistoryItem>[]>(
    () => [
      {
        accessorKey: "periodCode",
        header: "Payroll Period",
        cell: ({ row }) => (
          <div>
            <span className="font-semibold text-foreground block">
              {row.original.periodName}
            </span>
            <span className="font-mono text-[10px] text-muted-foreground">
              {row.original.periodCode} &bull; {row.original.startDate} to{" "}
              {row.original.endDate}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "paymentDate",
        header: "Payment Date",
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.paymentDate}</span>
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
        accessorKey: "netSalary",
        header: () => <div className="text-right">Net Pay</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
            {formatMoneyString(row.original.netSalary, row.original.currency)}
          </div>
        ),
      },
      {
        id: "payslip",
        header: "Payslip",
        cell: ({ row }) =>
          row.original.payslipAvailable ? (
            <Badge variant="success" className="text-[10px]">
              Published
            </Badge>
          ) : (
            <Badge variant="secondary" className="text-[10px]">
              Not Generated
            </Badge>
          ),
      },
      {
        id: "actions",
        header: () => <div className="text-right">Details</div>,
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs gap-1"
              onClick={() => setSelectedItem(row.original)}
            >
              <Eye className="h-3.5 w-3.5" />
              Breakdown
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={
          employeeName
            ? `Employee Payroll History: ${employeeName}${
                employeeCode ? ` (${employeeCode})` : ""
              }`
            : "Employee Finalized Payroll History"
        }
        description="Finalized and approved monthly payroll records for this employee."
        className="max-w-4xl p-0 shadow-lg"
        headerClassName="px-6 py-4"
        bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
      >
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-32">
                <Select
                  aria-label="Filter employee payroll history by year"
                  value={yearFilter}
                  onChange={(e) => {
                    setYearFilter(e.target.value);
                    setPage(1);
                  }}
                  options={yearOptions}
                />
              </div>
              <div className="w-36">
                <Select
                  aria-label="Filter employee payroll history by month"
                  value={monthFilter}
                  onChange={(e) => {
                    setMonthFilter(e.target.value);
                    setPage(1);
                  }}
                  options={MONTH_OPTIONS}
                />
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void historyQ.refetch()}
              disabled={historyQ.isFetching}
              className="h-8 text-xs gap-1"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  historyQ.isFetching ? "animate-spin" : ""
                }`}
              />
              Refresh
            </Button>
          </div>

          {historyQ.isError ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/5 p-3.5 text-destructive flex items-center justify-between gap-2"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {getErrorMessage(
                  historyQ.error,
                  "Unable to load employee payroll history.",
                )}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void historyQ.refetch()}
              >
                Retry
              </Button>
            </div>
          ) : (
            <DataTable
              columns={columns}
              data={historyQ.data?.data ?? []}
              isLoading={historyQ.isLoading}
              isUpdating={historyQ.isFetching && !historyQ.isLoading}
              totalCount={historyQ.data?.meta.total ?? 0}
              pageIndex={page - 1}
              pageSize={limit}
              onPageChange={(idx) => setPage(idx + 1)}
              onPageSizeChange={(sz) => {
                setLimit(sz);
                setPage(1);
              }}
              getRowId={(r) => r.payrollRecordId}
              emptyMessage="No finalized payroll history found for this employee."
              skeletonRows={4}
            />
          )}
        </div>

        <div className="shrink-0 flex justify-end px-6 py-3.5 border-t border-border bg-muted/20">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </Modal>

      <PayrollHistoryDetailModal
        isOpen={Boolean(selectedItem)}
        employeeId={employeeId}
        periodItem={selectedItem}
        canDownloadPayslip={canDownloadPayslip}
        onClose={() => setSelectedItem(null)}
      />
    </>
  );
}
