"use client";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Clock,
  Coffee,
  RotateCcw,
  Search,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { DataTable } from "@/components/tables/DataTable";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  formatAttendanceTime,
  formatLateDurationLabel,
} from "@/features/hr/attendance/attendanceUiHelpers";
import {
  getManagerTodayTeamAttendance,
  managerDashboardKeys,
} from "../dashboardService";
import {
  formatActiveBreakSummary,
  MANAGER_ATTENDANCE_CATEGORY_LABELS,
  resolveAttendanceRowBadgeMeta,
} from "../managerDashboardUtils";
import type {
  ManagerTeamAttendanceCategory,
  ManagerTeamAttendanceItem,
  ManagerTodayAttendance,
} from "../types";

export interface ManagerTeamAttendanceSectionProps {
  userId: string | null | undefined;
  enabled: boolean;
  summary: ManagerTodayAttendance | null;
  category: ManagerTeamAttendanceCategory;
  onCategoryChange: (category: ManagerTeamAttendanceCategory) => void;
  searchInput: string;
  onSearchInputChange: (search: string) => void;
  debouncedSearch: string;
  page: number;
  limit: number;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
  onClearFilters: () => void;
  onRefetchExpose?: (refetch: () => Promise<unknown>) => void;
}

const CATEGORY_SELECT_OPTIONS: Array<{
  value: ManagerTeamAttendanceCategory;
  label: string;
}> = [
  { value: "ALL", label: MANAGER_ATTENDANCE_CATEGORY_LABELS.ALL },
  { value: "PRESENT", label: MANAGER_ATTENDANCE_CATEGORY_LABELS.PRESENT },
  {
    value: "ARRIVED_LATE",
    label: MANAGER_ATTENDANCE_CATEGORY_LABELS.ARRIVED_LATE,
  },
  {
    value: "CHECKED_IN_NOW",
    label: MANAGER_ATTENDANCE_CATEGORY_LABELS.CHECKED_IN_NOW,
  },
  { value: "ON_BREAK", label: MANAGER_ATTENDANCE_CATEGORY_LABELS.ON_BREAK },
  { value: "ON_LEAVE", label: MANAGER_ATTENDANCE_CATEGORY_LABELS.ON_LEAVE },
  {
    value: "NOT_CHECKED_IN",
    label: MANAGER_ATTENDANCE_CATEGORY_LABELS.NOT_CHECKED_IN,
  },
  { value: "ABSENT", label: MANAGER_ATTENDANCE_CATEGORY_LABELS.ABSENT },
  { value: "INCOMPLETE", label: MANAGER_ATTENDANCE_CATEGORY_LABELS.INCOMPLETE },
  {
    value: "OFF_HOLIDAY",
    label: MANAGER_ATTENDANCE_CATEGORY_LABELS.OFF_HOLIDAY,
  },
];

