"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, Loader2, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import type { LeaveTypeItem } from "@/features/hr/leaves/types";

export type LeaveTypeActionIntent =
  | { type: "activate"; leaveType: LeaveTypeItem }
  | { type: "deactivate"; leaveType: LeaveTypeItem }
  | { type: "delete"; leaveType: LeaveTypeItem };

export interface LeaveTypeConfirmModalProps {
  intent: LeaveTypeActionIntent | null;
  isPending: boolean;
  errorMsg?: string | null;
  canDeactivate?: boolean;
  onSwitchToDeactivate?: (leaveType: LeaveTypeItem) => void;
  onClose: () => void;
  onConfirm: (intent: LeaveTypeActionIntent) => void;
}

export function LeaveTypeConfirmModal({
  intent,
  isPending,
  errorMsg,
  canDeactivate = false,
  onSwitchToDeactivate,
  onClose,
  onConfirm,
}: LeaveTypeConfirmModalProps) {
  if (!intent) return null;

  const { type, leaveType } = intent;

  const config =
    type === "delete"
      ? {
          title: "Delete Leave Type",
          description: `Remove "${leaveType.name}" (${leaveType.code}) from leave policy configurations.`,
          body: "Existing historical leave requests and allocated balances retain their snapshots, while this leave type will no longer be available for new allocations or applications.",
          confirmLabel: "Delete Leave Type",
          pendingLabel: "Deleting...",
          variant: "destructive" as const,
          Icon: Trash2,
          iconClass: "text-destructive bg-destructive/10",
        }
      : type === "deactivate"
        ? {
            title: "Deactivate Leave Type",
            description: `Pause "${leaveType.name}" (${leaveType.code}) for new leave requests.`,
            body: "Employees will not be able to submit new leave requests using an inactive leave type, while existing records and balances remain preserved.",
            confirmLabel: "Deactivate",
            pendingLabel: "Deactivating...",
            variant: "destructive" as const,
            Icon: AlertTriangle,
            iconClass: "text-amber-600 bg-amber-500/10",
          }
        : {
            title: "Activate Leave Type",
            description: `Restore "${leaveType.name}" (${leaveType.code}) to active status.`,
            body: "Once active, eligible employees matching the configured employment statuses can be allocated and apply for this leave type.",
            confirmLabel: "Activate",
            pendingLabel: "Activating...",
            variant: "default" as const,
            Icon: CheckCircle2,
            iconClass: "text-emerald-600 bg-emerald-500/10",
          };

  const { Icon } = config;

  return (
    <Modal
      isOpen={Boolean(intent)}
      onClose={onClose}
      title={config.title}
      description={config.description}
      disableClose={isPending}
      className="max-w-md p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div className="px-6 py-5 space-y-3">
        <div className="flex items-start gap-3.5">
          <div
            className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${config.iconClass}`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {config.body}
          </p>
        </div>
        {errorMsg && (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive space-y-1.5">
            <p>{errorMsg}</p>
          </div>
        )}
      </div>

      <div className="px-6 py-3.5 border-t border-border bg-muted/20 flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          disabled={isPending}
        >
          Cancel
        </Button>
        {type === "delete" &&
          Boolean(errorMsg) &&
          leaveType.isActive &&
          canDeactivate &&
          onSwitchToDeactivate && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isPending}
              onClick={() => onSwitchToDeactivate(leaveType)}
            >
              Deactivate Instead
            </Button>
          )}
        <Button
          type="button"
          variant={config.variant}
          size="sm"
          disabled={isPending}
          onClick={() => onConfirm(intent)}
          className="gap-1.5"
        >
          {isPending && (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          )}
          {isPending ? config.pendingLabel : config.confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
