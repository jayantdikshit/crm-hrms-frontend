"use client";

import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Trash2,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import type { WeeklyOffConfigItem } from "@/features/hr/schedules/types";

export type WeeklyOffActionIntent =
  | { type: "activate"; schedule: WeeklyOffConfigItem }
  | { type: "deactivate"; schedule: WeeklyOffConfigItem }
  | { type: "delete"; schedule: WeeklyOffConfigItem };

export interface WeeklyOffConfirmModalProps {
  intent: WeeklyOffActionIntent | null;
  isPending: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (intent: WeeklyOffActionIntent) => void;
}

export function WeeklyOffConfirmModal({
  intent,
  isPending,
  error = null,
  onClose,
  onConfirm,
}: WeeklyOffConfirmModalProps) {
  if (!intent) return null;

  const { type, schedule } = intent;

  const config =
    type === "delete"
      ? {
          title: "Delete Weekly Off Schedule",
          description: `Remove "${schedule.name}" from weekly off configurations.`,
          body: "Deleting this schedule removes it from attendance and leave day evaluations. Affected dates fall back to an active company-wide default or system default (Sunday).",
          confirmLabel: "Delete Schedule",
          pendingLabel: "Deleting...",
          variant: "destructive" as const,
          Icon: Trash2,
          iconClass: "text-destructive bg-destructive/10",
        }
      : type === "deactivate"
        ? {
            title: "Deactivate Weekly Off Schedule",
            description: `Pause "${schedule.name}" without deleting it.`,
            body: "Inactive weekly off configurations are skipped when evaluating effective weekly off days until reactivated.",
            confirmLabel: "Deactivate",
            pendingLabel: "Deactivating...",
            variant: "destructive" as const,
            Icon: AlertTriangle,
            iconClass: "text-amber-600 bg-amber-500/10",
          }
        : {
            title: "Activate Weekly Off Schedule",
            description: `Restore "${schedule.name}" to active status.`,
            body: "Once active, this schedule applies within its effective date window for its configured scope.",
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
        {error && (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-start gap-2 text-xs text-destructive"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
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
