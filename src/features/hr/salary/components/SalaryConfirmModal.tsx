"use client";

import * as React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Loader2, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import type {
  SalaryComponentItem,
  SalaryStructureListItem,
} from "@/features/hr/salary/types";

export type SalaryStatusConfirmIntent =
  | {
      kind: "component";
      nextIsActive: boolean;
      item: SalaryComponentItem;
    }
  | {
      kind: "component-delete";
      item: SalaryComponentItem;
    }
  | {
      kind: "structure";
      nextIsActive: boolean;
      item: SalaryStructureListItem;
    };

export interface SalaryConfirmModalProps {
  intent: SalaryStatusConfirmIntent | null;
  isPending: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (intent: SalaryStatusConfirmIntent) => void;
}

export function SalaryConfirmModal({
  intent,
  isPending,
  error = null,
  onClose,
  onConfirm,
}: SalaryConfirmModalProps) {
  if (!intent) return null;

  const isDelete = intent.kind === "component-delete";
  const isComponent =
    intent.kind === "component" || intent.kind === "component-delete";
  const entityLabel = isComponent ? "Salary Component" : "Salary Structure";
  const activating = !isDelete && intent.nextIsActive;

  const config = isDelete
    ? {
        title: `Delete ${entityLabel}`,
        description: `Permanently delete "${intent.item.name}" (${intent.item.code}).`,
        body: "Only unreferenced salary components can be deleted. If this component is used in any salary structure or historical employee salary snapshot, deletion is rejected—deactivate it instead.",
        confirmLabel: "Delete Component",
        pendingLabel: "Deleting...",
        variant: "destructive" as const,
        Icon: Trash2,
        iconClass: "text-destructive bg-destructive/10",
      }
    : activating
    ? {
        title: `Activate ${entityLabel}`,
        description: `Restore "${intent.item.name}" (${intent.item.code}) to active status.`,
        body: isComponent
          ? "Active salary components can be included when creating or updating salary structures."
          : "Active salary structures can be assigned to eligible employees.",
        confirmLabel: "Activate",
        pendingLabel: "Activating...",
        variant: "default" as const,
        Icon: CheckCircle2,
        iconClass: "text-emerald-600 bg-emerald-500/10",
      }
    : {
        title: `Deactivate ${entityLabel}`,
        description: `Pause "${intent.item.name}" (${intent.item.code}) without deleting historical data.`,
        body: isComponent
          ? "Inactive components cannot be used in new salary structures or new salary assignments. Existing employee salary snapshots remain unchanged."
          : "Inactive salary structures cannot be newly assigned to employees. Existing employee salary assignments and snapshots remain unchanged.",
        confirmLabel: "Deactivate",
        pendingLabel: "Deactivating...",
        variant: "destructive" as const,
        Icon: AlertTriangle,
        iconClass: "text-amber-600 bg-amber-500/10",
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
          <p className="text-xs leading-relaxed text-muted-foreground">
            {config.body}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 px-6 py-3.5 border-t border-border bg-muted/20">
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
          {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {isPending ? config.pendingLabel : config.confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
