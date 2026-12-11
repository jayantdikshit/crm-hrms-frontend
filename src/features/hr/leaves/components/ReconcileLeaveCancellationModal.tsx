"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Info, Loader2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { ZodError } from "zod";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  invalidateLeaveEssQueries,
  reconcileLeaveCancellation,
} from "@/features/hr/leaves/leavesService";
import {
  enumerateIsoDateRange,
  ReconcileLeaveSchema,
} from "@/schemas/leave.schema";
import type { LeaveRequestItem } from "@/features/hr/leaves/types";

export interface ReconcileLeaveCancellationModalProps {
  isOpen: boolean;
  request: LeaveRequestItem | null;
  employeeLabel?: string;
  onClose: () => void;
  onSuccess?: () => void;
}

type RefundMode = "FULL" | "PARTIAL" | "ZERO";

export function ReconcileLeaveCancellationModal({
  isOpen,
  request,
  employeeLabel,
  onClose,
  onSuccess,
}: ReconcileLeaveCancellationModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);

  const [action, setAction] = React.useState<"APPROVE" | "REJECT">("APPROVE");
  const [refundMode, setRefundMode] = React.useState<RefundMode>("FULL");
  const [selectedDatesWorked, setSelectedDatesWorked] = React.useState<string[]>([]);
  const [actualAttendanceDetails, setActualAttendanceDetails] = React.useState("");
  const [remarks, setRemarks] = React.useState("");
  const [isPayrollProcessed, setIsPayrollProcessed] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const eligibleDates = React.useMemo(() => {
    if (!request) return [];
    const excluded = new Set(request.excludedDates || []);
    return enumerateIsoDateRange(request.startDate, request.endDate).filter(
      (d) => !excluded.has(d),
    );
  }, [request]);

  React.useEffect(() => {
    if (isOpen && request) {
      setAction("APPROVE");
      setRefundMode("FULL");
      setSelectedDatesWorked([]);
      setActualAttendanceDetails("");
      setRemarks("");
      setIsPayrollProcessed(false);
      setErrorMsg(null);
    }
  }, [isOpen, request]);

  const toggleDateWorked = (dateStr: string) => {
    setSelectedDatesWorked((prev) =>
      prev.includes(dateStr)
        ? prev.filter((d) => d !== dateStr)
        : [...prev, dateStr].sort(),
    );
  };

  const reconcileMutation = useMutation({
    mutationFn: async () => {
      if (!request) {
        throw new Error("No leave request selected for reconciliation");
      }

      if (action === "REJECT") {
        const parsed = ReconcileLeaveSchema.parse({
          action: "REJECT",
          remarks,
          actualAttendanceDetails,
        });
        return reconcileLeaveCancellation(request.id, parsed);
      }

      if (refundMode === "PARTIAL") {
        if (selectedDatesWorked.length === 0) {
          throw new Error(
            "Select at least one verified worked date for partial cancellation reconciliation.",
          );
        }
        const parsed = ReconcileLeaveSchema.parse({
          action: "APPROVE",
          remarks,
          actualAttendanceDetails,
          datesWorked: selectedDatesWorked,
          ...(isPayrollProcessed ? { isPayrollProcessed: true } : {}),
        });
        return reconcileLeaveCancellation(request.id, parsed);
      }

      const refundedDays = refundMode === "FULL" ? request.totalDays : 0;
      const parsed = ReconcileLeaveSchema.parse({
        action: "APPROVE",
        remarks,
        actualAttendanceDetails,
        refundedDays,
        ...(isPayrollProcessed ? { isPayrollProcessed: true } : {}),
      });
      return reconcileLeaveCancellation(request.id, parsed);
    },
    onSuccess: async (updated) => {
      await invalidateLeaveEssQueries(queryClient, {
        requestId: updated.id,
        includeCompOff:
          updated.leaveTypeSnapshot?.code === "COMP_OFF" ||
          request?.leaveTypeSnapshot?.code === "COMP_OFF",
      });
      toast.success(
        action === "REJECT"
          ? "Cancellation rejected — original leave kept approved"
          : updated.status === "CANCELLED"
            ? "Leave cancellation approved and balance restored"
            : "Partial cancellation reconciled — remaining days kept approved",
      );
      onClose();
      onSuccess?.();
    },
    onError: (err: unknown) => {
      if (err instanceof ZodError) {
        setErrorMsg(
          err.issues[0]?.message ||
            "Please complete all required reconciliation fields.",
        );
        return;
      }
      // Show inline only to avoid duplicate error toasts
      setErrorMsg(getErrorMessage(err));
    },
    onSettled: () => {
      submitLockRef.current = false;
    },
  });

  if (!request) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="HR Leave Cancellation Reconciliation (Tier 3)"
      description={`${employeeLabel ? `${employeeLabel} · ` : ""}${request.leaveTypeSnapshot?.name ?? "Leave"} (${request.startDate} to ${request.endDate}, ${request.totalDays}d)`}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (submitLockRef.current || reconcileMutation.isPending) return;
          setErrorMsg(null);
          submitLockRef.current = true;
          reconcileMutation.mutate();
        }}
        className="space-y-4"
      >
        <div className="rounded-md border border-border bg-muted/30 p-3 flex items-start gap-2 text-xs text-muted-foreground">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-foreground" />
          <div className="space-y-1">
            <p>
              Verify attendance records before reconciling past or in-progress
              approved leaves. Partial refunds keep uncancelled leave days{" "}
              <strong className="text-foreground">APPROVED</strong>.
            </p>
            {request.cancellationReason && (
              <p>
                <strong className="text-foreground">Employee reason:</strong>{" "}
                {request.cancellationReason}
              </p>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive flex items-start gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant={action === "APPROVE" ? "default" : "outline"}
            size="sm"
            disabled={reconcileMutation.isPending}
            onClick={() => setAction("APPROVE")}
            className="text-xs"
          >
            Approve Reconciliation
          </Button>
          <Button
            type="button"
            variant={action === "REJECT" ? "destructive" : "outline"}
            size="sm"
            disabled={reconcileMutation.isPending}
            onClick={() => setAction("REJECT")}
            className="text-xs"
          >
            Reject Cancellation Request
          </Button>
        </div>

        {action === "APPROVE" && (
          <div className="space-y-3 rounded-md border border-border p-3 bg-background">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                Refund Scope
              </span>
              <Badge variant="outline" className="text-[10px]">
                Original: {request.totalDays}d
              </Badge>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <button
                type="button"
                disabled={reconcileMutation.isPending}
                onClick={() => setRefundMode("FULL")}
                className={`rounded-md border px-2.5 py-2 text-left transition-colors ${
                  refundMode === "FULL"
                    ? "border-primary bg-primary/10 font-medium text-foreground"
                    : "border-border text-muted-foreground hover:bg-muted/40"
                }`}
              >
                <div>Full Refund</div>
                <div className="text-[10px] opacity-80">
                  {request.totalDays}d refunded, status CANCELLED
                </div>
              </button>
              <button
                type="button"
                disabled={reconcileMutation.isPending || eligibleDates.length <= 1}
                onClick={() => setRefundMode("PARTIAL")}
                className={`rounded-md border px-2.5 py-2 text-left transition-colors disabled:opacity-50 ${
                  refundMode === "PARTIAL"
                    ? "border-primary bg-primary/10 font-medium text-foreground"
                    : "border-border text-muted-foreground hover:bg-muted/40"
                }`}
              >
                <div>Partial (Dates Worked)</div>
                <div className="text-[10px] opacity-80">
                  Select worked days; remainder stays APPROVED
                </div>
              </button>
              <button
                type="button"
                disabled={reconcileMutation.isPending}
                onClick={() => setRefundMode("ZERO")}
                className={`rounded-md border px-2.5 py-2 text-left transition-colors ${
                  refundMode === "ZERO"
                    ? "border-primary bg-primary/10 font-medium text-foreground"
                    : "border-border text-muted-foreground hover:bg-muted/40"
                }`}
              >
                <div>Zero Refund (0d)</div>
                <div className="text-[10px] opacity-80">
                  Keep leave APPROVED without refund
                </div>
              </button>
            </div>

            {refundMode === "PARTIAL" && (
              <div className="space-y-1.5 pt-1">
                <span className="block text-xs font-medium text-foreground">
                  Select Worked Dates (verified against attendance)
                </span>
                <div className="flex flex-wrap gap-2">
                  {eligibleDates.map((d) => {
                    const checked = selectedDatesWorked.includes(d);
                    return (
                      <label
                        key={d}
                        className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-mono cursor-pointer ${
                          checked
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-border text-muted-foreground"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={reconcileMutation.isPending}
                          onChange={() => toggleDateWorked(d)}
                          className="h-3.5 w-3.5"
                        />
                        {d}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        <Textarea
          label="Attendance Verification Details (Min 5 chars)"
          required
          minLength={5}
          maxLength={500}
          placeholder="e.g. Verified biometric punch logs and check-in/check-out records..."
          value={actualAttendanceDetails}
          disabled={reconcileMutation.isPending}
          onChange={(e) => setActualAttendanceDetails(e.target.value)}
        />

        <Textarea
          label="HR Reconciliation Remarks (Min 5 chars)"
          required
          minLength={5}
          maxLength={500}
          placeholder="Document reconciliation decision and payroll/attendance notes..."
          value={remarks}
          disabled={reconcileMutation.isPending}
          onChange={(e) => setRemarks(e.target.value)}
        />

        {action === "APPROVE" && (
          <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={isPayrollProcessed}
              disabled={reconcileMutation.isPending}
              onChange={(e) => setIsPayrollProcessed(e.target.checked)}
            />
            <span>Payroll already processed for this cycle (flag for payroll log)</span>
          </label>
        )}

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={reconcileMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant={action === "REJECT" ? "destructive" : "default"}
            disabled={reconcileMutation.isPending}
            className="gap-1.5"
          >
            {reconcileMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            {reconcileMutation.isPending
              ? "Reconciling..."
              : action === "REJECT"
                ? "Reject Cancellation"
                : "Confirm Reconciliation"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
