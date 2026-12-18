"use client";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  Palmtree,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { DataTable } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/error/apiError";
import { getAllBranches } from "@/features/hr/branches/branchesService";
import {
  ORG_LIST_STALE_TIME_MS,
  ORG_LOOKUP_STALE_TIME_MS,
} from "@/features/hr/shared/orgQueryParams";
import {
  deleteHoliday,
  holidayKeys,
  invalidateHolidayQueries,
  listHolidays,
  updateHoliday,
} from "@/features/hr/leaves/leavesService";
import type { HolidayItem, HolidayType } from "@/features/hr/leaves/types";
import {
  alignHolidayFiltersForSavedItem,
  HOLIDAY_TYPE_LABELS,
  MAX_HOLIDAY_YEAR,
  MIN_HOLIDAY_YEAR,
} from "@/schemas/holiday.schema";
import { isValidIsoCalendarDate } from "@/schemas/date.utils";
import { HolidayFormModal } from "@/features/hr/leaves/components/HolidayFormModal";
import {
  HolidayConfirmModal,
  type HolidayActionIntent,
} from "@/features/hr/leaves/components/HolidayConfirmModal";

const HOLIDAY_TYPE_BADGES: Record<
  HolidayType,
  "info" | "warning" | "secondary" | "outline"
> = {
  PUBLIC: "info",
  REGIONAL: "warning",
  COMPANY: "secondary",
  OPTIONAL: "outline",
};

