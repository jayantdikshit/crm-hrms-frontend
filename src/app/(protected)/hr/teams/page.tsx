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
  Pencil,
  Plus,
  PowerOff,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Users2,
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
  ORG_LOOKUP_STALE_TIME_MS,
  normalizeOrgListParams,
} from "@/features/hr/shared/orgQueryParams";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { DataTable } from "@/components/tables/DataTable";
import { OrgSearchInput } from "@/features/hr/shared/components/OrgSearchInput";
import {
  departmentKeys,
  getAllDepartments,
} from "@/features/hr/departments/departmentsService";
import type { Department } from "@/features/hr/departments/types";
import {
  deleteTeam,
  invalidateTeamQueries,
  listTeams,
  teamKeys,
  updateTeamStatus,
} from "@/features/hr/teams/teamsService";
import type { Team } from "@/features/hr/teams/types";
import { TeamFormModal } from "@/features/hr/teams/components/TeamFormModal";
import { TeamDetailModal } from "@/features/hr/teams/components/TeamDetailModal";
import {
  TeamConfirmModal,
  type TeamActionIntent,
} from "@/features/hr/teams/components/TeamConfirmModal";

type StatusFilterValue = "all" | "active" | "inactive";

function formatShortDate(value?: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { dateStyle: "medium" });
}

