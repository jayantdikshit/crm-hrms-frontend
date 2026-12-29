"use client";

import * as React from "react";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import {
  AlertCircle,
  CalendarDays,
  Eye,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
} from "lucide-react";
import { DataTable } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { OrgSearchInput } from "@/features/hr/shared/components/OrgSearchInput";
import {
  normalizeSearchTerm,
  ORG_SEARCH_DEBOUNCE_MS,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import { getErrorMessage } from "@/lib/error/apiError";
import { usePayrollPeriodsQuery } from "@/features/hr/payroll/hooks/usePayrollPeriodQueries";
import type {
  PayrollPeriod,
  PayrollPeriodSortField,
  PayrollPeriodStatus,
} from "@/features/hr/payroll/payrollPeriodTypes";
import { PAYROLL_PERIOD_STATUSES } from "@/schemas/payrollPeriod.schema";
import {
  formatPeriodStatusLabel,
  formatProcessingStatusLabel,
  periodStatusBadgeVariant,
  processingStatusBadgeVariant,
} from "@/features/hr/payroll/utils/payrollFormatters";
import { PayrollPeriodFormModal } from "@/features/hr/payroll/components/PayrollPeriodFormModal";
import { PayrollPeriodDetailModal } from "@/features/hr/payroll/components/PayrollPeriodDetailModal";

export interface PayrollPeriodsTabProps {
  canViewPeriods: boolean;
  canCreatePeriod: boolean;
  canEditPeriod: boolean;
  canApprovePeriod: boolean;
  canViewCalculations: boolean;
  canCreateCalculations: boolean;
  canViewPayslips: boolean;
  canCreatePayslips: boolean;
  canExportPayslips?: boolean;
}

const MONTH_FILTER_OPTIONS = [
  { value: "ALL", label: "All months" },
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

export function PayrollPeriodsTab({
  canViewPeriods,
  canCreatePeriod,
  canEditPeriod,
  canApprovePeriod,
  canViewCalculations,
  canCreateCalculations,
  canViewPayslips,
  canCreatePayslips,
  canExportPayslips = false,
}: PayrollPeriodsTabProps) {
  const currentYear = React.useMemo(() => new Date().getUTCFullYear(), []);
  const yearOptions = React.useMemo(
    () => [
      { value: "ALL", label: "All years" },
      ...[currentYear + 1, currentYear, currentYear - 1, currentYear - 2].map(
        (y) => ({
          value: String(y),
          label: String(y),
        }),
      ),
    ],
    [currentYear],
  );

  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(10);
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = useDebouncedValue(
    searchInput,
    ORG_SEARCH_DEBOUNCE_MS,
    {
      normalize: normalizeSearchTerm,
      onSettledChange: () => setPage(1),
    },
  );
  const [yearFilter, setYearFilter] = React.useState<string>("ALL");
  const [monthFilter, setMonthFilter] = React.useState<string>("ALL");
  const [statusFilter, setStatusFilter] = React.useState<
    "ALL" | PayrollPeriodStatus
  >("ALL");
  const [sorting, setSorting] = React.useState<SortingState>([
    { id: "startDate", desc: true },
  ]);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingPeriod, setEditingPeriod] =
    React.useState<PayrollPeriod | null>(null);
  const [detailPeriodId, setDetailPeriodId] = React.useState<string | null>(
    null,
  );

  const activeSort = sorting[0];
  const sortBy =
    (activeSort?.id as PayrollPeriodSortField | undefined) ?? "startDate";
  const sortOrder: "asc" | "desc" = activeSort
    ? activeSort.desc
      ? "desc"
      : "asc"
    : "desc";

  const queryParams = React.useMemo(
    () => ({
      page,
      limit,
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      ...(yearFilter !== "ALL" ? { year: Number(yearFilter) } : {}),
      ...(monthFilter !== "ALL" ? { month: Number(monthFilter) } : {}),
      ...(statusFilter !== "ALL" ? { status: statusFilter } : {}),
      sortBy,
      sortOrder,
    }),
    [
      page,
      limit,
      debouncedSearch,
      yearFilter,
      monthFilter,
      statusFilter,
      sortBy,
      sortOrder,
    ],
  );

  const { data, isLoading, isFetching, isError, error, refetch } =
    usePayrollPeriodsQuery(queryParams, canViewPeriods);

  const items = data?.data ?? [];
  const totalCount = data?.meta?.total ?? items.length;

  const columns = React.useMemo<ColumnDef<PayrollPeriod>[]>(
    () => [
      {
        accessorKey: "periodCode",
        header: "Period",
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-foreground">
              {row.original.periodName}
            </div>
            <Badge variant="outline" className="font-mono text-[10px] mt-0.5">
              {row.original.periodCode}
            </Badge>
          </div>
        ),
      },
      {
        accessorKey: "startDate",
        header: "Cycle Dates",
        cell: ({ row }) => (
          <div className="text-xs font-mono">
            <div>
              {row.original.startDate} &rarr; {row.original.endDate}
            </div>
            <div className="text-[11px] text-muted-foreground">
              Pay: {row.original.paymentDate}
            </div>
          </div>
        ),
      },
      {
        id: "payrollFrequency",
        enableSorting: false,
        header: "Frequency",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {row.original.payrollFrequency}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Lifecycle Status",
        cell: ({ row }) => (
          <Badge variant={periodStatusBadgeVariant(row.original.status)}>
            {row.original.status === "FINALIZED" && (
              <Lock className="h-3 w-3 mr-1" />
            )}
            {formatPeriodStatusLabel(row.original.status)}
          </Badge>
        ),
      },
      {
        id: "processingProgress",
        enableSorting: false,
        header: "Processing Progress",
        cell: ({ row }) => {
          const proc = row.original.processing;
          return (
            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-1.5">
                <Badge
                  variant={processingStatusBadgeVariant(proc.processingStatus)}
                  className="text-[10px]"
                >
                  {formatProcessingStatusLabel(proc.processingStatus)}
                </Badge>
                <span className="font-mono text-muted-foreground">
                  {proc.successfulEmployees}/{proc.totalEligibleEmployees}
                </span>
              </div>
              {proc.failedEmployees > 0 && (
                <Badge variant="destructive" className="text-[10px]">
                  {proc.failedEmployees} failed
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: "actions",
        enableSorting: false,
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => {
          const period = row.original;
          return (
            <div className="flex justify-end gap-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2.5 text-xs gap-1"
                onClick={() => setDetailPeriodId(period.id)}
              >
                <Eye className="h-3.5 w-3.5" />
                Manage
              </Button>
              {canEditPeriod && period.status === "DRAFT" && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs gap-1"
                  aria-label={`Edit ${period.periodCode}`}
                  onClick={() => {
                    setEditingPeriod(period);
                    setFormOpen(true);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [canEditPeriod],
  );

  if (!canViewPeriods) {
    return (
      <Card className="p-8 border-border text-center text-xs text-muted-foreground">
        Viewing payroll periods requires &ldquo;payroll.view&rdquo; permission.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-foreground flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-primary" />
            Payroll Periods
          </h2>
          <p className="text-xs text-muted-foreground">
            Open monthly payroll cycles, run batch calculations, resolve failures, and approve or finalize payroll runs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="gap-1.5 h-8 text-xs"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          {canCreatePeriod && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingPeriod(null);
                setFormOpen(true);
              }}
              className="gap-1.5 h-8 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Period
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <Card className="p-3 border-border">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <div className="sm:col-span-5">
            <OrgSearchInput
              value={searchInput}
              onChange={setSearchInput}
              onClear={() => {
                setSearchInput("");
                setDebouncedSearch("");
                setPage(1);
              }}
              ariaLabel="Search payroll periods"
              placeholder="Search by period name or code..."
            />
          </div>
          <div className="sm:col-span-2">
            <Select
              aria-label="Filter periods by year"
              value={yearFilter}
              onChange={(e) => {
                setYearFilter(e.target.value);
                setPage(1);
              }}
              options={yearOptions}
            />
          </div>
          <div className="sm:col-span-2">
            <Select
              aria-label="Filter periods by month"
              value={monthFilter}
              onChange={(e) => {
                setMonthFilter(e.target.value);
                setPage(1);
              }}
              options={MONTH_FILTER_OPTIONS}
            />
          </div>
          <div className="sm:col-span-3">
            <Select
              aria-label="Filter periods by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "ALL" | PayrollPeriodStatus);
                setPage(1);
              }}
              options={[
                { value: "ALL", label: "All lifecycle statuses" },
                ...PAYROLL_PERIOD_STATUSES.map((s) => ({
                  value: s,
                  label: formatPeriodStatusLabel(s),
                })),
              ]}
            />
          </div>
        </div>
      </Card>

      {isError && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 flex items-center justify-between gap-3 text-xs text-destructive"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {getErrorMessage(error, "Unable to load payroll periods.")}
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
      )}

      <DataTable
        columns={columns}
        data={items}
        isLoading={isLoading}
        isUpdating={isFetching && !isLoading}
        totalCount={totalCount}
        pageIndex={page - 1}
        pageSize={limit}
        onPageChange={(nextIdx) => setPage(nextIdx + 1)}
        onPageSizeChange={(nextSize) => {
          setLimit(nextSize);
          setPage(1);
        }}
        sorting={sorting}
        onSortingChange={(nextSorting) => {
          setSorting(nextSorting);
          setPage(1);
        }}
        manualSorting
        getRowId={(row) => row.id}
        emptyMessage="No payroll periods found. Click 'Create Period' to open a payroll cycle."
        skeletonRows={6}
      />

      <PayrollPeriodFormModal
        isOpen={formOpen}
        editingPeriod={editingPeriod}
        onClose={() => {
          setFormOpen(false);
          setEditingPeriod(null);
        }}
      />

      <PayrollPeriodDetailModal
        periodId={detailPeriodId}
        onClose={() => setDetailPeriodId(null)}
        canViewPeriods={canViewPeriods}
        canEditPeriod={canEditPeriod}
        canApprovePeriod={canApprovePeriod}
        canViewCalculations={canViewCalculations}
        canCreateCalculations={canCreateCalculations}
        canViewPayslips={canViewPayslips}
        canCreatePayslips={canCreatePayslips}
        canExportPayslips={canExportPayslips}
      />
    </div>
  );
}
