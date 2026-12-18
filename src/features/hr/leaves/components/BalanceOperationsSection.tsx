"use client";

import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AsyncEmployeeSelect } from "@/features/hr/shared/components/AsyncEmployeeSelect";
import {
  adjustLeaveBalance,
  allocateLeaveBalance,
  invalidateLeaveEssQueries,
} from "@/features/hr/leaves/leavesService";
import {
  AdjustBalanceFormSchema,
  AllocateBalanceFormSchema,
} from "@/schemas/leave.schema";
import type { LeaveTypeItem } from "@/features/hr/leaves/types";
import { getErrorMessage } from "@/lib/error/apiError";

export function filterAllocatableLeaveTypes(
  leaveTypes: LeaveTypeItem[],
): LeaveTypeItem[] {
  return leaveTypes.filter(
    (lt) => lt.isActive === true && lt.annualAllocation >= 0.5,
  );
}

export interface BalanceOperationsSectionProps {
  leaveTypes: LeaveTypeItem[];
  defaultYear: number;
  canAllocate: boolean;
  canAdjust: boolean;
  canLookupEmployees: boolean;
  canResolveById: boolean;
  onSuccess?: () => void;
}

type AllocateFormInput = z.input<typeof AllocateBalanceFormSchema>;
type AdjustFormInput = z.input<typeof AdjustBalanceFormSchema>;

export function BalanceOperationsSection({
  leaveTypes,
  defaultYear,
  canAllocate,
  canAdjust,
  canLookupEmployees,
  canResolveById,
  onSuccess,
}: BalanceOperationsSectionProps) {
  if (!canAllocate && !canAdjust) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {canAllocate && (
        <AllocateBalanceCard
          leaveTypes={leaveTypes}
          defaultYear={defaultYear}
          canLookupEmployees={canLookupEmployees}
          canResolveById={canResolveById}
          onSuccess={onSuccess}
        />
      )}
      {canAdjust && (
        <AdjustBalanceCard
          leaveTypes={leaveTypes}
          defaultYear={defaultYear}
          canLookupEmployees={canLookupEmployees}
          canResolveById={canResolveById}
          onSuccess={onSuccess}
        />
      )}
    </div>
  );
}

interface CardSharedProps {
  leaveTypes: LeaveTypeItem[];
  defaultYear: number;
  canLookupEmployees: boolean;
  canResolveById: boolean;
  onSuccess?: () => void;
}

