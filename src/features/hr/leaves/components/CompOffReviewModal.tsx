"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Info, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { CompOffItem } from "@/features/hr/leaves/types";
import {
  invalidateCompOffQueries,
  reviewCompOff,
} from "@/features/hr/leaves/leavesService";
import { mapCompOffReviewError } from "@/features/hr/leaves/compOffErrorMapper";
import {
  buildReviewCompOffPayload,
  COMP_OFF_EARNED_DAYS_OPTIONS,
  COMP_OFF_REMARKS_MAX_LENGTH,
  resolveDefaultCompOffReviewDays,
  ReviewCompOffFormSchema,
  type ReviewCompOffFormValues,
} from "@/schemas/comp-off.schema";
import { cn } from "@/utils/cn";

export interface CompOffReviewIntent {
  claim: CompOffItem;
  initialDecision: "APPROVED" | "REJECTED";
}

export interface CompOffReviewModalProps {
  intent: CompOffReviewIntent | null;
  employeeLabel: string;
  myEmployeeId: string | null;
  onClose: () => void;
}

export function CompOffReviewModal({
  intent,
  employeeLabel,
  myEmployeeId,
  onClose,
}: CompOffReviewModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);

  const claim = intent?.claim ?? null;
  const isSelfClaim = Boolean(
    claim && myEmployeeId && claim.employeeId === myEmployeeId,
  );
  const isNotPending = Boolean(claim && claim.status !== "PENDING");

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors },
  } = useForm<ReviewCompOffFormValues>({
    resolver: zodResolver(ReviewCompOffFormSchema),
    defaultValues: {
      status: intent?.initialDecision ?? "APPROVED",
      earnedDays: resolveDefaultCompOffReviewDays(claim?.earnedDays),
      remarks: "",
    },
  });

  React.useEffect(() => {
    if (intent) {
      reset({
        status: intent.initialDecision,
        earnedDays: resolveDefaultCompOffReviewDays(intent.claim.earnedDays),
        remarks: "",
      });
    }
  }, [intent, reset]);

  const status = watch("status");
  const earnedDays = watch("earnedDays");

  const mutation = useMutation({
    mutationFn: async (values: ReviewCompOffFormValues) => {
      if (!claim) {
        throw new Error("No comp-off claim selected");
      }
      const payload = buildReviewCompOffPayload(values);
      return reviewCompOff(claim.id, payload);
    },
    onSuccess: async (updated) => {
      await invalidateCompOffQueries(queryClient, {
        id: updated.id,
        includeLeaveBalances: true,
      });
      toast.success(
        updated.status === "APPROVED"
          ? `Approved ${updated.earnedDays} day(s) Comp-Off and credited COMP_OFF balance`
          : "Comp-Off claim rejected",
      );
      onClose();
    },
    onError: (err: unknown) => {
      const mapped = mapCompOffReviewError(err);
      (
        Object.entries(mapped.fieldErrors) as Array<
          [keyof ReviewCompOffFormValues, string | undefined]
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

  if (!intent || !claim) return null;

  const reviewBlocked = isSelfClaim || isNotPending;

  const onSubmit = handleSubmit((values) => {
    if (reviewBlocked || submitLockRef.current || mutation.isPending) return;
    submitLockRef.current = true;
    mutation.mutate(values);
  });

  return (
    <Modal
      isOpen={Boolean(intent)}
      onClose={onClose}
      title={
        status === "APPROVED"
          ? "Approve Comp-Off Claim"
          : "Reject Comp-Off Claim"
      }
      description={`${employeeLabel} · Worked on ${claim.attendanceDate} (${claim.overtimeMinutes} mins)`}
      disableClose={mutation.isPending}
      className="max-w-lg p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <form
        onSubmit={onSubmit}
        className="flex flex-1 min-h-0 flex-col"
        noValidate
      >
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {isSelfClaim && (
            <div
              className="rounded-md border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-destructive"
              role="alert"
            >
              <AlertTriangle
                className="h-4 w-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Self-review is not permitted. Employees cannot approve or reject
                their own Comp-Off claims.
              </span>
            </div>
          )}

          {isNotPending && (
            <div
              className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300"
              role="alert"
            >
              <AlertTriangle
                className="h-4 w-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                This claim already has status <strong>{claim.status}</strong>{" "}
                and cannot be reviewed again.
              </span>
            </div>
          )}

          <div className="rounded-md border border-border bg-muted/20 p-3 space-y-1 text-xs">
            <div className="flex items-center justify-between text-muted-foreground">
              <span>Employee Justification</span>
              <span className="font-mono">
                Claimed: {claim.earnedDays}d ({claim.overtimeMinutes}m)
              </span>
            </div>
            <p className="text-sm text-foreground">{claim.reason}</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">
              Decision
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={mutation.isPending || reviewBlocked}
                onClick={() =>
                  setValue("status", "APPROVED", { shouldValidate: true })
                }
                className={cn(
                  "flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold transition-colors",
                  status === "APPROVED"
                    ? "border-emerald-600 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-border bg-background text-muted-foreground hover:bg-muted/40",
                )}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Approve
              </button>
              <button
                type="button"
                disabled={mutation.isPending || reviewBlocked}
                onClick={() =>
                  setValue("status", "REJECTED", { shouldValidate: true })
                }
                className={cn(
                  "flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold transition-colors",
                  status === "REJECTED"
                    ? "border-rose-600 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                    : "border-border bg-background text-muted-foreground hover:bg-muted/40",
                )}
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                Reject
              </button>
            </div>
          </div>

          {status === "APPROVED" && (
            <>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-foreground">
                    Granted Comp-Off Days{" "}
                    <span className="text-destructive" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <span className="text-xs text-muted-foreground">
                    Claim calculation: {claim.earnedDays} day(s)
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {COMP_OFF_EARNED_DAYS_OPTIONS.map((optionValue) => {
                    const selected = Number(earnedDays) === optionValue;
                    return (
                      <button
                        key={optionValue}
                        type="button"
                        disabled={mutation.isPending || reviewBlocked}
                        onClick={() =>
                          setValue("earnedDays", optionValue, {
                            shouldValidate: true,
                          })
                        }
                        className={cn(
                          "rounded-md border px-3 py-2 text-xs font-medium transition-colors text-left",
                          selected
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-border bg-background text-muted-foreground hover:bg-muted/40",
                        )}
                      >
                        <div className="font-semibold">
                          {optionValue} Day{optionValue === 1 ? "" : "s"}
                        </div>
                        <div className="text-[11px] opacity-80">
                          {optionValue === 0.5
                            ? "Half-day credit"
                            : "Full-day credit"}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {errors.earnedDays?.message && (
                  <p className="text-xs text-destructive" role="alert">
                    {errors.earnedDays.message}
                  </p>
                )}
              </div>

              <div className="rounded-md border border-blue-500/30 bg-blue-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-blue-800 dark:text-blue-300">
                <Info className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Approving this claim automatically credits{" "}
                  <strong>{Number(earnedDays) || claim.earnedDays} day(s)</strong>{" "}
                  to the employee&apos;s <code>COMP_OFF</code> leave balance and
                  logs a <code>COMP_OFF_CREDIT</code> transaction record.
                </span>
              </div>
            </>
          )}

          <Textarea
            label="Review Remarks"
            optional
            placeholder={
              status === "REJECTED"
                ? "Provide reason for rejection..."
                : "Optional verification notes..."
            }
            description={`Up to ${COMP_OFF_REMARKS_MAX_LENGTH} characters`}
            error={errors.remarks?.message}
            disabled={mutation.isPending || reviewBlocked}
            rows={3}
            {...register("remarks")}
          />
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
            variant={status === "REJECTED" ? "destructive" : "default"}
            disabled={mutation.isPending || reviewBlocked}
            className="gap-1.5"
          >
            {mutation.isPending && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            )}
            {mutation.isPending
              ? "Submitting..."
              : status === "APPROVED"
                ? `Confirm Approval (${Number(earnedDays) || claim.earnedDays}d)`
                : "Confirm Rejection"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
