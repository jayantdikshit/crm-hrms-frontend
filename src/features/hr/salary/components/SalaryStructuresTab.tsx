"use client";

import * as React from "react";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Calculator,
  CheckCircle2,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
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
import { useSalaryStructuresQuery } from "@/features/hr/salary/hooks/useSalaryQueries";
import {
  invalidateSalaryStructureQueries,
  toggleSalaryStructureStatus,
} from "@/features/hr/salary/salaryService";
import type {
  SalaryStructureBasis,
  SalaryStructureListItem,
  SalaryStructureSortField,
} from "@/features/hr/salary/types";
import { SALARY_STRUCTURE_BASES } from "@/schemas/salary.schema";
import { formatSalaryAmount } from "@/features/hr/salary/utils/salaryFormatters";
import { SalaryStructureFormModal } from "@/features/hr/salary/components/SalaryStructureFormModal";
import { SalaryStructureDetailModal } from "@/features/hr/salary/components/SalaryStructureDetailModal";
import {
  SalaryConfirmModal,
  type SalaryStatusConfirmIntent,
} from "@/features/hr/salary/components/SalaryConfirmModal";

export interface SalaryStructuresTabProps {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
}

export function SalaryStructuresTab({
  canView,
  canCreate,
  canEdit,
}: SalaryStructuresTabProps) {
  const queryClient = useQueryClient();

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
  const [basisFilter, setBasisFilter] = React.useState<
    "ALL" | SalaryStructureBasis
  >("ALL");
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "active" | "inactive"
  >("all");
  const [sorting, setSorting] = React.useState<SortingState>([
    { id: "createdAt", desc: true },
  ]);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingStructureId, setEditingStructureId] = React.useState<
    string | null
  >(null);
  const [detailStructureId, setDetailStructureId] = React.useState<
    string | null
  >(null);
  const [confirmIntent, setConfirmIntent] =
    React.useState<SalaryStatusConfirmIntent | null>(null);
  const [confirmError, setConfirmError] = React.useState<string | null>(null);

  const activeSort = sorting[0];
  const sortBy =
    (activeSort?.id as SalaryStructureSortField | undefined) ?? "createdAt";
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
      ...(basisFilter !== "ALL" ? { salaryBasis: basisFilter } : {}),
      ...(statusFilter === "all"
        ? {}
        : { isActive: statusFilter === "active" }),
      sortBy,
      sortOrder,
    }),
    [page, limit, debouncedSearch, basisFilter, statusFilter, sortBy, sortOrder],
  );

  const { data, isLoading, isFetching, isError, error, refetch } =
    useSalaryStructuresQuery(queryParams, canView);

  const items = data?.data ?? [];
  const totalCount = data?.meta?.total ?? items.length;

  const toggleStatusMutation = useMutation({
    mutationFn: async (
      intent: Extract<SalaryStatusConfirmIntent, { kind: "structure" }>,
    ) => toggleSalaryStructureStatus(intent.item.id, intent.nextIsActive),
    onSuccess: async (updated) => {
      await invalidateSalaryStructureQueries(queryClient, updated.id);
      toast.success(
        updated.isActive
          ? `Activated structure "${updated.name}"`
          : `Deactivated structure "${updated.name}"`,
      );
      setConfirmIntent(null);
      setConfirmError(null);
    },
    onError: (err: unknown) => {
      setConfirmError(
        getErrorMessage(err, "Unable to update salary structure status."),
      );
    },
  });

  const columns = React.useMemo<ColumnDef<SalaryStructureListItem>[]>(() => {
    const cols: ColumnDef<SalaryStructureListItem>[] = [
      {
        accessorKey: "name",
        header: "Structure Name",
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-foreground">
              {row.original.name}
            </div>
            {row.original.description && (
              <p className="text-[11px] text-muted-foreground line-clamp-1 max-w-xs">
                {row.original.description}
              </p>
            )}
          </div>
        ),
      },
      {
        accessorKey: "code",
        header: "Code",
        cell: ({ row }) => (
          <Badge variant="outline" className="font-mono text-[11px]">
            {row.original.code}
          </Badge>
        ),
      },
      {
        accessorKey: "salaryBasis",
        header: "Basis / Freq.",
        cell: ({ row }) => (
          <div className="text-xs">
            <span className="font-medium">{row.original.salaryBasis}</span>{" "}
            <span className="text-muted-foreground">
              ({row.original.salaryFrequency})
            </span>
          </div>
        ),
      },
      {
        accessorKey: "salaryAmount",
        header: () => <div className="text-right">Base Amount</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono font-medium">
            {formatSalaryAmount(row.original.salaryAmount)}
          </div>
        ),
      },
      {
        id: "summaryFigures",
        enableSorting: false,
        header: () => <div className="text-right">Gross / CTC</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs">
            <div>{formatSalaryAmount(row.original.grossSalary)}</div>
            <div className="text-[11px] text-muted-foreground">
              CTC {formatSalaryAmount(row.original.totalCtc)}
            </div>
          </div>
        ),
      },
      {
        id: "componentsCount",
        enableSorting: false,
        header: "Lines",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {row.original.componentsCount} (v{row.original.version})
          </span>
        ),
      },
      {
        accessorKey: "isActive",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={row.original.isActive ? "success" : "secondary"}>
            {row.original.isActive ? "Active" : "Inactive"}
          </Badge>
        ),
      },
      {
        id: "actions",
        enableSorting: false,
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex justify-end gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs gap-1"
                title="Inspect component breakdown"
                aria-label={`Inspect ${item.name}`}
                onClick={() => setDetailStructureId(item.id)}
              >
                <Eye className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Inspect</span>
              </Button>
              {canEdit && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs gap-1"
                    title="Edit salary structure"
                    aria-label={`Edit ${item.name}`}
                    onClick={() => {
                      setEditingStructureId(item.id);
                      setFormOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span className="hidden xl:inline">Edit</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs gap-1"
                    title={
                      item.isActive
                        ? "Deactivate structure"
                        : "Activate structure"
                    }
                    aria-label={`${item.isActive ? "Deactivate" : "Activate"} ${item.name}`}
                    onClick={() => {
                      setConfirmError(null);
                      setConfirmIntent({
                        kind: "structure",
                        nextIsActive: !item.isActive,
                        item,
                      });
                    }}
                  >
                    {item.isActive ? (
                      <XCircle className="h-3.5 w-3.5 text-rose-500" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    )}
                    <span className="hidden xl:inline">
                      {item.isActive ? "Deactivate" : "Activate"}
                    </span>
                  </Button>
                </>
              )}
            </div>
          );
        },
      },
    ];
    return cols;
  }, [canEdit]);

  return (
    <div className="space-y-4">
      <Card className="p-4 border-border space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 flex-1">
            <OrgSearchInput
              value={searchInput}
              onChange={setSearchInput}
              onClear={() => {
                setSearchInput("");
                setDebouncedSearch("");
                setPage(1);
              }}
              placeholder="Search structures by name or code..."
              ariaLabel="Search salary structures"
              isUpdating={isFetching && !isLoading}
              className="w-full sm:w-72"
            />

            <Select
              aria-label="Filter by salary basis"
              value={basisFilter}
              onChange={(e) => {
                setBasisFilter(
                  e.target.value as "ALL" | SalaryStructureBasis,
                );
                setPage(1);
              }}
              className="w-full sm:w-40 h-9 text-xs"
              options={[
                { value: "ALL", label: "All Bases" },
                ...SALARY_STRUCTURE_BASES.map((b) => ({
                  value: b,
                  label: `${b} Basis`,
                })),
              ]}
            />

            <Select
              aria-label="Filter by structure status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(
                  e.target.value as "all" | "active" | "inactive",
                );
                setPage(1);
              }}
              className="w-full sm:w-36 h-9 text-xs"
              options={[
                { value: "all", label: "All Statuses" },
                { value: "active", label: "Active Only" },
                { value: "inactive", label: "Inactive Only" },
              ]}
            />
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="gap-1.5"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>

            {canCreate && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditingStructureId(null);
                  setFormOpen(true);
                }}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" /> Create Structure
              </Button>
            )}
          </div>
        </div>

        {isError ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-destructive"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Failed to load salary structures</p>
                <p className="text-muted-foreground mt-0.5">
                  {getErrorMessage(error, "Unable to retrieve salary structures.")}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetch()}
            >
              Retry
            </Button>
          </div>
        ) : !isLoading && items.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border py-12 px-4 text-center space-y-2">
            <Calculator className="h-8 w-8 mx-auto text-muted-foreground/60" />
            <p className="text-sm font-medium text-foreground">
              No salary structures found
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              {debouncedSearch || basisFilter !== "ALL" || statusFilter !== "all"
                ? "Try adjusting your search query or filters to see matching salary structures."
                : "Create a salary structure with active components and preview the breakup before assigning it to employees."}
            </p>
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={items}
            getRowId={(row) => row.id}
            isLoading={isLoading}
            isUpdating={isFetching && !isLoading}
            totalCount={totalCount}
            pageIndex={page - 1}
            pageSize={limit}
            onPageChange={(nextIdx) => setPage(nextIdx + 1)}
            onPageSizeChange={(nextLimit) => {
              setLimit(nextLimit);
              setPage(1);
            }}
            sorting={sorting}
            onSortingChange={(next) => {
              setSorting(next);
              setPage(1);
            }}
            manualSorting
            emptyMessage="No salary structures found."
          />
        )}
      </Card>

      <SalaryStructureFormModal
        isOpen={formOpen}
        editingStructureId={editingStructureId}
        canPreview={canView}
        onClose={() => {
          setFormOpen(false);
          setEditingStructureId(null);
        }}
      />

      <SalaryStructureDetailModal
        structureId={detailStructureId}
        onClose={() => setDetailStructureId(null)}
      />

      <SalaryConfirmModal
        intent={confirmIntent}
        isPending={toggleStatusMutation.isPending}
        error={confirmError}
        onClose={() => {
          if (toggleStatusMutation.isPending) return;
          setConfirmIntent(null);
          setConfirmError(null);
        }}
        onConfirm={(intent) => {
          if (intent.kind === "structure") {
            setConfirmError(null);
            toggleStatusMutation.mutate(intent);
          }
        }}
      />
    </div>
  );
}
