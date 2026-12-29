"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { useFieldArray, useForm } from "react-hook-form";
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  Calendar,
  Clock,
  Coffee,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { branchKeys, getBranchById } from "@/features/hr/branches/branchesService";
import {
  employeeKeys,
  getEmployeeById,
} from "@/features/hr/employees/employeesService";
import {
  classifyResolveAttendanceError,
  formatAttendanceDate,
  formatAttendanceDateTime,
  formatBreakSessionDisplay,
  formatEmployeeDisplayParts,
  formatWorkModeLabel,
  getAttendanceOffDayBadge,
  getAttendanceStatusLabel,
  getAttendanceStatusVariant,
  type ResolveAttendanceErrorClassification,
} from "@/features/hr/attendance/attendanceUiHelpers";
import {
  BREAK_TYPE_LABELS,
  BREAK_TYPES,
  buildResolveAttendancePayload,
  DEFAULT_ATTENDANCE_TIMEZONE,
  formatIsoToZonedDateTimeLocal,
  formatMinutesDuration,
  getNextCalendarDate,
  HR_RESOLUTION_BREAK_NOTE_MAX_LENGTH,
  HR_RESOLUTION_REASON_MAX_LENGTH,
  HR_RESOLUTION_REASON_MIN_LENGTH,
  HrResolveAttendanceFormSchema,
  MAX_BREAKS_PER_DAY,
  validateResolveAttendanceBusinessRules,
  WORK_MODE_LABELS,
  WORK_MODES,
  type HrResolveAttendanceFormValues,
  type ResolveAttendancePayload,
} from "@/schemas/attendance.schema";
import type { AttendanceRecord } from "@/features/hr/attendance/types";
import type { DepartmentItem } from "@/features/dashboard/types";
import { ZodError } from "zod";

export interface HrResolveAttendanceModalProps {
  isOpen: boolean;
  record: AttendanceRecord | null;
  departments: DepartmentItem[];
  canViewEmployees: boolean;
  canViewBranches: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (
    attendanceId: string,
    payload: ResolveAttendancePayload,
  ) => Promise<void>;
  onRefreshRecord: () => Promise<void>;
}

function buildInitialFormValues(
  record: AttendanceRecord | null,
  timeZone: string,
): HrResolveAttendanceFormValues {
  if (!record) {
    return {
      checkInTime: "",
      checkOutTime: "",
      breaks: [],
      workMode: "OFFICE",
      reason: "",
    };
  }

  return {
    checkInTime: record.checkInTime
      ? formatIsoToZonedDateTimeLocal(record.checkInTime, timeZone)
      : "",
    checkOutTime: record.checkOutTime
      ? formatIsoToZonedDateTimeLocal(record.checkOutTime, timeZone)
      : "",
    breaks: (record.breaks || []).map((b) => ({
      startTime: formatIsoToZonedDateTimeLocal(b.startTime, timeZone),
      endTime: b.endTime
        ? formatIsoToZonedDateTimeLocal(b.endTime, timeZone)
        : "",
      type: b.type ?? "OTHER",
      note: b.note ?? "",
    })),
    workMode: record.workMode ?? "OFFICE",
    reason: "",
  };
}

