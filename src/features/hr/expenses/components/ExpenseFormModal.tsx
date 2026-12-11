"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Paperclip, UploadCloud, X } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  createMyExpense,
  invalidateMyExpenseQueries,
  updateMyExpense,
} from "@/features/hr/expenses/expensesService";
import type { ExpenseItem } from "@/features/hr/expenses/types";
import { getLocalTodayIsoDate } from "@/schemas/date.utils";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  EXPENSE_LIMITS,
  ExpenseFormSchema,
  SUPPORTED_EXPENSE_CURRENCIES,
  validateReceiptFile,
  type ExpenseFormValues,
} from "@/schemas/expense.schema";

export interface ExpenseFormModalProps {
  isOpen: boolean;
  editingExpense: ExpenseItem | null;
  onClose: () => void;
}

export function ExpenseFormModal({
  isOpen,
  editingExpense,
  onClose,
}: ExpenseFormModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [receiptFile, setReceiptFile] = React.useState<File | null>(null);
  const [receiptError, setReceiptError] = React.useState<string | null>(null);

  const isEdit = Boolean(editingExpense);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ExpenseFormValues>({
    resolver: zodResolver(ExpenseFormSchema),
    defaultValues: {
      title: "",
      category: "MEALS",
      amount: 0,
      currency: "INR",
      expenseDate: getLocalTodayIsoDate(),
      description: "",
    },
  });

  React.useEffect(() => {
    if (!isOpen) return;
    setReceiptFile(null);
    setReceiptError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    if (editingExpense) {
      reset({
        title: editingExpense.title,
        category: editingExpense.category,
        amount: Number(editingExpense.amount),
        currency: (SUPPORTED_EXPENSE_CURRENCIES as readonly string[]).includes(
          editingExpense.currency,
        )
          ? (editingExpense.currency as ExpenseFormValues["currency"])
          : "INR",
        expenseDate: editingExpense.expenseDate,
        description: editingExpense.description ?? "",
      });
    } else {
      reset({
        title: "",
        category: "MEALS",
        amount: undefined as unknown as number,
        currency: "INR",
        expenseDate: getLocalTodayIsoDate(),
        description: "",
      });
    }
  }, [isOpen, editingExpense, reset]);

  const mutation = useMutation({
    mutationFn: async (values: ExpenseFormValues) => {
      if (editingExpense) {
        return updateMyExpense(editingExpense.id, values, receiptFile);
      }
      return createMyExpense(values, receiptFile);
    },
    onSuccess: async (saved) => {
      await invalidateMyExpenseQueries(queryClient, { id: saved.id });
      toast.success(
        isEdit
          ? "Expense claim updated successfully"
          : "Expense claim submitted for manager approval",
      );
      onClose();
    },
    onError: (err: unknown) => {
      toast.error(
        isEdit ? "Failed to update expense claim" : "Failed to submit expense claim",
        {
          description: getErrorMessage(
            err,
            "Please review the expense fields and receipt requirements.",
          ),
        },
      );
    },
    onSettled: () => {
      submitLockRef.current = false;
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setReceiptFile(null);
      setReceiptError(null);
      return;
    }
    const validationError = validateReceiptFile(file);
    if (validationError) {
      setReceiptFile(null);
      setReceiptError(validationError);
      e.target.value = "";
      return;
    }
    setReceiptError(null);
    setReceiptFile(file);
  };

  const clearSelectedFile = () => {
    setReceiptFile(null);
    setReceiptError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const onSubmit = handleSubmit((values) => {
    if (submitLockRef.current || mutation.isPending) return;
    if (receiptFile) {
      const err = validateReceiptFile(receiptFile);
      if (err) {
        setReceiptError(err);
        return;
      }
    }
    submitLockRef.current = true;
    mutation.mutate(values);
  });

  return (
    <Modal
      isOpen={isOpen}
      onClose={mutation.isPending ? () => undefined : onClose}
      title={isEdit ? "Edit Expense Claim" : "Submit Expense Claim"}
      description={
        isEdit
          ? "Modify claim details while still awaiting manager approval."
          : "Submit a reimbursable expense claim (dated within the last 90 days)."
      }
      className="max-w-xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <form
        onSubmit={onSubmit}
        className="flex flex-1 min-h-0 flex-col overflow-hidden"
        noValidate
      >
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <Input
            label="Expense Title"
            placeholder="e.g., Client Travel Cab"
            required
            error={errors.title?.message}
            disabled={mutation.isPending}
            {...register("title")}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Category"
              required
              error={errors.category?.message}
              disabled={mutation.isPending}
              options={EXPENSE_CATEGORIES.map((cat) => ({
                value: cat,
                label: EXPENSE_CATEGORY_LABELS[cat],
              }))}
              {...register("category")}
            />

            <Input
              label="Expense Date"
              type="date"
              max={getLocalTodayIsoDate()}
              required
              description={`Within ${EXPENSE_LIMITS.MAX_SUBMISSION_AGE_DAYS} days; not future-dated`}
              error={errors.expenseDate?.message}
              disabled={mutation.isPending}
              {...register("expenseDate")}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <Input
                label="Amount"
                type="number"
                step="0.01"
                min={EXPENSE_LIMITS.MIN_AMOUNT}
                max={EXPENSE_LIMITS.MAX_AMOUNT}
                placeholder="0.00"
                required
                description="Up to 2 decimal places"
                error={errors.amount?.message}
                disabled={mutation.isPending}
                {...register("amount")}
              />
            </div>

            <Select
              label="Currency"
              error={errors.currency?.message}
              disabled={mutation.isPending}
              options={SUPPORTED_EXPENSE_CURRENCIES.map((cur) => ({
                value: cur,
                label: cur,
              }))}
              {...register("currency")}
            />
          </div>

          <Textarea
            label="Description / Business Purpose"
            optional
            placeholder="Provide brief business context or invoice reference..."
            rows={3}
            error={errors.description?.message}
            disabled={mutation.isPending}
            {...register("description")}
          />

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground block">
              Receipt Attachment{" "}
              <span className="text-muted-foreground font-normal">
                (Optional — PDF, JPEG, or PNG, max 5 MB)
              </span>
            </label>
            <div className="rounded-lg border border-dashed border-border bg-muted/20 p-3 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
                  onChange={handleFileChange}
                  disabled={mutation.isPending}
                  className="text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-border file:text-xs file:font-semibold file:bg-background file:text-foreground hover:file:bg-accent cursor-pointer"
                />
                {receiptFile && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs gap-1 text-muted-foreground"
                    onClick={clearSelectedFile}
                    disabled={mutation.isPending}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Remove
                  </Button>
                )}
              </div>

              {receiptFile ? (
                <div className="flex items-center gap-2 text-xs text-foreground">
                  <UploadCloud className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span className="truncate font-medium">{receiptFile.name}</span>
                  <span className="text-muted-foreground shrink-0">
                    ({(receiptFile.size / 1024).toFixed(1)} KB)
                  </span>
                </div>
              ) : isEdit && editingExpense?.receipt ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Paperclip className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    Existing receipt: <strong>{editingExpense.receipt.fileName}</strong>{" "}
                    (uploading a new file replaces it)
                  </span>
                </div>
              ) : null}

              {receiptError && (
                <p className="text-xs font-medium text-destructive">
                  {receiptError}
                </p>
              )}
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
              ? isEdit
                ? "Saving..."
                : "Submitting..."
              : isEdit
                ? "Save Changes"
                : "Submit Expense"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
