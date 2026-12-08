"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CalendarCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  createPayrollPeriod,
  invalidatePayrollPeriodQueries,
  updatePayrollPeriod,
} from "@/features/hr/payroll/payrollPeriodService";
import type { PayrollPeriod } from "@/features/hr/payroll/payrollPeriodTypes";
import {
  buildCreatePayrollPeriodPayload,
  buildUpdatePayrollPeriodPayload,
  getMonthDateBoundsUtc,
  getPayrollPeriodFormDefaults,
  PAYROLL_FREQUENCIES,
  PayrollPeriodFormSchema,
  type PayrollPeriodFormValues,
} from "@/schemas/payrollPeriod.schema";
import {
  ApiError,
  getErrorMessage,
  getErrorStatus,
  mapValidationIssuesToFields,
} from "@/lib/error/apiError";

export interface PayrollPeriodFormModalProps {
  isOpen: boolean;
  editingPeriod: PayrollPeriod | null;
  onClose: () => void;
  onSaved?: (saved: PayrollPeriod) => void;
}

const PERIOD_FIELD_KEYS = [
  "periodName",
  "periodCode",
  "month",
  "year",
  "startDate",
  "endDate",
  "paymentDate",
  "payrollFrequency",
  "notes",
] as const;

const MONTH_OPTIONS = [
  { value: "1", label: "January (1)" },
  { value: "2", label: "February (2)" },
  { value: "3", label: "March (3)" },
  { value: "4", label: "April (4)" },
  { value: "5", label: "May (5)" },
  { value: "6", label: "June (6)" },
  { value: "7", label: "July (7)" },
  { value: "8", label: "August (8)" },
  { value: "9", label: "September (9)" },
  { value: "10", label: "October (10)" },
  { value: "11", label: "November (11)" },
  { value: "12", label: "December (12)" },
];

