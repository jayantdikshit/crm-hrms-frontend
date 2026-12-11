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
  CalendarSearch,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { DataTable } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  branchKeys,
  getAllBranches,
} from "@/features/hr/branches/branchesService";
import type { Branch } from "@/features/hr/branches/types";
import {
  normalizeUniqueBranches,
  resolveWeeklyOffScopeLabel,
} from "@/features/hr/schedules/branchOptions";
import {
  ORG_LIST_STALE_TIME_MS,
  ORG_LOOKUP_STALE_TIME_MS,
} from "@/features/hr/shared/orgQueryParams";
import {
  deleteWeeklyOffConfig,
  getEffectiveWeeklyOff,
  invalidateWeeklyOffQueries,
  listWeeklyOffConfigs,
  toggleWeeklyOffStatus,
  weeklyOffKeys,
} from "@/features/hr/schedules/schedulesService";
import type {
  EffectiveWeeklyOffResult,
  WeeklyOffConfigItem,
} from "@/features/hr/schedules/types";
import {
  getLocalTodayIsoDate,
  isValidIsoCalendarDate,
} from "@/schemas/date.utils";
import { formatWeeklyOffDaysSummary } from "@/schemas/weekly-off.schema";
import { WeeklyOffFormModal } from "@/features/hr/schedules/components/WeeklyOffFormModal";
import {
  WeeklyOffConfirmModal,
  type WeeklyOffActionIntent,
} from "@/features/hr/schedules/components/WeeklyOffConfirmModal";

const EFFECTIVE_SOURCE_LABELS: Record<
  EffectiveWeeklyOffResult["source"],
  string
> = {
  BRANCH_OVERRIDE: "Branch Override",
  COMPANY_DEFAULT: "Company-Wide Default",
  SYSTEM_DEFAULT: "System Fallback (Sundays)",
};

