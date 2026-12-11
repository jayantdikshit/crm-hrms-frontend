"use client";

import * as React from "react";
import { CalendarClock, Clock, FileCheck2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  REGULARIZATION_STATUS_LABELS,
  REGULARIZATION_TYPE_LABELS,
  type RegularizationStatusValue,
  type RegularizationTypeValue,
} from "@/schemas/attendance.schema";
import type { AttendanceRegularizationItem } from "@/features/hr/attendance/types";

const STATUS_BADGE_VARIANTS: Record<
  RegularizationStatusValue,
  "warning" | "success" | "destructive" | "secondary"
> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "destructive",
  CANCELLED: "secondary",
};

function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export interface RegularizationDetailModalProps {
  isOpen: boolean;
  regularization: AttendanceRegularizationItem | null;
  employeeLabel?: string;
  onClose: () => void;
}

export function RegularizationDetailModal({
  isOpen,
  regularization,
  employeeLabel,
  onClose,
}: RegularizationDetailModalProps) {
  if (!regularization) return null;

  const statusKey = regularization.status as RegularizationStatusValue;
  const typeKey = regularization.type as RegularizationTypeValue;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Regularization Request Details"
      description={`Attendance date ${regularization.attendanceDate} · ${REGULARIZATION_TYPE_LABELS[typeKey] ?? regularization.type}`}
      className="max-w-xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 p-4">
          <div className="space-y-1">
            {employeeLabel && (
              <p className="text-sm font-semibold text-foreground">
                {employeeLabel}
              </p>
            )}
            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-mono font-medium text-foreground">
                {regularization.attendanceDate}
              </span>
              <span>&bull;</span>
              <span>{REGULARIZATION_TYPE_LABELS[typeKey] ?? regularization.type}</span>
            </p>
          </div>
          <Badge variant={STATUS_BADGE_VARIANTS[statusKey] ?? "secondary"}>
            {REGULARIZATION_STATUS_LABELS[statusKey] ?? regularization.status}
          </Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-md border border-border p-3 space-y-1">
            <span className="text-muted-foreground flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Original Check-In / Out
            </span>
            <p className="font-mono font-medium text-foreground">
              {formatDateTime(regularization.originalCheckInTime)}
            </p>
            <p className="font-mono font-medium text-foreground">
              &rarr; {formatDateTime(regularization.originalCheckOutTime)}
            </p>
          </div>

          <div className="rounded-md border border-border p-3 space-y-1">
            <span className="text-muted-foreground flex items-center gap-1">
              <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
              Requested Check-In / Out
            </span>
            <p className="font-mono font-medium text-foreground">
              {formatDateTime(regularization.requestedCheckInTime)}
            </p>
            <p className="font-mono font-medium text-foreground">
              &rarr; {formatDateTime(regularization.requestedCheckOutTime)}
            </p>
          </div>
        </div>

        <div className="rounded-md border border-border p-3.5 space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Reason</p>
          <p className="text-sm text-foreground whitespace-pre-wrap">
            {regularization.reason}
          </p>
        </div>

        <div className="rounded-md border border-border p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <span className="text-muted-foreground block">Submitted At</span>
            <span className="font-medium text-foreground">
              {formatDateTime(regularization.appliedAt)}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground block">Reviewed At</span>
            <span className="font-medium text-foreground">
              {formatDateTime(regularization.reviewedAt)}
            </span>
          </div>
          <div className="sm:col-span-2">
            <span className="text-muted-foreground block">Review Remarks</span>
            <span className="font-medium text-foreground">
              {regularization.reviewRemarks || "No remarks recorded"}
            </span>
          </div>
        </div>
      </div>

      <div className="px-6 py-3.5 border-t border-border bg-muted/20 flex justify-end">
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
