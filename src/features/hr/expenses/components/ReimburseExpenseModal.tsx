"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Banknote, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, getErrorMessage } from "@/lib/error/apiError";
import {
  ReimburseExpenseSchema,
  type ReimburseExpenseFormValues,
} from "@/schemas/expense.schema";
import {
  invalidateHrExpenseQueries,
  markExpenseReimbursed,
} from "@/features/hr/expenses/expensesService";
import type { ExpenseItem } from "@/features/hr/expenses/types";

export interface ReimburseExpenseModalProps {
  isOpen: boolean;
  expense: ExpenseItem | null;
  onClose: () => void;
  onSuccess?: (updated: ExpenseItem) => void;
}

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function ReimburseExpenseModal({
  isOpen,
  expense,
  onClose,
  onSuccess,
}: ReimburseExpenseModalProps) {
  const queryClient = useQueryClient();
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const form = useForm<ReimburseExpenseFormValues>({
    resolver: zodResolver(ReimburseExpenseSchema) as never,
    defaultValues: {
      paidAmount: expense ? Number(expense.amount) : 0,
      reimbursementDate: getTodayIsoDate(),
      paymentReference: "",
      remarks: "",
    },
  });

  React.useEffect(() => {
    if (isOpen && expense) {
      setSubmitError(null);
      form.reset({
        paidAmount: Number(expense.amount),
        reimbursementDate: getTodayIsoDate(),
        paymentReference: "",
        remarks: "",
      });
    }
  }, [isOpen, expense, form]);

  const mutation = useMutation({
    mutationFn: async (values: ReimburseExpenseFormValues) => {
      if (!expense) {
        throw new Error("No expense claim selected.");
      }
      return markExpenseReimbursed(expense.id, {
        paidAmount: Number(values.paidAmount),
        reimbursementDate: values.reimbursementDate,
        paymentReference: values.paymentReference.trim(),
        remarks: values.remarks?.trim() || undefined,
      });
    },
    onSuccess: async (updated) => {
      await invalidateHrExpenseQueries(queryClient, { id: updated.id });
      toast.success("Expense claim marked as PAID.");
      onSuccess?.(updated);
      onClose();
    },
    onError: async (error) => {
      const message = getErrorMessage(
        error,
        "Unable to record reimbursement payment.",
      );
      setSubmitError(message);
      if (error instanceof ApiError && error.status === 409 && expense) {
        await invalidateHrExpenseQueries(queryClient, { id: expense.id });
      }
    },
  });

  const handleSubmit = form.handleSubmit((values) => {
    if (mutation.isPending || !expense) return;

    const expectedAmount = Number(expense.amount);
    if (
      !Number.isFinite(expectedAmount) ||
      Math.round(Number(values.paidAmount) * 100) !==
        Math.round(expectedAmount * 100)
    ) {
      form.setError("paidAmount", {
        type: "manual",
        message: `Paid amount must exactly equal ${expense.currency} ${expense.amount}. Partial or excess reimbursement is not supported.`,
      });
      return;
    }

    if (values.reimbursementDate < expense.expenseDate) {
      form.setError("reimbursementDate", {
        type: "manual",
        message: `Reimbursement date cannot be earlier than expense date (${expense.expenseDate}).`,
      });
      return;
    }

    setSubmitError(null);
    mutation.mutate(values);
  });

  if (!expense) return null;

  const employeeDisplay = expense.employeeName
    ? `${expense.employeeName}${expense.employeeCode ? ` (${expense.employeeCode})` : ""}`
    : expense.employeeCode || expense.employeeId;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      disableClose={mutation.isPending}
      title="Mark Expense Reimbursed (Paid)"
      description="Record full settlement details for this HR-approved expense claim."
      className="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {submitError && (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/5 px-3.5 py-2.5 flex items-start gap-2 text-xs text-destructive"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{submitError}</span>
          </div>
        )}

        <div className="rounded-lg border border-border bg-muted/20 p-3.5 space-y-1 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-sm text-foreground">
              {expense.title}
            </span>
            <span className="font-mono font-bold text-sm text-foreground">
              {expense.currency} {expense.amount}
            </span>
          </div>
          <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
            <span>Employee: {employeeDisplay}</span>
            <span>Expense Date: {expense.expenseDate}</span>
            {expense.branchName ? <span>Branch: {expense.branchName}</span> : null}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor="reimburse-paid-amount"
              className="block text-xs font-medium text-foreground"
            >
              Paid Amount ({expense.currency}){" "}
              <span className="text-destructive">*</span>
            </label>
            <Input
              id="reimburse-paid-amount"
              type="number"
              step="0.01"
              disabled={mutation.isPending}
              {...form.register("paidAmount")}
            />
            {form.formState.errors.paidAmount && (
              <p className="text-xs text-destructive">
                {form.formState.errors.paidAmount.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="reimburse-date"
              className="block text-xs font-medium text-foreground"
            >
              Reimbursement Date <span className="text-destructive">*</span>
            </label>
            <Input
              id="reimburse-date"
              type="date"
              max={getTodayIsoDate()}
              min={expense.expenseDate}
              disabled={mutation.isPending}
              {...form.register("reimbursementDate")}
            />
            {form.formState.errors.reimbursementDate && (
              <p className="text-xs text-destructive">
                {form.formState.errors.reimbursementDate.message}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="reimburse-payment-ref"
            className="block text-xs font-medium text-foreground"
          >
            Payment Reference <span className="text-destructive">*</span>
          </label>
          <Input
            id="reimburse-payment-ref"
            type="text"
            maxLength={100}
            disabled={mutation.isPending}
            placeholder="e.g., NEFT-20261229-98412"
            {...form.register("paymentReference")}
          />
          {form.formState.errors.paymentReference && (
            <p className="text-xs text-destructive">
              {form.formState.errors.paymentReference.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="reimburse-remarks"
            className="block text-xs font-medium text-foreground"
          >
            Remarks (Optional)
          </label>
          <Textarea
            id="reimburse-remarks"
            rows={2}
            maxLength={500}
            disabled={mutation.isPending}
            placeholder="Optional settlement or bank payout notes..."
            {...form.register("remarks")}
          />
          {form.formState.errors.remarks && (
            <p className="text-xs text-destructive">
              {form.formState.errors.remarks.message}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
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
            {mutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Banknote className="h-3.5 w-3.5" />
            )}
            {mutation.isPending ? "Recording Payout..." : "Confirm Paid"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
