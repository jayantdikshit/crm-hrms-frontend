"use client";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertCircle, Eye, RotateCcw, Search, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { DataTable } from "@/components/tables/DataTable";
import { getErrorMessage, getErrorStatus } from "@/lib/error/apiError";
import { getManagerTeam, managerDashboardKeys } from "../dashboardService";
import {
  formatManagerEmploymentStatusLabel,
  formatManagerEmploymentTypeLabel,
  formatManagerJoiningDate,
  getManagerEmploymentStatusVariant,
  MANAGER_EMPLOYMENT_STATUS_OPTIONS,
} from "../managerDashboardUtils";
import type {
  ManagerTeamEmploymentStatus,
  ManagerTeamMemberItem,
} from "../types";
import { ManagerTeamMemberProfileModal } from "./ManagerTeamMemberProfileModal";

export interface ManagerMyTeamSectionProps {
  userId: string | null | undefined;
  enabled: boolean;
  onRefetchExpose?: (refetch: () => Promise<unknown>) => void;
  onFetchingChange?: (isFetching: boolean) => void;
}

export function ManagerMyTeamSection({
  userId,
  enabled,
  onRefetchExpose,
  onFetchingChange,
}: ManagerMyTeamSectionProps) {
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [employmentStatus, setEmploymentStatus] = React.useState<
    ManagerTeamEmploymentStatus | ""
  >("");
  const [departmentId, setDepartmentId] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(25);
  const [selectedEmployee, setSelectedEmployee] =
    React.useState<ManagerTeamMemberItem | null>(null);

  React.useEffect(() => {
    const trimmed = searchInput.trim();
    const timer = window.setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== trimmed) {
          setPage(1);
        }
        return trimmed;
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const queryParams = React.useMemo(
    () => ({
      search: debouncedSearch,
      employmentStatus,
      departmentId,
      page,
      limit,
    }),
    [debouncedSearch, employmentStatus, departmentId, page, limit],
  );

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: managerDashboardKeys.team(userId, queryParams),
    queryFn: ({ signal }) =>
      getManagerTeam(
        {
          search: debouncedSearch || undefined,
          employmentStatus: employmentStatus || undefined,
          departmentId: departmentId || undefined,
          page,
          limit,
        },
        { signal },
      ),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    retry: (failureCount, err) =>
      getErrorStatus(err) === 403 ? false : failureCount < 1,
  });

  React.useEffect(() => {
    onRefetchExpose?.(() => refetch());
  }, [onRefetchExpose, refetch]);

  React.useEffect(() => {
    onFetchingChange?.(isFetching);
  }, [isFetching, onFetchingChange]);

  const items = React.useMemo(() => data?.items ?? [], [data?.items]);
  const totalCount = data?.meta?.total ?? 0;
  const availableDepartments = React.useMemo(
    () => data?.availableDepartments ?? [],
    [data?.availableDepartments],
  );

  const departmentOptions = React.useMemo(
    () => [
      { value: "", label: "All Departments" },
      ...availableDepartments.map((dept) => ({
        value: dept.id,
        label: dept.name,
      })),
    ],
    [availableDepartments],
  );

  const statusOptions = React.useMemo(
    () => [
      { value: "", label: "All Statuses" },
      ...MANAGER_EMPLOYMENT_STATUS_OPTIONS,
    ],
    [],
  );

  const hasActiveFilters = Boolean(
    debouncedSearch.trim() !== "" ||
      employmentStatus !== "" ||
      departmentId !== "",
  );

  const handleClearFilters = React.useCallback(() => {
    setSearchInput("");
    setDebouncedSearch("");
    setEmploymentStatus("");
    setDepartmentId("");
    setPage(1);
  }, []);

  const columns = React.useMemo<ColumnDef<ManagerTeamMemberItem>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        enableSorting: false,
        cell: ({ row }) => {
          const emp = row.original;
          return (
            <div className="min-w-[175px] space-y-0.5">
              <p className="font-semibold text-foreground">{emp.fullName}</p>
              <p className="text-[11px] font-mono text-muted-foreground">
                {emp.employeeCode}
              </p>
              <p className="text-[11px] text-muted-foreground truncate max-w-[220px]">
                {emp.workEmail}
              </p>
            </div>
          );
        },
      },
      {
        id: "department",
        header: "Department",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="space-y-0.5 text-xs">
            <p className="text-foreground font-medium">
              {row.original.department?.name ?? "—"}
            </p>
            {row.original.team?.name && (
              <p className="text-[11px] text-muted-foreground">
                Team: {row.original.team.name}
              </p>
            )}
          </div>
        ),
      },
      {
        id: "designation",
        header: "Designation",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="space-y-0.5 text-xs">
            <p className="text-foreground">
              {row.original.designation?.name ?? "—"}
            </p>
            {row.original.branch?.name && (
              <p className="text-[11px] text-muted-foreground">
                {row.original.branch.name}
              </p>
            )}
          </div>
        ),
      },
      {
        id: "employmentStatus",
        header: "Employment Status",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="space-y-1">
            <Badge
              variant={getManagerEmploymentStatusVariant(
                row.original.employmentStatus,
              )}
              className="text-[10px]"
            >
              {formatManagerEmploymentStatusLabel(row.original.employmentStatus)}
            </Badge>
            <p className="text-[11px] text-muted-foreground">
              {formatManagerEmploymentTypeLabel(row.original.employmentType)}
            </p>
          </div>
        ),
      },
      {
        id: "dateOfJoining",
        header: "Joining Date",
        enableSorting: false,
        cell: ({ row }) => (
          <span className="text-xs font-mono text-muted-foreground whitespace-nowrap">
            {formatManagerJoiningDate(row.original.dateOfJoining)}
          </span>
        ),
      },
      {
        id: "actions",
        header: () => <div className="text-right">Actions</div>,
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setSelectedEmployee(row.original)}
              className="h-7 px-2 text-xs"
              data-testid={`manager-team-view-profile-${row.original.employeeId}`}
            >
              <Eye className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
              View Profile
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  const emptyMessage = hasActiveFilters
    ? "No direct reports match your current search or filters."
    : "No direct reports are currently assigned to you.";

  return (
    <>
      <Card
        className="border-border overflow-hidden shadow-xs"
        data-testid="manager-my-team-card"
      >
        <CardHeader className="pb-3 border-b border-border/60 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>My Team ({totalCount})</span>
              </CardTitle>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Paginated directory of employees reporting directly to you.
              </p>
            </div>
            {isError && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void refetch()}
                className="h-7 px-2.5 text-xs self-start sm:self-auto"
              >
                Retry
              </Button>
            )}
          </div>

          <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search
                className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search name, code, or email..."
                aria-label="Search direct reports by name, employee code, or work email"
                data-testid="manager-team-search-input"
                className="h-8 pl-8 text-xs"
              />
            </div>

            <div className="sm:w-44">
              <Select
                aria-label="Filter direct reports by employment status"
                value={employmentStatus}
                onChange={(e) => {
                  setEmploymentStatus(
                    e.target.value as ManagerTeamEmploymentStatus | "",
                  );
                  setPage(1);
                }}
                options={statusOptions}
                data-testid="manager-team-status-filter"
                className="h-8 text-xs"
              />
            </div>

            <div className="sm:w-48">
              <Select
                aria-label="Filter direct reports by department"
                value={departmentId}
                onChange={(e) => {
                  setDepartmentId(e.target.value);
                  setPage(1);
                }}
                options={departmentOptions}
                data-testid="manager-team-department-filter"
                className="h-8 text-xs"
              />
            </div>

            {hasActiveFilters && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleClearFilters}
                data-testid="manager-team-clear-filters"
                className="h-8 px-2.5 text-xs shrink-0"
              >
                <RotateCcw className="h-3 w-3 mr-1" aria-hidden="true" />
                Clear Filters
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-4">
          {isError ? (
            <div
              role="alert"
              data-testid="manager-my-team-error"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-destructive"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Unable to load team roster: {getErrorMessage(error)}</span>
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void refetch()}
                className="h-7 px-2.5 text-xs shrink-0"
              >
                Retry
              </Button>
            </div>
          ) : (
            <DataTable
              columns={columns}
              data={items}
              isLoading={isLoading && !data}
              isUpdating={isFetching}
              totalCount={totalCount}
              pageIndex={page - 1}
              pageSize={limit}
              onPageChange={(idx) => setPage(idx + 1)}
              onPageSizeChange={(nextLimit) => {
                setLimit(nextLimit);
                setPage(1);
              }}
              getRowId={(row) => row.employeeId}
              skeletonRows={5}
              emptyComponent={
                <div className="py-6 text-center space-y-2">
                  <p className="text-xs text-muted-foreground">{emptyMessage}</p>
                  {hasActiveFilters && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleClearFilters}
                      className="h-7 px-2.5 text-xs"
                    >
                      Clear Filters
                    </Button>
                  )}
                </div>
              }
            />
          )}
        </CardContent>
      </Card>

      <ManagerTeamMemberProfileModal
        userId={userId}
        employee={selectedEmployee}
        isOpen={Boolean(selectedEmployee)}
        onClose={() => setSelectedEmployee(null)}
      />
    </>
  );
}
