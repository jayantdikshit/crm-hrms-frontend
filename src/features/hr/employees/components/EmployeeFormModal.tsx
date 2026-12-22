"use client";

import * as React from "react";
import {
  Controller,
  type FieldErrors,
  type Resolver,
  useForm,
  useWatch,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  CreateEmployeeSchema,
  EMPLOYEE_CODE_MAX_LENGTH,
  EmployeeFormEditSchema,
  normalizeEmployeeCode,
  type CreateEmployeeInput,
} from "@/schemas/employee.schema";
import {
  EMPLOYEES_LOOKUP_DEFAULT_LIMIT,
  EMPLOYEES_MAX_LIMIT,
  createEmployee,
  employeeKeys,
  getEmployeeById,
  invalidateEmployeeDetailAndDirectory,
  listEligibleManagers,
  updateEmployee,
} from "@/features/hr/employees/employeesService";
import { ORG_LOOKUP_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import {
  ORG_SEARCH_DEBOUNCE_MS,
  normalizeSearchTerm,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import {
  EMPLOYEE_FORM_FIELDS,
  mapEmployeeSubmissionError,
} from "@/features/hr/employees/employeeErrorMapper";
import {
  type EmployeeFormValues,
  type ParsedEmployeeFormSubmission,
  buildCreateEmployeeSubmissionPayload,
  buildEditEmployeeSubmissionPayload,
  buildEmployeeFormDefaultValues,
  getFirstUnmappedFormError,
  parseEmployeeFormSubmitValues,
} from "@/features/hr/employees/employeeFormHelpers";
import type {
  Employee,
  EmployeeLookupItem,
} from "@/features/hr/employees/types";
import type {
  BranchItem,
  DepartmentItem,
  DesignationItem,
  TeamItem,
} from "@/features/dashboard/types";

export interface EmployeeFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingEmployee: Employee | null;
  departments: DepartmentItem[];
  designations: DesignationItem[];
  branches: BranchItem[];
  teams: TeamItem[];
  employees?: Employee[];
  isLoadingOptions?: boolean;
  optionsError?: boolean;
  onRetryOptions?: () => void;
  onSaved?: (employee: Employee) => void;
}

const ACTIVE_MANAGER_STATUSES = new Set([
  "active",
  "probation",
  "notice_period",
]);

const EMPLOYMENT_TYPE_OPTIONS: Array<{
  value: CreateEmployeeInput["employmentType"];
  label: string;
}> = [
  { value: "full_time", label: "Full Time" },
  { value: "part_time", label: "Part Time" },
  { value: "contract", label: "Contract" },
  { value: "intern", label: "Intern" },
];

const FIELD_CONTROL_CLASS = "h-10 px-3.5 text-sm";

export function EmployeeFormModal({
  isOpen,
  onClose,
  editingEmployee,
  departments,
  designations,
  branches,
  teams,
  employees,
  isLoadingOptions = false,
  optionsError = false,
  onRetryOptions,
  onSaved,
}: EmployeeFormModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);
  const [formErrorBanner, setFormErrorBanner] = React.useState<string | null>(
    null,
  );

  const formResolver = React.useMemo(
    () =>
      zodResolver(
        editingEmployee ? EmployeeFormEditSchema : CreateEmployeeSchema,
      ) as unknown as Resolver<EmployeeFormValues>,
    [editingEmployee],
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    unregister,
    getValues,
    setValue,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<EmployeeFormValues>({
    resolver: formResolver,
    defaultValues: buildEmployeeFormDefaultValues(editingEmployee),
    mode: "onSubmit",
    reValidateMode: "onChange",
    shouldFocusError: true,
  });

  const selectedDepartmentId = useWatch({
    control,
    name: "departmentId",
  });

  const [managerSearch, setManagerSearch] = React.useState("");
  const [managerLimit, setManagerLimit] = React.useState(
    EMPLOYEES_LOOKUP_DEFAULT_LIMIT,
  );
  const [debouncedManagerSearch] = useDebouncedValue(
    managerSearch,
    ORG_SEARCH_DEBOUNCE_MS,
    { normalize: normalizeSearchTerm },
  );

  React.useEffect(() => {
    if (editingEmployee) {
      unregister("employeeCode");
    }
    reset(buildEmployeeFormDefaultValues(editingEmployee), {
      keepErrors: false,
      keepDirty: false,
      keepTouched: false,
    });
    setFormErrorBanner(null);
    setManagerSearch("");
    setManagerLimit(EMPLOYEES_LOOKUP_DEFAULT_LIMIT);
    submitLockRef.current = false;
  }, [isOpen, editingEmployee, reset, unregister]);

  React.useEffect(() => {
    setManagerLimit(EMPLOYEES_LOOKUP_DEFAULT_LIMIT);
  }, [debouncedManagerSearch]);

  const {
    data: managerLookup,
    isFetching: loadingManagers,
    isError: managersError,
    isFetched: managersFetched,
    refetch: refetchManagers,
  } = useQuery({
    queryKey: employeeKeys.managerLookup(debouncedManagerSearch, {
      excludeEmployeeId: editingEmployee?.id,
      limit: managerLimit,
    }),
    queryFn: ({ signal }) =>
      listEligibleManagers(debouncedManagerSearch, {
        signal,
        excludeEmployeeId: editingEmployee?.id,
        limit: managerLimit,
      }),
    enabled: isOpen,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });

  const currentManagerId = editingEmployee?.reportingManagerId || "";
  const { data: assignedManager } = useQuery({
    queryKey: employeeKeys.detail(currentManagerId),
    queryFn: ({ signal }) => getEmployeeById(currentManagerId, { signal }),
    enabled:
      isOpen &&
      Boolean(currentManagerId) &&
      !(managerLookup?.managers ?? []).some((e) => e.id === currentManagerId) &&
      !(employees ?? []).some((e) => e.id === currentManagerId),
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });

  const activeDepartments = React.useMemo(
    () =>
      departments.filter(
        (d) => d.isActive !== false || d.id === editingEmployee?.departmentId,
      ),
    [departments, editingEmployee?.departmentId],
  );

  const departmentNameById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const d of departments) {
      map.set(d.id, d.name);
    }
    return map;
  }, [departments]);

  const activeDesignations = React.useMemo(
    () =>
      designations.filter(
        (d) => d.isActive !== false || d.id === editingEmployee?.designationId,
      ),
    [designations, editingEmployee?.designationId],
  );

  const activeBranches = React.useMemo(
    () =>
      branches.filter(
        (b) => b.isActive !== false || b.id === editingEmployee?.branchId,
      ),
    [branches, editingEmployee?.branchId],
  );

  const allEligibleTeams = React.useMemo(
    () =>
      teams.filter(
        (t) => t.isActive !== false || t.id === editingEmployee?.teamId,
      ),
    [teams, editingEmployee?.teamId],
  );

  const availableTeams = React.useMemo(() => {
    if (!selectedDepartmentId) return allEligibleTeams;
    return allEligibleTeams.filter(
      (t) => t.departmentId === selectedDepartmentId,
    );
  }, [allEligibleTeams, selectedDepartmentId]);

  const managerOptions = React.useMemo(() => {
    const byId = new Map<string, Employee | EmployeeLookupItem>();
    if (assignedManager) {
      byId.set(assignedManager.id, assignedManager);
    }
    if (managersFetched && managerLookup) {
      for (const emp of managerLookup.managers) {
        byId.set(emp.id, emp);
      }
    } else if (!debouncedManagerSearch) {
      for (const emp of employees ?? []) {
        if (!byId.has(emp.id)) {
          byId.set(emp.id, emp);
        }
      }
    }

    return Array.from(byId.values()).filter(
      (emp) =>
        emp.id !== editingEmployee?.id &&
        (ACTIVE_MANAGER_STATUSES.has(emp.employmentStatus) ||
          emp.id === editingEmployee?.reportingManagerId),
    );
  }, [
    assignedManager,
    managersFetched,
    managerLookup,
    debouncedManagerSearch,
    employees,
    editingEmployee?.id,
    editingEmployee?.reportingManagerId,
  ]);

  const saveMutation = useMutation({
    mutationFn: async (submission: ParsedEmployeeFormSubmission) => {
      if (submission.mode === "edit") {
        if (!editingEmployee) {
          throw new Error("Missing employee context for update");
        }
        const payload = buildEditEmployeeSubmissionPayload(
          editingEmployee,
          submission.values,
        );
        return updateEmployee(editingEmployee.id, payload);
      }
      const payload = buildCreateEmployeeSubmissionPayload(submission.values);
      return createEmployee(payload);
    },
    onSuccess: async (savedEmployee) => {
      toast.success(
        editingEmployee
          ? "Employee profile updated"
          : "Employee added successfully",
      );
      queryClient.setQueryData(
        employeeKeys.detail(savedEmployee.id),
        savedEmployee,
      );
      await invalidateEmployeeDetailAndDirectory(
        queryClient,
        savedEmployee.id,
      );
      onSaved?.(savedEmployee);
      setFormErrorBanner(null);
      reset(buildEmployeeFormDefaultValues(null), {
        keepErrors: false,
        keepDirty: false,
      });
      onClose();
    },
  });

  const isBusy = isSubmitting || saveMutation.isPending;

  const handleClose = React.useCallback(() => {
    if (isBusy) return;
    setFormErrorBanner(null);
    reset(buildEmployeeFormDefaultValues(null), {
      keepErrors: false,
      keepDirty: false,
    });
    onClose();
  }, [isBusy, reset, onClose]);

  const onInvalidSubmit = (formErrors: FieldErrors<EmployeeFormValues>) => {
    const hiddenError = getFirstUnmappedFormError(
      formErrors,
      Boolean(editingEmployee),
    );
    if (hiddenError) {
      setFormErrorBanner(hiddenError);
      toast.error("Unable to save employee", { description: hiddenError });
      return;
    }
    setFormErrorBanner(null);
  };

  const onValidSubmit = async (values: EmployeeFormValues) => {
    if (submitLockRef.current || saveMutation.isPending) {
      return;
    }

    submitLockRef.current = true;
    setFormErrorBanner(null);
    try {
      const submission = parseEmployeeFormSubmitValues(editingEmployee, values);
      await saveMutation.mutateAsync(submission);
    } catch (err: unknown) {
      const mapped = mapEmployeeSubmissionError(err);
      let firstErrorField: (typeof EMPLOYEE_FORM_FIELDS)[number] | null = null;
      let unrenderedError: string | null = null;

      for (const field of EMPLOYEE_FORM_FIELDS) {
        const message = mapped.fieldErrors[field];
        if (message) {
          if (editingEmployee && field === "employeeCode") {
            unrenderedError = message;
            continue;
          }
          setError(field, { type: "server", message });
          if (!firstErrorField) {
            firstErrorField = field;
          }
        }
      }

      if (firstErrorField) {
        setFocus(firstErrorField);
      }

      if (mapped.toastError) {
        setFormErrorBanner(
          mapped.toastError.description || mapped.toastError.title,
        );
        toast.error(mapped.toastError.title, {
          description: mapped.toastError.description,
        });
      } else if (unrenderedError) {
        setFormErrorBanner(unrenderedError);
        toast.error("Unable to save employee", { description: unrenderedError });
      }
    } finally {
      submitLockRef.current = false;
    }
  };

  const title = editingEmployee
    ? `Edit Employee · ${editingEmployee.employeeCode}`
    : "Add New Employee";
  const description = editingEmployee
    ? "Update the employee's personal information and organization assignment."
    : "Enter the new employee's personal details and organization assignment.";

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={title}
      description={description}
      disableClose={isBusy}
      className="max-w-2xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <form
        noValidate
        onSubmit={handleSubmit(onValidSubmit, onInvalidSubmit)}
        className="flex flex-1 min-h-0 flex-col"
        aria-label={title}
      >
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {formErrorBanner && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{formErrorBanner}</span>
            </div>
          )}
          {/* Section 1 — Personal Information */}
          <section aria-labelledby="section-personal-info" className="space-y-4">
            <div className="space-y-0.5">
              <h3
                id="section-personal-info"
                className="text-sm font-semibold text-foreground"
              >
                Personal Information
              </h3>
              <p className="text-xs text-muted-foreground">
                Basic employee identity, work email, and start date.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
              <div className="sm:col-span-2">
                {editingEmployee ? (
                  <Input
                    label="Employee Code"
                    value={editingEmployee.employeeCode}
                    readOnly
                    disabled
                    description="Employee code is assigned at creation and cannot be changed."
                    className={`${FIELD_CONTROL_CLASS} font-mono`}
                  />
                ) : (
                  (() => {
                    const employeeCodeField = register("employeeCode");
                    return (
                      <Input
                        label="Employee Code"
                        required
                        placeholder="Enter employee code"
                        description="Enter the unique employee code assigned by your organization."
                        maxLength={EMPLOYEE_CODE_MAX_LENGTH}
                        autoComplete="off"
                        disabled={isBusy}
                        className={`${FIELD_CONTROL_CLASS} font-mono`}
                        error={errors.employeeCode?.message}
                        {...employeeCodeField}
                        onBlur={(e) => {
                          const normalized = normalizeEmployeeCode(
                            e.target.value,
                          );
                          if (normalized !== e.target.value) {
                            e.target.value = normalized;
                            setValue("employeeCode", normalized, {
                              shouldDirty: Boolean(normalized),
                            });
                          }
                          employeeCodeField.onBlur(e);
                        }}
                      />
                    );
                  })()
                )}
              </div>
              <Input
                label="First Name"
                required
                placeholder="e.g. Priya"
                autoComplete="given-name"
                disabled={isBusy}
                className={FIELD_CONTROL_CLASS}
                error={errors.firstName?.message}
                {...register("firstName")}
              />
              <Input
                label="Last Name"
                required
                placeholder="e.g. Sharma"
                autoComplete="family-name"
                disabled={isBusy}
                className={FIELD_CONTROL_CLASS}
                error={errors.lastName?.message}
                {...register("lastName")}
              />
              <Input
                label="Work Email"
                type="email"
                required
                placeholder="e.g. priya.sharma@company.com"
                autoComplete="email"
                disabled={isBusy}
                className={FIELD_CONTROL_CLASS}
                error={errors.workEmail?.message}
                {...register("workEmail")}
              />
              <Input
                label="Date of Joining"
                type="date"
                required
                disabled={isBusy}
                className={FIELD_CONTROL_CLASS}
                error={errors.dateOfJoining?.message}
                {...register("dateOfJoining")}
              />
            </div>
          </section>

          <div className="border-t border-border/70" role="separator" />

          {/* Section 2 — Organization Details */}
          <section aria-labelledby="section-org-details" className="space-y-4">
            <div className="space-y-0.5">
              <h3
                id="section-org-details"
                className="text-sm font-semibold text-foreground"
              >
                Organization Details
              </h3>
              <p className="text-xs text-muted-foreground">
                Department assignment, role, work location, and reporting line.
              </p>
            </div>

            {optionsError && (
              <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 flex items-center justify-between gap-3 text-xs text-destructive">
                <span className="flex items-center gap-2">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Some organization dropdown options failed to load.
                </span>
                {onRetryOptions && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={onRetryOptions}
                    disabled={isLoadingOptions}
                    className="h-7 px-2 text-xs gap-1"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${isLoadingOptions ? "animate-spin" : ""}`}
                      aria-hidden="true"
                    />
                    Retry
                  </Button>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
              <Controller
                name="departmentId"
                control={control}
                render={({ field }) => (
                  <Select
                    label="Department"
                    required
                    disabled={isBusy || isLoadingOptions}
                    className={FIELD_CONTROL_CLASS}
                    error={errors.departmentId?.message}
                    name={field.name}
                    ref={field.ref}
                    value={field.value || ""}
                    onBlur={field.onBlur}
                    onChange={(e) => {
                      const nextDeptId = e.target.value;
                      field.onChange(nextDeptId);

                      const currentTeamId = getValues("teamId");
                      if (currentTeamId) {
                        const teamMatchesDept = teams.some(
                          (t) =>
                            t.id === currentTeamId &&
                            (!nextDeptId || t.departmentId === nextDeptId),
                        );
                        if (!teamMatchesDept) {
                          setValue("teamId", undefined, {
                            shouldValidate: true,
                          });
                        }
                      }
                    }}
                  >
                    <option value="">
                      {isLoadingOptions
                        ? "Loading departments..."
                        : activeDepartments.length === 0
                          ? "No departments available"
                          : "Select department"}
                    </option>
                    {activeDepartments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                        {d.isActive === false ? " (Inactive)" : ""}
                      </option>
                    ))}
                    {editingEmployee?.departmentId &&
                      !activeDepartments.some(
                        (d) => d.id === editingEmployee.departmentId,
                      ) && (
                        <option value={editingEmployee.departmentId}>
                          Unavailable Department (
                          {editingEmployee.departmentId.slice(-6)})
                        </option>
                      )}
                  </Select>
                )}
              />

              <Select
                label="Designation"
                required
                disabled={isBusy || isLoadingOptions}
                className={FIELD_CONTROL_CLASS}
                error={errors.designationId?.message}
                {...register("designationId")}
              >
                <option value="">
                  {isLoadingOptions
                    ? "Loading designations..."
                    : activeDesignations.length === 0
                      ? "No designations available"
                      : "Select designation"}
                </option>
                {activeDesignations.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                    {d.isActive === false ? " (Inactive)" : ""}
                  </option>
                ))}
                {editingEmployee?.designationId &&
                  !activeDesignations.some(
                    (d) => d.id === editingEmployee.designationId,
                  ) && (
                    <option value={editingEmployee.designationId}>
                      Unavailable Designation (
                      {editingEmployee.designationId.slice(-6)})
                    </option>
                  )}
              </Select>

              <Select
                label="Branch"
                required
                disabled={isBusy || isLoadingOptions}
                className={FIELD_CONTROL_CLASS}
                error={errors.branchId?.message}
                {...register("branchId")}
              >
                <option value="">
                  {isLoadingOptions
                    ? "Loading branches..."
                    : activeBranches.length === 0
                      ? "No branches available"
                      : "Select branch"}
                </option>
                {activeBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                    {b.isActive === false ? " (Inactive)" : ""}
                  </option>
                ))}
                {editingEmployee?.branchId &&
                  !activeBranches.some(
                    (b) => b.id === editingEmployee.branchId,
                  ) && (
                    <option value={editingEmployee.branchId}>
                      Unavailable Branch ({editingEmployee.branchId.slice(-6)})
                    </option>
                  )}
              </Select>

              <Controller
                name="teamId"
                control={control}
                render={({ field }) => (
                  <Select
                    label="Team"
                    optional
                    disabled={isBusy || isLoadingOptions}
                    className={FIELD_CONTROL_CLASS}
                    error={errors.teamId?.message}
                    description={
                      selectedDepartmentId
                        ? `Filtered to selected department (${availableTeams.length} of ${allEligibleTeams.length} active teams).`
                        : allEligibleTeams.length > 0
                          ? "Showing all active teams; select a matching department."
                          : undefined
                    }
                    name={field.name}
                    ref={field.ref}
                    value={field.value ?? ""}
                    onBlur={field.onBlur}
                    onChange={(e) =>
                      field.onChange(e.target.value || undefined)
                    }
                  >
                    <option value="">
                      {isLoadingOptions
                        ? "Loading teams..."
                        : selectedDepartmentId && availableTeams.length === 0
                          ? "No teams for selected department"
                          : availableTeams.length === 0
                            ? "No teams available"
                            : "No team (optional)"}
                    </option>
                    {availableTeams.map((t) => {
                      const deptName = !selectedDepartmentId
                        ? departmentNameById.get(t.departmentId)
                        : undefined;
                      return (
                        <option key={t.id} value={t.id}>
                          {t.name}
                          {deptName ? ` (${deptName})` : ""}
                          {t.isActive === false ? " (Inactive)" : ""}
                        </option>
                      );
                    })}
                    {editingEmployee?.teamId &&
                      field.value === editingEmployee.teamId &&
                      !availableTeams.some(
                        (t) => t.id === editingEmployee.teamId,
                      ) && (
                        <option value={editingEmployee.teamId}>
                          Unavailable Team ({editingEmployee.teamId.slice(-6)})
                        </option>
                      )}
                  </Select>
                )}
              />

              <div className="space-y-2">
                <Input
                  type="text"
                  aria-label="Search reporting managers"
                  placeholder="Search managers by name, code, or email..."
                  value={managerSearch}
                  disabled={isBusy}
                  onChange={(e) => setManagerSearch(e.target.value)}
                  className="h-9 px-3 text-xs"
                />
                <Controller
                  name="reportingManagerId"
                  control={control}
                  render={({ field }) => (
                    <Select
                      label="Reporting Manager"
                      optional
                      disabled={isBusy || isLoadingOptions}
                      className={FIELD_CONTROL_CLASS}
                      error={errors.reportingManagerId?.message}
                      description={
                        loadingManagers
                          ? "Searching eligible managers..."
                          : managerLookup?.hasMore
                            ? `Showing ${managerOptions.length} of ${managerLookup.totalMatching} eligible managers — search to narrow results.`
                            : undefined
                      }
                      name={field.name}
                      ref={field.ref}
                      value={field.value ?? ""}
                      onBlur={field.onBlur}
                      onChange={(e) =>
                        field.onChange(e.target.value || undefined)
                      }
                    >
                      <option value="">
                        {managerOptions.length === 0
                          ? debouncedManagerSearch
                            ? "No matching active managers"
                            : "No active managers available"
                          : "No reporting manager (optional)"}
                      </option>
                      {managerOptions.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.firstName} {emp.lastName} ({emp.employeeCode})
                        </option>
                      ))}
                      {editingEmployee?.reportingManagerId &&
                        field.value === editingEmployee.reportingManagerId &&
                        !managerOptions.some(
                          (emp) => emp.id === editingEmployee.reportingManagerId,
                        ) && (
                          <option value={editingEmployee.reportingManagerId}>
                            Unavailable Manager (
                            {editingEmployee.reportingManagerId.slice(-6)})
                          </option>
                        )}
                    </Select>
                  )}
                />
                {managerLookup?.hasMore && managerLimit < EMPLOYEES_MAX_LIMIT && (
                  <div className="flex items-center justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={loadingManagers}
                      onClick={() =>
                        setManagerLimit((prev) =>
                          Math.min(EMPLOYEES_MAX_LIMIT, prev + 25),
                        )
                      }
                      className="h-6 px-2 text-[11px] text-primary"
                    >
                      Load more managers ({managerLookup.managers.length} of{" "}
                      {managerLookup.totalMatching})
                    </Button>
                  </div>
                )}
                {managersError && (
                  <div className="flex items-center justify-between gap-2 text-xs text-destructive">
                    <span>Unable to load reporting managers.</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void refetchManagers()}
                      className="h-6 px-2 text-xs"
                    >
                      Retry
                    </Button>
                  </div>
                )}
              </div>

              <Select
                label="Employment Type"
                required
                disabled={isBusy}
                className={FIELD_CONTROL_CLASS}
                error={errors.employmentType?.message}
                {...register("employmentType")}
              >
                <option value="">Select employment type...</option>
                {EMPLOYMENT_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>

              <div className="sm:col-span-2 rounded-lg border border-border bg-muted/20 px-3.5 py-2.5 flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <label
                    htmlFor="employee-allow-remote-attendance"
                    className="text-sm font-medium text-foreground cursor-pointer"
                  >
                    Allow Remote Attendance
                  </label>
                  <p className="text-xs text-muted-foreground">
                    Permits Work From Home (WFH) and On Duty attendance check-ins
                    outside the office network or geofence.
                  </p>
                </div>
                <input
                  id="employee-allow-remote-attendance"
                  type="checkbox"
                  disabled={isBusy}
                  className="mt-0.5 h-4 w-4 rounded border-input accent-primary cursor-pointer"
                  {...register("isRemoteAllowed")}
                />
              </div>
            </div>
          </section>
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-border bg-muted/20 px-6 py-4">
          <p className="text-xs text-muted-foreground">
            <span className="text-destructive mr-1" aria-hidden="true">
              *
            </span>
            Required fields
          </p>

          <div className="flex items-center justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={isBusy}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isBusy || isLoadingOptions}
              className="min-w-[152px] gap-2"
            >
              {isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>
                    {editingEmployee
                      ? "Saving Changes..."
                      : "Creating Employee..."}
                  </span>
                </>
              ) : editingEmployee ? (
                "Save Changes"
              ) : (
                "Create Employee"
              )}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
