"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, Loader2, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import type { Branch } from "@/features/hr/branches/types";

export type BranchActionIntent =
  | { type: "activate"; branch: Branch }
  | { type: "deactivate"; branch: Branch }
  | { type: "delete"; branch: Branch };

export interface BranchConfirmModalProps {
  intent: BranchActionIntent | null;
  isPending: boolean;
  onClose: () => void;
  onConfirm: (intent: BranchActionIntent) => void;
}

export function BranchConfirmModal({
  intent,
  isPending,
  onClose,
  onConfirm,
}: BranchConfirmModalProps) {
  if (!intent) return null;

  const { type, branch } = intent;

  const config =
    type === "delete"
      ? {
          title: "Delete Branch",
          description: `This action removes "${branch.name}" from active and inactive branch lists.`,
          body: "Existing employee records keep their historical branch reference, while attendance calculations for linked employees fall back to the default system timezone if no active branch record resolves.",
          confirmLabel: "Delete Branch",
          pendingLabel: "Deleting...",
          variant: "destructive" as const,
          Icon: Trash2,
          iconClass: "text-destructive bg-destructive/10",
        }
      : type === "deactivate"
        ? {
            title: "Deactivate Branch",
            description: `Make "${branch.name}" inactive across new employee assignments.`,
            body: "Inactive branches cannot be selected when onboarding or updating employees. Existing employee records, shifts, and holiday scopes remain linked unless reassigned.",
            confirmLabel: "Deactivate",
            pendingLabel: "Deactivating...",
            variant: "destructive" as const,
            Icon: AlertTriangle,
            iconClass: "text-amber-600 bg-amber-500/10",
          }
        : {
            title: "Activate Branch",
            description: `Restore "${branch.name}" to active status.`,
            body: "Once activated, this branch will be available again for employee onboarding and branch assignments.",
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
      <div className="px-6 py-5">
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
      </div>

      <div className="shrink-0 flex items-center justify-end gap-3 border-t border-border bg-muted/20 px-6 py-4">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={isPending}
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant={config.variant}
          disabled={isPending}
          onClick={() => onConfirm(intent)}
          className="gap-2 min-w-[128px]"
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>{config.pendingLabel}</span>
            </>
          ) : (
            config.confirmLabel
          )}
        </Button>
      </div>
    </Modal>
  );
}
