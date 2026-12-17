"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { AlertTriangle, Clock, UserCheck } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  employeeKeys,
  getEmployeeById,
} from "@/features/hr/employees/employeesService";
import type { EmployeeLookupItem } from "@/features/hr/employees/types";
import type { ShiftItem, WorkMode } from "@/features/hr/attendance/types";
import { AsyncEmployeeSelect } from "@/features/hr/shared/components/AsyncEmployeeSelect";
import {
  AdminManualAttendanceFormSchema,
  resolveManualShiftContext,
  validateManualAttendanceAgainstShift,
  type AdminManualAttendanceFormValues,
} from "@/schemas/attendance.schema";

export interface ManualAttendanceFormState {
  employeeId: string;
  attendanceDate: string;
  checkInTime: string;
  checkOutTime: string;
  shiftId: string;
  workMode: WorkMode;
  notes: string;
}

export interface HrManualAttendanceCardProps {
  canManageManualAttendance: boolean;
  canViewEmployees?: boolean;
  canLookupEmployees?: boolean;
  form: ManualAttendanceFormState;
  shifts: ShiftItem[];
  isSubmitting: boolean;
  serverError?: string | null;
  onClearServerError?: () => void;
  onChange: (next: ManualAttendanceFormState) => void;
  onSubmit: () => void;
}

