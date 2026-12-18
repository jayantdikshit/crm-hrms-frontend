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
import type { HolidayItem } from "@/features/hr/leaves/types";

export type HolidayActionIntent =
  | { type: "activate"; holiday: HolidayItem }
  | { type: "deactivate"; holiday: HolidayItem }
  | { type: "delete"; holiday: HolidayItem };

export interface HolidayConfirmModalProps {
  intent: HolidayActionIntent | null;
  isPending: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (intent: HolidayActionIntent) => void;
}

export function HolidayConfirmModal({
  intent,
  isPending,
  error = null,
  onClose,
  onConfirm,
}: HolidayConfirmModalProps) {
  if (!intent) return null;

  const { type, holiday } = intent;

  const config =
    type === "delete"
      ? {
          title: "Delete Holiday",
          description: `Remove "${holiday.name}" (${holiday.date}) from holiday schedules.`,
          body: "Deleting this holiday removes it from future leave day calculations and holiday calendars.",
          confirmLabel: "Delete Holiday",
          pendingLabel: "Deleting...",
          variant: "destructive" as const,
          Icon: Trash2,
          iconClass: "text-destructive bg-destructive/10",
        }
      : type === "deactivate"
        ? {
            title: "Deactivate Holiday",
            description: `Mark "${holiday.name}" (${holiday.date}) as inactive.`,
            body: "Inactive holidays are excluded from active leave calendars and holiday day deductions until reactivated.",
            confirmLabel: "Deactivate",
            pendingLabel: "Deactivating...",
            variant: "destructive" as const,
            Icon: AlertTriangle,
            iconClass: "text-amber-600 bg-amber-500/10",
          }
        : {
            title: "Activate Holiday",
            description: `Restore "${holiday.name}" (${holiday.date}) to active status.`,
            body: "Once active, this holiday applies to leave calendars and leave day deductions for the configured scope.",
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
