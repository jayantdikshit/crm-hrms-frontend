"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import {
  AlertCircle,
  Calendar,
  History,
  Info,
  Loader2,
  RefreshCw,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { DataTable } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { AsyncEmployeeSelect } from "@/features/hr/shared/components/AsyncEmployeeSelect";
import { invalidateEmployeeSalaryQueries } from "@/features/hr/employees/employeesService";
import type { EmployeeLookupItem } from "@/features/hr/employees/types";
import {
  useActiveSalaryStructuresLookupQuery,
  useEmployeeCurrentSalaryQuery,
  useEmployeeMetadataForSalaryQuery,
  useEmployeeSalaryHistoryQuery,
} from "@/features/hr/salary/hooks/useSalaryQueries";
import { usePayrollPeriodsQuery } from "@/features/hr/payroll/hooks/usePayrollPeriodQueries";
import { analyzePayrollPeriodsForAssignment } from "@/schemas/payrollPeriod.schema";
import { assignEmployeeSalary } from "@/features/hr/salary/salaryService";
import {
  formatSalaryJoiningDateDisplay,
  getInitialAssignEffectiveFrom,
  mapAssignSalaryError,
  toIsoCalendarDate,
  validateSalaryAssignmentEffectiveFrom,
} from "@/features/hr/salary/salaryAssignmentValidation";
import type {
  EmployeeSalaryHistoryItem,
  EmployeeSalarySortField,
} from "@/features/hr/salary/types";
import {
  AssignSalaryFormSchema,
  AssignSalaryPayloadSchema,
  type AssignSalaryFormValues,
} from "@/schemas/salary.schema";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  componentTypeBadgeVariant,
  formatComponentTypeLabel,
  formatSalaryAmount,
  formatStructureCalcRule,
} from "@/features/hr/salary/utils/salaryFormatters";
import { HrEmployeePayrollHistoryModal } from "@/features/hr/payroll/components/HrEmployeePayrollHistoryModal";

export interface EmployeeSalaryAssignmentsTabProps {
  initialEmployeeId?: string;
  canViewSalary: boolean;
  canAssignSalary: boolean;
  canViewEmployees: boolean;
  canLookupPayrollEmployees: boolean;
  canViewPayrollPeriods?: boolean;
  canViewPayrollHistory?: boolean;
  canExportPayslips?: boolean;
}

const ACTIVE_ELIGIBLE_EMPLOYMENT_STATUSES = new Set<string>([
  "active",
  "probation",
  "notice_period",
]);

function getRecommendedCycleDefaultDate(
  joiningDate?: string | null,
  hasExistingAssignment?: boolean,
): string {
  const initialDefault = getInitialAssignEffectiveFrom(joiningDate);
  if (!hasExistingAssignment) {
    return initialDefault;
  }
  // For revisions, default to the 1st of the next calendar month (UTC)
  const now = new Date();
  const nextMonthFirst = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
  )
    .toISOString()
    .slice(0, 10);
  const joiningIso = toIsoCalendarDate(joiningDate);
  if (joiningIso && nextMonthFirst < joiningIso) {
    return joiningIso;
  }
  return nextMonthFirst;
}

