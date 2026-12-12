"use client";

import * as React from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  DEFAULT_BREAK_DURATION_MINUTES,
  DEFAULT_FULL_DAY_MINUTES,
  DEFAULT_GRACE_PERIOD_MINUTES,
  DEFAULT_HALF_DAY_MINUTES,
  DEFAULT_OVERTIME_THRESHOLD_MINUTES,
  ShiftFormSchema,
  buildCreateShiftPayload,
  buildUpdateShiftPayload,
  computeShiftDurationMinutes,
  type ShiftFormValues,
} from "@/schemas/shift.schema";
import {
  createShift,
  invalidateShiftQueries,
  updateShift,
} from "@/features/hr/attendance/attendanceService";
import {
  SHIFT_FORM_FIELDS,
  mapShiftSubmissionError,
} from "@/features/hr/attendance/shiftErrorMapper";
import type { ShiftItem } from "@/features/hr/attendance/types";

export interface ShiftFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingShift: ShiftItem | null;
  availableShifts: ShiftItem[];
}

function toFormValues(shift: ShiftItem | null): ShiftFormValues {
  if (!shift) {
    return {
      name: "",
      code: "",
      startTime: "09:00",
      endTime: "18:00",
      isOvernight: false,
      gracePeriodMinutes: DEFAULT_GRACE_PERIOD_MINUTES,
      breakDurationMinutes: DEFAULT_BREAK_DURATION_MINUTES,
      minWorkMinutesForFullDay: DEFAULT_FULL_DAY_MINUTES,
      minWorkMinutesForHalfDay: DEFAULT_HALF_DAY_MINUTES,
      overtimeThresholdMinutes: DEFAULT_OVERTIME_THRESHOLD_MINUTES,
      isDefault: false,
      isActive: true,
      replacementDefaultShiftId: "",
    };
  }

  return {
    name: shift.name,
    code: shift.code,
    startTime: shift.startTime,
    endTime: shift.endTime,
    isOvernight: shift.isOvernight,
    gracePeriodMinutes: shift.gracePeriodMinutes,
    breakDurationMinutes: shift.breakDurationMinutes,
    minWorkMinutesForFullDay: shift.minWorkMinutesForFullDay,
    minWorkMinutesForHalfDay: shift.minWorkMinutesForHalfDay,
    overtimeThresholdMinutes: shift.overtimeThresholdMinutes,
    isDefault: shift.isDefault,
    isActive: shift.isActive,
    replacementDefaultShiftId: "",
  };
}