export function PayrollPeriodFormModal({
  isOpen,
  editingPeriod,
  onClose,
  onSaved,
}: PayrollPeriodFormModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);
  const initializedKeyRef = React.useRef<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [pendingConfirmValues, setPendingConfirmValues] =
    React.useState<PayrollPeriodFormValues | null>(null);

  const isEditMode = Boolean(editingPeriod);
  const isEditableDraft = !editingPeriod || editingPeriod.status === "DRAFT";

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors },
  } = useForm<PayrollPeriodFormValues>({
    resolver: zodResolver(PayrollPeriodFormSchema),
    defaultValues: getPayrollPeriodFormDefaults(editingPeriod),
  });

  const watchedMonth = useWatch({ control, name: "month" });
  const watchedYear = useWatch({ control, name: "year" });

  React.useEffect(() => {
    if (!isOpen) {
      initializedKeyRef.current = null;
      setFormError(null);
      setPendingConfirmValues(null);
      return;
    }
    const key = editingPeriod
      ? `edit:${editingPeriod.id}:v${editingPeriod.version}`
      : "__create__";
    if (initializedKeyRef.current !== key) {
      reset(getPayrollPeriodFormDefaults(editingPeriod), { keepErrors: false });
      setFormError(null);
      setPendingConfirmValues(null);
      initializedKeyRef.current = key;
    }
  }, [isOpen, editingPeriod, reset]);

  const syncDatesFromMonthYear = (nextYear: number, nextMonth: number) => {
    if (isEditMode) return;
    if (!Number.isInteger(nextYear) || !Number.isInteger(nextMonth)) return;
    if (nextYear < 2000 || nextYear > 2100 || nextMonth < 1 || nextMonth > 12) {
      return;
    }
    const bounds = getMonthDateBoundsUtc(nextYear, nextMonth);
    setValue("startDate", bounds.startDate, { shouldValidate: true });
    setValue("endDate", bounds.endDate, { shouldValidate: true });
    setValue("paymentDate", bounds.paymentDate, { shouldValidate: true });
    setValue("periodName", bounds.defaultName, { shouldValidate: true });
  };

  const mutation = useMutation({
    mutationFn: async (values: PayrollPeriodFormValues) => {
      if (editingPeriod) {
        const payload = buildUpdatePayrollPeriodPayload(values);
        return updatePayrollPeriod(editingPeriod.id, payload);
      }
      const payload = buildCreatePayrollPeriodPayload(values);
      return createPayrollPeriod(payload);
    },
    onSuccess: async (saved) => {
      await invalidatePayrollPeriodQueries(queryClient, saved.id);
      toast.success(
        isEditMode
          ? `Payroll period '${saved.periodCode}' updated`
          : `Payroll period '${saved.periodCode}' created`,
      );
      setPendingConfirmValues(null);
      onSaved?.(saved);
      onClose();
    },
    onError: (error: unknown) => {
      setPendingConfirmValues(null);
      const status = getErrorStatus(error);
      const mapped = mapValidationIssuesToFields(error, PERIOD_FIELD_KEYS);
      if (mapped.hasFieldErrors) {
        for (const [field, msg] of Object.entries(mapped.fieldErrors)) {
          if (msg) {
            setError(field as keyof PayrollPeriodFormValues, {
              type: "server",
              message: msg,
            });
          }
        }
        setFormError(
          mapped.unmappedMessages.length > 0
            ? mapped.unmappedMessages[0]
            : null,
        );
        return;
      }

      const rawMessage = getErrorMessage(
        error,
        "Unable to save payroll period.",
      );
      if (status === 409) {
        setFormError(rawMessage);
        return;
      }
      if (status === 400 && error instanceof ApiError) {
        setFormError(rawMessage);
        return;
      }
      toast.error("Failed to save payroll period", { description: rawMessage });
    },
  });

  const executeMutation = async (values: PayrollPeriodFormValues) => {
    if (submitLockRef.current || mutation.isPending) return;
    submitLockRef.current = true;
    setFormError(null);
    try {
      await mutation.mutateAsync(values);
    } catch {
      // Handled in mutation onError
    } finally {
      submitLockRef.current = false;
    }
  };

  const onSubmit = async (values: PayrollPeriodFormValues) => {
    if (!isEditableDraft) {
      setFormError("Only DRAFT payroll periods can be edited.");
      return;
    }
    if (!isEditMode && !pendingConfirmValues) {
      setFormError(null);
      setPendingConfirmValues(values);
      return;
    }
    await executeMutation(values);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        isEditMode
          ? `Edit Draft Period: ${editingPeriod?.periodCode}`
          : "Create Payroll Period"
      }
      description={
        isEditMode
          ? "Update dates, name, or notes for this DRAFT payroll cycle."
          : "Open a new payroll period in DRAFT status for upcoming payroll processing."
      }
      disableClose={mutation.isPending}
      className="max-w-xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      {pendingConfirmValues ? (
        <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4 text-xs">
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 flex items-start gap-3">
              <CalendarCheck className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-sm text-foreground">
                  Confirm New Payroll Period
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  Review the cycle boundaries and payment schedule below before
                  opening this payroll period in <strong>DRAFT</strong> status.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-muted/20 p-4 grid grid-cols-2 gap-3">
              <div>
                <span className="text-muted-foreground block">Period Name</span>
                <strong className="text-foreground">
                  {pendingConfirmValues.periodName}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Period Code</span>
                <strong className="font-mono text-foreground">
                  {pendingConfirmValues.periodCode ||
                    `PR-${pendingConfirmValues.year}-${String(
                      pendingConfirmValues.month,
                    ).padStart(2, "0")} (auto)`}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Cycle Range</span>
                <strong className="font-mono text-foreground">
                  {pendingConfirmValues.startDate} &rarr;{" "}
                  {pendingConfirmValues.endDate}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Payment Date</span>
                <strong className="font-mono text-foreground">
                  {pendingConfirmValues.paymentDate}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">
                  Month / Year
                </span>
                <strong className="text-foreground">
                  {String(pendingConfirmValues.month).padStart(2, "0")} /{" "}
                  {pendingConfirmValues.year}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Frequency</span>
                <strong className="text-foreground">
                  {pendingConfirmValues.payrollFrequency ?? "MONTHLY"}
                </strong>
              </div>
            </div>
          </div>

          <div className="shrink-0 flex items-center justify-end gap-2 px-6 py-3.5 border-t border-border bg-muted/20">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={mutation.isPending}
              onClick={() => setPendingConfirmValues(null)}
            >
              Back to Edit
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={mutation.isPending}
              onClick={() => void executeMutation(pendingConfirmValues)}
              className="gap-1.5"
            >
              {mutation.isPending && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              {mutation.isPending ? "Creating..." : "Confirm & Create Period"}
            </Button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="flex flex-1 min-h-0 flex-col overflow-hidden"
        >
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
            {formError && (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/5 px-3.5 py-2.5 flex items-start gap-2 text-xs text-destructive"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <Input
                label="Period Name"
                required
                placeholder="e.g. July 2026 Monthly Payroll"
                disabled={mutation.isPending || !isEditableDraft}
                error={errors.periodName?.message}
                {...register("periodName")}
              />

              <div className="flex flex-col gap-1.5">
                <Input
                  label="Period Code"
                  optional={!isEditMode}
                  placeholder="Auto (e.g. PR-2026-07)"
                  disabled={mutation.isPending || isEditMode}
                  error={errors.periodCode?.message}
                  {...register("periodCode", {
                    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                      e.target.value = e.target.value.toUpperCase();
                    },
                  })}
                />
                {!isEditMode && (
                  <p className="text-[11px] text-muted-foreground">
                    Leave blank to auto-generate PR-YYYY-MM.
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
              <Select
                label="Month"
                required
                disabled={mutation.isPending || isEditMode}
                error={errors.month?.message}
                options={MONTH_OPTIONS}
                {...register("month", {
                  valueAsNumber: true,
                  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
                    syncDatesFromMonthYear(
                      Number(watchedYear),
                      Number(e.target.value),
                    );
                  },
                })}
              />

              <Input
                label="Year"
                type="number"
                min={2000}
                max={2100}
                required
                disabled={mutation.isPending || isEditMode}
                error={errors.year?.message}
                {...register("year", {
                  valueAsNumber: true,
                  onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                    syncDatesFromMonthYear(
                      Number(e.target.value),
                      Number(watchedMonth),
                    );
                  },
                })}
              />

              <Select
                label="Frequency"
                disabled={mutation.isPending || isEditMode}
                error={errors.payrollFrequency?.message}
                options={PAYROLL_FREQUENCIES.map((f) => ({
                  value: f,
                  label: f,
                }))}
                {...register("payrollFrequency")}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
              <Input
                label="Start Date"
                type="date"
                required
                disabled={mutation.isPending || !isEditableDraft}
                error={errors.startDate?.message}
                {...register("startDate")}
              />
              <Input
                label="End Date"
                type="date"
                required
                disabled={mutation.isPending || !isEditableDraft}
                error={errors.endDate?.message}
                {...register("endDate")}
              />
              <Input
                label="Payment Date"
                type="date"
                required
                disabled={mutation.isPending || !isEditableDraft}
                error={errors.paymentDate?.message}
                {...register("paymentDate")}
              />
            </div>

            <Textarea
              label="Notes"
              optional
              rows={3}
              placeholder="Optional operational remarks for this payroll cycle..."
              disabled={mutation.isPending || !isEditableDraft}
              error={errors.notes?.message}
              {...register("notes")}
            />
          </div>

          <div className="shrink-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 px-6 py-3.5 border-t border-border bg-muted/20">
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
              disabled={mutation.isPending || !isEditableDraft}
              className="gap-1.5"
            >
              {mutation.isPending && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              {isEditMode
                ? mutation.isPending
                  ? "Saving..."
                  : "Save Draft Changes"
                : "Review & Continue"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