export function EmployeeSalaryAssignmentsTab({
  initialEmployeeId = "",
  canViewSalary,
  canAssignSalary,
  canViewEmployees,
  canLookupPayrollEmployees,
  canViewPayrollPeriods = false,
  canViewPayrollHistory = false,
  canExportPayslips = false,
}: EmployeeSalaryAssignmentsTabProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);

  const [selectedEmpId, setSelectedEmpId] = React.useState(initialEmployeeId);
  const [selectedLookupEmp, setSelectedLookupEmp] =
    React.useState<EmployeeLookupItem | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [payrollHistoryOpen, setPayrollHistoryOpen] = React.useState(false);

  const [historyPage, setHistoryPage] = React.useState(1);
  const [historyLimit, setHistoryLimit] = React.useState(10);
  const [historySorting, setHistorySorting] = React.useState<SortingState>([
    { id: "effectiveFrom", desc: true },
  ]);

  const activeHistorySort = historySorting[0];
  const historySortBy =
    (activeHistorySort?.id as EmployeeSalarySortField | undefined) ??
    "effectiveFrom";
  const historySortOrder: "asc" | "desc" = activeHistorySort
    ? activeHistorySort.desc
      ? "desc"
      : "asc"
    : "desc";

  const historyParams = React.useMemo(
    () => ({
      page: historyPage,
      limit: historyLimit,
      sortBy: historySortBy,
      sortOrder: historySortOrder,
    }),
    [historyPage, historyLimit, historySortBy, historySortOrder],
  );

  const {
    data: employeeMeta,
    isLoading: loadingEmpMeta,
    isError: empMetaError,
    error: empMetaErrObj,
    refetch: refetchEmpMeta,
  } = useEmployeeMetadataForSalaryQuery(
    selectedEmpId,
    Boolean(selectedEmpId) && canViewEmployees,
  );

  const {
    data: activeStructuresRes,
    isLoading: loadingStructures,
    isError: structuresError,
    refetch: refetchStructures,
  } = useActiveSalaryStructuresLookupQuery(canAssignSalary);

  const activeStructures = React.useMemo(
    () => activeStructuresRes?.data ?? [],
    [activeStructuresRes?.data],
  );

  const {
    data: currentSalary,
    isLoading: loadingCurrentSalary,
    isFetching: fetchingCurrentSalary,
    isError: isCurrentSalaryError,
    error: currentSalaryError,
    refetch: refetchCurrentSalary,
  } = useEmployeeCurrentSalaryQuery(
    selectedEmpId,
    Boolean(selectedEmpId) && canViewSalary,
  );

  const {
    data: historyRes,
    isLoading: loadingHistory,
    isFetching: fetchingHistory,
    isError: isHistoryError,
    error: historyError,
    refetch: refetchHistory,
  } = useEmployeeSalaryHistoryQuery(
    selectedEmpId,
    historyParams,
    Boolean(selectedEmpId) && canViewSalary,
  );

  const historyItems = historyRes?.data ?? [];
  const historyTotal = historyRes?.meta?.total ?? historyItems.length;

  const joiningDateIso = toIsoCalendarDate(employeeMeta?.dateOfJoining);
  const joiningDateDisplay = formatSalaryJoiningDateDisplay(joiningDateIso);
  const employmentStatus =
    employeeMeta?.employmentStatus ?? selectedLookupEmp?.employmentStatus;
  const isEmployeeEligibleForAssign =
    !employmentStatus || ACTIVE_ELIGIBLE_EMPLOYMENT_STATUSES.has(employmentStatus);

  const hasPriorHistory = Boolean(currentSalary) || historyTotal > 0;

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    clearErrors,
    formState: { errors },
  } = useForm<AssignSalaryFormValues>({
    resolver: zodResolver(AssignSalaryFormSchema),
    defaultValues: {
      salaryStructureId: "",
      effectiveFrom: getRecommendedCycleDefaultDate(null, false),
    },
  });

  const watchedEffectiveFrom = useWatch({ control, name: "effectiveFrom" });
  const watchedStructureId = useWatch({ control, name: "salaryStructureId" });

  const {
    data: payrollPeriodsRes,
    isError: payrollPeriodsError,
    refetch: refetchPayrollPeriods,
  } = usePayrollPeriodsQuery(
    { page: 1, limit: 12, sortBy: "startDate", sortOrder: "desc" },
    Boolean(selectedEmpId) && canAssignSalary && canViewPayrollPeriods,
  );

  const periodCycleContext = React.useMemo(
    () =>
      analyzePayrollPeriodsForAssignment(
        payrollPeriodsRes?.data ?? [],
        watchedEffectiveFrom,
      ),
    [payrollPeriodsRes?.data, watchedEffectiveFrom],
  );

  // Reset assignment form when selected employee or their prior-history/joining metadata resolves
  const initializedEmpKeyRef = React.useRef<string>("");
  React.useEffect(() => {
    if (!selectedEmpId) {
      initializedEmpKeyRef.current = "";
      setFormError(null);
      reset({
        salaryStructureId: "",
        effectiveFrom: getRecommendedCycleDefaultDate(null, false),
      });
      return;
    }
    const key = `${selectedEmpId}:${joiningDateIso ?? ""}:${hasPriorHistory ? "rev" : "init"}`;
    if (initializedEmpKeyRef.current !== key) {
      reset(
        {
          salaryStructureId: "",
          effectiveFrom: getRecommendedCycleDefaultDate(
            joiningDateIso,
            hasPriorHistory,
          ),
        },
        { keepErrors: false },
      );
      setFormError(null);
      initializedEmpKeyRef.current = key;
    }
  }, [selectedEmpId, joiningDateIso, hasPriorHistory, reset]);

  const joiningDateClientError = React.useMemo(() => {
    if (!selectedEmpId || !joiningDateIso || !watchedEffectiveFrom) {
      return null;
    }
    return validateSalaryAssignmentEffectiveFrom(
      watchedEffectiveFrom,
      joiningDateIso,
    );
  }, [selectedEmpId, joiningDateIso, watchedEffectiveFrom]);

  const assignMutation = useMutation({
    mutationFn: async (params: {
      employeeId: string;
      values: AssignSalaryFormValues;
    }) => {
      const payload = AssignSalaryPayloadSchema.parse({
        salaryStructureId: params.values.salaryStructureId,
        effectiveFrom: params.values.effectiveFrom,
      });
      return assignEmployeeSalary(params.employeeId, payload);
    },
    onSuccess: async (created, variables) => {
      await invalidateEmployeeSalaryQueries(queryClient, variables.employeeId);
      toast.success("Salary structure assigned successfully", {
        description: `Effective from ${created.effectiveFrom}`,
      });
      setFormError(null);
      reset({
        salaryStructureId: "",
        effectiveFrom: getRecommendedCycleDefaultDate(joiningDateIso, true),
      });
    },
    onError: (err: unknown) => {
      const mapped = mapAssignSalaryError(err, joiningDateIso);
      if (mapped.fieldErrors.salaryStructureId) {
        setError("salaryStructureId", {
          type: "server",
          message: mapped.fieldErrors.salaryStructureId,
        });
      }
      if (mapped.fieldErrors.effectiveFrom) {
        setError("effectiveFrom", {
          type: "server",
          message: mapped.fieldErrors.effectiveFrom,
        });
      }
      if (mapped.formError) {
        setFormError(mapped.formError);
      }
      if (mapped.shouldToast) {
        toast.error("Failed to assign salary", {
          description: getErrorMessage(err, "Unable to assign salary structure."),
        });
      }
    },
  });

  const onSubmit = async (values: AssignSalaryFormValues) => {
    if (!selectedEmpId || submitLockRef.current || assignMutation.isPending) {
      return;
    }
    if (!isEmployeeEligibleForAssign) {
      setFormError(
        `Cannot assign salary to an employee with status '${String(employmentStatus)}'.`,
      );
      return;
    }
    if (joiningDateIso) {
      const joiningErr = validateSalaryAssignmentEffectiveFrom(
        values.effectiveFrom,
        joiningDateIso,
      );
      if (joiningErr) {
        setError("effectiveFrom", { type: "manual", message: joiningErr });
        return;
      }
    }

    submitLockRef.current = true;
    setFormError(null);
    try {
      await assignMutation.mutateAsync({
        employeeId: selectedEmpId,
        values,
      });
    } catch {
      // Handled in mutation onError
    } finally {
      submitLockRef.current = false;
    }
  };

  const structureNameMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const s of activeStructures) {
      map.set(s.id, `${s.name} (${s.code})`);
    }
    return map;
  }, [activeStructures]);

  const historyColumns = React.useMemo<ColumnDef<EmployeeSalaryHistoryItem>[]>(
    () => [
      {
        accessorKey: "effectiveFrom",
        header: "Effective Dates",
        cell: ({ row }) => {
          const item = row.original;
          const isCurrent = item.status === "ACTIVE" && item.effectiveTo === null;
          return (
            <div className="space-y-0.5">
              <div className="font-mono text-xs font-medium text-foreground">
                {item.effectiveFrom} &rarr; {item.effectiveTo || "Ongoing"}
              </div>
              {isCurrent && (
                <span className="text-[10px] font-medium text-emerald-600">
                  Currently effective assignment
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: "basisAndInput",
        enableSorting: false,
        header: "Structure & Base Salary",
        cell: ({ row }) => {
          const item = row.original;
          const structLabel = structureNameMap.get(item.salaryStructureId);
          return (
            <div className="text-xs">
              {structLabel && (
                <div className="font-medium text-foreground">{structLabel}</div>
              )}
              <div className="text-muted-foreground">
                {item.salaryBasis} {formatSalaryAmount(item.salaryAmount)} (
                {item.salaryFrequency})
              </div>
            </div>
          );
        },
      },
      {
        id: "grossSalaryMonthly",
        enableSorting: false,
        header: () => <div className="text-right">Monthly Gross</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono">
            {formatSalaryAmount(row.original.grossSalaryMonthly)}
          </div>
        ),
      },
      {
        id: "totalCtcMonthly",
        enableSorting: false,
        header: () => <div className="text-right">Monthly CTC</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono">
            {formatSalaryAmount(row.original.totalCtcMonthly)}
          </div>
        ),
      },
      {
        id: "estimatedNetSalaryMonthly",
        enableSorting: false,
        header: () => <div className="text-right">Est. Net / Mo</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono font-semibold text-emerald-600">
            {formatSalaryAmount(row.original.estimatedNetSalaryMonthly)}
          </div>
        ),
      },
      {
        accessorKey: "createdAt",
        header: "Status",
        cell: ({ row }) => {
          const isCurrent = row.original.status === "ACTIVE";
          return (
            <Badge variant={isCurrent ? "success" : "secondary"}>
              {isCurrent ? "Active (Current)" : row.original.status}
            </Badge>
          );
        },
      },
    ],
    [structureNameMap],
  );

  const currentStructureLabel =
    currentSalary?.salarySnapshot.salaryStructureName
      ? `${currentSalary.salarySnapshot.salaryStructureName}${
          currentSalary.salarySnapshot.salaryStructureCode
            ? ` (${currentSalary.salarySnapshot.salaryStructureCode})`
            : ""
        }`
      : currentSalary
        ? (structureNameMap.get(currentSalary.salaryStructureId) ??
          "Assigned Structure")
        : "";

  const currentSnapshotItems = React.useMemo(() => {
    if (!currentSalary) return [];
    return [
      ...(currentSalary.salarySnapshot.earnings || []),
      ...(currentSalary.salarySnapshot.employeeDeductions || []),
      ...(currentSalary.salarySnapshot.employerContributions || []),
    ];
  }, [currentSalary]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: EMPLOYEE LOOKUP + ASSIGN FORM */}
        <Card className="p-4 border-border space-y-4 lg:col-span-4">
          <AsyncEmployeeSelect
            label="Select Employee"
            value={selectedEmpId}
            onChange={(id, emp) => {
              setSelectedEmpId(id);
              setSelectedLookupEmp(emp ?? null);
              setHistoryPage(1);
              setFormError(null);
              clearErrors();
            }}
            allowClear
            purpose="payroll"
            canResolveById={canViewEmployees}
            enabled={
              (canViewSalary || canAssignSalary) && canLookupPayrollEmployees
            }
            placeholder="Search and select employee..."
            searchPlaceholder="Search by name, code, or email..."
          />

          {selectedEmpId && (loadingEmpMeta || employeeMeta || selectedLookupEmp) && (
            <div className="rounded-lg border border-border bg-muted/20 p-3 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-foreground">
                  {employeeMeta
                    ? `${employeeMeta.firstName} ${employeeMeta.lastName} (${employeeMeta.employeeCode})`
                    : selectedLookupEmp
                      ? `${selectedLookupEmp.firstName} ${selectedLookupEmp.lastName} (${selectedLookupEmp.employeeCode})`
                      : "Selected Employee"}
                </span>
                {employmentStatus && (
                  <Badge
                    variant={isEmployeeEligibleForAssign ? "success" : "destructive"}
                    className="text-[10px]"
                  >
                    {employmentStatus.replace(/_/g, " ")}
                  </Badge>
                )}
              </div>
              {loadingEmpMeta ? (
                <p className="text-[11px] text-muted-foreground">
                  Loading joining details...
                </p>
              ) : joiningDateDisplay ? (
                <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  Joined: <strong>{joiningDateDisplay}</strong>
                </p>
              ) : null}
            </div>
          )}

          {canAssignSalary && Boolean(selectedEmpId) && (
            <form
              onSubmit={handleSubmit(onSubmit)}
              noValidate
              className="pt-3 border-t border-border space-y-3"
            >
              <div>
                <h3 className="text-xs font-bold text-foreground">
                  {hasPriorHistory
                    ? "Revise Employee Salary"
                    : "Assign Initial Salary Structure"}
                </h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Creates an immutable compensation snapshot effective on the selected date.
                </p>
              </div>

              {!isEmployeeEligibleForAssign && (
                <div
                  role="alert"
                  className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
                >
                  Salary assignments are only permitted for active, probation, or notice period employees.
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-start gap-2 text-xs text-destructive"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {empMetaError && (
                <div
                  role="alert"
                  className="rounded border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center justify-between gap-2 text-xs text-destructive"
                >
                  <span>
                    {getErrorMessage(
                      empMetaErrObj,
                      "Unable to verify employee joining metadata.",
                    )}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs shrink-0"
                    onClick={() => void refetchEmpMeta()}
                  >
                    Retry
                  </Button>
                </div>
              )}

              {payrollPeriodsError && (
                <div
                  role="alert"
                  className="rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2 flex items-center justify-between gap-2 text-xs text-foreground"
                >
                  <span>Unable to check open/locked payroll cycle overlaps.</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs shrink-0"
                    onClick={() => void refetchPayrollPeriods()}
                  >
                    Retry
                  </Button>
                </div>
              )}

              {structuresError ? (
                <div className="rounded border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center justify-between text-xs text-destructive">
                  <span>Failed to load active salary structures.</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => refetchStructures()}
                  >
                    Retry
                  </Button>
                </div>
              ) : (
                <Select
                  label="Active Salary Structure"
                  required
                  disabled={
                    assignMutation.isPending ||
                    loadingStructures ||
                    !isEmployeeEligibleForAssign
                  }
                  error={errors.salaryStructureId?.message}
                  options={[
                    {
                      value: "",
                      label: loadingStructures
                        ? "Loading active structures..."
                        : activeStructures.length === 0
                          ? "No active structures available"
                          : "Choose an active salary structure...",
                    },
                    ...activeStructures.map((s) => ({
                      value: s.id,
                      label: `${s.name} (${s.code}) — ${s.salaryBasis} ${formatSalaryAmount(s.salaryAmount)}/${s.salaryFrequency}`,
                    })),
                  ]}
                  {...register("salaryStructureId")}
                />
              )}

              <Input
                label="Effective From"
                type="date"
                required
                min={joiningDateIso ?? undefined}
                disabled={assignMutation.isPending || !isEmployeeEligibleForAssign}
                error={
                  errors.effectiveFrom?.message ||
                  joiningDateClientError ||
                  undefined
                }
                {...register("effectiveFrom", {
                  onChange: () => {
                    clearErrors("effectiveFrom");
                    setFormError(null);
                  },
                })}
              />

              <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground flex items-start gap-2">
                <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-primary" />
                <span>
                  {hasPriorHistory
                    ? "Salary revisions must start on a payroll cycle boundary, strictly after the current effective date, and cannot target an active or locked payroll period."
                    : "Initial assignment can start on the employee's joining date or an open payroll cycle boundary, provided the payroll period is not active or locked."}
                </span>
              </div>

              {canViewPayrollPeriods &&
                (periodCycleContext.latestBlockingPeriod ||
                  periodCycleContext.nextOpenDraftPeriod) && (
                  <div
                    className={`rounded-md border px-3 py-2 text-[11px] space-y-1.5 ${
                      periodCycleContext.blockingPeriodForSelectedDate ||
                      periodCycleContext.isMidPeriodForCoveringDraft
                        ? "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-300"
                        : "border-border bg-muted/20 text-muted-foreground"
                    }`}
                  >
                    {periodCycleContext.latestBlockingPeriod && (
                      <p>
                        Latest active/locked period:{" "}
                        <strong className="font-mono text-foreground">
                          {periodCycleContext.latestBlockingPeriod.periodCode}
                        </strong>{" "}
                        ({periodCycleContext.latestBlockingPeriod.status}, ends{" "}
                        <span className="font-mono">
                          {periodCycleContext.latestBlockingPeriod.endDate}
                        </span>
                        ). Assignments on or before this period end date are blocked by the backend.
                      </p>
                    )}
                    {periodCycleContext.blockingPeriodForSelectedDate && (
                      <p className="font-medium">
                        Selected date ({watchedEffectiveFrom}) falls on or before locked/active period{" "}
                        {periodCycleContext.blockingPeriodForSelectedDate.periodCode}.
                      </p>
                    )}
                    {periodCycleContext.isMidPeriodForCoveringDraft &&
                      periodCycleContext.coveringPeriodForSelectedDate && (
                        <p className="font-medium">
                          Selected date falls mid-period inside{" "}
                          {periodCycleContext.coveringPeriodForSelectedDate.periodCode}{" "}
                          (starts{" "}
                          {periodCycleContext.coveringPeriodForSelectedDate.startDate}
                          ).
                        </p>
                      )}
                    {periodCycleContext.nextOpenDraftPeriod ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          Next open DRAFT period:{" "}
                          <strong className="font-mono">
                            {periodCycleContext.nextOpenDraftPeriod.periodCode}
                          </strong>{" "}
                          (starts{" "}
                          {periodCycleContext.nextOpenDraftPeriod.startDate}).
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-6 px-2 text-[10px]"
                          onClick={() => {
                            if (periodCycleContext.nextOpenDraftPeriod) {
                              setValue(
                                "effectiveFrom",
                                periodCycleContext.nextOpenDraftPeriod.startDate,
                                { shouldValidate: true },
                              );
                              clearErrors("effectiveFrom");
                              setFormError(null);
                            }
                          }}
                        >
                          Use {periodCycleContext.nextOpenDraftPeriod.startDate}
                        </Button>
                      </div>
                    ) : periodCycleContext.suggestedCycleStartDate ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          Earliest post-period cycle date:{" "}
                          <strong className="font-mono">
                            {periodCycleContext.suggestedCycleStartDate}
                          </strong>
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-6 px-2 text-[10px]"
                          onClick={() => {
                            if (periodCycleContext.suggestedCycleStartDate) {
                              setValue(
                                "effectiveFrom",
                                periodCycleContext.suggestedCycleStartDate,
                                { shouldValidate: true },
                              );
                              clearErrors("effectiveFrom");
                              setFormError(null);
                            }
                          }}
                        >
                          Use {periodCycleContext.suggestedCycleStartDate}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                )}

              <Button
                type="submit"
                size="sm"
                className="w-full gap-1.5"
                disabled={
                  assignMutation.isPending ||
                  !isEmployeeEligibleForAssign ||
                  !watchedStructureId ||
                  Boolean(joiningDateClientError)
                }
              >
                {assignMutation.isPending && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                {assignMutation.isPending
                  ? "Assigning..."
                  : hasPriorHistory
                    ? "Save Salary Revision"
                    : "Assign Salary Structure"}
              </Button>
            </form>
          )}
        </Card>

        {/* RIGHT COLUMN: CURRENT SALARY ASSIGNMENT SNAPSHOT */}
        <Card className="p-4 border-border lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-bold">
                Current Effective Compensation Snapshot
              </CardTitle>
              <p className="text-[11px] text-muted-foreground">
                Authoritative snapshot active as of today. Historical snapshots never mutate automatically.
              </p>
            </div>
            {selectedEmpId && (canViewSalary || canViewPayrollHistory) && (
              <div className="flex flex-wrap items-center gap-2">
                {canViewPayrollHistory && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setPayrollHistoryOpen(true)}
                    className="gap-1.5 h-8 text-xs"
                  >
                    <History className="h-3.5 w-3.5" />
                    Payroll History
                  </Button>
                )}
                {canViewSalary && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      void refetchCurrentSalary();
                      void refetchHistory();
                    }}
                    disabled={fetchingCurrentSalary || fetchingHistory}
                    className="gap-1.5 h-8 text-xs"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        fetchingCurrentSalary || fetchingHistory ? "animate-spin" : ""
                      }`}
                    />
                    Refresh
                  </Button>
                )}
              </div>
            )}
          </div>

          {!selectedEmpId ? (
            <div className="rounded-lg border border-dashed border-border py-14 text-center space-y-2">
              <UserCheck className="h-8 w-8 mx-auto text-muted-foreground/60" />
              <p className="text-sm font-medium text-foreground">
                Select an employee to manage salary assignment
              </p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Search by name or employee code on the left to inspect current compensation, review history, or assign a salary structure.
              </p>
            </div>
          ) : !canViewSalary ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              Viewing current employee salary details requires &ldquo;employee.salaries.view&rdquo; permission.
            </div>
          ) : loadingCurrentSalary ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin inline mr-2" />
              Loading current salary assignment...
            </div>
          ) : isCurrentSalaryError ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 flex items-center justify-between gap-3 text-xs text-destructive"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  {getErrorMessage(
                    currentSalaryError,
                    "Unable to retrieve current salary assignment.",
                  )}
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => refetchCurrentSalary()}
              >
                Retry
              </Button>
            </div>
          ) : !currentSalary ? (
            <div className="rounded-lg border border-dashed border-border py-12 text-center space-y-1.5">
              <p className="text-sm font-medium text-foreground">
                No active salary assignment found
              </p>
              <p className="text-xs text-muted-foreground">
                This employee does not have a salary structure effective today. Use the assignment form to assign one.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3.5 py-2.5 text-xs">
                <div className="space-y-0.5">
                  <div className="font-semibold text-foreground flex items-center gap-2">
                    <span>{currentStructureLabel}</span>
                    <Badge variant="success" className="text-[10px]">
                      {currentSalary.status}
                    </Badge>
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Effective:{" "}
                    <span className="font-mono font-medium text-foreground">
                      {currentSalary.effectiveFrom} &rarr;{" "}
                      {currentSalary.effectiveTo || "Ongoing"}
                    </span>{" "}
                    &bull; {currentSalary.salaryBasis}{" "}
                    {formatSalaryAmount(currentSalary.salaryAmount)} (
                    {currentSalary.salaryFrequency}) &bull; Structure v
                    {currentSalary.salaryStructureVersion}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg border border-border bg-muted/20">
                  <span className="text-[11px] text-muted-foreground block">
                    Monthly Gross
                  </span>
                  <span className="text-base font-extrabold block">
                    {formatSalaryAmount(
                      currentSalary.salarySnapshot.grossSalaryMonthly,
                    )}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {formatSalaryAmount(
                      currentSalary.salarySnapshot.grossSalaryAnnual,
                    )}{" "}
                    / yr
                  </span>
                </div>
                <div className="p-3 rounded-lg border border-border bg-muted/20">
                  <span className="text-[11px] text-muted-foreground block">
                    Monthly CTC
                  </span>
                  <span className="text-base font-extrabold text-indigo-600 block">
                    {formatSalaryAmount(
                      currentSalary.salarySnapshot.totalCtcMonthly,
                    )}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {formatSalaryAmount(
                      currentSalary.salarySnapshot.totalCtcAnnual,
                    )}{" "}
                    / yr
                  </span>
                </div>
                <div className="p-3 rounded-lg border border-border bg-muted/20">
                  <span className="text-[11px] text-muted-foreground block">
                    Deductions / Mo
                  </span>
                  <span className="text-base font-extrabold text-rose-600 block">
                    {formatSalaryAmount(
                      currentSalary.salarySnapshot
                        .totalEmployeeDeductionsMonthly,
                    )}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {formatSalaryAmount(
                      currentSalary.salarySnapshot
                        .totalEmployeeDeductionsAnnual,
                    )}{" "}
                    / yr
                  </span>
                </div>
                <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10">
                  <span className="text-[11px] text-muted-foreground block">
                    Est. Net Pay / Mo
                  </span>
                  <span className="text-base font-extrabold text-emerald-600 block">
                    {formatSalaryAmount(
                      currentSalary.salarySnapshot.estimatedNetSalaryMonthly,
                    )}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {formatSalaryAmount(
                      currentSalary.salarySnapshot.estimatedNetSalaryAnnual,
                    )}{" "}
                    / yr
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-border overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 border-b border-border text-muted-foreground">
                      <tr>
                        <th className="py-2 px-3 text-left">Component</th>
                        <th className="py-2 px-3 text-left">Category</th>
                        <th className="py-2 px-3 text-left">Rule</th>
                        <th className="py-2 px-3 text-right">Monthly</th>
                        <th className="py-2 px-3 text-right">Annual</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {currentSnapshotItems.map((item) => (
                        <tr key={item.componentId}>
                          <td className="py-2 px-3 font-medium">
                            {item.name}{" "}
                            <span className="font-mono text-[10px] text-muted-foreground">
                              ({item.code})
                            </span>
                          </td>
                          <td className="py-2 px-3">
                            <Badge
                              variant={componentTypeBadgeVariant(item.type)}
                              className="text-[10px]"
                            >
                              {formatComponentTypeLabel(item.type)}
                            </Badge>
                          </td>
                          <td className="py-2 px-3 text-muted-foreground">
                            {formatStructureCalcRule(item)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">
                            {formatSalaryAmount(item.monthlyAmount)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">
                            {formatSalaryAmount(item.annualAmount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* BOTTOM: SERVER-PAGINATED SALARY ASSIGNMENT HISTORY */}
      {Boolean(selectedEmpId) && canViewSalary && (
        <Card className="border-border overflow-hidden">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-sm font-bold">
                Salary Assignment History
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            {isHistoryError ? (
              <div
                role="alert"
                className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 flex items-center justify-between gap-3 text-xs text-destructive"
              >
                <span>
                  {getErrorMessage(
                    historyError,
                    "Unable to retrieve salary assignment history.",
                  )}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => refetchHistory()}
                >
                  Retry
                </Button>
              </div>
            ) : !loadingHistory && historyItems.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                No salary assignment history recorded for this employee yet.
              </div>
            ) : (
              <DataTable
                columns={historyColumns}
                data={historyItems}
                getRowId={(row) => row.id}
                isLoading={loadingHistory}
                isUpdating={fetchingHistory && !loadingHistory}
                totalCount={historyTotal}
                pageIndex={historyPage - 1}
                pageSize={historyLimit}
                onPageChange={(nextIdx) => setHistoryPage(nextIdx + 1)}
                onPageSizeChange={(nextLimit) => {
                  setHistoryLimit(nextLimit);
                  setHistoryPage(1);
                }}
                sorting={historySorting}
                onSortingChange={(next) => {
                  setHistorySorting(next);
                  setHistoryPage(1);
                }}
                manualSorting
                skeletonRows={5}
                emptyMessage="No salary assignment history found."
              />
            )}
          </CardContent>
        </Card>
      )}
      <HrEmployeePayrollHistoryModal
        isOpen={payrollHistoryOpen}
        employeeId={selectedEmpId || null}
        employeeCode={
          employeeMeta?.employeeCode ?? selectedLookupEmp?.employeeCode
        }
        employeeName={
          employeeMeta
            ? `${employeeMeta.firstName} ${employeeMeta.lastName}`.trim()
            : selectedLookupEmp
              ? `${selectedLookupEmp.firstName} ${selectedLookupEmp.lastName}`.trim()
              : null
        }
        canDownloadPayslip={canExportPayslips}
        onClose={() => setPayrollHistoryOpen(false)}
      />
    </div>
  );
}
