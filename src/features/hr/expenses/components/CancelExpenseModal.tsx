"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  cancelMyExpense,
  invalidateMyExpenseQueries,
} from "@/features/hr/expenses/expensesService";
import type { ExpenseItem } from "@/features/hr/expenses/types";

export interface CancelExpenseModalProps {
  isOpen: boolean;
  expense: ExpenseItem | null;
  onClose: () => void;
}

export function CancelExpenseModal({
  isOpen,
  expense,
  onClose,
}: CancelExpenseModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);

  const cancelMutation = useMutation({
    mutationFn: (id: string) => cancelMyExpense(id),
    onSuccess: async (res) => {
      if (expense?.id) {
        await invalidateMyExpenseQueries(queryClient, { id: expense.id });
      }
      toast.success(res.message);
      onClose();
    },
    onError: (err: unknown) => {
      toast.error("Unable to cancel expense claim", {
        description: getErrorMessage(
          err,
          "Only claims awaiting manager approval can be cancelled.",
        ),
      });
    },
    onSettled: () => {
      submitLockRef.current = false;
    },
  });

  if (!expense) return null;

  const canConfirmCancel = expense.status === "PENDING_MANAGER_APPROVAL";

  const handleConfirm = () => {
    if (!canConfirmCancel || submitLockRef.current || cancelMutation.isPending) {
      return;
    }
    submitLockRef.current = true;
    cancelMutation.mutate(expense.id);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={cancelMutation.isPending ? () => undefined : onClose}
      title="Cancel Expense Claim"
      description="This soft-deletes the claim and removes any uploaded receipt."
      className="max-w-md p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0"
    >
      <div className="px-6 py-5 space-y-4">
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3.5 flex items-start gap-2.5 text-xs">
          <AlertTriangle
            className="h-4 w-4 text-amber-600 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="font-semibold text-foreground">{expense.title}</p>
            <p className="text-muted-foreground">
              Amount:{" "}
              <strong className="font-mono text-foreground">
                {expense.currency} {expense.amount}
              </strong>{" "}
              &bull; Expense Date:{" "}
              <strong className="font-mono text-foreground">
                {expense.expenseDate}
              </strong>
            </p>
            {!canConfirmCancel && (
              <p className="text-destructive font-medium pt-1">
                Only claims in Pending Manager Approval status can be cancelled.
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="px-6 py-3.5 border-t border-border bg-muted/20 flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          disabled={cancelMutation.isPending}
        >
          Keep Claim
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          disabled={!canConfirmCancel || cancelMutation.isPending}
          onClick={handleConfirm}
          className="gap-1.5"
        >
          {cancelMutation.isPending && (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          )}
          {cancelMutation.isPending ? "Cancelling..." : "Confirm Cancellation"}
        </Button>
      </div>
    </Modal>
  );
}
