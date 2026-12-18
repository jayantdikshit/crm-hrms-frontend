"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EMPLOYMENT_STATUSES } from "@/schemas/employee.schema";
import {
  buildCreateLeaveTypePayload,
  buildUpdateLeaveTypePayload,
  DEFAULT_APPLICABLE_EMPLOYMENT_STATUSES,
  EMPLOYMENT_STATUS_LABELS,
  LeaveTypeFormSchema,
  MAX_ANNUAL_ALLOCATION,
  MAX_CARRY_FORWARD_DAYS,
  MAX_MAX_CONSECUTIVE_DAYS,
  MIN_ANNUAL_ALLOCATION,
  MIN_CARRY_FORWARD_DAYS,
  MIN_MAX_CONSECUTIVE_DAYS,
  type LeaveTypeFormValues,
} from "@/schemas/leave-type.schema";
import {
  createLeaveType,
  getLeaveTypeById,
  invalidateLeaveTypeQueries,
  leaveTypeKeys,
  updateLeaveType,
} from "@/features/hr/leaves/leavesService";
import { mapLeaveTypeSubmissionError } from "@/features/hr/leaves/leaveConfigErrorMapper";
import type { LeaveTypeItem } from "@/features/hr/leaves/types";
import { cn } from "@/utils/cn";

export interface LeaveTypeFormModalProps {
  isOpen: boolean;
  editingType: LeaveTypeItem | null;
  onClose: () => void;
}

function toFormDefaults(item?: LeaveTypeItem | null): LeaveTypeFormValues {
  if (!item) {
    return {
      name: "",
      code: "",
      description: "",
      isPaid: true,
      annualAllocation: 12,
      allowHalfDay: true,
      allowNegativeBalance: false,
      allowDuringNoticePeriod: false,
      applicableEmploymentStatuses: [...DEFAULT_APPLICABLE_EMPLOYMENT_STATUSES],
      deductWeekends: false,
      deductHolidays: false,
      maxConsecutiveDays: undefined,
      requiresAttachment: false,
      isCarryForwardEnabled: false,
      maxCarryForwardDays: 0,
      isActive: true,
    };
  }

  const validStatuses = (item.applicableEmploymentStatuses || []).filter(
    (s): s is (typeof EMPLOYMENT_STATUSES)[number] =>
      (EMPLOYMENT_STATUSES as readonly string[]).includes(s),
  );

  return {
    name: item.name,
    code: item.code,
    description: item.description ?? "",
    isPaid: item.isPaid,
    annualAllocation: item.annualAllocation,
    allowHalfDay: item.allowHalfDay,
    allowNegativeBalance: item.allowNegativeBalance,
    allowDuringNoticePeriod: item.allowDuringNoticePeriod,
    applicableEmploymentStatuses:
      validStatuses.length > 0
        ? validStatuses
        : [...DEFAULT_APPLICABLE_EMPLOYMENT_STATUSES],
    deductWeekends: item.deductWeekends,
    deductHolidays: item.deductHolidays,
    maxConsecutiveDays: item.maxConsecutiveDays ?? undefined,
    requiresAttachment: item.requiresAttachment,
    isCarryForwardEnabled: item.isCarryForwardEnabled,
    maxCarryForwardDays: item.isCarryForwardEnabled
      ? item.maxCarryForwardDays
      : 0,
    isActive: item.isActive,
  };
}

