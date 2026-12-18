"use client";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { DataTable } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/error/apiError";
import { ORG_LIST_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import {
  deleteLeaveType,
  invalidateLeaveTypeQueries,
  leaveTypeKeys,
  listLeaveTypes,
  toggleLeaveTypeStatus,
} from "@/features/hr/leaves/leavesService";
import type { LeaveTypeItem } from "@/features/hr/leaves/types";
import { EMPLOYMENT_STATUS_LABELS } from "@/schemas/leave-type.schema";
import { LeaveTypeFormModal } from "./LeaveTypeFormModal";
import {
  LeaveTypeConfirmModal,
  type LeaveTypeActionIntent,
} from "./LeaveTypeConfirmModal";

export interface LeaveTypesTabSectionProps {
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export function LeaveTypesTabSection({
  canCreate,
  canEdit,
  canDelete,
}: LeaveTypesTabSectionProps) {
  const queryClient = useQueryClient();

  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(10);
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "active" | "inactive"
  >("all");
  const [paidFilter, setPaidFilter] = React.useState<"all" | "paid" | "unpaid">(
    "all",
  );

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingType, setEditingType] = React.useState<LeaveTypeItem | null>(
    null,
  );
  const [confirmIntent, setConfirmIntent] =
    React.useState<LeaveTypeActionIntent | null>(null);
  const [confirmError, setConfirmError] = React.useState<string | null>(null);

  const queryParams = React.useMemo(
    () => ({
      page,
      limit,
      ...(statusFilter === "all"
        ? {}
        : { isActive: statusFilter === "active" }),
      ...(paidFilter === "all" ? {} : { isPaid: paidFilter === "paid" }),
    }),
    [page, limit, statusFilter, paidFilter],
  );

  const {
    data: response,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: leaveTypeKeys.list(queryParams),
    queryFn: ({ signal }) => listLeaveTypes(queryParams, { signal }),
    placeholderData: keepPreviousData,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  const actionMutation = useMutation({
    mutationFn: async (intent: LeaveTypeActionIntent) => {
      if (intent.type === "delete") {
        await deleteLeaveType(intent.leaveType.id);
        return intent;
      }
      await toggleLeaveTypeStatus(
        intent.leaveType.id,
        intent.type === "activate",
      );
      return intent;
    },
    onSuccess: async (intent) => {
      if (intent.type === "delete" && leaveTypes.length <= 1 && page > 1) {
        setPage((prev) => Math.max(1, prev - 1));
      }
      await invalidateLeaveTypeQueries(queryClient, intent.leaveType.id);
      if (intent.type === "delete") {
        toast.success(`Deleted leave type "${intent.leaveType.name}"`);
      } else if (intent.type === "activate") {
        toast.success(`Activated leave type "${intent.leaveType.name}"`);
      } else {
        toast.success(`Deactivated leave type "${intent.leaveType.name}"`);
      }
      setConfirmError(null);
      setConfirmIntent(null);
    },
    onError: (err: unknown) => {
      const msg = getErrorMessage(
        err,
        "Could not update leave type configuration.",
      );
      setConfirmError(msg);
      toast.error("Action failed", {
        description: msg,
      });
    },
  });

  const leaveTypes = response?.data || [];
  const meta = response?.meta || {
    total: leaveTypes.length,
    page,
    limit,
    totalPages: 1,
  };

  const hasActiveFilters = statusFilter !== "all" || paidFilter !== "all";

  const handleResetFilters = () => {
    setStatusFilter("all");
    setPaidFilter("all");
    setPage(1);
  };

  const openCreateModal = () => {
    setEditingType(null);
    setFormOpen(true);
  };

  const openEditModal = (lt: LeaveTypeItem) => {
    setEditingType(lt);
    setFormOpen(true);
  };

  const columns = React.useMemo<ColumnDef<LeaveTypeItem>[]>(
    () => [
      {
        id: "name",
        header: "Leave Policy",
        enableSorting: false,
        cell: ({ row }) => {
          const lt = row.original;
          return (
            <div className="min-w-[200px] space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-foreground">{lt.name}</span>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {lt.code}
                </Badge>
              </div>
              {lt.description && (
                <p className="text-xs text-muted-foreground line-clamp-2">
                  {lt.description}
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: "allocation",
        header: "Allocation & Pay",
        enableSorting: false,
        cell: ({ row }) => {
          const lt = row.original;
          return (
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                <span className="font-medium text-foreground tabular-nums">
                  {lt.annualAllocation}d / yr
                </span>
                <Badge
                  variant={lt.isPaid ? "info" : "secondary"}
                  className="text-[10px]"
                >
                  {lt.isPaid ? "Paid" : "Unpaid"}
                </Badge>
              </div>
              <div className="text-xs text-muted-foreground">
                {lt.maxConsecutiveDays !== null &&
                lt.maxConsecutiveDays !== undefined
                  ? `Max ${lt.maxConsecutiveDays} consecutive days`
                  : "No consecutive day cap"}
              </div>
            </div>
          );
        },
      },
      {
        id: "rules",
        header: "Rules & Carry Forward",
        enableSorting: false,
        cell: ({ row }) => {
          const lt = row.original;
          return (
            <div className="flex flex-wrap gap-1 max-w-[260px]">
              <Badge variant="outline" className="text-[10px]">
                Half Day: {lt.allowHalfDay ? "Yes" : "No"}
              </Badge>
              <Badge variant="outline" className="text-[10px]">
                Carry Fwd:{" "}
                {lt.isCarryForwardEnabled
                  ? lt.maxCarryForwardDays > 0
                    ? `${lt.maxCarryForwardDays}d`
                    : "Unlimited"
                  : "Off"}
              </Badge>
              {lt.allowNegativeBalance && (
                <Badge variant="secondary" className="text-[10px]">
                  Negative Allowed
                </Badge>
              )}
              {lt.allowDuringNoticePeriod && (
                <Badge variant="secondary" className="text-[10px]">
                  Notice Period
                </Badge>
              )}
              {lt.requiresAttachment && (
                <Badge variant="warning" className="text-[10px]">
                  Attachment Req
                </Badge>
              )}
              {lt.deductWeekends && (
                <Badge variant="outline" className="text-[10px]">
                  Deduct Weekends
                </Badge>
              )}
              {lt.deductHolidays && (
                <Badge variant="outline" className="text-[10px]">
                  Deduct Holidays
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: "eligibility",
        header: "Eligible Statuses",
        enableSorting: false,
        cell: ({ row }) => {
          const statuses = row.original.applicableEmploymentStatuses || [];
          if (statuses.length === 0) {
            return (
              <span className="text-xs text-muted-foreground">None specified</span>
            );
          }
          return (
            <div className="flex flex-wrap gap-1 max-w-[180px]">
              {statuses.map((st) => (
                <Badge key={st} variant="secondary" className="text-[10px]">
                  {EMPLOYMENT_STATUS_LABELS[
                    st as keyof typeof EMPLOYMENT_STATUS_LABELS
                  ] ?? st}
                </Badge>
              ))}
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
              cell: ({ row }: { row: { original: LeaveTypeItem } }) => {
                const lt = row.original;
                return (
                  <div className="flex items-center justify-end gap-1">
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2"
                        title={
                          lt.isActive
                            ? "Deactivate leave type"
                            : "Activate leave type"
                        }
                        onClick={() => {
                          setConfirmError(null);
                          setConfirmIntent({
                            type: lt.isActive ? "deactivate" : "activate",
                            leaveType: lt,
                          });
                        }}
                      >
                        {lt.isActive ? (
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
                        title="Edit leave type"
                        onClick={() => openEditModal(lt)}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-rose-600 hover:text-rose-700"
                        title="Delete leave type"
                        onClick={() => {
                          setConfirmError(null);
                          setConfirmIntent({ type: "delete", leaveType: lt });
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                );
              },
            } satisfies ColumnDef<LeaveTypeItem>,
          ]
        : []),
    ],
    [canEdit, canDelete],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 rounded-lg border border-border bg-card p-3.5">
        <div className="flex flex-wrap items-end gap-3">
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
          <div className="w-40">
            <Select
              label="Pay Category"
              value={paidFilter}
              onChange={(e) => {
                setPaidFilter(e.target.value as "all" | "paid" | "unpaid");
                setPage(1);
              }}
              options={[
                { value: "all", label: "All Pay Types" },
                { value: "paid", label: "Paid Only" },
                { value: "unpaid", label: "Unpaid Only" },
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

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-1.5 h-9"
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
              onClick={openCreateModal}
              className="gap-1.5 h-9"
            >
              <Plus className="h-4 w-4" aria-hidden="true" /> Create Leave Type
            </Button>
          )}
        </div>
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
                Failed to load leave types
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {getErrorMessage(
                  error,
                  "Unable to fetch leave policy definitions from the server.",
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
          data={leaveTypes}
          getRowId={(row) => row.id}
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
              ? "No leave types match the selected filters."
              : "No leave types configured yet."
          }
          skeletonRows={5}
        />
      )}

      <LeaveTypeFormModal
        isOpen={formOpen}
        editingType={editingType}
        onClose={() => {
          setFormOpen(false);
          setEditingType(null);
        }}
      />

      <LeaveTypeConfirmModal
        intent={confirmIntent}
        isPending={actionMutation.isPending}
        errorMsg={confirmError}
        canDeactivate={canEdit}
        onSwitchToDeactivate={(lt) => {
          setConfirmError(null);
          setConfirmIntent({ type: "deactivate", leaveType: lt });
        }}
        onClose={() => {
          if (!actionMutation.isPending) {
            setConfirmError(null);
            setConfirmIntent(null);
          }
        }}
        onConfirm={(intent) => {
          setConfirmError(null);
          actionMutation.mutate(intent);
        }}
      />
    </div>
  );
}