export function ManagerTeamAttendanceSection({
  userId,
  enabled,
  summary,
  category,
  onCategoryChange,
  searchInput,
  onSearchInputChange,
  debouncedSearch,
  page,
  limit,
  onPageChange,
  onLimitChange,
  onClearFilters,
  onRefetchExpose,
}: ManagerTeamAttendanceSectionProps) {
  const attendanceDate = summary?.attendanceDate ?? null;
  const shouldPollBreakState =
    enabled && (category === "ON_BREAK" || (summary?.onBreak ?? 0) > 0);

  const queryParams = React.useMemo(
    () => ({
      attendanceDate,
      category,
      search: debouncedSearch,
      page,
      limit,
    }),
    [attendanceDate, category, debouncedSearch, page, limit],
  );

  const {
    data,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
    dataUpdatedAt,
  } = useQuery({
    queryKey: managerDashboardKeys.teamAttendanceToday(userId, queryParams),
    queryFn: ({ signal }) =>
      getManagerTodayTeamAttendance(
        {
          category,
          search: debouncedSearch || undefined,
          page,
          limit,
        },
        { signal },
      ),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchInterval: shouldPollBreakState ? 30_000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  React.useEffect(() => {
    onRefetchExpose?.(() => refetch());
  }, [onRefetchExpose, refetch]);

  const items = React.useMemo(() => data?.items ?? [], [data?.items]);
  const totalCount = data?.meta?.total ?? 0;
  const hasActiveFilter = category !== "ALL" || debouncedSearch.trim() !== "";

  const columns = React.useMemo<ColumnDef<ManagerTeamAttendanceItem>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        enableSorting: false,
        cell: ({ row }) => {
          const emp = row.original.employee;
          return (
            <div className="min-w-[150px] space-y-0.5">
              <p className="font-semibold text-foreground">{emp.fullName}</p>
              <p className="text-[11px] font-mono text-muted-foreground">
                {emp.employeeCode}
              </p>
            </div>
          );
        },
      },
      {
        id: "department",
        header: "Department",
        enableSorting: false,
        cell: ({ row }) => {
          const { department, designation } = row.original.employee;
          return (
            <div className="min-w-[120px] space-y-0.5">
              <p className="text-xs font-medium text-foreground">
                {department?.name ?? "—"}
              </p>
              {designation?.name && (
                <p className="text-[11px] text-muted-foreground">
                  {designation.name}
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: "shift",
        header: "Shift",
        enableSorting: false,
        cell: ({ row }) => {
          const shift = row.original.shift;
          if (!shift) {
            return <span className="text-xs text-muted-foreground">—</span>;
          }
          return (
            <div className="min-w-[130px] space-y-0.5">
              <p className="text-xs font-medium text-foreground">
                {shift.name}
              </p>
              <p className="text-[11px] font-mono text-muted-foreground">
                {shift.startTime}–{shift.endTime}
                {shift.isOvernight && (
                  <span className="ml-1.5 text-[10px] font-sans font-semibold text-indigo-600">
                    Overnight
                  </span>
                )}
              </p>
            </div>
          );
        },
      },
      {
        id: "attendance",
        header: "Attendance",
        enableSorting: false,
        cell: ({ row }) => {
          const badgeMeta = resolveAttendanceRowBadgeMeta(row.original);
          return (
            <Badge
              variant={badgeMeta.variant}
              className="text-[10px] whitespace-nowrap"
            >
              {badgeMeta.label}
            </Badge>
          );
        },
      },
      {
        id: "checkInTime",
        header: "Check In",
        enableSorting: false,
        cell: ({ row }) => (
          <span className="font-mono text-xs text-foreground whitespace-nowrap">
            {formatAttendanceTime(row.original.checkInTime)}
          </span>
        ),
      },
      {
        id: "checkOutTime",
        header: "Check Out",
        enableSorting: false,
        cell: ({ row }) => {
          const { checkOutTime, states } = row.original;
          if (checkOutTime) {
            return (
              <span className="font-mono text-xs text-foreground whitespace-nowrap">
                {formatAttendanceTime(checkOutTime)}
              </span>
            );
          }
          if (states.isCheckedInNow || states.isOnBreak) {
            return (
              <span className="text-xs font-semibold text-primary whitespace-nowrap">
                Active
              </span>
            );
          }
          return (
            <span className="font-mono text-xs text-muted-foreground">—</span>
          );
        },
      },
      {
        id: "break",
        header: "Break",
        enableSorting: false,
        cell: ({ row }) => {
          const info = formatActiveBreakSummary(row.original, {
            referenceTime: dataUpdatedAt
              ? new Date(dataUpdatedAt).toISOString()
              : undefined,
          });
          if (info.hasActiveBreak) {
            return (
              <div
                className="min-w-[140px] space-y-0.5"
                data-testid={`active-break-${row.original.employee.id}`}
              >
                <div className="flex items-center gap-1 text-xs font-semibold text-indigo-600">
                  <Coffee className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{info.elapsedLabel}</span>
                  {info.typeLabel && (
                    <span className="text-[10px] font-normal text-muted-foreground">
                      ({info.typeLabel})
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-mono text-muted-foreground">
                  Started {info.startTimeLabel}
                </p>
              </div>
            );
          }
          if (info.closedTotalLabel) {
            return (
              <span className="text-xs text-muted-foreground whitespace-nowrap">
                Total {info.closedTotalLabel}
              </span>
            );
          }
          return <span className="text-xs text-muted-foreground">—</span>;
        },
      },
      {
        id: "lateMinutes",
        header: "Late By",
        enableSorting: false,
        cell: ({ row }) => {
          const { states, lateMinutes, checkInTime } = row.original;
          const isPositiveLate =
            states.isLate && typeof lateMinutes === "number" && lateMinutes > 0;
          return (
            <span
              className={
                isPositiveLate
                  ? "text-xs font-semibold text-amber-600 whitespace-nowrap"
                  : "text-xs text-muted-foreground whitespace-nowrap"
              }
            >
              {formatLateDurationLabel(
                states.isLate,
                lateMinutes,
                Boolean(checkInTime),
              )}
            </span>
          );
        },
      },
    ],
    [dataUpdatedAt],
  );

  const emptyMessage = React.useMemo(() => {
    if (debouncedSearch.trim()) {
      return `No employees match "${debouncedSearch.trim()}".`;
    }
    if (category === "ON_BREAK") {
      return "No employees are currently on break.";
    }
    if (category !== "ALL") {
      return `No employees currently in ${MANAGER_ATTENDANCE_CATEGORY_LABELS[category]}.`;
    }
    return "No direct report attendance records available.";
  }, [category, debouncedSearch]);

  if (!enabled) {
    return null;
  }

  return (
    <div
      className="pt-3 border-t border-border/60 space-y-3"
      data-testid="manager-team-attendance-section"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Users className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Team Attendance Details ({totalCount})
          </h3>
          {category !== "ALL" && (
            <Badge
              variant="info"
              className="text-[11px]"
              data-testid="manager-attendance-active-filter-badge"
            >
              {MANAGER_ATTENDANCE_CATEGORY_LABELS[category]}
            </Badge>
          )}
          {category === "ON_BREAK" && (
            <span className="inline-flex items-center gap-1 text-[11px] text-indigo-600">
              <Clock className="h-3 w-3" aria-hidden="true" />
              Auto-refreshes every 30s
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative sm:w-56">
            <Search
              className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchInput}
              onChange={(e) => onSearchInputChange(e.target.value)}
              placeholder="Search name or code..."
              aria-label="Search team attendance by employee name or code"
              className="h-8 pl-8 text-xs"
            />
          </div>

          <div className="sm:w-44">
            <Select
              aria-label="Filter team attendance category"
              value={category}
              onChange={(e) =>
                onCategoryChange(e.target.value as ManagerTeamAttendanceCategory)
              }
              options={CATEGORY_SELECT_OPTIONS}
              className="h-8 text-xs"
            />
          </div>

          {hasActiveFilter && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onClearFilters}
              className="h-8 px-2.5 text-xs shrink-0"
              data-testid="manager-attendance-clear-filter"
            >
              <RotateCcw className="h-3 w-3 mr-1" aria-hidden="true" />
              Clear Filter
            </Button>
          )}
        </div>
      </div>

      {isError ? (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
        >
          <span className="flex items-center gap-1.5">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Unable to load employee attendance: {getErrorMessage(error)}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs shrink-0"
            onClick={() => void refetch()}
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
          onPageChange={(nextIndex) => onPageChange(nextIndex + 1)}
          onPageSizeChange={onLimitChange}
          getRowId={(row) => row.employee.id}
          skeletonRows={5}
          emptyComponent={
            <div className="py-6 text-center space-y-2">
              <p className="text-xs text-muted-foreground">{emptyMessage}</p>
              {hasActiveFilter && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onClearFilters}
                  className="h-7 px-2.5 text-xs"
                >
                  Clear Filter
                </Button>
              )}
            </div>
          }
        />
      )}
    </div>
  );
}
