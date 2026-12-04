"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, Loader2, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import type { Team } from "@/features/hr/teams/types";
import type { Department } from "@/features/hr/departments/types";

export type TeamActionIntent =
  | { type: "activate"; team: Team }
  | { type: "deactivate"; team: Team }
  | { type: "delete"; team: Team };

export interface TeamConfirmModalProps {
  intent: TeamActionIntent | null;
  parentDepartment?: Department;
  isPending: boolean;
  onClose: () => void;
  onConfirm: (intent: TeamActionIntent) => void;
}

export function TeamConfirmModal({
  intent,
  parentDepartment,
  isPending,
  onClose,
  onConfirm,
}: TeamConfirmModalProps) {
  if (!intent) return null;

  const { type, team } = intent;
  const parentIsInactive =
    type === "activate" && parentDepartment && !parentDepartment.isActive;

  const config =
    type === "delete"
      ? {
          title: "Delete Team",
          description: `This action removes "${team.name}" from active and inactive team lists.`,
          body: "Existing employee records linked to this team retain their historical reference, but the team will no longer appear in directories or onboarding selections.",
          confirmLabel: "Delete Team",
          pendingLabel: "Deleting...",
          variant: "destructive" as const,
          Icon: Trash2,
          iconClass: "text-destructive bg-destructive/10",
        }
      : type === "deactivate"
        ? {
            title: "Deactivate Team",
            description: `Make "${team.name}" inactive across new employee assignments.`,
            body: "Inactive teams cannot be selected when onboarding or updating employees. Existing employee records remain linked unless reassigned.",
            confirmLabel: "Deactivate",
            pendingLabel: "Deactivating...",
            variant: "destructive" as const,
            Icon: AlertTriangle,
            iconClass: "text-amber-600 bg-amber-500/10",
          }
        : {
            title: "Activate Team",
            description: `Restore "${team.name}" to active status.`,
            body: "Once activated, this team will be available again when onboarding or updating employees under its department.",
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

        {parentIsInactive && (
          <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
            Parent department &ldquo;{parentDepartment.name}&rdquo; is currently
            inactive. Activate that department first before reactivating this
            team.
          </div>
        )}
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
          className="gap-2 min-w-[120px]"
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
