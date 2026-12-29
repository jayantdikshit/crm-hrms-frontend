"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { ApiError, getErrorMessage } from "@/lib/error/apiError";
import { formatIsoDateToDDMMYYYY } from "@/schemas/date.utils";
import {
  HrExpenseApprovalSchema,
  type HrExpenseApprovalFormValues,
} from "@/schemas/expense.schema";
import {
  invalidateManagerExpenseQueries,
  processManagerExpenseApproval,
} from "@/features/hr/expenses/expensesService";
import type { ExpenseItem } from "@/features/hr/expenses/types";

export interface ManagerExpenseDecisionModalProps {
  isOpen: boolean;
  expense: ExpenseItem | null;
  decision: "APPROVE" | "REJECT";
  onClose: () => void;
  onSuccess?: (updated: ExpenseItem) => void;
}

export function ManagerExpenseDecisionModal({
  isOpen,
  expense,
  decision,
  onClose,
  onSuccess,
}: ManagerExpenseDecisionModalProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const submitLockRef = React.useRef(false);

  const form = useForm<HrExpenseApprovalFormValues>({
    resolver: zodResolver(HrExpenseApprovalSchema),
    defaultValues: {
      decision,
      reason: "",
      remarks: "",
    },
  });

  React.useEffect(() => {
    if (isOpen) {
      submitLockRef.current = false;
      setSubmitError(null);
      form.reset({
        decision,
        reason: "",
        remarks: "",
      });
    }
  }, [isOpen, expense?.id, decision, form]);

  const mutation = useMutation({
    mutationFn: async (values: HrExpenseApprovalFormValues) => {
      if (!expense) {
        throw new Error("No expense claim selected.");
      }
      return processManagerExpenseApproval(expense.id, {
        decision: values.decision,
        reason:
          values.decision === "REJECT" ? values.reason?.trim() : undefined,
        remarks: values.remarks?.trim() || undefined,
      });
    },
    onSuccess: async (updated) => {
      await invalidateManagerExpenseQueries(queryClient, {
        id: updated.id,
        userId: user?.id,
      });
      toast.success(
        updated.status === "PENDING_HR_APPROVAL"
          ? "Expense approved and forwarded to HR for final review."
          : "Expense claim rejected.",
      );
      submitLockRef.current = false;
      onSuccess?.(updated);
      onClose();
    },
    onError: async (error) => {
      submitLockRef.current = false;
      const message = getErrorMessage(
        error,
        "Unable to process manager expense decision.",
      );
      setSubmitError(message);
      toast.error("Manager decision failed", { description: message });
      if (error instanceof ApiError && error.status === 409 && expense) {
        await invalidateManagerExpenseQueries(queryClient, {
          id: expense.id,
          userId: user?.id,
        });
      }
    },
  });

  const handleSubmit = form.handleSubmit((values) => {
    if (submitLockRef.current || mutation.isPending) return;
    submitLockRef.current = true;
    setSubmitError(null);
    mutation.mutate(values);
  });

  if (!expense) return null;

  const isReject = decision === "REJECT";
  const employeeDisplay = expense.employeeName
    ? `${expense.employeeName}${expense.employeeCode ? ` (${expense.employeeCode})` : ""}`
    : expense.employeeCode || expense.employeeId;

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      disableClose={mutation.isPending}
      title={
        isReject
          ? "Reject Expense Claim (Manager)"
          : "Approve Expense Claim (Manager)"
      }
      description={
        isReject
          ? "Provide a clear rejection reason (5–500 characters) for your direct report."
          : "Approve Stage 1 review and forward this claim to HR."
      }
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
            <span>Date: {formatIsoDateToDDMMYYYY(expense.expenseDate)}</span>
            {expense.branchName ? (
              <span>Branch: {expense.branchName}</span>
            ) : null}
          </div>
        </div>

        {isReject && (
          <div className="space-y-1.5">
            <label
              htmlFor="manager-expense-reject-reason"
              className="block text-xs font-medium text-foreground"
            >
              Rejection Reason <span className="text-destructive">*</span>
            </label>
            <Textarea
              id="manager-expense-reject-reason"
              rows={3}
              maxLength={500}
              disabled={mutation.isPending}
              placeholder="Explain why this expense claim is rejected (minimum 5 characters)..."
              {...form.register("reason")}
            />
            {form.formState.errors.reason && (
              <p className="text-xs text-destructive">
                {form.formState.errors.reason.message}
              </p>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="manager-expense-decision-remarks"
            className="block text-xs font-medium text-foreground"
          >
            Manager Remarks (Optional)
          </label>
          <Textarea
            id="manager-expense-decision-remarks"
            rows={2}
            maxLength={500}
            disabled={mutation.isPending}
            placeholder="Optional review notes for HR or employee..."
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
            variant={isReject ? "destructive" : "default"}
            disabled={mutation.isPending}
            className="gap-1.5"
          >
            {mutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : isReject ? (
              <XCircle className="h-3.5 w-3.5" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            {mutation.isPending
              ? isReject
                ? "Rejecting..."
                : "Approving..."
              : isReject
                ? "Confirm Reject"
                : "Confirm Approve"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
