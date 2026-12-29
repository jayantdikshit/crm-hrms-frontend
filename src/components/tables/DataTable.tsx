"use client";

import * as React from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
  type RowSelectionState,
} from "@tanstack/react-table";
import { ChevronUp, ChevronDown, ChevronsUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/utils/cn";
import { Button } from "@/components/ui/button";
import { getDataTablePaginationState } from "./pagination";

interface ColumnMetaClasses {
  headerClassName?: string;
  cellClassName?: string;
}

function getColumnMetaClasses(meta: unknown): ColumnMetaClasses {
  if (!meta || typeof meta !== "object") return {};
  const record = meta as Record<string, unknown>;
  return {
    headerClassName:
      typeof record.headerClassName === "string" ? record.headerClassName : undefined,
    cellClassName:
      typeof record.cellClassName === "string" ? record.cellClassName : undefined,
  };
}

interface DataTableProps<TData> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ColumnDef<T, TValue> is invariant in TValue across TanStack columns
  columns: ColumnDef<TData, any>[];
  data: TData[];
  isLoading?: boolean;
  isUpdating?: boolean;
  totalCount?: number;
  pageIndex?: number;
  pageSize?: number;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
  manualSorting?: boolean;
  getRowId?: (originalRow: TData, index: number) => string;
  enableRowSelection?: boolean;
  onRowSelectionChange?: (rows: TData[]) => void;
  emptyMessage?: string;
  emptyComponent?: React.ReactNode;
  skeletonRows?: number;
  tableClassName?: string;
  headerCellClassName?: string;
  bodyCellClassName?: string;
  containerClassName?: string;
  showRangeSummary?: boolean;
  hideWhenEmpty?: boolean;
}

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

