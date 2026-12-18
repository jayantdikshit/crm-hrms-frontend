"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  invalidateLeaveEssQueries,
  rejectLeaveRequest,
} from "@/features/hr/leaves/leavesService";
import {
  RejectLeaveSchema,
  type RejectLeaveFormValues,
} from "@/schemas/leave.schema";
import type { LeaveRequestItem } from "@/features/hr/leaves/types";

export interface RejectLeaveModalProps {
  isOpen: boolean;
  request: LeaveRequestItem | null;
  employeeLabel?: string;
  onClose: () => void;
  onSuccess?: () => void;
}

export function RejectLeaveModal({
  isOpen,
  request,
  employeeLabel,
  onClose,
  onSuccess,
}: RejectLeaveModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RejectLeaveFormValues>({
    resolver: zodResolver(RejectLeaveSchema),
    defaultValues: { reason: "" },
  });

  React.useEffect(() => {
    if (isOpen) {
      reset({ reason: "" });
      setServerError(null);
    }
  }, [isOpen, request?.id, reset]);

  const rejectMutation = useMutation({
    mutationFn: async (values: RejectLeaveFormValues) => {
      if (!request) {
        throw new Error("No leave request selected");
      }
      return rejectLeaveRequest(request.id, values.reason);
    },
    onSuccess: async (updated) => {
      await invalidateLeaveEssQueries(queryClient, {
        requestId: updated.id,
        includeCompOff:
          updated.leaveTypeSnapshot?.code === "COMP_OFF" ||
          request?.leaveTypeSnapshot?.code === "COMP_OFF",
      });
      toast.success("Leave request rejected");
      onClose();
      onSuccess?.();
    },
    onError: (err: unknown) => {
      // Display error inline inside dialog without duplicate toast or resetting typed reason
      setServerError(getErrorMessage(err));
    },
    onSettled: () => {
      submitLockRef.current = false;
    },
  });

  if (!request) return null;

  const onSubmit = (values: RejectLeaveFormValues) => {
    if (submitLockRef.current || rejectMutation.isPending) return;
    setServerError(null);
    submitLockRef.current = true;
    rejectMutation.mutate(values);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      disableClose={rejectMutation.isPending}
      title="Reject Leave Request"
      description={`${employeeLabel ? `${employeeLabel} · ` : ""}${request.leaveTypeSnapshot?.name ?? "Leave"} (${request.startDate} to ${request.endDate}, ${request.totalDays}d)`}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {serverError && (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
          >
            {serverError}
          </div>
        )}

        <Textarea
          label="Rejection Reason (Min 5 chars)"
          placeholder="Explain why this leave request cannot be approved..."
          disabled={rejectMutation.isPending}
          error={errors.reason?.message}
          {...register("reason")}
        />

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={rejectMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="destructive"
            disabled={rejectMutation.isPending}
            className="gap-1.5"
          >
            {rejectMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <XCircle className="h-3.5 w-3.5" />
            )}
            {rejectMutation.isPending ? "Rejecting..." : "Confirm Rejection"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
