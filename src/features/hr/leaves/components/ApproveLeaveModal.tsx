"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  approveLeaveRequest,
  invalidateLeaveEssQueries,
} from "@/features/hr/leaves/leavesService";
import {
  ApproveLeaveSchema,
  type ApproveLeaveFormValues,
} from "@/schemas/leave.schema";
import type { LeaveRequestItem } from "@/features/hr/leaves/types";

export interface ApproveLeaveModalProps {
  isOpen: boolean;
  request: LeaveRequestItem | null;
  employeeLabel?: string;
  onClose: () => void;
  onSuccess?: () => void;
}

export function ApproveLeaveModal({
  isOpen,
  request,
  employeeLabel,
  onClose,
  onSuccess,
}: ApproveLeaveModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ApproveLeaveFormValues>({
    resolver: zodResolver(ApproveLeaveSchema),
    defaultValues: { remarks: "" },
  });

  React.useEffect(() => {
    if (isOpen) {
      reset({ remarks: "" });
      setServerError(null);
    }
  }, [isOpen, request?.id, reset]);

  const approveMutation = useMutation({
    mutationFn: async (values: ApproveLeaveFormValues) => {
      if (!request) {
        throw new Error("No leave request selected");
      }
      return approveLeaveRequest(request.id, values.remarks);
    },
    onSuccess: async (updated) => {
      await invalidateLeaveEssQueries(queryClient, {
        requestId: updated.id,
        includeCompOff:
          updated.leaveTypeSnapshot?.code === "COMP_OFF" ||
          request?.leaveTypeSnapshot?.code === "COMP_OFF",
      });
      toast.success("Leave request approved");
      onClose();
      onSuccess?.();
    },
    onError: (err: unknown) => {
      setServerError(getErrorMessage(err));
    },
    onSettled: () => {
      submitLockRef.current = false;
    },
  });

  if (!request) return null;

  const onSubmit = (values: ApproveLeaveFormValues) => {
    if (submitLockRef.current || approveMutation.isPending) return;
    setServerError(null);
    submitLockRef.current = true;
    approveMutation.mutate(values);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      disableClose={approveMutation.isPending}
      title="Approve Leave Request"
      description={`${employeeLabel ? `${employeeLabel} · ` : ""}${request.leaveTypeSnapshot?.name ?? "Leave"} (${request.startDate} to ${request.endDate}, ${request.totalDays}d)`}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="rounded-md border border-border bg-muted/20 p-3 text-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-foreground">
              {request.leaveTypeSnapshot?.name} ({request.leaveTypeSnapshot?.code})
            </span>
            <Badge variant="secondary" className="text-[10px]">
              {request.leaveTypeSnapshot?.isPaid ? "Paid" : "Unpaid"} ·{" "}
              {request.totalDays}d
            </Badge>
          </div>
          {request.reason && (
            <p className="text-muted-foreground">
              <strong className="text-foreground">Employee reason:</strong>{" "}
              {request.reason}
            </p>
          )}
          <p className="text-[11px] text-muted-foreground">
            Approving confirms the leave debit and synchronizes attendance records
            for non-excluded dates.
          </p>
        </div>

        {serverError && (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
          >
            {serverError}
          </div>
        )}

        <Textarea
          label="Approval Remarks (Optional)"
          placeholder="Add optional notes for the employee or audit log (max 500 chars)..."
          disabled={approveMutation.isPending}
          error={errors.remarks?.message}
          {...register("remarks")}
        />

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={approveMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={approveMutation.isPending}
            className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            {approveMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            {approveMutation.isPending ? "Approving..." : "Confirm Approval"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