export function ShiftFormModal({
  isOpen,
  onClose,
  editingShift,
  availableShifts,
}: ShiftFormModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<ShiftFormValues>({
    resolver: zodResolver(ShiftFormSchema),
    defaultValues: toFormValues(editingShift),
    mode: "onBlur",
  });

  React.useEffect(() => {
    if (isOpen) {
      reset(toFormValues(editingShift), {
        keepErrors: false,
        keepDirty: false,
      });
    }
  }, [isOpen, editingShift, reset]);

  const startTime = useWatch({ control, name: "startTime" }) || "09:00";
  const endTime = useWatch({ control, name: "endTime" }) || "18:00";
  const isOvernight = Boolean(useWatch({ control, name: "isOvernight" }));
  const breakDurationMinutes = Number(
    useWatch({ control, name: "breakDurationMinutes" }) ?? 0,
  );
  const isDefault = Boolean(useWatch({ control, name: "isDefault" }));
  const isActive = Boolean(useWatch({ control, name: "isActive" }));

  const shiftDuration = computeShiftDurationMinutes(
    startTime,
    endTime,
    isOvernight,
  );
  const scheduledNetMinutes = Math.max(
    0,
    shiftDuration - (Number.isFinite(breakDurationMinutes) ? breakDurationMinutes : 0),
  );

  const needsReplacementDefault = Boolean(
    editingShift?.isDefault && isDefault === false,
  );

  const replacementCandidates = React.useMemo(
    () =>
      availableShifts.filter(
        (s) => s.id !== editingShift?.id && s.isActive,
      ),
    [availableShifts, editingShift?.id],
  );

  const saveMutation = useMutation({
    mutationFn: async (values: ShiftFormValues) => {
      if (editingShift) {
        const initial = toFormValues(editingShift);
        const payload = buildUpdateShiftPayload(values, initial);
        return updateShift(editingShift.id, payload);
      }
      const payload = buildCreateShiftPayload(values);
      return createShift(payload);
    },
    onSuccess: async () => {
      toast.success(
        editingShift ? "Shift updated successfully" : "Shift created successfully",
      );
      await invalidateShiftQueries(queryClient);
      onClose();
    },
  });

  const isBusy = isSubmitting || saveMutation.isPending;

  const handleClose = React.useCallback(() => {
    if (isBusy) return;
    onClose();
  }, [isBusy, onClose]);

  const onValidSubmit = async (values: ShiftFormValues) => {
    if (submitLockRef.current || saveMutation.isPending) return;

    if (editingShift) {
      const initial = toFormValues(editingShift);
      if (
        editingShift.isDefault &&
        values.isDefault === false &&
        !values.replacementDefaultShiftId
      ) {
        setError("replacementDefaultShiftId", {
          type: "manual",
          message:
            "Select another active shift to become the organization default.",
        });
        setFocus("replacementDefaultShiftId");
        return;
      }

      try {
        buildUpdateShiftPayload(values, initial);
      } catch {
        toast.info("No shift changes to save.");
        onClose();
        return;
      }
    }

    submitLockRef.current = true;
    try {
      await saveMutation.mutateAsync(values);
    } catch (err: unknown) {
      const mapped = mapShiftSubmissionError(err);
      let firstErrorField: (typeof SHIFT_FORM_FIELDS)[number] | null = null;

      for (const field of SHIFT_FORM_FIELDS) {
        const message = mapped.fieldErrors[field];
        if (message) {
          setError(field, { type: "server", message });
          if (!firstErrorField) firstErrorField = field;
        }
      }

      if (firstErrorField) {
        setFocus(firstErrorField);
      }

      if (mapped.toastError) {
        toast.error(mapped.toastError.title, {
          description: mapped.toastError.description,
        });
      }
    } finally {
      submitLockRef.current = false;
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={editingShift ? `Edit Shift · ${editingShift.code}` : "Create Work Shift"}
      description={
        editingShift
          ? "Update shift timings, attendance thresholds, and organization default policy."
          : "Configure working hours, grace period, attendance thresholds, and overtime rules."
      }
      disableClose={isBusy}
      className="max-w-xl"
    >
      <form
        noValidate
        onSubmit={handleSubmit(onValidSubmit)}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Shift Name"
            required
            placeholder="e.g. General Day Shift"
            disabled={isBusy}
            error={errors.name?.message}
            {...register("name")}
          />
          <Input
            label="Shift Code"
            required
            placeholder="e.g. GEN"
            disabled={isBusy}
            error={errors.code?.message}
            {...register("code", {
              onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                e.target.value = e.target.value.toUpperCase();
              },
            })}
          />
          <Input
            label="Start Time"
            type="time"
            required
            disabled={isBusy}
            error={errors.startTime?.message}
            {...register("startTime")}
          />
          <Input
            label="End Time"
            type="time"
            required
            disabled={isBusy}
            error={errors.endTime?.message}
            {...register("endTime")}
          />
          <Input
            label="Grace Period (mins)"
            type="number"
            min={0}
            max={60}
            disabled={isBusy}
            error={errors.gracePeriodMinutes?.message}
            {...register("gracePeriodMinutes")}
          />
          <Input
            label="Break Duration (mins)"
            type="number"
            min={0}
            max={180}
            disabled={isBusy}
            error={errors.breakDurationMinutes?.message}
            {...register("breakDurationMinutes")}
          />
          <Input
            label="Full Day Min Work (mins)"
            type="number"
            min={60}
            max={720}
            disabled={isBusy}
            description={
              shiftDuration > 0
                ? `Max ${scheduledNetMinutes}m (scheduled net duration)`
                : undefined
            }
            error={errors.minWorkMinutesForFullDay?.message}
            {...register("minWorkMinutesForFullDay")}
          />
          <Input
            label="Half Day Min Work (mins)"
            type="number"
            min={30}
            max={480}
            disabled={isBusy}
            description={
              shiftDuration > 0
                ? `Must be < Full Day Min Work (50% of net: ${Math.floor(scheduledNetMinutes / 2)}m)`
                : "Must be strictly less than Full Day Min Work"
            }
            error={errors.minWorkMinutesForHalfDay?.message}
            {...register("minWorkMinutesForHalfDay")}
          />
          <Input
            label="Overtime Threshold (mins)"
            type="number"
            min={0}
            max={720}
            disabled={isBusy}
            description={
              shiftDuration > 0
                ? `Scheduled net duration: ${scheduledNetMinutes}m`
                : undefined
            }
            error={errors.overtimeThresholdMinutes?.message}
            {...register("overtimeThresholdMinutes")}
          />
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs pt-1">
          <Controller
            name="isOvernight"
            control={control}
            render={({ field }) => (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(field.value)}
                  disabled={isBusy}
                  onChange={(e) => field.onChange(e.target.checked)}
                />
                <span>Overnight Shift (crosses midnight)</span>
              </label>
            )}
          />

          <Controller
            name="isDefault"
            control={control}
            render={({ field }) => (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(field.value)}
                  disabled={isBusy || (!isActive && !field.value)}
                  onChange={(e) => field.onChange(e.target.checked)}
                />
                <span>Organization Default Shift</span>
              </label>
            )}
          />

          <Controller
            name="isActive"
            control={control}
            render={({ field }) => (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(field.value)}
                  disabled={isBusy || isDefault}
                  onChange={(e) => field.onChange(e.target.checked)}
                />
                <span>Active</span>
              </label>
            )}
          />
        </div>

        {(errors.isActive?.message || errors.isDefault?.message) && (
          <p className="text-xs text-destructive" role="alert">
            {errors.isActive?.message || errors.isDefault?.message}
          </p>
        )}

        {needsReplacementDefault && (
          <Select
            label="Replacement Default Shift"
            required
            disabled={isBusy}
            description="Unsetting the organization default requires promoting another active shift."
            error={errors.replacementDefaultShiftId?.message}
            {...register("replacementDefaultShiftId")}
          >
            <option value="">Select replacement default shift...</option>
            {replacementCandidates.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name} ({candidate.code}: {candidate.startTime}–
                {candidate.endTime})
              </option>
            ))}
          </Select>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-border/60">
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={isBusy}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={isBusy}>
            {isBusy
              ? editingShift
                ? "Updating..."
                : "Creating..."
              : editingShift
                ? "Save Changes"
                : "Create Shift"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
