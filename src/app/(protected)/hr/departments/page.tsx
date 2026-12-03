"use client";

import * as React from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { type ColumnDef } from "@tanstack/react-table";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Network,
  Pencil,
  Plus,
  PowerOff,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import {
  ORG_SEARCH_DEBOUNCE_MS,
  normalizeSearchTerm,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import {
  ORG_LIST_STALE_TIME_MS,
  normalizeOrgListParams,
} from "@/features/hr/shared/orgQueryParams";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { DataTable } from "@/components/tables/DataTable";
import { OrgSearchInput } from "@/features/hr/shared/components/OrgSearchInput";
import {
  deleteDepartment,
  departmentKeys,
  invalidateDepartmentQueries,
  listDepartments,
  updateDepartmentStatus,
} from "@/features/hr/departments/departmentsService";
import type { Department } from "@/features/hr/departments/types";
import { DepartmentFormModal } from "@/features/hr/departments/components/DepartmentFormModal";
import { DepartmentDetailModal } from "@/features/hr/departments/components/DepartmentDetailModal";
import {
  DepartmentConfirmModal,
  type DepartmentActionIntent,
} from "@/features/hr/departments/components/DepartmentConfirmModal";

type StatusFilterValue = "all" | "active" | "inactive";

function formatShortDate(value?: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { dateStyle: "medium" });
}

