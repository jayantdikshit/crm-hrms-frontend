"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Info, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ZodError } from "zod";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  cancelLeaveRequest,
  invalidateLeaveEssQueries,
} from "@/features/hr/leaves/leavesService";
import { CancelLeaveSchema } from "@/schemas/leave.schema";
import { getLocalTodayIsoDate } from "@/schemas/date.utils";
import type { LeaveRequestItem } from "@/features/hr/leaves/types";

export interface CancelLeaveModalProps {
  isOpen: boolean;
  request: LeaveRequestItem | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export function CancelLeaveModal({
  isOpen,
  request,
  onClose,
  onSuccess,
}: CancelLeaveModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);
  const [reason, setReason] = React.useState("");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setReason("");
      setErrorMsg(null);
    }
  }, [isOpen, request?.id]);

  const cancelMutation = useMutation({
    mutationFn: async () => {
      if (!request) {
        throw new Error("No leave request selected");
      }
      const parsed = CancelLeaveSchema.parse({ reason });
      return cancelLeaveRequest(request.id, parsed.reason);
    },
    onSuccess: async (updated) => {
      await invalidateLeaveEssQueries(queryClient, {
        requestId: updated.id,
        includeCompOff:
          updated.leaveTypeSnapshot?.code === "COMP_OFF" ||
          request?.leaveTypeSnapshot?.code === "COMP_OFF",
      });
      toast.success(
        updated.status === "CANCELLATION_REQUESTED"
          ? "Cancellation submitted for HR reconciliation"
          : "Leave request cancelled",
      );
      onClose();
      onSuccess?.();
    },
    onError: (err: unknown) => {
      if (err instanceof ZodError) {
        setErrorMsg(
          err.issues[0]?.message ||
            "Cancellation reason must be between 5 and 500 characters.",
        );
        return;
      }
      const msg = getErrorMessage(err);
      setErrorMsg(msg);
      toast.error("Cancellation failed", { description: msg });
    },
    onSettled: () => {
      submitLockRef.current = false;
    },
  });

  if (!request) return null;

  const todayIso = getLocalTodayIsoDate();
  const requiresReconciliation =
    request.status === "APPROVED" && request.startDate <= todayIso;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      disableClose={cancelMutation.isPending}
      title="Cancel Leave Request"
      description={`${request.leaveTypeSnapshot?.name ?? "Leave"} · ${request.startDate} to ${request.endDate} (${request.totalDays}d)`}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (submitLockRef.current || cancelMutation.isPending) return;
          setErrorMsg(null);
          submitLockRef.current = true;
          cancelMutation.mutate();
        }}
        className="space-y-4"
      >
        <div className="rounded-md border border-border bg-muted/30 p-3 flex items-start gap-2 text-xs text-muted-foreground">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-foreground" />
          <span>
            {request.status === "PENDING"
              ? "This pending leave request will be cancelled immediately and your reserved balance will be released."
              : requiresReconciliation
                ? "Because this approved leave has already started or is in the past, cancelling places it in 'Cancellation Pending HR Review' (CANCELLATION_REQUESTED) for HR attendance reconciliation."
                : "This future approved leave will be cancelled immediately and your balance will be restored."}
          </span>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
          >
            {errorMsg}
          </div>
        )}

        <Textarea
          label="Cancellation Reason (Min 5 chars)"
          required
          minLength={5}
          maxLength={500}
          placeholder="Explain why you want to cancel this leave request..."
          value={reason}
          disabled={cancelMutation.isPending}
          onChange={(e) => setReason(e.target.value)}
        />

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={cancelMutation.isPending}
          >
            Keep Leave
          </Button>
          <Button
            type="submit"
            variant="destructive"
            disabled={cancelMutation.isPending}
            className="gap-1.5"
          >
            {cancelMutation.isPending && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            )}
            {cancelMutation.isPending
              ? "Submitting..."
              : requiresReconciliation
                ? "Request Cancellation"
                : "Confirm Cancellation"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