export default function WorkSchedulesPage() {
  const { isLoading: isAuthLoading, hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canView = !isAuthLoading && hasPermission("work_schedules.view");
  const canCreate = !isAuthLoading && hasPermission("work_schedules.create");
  const canEdit = !isAuthLoading && hasPermission("work_schedules.edit");
  const canDelete = !isAuthLoading && hasPermission("work_schedules.delete");
  const canViewBranches = !isAuthLoading && hasPermission("branches.view");

  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(10);
  const [branchFilter, setBranchFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "active" | "inactive"
  >("all");

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingSchedule, setEditingSchedule] =
    React.useState<WeeklyOffConfigItem | null>(null);
  const [confirmIntent, setConfirmIntent] =
    React.useState<WeeklyOffActionIntent | null>(null);
  const [confirmError, setConfirmError] = React.useState<string | null>(null);

  const [checkDate, setCheckDate] = React.useState(() =>
    getLocalTodayIsoDate(),
  );
  const [checkBranchId, setCheckBranchId] = React.useState("");
  const [checkResult, setCheckResult] =
    React.useState<EffectiveWeeklyOffResult | null>(null);
  const [checkingEffective, setCheckingEffective] = React.useState(false);
  const [checkError, setCheckError] = React.useState<string | null>(null);

  const queryParams = React.useMemo(
    () => ({
      page,
      limit,
      ...(branchFilter ? { branchId: branchFilter } : {}),
      ...(statusFilter === "all"
        ? {}
        : { isActive: statusFilter === "active" }),
    }),
    [page, limit, branchFilter, statusFilter],
  );

  const {
    data: rawBranches = [],
    isLoading: loadingBranches,
    isFetching: fetchingBranches,
    isError: isBranchesError,
    error: branchesError,
    refetch: refetchBranches,
  } = useQuery({
    queryKey: [...branchKeys.lists(), "all"] as const,
    queryFn: ({ signal }) => getAllBranches(false, { signal }),
    enabled: canView && canViewBranches,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });

  const branches = React.useMemo(
    () => normalizeUniqueBranches(rawBranches),
    [rawBranches],
  );

  const branchMap = React.useMemo(() => {
    const map: Record<string, Branch> = {};
    branches.forEach((b) => {
      map[b.id] = b;
    });
    return map;
  }, [branches]);

  const {
    data: schedulesRes,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: weeklyOffKeys.list(queryParams),
    queryFn: ({ signal }) => listWeeklyOffConfigs(queryParams, { signal }),
    enabled: canView,
    placeholderData: keepPreviousData,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  const actionMutation = useMutation({
    mutationFn: async (intent: WeeklyOffActionIntent) => {
      if (intent.type === "delete") {
        await deleteWeeklyOffConfig(intent.schedule.id);
        return intent;
      }
      await toggleWeeklyOffStatus(
        intent.schedule.id,
        intent.type === "activate",
      );
      return intent;
    },
    onMutate: () => {
      setConfirmError(null);
    },
    onSuccess: async (intent) => {
      await invalidateWeeklyOffQueries(queryClient, intent.schedule.id);
      if (intent.type === "delete") {
        toast.success(`Deleted schedule "${intent.schedule.name}"`);
      } else if (intent.type === "activate") {
        toast.success(`Activated schedule "${intent.schedule.name}"`);
      } else {
        toast.success(`Deactivated schedule "${intent.schedule.name}"`);
      }
      setConfirmError(null);
      setConfirmIntent(null);
    },
    onError: (err: unknown) => {
      setConfirmError(
        getErrorMessage(err, "Unable to update weekly off schedule."),
      );
    },
  });

  const handleCheckEffective = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidIsoCalendarDate(checkDate)) {
      setCheckError("Please select a valid calendar date (YYYY-MM-DD).");
      return;
    }

    setCheckError(null);
    setCheckingEffective(true);
    try {
      const result = await getEffectiveWeeklyOff({
        date: checkDate,
        ...(checkBranchId ? { branchId: checkBranchId } : {}),
      });
      setCheckResult(result);
    } catch (err: unknown) {
      const msg = getErrorMessage(
        err,
        "Unable to evaluate effective weekly off status.",
      );
      setCheckError(msg);
    } finally {
      setCheckingEffective(false);
    }
  };

  const configs = schedulesRes?.data || [];
  const meta = React.useMemo(
    () =>
      schedulesRes?.meta || {
        total: configs.length,
        page,
        limit,
        totalPages: 1,
      },
    [schedulesRes?.meta, configs.length, page, limit],
  );

  React.useEffect(() => {
    if (!isFetching && schedulesRes && meta.totalPages > 0 && page > meta.totalPages) {
      setPage(meta.totalPages);
    }
  }, [isFetching, schedulesRes, meta.totalPages, page]);

  const hasActiveFilters = branchFilter !== "" || statusFilter !== "all";

  const handleResetFilters = () => {
    setBranchFilter("");
    setStatusFilter("all");
    setPage(1);
  };

  const columns = React.useMemo<ColumnDef<WeeklyOffConfigItem>[]>(
    () => [
      {
        id: "name",
        header: "Schedule Name",
        enableSorting: false,
        cell: ({ row }) => {
          const cfg = row.original;
          return (
            <div className="min-w-[190px] space-y-1">
              <div className="font-semibold text-foreground">{cfg.name}</div>
              {cfg.description && (
                <p className="text-xs text-muted-foreground line-clamp-2">
                  {cfg.description}
                </p>
              )}
            </div>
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
              <Badge variant="info" className="text-[10px]">
                Company-Wide Default
              </Badge>
            );
          }
          return (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground">
              <MapPin
                className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                aria-hidden="true"
              />
              {resolveWeeklyOffScopeLabel({
                branchId,
                branchMap,
                isLoadingBranches: loadingBranches,
              })}
            </span>
          );
        },
      },
      {
        id: "days",
        header: "Weekly Off Pattern",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="max-w-[280px] text-xs text-foreground leading-relaxed">
            {formatWeeklyOffDaysSummary(row.original.days)}
          </div>
        ),
      },
      {
        id: "effective",
        header: "Effective Window",
        enableSorting: false,
        cell: ({ row }) => {
          const cfg = row.original;
          return (
            <div className="text-xs font-mono text-muted-foreground whitespace-nowrap">
              {cfg.effectiveFrom?.slice(0, 10)} →{" "}
              {cfg.effectiveTo ? cfg.effectiveTo.slice(0, 10) : "Ongoing"}
            </div>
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
              cell: ({ row }: { row: { original: WeeklyOffConfigItem } }) => {
                const cfg = row.original;
                return (
                  <div className="flex items-center justify-end gap-1">
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2"
                        title={
                          cfg.isActive
                            ? "Deactivate schedule"
                            : "Activate schedule"
                        }
                        onClick={() => {
                          setConfirmError(null);
                          setConfirmIntent({
                            type: cfg.isActive ? "deactivate" : "activate",
                            schedule: cfg,
                          });
                        }}
                      >
                        {cfg.isActive ? (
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
                        title="Edit schedule"
                        onClick={() => {
                          setEditingSchedule(cfg);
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
                        title="Delete schedule"
                        onClick={() => {
                          setConfirmError(null);
                          setConfirmIntent({ type: "delete", schedule: cfg });
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                );
              },
            } satisfies ColumnDef<WeeklyOffConfigItem>,
          ]
        : []),
    ],
    [branchMap, loadingBranches, canEdit, canDelete],
  );

  if (isAuthLoading) {
    return (
      <div className="p-6 max-w-4xl mx-auto flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>Loading work schedule permissions...</span>
      </div>
    );
  }

  if (!canView) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <div className="rounded-lg border border-border bg-card p-6 text-center space-y-2">
          <h1 className="text-lg font-semibold text-foreground">
            Work Schedule Access Restricted
          </h1>
          <p className="text-sm text-muted-foreground">
            You need the <code className="text-xs">work_schedules.view</code>{" "}
            permission to view weekly off configurations.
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
            <Clock className="h-6 w-6 text-primary" aria-hidden="true" />
            Weekly Off &amp; Work Schedules
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Configure company-wide and branch-specific weekly off schedules
            (including alternate Saturdays and effective date windows).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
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
              size="sm"
              onClick={() => {
                setEditingSchedule(null);
                setFormOpen(true);
              }}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" /> Create Weekly Off
            </Button>
          )}
        </div>
      </div>

      {/* Effective Rule Checker */}
      <Card className="border-border bg-muted/15">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <CalendarSearch
              className="h-4 w-4 text-primary"
              aria-hidden="true"
            />
            Effective Weekly Off Checker
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleCheckEffective}
            className="flex flex-wrap items-end gap-3"
          >
            <div className="w-44">
              <Input
                label="Check Date"
                type="date"
                required
                value={checkDate}
                onChange={(e) => setCheckDate(e.target.value)}
              />
            </div>

            {canViewBranches && (
              <div className="w-60">
                <Select
                  label="Branch (Optional)"
                  value={checkBranchId}
                  onChange={(e) => setCheckBranchId(e.target.value)}
                  options={[
                    { value: "", label: "Company Default Scope" },
                    ...(loadingBranches && branches.length === 0
                      ? [{ value: "__loading__", label: "Loading branches..." }]
                      : branches.map((b) => ({
                          value: b.id,
                          label: b.isActive ? b.name : `${b.name} (Inactive)`,
                        }))),
                  ]}
                  disabled={loadingBranches && branches.length === 0}
                />
              </div>
            )}

            <Button
              type="submit"
              size="sm"
              disabled={checkingEffective}
              className="h-9 gap-1.5"
            >
              {checkingEffective && (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              )}
              Check Status
            </Button>

            {checkResult && !checkError && (
              <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-md border border-border bg-background text-xs">
                <Badge
                  variant={checkResult.isWeeklyOff ? "success" : "secondary"}
                  className="text-[10px]"
                >
                  {checkResult.isWeeklyOff ? "Weekly Off" : "Working Day"}
                </Badge>
                <span className="font-mono text-muted-foreground">
                  {checkResult.date}
                </span>
                <span className="text-muted-foreground">•</span>
                <span className="font-medium text-foreground">
                  {EFFECTIVE_SOURCE_LABELS[checkResult.source] ??
                    checkResult.source}
                </span>
                {checkResult.configuration && (
                  <span className="text-muted-foreground">
                    ({checkResult.configuration.name})
                  </span>
                )}
              </div>
            )}
          </form>

          {checkError && (
            <p className="text-xs text-destructive mt-2" role="alert">
              {checkError}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Filters */}
      <div className="rounded-lg border border-border bg-card p-3.5 space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-60">
              <Select
                label="Scope Filter"
                value={branchFilter}
                onChange={(e) => {
                  setBranchFilter(e.target.value);
                  setPage(1);
                }}
                options={[
                  { value: "", label: "All Scopes" },
                  { value: "company", label: "Company-Wide Default Only" },
                  ...(canViewBranches
                    ? loadingBranches && branches.length === 0
                      ? [{ value: "__loading__", label: "Loading branches..." }]
                      : branches.map((b) => ({
                          value: b.id,
                          label: b.isActive ? b.name : `${b.name} (Inactive)`,
                        }))
                    : []),
                ]}
              />
            </div>

            <div className="w-40">
              <Select
                label="Status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(
                    e.target.value as "all" | "active" | "inactive",
                  );
                  setPage(1);
                }}
                options={[
                  { value: "all", label: "All Statuses" },
                  { value: "active", label: "Active Only" },
                  { value: "inactive", label: "Inactive Only" },
                ]}
              />
            </div>

            {hasActiveFilters && (
              <Button
                size="sm"
                variant="ghost"
                onClick={handleResetFilters}
                className="gap-1.5 h-9"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Reset
              </Button>
            )}
          </div>
        </div>

        {canViewBranches && isBranchesError && (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center justify-between gap-2 text-xs text-destructive"
          >
            <span className="flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Unable to load branch options:{" "}
              {getErrorMessage(branchesError, "Branch lookup failed.")}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void refetchBranches()}
              disabled={fetchingBranches}
              className="h-7 px-2.5 text-xs gap-1 shrink-0"
            >
              <RefreshCw
                className={`h-3 w-3 ${fetchingBranches ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Retry Branches
            </Button>
          </div>
        )}
      </div>

      {isError ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle
              className="h-5 w-5 text-destructive shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Failed to load weekly off schedules
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {getErrorMessage(
                  error,
                  "Unable to fetch weekly off rules from the server.",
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
          data={configs}
          isLoading={isLoading}
          isUpdating={isFetching && !isLoading}
          totalCount={meta.total}
          pageIndex={Math.max(0, page - 1)}
          pageSize={limit}
          onPageChange={(nextIndex) => setPage(nextIndex + 1)}
          onPageSizeChange={(nextSize) => {
            setLimit(nextSize);
            setPage(1);
          }}
          emptyMessage={
            hasActiveFilters
              ? "No weekly off schedules match the selected filters."
              : "No weekly off configurations found. Create a company-wide default schedule to override the system Sunday fallback."
          }
          skeletonRows={5}
        />
      )}

      <WeeklyOffFormModal
        isOpen={formOpen}
        editingSchedule={editingSchedule}
        branches={branches}
        branchMap={branchMap}
        canViewBranches={canViewBranches}
        isLoadingBranches={loadingBranches}
        isBranchesError={isBranchesError}
        branchesError={branchesError}
        onRetryBranches={() => void refetchBranches()}
        onClose={() => {
          setFormOpen(false);
          setEditingSchedule(null);
        }}
      />

      <WeeklyOffConfirmModal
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