export default function TeamsPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canView = hasPermission("teams.view");
  const canCreate = hasPermission("teams.create");
  const canEdit = hasPermission("teams.edit");
  const canDelete = hasPermission("teams.delete");

  const [searchInput, setSearchInput] = React.useState("");
  const [departmentFilter, setDepartmentFilter] = React.useState("");
  const [statusFilter, setStatusFilter] =
    React.useState<StatusFilterValue>("all");
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(20);

  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [editingTeam, setEditingTeam] = React.useState<Team | null>(null);
  const [viewingTeamId, setViewingTeamId] = React.useState<string | null>(null);
  const [confirmIntent, setConfirmIntent] =
    React.useState<TeamActionIntent | null>(null);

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
        departmentId: departmentFilter,
        isActive:
          statusFilter === "all"
            ? undefined
            : statusFilter === "active"
              ? true
              : false,
      }),
    [page, limit, debouncedSearch, departmentFilter, statusFilter],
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
    queryKey: teamKeys.list(queryParams),
    queryFn: ({ signal }) => listTeams(queryParams, { signal }),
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

  const { data: departments = [] } = useQuery<Department[]>({
    queryKey: [...departmentKeys.all, "teams-lookup"],
    queryFn: ({ signal }) => getAllDepartments(false, { signal }),
    enabled: canView,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });

  const departmentsById = React.useMemo(() => {
    const map = new Map<string, Department>();
    for (const dept of departments) {
      map.set(dept.id, dept);
    }
    return map;
  }, [departments]);

  const teams = React.useMemo(
    () => listResponse?.data ?? [],
    [listResponse?.data],
  );
  const totalCount = listResponse?.meta.total ?? 0;

  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      updateTeamStatus(id, isActive),
    onSuccess: async (_updated, variables) => {
      toast.success(
        variables.isActive
          ? "Team activated successfully"
          : "Team deactivated successfully",
      );
      setConfirmIntent(null);
      await invalidateTeamQueries(queryClient);
    },
    onError: (err: unknown) => {
      toast.error("Failed to update team status", {
        description: getErrorMessage(err, "Please try again."),
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteTeam(id),
    onSuccess: async () => {
      toast.success("Team deleted successfully");
      setConfirmIntent(null);
      if (teams.length === 1 && page > 1) {
        setPage((p) => p - 1);
      }
      await invalidateTeamQueries(queryClient);
    },
    onError: (err: unknown) => {
      toast.error("Failed to delete team", {
        description: getErrorMessage(err, "Please try again."),
      });
    },
  });

  const handleConfirmAction = React.useCallback(
    (intent: TeamActionIntent) => {
      if (statusMutation.isPending || deleteMutation.isPending) return;

      if (intent.type === "delete") {
        deleteMutation.mutate(intent.team.id);
      } else {
        statusMutation.mutate({
          id: intent.team.id,
          isActive: intent.type === "activate",
        });
      }
    },
    [statusMutation, deleteMutation],
  );

  const openCreateModal = React.useCallback(() => {
    setEditingTeam(null);
    setIsFormOpen(true);
  }, []);

  const openEditModal = React.useCallback((team: Team) => {
    setEditingTeam(team);
    setIsFormOpen(true);
  }, []);

  const clearFilters = React.useCallback(() => {
    setSearchInput("");
    setDebouncedSearchImmediate("");
    setDepartmentFilter("");
    setStatusFilter("all");
    setPage(1);
  }, [setDebouncedSearchImmediate]);

  const columns = React.useMemo<ColumnDef<Team>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Team",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => setViewingTeamId(row.original.id)}
            className="flex items-center gap-3 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded-md"
          >
            <div className="h-8 w-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Users2 className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="font-semibold text-foreground group-hover:text-primary transition-colors">
              {row.original.name}
            </span>
          </button>
        ),
      },
      {
        accessorKey: "departmentId",
        header: "Parent Department",
        cell: ({ row }) => {
          const dept = departmentsById.get(row.original.departmentId);
          if (!dept) {
            return (
              <span className="text-xs text-muted-foreground">—</span>
            );
          }
          return (
            <div className="inline-flex items-center gap-1.5">
              <Badge variant="outline" className="text-xs font-medium">
                {dept.name}
              </Badge>
              {!dept.isActive && (
                <span className="text-[11px] text-amber-600 font-medium">
                  (Inactive)
                </span>
              )}
            </div>
          );
        },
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
          const team = row.original;
          return (
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 px-2"
                aria-label={`View details for ${team.name}`}
                title="View Details"
                onClick={() => setViewingTeamId(team.id)}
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
                      team.isActive
                        ? `Deactivate ${team.name}`
                        : `Activate ${team.name}`
                    }
                    title={team.isActive ? "Deactivate Team" : "Activate Team"}
                    disabled={statusMutation.isPending}
                    onClick={() =>
                      setConfirmIntent({
                        type: team.isActive ? "deactivate" : "activate",
                        team,
                      })
                    }
                  >
                    {team.isActive ? (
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
                    aria-label={`Edit ${team.name}`}
                    title="Edit Team"
                    onClick={() => openEditModal(team)}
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
                  aria-label={`Delete ${team.name}`}
                  title="Delete Team"
                  disabled={deleteMutation.isPending}
                  onClick={() =>
                    setConfirmIntent({
                      type: "delete",
                      team,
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
      departmentsById,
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
          You do not have permission to view organizational teams.
        </p>
      </div>
    );
  }

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    Boolean(departmentFilter) ||
    statusFilter !== "all";
  const emptyMessage = hasActiveFilters
    ? "No teams match your current search or filter criteria."
    : "No teams created yet.";

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Teams
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Organize department sub-teams used for employee assignment and scoped
            CRM reporting.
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
              New Team
            </Button>
          )}
        </div>
      </div>

      {/* Search, Department & Status Filters */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
        <OrgSearchInput
          ariaLabel="Search teams by name"
          placeholder="Search teams by name..."
          value={searchInput}
          onChange={setSearchInput}
          onClear={() => {
            setSearchInput("");
            setDebouncedSearchImmediate("");
            setPage(1);
          }}
          isUpdating={isFetching && !isLoading}
        />

        <div className="w-full sm:w-52 sm:shrink-0">
          <Select
            aria-label="Filter teams by department"
            value={departmentFilter}
            onChange={(e) => {
              setDepartmentFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 text-xs"
          >
            <option value="">All Departments</option>
            {departments.map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.name}
                {!dept.isActive ? " (Inactive)" : ""}
              </option>
            ))}
          </Select>
        </div>

        <div className="w-full sm:w-44 sm:shrink-0">
          <Select
            aria-label="Filter teams by status"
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
                Unable to load teams
              </h2>
              <p className="text-xs text-muted-foreground mt-1">
                {getErrorMessage(
                  error,
                  "An unexpected error occurred while fetching teams.",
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
          data={teams}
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

      <TeamFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingTeam(null);
        }}
        editingTeam={editingTeam}
        departments={departments}
      />

      <TeamDetailModal
        teamId={viewingTeamId}
        onClose={() => setViewingTeamId(null)}
        canEdit={canEdit}
        onEdit={openEditModal}
        departmentsById={departmentsById}
      />

      <TeamConfirmModal
        intent={confirmIntent}
        parentDepartment={
          confirmIntent
            ? departmentsById.get(confirmIntent.team.departmentId)
            : undefined
        }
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