function AllocateBalanceCard({
  leaveTypes,
  defaultYear,
  canLookupEmployees,
  canResolveById,
  onSuccess,
}: CardSharedProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const allocatableLeaveTypes = React.useMemo(
    () => filterAllocatableLeaveTypes(leaveTypes),
    [leaveTypes],
  );

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<AllocateFormInput>({
    resolver: zodResolver(AllocateBalanceFormSchema),
    defaultValues: {
      employeeId: "",
      leaveTypeId: "",
      year: defaultYear,
      days: 0,
      carriedForwardDays: 0,
      isProRata: false,
      remarks: "",
    },
  });

  const watchedLeaveTypeId = watch("leaveTypeId");
  const watchedIsProRata = Boolean(watch("isProRata"));
  const selectedLeaveType = React.useMemo(
    () =>
      allocatableLeaveTypes.find((lt) => lt.id === watchedLeaveTypeId) ?? null,
    [allocatableLeaveTypes, watchedLeaveTypeId],
  );

  React.useEffect(() => {
    setValue("year", defaultYear);
  }, [defaultYear, setValue]);

  const allocateMutation = useMutation({
    mutationFn: (rawValues: AllocateFormInput) => {
      const values = AllocateBalanceFormSchema.parse(rawValues);
      return allocateLeaveBalance({
        employeeId: values.employeeId,
        leaveTypeId: values.leaveTypeId,
        year: values.year,
        days: values.days,
        carriedForwardDays: values.carriedForwardDays,
        isProRata: values.isProRata,
        ...(values.remarks ? { remarks: values.remarks } : {}),
      });
    },
    onSuccess: async (_, rawValues) => {
      const values = AllocateBalanceFormSchema.parse(rawValues);
      toast.success("Leave balance allocated");
      setServerError(null);
      reset({
        employeeId: values.employeeId,
        leaveTypeId: "",
        year: values.year,
        days: 0,
        carriedForwardDays: 0,
        isProRata: false,
        remarks: "",
      });
      await invalidateLeaveEssQueries(queryClient);
      onSuccess?.();
    },
    onError: (err: unknown) => {
      setServerError(getErrorMessage(err));
    },
    onSettled: () => {
      submitLockRef.current = false;
    },
  });

  const onSubmit = handleSubmit((values) => {
    if (submitLockRef.current || allocateMutation.isPending) return;
    setServerError(null);
    submitLockRef.current = true;
    allocateMutation.mutate(values);
  });

  return (
    <Card className="p-4 border-border">
      <h3 className="text-sm font-bold mb-3">Allocate Leave Grant</h3>
      <form onSubmit={onSubmit} className="space-y-3">
        {serverError && (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{serverError}</span>
          </div>
        )}

        <div>
          <Controller
            control={control}
            name="employeeId"
            render={({ field }) => (
              <AsyncEmployeeSelect
                ariaLabel="Select employee for leave grant"
                required
                allowClear={false}
                purpose="leaves"
                canResolveById={canResolveById}
                value={field.value}
                onChange={field.onChange}
                placeholder="Select Employee..."
                searchPlaceholder="Search employee by name or code..."
                enabled={canLookupEmployees}
              />
            )}
          />
          {errors.employeeId?.message && (
            <p className="text-[11px] text-destructive mt-1">
              {String(errors.employeeId.message)}
            </p>
          )}
        </div>

        <div>
          <select
            {...register("leaveTypeId", {
              onChange: (e) => {
                const nextType = allocatableLeaveTypes.find(
                  (lt) => lt.id === e.target.value,
                );
                if (!nextType) {
                  setValue("days", 0, { shouldValidate: false });
                  setValue("carriedForwardDays", 0, { shouldValidate: false });
                  return;
                }
                const currentDays = Number(watch("days"));
                const nextDays =
                  !watchedIsProRata ||
                  !Number.isFinite(currentDays) ||
                  currentDays < 0.5 ||
                  currentDays > nextType.annualAllocation
                    ? nextType.annualAllocation
                    : currentDays;
                setValue("days", nextDays, {
                  shouldValidate: true,
                });
                if (!nextType.isCarryForwardEnabled) {
                  setValue("carriedForwardDays", 0, { shouldValidate: true });
                } else if (
                  nextType.maxCarryForwardDays > 0 &&
                  Number(watch("carriedForwardDays")) >
                    nextType.maxCarryForwardDays
                ) {
                  setValue("carriedForwardDays", nextType.maxCarryForwardDays, {
                    shouldValidate: true,
                  });
                }
              },
            })}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
          >
            <option value="">Select Leave Type...</option>
            {allocatableLeaveTypes.map((lt) => (
              <option key={lt.id} value={lt.id}>
                {lt.name} ({lt.code}) — {lt.annualAllocation}d/yr
              </option>
            ))}
          </select>
          {errors.leaveTypeId?.message && (
            <p className="text-[11px] text-destructive mt-1">
              {String(errors.leaveTypeId.message)}
            </p>
          )}
          <p className="text-[11px] text-muted-foreground mt-1">
            {selectedLeaveType ? (
              <>
                Standard annual entitlement: {selectedLeaveType.annualAllocation}{" "}
                days &bull; Carry forward:{" "}
                {!selectedLeaveType.isCarryForwardEnabled
                  ? "Disabled"
                  : selectedLeaveType.maxCarryForwardDays > 0
                    ? `Max ${selectedLeaveType.maxCarryForwardDays} days`
                    : "Unlimited"}
              </>
            ) : (
              "Unpaid or zero-allocation Leave Types do not require normal leave balance allocation."
            )}
          </p>
          {selectedLeaveType && (
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Unpaid or zero-allocation Leave Types do not require normal leave balance allocation.
            </p>
          )}
        </div>

        <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
          <input
            type="checkbox"
            {...register("isProRata", {
              onChange: (e) => {
                if (!e.target.checked && selectedLeaveType) {
                  setValue("days", selectedLeaveType.annualAllocation, {
                    shouldValidate: true,
                  });
                }
              },
            })}
            className="h-3.5 w-3.5 rounded border-input"
          />
          <span>Pro-rata allocation (mid-year joiner or custom grant)</span>
        </label>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <Input
              label="Year"
              type="number"
              min={2000}
              max={2100}
              step={1}
              {...register("year")}
            />
            {errors.year?.message && (
              <p className="text-[11px] text-destructive mt-1">
                {String(errors.year.message)}
              </p>
            )}
          </div>
          <div>
            <Input
              label="Days"
              type="number"
              step="0.5"
              min={0.5}
              max={365}
              {...register("days")}
            />
            {errors.days?.message && (
              <p className="text-[11px] text-destructive mt-1">
                {String(errors.days.message)}
              </p>
            )}
          </div>
          <div>
            <Input
              label="Carry Fwd"
              type="number"
              step="0.5"
              min={0}
              max={
                selectedLeaveType
                  ? !selectedLeaveType.isCarryForwardEnabled
                    ? 0
                    : selectedLeaveType.maxCarryForwardDays > 0
                      ? selectedLeaveType.maxCarryForwardDays
                      : 365
                  : 365
              }
              {...register("carriedForwardDays")}
            />
            {errors.carriedForwardDays?.message && (
              <p className="text-[11px] text-destructive mt-1">
                {String(errors.carriedForwardDays.message)}
              </p>
            )}
          </div>
        </div>

        <div>
          <Input
            label="Remarks"
            maxLength={500}
            placeholder="Optional grant note or pro-rata calculation basis"
            {...register("remarks")}
          />
          {errors.remarks?.message && (
            <p className="text-[11px] text-destructive mt-1">
              {String(errors.remarks.message)}
            </p>
          )}
        </div>

        <Button
          type="submit"
          size="sm"
          disabled={allocateMutation.isPending}
          className="gap-1.5"
        >
          {allocateMutation.isPending && (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          )}
          {allocateMutation.isPending ? "Allocating..." : "Allocate Balance"}
        </Button>
      </form>
    </Card>
  );
}