export function LeaveTypeFormModal({
  isOpen,
  editingType,
  onClose,
}: LeaveTypeFormModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);
  const isEditMode = Boolean(editingType);

  const { data: freshDetail } = useQuery({
    queryKey: leaveTypeKeys.detail(editingType?.id ?? ""),
    queryFn: ({ signal }) => getLeaveTypeById(editingType!.id, { signal }),
    enabled: isOpen && Boolean(editingType?.id),
    initialData: editingType ?? undefined,
    staleTime: 60 * 1000,
  });

  const activeRecord = freshDetail ?? editingType;
  const initializedKeyRef = React.useRef<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors, isDirty },
  } = useForm<LeaveTypeFormValues>({
    resolver: zodResolver(LeaveTypeFormSchema),
    defaultValues: toFormDefaults(activeRecord),
  });

  React.useEffect(() => {
    if (!isOpen) {
      initializedKeyRef.current = null;
      return;
    }
    const key = editingType?.id ?? "__create__";
    if (initializedKeyRef.current !== key || !isDirty) {
      reset(toFormDefaults(activeRecord));
      initializedKeyRef.current = key;
    }
  }, [isOpen, editingType?.id, activeRecord, isDirty, reset]);

  const isCarryForwardEnabled = watch("isCarryForwardEnabled");
  const annualAllocation = watch("annualAllocation");

  React.useEffect(() => {
    if (!isCarryForwardEnabled) {
      setValue("maxCarryForwardDays", 0, { shouldValidate: true });
    }
  }, [isCarryForwardEnabled, setValue]);

  const mutation = useMutation({
    mutationFn: async (values: LeaveTypeFormValues) => {
      if (editingType) {
        const hadExistingCap = editingType.maxConsecutiveDays !== null;
        const payload = buildUpdateLeaveTypePayload(values, hadExistingCap);
        return updateLeaveType(editingType.id, payload);
      }
      const payload = buildCreateLeaveTypePayload(values);
      return createLeaveType(payload);
    },
    onSuccess: async () => {
      await invalidateLeaveTypeQueries(queryClient, editingType?.id);
      toast.success(
        isEditMode
          ? "Leave type updated successfully"
          : "Leave type created successfully",
      );
      onClose();
    },
    onError: (err: unknown) => {
      const mapped = mapLeaveTypeSubmissionError(err);
      (
        Object.entries(mapped.fieldErrors) as Array<
          [keyof LeaveTypeFormValues, string | undefined]
        >
      ).forEach(([field, message]) => {
        if (message) {
          setError(field, { type: "server", message });
        }
      });
      if (mapped.toastError) {
        toast.error(mapped.toastError.title, {
          description: mapped.toastError.description,
        });
      }
    },
    onSettled: () => {
      submitLockRef.current = false;
    },
  });

  const onSubmit = handleSubmit((values) => {
    if (submitLockRef.current || mutation.isPending) return;
    submitLockRef.current = true;
    mutation.mutate(values);
  });

  const policyCheckboxes: Array<{
    name:
      | "isPaid"
      | "allowHalfDay"
      | "allowNegativeBalance"
      | "allowDuringNoticePeriod"
      | "deductWeekends"
      | "deductHolidays"
      | "requiresAttachment"
      | "isActive";
    label: string;
    hint: string;
  }> = [
    {
      name: "isPaid",
      label: "Paid Leave",
      hint: "Counts as paid time off during payroll",
    },
    {
      name: "allowHalfDay",
      label: "Allow Half Day",
      hint: "Permits first-half or second-half leave",
    },
    {
      name: "allowNegativeBalance",
      label: "Allow Negative Balance",
      hint: "Allows requests exceeding available days",
    },
    {
      name: "allowDuringNoticePeriod",
      label: "Allow During Notice Period",
      hint: "Permits employees serving notice to apply",
    },
    {
      name: "deductWeekends",
      label: "Deduct Weekends",
      hint: "Includes weekly offs inside date span",
    },
    {
      name: "deductHolidays",
      label: "Deduct Holidays",
      hint: "Includes declared holidays inside date span",
    },
    {
      name: "requiresAttachment",
      label: "Requires Attachment",
      hint: "Mandates supporting document upload",
    },
    {
      name: "isActive",
      label: "Active Policy",
      hint: "Visible for allocations & leave requests",
    },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        isEditMode
          ? `Edit Leave Type: ${editingType?.code}`
          : "Create Leave Type"
      }
      description="Configure annual leave allocations, carry-forward limits, and eligible employment statuses."
      disableClose={mutation.isPending}
      className="max-w-2xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <form
        onSubmit={onSubmit}
        className="flex flex-1 min-h-0 flex-col"
        noValidate
      >
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Leave Type Name"
              required
              placeholder="e.g. Casual Leave"
              error={errors.name?.message}
              disabled={mutation.isPending}
              {...register("name")}
            />
            <Input
              label="Code"
              required
              placeholder="e.g. CL"
              description="Letters, numbers, hyphens, or underscores (stored uppercase)"
              error={errors.code?.message}
              disabled={mutation.isPending}
              {...register("code", {
                onChange: (e) => {
                  e.target.value = String(e.target.value || "").toUpperCase();
                },
              })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Annual Allocation (Days)"
              type="number"
              required
              min={MIN_ANNUAL_ALLOCATION}
              max={MAX_ANNUAL_ALLOCATION}
              step={1}
              error={errors.annualAllocation?.message}
              disabled={mutation.isPending}
              {...register("annualAllocation", { valueAsNumber: true })}
            />
            <Input
              label="Max Consecutive Days"
              type="number"
              optional
              min={MIN_MAX_CONSECUTIVE_DAYS}
              max={MAX_MAX_CONSECUTIVE_DAYS}
              step={1}
              placeholder="No per-request cap"
              description="Leave blank for no per-request cap (1–90 days)"
              error={errors.maxConsecutiveDays?.message}
              disabled={mutation.isPending}
              {...register("maxConsecutiveDays")}
            />
          </div>

          <Textarea
            label="Description"
            optional
            placeholder="Describe leave eligibility and usage guidelines..."
            error={errors.description?.message}
            disabled={mutation.isPending}
            rows={2}
            {...register("description")}
          />

          <div className="rounded-lg border border-border bg-muted/20 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-input accent-primary"
                  disabled={mutation.isPending}
                  {...register("isCarryForwardEnabled")}
                />
                <span>Enable Year-End Carry Forward</span>
              </label>
              <span className="text-xs text-muted-foreground">
                Must not exceed annual allocation ({Number(annualAllocation) || 0}d)
              </span>
            </div>

            <div className="max-w-xs">
              <Input
                label="Max Carry Forward Days"
                type="number"
                min={MIN_CARRY_FORWARD_DAYS}
                max={MAX_CARRY_FORWARD_DAYS}
                step={1}
                description={
                  isCarryForwardEnabled
                    ? "Set to 0 for unlimited carry-forward (all unused balance), or enter a cap"
                    : "Automatically set to 0 while carry forward is disabled"
                }
                error={errors.maxCarryForwardDays?.message}
                disabled={mutation.isPending || !isCarryForwardEnabled}
                {...register("maxCarryForwardDays", { valueAsNumber: true })}
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-foreground">
                Applicable Employment Statuses{" "}
                <span className="text-destructive" aria-hidden="true">
                  *
                </span>
              </label>
              <span className="text-xs text-muted-foreground">
                Select at least one status
              </span>
            </div>
            <Controller
              control={control}
              name="applicableEmploymentStatuses"
              render={({ field }) => {
                const selectedSet = new Set(field.value || []);
                const toggleStatus = (
                  status: (typeof EMPLOYMENT_STATUSES)[number],
                ) => {
                  const next = new Set(selectedSet);
                  if (next.has(status)) {
                    next.delete(status);
                  } else {
                    next.add(status);
                  }
                  field.onChange(Array.from(next));
                };

                return (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {EMPLOYMENT_STATUSES.map((status) => {
                      const checked = selectedSet.has(status);
                      return (
                        <label
                          key={status}
                          className={cn(
                            "flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium cursor-pointer transition-colors",
                            checked
                              ? "border-primary/60 bg-primary/5 text-foreground"
                              : "border-border bg-background text-muted-foreground hover:bg-muted/40",
                            mutation.isPending && "opacity-60 cursor-not-allowed",
                          )}
                        >
                          <input
                            type="checkbox"
                            className="h-3.5 w-3.5 rounded border-input accent-primary"
                            checked={checked}
                            disabled={mutation.isPending}
                            onChange={() => toggleStatus(status)}
                          />
                          <span>{EMPLOYMENT_STATUS_LABELS[status]}</span>
                        </label>
                      );
                    })}
                  </div>
                );
              }}
            />
            {errors.applicableEmploymentStatuses?.message && (
              <p className="text-xs font-medium text-destructive" role="alert">
                {errors.applicableEmploymentStatuses.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">Policy Rules</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {policyCheckboxes.map((item) => (
                <label
                  key={item.name}
                  className="flex items-start gap-2.5 rounded-md border border-border px-3 py-2.5 cursor-pointer hover:bg-muted/30 transition-colors"
                >
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
                    disabled={mutation.isPending}
                    {...register(item.name)}
                  />
                  <span className="flex flex-col">
                    <span className="text-xs font-semibold text-foreground">
                      {item.label}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {item.hint}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-border bg-muted/20 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={mutation.isPending}
            className="gap-1.5"
          >
            {mutation.isPending && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            )}
            {mutation.isPending
              ? isEditMode
                ? "Updating..."
                : "Creating..."
              : isEditMode
                ? "Save Changes"
                : "Create Leave Type"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