export function HrResolveAttendanceModal({
  isOpen,
  record,
  departments,
  canViewEmployees,
  canViewBranches,
  isSubmitting,
  onClose,
  onSubmit,
  onRefreshRecord,
}: HrResolveAttendanceModalProps) {
  const submitLockRef = React.useRef(false);
  const [confirmingPayload, setConfirmingPayload] =
    React.useState<ResolveAttendancePayload | null>(null);
  const [confirmingPreview, setConfirmingPreview] =
    React.useState<HrResolveAttendanceFormValues | null>(null);
  const [showUnsavedPrompt, setShowUnsavedPrompt] = React.useState(false);
  const [apiError, setApiError] =
    React.useState<ResolveAttendanceErrorClassification | null>(null);

  const employeeId = record?.employeeId ?? "";

  const {
    data: employeeDetail,
    isError: isEmployeeDetailError,
    refetch: refetchEmployeeDetail,
  } = useQuery({
    queryKey: employeeKeys.detail(employeeId),
    queryFn: ({ signal }) => getEmployeeById(employeeId, { signal }),
    enabled: isOpen && canViewEmployees && Boolean(employeeId),
    staleTime: 60_000,
  });

  const branchId = employeeDetail?.branchId ?? undefined;

  const {
    data: branchDetail,
    isError: isBranchDetailError,
    refetch: refetchBranchDetail,
  } = useQuery({
    queryKey: branchKeys.detail(branchId ?? ""),
    queryFn: ({ signal }) => getBranchById(branchId!, { signal }),
    enabled: isOpen && canViewBranches && Boolean(branchId),
    staleTime: 60_000,
  });

  const branchTimeZone =
    branchDetail?.timezone?.trim() || DEFAULT_ATTENDANCE_TIMEZONE;

  const departmentName = React.useMemo(() => {
    const deptId = employeeDetail?.departmentId;
    if (!deptId) return "—";
    const match = departments.find((d) => d.id === deptId);
    return match?.name || "—";
  }, [departments, employeeDetail?.departmentId]);

  const {
    control,
    register,
    handleSubmit,
    reset,
    watch,
    setError,
    clearErrors,
    formState: { errors, isDirty },
  } = useForm<HrResolveAttendanceFormValues>({
    resolver: zodResolver(HrResolveAttendanceFormSchema),
    defaultValues: buildInitialFormValues(record, branchTimeZone),
    mode: "onBlur",
  });

  const { fields: breakFields, append, remove } = useFieldArray({
    control,
    name: "breaks",
  });

  const watchedReason = watch("reason") ?? "";

  const lastResetKeyRef = React.useRef<string>("");

  React.useEffect(() => {
    if (!isOpen || !record) {
      lastResetKeyRef.current = "";
      setConfirmingPayload(null);
      setConfirmingPreview(null);
      setShowUnsavedPrompt(false);
      setApiError(null);
      submitLockRef.current = false;
      return;
    }

    const nextKey = `${record.id}:${record.updatedAt ?? ""}:${branchTimeZone}`;
    if (lastResetKeyRef.current !== nextKey && !isDirty) {
      reset(buildInitialFormValues(record, branchTimeZone));
      lastResetKeyRef.current = nextKey;
    }
  }, [isOpen, record, branchTimeZone, reset, isDirty]);

  React.useEffect(() => {
    if (isOpen && record) {
      setConfirmingPayload(null);
      setConfirmingPreview(null);
      setShowUnsavedPrompt(false);
      setApiError(null);
      submitLockRef.current = false;
      reset(buildInitialFormValues(record, branchTimeZone));
      lastResetKeyRef.current = `${record.id}:${record.updatedAt ?? ""}:${branchTimeZone}`;
    }
    // Reset cleanly only when opening or switching record ID.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, record?.id]);

  const handleRequestClose = React.useCallback(() => {
    if (isSubmitting || submitLockRef.current) return;
    if (isDirty && !showUnsavedPrompt) {
      setShowUnsavedPrompt(true);
      return;
    }
    onClose();
  }, [isSubmitting, isDirty, showUnsavedPrompt, onClose]);

  if (!record) return null;

  const empParts = formatEmployeeDisplayParts(record);
  const shiftSnapshot = record.shiftSnapshot ?? null;
  const nextCalDate = getNextCalendarDate(record.attendanceDate);
  const statusVariant = getAttendanceStatusVariant(record.status);
  const statusLabel = getAttendanceStatusLabel(record.status);
  const offDayBadge = getAttendanceOffDayBadge(record);

  const handlePrepareConfirm = (values: HrResolveAttendanceFormValues) => {
    setApiError(null);
    clearErrors();

    const businessCheck = validateResolveAttendanceBusinessRules(values, {
      attendanceDate: record.attendanceDate,
      timeZone: branchTimeZone,
      shiftSnapshot,
    });
    if (!businessCheck.valid) {
      setError(businessCheck.field, {
        type: "manual",
        message: businessCheck.message,
      });
      return;
    }

    try {
      const payload = buildResolveAttendancePayload(values, {
        attendanceDate: record.attendanceDate,
        timeZone: branchTimeZone,
        shiftSnapshot,
        branchId,
      });
      setConfirmingPreview(values);
      setConfirmingPayload(payload);
    } catch (err: unknown) {
      if (err instanceof ZodError && err.issues[0]) {
        setApiError({
          status: 400,
          title: "Validation failed",
          message: err.issues[0].message,
          requiresRefresh: false,
          isRetryable: false,
        });
      }
    }
  };

  const executeResolution = async (payload: ResolveAttendancePayload) => {
    if (submitLockRef.current || isSubmitting) return;
    submitLockRef.current = true;
    setApiError(null);
    try {
      await onSubmit(record.id, payload);
    } catch (err: unknown) {
      const classified = classifyResolveAttendanceError(err);
      setApiError(classified);
      if (classified.requiresRefresh) {
        setConfirmingPayload(null);
      }
    } finally {
      submitLockRef.current = false;
    }
  };

  const handleAddBreak = () => {
    if (breakFields.length >= MAX_BREAKS_PER_DAY) return;
    append({
      startTime: "",
      endTime: "",
      type: "LUNCH",
      note: "",
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleRequestClose}
      disableClose={isSubmitting}
      title="Resolve Attendance Record"
      description="Authorized HR resolution for ABSENT and INCOMPLETE attendance records"
      className="max-w-2xl p-0 shadow-xl"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {/* Prominent Action Warning */}
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-foreground">
          <AlertTriangle
            className="h-4 w-4 text-amber-600 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <p className="leading-relaxed font-medium">
            Resolving attendance will update the employee&apos;s attendance
            record. Verify the actual working times before submitting.
          </p>
        </div>

        {(isEmployeeDetailError || isBranchDetailError) && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-foreground"
          >
            <span>
              Unable to verify employee branch timezone; defaulting to{" "}
              <span className="font-mono">{DEFAULT_ATTENDANCE_TIMEZONE}</span>.
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs shrink-0"
              onClick={() => {
                if (isEmployeeDetailError) void refetchEmployeeDetail();
                if (isBranchDetailError) void refetchBranchDetail();
              }}
            >
              Retry
            </Button>
          </div>
        )}

        {/* Unsaved Changes Prompt */}
        {showUnsavedPrompt && (
          <div
            role="alertdialog"
            aria-label="Discard unsaved attendance resolution changes"
            className="rounded-lg border border-amber-500/50 bg-amber-500/15 p-3.5 text-xs space-y-2.5"
          >
            <p className="font-semibold text-foreground">
              You have unsaved changes in this resolution form. Discard them?
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowUnsavedPrompt(false)}
                className="h-7 text-xs"
              >
                Keep Editing
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={onClose}
                className="h-7 text-xs"
              >
                Discard Changes
              </Button>
            </div>
          </div>
        )}

        {/* API Error Alert */}
        {apiError && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-destructive space-y-2"
          >
            <div className="flex items-start gap-2">
              <AlertCircle
                className="h-4 w-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="font-semibold">{apiError.title}</p>
                <p className="leading-relaxed">{apiError.message}</p>
              </div>
            </div>
            {(apiError.requiresRefresh || apiError.isRetryable) && (
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                {apiError.requiresRefresh && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void onRefreshRecord()}
                    className="h-7 text-xs gap-1.5 border-destructive/40 text-destructive hover:bg-destructive/10"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Refresh Record &amp; Review Again
                  </Button>
                )}
                {apiError.isRetryable && confirmingPayload && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isSubmitting}
                    onClick={() => void executeResolution(confirmingPayload)}
                    className="h-7 text-xs gap-1.5 border-destructive/40 text-destructive hover:bg-destructive/10"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Retry Submission
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {/* SECTION A — Read-Only Original Attendance Information */}
        <section
          aria-labelledby="resolve-section-a-heading"
          className="rounded-lg border border-border bg-muted/20 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5">
            <div>
              <h3
                id="resolve-section-a-heading"
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Original Attendance Record
              </h3>
              <p className="text-sm font-bold text-foreground mt-0.5">
                {empParts.name}
                {empParts.code && (
                  <span className="ml-2 font-mono text-xs font-medium text-muted-foreground">
                    ({empParts.code})
                  </span>
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {offDayBadge && (
                <Badge
                  variant="secondary"
                  className="text-[11px] font-semibold text-sky-700 dark:text-sky-300"
                >
                  {offDayBadge.label}
                </Badge>
              )}
              <Badge variant={statusVariant} className="text-[11px] font-semibold">
                {statusLabel}
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-muted-foreground flex items-center gap-1 mb-0.5">
                <Building2 className="h-3 w-3" aria-hidden="true" />
                Department
              </span>
              <span className="font-medium text-foreground">{departmentName}</span>
            </div>
            <div>
              <span className="text-muted-foreground flex items-center gap-1 mb-0.5">
                <Calendar className="h-3 w-3" aria-hidden="true" />
                Attendance Date
              </span>
              <span className="font-mono font-medium text-foreground">
                {formatAttendanceDate(record.attendanceDate)} (
                {record.attendanceDate})
              </span>
            </div>
            <div>
              <span className="text-muted-foreground flex items-center gap-1 mb-0.5">
                <Clock className="h-3 w-3" aria-hidden="true" />
                Assigned Shift
              </span>
              <span className="font-medium text-foreground">
                {shiftSnapshot
                  ? `${shiftSnapshot.name} (${shiftSnapshot.startTime}–${shiftSnapshot.endTime})`
                  : "Default Shift"}
                {shiftSnapshot?.isOvernight && (
                  <span className="ml-1.5 text-[10px] font-semibold text-indigo-600">
                    Overnight
                  </span>
                )}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block mb-0.5">
                Previous Check-In
              </span>
              <span className="font-mono font-medium text-foreground">
                {record.checkInTime
                  ? formatAttendanceDateTime(record.checkInTime)
                  : "None recorded"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block mb-0.5">
                Previous Check-Out
              </span>
              <span className="font-mono font-medium text-foreground">
                {record.checkOutTime
                  ? formatAttendanceDateTime(record.checkOutTime)
                  : "None recorded"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block mb-0.5">
                Branch Timezone
              </span>
              <span className="font-mono font-medium text-foreground">
                {branchTimeZone}
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-border/50 text-xs space-y-1">
            <span className="text-muted-foreground font-medium block">
              Existing Punched Breaks (
              {formatMinutesDuration(record.totalBreakMinutes ?? 0)} actual
              recorded):
            </span>
            {record.breaks && record.breaks.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {record.breaks.map((b, idx) => {
                  const formatted = formatBreakSessionDisplay(b, {
                    timeZone: branchTimeZone,
                  });
                  return (
                    <span
                      key={`orig-break-${idx}`}
                      title={formatted.tooltip}
                      className="px-2 py-0.5 rounded bg-background border border-border text-[11px] font-mono text-foreground"
                    >
                      {formatted.summaryText}
                    </span>
                  );
                })}
              </div>
            ) : (
              <span className="text-muted-foreground">
                No punched break intervals on record.
              </span>
            )}
          </div>
        </section>

        {/* Confirmation Review Step or Edit Form */}
        {confirmingPayload && confirmingPreview ? (
          <section
            aria-labelledby="resolve-confirm-heading"
            className="rounded-lg border border-primary/30 bg-primary/5 p-4 space-y-3 text-xs"
          >
            <div className="flex items-center gap-2 text-primary font-semibold">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <h3 id="resolve-confirm-heading" className="text-sm">
                Confirm Attendance Resolution Values
              </h3>
            </div>
            <p className="text-muted-foreground">
              Review the corrected values below. Server calculation will compute
              final attendance status, work hours, late minutes, and break
              deductions on save.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-md border border-border bg-background p-3">
              <div>
                <span className="text-muted-foreground block">Check-In</span>
                <span className="font-mono font-semibold text-foreground">
                  {confirmingPreview.checkInTime.replace("T", " ")} (
                  {branchTimeZone})
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block">Check-Out</span>
                <span className="font-mono font-semibold text-foreground">
                  {confirmingPreview.checkOutTime.replace("T", " ")} (
                  {branchTimeZone})
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block">Work Mode</span>
                <span className="font-semibold text-foreground">
                  {formatWorkModeLabel(confirmingPreview.workMode)}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block">
                  Actual Breaks Entered
                </span>
                <span className="font-semibold text-foreground">
                  {confirmingPayload.breaks?.length ?? 0} interval(s)
                </span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-muted-foreground block">
                  Resolution Reason
                </span>
                <p className="font-medium text-foreground mt-0.5 break-words">
                  {confirmingPayload.reason}
                </p>
              </div>
            </div>
          </section>
        ) : (
          <form
            id="hr-resolve-attendance-form"
            onSubmit={handleSubmit(handlePrepareConfirm)}
            noValidate
            className="space-y-5"
          >
            {/* SECTION B — Correct Attendance Times */}
            <fieldset disabled={isSubmitting} className="space-y-3">
              <legend className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                HR Correction — Working Timestamps ({branchTimeZone})
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Corrected Check-In Date & Time"
                  type="datetime-local"
                  required
                  description={`Must fall on ${record.attendanceDate}`}
                  error={errors.checkInTime?.message}
                  {...register("checkInTime")}
                />
                <Input
                  label="Corrected Check-Out Date & Time"
                  type="datetime-local"
                  required
                  description={
                    shiftSnapshot?.isOvernight
                      ? `Overnight shift: ${record.attendanceDate} or ${nextCalDate}`
                      : `Must be after check-in on ${record.attendanceDate}`
                  }
                  error={errors.checkOutTime?.message}
                  {...register("checkOutTime")}
                />
              </div>
            </fieldset>

            {/* SECTION C — Break Details */}
            <fieldset
              disabled={isSubmitting}
              className="space-y-3 rounded-lg border border-border p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <legend className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                    Actual Break Intervals (Max {MAX_BREAKS_PER_DAY})
                  </legend>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Enter actual punched breaks only. Shift baseline break policy
                    is applied by the backend separately.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleAddBreak}
                  disabled={
                    isSubmitting || breakFields.length >= MAX_BREAKS_PER_DAY
                  }
                  className="h-7 px-2.5 text-xs gap-1"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Break
                </Button>
              </div>

              {errors.breaks?.message && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {errors.breaks.message}
                </p>
              )}

              {breakFields.length === 0 ? (
                <p className="text-xs text-muted-foreground py-1">
                  No actual break intervals added (0m actual punched break).
                </p>
              ) : (
                <div className="space-y-3">
                  {breakFields.map((field, index) => {
                    const rowError = errors.breaks?.[index];
                    return (
                      <div
                        key={field.id}
                        className="rounded-md border border-border/80 bg-muted/15 p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground">
                            Break #{index + 1}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`Remove break ${index + 1}`}
                            onClick={() => remove(index)}
                            className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <Select
                            label="Break Type"
                            error={rowError?.type?.message}
                            {...register(`breaks.${index}.type`)}
                          >
                            {BREAK_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {BREAK_TYPE_LABELS[t]}
                              </option>
                            ))}
                          </Select>
                          <Input
                            label="Break Start"
                            type="datetime-local"
                            required
                            error={rowError?.startTime?.message}
                            {...register(`breaks.${index}.startTime`)}
                          />
                          <Input
                            label="Break End"
                            type="datetime-local"
                            required
                            error={rowError?.endTime?.message}
                            {...register(`breaks.${index}.endTime`)}
                          />
                        </div>

                        <Input
                          label="Break Note"
                          optional
                          maxLength={HR_RESOLUTION_BREAK_NOTE_MAX_LENGTH}
                          placeholder="Optional break context"
                          error={rowError?.note?.message}
                          {...register(`breaks.${index}.note`)}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </fieldset>

            {/* SECTION D — Work Mode */}
            <fieldset disabled={isSubmitting}>
              <Select
                label="Work Mode"
                error={errors.workMode?.message}
                {...register("workMode")}
              >
                {WORK_MODES.map((m) => (
                  <option key={m} value={m}>
                    {WORK_MODE_LABELS[m]}
                  </option>
                ))}
              </Select>
            </fieldset>

            {/* SECTION E — Mandatory Resolution Reason */}
            <fieldset disabled={isSubmitting} className="space-y-1">
              <Textarea
                label="Resolution Reason"
                required
                minLength={HR_RESOLUTION_REASON_MIN_LENGTH}
                maxLength={HR_RESOLUTION_REASON_MAX_LENGTH}
                placeholder="Attendance verified using manager confirmation."
                description={`Required audit justification (${HR_RESOLUTION_REASON_MIN_LENGTH}–${HR_RESOLUTION_REASON_MAX_LENGTH} characters).`}
                error={errors.reason?.message}
                {...register("reason")}
              />
              <p className="text-[11px] text-muted-foreground text-right tabular-nums">
                {watchedReason.trim().length} / {HR_RESOLUTION_REASON_MAX_LENGTH}
              </p>
            </fieldset>
          </form>
        )}
      </div>

      {/* Modal Footer */}
      <div className="shrink-0 flex flex-wrap items-center justify-end gap-2 px-6 py-3.5 border-t border-border bg-muted/20">
        {confirmingPayload ? (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => {
                setConfirmingPayload(null);
                setApiError(null);
              }}
            >
              Back to Edit
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isSubmitting || Boolean(apiError?.requiresRefresh)}
              onClick={() => void executeResolution(confirmingPayload)}
              className="gap-1.5"
            >
              {isSubmitting && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              {isSubmitting ? "Resolving..." : "Confirm Resolution"}
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSubmitting}
              onClick={handleRequestClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="hr-resolve-attendance-form"
              size="sm"
              disabled={isSubmitting}
            >
              Review &amp; Resolve
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}