function AdjustBalanceCard({
  leaveTypes,
  defaultYear,
  canLookupEmployees,
  canResolveById,
  onSuccess,
}: CardSharedProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<AdjustFormInput>({
    resolver: zodResolver(AdjustBalanceFormSchema),
    defaultValues: {
      employeeId: "",
      leaveTypeId: "",
      year: defaultYear,
      adjustmentType: "CREDIT",
      days: 1,
      reason: "",
    },
  });

  React.useEffect(() => {
    setValue("year", defaultYear);
  }, [defaultYear, setValue]);

  const adjustMutation = useMutation({
    mutationFn: (rawValues: AdjustFormInput) => {
      const values = AdjustBalanceFormSchema.parse(rawValues);
      return adjustLeaveBalance({
        employeeId: values.employeeId,
        leaveTypeId: values.leaveTypeId,
        year: values.year,
        adjustmentType: values.adjustmentType,
        days: values.days,
        reason: values.reason,
      });
    },
    onSuccess: async (_, rawValues) => {
      const values = AdjustBalanceFormSchema.parse(rawValues);
      toast.success("Leave balance adjusted");
      setServerError(null);
      reset({
        employeeId: values.employeeId,
        leaveTypeId: values.leaveTypeId,
        year: values.year,
        adjustmentType: values.adjustmentType,
        days: 1,
        reason: "",
      });
      await invalidateLeaveEssQueries(queryClient);
      onSuccess?.();
    },
    onError: (err: unknown) => {
      setServerError(getErrorMessage(err));
    },
    onSettled: () => {
      submitLockRef.current = false;
    },
  });

  const onSubmit = handleSubmit((values) => {
    if (submitLockRef.current || adjustMutation.isPending) return;
    setServerError(null);
    submitLockRef.current = true;
    adjustMutation.mutate(values);
  });

  return (
    <Card className="p-4 border-border">
      <h3 className="text-sm font-bold mb-3">
        Credit / Debit Balance Adjustment
      </h3>
      <form onSubmit={onSubmit} className="space-y-3">
        {serverError && (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{serverError}</span>
          </div>
        )}

        <div>
          <Controller
            control={control}
            name="employeeId"
            render={({ field }) => (
              <AsyncEmployeeSelect
                ariaLabel="Select employee for leave balance adjustment"
                required
                allowClear={false}
                purpose="leaves"
                canResolveById={canResolveById}
                value={field.value}
                onChange={field.onChange}
                placeholder="Select Employee..."
                searchPlaceholder="Search employee by name or code..."
                enabled={canLookupEmployees}
              />
            )}
          />
          {errors.employeeId?.message && (
            <p className="text-[11px] text-destructive mt-1">
              {String(errors.employeeId.message)}
            </p>
          )}
        </div>

        <div>
          <select
            {...register("leaveTypeId")}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
          >
            <option value="">Select Leave Type...</option>
            {leaveTypes.map((lt) => (
              <option key={lt.id} value={lt.id}>
                {lt.name} ({lt.code})
              </option>
            ))}
          </select>
          {errors.leaveTypeId?.message && (
            <p className="text-[11px] text-destructive mt-1">
              {String(errors.leaveTypeId.message)}
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-xs font-medium mb-1">Action</label>
            <select
              {...register("adjustmentType")}
              className="flex h-9 w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
            >
              <option value="CREDIT">CREDIT (+)</option>
              <option value="DEBIT">DEBIT (-)</option>
            </select>
          </div>
          <div>
            <Input
              label="Year"
              type="number"
              min={2000}
              max={2100}
              step={1}
              {...register("year")}
            />
            {errors.year?.message && (
              <p className="text-[11px] text-destructive mt-1">
                {String(errors.year.message)}
              </p>
            )}
          </div>
          <div>
            <Input
              label="Days"
              type="number"
              step="0.5"
              min={0.5}
              max={365}
              {...register("days")}
            />
            {errors.days?.message && (
              <p className="text-[11px] text-destructive mt-1">
                {String(errors.days.message)}
              </p>
            )}
          </div>
        </div>

        <div>
          <Input
            label="Audit Reason (Min 5 chars)"
            maxLength={500}
            placeholder="Reason for manual credit or debit..."
            {...register("reason")}
          />
          {errors.reason?.message && (
            <p className="text-[11px] text-destructive mt-1">
              {String(errors.reason.message)}
            </p>
          )}
        </div>

        <Button
          type="submit"
          size="sm"
          disabled={adjustMutation.isPending}
          className="gap-1.5"
        >
          {adjustMutation.isPending && (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          )}
          {adjustMutation.isPending ? "Applying..." : "Apply Adjustment"}
        </Button>
      </form>
    </Card>
  );
}