function formatDisplayDate(isoDate: string): string {
  const dateOnly = isoDate.slice(0, 10);
  if (!isValidIsoCalendarDate(dateOnly)) return isoDate;
  const [y, m, d] = dateOnly.split("-").map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d));
  return utcDate.toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function HolidaysPage() {
  const { isSuperAdmin, hasHrmsAccess, hasPermission } = useAuth();
  const { canAccessHrWorkspace } = useWorkspace();
  const queryClient = useQueryClient();

  const canView = hasPermission("holidays.view");
  const canCreate = hasPermission("holidays.create");
  const canEdit = hasPermission("holidays.edit");
  const canDelete = hasPermission("holidays.delete");
  const canViewBranches = hasPermission("branches.view");
  const canAccessHrHolidays =
    isSuperAdmin ||
    (hasHrmsAccess &&
      (canCreate || canEdit || canDelete || (canAccessHrWorkspace && canView)));

  const currentYear = new Date().getFullYear();

  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(10);
  const [yearInput, setYearInput] = React.useState<string>("");
  const [debouncedYearInput] = useDebouncedValue(yearInput, 350);
  const [branchFilter, setBranchFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "active" | "inactive"
  >("all");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingHoliday, setEditingHoliday] =
    React.useState<HolidayItem | null>(null);
  const [confirmIntent, setConfirmIntent] =
    React.useState<HolidayActionIntent | null>(null);
  const [confirmError, setConfirmError] = React.useState<string | null>(null);
  const lastMutationTypeRef = React.useRef<
    HolidayActionIntent["type"] | null
  >(null);
  const pendingDeleteResponseRef = React.useRef<unknown>(null);

  const parsedYear = React.useMemo(() => {
    const trimmed = debouncedYearInput.trim();
    if (!trimmed) return undefined;
    const num = Number(trimmed);
    if (
      !Number.isInteger(num) ||
      num < MIN_HOLIDAY_YEAR ||
      num > MAX_HOLIDAY_YEAR
    ) {
      return undefined;
    }
    return num;
  }, [debouncedYearInput]);

  const invalidDateRange = React.useMemo(() => {
    if (!startDate || !endDate) return false;
    return startDate > endDate;
  }, [startDate, endDate]);

  const queryParams = React.useMemo(
    () => ({
      page,
      limit,
      ...(parsedYear !== undefined ? { year: parsedYear } : {}),
      ...(branchFilter ? { branchId: branchFilter } : {}),
      ...(startDate && isValidIsoCalendarDate(startDate) && !invalidDateRange
        ? { startDate }
        : {}),
      ...(endDate && isValidIsoCalendarDate(endDate) && !invalidDateRange
        ? { endDate }
        : {}),
      ...(statusFilter === "all"
        ? {}
        : { isActive: statusFilter === "active" }),
    }),
    [
      page,
      limit,
      parsedYear,
      branchFilter,
      startDate,
      endDate,
      statusFilter,
      invalidDateRange,
    ],
  );

  const { data: branches = [] } = useQuery({
    queryKey: ["holidays-branches"],
    queryFn: ({ signal }) => getAllBranches(false, { signal }),
    enabled: canAccessHrHolidays && canView && canViewBranches,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });

  const branchMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    branches.forEach((b) => {
      map[b.id] = b.name;
    });
    return map;
  }, [branches]);

  const {
    data: holidaysRes,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: holidayKeys.list(queryParams),
    queryFn: ({ signal }) => listHolidays(queryParams, { signal }),
    enabled: canAccessHrHolidays && canView && !invalidDateRange,
    placeholderData: keepPreviousData,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  const holidays = holidaysRes?.data || [];
  const meta = React.useMemo(
    () =>
      holidaysRes?.meta || {
        total: holidays.length,
        page,
        limit,
        totalPages: 1,
      },
    [holidaysRes?.meta, holidays.length, page, limit],
  );

  const actionMutation = useMutation({
    mutationFn: async (intent: HolidayActionIntent) => {
      if (intent.type === "delete") {
        await deleteHoliday(intent.holiday.id);
        return intent;
      }
      await updateHoliday(intent.holiday.id, {
        isActive: intent.type === "activate",
      });
      return intent;
    },
    onMutate: (intent) => {
      lastMutationTypeRef.current = intent.type;
      setConfirmError(null);
    },
    onSuccess: async (intent) => {
      if (intent.type === "delete") {
        pendingDeleteResponseRef.current = holidaysRes ?? null;
        if (holidays.length <= 1 && page > 1) {
          setPage((prev) => Math.max(1, prev - 1));
        }
      }
      await invalidateHolidayQueries(queryClient, intent.holiday.id);
      if (intent.type === "delete") {
        toast.success(`Deleted holiday "${intent.holiday.name}"`);
      } else if (intent.type === "activate") {
        toast.success(`Activated holiday "${intent.holiday.name}"`);
      } else {
        toast.success(`Deactivated holiday "${intent.holiday.name}"`);
      }
      setConfirmError(null);
      setConfirmIntent(null);
    },
    onError: (err: unknown) => {
      const msg = getErrorMessage(err, "Unable to update holiday record.");
      setConfirmError(msg);
      toast.error("Action failed", {
        description: msg,
      });
    },
  });

  React.useEffect(() => {
    if (lastMutationTypeRef.current !== "delete") return;
    if (isFetching || !holidaysRes) return;
    if (holidaysRes === pendingDeleteResponseRef.current) return;
    const lastValidPage = Math.max(1, meta.totalPages);
    if (page > lastValidPage) {
      setPage(lastValidPage);
    }
    lastMutationTypeRef.current = null;
    pendingDeleteResponseRef.current = null;
  }, [isFetching, holidaysRes, meta.totalPages, page]);

  const hasCustomFilters =
    yearInput !== "" ||
    branchFilter !== "" ||
    statusFilter !== "all" ||
    startDate !== "" ||
    endDate !== "";

  const handleResetFilters = () => {
    setYearInput("");
    setBranchFilter("");
    setStatusFilter("all");
    setStartDate("");
    setEndDate("");
    setPage(1);
  };

  const handleHolidaySaved = React.useCallback(
    (savedHoliday: HolidayItem) => {
      lastMutationTypeRef.current = null;
      pendingDeleteResponseRef.current = null;
      const nextFilters = alignHolidayFiltersForSavedItem(
        {
          yearInput,
          branchFilter,
          statusFilter,
          startDate,
          endDate,
        },
        savedHoliday,
      );
      if (nextFilters.yearInput !== yearInput) {
        setYearInput(nextFilters.yearInput);
      }
      if (nextFilters.branchFilter !== branchFilter) {
        setBranchFilter(nextFilters.branchFilter);
      }
      if (nextFilters.statusFilter !== statusFilter) {
        setStatusFilter(nextFilters.statusFilter);
      }
      if (nextFilters.startDate !== startDate) {
        setStartDate(nextFilters.startDate);
      }
      if (nextFilters.endDate !== endDate) {
        setEndDate(nextFilters.endDate);
      }
      setPage(1);
    },
    [yearInput, branchFilter, statusFilter, startDate, endDate],
  );

  const openConfirmModal = React.useCallback(
    (intent: HolidayActionIntent) => {
      setConfirmError(null);
      setConfirmIntent(intent);
    },
    [],
  );

  const columns = React.useMemo<ColumnDef<HolidayItem>[]>(
    () => [
      {
        id: "name",
        header: "Holiday",
        enableSorting: false,
        cell: ({ row }) => {
          const h = row.original;
          return (
            <div className="min-w-[200px] space-y-1">
              <div className="font-semibold text-foreground">{h.name}</div>
              {h.description && (
                <p className="text-xs text-muted-foreground line-clamp-2">
                  {h.description}
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: "date",
        header: "Date",
        enableSorting: false,
        cell: ({ row }) => {
          const h = row.original;
          return (
            <div className="space-y-0.5 whitespace-nowrap">
              <div className="font-medium text-foreground">
                {formatDisplayDate(h.date)}
              </div>
              <div className="text-[11px] font-mono text-muted-foreground">
                {h.date.slice(0, 10)}
              </div>
            </div>
          );
        },
      },
      {
        id: "type",
        header: "Type",
        enableSorting: false,
        cell: ({ row }) => {
          const type = row.original.type;
          return (
            <Badge
              variant={HOLIDAY_TYPE_BADGES[type] ?? "outline"}
              className="text-[10px]"
            >
              {HOLIDAY_TYPE_LABELS[type] ?? type}
            </Badge>
          );
        },
      },
      {
        id: "branchId",
        header: "Scope",
        enableSorting: false,
        cell: ({ row }) => {
          const branchId = row.original.branchId;
          if (!branchId) {
            return (
              <span className="text-xs text-muted-foreground">All Branches</span>
            );
          }
          return (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground">
              <MapPin
                className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                aria-hidden="true"
              />
              {branchMap[branchId] || `Branch ${branchId.slice(-6)}`}
            </span>
          );
        },
      },
      {
        id: "isActive",
        header: "Status",
        enableSorting: false,
        cell: ({ row }) => (
          <Badge
            variant={row.original.isActive ? "success" : "secondary"}
            className="text-[10px]"
          >
            {row.original.isActive ? "Active" : "Inactive"}
          </Badge>
        ),
      },
      ...(canEdit || canDelete
        ? [
            {
              id: "actions",
              header: () => <div className="text-right">Actions</div>,
              enableSorting: false,
              cell: ({ row }: { row: { original: HolidayItem } }) => {
                const h = row.original;
                return (
                  <div className="flex items-center justify-end gap-1">
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2"
                        title={
                          h.isActive ? "Deactivate holiday" : "Activate holiday"
                        }
                        onClick={() =>
                          openConfirmModal({
                            type: h.isActive ? "deactivate" : "activate",
                            holiday: h,
                          })
                        }
                      >
                        {h.isActive ? (
                          <XCircle
                            className="h-3.5 w-3.5 text-amber-600"
                            aria-hidden="true"
                          />
                        ) : (
                          <CheckCircle2
                            className="h-3.5 w-3.5 text-emerald-600"
                            aria-hidden="true"
                          />
                        )}
                      </Button>
                    )}
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2"
                        title="Edit holiday"
                        onClick={() => {
                          setEditingHoliday(h);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-rose-600 hover:text-rose-700"
                        title="Delete holiday"
                        onClick={() =>
                          openConfirmModal({ type: "delete", holiday: h })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                );
              },
            } satisfies ColumnDef<HolidayItem>,
          ]
        : []),
    ],
    [branchMap, canEdit, canDelete, openConfirmModal],
  );

  if (!canAccessHrHolidays) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <div className="rounded-lg border border-border bg-card p-6 text-center space-y-2">
          <h1 className="text-lg font-semibold text-foreground">
            HR Management Access Required
          </h1>
          <p className="text-sm text-muted-foreground">
            Holiday administration belongs exclusively to authorized HR management users.
          </p>
        </div>
      </div>
    );
  }

  if (!canView && !canCreate && !canEdit && !canDelete) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <div className="rounded-lg border border-border bg-card p-6 text-center space-y-2">
          <h1 className="text-lg font-semibold text-foreground">
            Holiday Access Restricted
          </h1>
          <p className="text-sm text-muted-foreground">
            You need holiday view or management permissions to access
            organizational holidays.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Palmtree className="h-6 w-6 text-primary" aria-hidden="true" />
            Organizational &amp; Regional Holidays
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Declared public, regional, and company holidays integrated with leave
            duration rules.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canView && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => refetch()}
              disabled={isFetching || invalidDateRange}
              className="gap-1.5"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Refresh
            </Button>
          )}
          {canCreate && (
            <Button
              size="sm"
              onClick={() => {
                setEditingHoliday(null);
                setFormOpen(true);
              }}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" /> Declare Holiday
            </Button>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <Input
            label="Year"
            type="number"
            min={MIN_HOLIDAY_YEAR}
            max={MAX_HOLIDAY_YEAR}
            placeholder="All years"
            value={yearInput}
            onChange={(e) => {
              setYearInput(e.target.value);
              setPage(1);
            }}
          />

          <Select
            label="Scope Filter"
            value={branchFilter}
            onChange={(e) => {
              setBranchFilter(e.target.value);
              setPage(1);
            }}
            options={[
              { value: "", label: "All Scopes" },
              { value: "company", label: "Organization-Wide Only" },
              ...(canViewBranches
                ? branches.map((b) => ({
                    value: b.id,
                    label: b.isActive ? b.name : `${b.name} (Inactive)`,
                  }))
                : []),
            ]}
          />

          <Select
            label="Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "all" | "active" | "inactive");
              setPage(1);
            }}
            options={[
              { value: "all", label: "All Statuses" },
              { value: "active", label: "Active Only" },
              { value: "inactive", label: "Inactive Only" },
            ]}
          />

          <Input
            label="From Date"
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
          />

          <Input
            label="To Date"
            type="date"
            value={endDate}
            error={
              invalidDateRange
                ? "End date must be on or after start date"
                : undefined
            }
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
          />

          <div className="flex items-center gap-2">
            {hasCustomFilters && (
              <Button
                size="sm"
                variant="outline"
                onClick={handleResetFilters}
                className="gap-1.5 h-9 w-full sm:w-auto"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Reset
              </Button>
            )}
          </div>
        </div>

        {branchFilter && (
          <p className="text-xs text-muted-foreground">
            Showing holidays declared for the selected branch as well as
            organization-wide (<span className="font-medium">All Branches</span>)
            holidays.
          </p>
        )}
      </div>

      {!canView ? (
        <div className="rounded-lg border border-border bg-card p-6 text-center text-xs text-muted-foreground">
          You have permission to declare holidays (<code>holidays.create</code>
          ), but <code>holidays.view</code> is required to browse the holidays
          list.
        </div>
      ) : isError ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle
              className="h-5 w-5 text-destructive shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Failed to load holidays
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {getErrorMessage(
                  error,
                  "Unable to fetch holiday records from the server.",
                )}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            className="gap-1.5 shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry
          </Button>
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={invalidDateRange ? [] : holidays}
          getRowId={(row) => row.id}
          isLoading={isLoading}
          isUpdating={isFetching && !isLoading}
          totalCount={invalidDateRange ? 0 : meta.total}
          pageIndex={Math.max(0, page - 1)}
          pageSize={limit}
          onPageChange={(nextIndex) => setPage(nextIndex + 1)}
          onPageSizeChange={(nextSize) => {
            setLimit(nextSize);
            setPage(1);
          }}
          emptyMessage={
            invalidDateRange
              ? "Adjust the date range filters so From Date is on or before To Date."
              : hasCustomFilters
                ? "No holidays match the selected filters."
                : "No holidays declared yet."
          }
          skeletonRows={5}
        />
      )}

      <HolidayFormModal
        isOpen={formOpen}
        editingHoliday={editingHoliday}
        branches={branches}
        canViewBranches={canViewBranches}
        defaultYear={parsedYear ?? currentYear}
        onSaved={handleHolidaySaved}
        onClose={() => {
          setFormOpen(false);
          setEditingHoliday(null);
        }}
      />

      <HolidayConfirmModal
        intent={confirmIntent}
        isPending={actionMutation.isPending}
        error={confirmError}
        onClose={() => {
          if (!actionMutation.isPending) {
            setConfirmError(null);
            setConfirmIntent(null);
          }
        }}
        onConfirm={(intent) => actionMutation.mutate(intent)}
      />
    </div>
  );
}
