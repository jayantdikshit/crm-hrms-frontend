"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import {
  getLeaveRequestById,
  leaveKeys,
} from "@/features/hr/leaves/leavesService";
import {
  LEAVE_REQUEST_STATUS_LABELS,
  type LeaveRequestStatusValue,
} from "@/schemas/leave.schema";
import type { LeaveRequestItem } from "@/features/hr/leaves/types";

export const LEAVE_STATUS_BADGE_VARIANTS: Record<
  LeaveRequestStatusValue,
  "warning" | "success" | "destructive" | "secondary" | "info"
> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "destructive",
  CANCELLED: "secondary",
  CANCELLATION_REQUESTED: "info",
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

function isSafeHttpUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export interface LeaveRequestDetailModalProps {
  isOpen: boolean;
  request: LeaveRequestItem | null;
  canFetchDetail: boolean;
  employeeLabel?: string;
  canCancel?: boolean;
  canApprove?: boolean;
  canReject?: boolean;
  canReconcile?: boolean;
  onRequestCancel?: (req: LeaveRequestItem) => void;
  onRequestApprove?: (req: LeaveRequestItem) => void;
  onRequestReject?: (req: LeaveRequestItem) => void;
  onRequestReconcile?: (req: LeaveRequestItem) => void;
  onClose: () => void;
}

