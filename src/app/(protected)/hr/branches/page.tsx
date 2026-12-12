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
  MapPin,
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
  branchKeys,
  deleteBranch,
  invalidateBranchQueries,
  listBranches,
  updateBranchStatus,
} from "@/features/hr/branches/branchesService";
import type { Branch } from "@/features/hr/branches/types";
import { BranchFormModal } from "@/features/hr/branches/components/BranchFormModal";
import { BranchDetailModal } from "@/features/hr/branches/components/BranchDetailModal";
import {
  BranchConfirmModal,
  type BranchActionIntent,
} from "@/features/hr/branches/components/BranchConfirmModal";

type StatusFilterValue = "all" | "active" | "inactive";

function formatShortDate(value?: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { dateStyle: "medium" });
}

export default function BranchesPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canView = hasPermission("branches.view");
  const canCreate = hasPermission("branches.create");
  const canEdit = hasPermission("branches.edit");
  const canDelete = hasPermission("branches.delete");

  const [searchInput, setSearchInput] = React.useState("");
  const [statusFilter, setStatusFilter] =
    React.useState<StatusFilterValue>("all");
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(20);

  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [editingBranch, setEditingBranch] = React.useState<Branch | null>(null);
  const [viewingBranchId, setViewingBranchId] = React.useState<string | null>(
    null,
  );
  const [confirmIntent, setConfirmIntent] =
    React.useState<BranchActionIntent | null>(null);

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
    queryKey: branchKeys.list(queryParams),
    queryFn: ({ signal }) => listBranches(queryParams, { signal }),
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

  const branches = React.useMemo(
    () => listResponse?.data ?? [],
    [listResponse?.data],
  );
  const totalCount = listResponse?.meta.total ?? 0;

  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      updateBranchStatus(id, isActive),
    onSuccess: async (_updated, variables) => {
      toast.success(
        variables.isActive
          ? "Branch activated successfully"
          : "Branch deactivated successfully",
      );
      setConfirmIntent(null);
      await invalidateBranchQueries(queryClient);
    },
    onError: (err: unknown) => {
      toast.error("Failed to update branch status", {
        description: getErrorMessage(err, "Please try again."),
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteBranch(id),
    onSuccess: async () => {
      toast.success("Branch deleted successfully");
      setConfirmIntent(null);
      if (branches.length === 1 && page > 1) {
        setPage((p) => p - 1);
      }
      await invalidateBranchQueries(queryClient);
    },
    onError: (err: unknown) => {
      toast.error("Failed to delete branch", {
        description: getErrorMessage(err, "Please try again."),
      });
    },
  });

  const handleConfirmAction = React.useCallback(
    (intent: BranchActionIntent) => {
      if (statusMutation.isPending || deleteMutation.isPending) return;

      if (intent.type === "delete") {
        deleteMutation.mutate(intent.branch.id);
      } else {
        statusMutation.mutate({
          id: intent.branch.id,
          isActive: intent.type === "activate",
        });
      }
    },
    [statusMutation, deleteMutation],
  );

  const openCreateModal = React.useCallback(() => {
    setEditingBranch(null);
    setIsFormOpen(true);
  }, []);

  const openEditModal = React.useCallback((branch: Branch) => {
    setEditingBranch(branch);
    setIsFormOpen(true);
  }, []);

  const clearFilters = React.useCallback(() => {
    setSearchInput("");
    setDebouncedSearchImmediate("");
    setStatusFilter("all");
    setPage(1);
  }, [setDebouncedSearchImmediate]);

  const columns = React.useMemo<ColumnDef<Branch>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Branch",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => setViewingBranchId(row.original.id)}
            className="flex items-center gap-2.5 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded-md py-0.5"
          >
            <div className="h-8 w-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0 ring-2 ring-primary/5">
              <MapPin className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="text-sm font-bold leading-snug text-foreground group-hover:text-primary transition-colors">
              {row.original.name}
            </span>
          </button>
        ),
      },
      {
        accessorKey: "address",
        header: "Address",
        meta: {
          cellClassName: "max-w-[200px]",
        },
        cell: ({ row }) => (
          <span
            className="text-xs text-muted-foreground line-clamp-2"
            title={row.original.address?.trim() || undefined}
          >
            {row.original.address?.trim() ? row.original.address : "—"}
          </span>
        ),
      },
      {
        accessorKey: "timezone",
        header: "Timezone",
        meta: {
          headerClassName: "whitespace-nowrap",
          cellClassName: "whitespace-nowrap",
        },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground font-medium whitespace-nowrap">
            {row.original.timezone?.trim() ? row.original.timezone : "—"}
          </span>
        ),
      },
      {
        id: "verification",
        header: "Verification",
        enableSorting: false,
        meta: {
          headerClassName: "whitespace-nowrap",
          cellClassName: "whitespace-nowrap",
        },
        cell: ({ row }) => {
          const mode = row.original.verificationMode ?? "IP_ONLY";
          const modeLabel = mode === "GPS_ONLY" ? "GPS Only" : "IP Only";
          const isValid = row.original.isVerificationConfigValid !== false;

          return (
            <div className="flex flex-col items-start gap-1 whitespace-nowrap">
              <span className="text-xs font-semibold leading-none text-foreground">
                {modeLabel}
              </span>
              <Badge
                variant={isValid ? "success" : "warning"}
                className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 px-2 py-0.5 text-[11px] font-semibold"
              >
                {isValid ? (
                  <>
                    <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                    Valid Setup
                  </>
                ) : (
                  <>
                    <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                    Incomplete
                  </>
                )}
              </Badge>
            </div>
          );
        },
      },
      {
        accessorKey: "isActive",
        header: "Status",
        meta: {
          headerClassName: "whitespace-nowrap",
          cellClassName: "whitespace-nowrap",
        },
        cell: ({ row }) => (
          <Badge
            variant={row.original.isActive ? "success" : "secondary"}
            className="font-semibold whitespace-nowrap"
          >
            {row.original.isActive ? "Active" : "Inactive"}
          </Badge>
        ),
      },
      {
        accessorKey: "createdAt",
        header: "Created",
        meta: {
          headerClassName: "whitespace-nowrap",
          cellClassName: "whitespace-nowrap",
        },
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground whitespace-nowrap font-medium">
            {formatShortDate(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        meta: {
          headerClassName: "whitespace-nowrap",
          cellClassName: "whitespace-nowrap",
        },
        cell: ({ row }) => {
          const branch = row.original;
          return (
            <div className="flex items-center gap-0.5 whitespace-nowrap shrink-0">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 w-8 p-0"
                aria-label={`View details for ${branch.name}`}
                title="View Details"
                onClick={() => setViewingBranchId(branch.id)}
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
              </Button>

              {canEdit && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 w-8 p-0"
                    aria-label={
                      branch.isActive
                        ? `Deactivate ${branch.name}`
                        : `Activate ${branch.name}`
                    }
                    title={
                      branch.isActive ? "Deactivate Branch" : "Activate Branch"
                    }
                    disabled={statusMutation.isPending}
                    onClick={() =>
                      setConfirmIntent({
                        type: branch.isActive ? "deactivate" : "activate",
                        branch,
                      })
                    }
                  >
                    {branch.isActive ? (
                      <PowerOff className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    )}
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 w-8 p-0"
                    aria-label={`Edit ${branch.name}`}
                    title="Edit Branch"
                    onClick={() => openEditModal(branch)}
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </>
              )}

              {canDelete && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                  aria-label={`Delete ${branch.name}`}
                  title="Delete Branch"
                  disabled={deleteMutation.isPending}
                  onClick={() =>
                    setConfirmIntent({
                      type: "delete",
                      branch,
                    })
                  }
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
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
          You do not have permission to view organizational branches.
        </p>
      </div>
    );
  }

  const hasActiveFilters = Boolean(debouncedSearch) || statusFilter !== "all";
  const emptyMessage = hasActiveFilters
    ? "No branches match your current search or status filter."
    : "No branches created yet.";

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <MapPin className="h-6 w-6 text-primary" aria-hidden="true" />
            Branches
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage office locations and attendance verification settings
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-9 gap-1.5"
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
              className="h-9 gap-1.5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Branch
            </Button>
          )}
        </div>
      </div>

      {/* Search & Status Filter */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
        <OrgSearchInput
          ariaLabel="Search branches by name"
          placeholder="Search branches by name..."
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
            aria-label="Filter branches by status"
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
                Unable to load branches
              </h2>
              <p className="text-xs text-muted-foreground mt-1">
                {getErrorMessage(
                  error,
                  "An unexpected error occurred while fetching branches.",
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
          data={branches}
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
          headerCellClassName="px-3"
          bodyCellClassName="px-3 py-3"
          emptyMessage={emptyMessage}
        />
      )}

      <BranchFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingBranch(null);
        }}
        editingBranch={editingBranch}
      />

      <BranchDetailModal
        branchId={viewingBranchId}
        onClose={() => setViewingBranchId(null)}
        canEdit={canEdit}
        onEdit={openEditModal}
      />

      <BranchConfirmModal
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
