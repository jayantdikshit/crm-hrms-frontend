"use client";

import * as React from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { OrgSearchInput } from "@/features/hr/shared/components/OrgSearchInput";
import { AsyncEmployeeSelect } from "@/features/hr/shared/components/AsyncEmployeeSelect";
import {
  ORG_LIST_STALE_TIME_MS,
  ORG_LOOKUP_STALE_TIME_MS,
} from "@/features/hr/shared/orgQueryParams";
import {
  ORG_SEARCH_DEBOUNCE_MS,
  normalizeSearchTerm,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  assignEmployeeShift,
  deleteShift,
  invalidateShiftQueries,
  listShifts,
  shiftKeys,
  updateShift,
} from "@/features/hr/attendance/attendanceService";
import {
  filterShifts,
  getActiveAssignableShifts,
  resolveEmployeeShiftAssignment,
  type ShiftFilterMode,
} from "@/features/hr/attendance/shiftUtils";
import {
  ACTIVE_MANAGER_EMPLOYMENT_STATUSES,
  employeeKeys,
  invalidateEmployeeQueries,
  listEmployees,
} from "@/features/hr/employees/employeesService";
import { getAllDepartments } from "@/features/hr/departments/departmentsService";
import { getAllDesignations } from "@/features/hr/designations/designationsService";
import type { ShiftItem } from "@/features/hr/attendance/types";
import type {
  Employee,
  EmployeeLookupItem,
  EmploymentStatus,
} from "@/features/hr/employees/types";
import { ShiftFormModal } from "./ShiftFormModal";
import { ShiftDetailModal } from "./ShiftDetailModal";

export interface ShiftsTabSectionProps {
  canViewShifts?: boolean;
  canEdit: boolean;
  canViewEmployees: boolean;
  canLookupEmployees?: boolean;
  canViewDepartments?: boolean;
  canViewDesignations?: boolean;
}

const ELIGIBLE_SHIFT_STATUSES = new Set<EmploymentStatus>(
  ACTIVE_MANAGER_EMPLOYMENT_STATUSES,
);

const ROSTER_PAGE_SIZE = 10;