export function LeaveRequestDetailModal({
  isOpen,
  request,
  canFetchDetail,
  employeeLabel,
  canCancel = false,
  canApprove = false,
  canReject = false,
  canReconcile = false,
  onRequestCancel,
  onRequestApprove,
  onRequestReject,
  onRequestReconcile,
  onClose,
}: LeaveRequestDetailModalProps) {
  const { user } = useAuth();
  const requestId = request?.id ?? "";

  const {
    data: detailData,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: leaveKeys.requestDetail(requestId, user?.id ?? null),
    queryFn: ({ signal }) => getLeaveRequestById(requestId, { signal }),
    enabled: isOpen && Boolean(requestId) && canFetchDetail,
    placeholderData: request ?? undefined,
    staleTime: 30 * 1000,
  });

  const record = detailData ?? request;
  if (!record) return null;

  const statusKey = record.status as LeaveRequestStatusValue;
  const statusLabel = LEAVE_REQUEST_STATUS_LABELS[statusKey] ?? record.status;
  const badgeVariant = LEAVE_STATUS_BADGE_VARIANTS[statusKey] ?? "secondary";
  const isCrossYear = (record.yearBreakdown?.length ?? 0) > 1;
  const isCancellable =
    canCancel &&
    (record.status === "PENDING" || record.status === "APPROVED");

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Leave Request Details"
      description={`${record.leaveTypeSnapshot?.name ?? "Leave"} · ${record.startDate} to ${record.endDate}`}
      className="max-w-2xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {isError && (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Could not refresh live leave request details:{" "}
                {getErrorMessage(error, "Request failed")}
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => refetch()}
              className="h-7 px-2 text-xs gap-1"
            >
              <RefreshCw className="h-3 w-3" /> Retry
            </Button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 p-4">
          <div className="space-y-1">
            {employeeLabel && (
              <p className="text-xs font-medium text-muted-foreground">
                {employeeLabel}
              </p>
            )}
            <div className="text-sm font-semibold text-foreground flex flex-wrap items-center gap-2">
              <span>{record.leaveTypeSnapshot?.name}</span>
              <Badge variant="outline" className="text-[10px]">
                {record.leaveTypeSnapshot?.code}
              </Badge>
              <Badge variant="secondary" className="text-[10px]">
                {record.leaveTypeSnapshot?.isPaid ? "Paid" : "Unpaid"}
              </Badge>
            </div>
            <p className="text-[11px] font-mono text-muted-foreground">
              Request ID: {record.id}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {isFetching && (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
            )}
            <Badge variant={badgeVariant} className="text-xs px-2.5 py-0.5">
              {statusLabel}
            </Badge>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-md border border-border p-3 space-y-1">
            <span className="text-muted-foreground flex items-center gap-1">
              <CalendarDays className="h-3.5 w-3.5" />
              Date Range
            </span>
            <p className="font-mono font-semibold text-foreground">
              {record.startDate} &rarr; {record.endDate}
            </p>
          </div>

          <div className="rounded-md border border-border p-3 space-y-1">
            <span className="text-muted-foreground block">
              Server-Calculated Days
            </span>
            <p className="font-semibold text-foreground">
              {record.totalDays} day{record.totalDays === 1 ? "" : "s"}
              {record.isHalfDay && record.halfDaySession
                ? ` (${record.halfDaySession === "FIRST_HALF" ? "First Half" : "Second Half"})`
                : ""}
            </p>
          </div>

          <div className="rounded-md border border-border p-3 space-y-1">
            <span className="text-muted-foreground block">Applied At</span>
            <p className="font-medium text-foreground">
              {formatDateTime(record.appliedAt)}
            </p>
          </div>
        </div>

        {record.yearBreakdown && record.yearBreakdown.length > 0 && (
          <div className="rounded-md border border-border p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-foreground">
                Calendar Year Balance Breakdown
              </span>
              {isCrossYear && (
                <Badge variant="info" className="text-[10px]">
                  Cross-Year Split
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {record.yearBreakdown.map((split) => (
                <span
                  key={split.year}
                  className="px-2.5 py-1 rounded border border-border bg-muted/30 font-mono"
                >
                  {split.year}: <strong>{split.days}d</strong>
                </span>
              ))}
            </div>
          </div>
        )}

        {record.excludedDates && record.excludedDates.length > 0 && (
          <div className="rounded-md border border-border p-3.5 space-y-2 text-xs">
            <span className="font-semibold text-foreground block">
              Excluded Weekends &amp; Holidays ({record.excludedDates.length})
            </span>
            <div className="flex flex-wrap gap-1.5">
              {record.excludedDates.map((d) => (
                <Badge key={d} variant="outline" className="font-mono text-[10px]">
                  {d}
                </Badge>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-md border border-border p-3.5 space-y-2 text-xs">
          <span className="font-medium text-muted-foreground block">Reason</span>
          <p className="text-sm text-foreground whitespace-pre-wrap">
            {record.reason || "—"}
          </p>
          {record.attachmentUrl && (
            <div className="pt-2 border-t border-border/60">
              <span className="text-muted-foreground mr-2">Attachment:</span>
              {isSafeHttpUrl(record.attachmentUrl) ? (
                <a
                  href={record.attachmentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-indigo-600 hover:underline font-medium"
                >
                  Open Supporting Document{" "}
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <span className="font-mono text-foreground">
                  {record.attachmentUrl}
                </span>
              )}
            </div>
          )}
        </div>

        {(record.rejectionReason ||
          record.cancellationReason ||
          record.reconciliationNotes) && (
          <div className="rounded-md border border-border p-3.5 space-y-2 text-xs">
            {record.rejectionReason && (
              <div>
                <span className="font-semibold text-destructive block">
                  Rejection Reason
                </span>
                <p className="text-foreground">{record.rejectionReason}</p>
              </div>
            )}
            {record.cancellationReason && (
              <div>
                <span className="font-semibold text-foreground block">
                  Cancellation Reason
                </span>
                <p className="text-foreground">{record.cancellationReason}</p>
              </div>
            )}
            {record.reconciliationNotes && (
              <div>
                <span className="font-semibold text-foreground block">
                  Reconciliation Notes
                </span>
                <p className="text-muted-foreground">
                  {record.reconciliationNotes}
                </p>
                {record.cancellationReviewedAt && (
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Reviewed {formatDateTime(record.cancellationReviewedAt)}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div className="rounded-lg border border-border p-4 space-y-2.5 text-xs">
          <p className="font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Approval &amp; Status Timeline
          </p>
          {!record.approvalTimeline || record.approvalTimeline.length === 0 ? (
            <p className="text-muted-foreground">
              Awaiting review — no status transitions recorded yet.
            </p>
          ) : (
            <div className="space-y-2">
              {record.approvalTimeline.map((entry, idx) => (
                <div
                  key={`${entry.timestamp}-${idx}`}
                  className="p-2.5 rounded border border-border/70 bg-muted/10 flex flex-col gap-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">
                      {entry.fromStatus} &rarr; {entry.toStatus}
                      {entry.isOverride && (
                        <span className="ml-1.5 text-[10px] font-normal text-muted-foreground">
                          (HR Override)
                        </span>
                      )}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {formatDateTime(entry.timestamp)}
                    </span>
                  </div>
                  {entry.remarks && (
                    <p className="text-muted-foreground">{entry.remarks}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="px-6 py-3.5 border-t border-border bg-muted/20 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {isCancellable && onRequestCancel && (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                onClose();
                onRequestCancel(record);
              }}
            >
              Cancel Leave Request
            </Button>
          )}
          {record.status === "PENDING" && canApprove && onRequestApprove && (
            <Button
              type="button"
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={() => {
                onClose();
                onRequestApprove(record);
              }}
            >
              Approve
            </Button>
          )}
          {record.status === "PENDING" && canReject && onRequestReject && (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                onClose();
                onRequestReject(record);
              }}
            >
              Reject
            </Button>
          )}
          {record.status === "CANCELLATION_REQUESTED" &&
            canReconcile &&
            onRequestReconcile && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  onClose();
                  onRequestReconcile(record);
                }}
              >
                Reconcile Cancellation
              </Button>
            )}
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
