"use client";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertCircle, History, Info, RefreshCw, RotateCcw } from "lucide-react";
import { DataTable } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { getEmployeeLeaveTransactions } from "@/features/hr/leaves/leavesService";
import {
  LEAVE_TRANSACTION_TYPE_LABELS,
  LEAVE_TRANSACTION_TYPES,
  type LeaveTransactionTypeValue,
} from "@/schemas/leave.schema";
import type {
  LeaveTransactionItem,
  LeaveTypeItem,
} from "@/features/hr/leaves/types";

export interface EmployeeLeaveTransactionsSectionProps {
  employeeId: string;
  year: number;
  leaveTypes: LeaveTypeItem[];
  typeMap: Record<string, LeaveTypeItem>;
  canViewTransactions: boolean;
}

export function EmployeeLeaveTransactionsSection({
  employeeId,
  year,
  leaveTypes,
  typeMap,
  canViewTransactions,
}: EmployeeLeaveTransactionsSectionProps) {
  const { user } = useAuth();
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(10);
  const [txTypeFilter, setTxTypeFilter] = React.useState("");
  const [leaveTypeFilter, setLeaveTypeFilter] = React.useState("");

  React.useEffect(() => {
    setPage(1);
  }, [employeeId, year]);

  const queryParams = React.useMemo(
    () => ({
      year,
      page,
      limit,
      ...(txTypeFilter ? { transactionType: txTypeFilter } : {}),
      ...(leaveTypeFilter ? { leaveTypeId: leaveTypeFilter } : {}),
    }),
    [year, page, limit, txTypeFilter, leaveTypeFilter],
  );

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: [
      "emp-leave-transactions",
      user?.id ?? null,
      employeeId,
      queryParams,
    ],
    queryFn: ({ signal }) =>
      getEmployeeLeaveTransactions(employeeId, queryParams, { signal }),
    enabled: Boolean(employeeId) && canViewTransactions,
    placeholderData: keepPreviousData,
  });

  const rows = data?.data ?? [];
  const total = data?.meta.total ?? 0;

  const columns = React.useMemo<ColumnDef<LeaveTransactionItem>[]>(
    () => [
      {
        accessorKey: "createdAt",
        header: "Date",
        cell: ({ row }) => (
          <span className="font-mono text-muted-foreground text-xs">
            {row.original.createdAt
              ? String(row.original.createdAt).slice(0, 10)
              : row.original.year}
          </span>
        ),
      },
      {
        accessorKey: "transactionType",
        header: "Transaction",
        cell: ({ row }) => {
          const code = row.original.transactionType as LeaveTransactionTypeValue;
          return (
            <Badge variant="outline" className="text-[10px]">
              {LEAVE_TRANSACTION_TYPE_LABELS[code] ||
                row.original.transactionType}
            </Badge>
          );
        },
      },
      {
        accessorKey: "leaveTypeId",
        header: "Leave Type",
        cell: ({ row }) => {
          const lt = typeMap[row.original.leaveTypeId];
          return (
            <span className="text-xs font-medium">
              {lt ? `${lt.name} (${lt.code})` : row.original.leaveTypeId}
            </span>
          );
        },
      },
      {
        accessorKey: "days",
        header: "Days",
        cell: ({ row }) => (
          <span
            className={`font-mono font-semibold text-xs ${
              row.original.days >= 0 ? "text-emerald-600" : "text-rose-600"
            }`}
          >
            {row.original.days >= 0
              ? `+${row.original.days}`
              : row.original.days}
          </span>
        ),
      },
      {
        id: "availableDelta",
        header: "Available Balance",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground">
            {row.original.previousAvailable} &rarr;{" "}
            <strong className="text-foreground">
              {row.original.newAvailable}
            </strong>
          </span>
        ),
      },
      {
        accessorKey: "remarks",
        header: "Remarks",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground line-clamp-2">
            {row.original.remarks || "—"}
          </span>
        ),
      },
    ],
    [typeMap],
  );

  if (!employeeId) return null;

  if (!canViewTransactions) {
    return (
      <div className="rounded-md border border-border bg-muted/20 px-3 py-2.5 text-xs text-muted-foreground flex items-center gap-2">
        <Info className="h-4 w-4 shrink-0" />
        <span>
          Employee leave transaction ledger requires{" "}
          <code>leave_balances.view_team_transactions</code>.
        </span>
      </div>
    );
  }

  return (
    <div className="pt-3 border-t border-border/60 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-muted-foreground" />
          <span className="text-xs font-semibold text-foreground">
            Employee Leave Balance Ledger ({total})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {leaveTypes.length > 0 && (
            <select
              aria-label="Filter employee transactions by leave type"
              value={leaveTypeFilter}
              onChange={(e) => {
                setLeaveTypeFilter(e.target.value);
                setPage(1);
              }}
              className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
            >
              <option value="">All Leave Types</option>
              {leaveTypes.map((lt) => (
                <option key={lt.id} value={lt.id}>
                  {lt.name} ({lt.code})
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter employee transactions by type"
            value={txTypeFilter}
            onChange={(e) => {
              setTxTypeFilter(e.target.value);
              setPage(1);
            }}
            className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
          >
            <option value="">All Transaction Types</option>
            {LEAVE_TRANSACTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {LEAVE_TRANSACTION_TYPE_LABELS[t]}
              </option>
            ))}
          </select>

          {(leaveTypeFilter || txTypeFilter) && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setLeaveTypeFilter("");
                setTxTypeFilter("");
                setPage(1);
              }}
              className="h-8 px-2 text-xs gap-1"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </Button>
          )}
        </div>
      </div>

      {isError ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center justify-between text-xs text-destructive">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {getErrorMessage(error, "Unable to load employee balance ledger.")}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            className="gap-1 h-7 text-xs"
          >
            <RefreshCw className="h-3 w-3" /> Retry
          </Button>
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          getRowId={(row) => row.id}
          isLoading={isLoading}
          isUpdating={isFetching && !isLoading}
          totalCount={total}
          pageIndex={Math.max(0, page - 1)}
          pageSize={limit}
          onPageChange={(nextIndex) => setPage(nextIndex + 1)}
          onPageSizeChange={(nextSize) => {
            setLimit(nextSize);
            setPage(1);
          }}
          emptyMessage={`No balance transactions recorded for ${year}.`}
          skeletonRows={4}
        />
      )}
    </div>
  );
}
