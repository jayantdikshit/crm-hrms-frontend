"use client";

import * as React from "react";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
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
import { useSalaryComponentsQuery } from "@/features/hr/salary/hooks/useSalaryQueries";
import {
  deleteSalaryComponent,
  invalidateSalaryComponentQueries,
  toggleSalaryComponentStatus,
} from "@/features/hr/salary/salaryService";
import type {
  SalaryComponentItem,
  SalaryComponentSortField,
  SalaryComponentType,
} from "@/features/hr/salary/types";
import { SALARY_COMPONENT_TYPES } from "@/schemas/salary.schema";
import {
  componentTypeBadgeVariant,
  formatComponentTypeLabel,
} from "@/features/hr/salary/utils/salaryFormatters";
import { SalaryComponentFormModal } from "@/features/hr/salary/components/SalaryComponentFormModal";
import { SalaryComponentDetailModal } from "@/features/hr/salary/components/SalaryComponentDetailModal";
import {
  SalaryConfirmModal,
  type SalaryStatusConfirmIntent,
} from "@/features/hr/salary/components/SalaryConfirmModal";

export interface SalaryComponentsTabProps {
  canCreate: boolean;
  canEdit: boolean;
  canDelete?: boolean;
}

export function SalaryComponentsTab({
  canCreate,
  canEdit,
  canDelete = false,
}: SalaryComponentsTabProps) {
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
  const [typeFilter, setTypeFilter] = React.useState<"ALL" | SalaryComponentType>(
    "ALL",
  );
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "active" | "inactive"
  >("all");
  const [sorting, setSorting] = React.useState<SortingState>([
    { id: "createdAt", desc: true },
  ]);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingComponent, setEditingComponent] =
    React.useState<SalaryComponentItem | null>(null);
  const [detailComponentId, setDetailComponentId] = React.useState<
    string | null
  >(null);
  const [confirmIntent, setConfirmIntent] =
    React.useState<SalaryStatusConfirmIntent | null>(null);
  const [confirmError, setConfirmError] = React.useState<string | null>(null);

  const activeSort = sorting[0];
  const sortBy =
    (activeSort?.id as SalaryComponentSortField | undefined) ?? "createdAt";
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
      ...(typeFilter !== "ALL" ? { type: typeFilter } : {}),
      ...(statusFilter === "all"
        ? {}
        : { isActive: statusFilter === "active" }),
      sortBy,
      sortOrder,
    }),
    [page, limit, debouncedSearch, typeFilter, statusFilter, sortBy, sortOrder],
  );

  const {
    data,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useSalaryComponentsQuery(queryParams, true);

  const items = React.useMemo(() => data?.data ?? [], [data?.data]);
  const totalCount = data?.meta?.total ?? items.length;
  const hasAnyCalculationMethod = React.useMemo(
    () => items.some((item) => Boolean(item.calculationType)),
    [items],
  );

  const toggleStatusMutation = useMutation({
    mutationFn: async (intent: Extract<SalaryStatusConfirmIntent, { kind: "component" }>) =>
      toggleSalaryComponentStatus(intent.item.id, intent.nextIsActive),
    onSuccess: async (updated) => {
      await invalidateSalaryComponentQueries(queryClient, updated.id);
      toast.success(
        updated.isActive
          ? `Activated component "${updated.name}"`
          : `Deactivated component "${updated.name}"`,
      );
      setConfirmIntent(null);
      setConfirmError(null);
    },
    onError: (err: unknown) => {
      setConfirmError(
        getErrorMessage(err, "Unable to update salary component status."),
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (componentId: string) => deleteSalaryComponent(componentId),
    onSuccess: async (_res, deletedId) => {
      await invalidateSalaryComponentQueries(queryClient, deletedId);
      toast.success("Salary component deleted");
      setConfirmIntent(null);
      setConfirmError(null);
    },
    onError: (err: unknown) => {
      setConfirmError(
        getErrorMessage(
          err,
          "Cannot delete referenced salary component. Deactivate it instead.",
        ),
      );
    },
  });

  const handleStatusAction = React.useCallback(
    (item: SalaryComponentItem) => {
      const nextIsActive = !item.isActive;
      if (!nextIsActive) {
        setConfirmError(null);
        setConfirmIntent({ kind: "component", nextIsActive: false, item });
        return;
      }
      // Activating directly can confirm cleanly or apply immediately; keep confirm modal for clear auditability
      setConfirmError(null);
      setConfirmIntent({ kind: "component", nextIsActive: true, item });
    },
    [],
  );

  const columns = React.useMemo<ColumnDef<SalaryComponentItem>[]>(() => {
    const baseCols: ColumnDef<SalaryComponentItem>[] = [
      {
        accessorKey: "name",
        header: "Component Name",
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
        accessorKey: "type",
        header: "Type",
        cell: ({ row }) => (
          <Badge variant={componentTypeBadgeVariant(row.original.type)}>
            {formatComponentTypeLabel(row.original.type)}
          </Badge>
        ),
      },
      {
        id: "attributes",
        enableSorting: false,
        header: "Compliance",
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
            <span>{row.original.isTaxable ? "Taxable" : "Tax-Exempt"}</span>
            <span>&bull;</span>
            <span>
              {row.original.isStatutory ? "Statutory" : "Non-Statutory"}
            </span>
          </div>
        ),
      },
    ];

    if (hasAnyCalculationMethod) {
      baseCols.push({
        accessorKey: "calculationType",
        header: "Calculation Method",
        cell: ({ row }) =>
          row.original.calculationType ? (
            <Badge variant="secondary" className="text-[11px]">
              {row.original.calculationType}
            </Badge>
          ) : (
            <span className="text-xs text-muted-foreground">Configured per structure</span>
          ),
      });
    }

    baseCols.push({
      accessorKey: "isActive",
      header: "Status",
      cell: ({ row }) => (
        <Badge variant={row.original.isActive ? "success" : "secondary"}>
          {row.original.isActive ? "Active" : "Inactive"}
        </Badge>
      ),
    });

    baseCols.push({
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
              title="Inspect component"
              aria-label={`View ${item.name}`}
              onClick={() => setDetailComponentId(item.id)}
            >
              <Eye className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">View</span>
            </Button>
            {canEdit && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs gap-1"
                  title={item.isActive ? "Deactivate component" : "Activate component"}
                  aria-label={`${item.isActive ? "Deactivate" : "Activate"} ${item.name}`}
                  onClick={() => handleStatusAction(item)}
                >
                  {item.isActive ? (
                    <XCircle className="h-3.5 w-3.5 text-rose-500" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  )}
                  <span className="hidden sm:inline">
                    {item.isActive ? "Deactivate" : "Activate"}
                  </span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs gap-1"
                  title="Edit component"
                  aria-label={`Edit ${item.name}`}
                  onClick={() => {
                    setEditingComponent(item);
                    setFormOpen(true);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Edit</span>
                </Button>
              </>
            )}
            {canDelete && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs gap-1 text-destructive hover:text-destructive"
                title="Delete unreferenced component"
                aria-label={`Delete ${item.name}`}
                onClick={() => {
                  setConfirmError(null);
                  setConfirmIntent({ kind: "component-delete", item });
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Delete</span>
              </Button>
            )}
          </div>
        );
      },
    });

    return baseCols;
  }, [canEdit, canDelete, hasAnyCalculationMethod, handleStatusAction]);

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
              placeholder="Search components by name or code..."
              ariaLabel="Search salary components"
              isUpdating={isFetching && !isLoading}
              className="w-full sm:w-72"
            />

            <Select
              aria-label="Filter by component type"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as "ALL" | SalaryComponentType);
                setPage(1);
              }}
              className="w-full sm:w-48 h-9 text-xs"
              options={[
                { value: "ALL", label: "All Component Types" },
                ...SALARY_COMPONENT_TYPES.map((t) => ({
                  value: t,
                  label: formatComponentTypeLabel(t),
                })),
              ]}
            />

            <Select
              aria-label="Filter by component status"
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
                  setEditingComponent(null);
                  setFormOpen(true);
                }}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" /> Create Component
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
                <p className="font-semibold">Failed to load salary components</p>
                <p className="text-muted-foreground mt-0.5">
                  {getErrorMessage(error, "Unable to retrieve salary components.")}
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
            <Layers className="h-8 w-8 mx-auto text-muted-foreground/60" />
            <p className="text-sm font-medium text-foreground">
              No salary components found
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              {debouncedSearch || typeFilter !== "ALL" || statusFilter !== "all"
                ? "Try adjusting your search query or filters to see more salary components."
                : "Create earning, deduction, and employer contribution components before building salary structures."}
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
            emptyMessage="No salary components found."
          />
        )}
      </Card>

      <SalaryComponentFormModal
        isOpen={formOpen}
        editingComponent={editingComponent}
        onClose={() => {
          setFormOpen(false);
          setEditingComponent(null);
        }}
      />

      <SalaryComponentDetailModal
        componentId={detailComponentId}
        onClose={() => setDetailComponentId(null)}
      />

      <SalaryConfirmModal
        intent={confirmIntent}
        isPending={toggleStatusMutation.isPending || deleteMutation.isPending}
        error={confirmError}
        onClose={() => {
          if (toggleStatusMutation.isPending || deleteMutation.isPending) return;
          setConfirmIntent(null);
          setConfirmError(null);
        }}
        onConfirm={(intent) => {
          setConfirmError(null);
          if (intent.kind === "component") {
            toggleStatusMutation.mutate(intent);
          } else if (intent.kind === "component-delete") {
            deleteMutation.mutate(intent.item.id);
          }
        }}
      />
    </div>
  );
}