export default function DepartmentsPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canView = hasPermission("departments.view");
  const canCreate = hasPermission("departments.create");
  const canEdit = hasPermission("departments.edit");
  const canDelete = hasPermission("departments.delete");

  const [searchInput, setSearchInput] = React.useState("");
  const [statusFilter, setStatusFilter] =
    React.useState<StatusFilterValue>("all");
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(20);

  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [editingDepartment, setEditingDepartment] =
    React.useState<Department | null>(null);
  const [viewingDepartmentId, setViewingDepartmentId] = React.useState<
    string | null
  >(null);
  const [confirmIntent, setConfirmIntent] =
    React.useState<DepartmentActionIntent | null>(null);

  const handleDebouncedSearchChange = React.useCallback(() => {
    setPage(1);
  }, []);

  const [debouncedSearch, setDebouncedSearchImmediate] = useDebouncedValue(
    searchInput,
    ORG_SEARCH_DEBOUNCE_MS,
    {
      normalize: normalizeSearchTerm,
      onSettledChange: handleDebouncedSearchChange,
    },
  );

  const queryParams = React.useMemo(
    () =>
      normalizeOrgListParams({
        page,
        limit,
        search: debouncedSearch,
        isActive:
          statusFilter === "all"
            ? undefined
            : statusFilter === "active"
              ? true
              : false,
      }),
    [page, limit, debouncedSearch, statusFilter],
  );

  const {
    data: listResponse,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
    isPlaceholderData,
  } = useQuery({
    queryKey: departmentKeys.list(queryParams),
    queryFn: ({ signal }) => listDepartments(queryParams, { signal }),
    enabled: canView,
    staleTime: ORG_LIST_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  });

  React.useEffect(() => {
    if (
      !isPlaceholderData &&
      !isFetching &&
      listResponse &&
      listResponse.meta.totalPages > 0 &&
      page > listResponse.meta.totalPages
    ) {
      setPage(listResponse.meta.totalPages);
    }
  }, [isPlaceholderData, isFetching, listResponse, page]);

  const departments = React.useMemo(
    () => listResponse?.data ?? [],
    [listResponse?.data],
  );
  const totalCount = listResponse?.meta.total ?? 0;

  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      updateDepartmentStatus(id, isActive),
    onSuccess: async (_updated, variables) => {
      toast.success(
        variables.isActive
          ? "Department activated successfully"
          : "Department deactivated successfully",
      );
      setConfirmIntent(null);
      await invalidateDepartmentQueries(queryClient);
    },
    onError: (err: unknown) => {
      toast.error("Failed to update department status", {
        description: getErrorMessage(err, "Please try again."),
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteDepartment(id),
    onSuccess: async () => {
      toast.success("Department deleted successfully");
      setConfirmIntent(null);
      if (departments.length === 1 && page > 1) {
        setPage((p) => p - 1);
      }
      await invalidateDepartmentQueries(queryClient);
    },
    onError: (err: unknown) => {
      toast.error("Failed to delete department", {
        description: getErrorMessage(err, "Please try again."),
      });
    },
  });

  const handleConfirmAction = React.useCallback(
    (intent: DepartmentActionIntent) => {
      if (statusMutation.isPending || deleteMutation.isPending) return;

      if (intent.type === "delete") {
        deleteMutation.mutate(intent.department.id);
      } else {
        statusMutation.mutate({
          id: intent.department.id,
          isActive: intent.type === "activate",
        });
      }
    },
    [statusMutation, deleteMutation],
  );

  const openCreateModal = React.useCallback(() => {
    setEditingDepartment(null);
    setIsFormOpen(true);
  }, []);

  const openEditModal = React.useCallback((dept: Department) => {
    setEditingDepartment(dept);
    setIsFormOpen(true);
  }, []);

  const clearFilters = React.useCallback(() => {
    setSearchInput("");
    setDebouncedSearchImmediate("");
    setStatusFilter("all");
    setPage(1);
  }, [setDebouncedSearchImmediate]);

  const columns = React.useMemo<ColumnDef<Department>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Department",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => setViewingDepartmentId(row.original.id)}
            className="flex items-center gap-3 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded-md"
          >
            <div className="h-8 w-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Network className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="font-semibold text-foreground group-hover:text-primary transition-colors">
              {row.original.name}
            </span>
          </button>
        ),
      },
      {
        accessorKey: "description",
        header: "Description",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground line-clamp-2 max-w-md">
            {row.original.description?.trim() ? row.original.description : "—"}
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
        accessorKey: "createdAt",
        header: "Created",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {formatShortDate(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row }) => {
          const dept = row.original;
          return (
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 px-2"
                aria-label={`View details for ${dept.name}`}
                title="View Details"
                onClick={() => setViewingDepartmentId(dept.id)}
              >
                <Eye className="h-3.5 w-3.5" />
              </Button>

              {canEdit && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2"
                    aria-label={
                      dept.isActive
                        ? `Deactivate ${dept.name}`
                        : `Activate ${dept.name}`
                    }
                    title={
                      dept.isActive
                        ? "Deactivate Department"
                        : "Activate Department"
                    }
                    disabled={statusMutation.isPending}
                    onClick={() =>
                      setConfirmIntent({
                        type: dept.isActive ? "deactivate" : "activate",
                        department: dept,
                      })
                    }
                  >
                    {dept.isActive ? (
                      <PowerOff className="h-3.5 w-3.5 text-amber-600" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    )}
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2"
                    aria-label={`Edit ${dept.name}`}
                    title="Edit Department"
                    onClick={() => openEditModal(dept)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                </>
              )}

              {canDelete && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8 px-2 text-destructive hover:text-destructive"
                  aria-label={`Delete ${dept.name}`}
                  title="Delete Department"
                  disabled={deleteMutation.isPending}
                  onClick={() =>
                    setConfirmIntent({
                      type: "delete",
                      department: dept,
                    })
                  }
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [
      canEdit,
      canDelete,
      openEditModal,
      statusMutation.isPending,
      deleteMutation.isPending,
    ],
  );

  if (!canView) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center max-w-lg mx-auto mt-10 space-y-2">
        <ShieldAlert className="h-8 w-8 text-muted-foreground mx-auto" />
        <h1 className="text-lg font-semibold text-foreground">
          Access Restricted
        </h1>
        <p className="text-sm text-muted-foreground">
          You do not have permission to view organizational departments.
        </p>
      </div>
    );
  }

  const hasActiveFilters = Boolean(debouncedSearch) || statusFilter !== "all";
  const emptyMessage = hasActiveFilters
    ? "No departments match your current search or status filter."
    : "No departments created yet.";

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Departments
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage organizational departments used across employee profiles and teams.
          </p>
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
              aria-hidden="true"
            />
            Refresh
          </Button>
          {canCreate && (
            <Button
              type="button"
              size="sm"
              onClick={openCreateModal}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Department
            </Button>
          )}
        </div>
      </div>

      {/* Search & Status Filter */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
        <OrgSearchInput
          ariaLabel="Search departments by name"
          placeholder="Search departments by name..."
          value={searchInput}
          onChange={setSearchInput}
          onClear={() => {
            setSearchInput("");
            setDebouncedSearchImmediate("");
            setPage(1);
          }}
          isUpdating={isFetching && !isLoading}
        />

        <div className="w-full sm:w-44 sm:shrink-0">
          <Select
            aria-label="Filter departments by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as StatusFilterValue);
              setPage(1);
            }}
            className="h-9 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </Select>
        </div>

        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearFilters}
            className="h-9 text-xs text-muted-foreground sm:shrink-0"
          >
            Reset filters
          </Button>
        )}
      </div>

      {/* Error State with Retry */}
      {isError ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle
              className="h-5 w-5 text-destructive shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Unable to load departments
              </h2>
              <p className="text-xs text-muted-foreground mt-1">
                {getErrorMessage(
                  error,
                  "An unexpected error occurred while fetching departments.",
                )}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-1.5 shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Retry
          </Button>
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={departments}
          isLoading={isLoading}
          isUpdating={isFetching && !isLoading}
          totalCount={totalCount}
          pageIndex={page - 1}
          pageSize={limit}
          onPageChange={(nextPageIndex) => setPage(nextPageIndex + 1)}
          onPageSizeChange={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
          emptyMessage={emptyMessage}
        />
      )}

      <DepartmentFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingDepartment(null);
        }}
        editingDepartment={editingDepartment}
      />

      <DepartmentDetailModal
        departmentId={viewingDepartmentId}
        onClose={() => setViewingDepartmentId(null)}
        canEdit={canEdit}
        onEdit={openEditModal}
      />

      <DepartmentConfirmModal
        intent={confirmIntent}
        isPending={statusMutation.isPending || deleteMutation.isPending}
        onClose={() => {
          if (statusMutation.isPending || deleteMutation.isPending) return;
          setConfirmIntent(null);
        }}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
}