export function HrManualAttendanceCard({
  canManageManualAttendance,
  canViewEmployees = true,
  canLookupEmployees = canViewEmployees,
  form,
  shifts,
  isSubmitting,
  serverError = null,
  onClearServerError,
  onChange,
  onSubmit,
}: HrManualAttendanceCardProps) {
  const { user } = useAuth();
  const [selectedEmployee, setSelectedEmployee] =
    React.useState<EmployeeLookupItem | null>(null);
  const [shiftCheckError, setShiftCheckError] = React.useState<string | null>(
    null,
  );
  const previousEffectiveTimesRef = React.useRef<{
    startTime: string;
    endTime: string;
  }>({ startTime: "09:00", endTime: "18:00" });

  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    clearErrors: clearFormErrors,
    formState: { errors },
  } = useForm<AdminManualAttendanceFormValues>({
    resolver: zodResolver(AdminManualAttendanceFormSchema),
    defaultValues: form,
    mode: "onBlur",
  });

  React.useEffect(() => {
    reset(form);
  }, [form, reset]);

  React.useEffect(() => {
    if (!form.employeeId) {
      setSelectedEmployee(null);
      previousEffectiveTimesRef.current = {
        startTime: "09:00",
        endTime: "18:00",
      };
    }
  }, [form.employeeId]);

  const shouldFetchEmployeeDetail = Boolean(
    canManageManualAttendance &&
      canViewEmployees &&
      form.employeeId &&
      selectedEmployee?.shiftId === undefined,
  );

  const { data: employeeDetail } = useQuery({
    queryKey: [...employeeKeys.detail(form.employeeId), user?.id ?? null],
    queryFn: ({ signal }) => getEmployeeById(form.employeeId, { signal }),
    enabled: shouldFetchEmployeeDetail,
    staleTime: 60_000,
  });

  const resolvedEmployeeShiftId =
    selectedEmployee?.id === form.employeeId &&
    selectedEmployee.shiftId !== undefined
      ? selectedEmployee.shiftId
      : employeeDetail?.id === form.employeeId
        ? (employeeDetail.shiftId ?? null)
        : undefined;

  const activeShifts = React.useMemo(
    () => shifts.filter((s) => s.isActive),
    [shifts],
  );

  const shiftContext = React.useMemo(
    () =>
      resolveManualShiftContext({
        shifts: activeShifts,
        employeeShiftId: resolvedEmployeeShiftId,
        overrideShiftId: form.shiftId || null,
      }),
    [activeShifts, resolvedEmployeeShiftId, form.shiftId],
  );

  // Sync default punch times when employee default shift resolves (only if user hasn't customized times)
  React.useEffect(() => {
    if (!form.employeeId || !shiftContext.effectiveShift) return;
    const prev = previousEffectiveTimesRef.current;
    const targetStart = shiftContext.effectiveShift.startTime;
    const targetEnd = shiftContext.effectiveShift.endTime;
    const isUsingDefaultTimes =
      (form.checkInTime === "09:00" && form.checkOutTime === "18:00") ||
      (form.checkInTime === prev.startTime && form.checkOutTime === prev.endTime);

    previousEffectiveTimesRef.current = {
      startTime: targetStart,
      endTime: targetEnd,
    };

    if (
      isUsingDefaultTimes &&
      (form.checkInTime !== targetStart || form.checkOutTime !== targetEnd)
    ) {
      onChange({
        ...form,
        checkInTime: targetStart,
        checkOutTime: targetEnd,
      });
    }
  }, [
    form,
    onChange,
    shiftContext.effectiveShift,
  ]);

  if (!canManageManualAttendance) {
    return null;
  }

  const clearInlineErrors = () => {
    setShiftCheckError(null);
    clearFormErrors();
    onClearServerError?.();
  };

  const liveShiftValidation =
    form.employeeId && form.checkInTime
      ? validateManualAttendanceAgainstShift({
          checkInTime: form.checkInTime,
          checkOutTime: form.checkOutTime || undefined,
          resolvedShift: shiftContext.effectiveShift,
        })
      : ({ valid: true } as const);

  const handleFieldPatch = (patch: Partial<ManualAttendanceFormState>) => {
    clearInlineErrors();
    onChange({ ...form, ...patch });
  };

  const onValidSubmit = (values: AdminManualAttendanceFormValues) => {
    if (isSubmitting) return;

    if (
      values.checkOutTime &&
      !shiftContext.allowOvernightCheckout &&
      values.checkOutTime <= values.checkInTime
    ) {
      const msg =
        "Check-out time must be later than check-in time for day shifts.";
      setError("checkOutTime", { type: "manual", message: msg });
      setShiftCheckError(msg);
      return;
    }

    const shiftValidation = validateManualAttendanceAgainstShift({
      checkInTime: values.checkInTime,
      checkOutTime: values.checkOutTime || undefined,
      resolvedShift: shiftContext.effectiveShift,
    });

    if (!shiftValidation.valid) {
      setError(shiftValidation.field, {
        type: "manual",
        message: shiftValidation.message,
      });
      setShiftCheckError(shiftValidation.message);
      return;
    }

    clearInlineErrors();
    onSubmit();
  };

  const firstFieldError =
    errors.employeeId?.message ||
    errors.attendanceDate?.message ||
    errors.checkInTime?.message ||
    errors.checkOutTime?.message ||
    errors.shiftId?.message ||
    errors.notes?.message ||
    null;

  const activeError = shiftCheckError || firstFieldError || serverError;

  return (
    <Card className="max-w-2xl border-border bg-card shadow-xs">
      <CardHeader className="pb-3 border-b border-border/60">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <UserCheck className="h-4 w-4 text-primary" aria-hidden="true" />
          Record Manual / Backdated Attendance
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Log attendance on behalf of an employee for biometric outages, field
          duty, or approved backdated entries.
        </p>
      </CardHeader>
      <CardContent className="pt-4">
        <form onSubmit={handleSubmit(onValidSubmit)} className="space-y-4">
          {activeError && (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
            >
              {activeError}
            </div>
          )}

          <div>
            <Controller
              control={control}
              name="employeeId"
              render={({ field }) => (
                <AsyncEmployeeSelect
                  label="Employee"
                  required
                  allowClear={false}
                  purpose="attendance"
                  canResolveById={canViewEmployees}
                  value={field.value}
                  error={errors.employeeId?.message}
                  onChange={(id, emp) => {
                    clearInlineErrors();
                    setSelectedEmployee(emp ?? null);
                    field.onChange(id);

                    const empShiftCtx = resolveManualShiftContext({
                      shifts: activeShifts,
                      employeeShiftId: emp?.shiftId,
                      overrideShiftId: form.shiftId || null,
                    });
                    const prev = previousEffectiveTimesRef.current;
                    const shouldApplyShiftDefaults =
                      empShiftCtx.effectiveShift &&
                      ((form.checkInTime === "09:00" &&
                        form.checkOutTime === "18:00") ||
                        (form.checkInTime === prev.startTime &&
                          form.checkOutTime === prev.endTime));

                    if (empShiftCtx.effectiveShift) {
                      previousEffectiveTimesRef.current = {
                        startTime: empShiftCtx.effectiveShift.startTime,
                        endTime: empShiftCtx.effectiveShift.endTime,
                      };
                    }

                    onChange({
                      ...form,
                      employeeId: id,
                      ...(shouldApplyShiftDefaults && empShiftCtx.effectiveShift
                        ? {
                            checkInTime: empShiftCtx.effectiveShift.startTime,
                            checkOutTime: empShiftCtx.effectiveShift.endTime,
                          }
                        : {}),
                    });
                  }}
                  enabled={canManageManualAttendance && canLookupEmployees}
                  placeholder="Select Employee..."
                  searchPlaceholder="Search employee by name or code..."
                />
              )}
            />
          </div>

          {form.employeeId && (
            <div className="rounded-md border border-border/70 bg-muted/25 px-3 py-2.5 text-xs space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-foreground flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {shiftContext.isOverride
                    ? "Active Shift Override"
                    : "Employee Default Shift"}
                </span>
                {shiftContext.effectiveShift && (
                  <div className="flex items-center gap-1.5">
                    <Badge variant="outline" className="text-[10px]">
                      {shiftContext.effectiveShift.isOvernight
                        ? "Overnight Shift"
                        : "Day Shift"}
                    </Badge>
                    {!shiftContext.isOverride &&
                      shiftContext.employeeDefaultSource === "ORG_DEFAULT" && (
                        <Badge variant="secondary" className="text-[10px]">
                          Company Default Fallback
                        </Badge>
                      )}
                  </div>
                )}
              </div>

              {shiftContext.effectiveShift ? (
                <p className="text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    {shiftContext.effectiveShift.name} (
                    {shiftContext.effectiveShift.code})
                  </span>{" "}
                  &middot;{" "}
                  <span className="font-mono">
                    {shiftContext.effectiveShift.startTime} &ndash;{" "}
                    {shiftContext.effectiveShift.endTime}
                  </span>
                  {shiftContext.isOverride &&
                    shiftContext.employeeDefaultShift && (
                      <span className="block text-[11px] mt-0.5">
                        Employee assigned default:{" "}
                        {shiftContext.employeeDefaultShift.name} (
                        {shiftContext.employeeDefaultShift.code} &middot;{" "}
                        {shiftContext.employeeDefaultShift.startTime}&ndash;
                        {shiftContext.employeeDefaultShift.endTime})
                      </span>
                    )}
                </p>
              ) : (
                <p className="text-muted-foreground">
                  Shift details unavailable — backend will resolve and validate
                  against the employee&apos;s assigned shift or organization
                  default shift.
                </p>
              )}

              {!liveShiftValidation.valid && !activeError && (
                <p className="text-amber-700 dark:text-amber-400 flex items-start gap-1.5 pt-1 text-[11px]">
                  <AlertTriangle
                    className="h-3.5 w-3.5 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{liveShiftValidation.message}</span>
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Attendance Date"
              type="date"
              required
              disabled={isSubmitting}
              error={errors.attendanceDate?.message}
              {...register("attendanceDate", {
                onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                  handleFieldPatch({ attendanceDate: e.target.value }),
              })}
            />
            <Input
              label="Check In"
              type="time"
              required
              disabled={isSubmitting}
              error={errors.checkInTime?.message}
              {...register("checkInTime", {
                onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                  handleFieldPatch({ checkInTime: e.target.value }),
              })}
            />
            <Input
              label="Check Out"
              type="time"
              optional
              disabled={isSubmitting}
              error={errors.checkOutTime?.message}
              {...register("checkOutTime", {
                onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                  handleFieldPatch({ checkOutTime: e.target.value }),
              })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Shift Override"
              optional
              disabled={isSubmitting}
              error={errors.shiftId?.message}
              {...register("shiftId", {
                onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
                  const nextShiftId = e.target.value;
                  const nextCtx = resolveManualShiftContext({
                    shifts: activeShifts,
                    employeeShiftId: resolvedEmployeeShiftId,
                    overrideShiftId: nextShiftId || null,
                  });
                  const prev = previousEffectiveTimesRef.current;
                  const shouldApplyShiftTimes =
                    nextCtx.effectiveShift &&
                    ((form.checkInTime === "09:00" &&
                      form.checkOutTime === "18:00") ||
                      (form.checkInTime === prev.startTime &&
                        form.checkOutTime === prev.endTime));

                  if (nextCtx.effectiveShift) {
                    previousEffectiveTimesRef.current = {
                      startTime: nextCtx.effectiveShift.startTime,
                      endTime: nextCtx.effectiveShift.endTime,
                    };
                  }

                  handleFieldPatch({
                    shiftId: nextShiftId,
                    ...(shouldApplyShiftTimes && nextCtx.effectiveShift
                      ? {
                          checkInTime: nextCtx.effectiveShift.startTime,
                          checkOutTime: nextCtx.effectiveShift.endTime,
                        }
                      : {}),
                  });
                },
              })}
            >
              <option value="">
                {shiftContext.employeeDefaultShift
                  ? `Employee Default (${shiftContext.employeeDefaultShift.name} · ${shiftContext.employeeDefaultShift.startTime}–${shiftContext.employeeDefaultShift.endTime})`
                  : "Employee Default Shift"}
              </option>
              {activeShifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code}) &middot; {s.startTime}&ndash;{s.endTime}
                </option>
              ))}
            </Select>

            <Select
              label="Work Mode"
              disabled={isSubmitting}
              error={errors.workMode?.message}
              {...register("workMode", {
                onChange: (e: React.ChangeEvent<HTMLSelectElement>) =>
                  handleFieldPatch({ workMode: e.target.value as WorkMode }),
              })}
            >
              <option value="OFFICE">Office</option>
              <option value="WORK_FROM_HOME">Work From Home</option>
              <option value="ON_DUTY">On Duty</option>
            </Select>
          </div>

          <Textarea
            label="HR Audit Notes"
            optional
            disabled={isSubmitting}
            maxLength={200}
            placeholder="Biometric offline / approved manual entry..."
            error={errors.notes?.message}
            {...register("notes", {
              onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) =>
                handleFieldPatch({ notes: e.target.value }),
            })}
          />

          <div className="flex justify-end pt-1">
            <Button
              type="submit"
              disabled={isSubmitting || !form.employeeId}
              className="h-9 px-4 text-xs"
            >
              {isSubmitting ? "Saving..." : "Record Attendance"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