function fmtMins(mins?: number): string {
  if (!mins) return "0m";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function ShiftsTabSection({
  canViewShifts = true,
  canEdit,
  canViewEmployees,
  canLookupEmployees = false,
  canViewDepartments = false,
  canViewDesignations = false,
}: ShiftsTabSectionProps) {
  const queryClient = useQueryClient();

  // Phase 1: Shift Master Filters & Search (zero extra requests when switching filters)
  const [shiftFilterMode, setShiftFilterMode] =
    React.useState<ShiftFilterMode>("all");
  const [shiftSearchInput, setShiftSearchInput] = React.useState("");

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingShift, setEditingShift] = React.useState<ShiftItem | null>(
    null,
  );
  const [detailShiftId, setDetailShiftId] = React.useState<string | null>(null);
  const [confirmAction, setConfirmAction] = React.useState<{
    type: "delete" | "toggle";
    shift: ShiftItem;
  } | null>(null);
  const [confirmError, setConfirmError] = React.useState<string | null>(null);

  // Phase 2-5: Employee Shift Assignment Roster (~1,000+ employees via server pagination & debounced search)
  const [empSearchInput, setEmpSearchInput] = React.useState("");
  const [empStatusFilter, setEmpStatusFilter] = React.useState<
    EmploymentStatus | ""
  >("");
  const [empPage, setEmpPage] = React.useState(1);
  const [selectedEmployee, setSelectedEmployee] =
    React.useState<Employee | null>(null);
  const [assignShiftId, setAssignShiftId] = React.useState("");
  const [lookupEmployeeId, setLookupEmployeeId] = React.useState("");
  const [lookupEmployee, setLookupEmployee] =
    React.useState<EmployeeLookupItem | null>(null);
  const [lookupAssignShiftId, setLookupAssignShiftId] = React.useState("");

  const handleEmpSearchSettled = React.useCallback(() => {
    setEmpPage(1);
  }, []);

  const [debouncedEmpSearch, setDebouncedEmpSearchImmediate] =
    useDebouncedValue(empSearchInput, ORG_SEARCH_DEBOUNCE_MS, {
      normalize: normalizeSearchTerm,
      onSettledChange: handleEmpSearchSettled,
    });

  // Single deduplicated shift query shared with parent AttendancePage (`shiftKeys.list()`)
  const {
    data: allShifts = [],
    isLoading: loadingShifts,
    isError: shiftsError,
    error: shiftsErrObj,
    isFetching: fetchingShifts,
    refetch: refetchShifts,
  } = useQuery({
    queryKey: shiftKeys.list(),
    queryFn: ({ signal }) => listShifts(undefined, { signal }),
    enabled: canViewShifts,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  const filteredShifts = React.useMemo(
    () => filterShifts(allShifts, shiftFilterMode, shiftSearchInput),
    [allShifts, shiftFilterMode, shiftSearchInput],
  );

  const shiftById = React.useMemo(() => {
    const map = new Map<string, ShiftItem>();
    for (const s of allShifts) {
      map.set(s.id, s);
    }
    return map;
  }, [allShifts]);

  const defaultShift = React.useMemo(
    () => allShifts.find((s) => s.isDefault && s.isActive) ?? null,
    [allShifts],
  );

  const activeShiftOptions = React.useMemo(
    () => getActiveAssignableShifts(allShifts),
    [allShifts],
  );

  const activeShiftIdSet = React.useMemo(
    () => new Set(activeShiftOptions.map((s) => s.id)),
    [activeShiftOptions],
  );

  const rosterParams = React.useMemo(
    () => ({
      page: empPage,
      limit: ROSTER_PAGE_SIZE,
      search: debouncedEmpSearch || undefined,
      employmentStatus: empStatusFilter || undefined,
    }),
    [empPage, debouncedEmpSearch, empStatusFilter],
  );

  const {
    data: rosterRes,
    isLoading: loadingRoster,
    isError: rosterError,
    error: rosterErrObj,
    isFetching: fetchingRoster,
    isPlaceholderData: rosterPlaceholder,
    refetch: refetchRoster,
  } = useQuery({
    queryKey: employeeKeys.list(rosterParams),
    queryFn: ({ signal }) => listEmployees(rosterParams, { signal }),
    enabled: canViewShifts && canEdit && canViewEmployees,
    staleTime: ORG_LIST_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  });

  const { data: departments = [] } = useQuery({
    queryKey: ["departments-active"],
    queryFn: ({ signal }) => getAllDepartments(false, { signal }),
    enabled:
      canViewShifts && canEdit && canViewEmployees && canViewDepartments,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });

  const { data: designations = [] } = useQuery({
    queryKey: ["designations-active"],
    queryFn: ({ signal }) => getAllDesignations(false, { signal }),
    enabled:
      canViewShifts && canEdit && canViewEmployees && canViewDesignations,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });

  const departmentMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const d of departments) {
      map.set(d.id, d.name);
    }
    return map;
  }, [departments]);

  const designationMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const d of designations) {
      map.set(d.id, d.name);
    }
    return map;
  }, [designations]);

  const rosterEmployees = React.useMemo(
    () => rosterRes?.data ?? [],
    [rosterRes?.data],
  );
  const rosterMeta = rosterRes?.meta ?? {
    total: 0,
    page: empPage,
    limit: ROSTER_PAGE_SIZE,
    totalPages: 0,
  };

  React.useEffect(() => {
    if (
      !rosterPlaceholder &&
      !fetchingRoster &&
      rosterRes &&
      rosterRes.meta.totalPages > 0 &&
      empPage > rosterRes.meta.totalPages
    ) {
      setEmpPage(rosterRes.meta.totalPages);
    }
  }, [rosterPlaceholder, fetchingRoster, rosterRes, empPage]);

  // Keep selectedEmployee synchronized after invalidation/refetch
  React.useEffect(() => {
    if (!selectedEmployee) return;
    const updated = rosterEmployees.find((e) => e.id === selectedEmployee.id);
    if (updated && updated.shiftId !== selectedEmployee.shiftId) {
      setSelectedEmployee(updated);
      setAssignShiftId(
        updated.shiftId && activeShiftIdSet.has(updated.shiftId)
          ? updated.shiftId
          : "",
      );
    }
  }, [rosterEmployees, selectedEmployee, activeShiftIdSet]);

  const confirmMutation = useMutation({
    mutationFn: async (action: {
      type: "delete" | "toggle";
      shift: ShiftItem;
    }) => {
      if (action.type === "delete") {
        await deleteShift(action.shift.id);
        return { type: "delete" as const, shift: action.shift };
      }
      const nextActive = !action.shift.isActive;
      const updated = await updateShift(action.shift.id, {
        isActive: nextActive,
      });
      return { type: "toggle" as const, shift: updated };
    },
    onSuccess: async (result) => {
      toast.success(
        result.type === "delete"
          ? `Shift "${result.shift.name}" deleted`
          : result.shift.isActive
            ? `Shift "${result.shift.name}" activated`
            : `Shift "${result.shift.name}" deactivated`,
      );
      setConfirmError(null);
      setConfirmAction(null);
      await invalidateShiftQueries(queryClient);
    },
    onError: (err: unknown) => {
      const msg = getErrorMessage(err, "Unable to complete shift action.");
      setConfirmError(msg);
    },
  });

  const assignMutation = useMutation({
    mutationFn: async (input: {
      employeeId: string;
      shiftId: string | null;
    }) => assignEmployeeShift(input.employeeId, input.shiftId),
    onSuccess: async (_res, vars) => {
      toast.success(
        vars.shiftId
          ? "Shift assigned to employee"
          : defaultShift
            ? `Reverted employee to organization default (${defaultShift.code})`
            : "Shift unassigned from employee",
      );
      if (selectedEmployee && selectedEmployee.id === vars.employeeId) {
        setSelectedEmployee({ ...selectedEmployee, shiftId: vars.shiftId });
      }
      await Promise.all([
        invalidateEmployeeQueries(queryClient),
        invalidateShiftQueries(queryClient),
      ]);
    },
    onError: (err: unknown) => {
      toast.error("Shift assignment failed", {
        description: getErrorMessage(err),
      });
    },
  });

  const handleSelectEmployee = (emp: Employee) => {
    setSelectedEmployee(emp);
    setAssignShiftId(
      emp.shiftId && activeShiftIdSet.has(emp.shiftId) ? emp.shiftId : "",
    );
  };

  const handleClearSelection = () => {
    setSelectedEmployee(null);
    setAssignShiftId("");
  };

  const selectedIsEligible = Boolean(
    selectedEmployee &&
      ELIGIBLE_SHIFT_STATUSES.has(selectedEmployee.employmentStatus),
  );
  const targetShiftIdOrNull = assignShiftId ? assignShiftId : null;
  const isUnchangedAssignment = Boolean(
    selectedEmployee &&
      (selectedEmployee.shiftId ?? null) === targetShiftIdOrNull,
  );
  const canSubmitAssignment = Boolean(
    selectedEmployee &&
      selectedIsEligible &&
      !assignMutation.isPending &&
      !isUnchangedAssignment &&
      (!assignShiftId || activeShiftIdSet.has(assignShiftId)),
  );

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployee || assignMutation.isPending) return;
    if (!ELIGIBLE_SHIFT_STATUSES.has(selectedEmployee.employmentStatus)) {
      toast.error("Employee not eligible", {
        description: `Cannot assign shift while status is '${selectedEmployee.employmentStatus}'.`,
      });
      return;
    }
    if (assignShiftId && !activeShiftIdSet.has(assignShiftId)) {
      toast.error("Invalid shift selection", {
        description: "Inactive or unavailable shifts cannot be assigned.",
      });
      return;
    }
    if ((selectedEmployee.shiftId ?? null) === targetShiftIdOrNull) {
      toast.info("Employee already has this shift configuration.");
      return;
    }
    assignMutation.mutate({
      employeeId: selectedEmployee.id,
      shiftId: targetShiftIdOrNull,
    });
  };

  const renderAssignedShiftLabel = (emp: Employee) => {
    if (loadingShifts && !allShifts.length) {
      return <span className="text-muted-foreground">Loading shift...</span>;
    }
    if (shiftsError && !allShifts.length) {
      return (
        <span className="text-destructive">
          {emp.shiftId ? emp.shiftId : "Shift lookup failed"}
        </span>
      );
    }

    const resolution = resolveEmployeeShiftAssignment(
      emp.shiftId,
      shiftById,
      defaultShift,
    );

    if (resolution.kind === "assigned" && resolution.shift) {
      return (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-foreground">
            {resolution.shift.name}
          </span>
          <Badge variant="outline" className="font-mono text-[10px]">
            {resolution.shift.code}
          </Badge>
        </span>
      );
    }

    if (resolution.kind === "assigned_inactive" && resolution.shift) {
      return (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-foreground">
            {resolution.shift.name}
          </span>
          <Badge variant="warning" className="text-[10px]">
            Inactive
          </Badge>
          <span className="text-[10px] text-muted-foreground">
            {resolution.fallbackDefault
              ? `(falls back to ${resolution.fallbackDefault.code})`
              : "(no org default)"}
          </span>
        </span>
      );
    }

    if (resolution.kind === "assigned_missing") {
      return (
        <Badge variant="warning" className="font-mono text-[10px]">
          Unknown Shift ({emp.shiftId})
        </Badge>
      );
    }

    if (resolution.kind === "org_default" && resolution.shift) {
      return (
        <span className="inline-flex flex-wrap items-center gap-1.5 text-muted-foreground">
          <span>Org Default:</span>
          <span className="font-medium text-foreground">
            {resolution.shift.name}
          </span>
          <Badge variant="info" className="font-mono text-[10px]">
            {resolution.shift.code}
          </Badge>
        </span>
      );
    }

    return (
      <Badge variant="destructive" className="text-[10px]">
        No shift / No default configured
      </Badge>
    );
  };

  const hasShiftFilters =
    shiftFilterMode !== "all" || shiftSearchInput.trim().length > 0;

  if (!canViewShifts) {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* 1. Shift Master Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2 min-w-[260px]">
          {canEdit && (
            <Button
              size="sm"
              onClick={() => {
                setEditingShift(null);
                setFormOpen(true);
              }}
              className="gap-1.5 shrink-0"
            >
              <Plus className="h-4 w-4" /> New Shift
            </Button>
          )}
          <OrgSearchInput
            value={shiftSearchInput}
            onChange={setShiftSearchInput}
            onClear={() => setShiftSearchInput("")}
            placeholder="Search shift by name or code..."
            ariaLabel="Search shifts by name or code"
            className="w-full sm:w-64"
          />
          <div className="w-40 shrink-0">
            <Select
              aria-label="Filter shifts by status or default"
              value={shiftFilterMode}
              onChange={(e) =>
                setShiftFilterMode(e.target.value as ShiftFilterMode)
              }
              className="h-9 text-xs"
            >
              <option value="all">All Shifts</option>
              <option value="active">Active Shifts</option>
              <option value="inactive">Inactive Shifts</option>
              <option value="default">Default Shift</option>
            </Select>
          </div>
          {hasShiftFilters && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setShiftFilterMode("all");
                setShiftSearchInput("");
              }}
              className="h-9 text-xs text-muted-foreground shrink-0"
            >
              Reset
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!loadingShifts && !shiftsError && (
            <Badge variant="secondary" className="text-[11px]">
              {filteredShifts.length} of {allShifts.length} shifts
            </Badge>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => refetchShifts()}
            disabled={fetchingShifts}
            className="gap-1.5 text-xs"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${fetchingShifts ? "animate-spin" : ""}`}
            />
            Refresh Shifts
          </Button>
        </div>
      </div>

      {/* 2. Shift Cards List */}
      {loadingShifts ? (
        <Card className="p-8 border-border flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading organization shifts...
        </Card>
      ) : shiftsError ? (
        <Card className="p-5 border-destructive/30 bg-destructive/5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="flex items-center gap-2 text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {getErrorMessage(
              shiftsErrObj,
              "Unable to load shifts configuration.",
            )}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => refetchShifts()}
            disabled={fetchingShifts}
            className="h-8 text-xs gap-1"
          >
            <RefreshCw
              className={`h-3 w-3 ${fetchingShifts ? "animate-spin" : ""}`}
            />
            Retry
          </Button>
        </Card>
      ) : filteredShifts.length === 0 ? (
        <Card className="p-8 border-border text-center text-xs text-muted-foreground">
          {allShifts.length === 0
            ? "No shifts configured yet. Create a shift to define working hours and attendance thresholds."
            : "No shifts match the selected filter or search query."}
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredShifts.map((s) => (
            <Card key={s.id} className="p-4 border-border space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-sm flex flex-wrap items-center gap-1.5">
                    <span className="truncate">{s.name}</span>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {s.code}
                    </Badge>
                    {s.isDefault && (
                      <Badge variant="info" className="text-[10px]">
                        Default
                      </Badge>
                    )}
                    <Badge
                      variant={s.isActive ? "success" : "secondary"}
                      className="text-[10px]"
                    >
                      {s.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 font-mono">
                    {s.startTime} &rarr; {s.endTime}{" "}
                    {s.isOvernight ? "(Overnight)" : ""}
                  </p>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2"
                    title="View shift details"
                    aria-label={`View shift ${s.name}`}
                    onClick={() => setDetailShiftId(s.id)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </Button>
                  {canEdit && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2"
                        title="Edit shift"
                        aria-label={`Edit shift ${s.name}`}
                        onClick={() => {
                          setEditingShift(s);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className={`h-7 px-2 ${s.isActive ? "text-amber-600" : "text-emerald-600"}`}
                        title={s.isActive ? "Deactivate shift" : "Activate shift"}
                        aria-label={
                          s.isActive
                            ? `Deactivate shift ${s.name}`
                            : `Activate shift ${s.name}`
                        }
                        onClick={() => {
                          setConfirmError(null);
                          setConfirmAction({ type: "toggle", shift: s });
                        }}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-rose-600"
                        title="Delete shift"
                        aria-label={`Delete shift ${s.name}`}
                        onClick={() => {
                          setConfirmError(null);
                          setConfirmAction({ type: "delete", shift: s });
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              </div>

              <div className="text-[11px] text-muted-foreground grid grid-cols-2 gap-1 pt-2 border-t border-border/50">
                <span>Grace: {s.gracePeriodMinutes}m</span>
                <span>Break: {s.breakDurationMinutes}m</span>
                <span>Full Day: {fmtMins(s.minWorkMinutesForFullDay)}</span>
                <span>Half Day: {fmtMins(s.minWorkMinutesForHalfDay)}</span>
                <span>Overtime: {fmtMins(s.overtimeThresholdMinutes)}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* 3. Employee Shift Assignment Roster (1,000+ employee scale) */}
      {canEdit && canViewEmployees && (
        <Card className="p-4 border-border space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-1.5">
                <UserCheck className="h-4 w-4 text-indigo-600" />
                Employee Shift Assignment
              </h2>
              <p className="text-xs text-muted-foreground">
                Search employees, inspect their department, designation, and
                current shift, and assign or revert to the organization default.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {fetchingRoster && !loadingRoster && (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin text-muted-foreground"
                  aria-label="Refreshing employees"
                />
              )}
              <Badge variant="secondary" className="text-[11px] w-fit">
                {rosterMeta.total.toLocaleString()} matching staff
              </Badge>
            </div>
          </div>

          {/* Search + Employment Status Filter */}
          <div className="flex flex-wrap items-center gap-2.5">
            <OrgSearchInput
              value={empSearchInput}
              onChange={setEmpSearchInput}
              onClear={() => {
                setEmpSearchInput("");
                setDebouncedEmpSearchImmediate("");
                setEmpPage(1);
              }}
              placeholder="Search employee by name, code, or email..."
              ariaLabel="Search employees for shift assignment"
              className="flex-1 min-w-[220px]"
            />
            <div className="w-44 shrink-0">
              <Select
                aria-label="Filter employees by employment status"
                value={empStatusFilter}
                onChange={(e) => {
                  setEmpStatusFilter(e.target.value as EmploymentStatus | "");
                  setEmpPage(1);
                }}
                className="h-9 text-xs"
              >
                <option value="">All Statuses</option>
                <option value="active">Active</option>
                <option value="probation">Probation</option>
                <option value="notice_period">Notice Period</option>
                <option value="pending_approval">Pending Approval</option>
                <option value="resigned">Resigned</option>
                <option value="terminated">Terminated</option>
              </Select>
            </div>
          </div>

          {/* Selected Employee Assignment Form */}
          <form
            onSubmit={handleAssignSubmit}
            className="p-3 rounded-lg border border-border bg-muted/20 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
          >
            <div className="text-xs space-y-1">
              {selectedEmployee ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span>
                      Selected:{" "}
                      <strong>
                        {selectedEmployee.firstName}{" "}
                        {selectedEmployee.lastName}
                      </strong>{" "}
                      <span className="font-mono text-muted-foreground">
                        ({selectedEmployee.employeeCode})
                      </span>
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={handleClearSelection}
                      className="h-6 px-1.5 text-[11px] text-muted-foreground gap-1"
                    >
                      <X className="h-3 w-3" /> Clear
                    </Button>
                  </div>
                  <div className="text-[11px] text-muted-foreground flex flex-wrap items-center gap-2">
                    {departmentMap.get(selectedEmployee.departmentId) && (
                      <span>
                        Dept: {departmentMap.get(selectedEmployee.departmentId)}
                      </span>
                    )}
                    {designationMap.get(selectedEmployee.designationId) && (
                      <span>
                        Role:{" "}
                        {designationMap.get(selectedEmployee.designationId)}
                      </span>
                    )}
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span>Current shift:</span>
                      {renderAssignedShiftLabel(selectedEmployee)}
                    </span>
                  </div>
                  {!selectedIsEligible && (
                    <p className="text-[11px] text-destructive font-medium">
                      Employees with status &apos;
                      {selectedEmployee.employmentStatus.replace("_", " ")}
                      &apos; cannot be assigned shifts.
                    </p>
                  )}
                  {selectedIsEligible && isUnchangedAssignment && (
                    <p className="text-[11px] text-muted-foreground">
                      Current assignment already matches the selected option.
                    </p>
                  )}
                </>
              ) : (
                <span className="text-muted-foreground">
                  Select an employee from the roster below to assign or unassign
                  their shift.
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select shift to assign"
                value={assignShiftId}
                disabled={
                  !selectedEmployee ||
                  assignMutation.isPending ||
                  !selectedIsEligible ||
                  loadingShifts ||
                  shiftsError
                }
                onChange={(e) => setAssignShiftId(e.target.value)}
                className="h-8 px-2.5 rounded-md border border-input bg-background text-xs min-w-[240px]"
              >
                <option value="">
                  {loadingShifts
                    ? "Loading shifts..."
                    : shiftsError
                      ? "Unable to load shifts"
                      : defaultShift
                        ? `Unassign (Use Default Shift: ${defaultShift.code})`
                        : "Unassign (No Default Shift Configured)"}
                </option>
                {activeShiftOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code}: {s.startTime}–{s.endTime})
                    {s.isDefault ? " [Default]" : ""}
                  </option>
                ))}
              </select>
              <Button
                type="submit"
                size="sm"
                className="h-8 text-xs"
                disabled={!canSubmitAssignment}
              >
                {assignMutation.isPending
                  ? "Saving..."
                  : assignShiftId
                    ? "Assign Shift"
                    : "Unassign Shift"}
              </Button>
            </div>
          </form>

          {/* Employee Roster Table */}
          {rosterError ? (
            <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 flex items-center justify-between text-xs text-destructive">
              <span>
                {getErrorMessage(
                  rosterErrObj,
                  "Unable to load employee roster.",
                )}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => refetchRoster()}
                className="h-7 text-xs"
              >
                Retry
              </Button>
            </div>
          ) : (
            <div className="rounded-md border border-border overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase">
                  <tr>
                    <th className="py-2 px-3 text-left">Employee</th>
                    <th className="py-2 px-3 text-left">
                      Dept &amp; Designation
                    </th>
                    <th className="py-2 px-3 text-left">Status</th>
                    <th className="py-2 px-3 text-left">Assigned Shift</th>
                    <th className="py-2 px-3 text-right">Select</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {loadingRoster ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 text-center text-muted-foreground"
                      >
                        <Loader2 className="h-4 w-4 animate-spin inline mr-1.5" />
                        Loading employees...
                      </td>
                    </tr>
                  ) : rosterEmployees.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 text-center text-muted-foreground"
                      >
                        No employees match your current search criteria.
                      </td>
                    </tr>
                  ) : (
                    rosterEmployees.map((emp) => {
                      const isSelected = selectedEmployee?.id === emp.id;
                      const isEligible = ELIGIBLE_SHIFT_STATUSES.has(
                        emp.employmentStatus,
                      );
                      const deptName = departmentMap.get(emp.departmentId);
                      const desigName = designationMap.get(emp.designationId);
                      return (
                        <tr
                          key={emp.id}
                          onClick={() => handleSelectEmployee(emp)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-indigo-50/70 dark:bg-indigo-950/30"
                              : "hover:bg-muted/20"
                          }`}
                        >
                          <td className="py-2 px-3">
                            <div className="font-semibold">
                              {emp.firstName} {emp.lastName}
                            </div>
                            <div className="text-[11px] text-muted-foreground font-mono">
                              {emp.employeeCode} · {emp.workEmail}
                            </div>
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-medium text-foreground">
                              {deptName || "—"}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {desigName || "—"}
                            </div>
                          </td>
                          <td className="py-2 px-3">
                            <div className="flex items-center gap-1.5">
                              <Badge
                                variant={
                                  isEligible ? "success" : "destructive"
                                }
                                className="text-[10px] capitalize"
                              >
                                {emp.employmentStatus.replace("_", " ")}
                              </Badge>
                              {!isEligible && (
                                <span className="text-[10px] text-muted-foreground">
                                  Ineligible
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-3">
                            {renderAssignedShiftLabel(emp)}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant={isSelected ? "default" : "outline"}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectEmployee(emp);
                              }}
                              className="h-7 px-2.5 text-xs"
                            >
                              {isSelected ? "Selected" : "Select"}
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination Footer */}
          {rosterMeta.totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Page {rosterMeta.page} of {rosterMeta.totalPages} (
                {rosterMeta.total.toLocaleString()} employees)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={empPage <= 1 || fetchingRoster}
                  onClick={() => setEmpPage((p) => Math.max(1, p - 1))}
                  className="h-7 px-2 text-xs gap-1"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={
                    empPage >= rosterMeta.totalPages || fetchingRoster
                  }
                  onClick={() =>
                    setEmpPage((p) => Math.min(rosterMeta.totalPages, p + 1))
                  }
                  className="h-7 px-2 text-xs gap-1"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* 3b. Quick Employee Shift Assignment via Attendance Lookup (for attendance.edit without employees.view) */}
      {canEdit && !canViewEmployees && canLookupEmployees && (
        <Card className="p-4 border-border space-y-4">
          <div>
            <h2 className="text-sm font-bold flex items-center gap-1.5">
              <UserCheck className="h-4 w-4 text-indigo-600" />
              Employee Shift Assignment
            </h2>
            <p className="text-xs text-muted-foreground">
              Search eligible staff via attendance lookup to assign or unassign
              their shift. Full roster details require employee directory view
              permission.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!lookupEmployeeId || assignMutation.isPending) return;
              if (
                lookupEmployee &&
                !ELIGIBLE_SHIFT_STATUSES.has(lookupEmployee.employmentStatus)
              ) {
                toast.error("Employee not eligible", {
                  description: `Cannot assign shift while status is '${lookupEmployee.employmentStatus}'.`,
                });
                return;
              }
              if (
                lookupAssignShiftId &&
                !activeShiftIdSet.has(lookupAssignShiftId)
              ) {
                toast.error("Invalid shift selection", {
                  description:
                    "Inactive or unavailable shifts cannot be assigned.",
                });
                return;
              }
              assignMutation.mutate({
                employeeId: lookupEmployeeId,
                shiftId: lookupAssignShiftId ? lookupAssignShiftId : null,
              });
            }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end"
          >
            <div className="lg:col-span-5">
              <AsyncEmployeeSelect
                label="Employee"
                value={lookupEmployeeId}
                onChange={(id, emp) => {
                  setLookupEmployeeId(id);
                  setLookupEmployee(emp ?? null);
                  setLookupAssignShiftId("");
                }}
                purpose="attendance"
                canResolveById={false}
                employmentStatuses={[...ACTIVE_MANAGER_EMPLOYMENT_STATUSES]}
                placeholder="Search employee by name or code..."
              />
            </div>
            <div className="lg:col-span-5">
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Shift Assignment
              </label>
              <select
                aria-label="Select shift to assign via lookup"
                value={lookupAssignShiftId}
                disabled={
                  !lookupEmployeeId ||
                  assignMutation.isPending ||
                  loadingShifts ||
                  shiftsError
                }
                onChange={(e) => setLookupAssignShiftId(e.target.value)}
                className="h-9 px-2.5 rounded-md border border-input bg-background text-xs w-full"
              >
                <option value="">
                  {loadingShifts
                    ? "Loading shifts..."
                    : shiftsError
                      ? "Unable to load shifts"
                      : defaultShift
                        ? `Unassign (Use Default Shift: ${defaultShift.code})`
                        : "Unassign (No Default Shift Configured)"}
                </option>
                {activeShiftOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code}: {s.startTime}–{s.endTime})
                    {s.isDefault ? " [Default]" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2 flex justify-end">
              <Button
                type="submit"
                size="sm"
                className="h-9 w-full text-xs"
                disabled={
                  !lookupEmployeeId ||
                  assignMutation.isPending ||
                  loadingShifts ||
                  shiftsError ||
                  Boolean(
                    lookupEmployee &&
                      !ELIGIBLE_SHIFT_STATUSES.has(
                        lookupEmployee.employmentStatus,
                      ),
                  ) ||
                  Boolean(
                    lookupAssignShiftId &&
                      !activeShiftIdSet.has(lookupAssignShiftId),
                  )
                }
              >
                {assignMutation.isPending
                  ? "Saving..."
                  : lookupAssignShiftId
                    ? "Assign Shift"
                    : "Unassign Shift"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Create / Edit Modal */}
      <ShiftFormModal
        isOpen={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingShift(null);
        }}
        editingShift={editingShift}
        availableShifts={allShifts}
      />

      {/* Detail Inspector Modal (GET /attendance/shifts/:id) */}
      <ShiftDetailModal
        shiftId={detailShiftId}
        onClose={() => setDetailShiftId(null)}
      />

      {/* Activate / Deactivate / Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(confirmAction)}
        onClose={() => {
          if (confirmMutation.isPending) return;
          setConfirmAction(null);
          setConfirmError(null);
        }}
        disableClose={confirmMutation.isPending}
        title={
          confirmAction?.type === "delete"
            ? `Delete Shift · ${confirmAction.shift.code}`
            : confirmAction?.shift.isActive
              ? `Deactivate Shift · ${confirmAction.shift.code}`
              : `Activate Shift · ${confirmAction?.shift.code ?? ""}`
        }
        description={
          confirmAction?.type === "delete"
            ? "Soft-deleted shifts are removed from shift lists. Shifts set as default or assigned to active employees cannot be deleted."
            : confirmAction?.shift.isActive
              ? "Inactive shifts cannot be assigned to employees. Shifts set as default or assigned to active employees cannot be deactivated."
              : "Activating this shift makes it available for employee shift assignments."
        }
        className="max-w-md"
      >
        {confirmAction && (
          <div className="space-y-4 text-xs">
            <p className="text-foreground">
              Are you sure you want to{" "}
              <strong>
                {confirmAction.type === "delete"
                  ? "soft-delete"
                  : confirmAction.shift.isActive
                    ? "deactivate"
                    : "activate"}
              </strong>{" "}
              shift <strong>{confirmAction.shift.name}</strong> (
              <span className="font-mono">{confirmAction.shift.code}</span>)?
            </p>

            {confirmError && (
              <div
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive flex items-start gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{confirmError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={confirmMutation.isPending}
                onClick={() => {
                  setConfirmAction(null);
                  setConfirmError(null);
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                variant={
                  confirmAction.type === "delete" ? "destructive" : "default"
                }
                disabled={confirmMutation.isPending}
                onClick={() => confirmMutation.mutate(confirmAction)}
              >
                {confirmMutation.isPending
                  ? "Processing..."
                  : confirmAction.type === "delete"
                    ? "Delete Shift"
                    : confirmAction.shift.isActive
                      ? "Deactivate Shift"
                      : "Activate Shift"}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
