"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ZodError, type z } from "zod";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  applyLeave,
  invalidateLeaveEssQueries,
} from "@/features/hr/leaves/leavesService";
import {
  ApplyLeaveFormSchema,
  buildApplyLeavePayload,
  getLeaveTypeEligibilityHint,
  type ApplyLeaveFormValues,
} from "@/schemas/leave.schema";
import { getLocalTodayIsoDate } from "@/schemas/date.utils";
import type {
  EssLeaveTypeItem,
  LeaveBalanceItem,
  LeaveTypeItem,
} from "@/features/hr/leaves/types";

type ApplyLeaveFormInput = z.input<typeof ApplyLeaveFormSchema>;
export type ApplicableLeaveTypeItem = EssLeaveTypeItem | LeaveTypeItem;

export interface ApplyLeaveModalProps {
  isOpen: boolean;
  leaveTypes: ApplicableLeaveTypeItem[];
  typeMap: Record<string, ApplicableLeaveTypeItem>;
  myBalances: LeaveBalanceItem[];
  employmentStatus?: string | null;
  isLoadingTypes?: boolean;
  isTypesError?: boolean;
  typesError?: unknown;
  onRetryTypes?: () => void;
  onClose: () => void;
}

export function ApplyLeaveModal({
  isOpen,
  leaveTypes,
  typeMap,
  myBalances,
  employmentStatus,
  isLoadingTypes = false,
  isTypesError = false,
  typesError,
  onRetryTypes,
  onClose,
}: ApplyLeaveModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const todayStr = getLocalTodayIsoDate();

  const activeEligibleTypes = React.useMemo(
    () => leaveTypes.filter((t) => t.isActive),
    [leaveTypes],
  );

  const defaultTypeId = React.useMemo(() => {
    const firstEligible = activeEligibleTypes.find(
      (t) => getLeaveTypeEligibilityHint(t, employmentStatus).eligible,
    );
    return (firstEligible || activeEligibleTypes[0])?.id ?? "";
  }, [activeEligibleTypes, employmentStatus]);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors },
  } = useForm<ApplyLeaveFormInput>({
    resolver: zodResolver(ApplyLeaveFormSchema),
    defaultValues: {
      leaveTypeId: "",
      startDate: todayStr,
      endDate: todayStr,
      isHalfDay: false,
      halfDaySession: "FIRST_HALF",
      reason: "",
      attachmentUrl: "",
    },
  });

  React.useEffect(() => {
    if (isOpen) {
      reset({
        leaveTypeId: defaultTypeId,
        startDate: todayStr,
        endDate: todayStr,
        isHalfDay: false,
        halfDaySession: "FIRST_HALF",
        reason: "",
        attachmentUrl: "",
      });
      setServerError(null);
    }
  }, [isOpen, defaultTypeId, todayStr, reset]);

  const watchedLeaveTypeId = watch("leaveTypeId");
  const watchedIsHalfDay = Boolean(watch("isHalfDay"));
  const watchedStartDate = watch("startDate");
  const selectedLeaveType = watchedLeaveTypeId
    ? typeMap[watchedLeaveTypeId] ?? null
    : null;

  const selectedBalance = React.useMemo(() => {
    if (!watchedLeaveTypeId) return null;
    return (
      myBalances.find((b) => b.leaveTypeId === watchedLeaveTypeId) ?? null
    );
  }, [myBalances, watchedLeaveTypeId]);

  const applyMutation = useMutation({
    mutationFn: (values: ApplyLeaveFormInput) => {
      const normalizedValues: ApplyLeaveFormValues = {
        ...values,
        isHalfDay: Boolean(values.isHalfDay),
      };
      const payload = buildApplyLeavePayload(normalizedValues, selectedLeaveType);
      return applyLeave(payload);
    },
    onSuccess: async () => {
      const wasCompOff = selectedLeaveType?.code === "COMP_OFF";
      toast.success("Leave request submitted");
      setServerError(null);
      onClose();
      await invalidateLeaveEssQueries(queryClient, {
        includeCompOff: wasCompOff,
      });
    },
    onError: (err: unknown) => {
      if (err instanceof ZodError) {
        const first = err.issues[0];
        if (first?.path[0]) {
          const field = String(first.path[0]) as keyof ApplyLeaveFormInput;
          setError(field, { message: first.message });
        }
        setServerError(first?.message || "Please verify the leave request fields.");
        return;
      }
      setServerError(getErrorMessage(err));
    },
    onSettled: () => {
      submitLockRef.current = false;
    },
  });

  const onSubmit = (values: ApplyLeaveFormInput) => {
    if (submitLockRef.current || applyMutation.isPending) return;
    setServerError(null);
    submitLockRef.current = true;
    applyMutation.mutate(values);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      disableClose={applyMutation.isPending}
      title="Apply for Leave"
      description="Balance reservation, weekend/holiday exclusions, and cross-year splits are calculated automatically by the server."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3" noValidate>
        {isLoadingTypes && (
          <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground flex items-center gap-2">
            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
            <span>Loading applicable leave types...</span>
          </div>
        )}

        {!isLoadingTypes && isTypesError && (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive flex items-center justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                {typesError
                  ? getErrorMessage(typesError)
                  : "Failed to load applicable leave types."}
              </span>
            </div>
            {onRetryTypes && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs shrink-0"
                onClick={onRetryTypes}
              >
                Retry
              </Button>
            )}
          </div>
        )}

        {!isLoadingTypes &&
          !isTypesError &&
          activeEligibleTypes.length === 0 && (
            <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              No active leave types are currently applicable to your profile.
            </div>
          )}

        {serverError && (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{serverError}</span>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-sm font-medium text-foreground">
              Leave Type *
            </label>
            {selectedBalance && (
              <Badge variant="outline" className="text-[10px] font-mono">
                Available: {selectedBalance.availableBalance}d
                {selectedBalance.pendingDays > 0
                  ? ` (${selectedBalance.pendingDays}d pending)`
                  : ""}
              </Badge>
            )}
          </div>
          <select
            aria-label="Leave Type"
            disabled={
              applyMutation.isPending ||
              Boolean(isLoadingTypes) ||
              Boolean(isTypesError) ||
              activeEligibleTypes.length === 0
            }
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            {...register("leaveTypeId", {
              onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
                const nextType = typeMap[e.target.value];
                if (nextType && !nextType.allowHalfDay) {
                  setValue("isHalfDay", false);
                }
              },
            })}
          >
            <option value="">
              {isLoadingTypes
                ? "Loading leave types..."
                : isTypesError
                  ? "Unable to load leave types"
                  : activeEligibleTypes.length === 0
                    ? "No applicable leave types available"
                    : "Select Leave Type..."}
            </option>
            {activeEligibleTypes.map((t) => {
              const hint = getLeaveTypeEligibilityHint(t, employmentStatus);
              return (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.code})
                  {!hint.eligible && hint.reason ? ` — ${hint.reason}` : ""}
                </option>
              );
            })}
          </select>
          {errors.leaveTypeId?.message && (
            <p className="text-xs text-destructive mt-1">
              {errors.leaveTypeId.message}
            </p>
          )}
        </div>

        {selectedLeaveType && (
          <div className="rounded-md border border-border bg-muted/20 p-2.5 text-[11px] text-muted-foreground space-y-1">
            <div className="flex flex-wrap gap-2">
              <span>{selectedLeaveType.isPaid ? "Paid" : "Unpaid"}</span>
              <span>&bull;</span>
              <span>
                Half-day:{" "}
                {selectedLeaveType.allowHalfDay ? "Allowed" : "Not allowed"}
              </span>
              <span>&bull;</span>
              <span>
                Weekends:{" "}
                {selectedLeaveType.deductWeekends ? "Counted" : "Excluded"}
              </span>
              <span>&bull;</span>
              <span>
                Holidays:{" "}
                {selectedLeaveType.deductHolidays ? "Counted" : "Excluded"}
              </span>
              {selectedLeaveType.allowNegativeBalance && (
                <>
                  <span>&bull;</span>
                  <span>Negative balance allowed</span>
                </>
              )}
              {selectedLeaveType.maxConsecutiveDays && (
                <>
                  <span>&bull;</span>
                  <span>
                    Max consecutive: {selectedLeaveType.maxConsecutiveDays} days
                  </span>
                </>
              )}
              {selectedLeaveType.requiresAttachment && (
                <>
                  <span>&bull;</span>
                  <span className="text-amber-600 font-semibold">
                    Supporting attachment URL required
                  </span>
                </>
              )}
            </div>
            {(() => {
              const hint = getLeaveTypeEligibilityHint(
                selectedLeaveType,
                employmentStatus,
              );
              if (!hint.eligible && hint.reason) {
                return (
                  <p className="text-destructive font-medium">
                    Policy restriction: {hint.reason}
                  </p>
                );
              }
              return null;
            })()}
          </div>
        )}

        {(!selectedLeaveType || selectedLeaveType.allowHalfDay) && (
          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              disabled={applyMutation.isPending}
              {...register("isHalfDay", {
                onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                  if (e.target.checked) {
                    setValue("endDate", watchedStartDate || todayStr, {
                      shouldValidate: true,
                    });
                    setValue("halfDaySession", "FIRST_HALF");
                  }
                },
              })}
            />
            Half-Day Leave (Single Date Only)
          </label>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Start Date"
            type="date"
            disabled={applyMutation.isPending}
            error={errors.startDate?.message}
            {...register("startDate", {
              onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                if (watchedIsHalfDay) {
                  setValue("endDate", e.target.value, { shouldValidate: true });
                }
              },
            })}
          />
          {watchedIsHalfDay ? (
            <div>
              <label className="block text-sm font-medium mb-1">
                Half Day Session
              </label>
              <select
                aria-label="Half Day Session"
                disabled={applyMutation.isPending}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                {...register("halfDaySession")}
              >
                <option value="FIRST_HALF">First Half (Morning)</option>
                <option value="SECOND_HALF">Second Half (Afternoon)</option>
              </select>
              {errors.halfDaySession?.message && (
                <p className="text-xs text-destructive mt-1">
                  {errors.halfDaySession.message}
                </p>
              )}
            </div>
          ) : (
            <Input
              label="End Date"
              type="date"
              min={watchedStartDate}
              disabled={applyMutation.isPending}
              error={errors.endDate?.message}
              {...register("endDate")}
            />
          )}
        </div>

        <Input
          label={
            selectedLeaveType?.requiresAttachment
              ? "Supporting Document URL *"
              : "Supporting Document URL (Optional)"
          }
          type="url"
          placeholder="https://storage.company.com/docs/certificate.pdf"
          disabled={applyMutation.isPending}
          error={errors.attachmentUrl?.message}
          {...register("attachmentUrl")}
        />

        <Textarea
          label="Reason (Min 5 chars)"
          placeholder="Explain the reason for your leave request..."
          disabled={applyMutation.isPending}
          error={errors.reason?.message}
          {...register("reason")}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={applyMutation.isPending}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={
              applyMutation.isPending ||
              Boolean(isLoadingTypes) ||
              Boolean(isTypesError) ||
              activeEligibleTypes.length === 0
            }
            className="gap-1.5"
          >
            {applyMutation.isPending && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            )}
            {applyMutation.isPending ? "Submitting..." : "Submit Leave"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
