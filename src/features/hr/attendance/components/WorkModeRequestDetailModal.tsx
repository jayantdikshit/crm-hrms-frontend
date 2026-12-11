"use client";

import * as React from "react";
import {
  Briefcase,
  CalendarClock,
  ExternalLink,
  History,
  Home,
  MapPin,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  WORK_MODE_REQUEST_STATUS_LABELS,
  WORK_MODE_REQUEST_TYPE_LABELS,
  type WorkModeRequestStatusValue,
  type WorkModeRequestTypeValue,
} from "@/schemas/attendance.schema";
import type { WorkModeRequestItem } from "@/features/hr/attendance/types";

const STATUS_BADGE_VARIANTS: Record<
  WorkModeRequestStatusValue,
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

export interface WorkModeRequestDetailModalProps {
  isOpen: boolean;
  request: WorkModeRequestItem | null;
  employeeLabel?: string;
  onClose: () => void;
}

export function WorkModeRequestDetailModal({
  isOpen,
  request,
  employeeLabel,
  onClose,
}: WorkModeRequestDetailModalProps) {
  if (!request) return null;

  const statusKey = request.status as WorkModeRequestStatusValue;
  const typeKey = request.requestType as WorkModeRequestTypeValue;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${WORK_MODE_REQUEST_TYPE_LABELS[typeKey] ?? request.requestType} Request Details`}
      description={`${request.startDate}${request.endDate !== request.startDate ? ` to ${request.endDate}` : ""} · ${request.totalDays} day${request.totalDays === 1 ? "" : "s"}`}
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
              {request.requestType === "ON_DUTY" ? (
                <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Home className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {WORK_MODE_REQUEST_TYPE_LABELS[typeKey] ?? request.requestType}
              </span>
              <span>&bull;</span>
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-mono font-medium text-foreground">
                {request.startDate}
                {request.endDate !== request.startDate
                  ? ` → ${request.endDate}`
                  : ""}
              </span>
            </p>
          </div>
          <Badge variant={STATUS_BADGE_VARIANTS[statusKey] ?? "secondary"}>
            {WORK_MODE_REQUEST_STATUS_LABELS[statusKey] ?? request.status}
          </Badge>
        </div>

        {request.requestType === "ON_DUTY" &&
          (request.purpose || request.destination) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-md border border-border p-3 space-y-1">
                <p className="text-muted-foreground font-medium">Purpose</p>
                <p className="text-foreground font-medium">
                  {request.purpose || "—"}
                </p>
              </div>
              <div className="rounded-md border border-border p-3 space-y-1">
                <p className="text-muted-foreground font-medium flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  Destination / Site
                </p>
                <p className="text-foreground font-medium">
                  {request.destination || "—"}
                </p>
              </div>
            </div>
          )}

        <div className="rounded-md border border-border p-3.5 space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Reason</p>
          <p className="text-sm text-foreground whitespace-pre-wrap">
            {request.reason}
          </p>
        </div>

        {request.attachmentUrl && (
          <div className="rounded-md border border-border p-3 flex items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground font-medium">
              Supporting Document
            </span>
            <a
              href={request.attachmentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-primary hover:underline truncate max-w-[300px]"
            >
              <span className="truncate">{request.attachmentUrl}</span>
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
          </div>
        )}

        {(request.rejectionReason || request.reviewRemarks) && (
          <div className="rounded-md border border-border bg-muted/20 p-3.5 space-y-1 text-xs">
            <p className="font-medium text-muted-foreground">
              {request.status === "REJECTED"
                ? "Rejection Reason"
                : "Reviewer Remarks"}
            </p>
            <p className="text-foreground whitespace-pre-wrap">
              {request.rejectionReason || request.reviewRemarks}
            </p>
          </div>
        )}

        <div className="rounded-md border border-border p-3.5 space-y-2.5">
          <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
            <History className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            Approval History
          </p>
          {request.approvalHistory && request.approvalHistory.length > 0 ? (
            <ul className="space-y-2 text-xs">
              {request.approvalHistory.map((entry, idx) => (
                <li
                  key={`${entry.timestamp}-${idx}`}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 rounded border border-border/60 bg-muted/15 px-3 py-2"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={
                          STATUS_BADGE_VARIANTS[
                            entry.toStatus as WorkModeRequestStatusValue
                          ] ?? "secondary"
                        }
                        className="text-[10px]"
                      >
                        {WORK_MODE_REQUEST_STATUS_LABELS[
                          entry.toStatus as WorkModeRequestStatusValue
                        ] ?? entry.toStatus}
                      </Badge>
                      {entry.isOverride && (
                        <Badge variant="outline" className="text-[10px]">
                          HR Override
                        </Badge>
                      )}
                    </div>
                    {entry.remarks && (
                      <p className="text-muted-foreground">{entry.remarks}</p>
                    )}
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                    {formatDateTime(entry.timestamp)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">
              Submitted on {formatDateTime(request.appliedAt)}.
            </p>
          )}
        </div>
      </div>

      <div className="flex justify-end px-6 py-4 border-t border-border bg-muted/20">
        <Button type="button" variant="outline" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