export function DataTable<TData>({
  columns,
  data,
  isLoading = false,
  isUpdating = false,
  totalCount,
  pageIndex = 0,
  pageSize = 20,
  onPageChange,
  onPageSizeChange,
  sorting: controlledSorting,
  onSortingChange: onControlledSortingChange,
  manualSorting = false,
  getRowId,
  enableRowSelection = false,
  onRowSelectionChange,
  emptyMessage = "No records found.",
  emptyComponent,
  skeletonRows = 10,
  tableClassName,
  headerCellClassName,
  bodyCellClassName,
  containerClassName,
  showRangeSummary = false,
  hideWhenEmpty = false,
}: DataTableProps<TData>) {
  const [internalSorting, setInternalSorting] = React.useState<SortingState>([]);
  const [internalPageIndex, setInternalPageIndex] = React.useState<number>(pageIndex);
  const [internalPageSize, setInternalPageSize] = React.useState<number>(pageSize);
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({});
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});
  const sorting = controlledSorting ?? internalSorting;

  const isManualPagination = Boolean(onPageChange);
  const activePageSize = onPageSizeChange ? pageSize : internalPageSize;
  const effectiveTotalCount =
    totalCount ?? (!isManualPagination && data.length > 0 ? data.length : undefined);
  const maxPageIndex =
    effectiveTotalCount !== undefined && activePageSize > 0
      ? Math.max(0, Math.ceil(effectiveTotalCount / activePageSize) - 1)
      : 0;
  const activePageIndex = isManualPagination
    ? pageIndex
    : Math.min(internalPageIndex, maxPageIndex);

  const handlePageChange = React.useCallback(
    (nextPage: number) => {
      if (onPageChange) {
        onPageChange(nextPage);
      } else {
        setInternalPageIndex(Math.max(0, nextPage));
      }
    },
    [onPageChange],
  );

  const handlePageSizeChange = React.useCallback(
    (nextSize: number) => {
      if (onPageSizeChange) {
        onPageSizeChange(nextSize);
      } else {
        setInternalPageSize(nextSize);
        setInternalPageIndex(0);
      }
    },
    [onPageSizeChange],
  );

  const handleSortingChange = React.useCallback(
    (updater: SortingState | ((old: SortingState) => SortingState)) => {
      const next =
        typeof updater === "function" ? updater(sorting) : updater;
      if (onControlledSortingChange) {
        onControlledSortingChange(next);
      } else {
        setInternalSorting(next);
      }
    },
    [sorting, onControlledSortingChange],
  );

  const {
    pageCount,
    showPagination,
    canPrevPage,
    canNextPage,
    totalLabel,
    pageLabel,
  } = getDataTablePaginationState({
    totalCount: effectiveTotalCount,
    pageIndex: activePageIndex,
    pageSize: activePageSize,
    hasManualPagination: isManualPagination,
    dataLength: data.length,
    showRangeSummary,
    hideWhenEmpty,
  });

  const table = useReactTable({
    data,
    columns,
    getRowId,
    state: {
      sorting,
      columnVisibility,
      rowSelection,
      pagination: { pageIndex: activePageIndex, pageSize: activePageSize },
    },
    manualPagination: isManualPagination,
    manualSorting,
    pageCount,
    onSortingChange: handleSortingChange,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: (updater) => {
      const next =
        typeof updater === "function" ? updater(rowSelection) : updater;
      setRowSelection(next);
      if (onRowSelectionChange) {
        const selectedRows = Object.keys(next)
          .filter((k) => next[k])
          .map((k) => data[Number(k)]);
        onRowSelectionChange(selectedRows);
      }
    },
    enableRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: manualSorting ? undefined : getSortedRowModel(),
    getPaginationRowModel: !isManualPagination ? getPaginationRowModel() : undefined,
  });

  return (
    <div className="flex flex-col gap-3">
      {/* Table */}
      <div
        className={cn(
          "rounded-lg border border-border bg-card overflow-x-visible",
          containerClassName,
        )}
      >
        <div className="overflow-x-auto">
          <table
            className={cn("w-full text-sm", tableClassName)}
            role="grid"
            aria-busy={isLoading || isUpdating}
          >
            {/* Header */}
            <thead className="bg-muted/50">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const sorted = header.column.getIsSorted();
                    const { headerClassName: colHeaderClass } =
                      getColumnMetaClasses(header.column.columnDef.meta);

                    return (
                      <th
                        key={header.id}
                        scope="col"
                        className={cn(
                          "h-10 px-4 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider whitespace-nowrap select-none",
                          canSort && "cursor-pointer hover:text-foreground transition-colors",
                          headerCellClassName,
                          colHeaderClass,
                        )}
                        onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                        aria-sort={
                          sorted === "asc"
                            ? "ascending"
                            : sorted === "desc"
                            ? "descending"
                            : canSort
                            ? "none"
                            : undefined
                        }
                      >
                        <div
                          className={cn(
                            "flex items-center gap-1",
                            colHeaderClass?.includes("text-right") && "justify-end",
                          )}
                        >
                          {header.isPlaceholder
                            ? null
                            : flexRender(header.column.columnDef.header, header.getContext())}
                          {canSort && (
                            <span className="text-muted-foreground/60">
                              {sorted === "asc" ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : sorted === "desc" ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronsUpDown className="h-3.5 w-3.5" />
                              )}
                            </span>
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>

            {/* Body */}
            <tbody
              className={cn(
                "transition-opacity duration-150",
                !isLoading && isUpdating && "opacity-60",
              )}
            >
              {isLoading ? (
                // Skeleton Rows
                Array.from({ length: skeletonRows }).map((_, i) => (
                  <tr key={i} className="border-t border-border">
                    {columns.map((col, j) => {
                      const { cellClassName: colCellClass } =
                        getColumnMetaClasses(col.meta);
                      return (
                        <td
                          key={j}
                          className={cn(
                            "px-4 py-3",
                            bodyCellClassName,
                            colCellClass,
                          )}
                        >
                          <div className="h-4 w-full max-w-[200px] bg-muted rounded animate-pulse" />
                        </td>
                      );
                    })}
                  </tr>
                ))
              ) : table.getRowModel().rows.length === 0 ? (
                // Empty State
                <tr>
                  <td
                    colSpan={columns.length}
                    className="text-center"
                  >
                    {emptyComponent || (
                      <div className="h-32 flex items-center justify-center text-sm text-muted-foreground">
                        {emptyMessage}
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className={cn(
                      "border-t border-border transition-colors hover:bg-muted/30",
                      row.getIsSelected() && "bg-primary/5"
                    )}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const { cellClassName: colCellClass } =
                        getColumnMetaClasses(cell.column.columnDef.meta);
                      return (
                        <td
                          key={cell.id}
                          className={cn(
                            "px-4 py-3 text-foreground align-middle",
                            bodyCellClassName,
                            colCellClass,
                          )}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {showPagination && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1 pt-0.5">
          <p className="text-xs text-muted-foreground tabular-nums">{totalLabel}</p>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 sm:gap-4">
            {/* Page size selector */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground whitespace-nowrap">
                Rows per page
              </span>
              <select
                aria-label="Rows per page"
                value={activePageSize}
                onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs tabular-nums focus:outline-none focus:ring-1 focus:ring-ring"
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </div>

            {/* Page navigation */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground tabular-nums min-w-[78px] text-right mr-1 whitespace-nowrap">
                {pageLabel}
              </span>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                disabled={!canPrevPage}
                onClick={() => handlePageChange(activePageIndex - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                disabled={!canNextPage}
                onClick={() => handlePageChange(activePageIndex + 1)}
                aria-label="Next page"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
