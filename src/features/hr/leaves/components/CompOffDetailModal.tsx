"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { useWorkspace } from "@/hooks/useWorkspace";
import {
  compOffKeys,
  getCompOffById,
  getLeaveRequestById,
  leaveKeys,
} from "@/features/hr/leaves/leavesService";
import type { CompOffItem } from "@/features/hr/leaves/types";
import {
  employeeKeys,
  getEmployeeById,
} from "@/features/hr/employees/employeesService";
import { getLocalTodayIsoDate } from "@/schemas/date.utils";
import {
  COMP_OFF_STATUS_LABELS,
  type CompOffStatusValue,
} from "@/schemas/comp-off.schema";
import {
  LEAVE_REQUEST_STATUS_LABELS,
  type LeaveRequestStatusValue,
} from "@/schemas/leave.schema";

export const COMP_OFF_STATUS_BADGE_VARIANTS: Record<
  CompOffStatusValue,
  "warning" | "success" | "destructive" | "info" | "secondary"
> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "destructive",
  REDEEMED: "info",
  EXPIRED: "secondary",
};

function formatOvertimeDuration(minutes: number): string {
  const safeMinutes = Math.max(0, Math.trunc(minutes || 0));
  const hrs = Math.floor(safeMinutes / 60);
  const mins = safeMinutes % 60;
  if (hrs === 0) return `${safeMinutes} min`;
  return `${safeMinutes} min (${hrs}h ${mins}m)`;
}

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

export interface CompOffDetailModalProps {
  isOpen: boolean;
  claim: CompOffItem | null;
  canFetchDetail: boolean;
  canViewEmployees: boolean;
  canViewRedeemedLeave?: boolean;
  employeeLabelMap: Record<string, string>;
  onClose: () => void;
}

export function CompOffDetailModal({
  isOpen,
  claim,
  canFetchDetail,
  canViewEmployees,
  canViewRedeemedLeave = false,
  employeeLabelMap,
  onClose,
}: CompOffDetailModalProps) {
  const { user } = useAuth();
  const { effectiveWorkspace } = useWorkspace();
  const leavesHref = effectiveWorkspace === "ess" ? "/leaves" : "/hr/leaves";
  const claimId = claim?.id ?? "";

  const {
    data: detailData,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: compOffKeys.detail(claimId, user?.id),
    queryFn: ({ signal }) => getCompOffById(claimId, { signal }),
    enabled: isOpen && Boolean(claimId) && canFetchDetail,
    placeholderData: claim ?? undefined,
    staleTime: 30 * 1000,
  });

  const record = detailData ?? claim;
  const redeemedLeaveId = record?.redeemedLeaveRequestId ?? "";
  const { data: redeemedLeave } = useQuery({
    queryKey: leaveKeys.requestDetail(redeemedLeaveId, user?.id ?? null),
    queryFn: ({ signal }) => getLeaveRequestById(redeemedLeaveId, { signal }),
    enabled: isOpen && canViewRedeemedLeave && Boolean(redeemedLeaveId),
    staleTime: 60 * 1000,
  });
  const knownEmployeeLabel = record
    ? employeeLabelMap[record.employeeId]
    : undefined;

  const { data: fallbackEmployee } = useQuery({
    queryKey: employeeKeys.detail(record?.employeeId ?? ""),
    queryFn: ({ signal }) => getEmployeeById(record!.employeeId, { signal }),
    enabled:
      isOpen &&
      Boolean(record?.employeeId) &&
      canViewEmployees &&
      !knownEmployeeLabel,
    staleTime: 5 * 60 * 1000,
  });

  if (!record) return null;

  const employeeDisplay =
    knownEmployeeLabel ||
    (fallbackEmployee
      ? `${fallbackEmployee.firstName} ${fallbackEmployee.lastName} (${fallbackEmployee.employeeCode})`
      : `Employee ID: ${record.employeeId}`);

  const todayIso = getLocalTodayIsoDate();
  const isPastExpiry =
    record.status === "APPROVED" &&
    Boolean(record.expiryDate) &&
    record.expiryDate < todayIso;

  const statusBadgeVariant =
    COMP_OFF_STATUS_BADGE_VARIANTS[record.status as CompOffStatusValue] ??
    "secondary";
  const statusLabel =
    COMP_OFF_STATUS_LABELS[record.status as CompOffStatusValue] ??
    record.status;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Comp-Off Claim Details"
      description={`Attendance date ${record.attendanceDate} · Credit ${record.earnedDays} day(s)`}
      className="max-w-2xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {isError && (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2 text-xs text-destructive">
              <AlertCircle
                className="h-4 w-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Could not refresh latest claim details:{" "}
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
              <RefreshCw className="h-3 w-3" aria-hidden="true" /> Retry
            </Button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 p-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">
              Employee
            </p>
            <p className="text-sm font-semibold text-foreground">
              {employeeDisplay}
            </p>
            <p className="text-[11px] font-mono text-muted-foreground">
              Claim ID: {record.id}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {isFetching && (
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-muted-foreground"
                aria-hidden="true"
              />
            )}
            <Badge
              variant={statusBadgeVariant}
              className="text-xs px-2.5 py-0.5"
            >
              {statusLabel}
            </Badge>
          </div>
        </div>

        {isPastExpiry && (
          <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
            <Info className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              This approved claim is past its expiry date ({record.expiryDate}).
              Expired Comp-Off credits are automatically reconciled daily at
              midnight IST by the background expiry job and cannot be redeemed
              against leave requests.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="rounded-md border border-border p-3 space-y-1">
            <span className="text-xs text-muted-foreground flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              Attendance Date
            </span>
            <p className="font-mono font-semibold text-foreground">
              {record.attendanceDate}
            </p>
          </div>

          <div className="rounded-md border border-border p-3 space-y-1">
            <span className="text-xs text-muted-foreground flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Qualifying Work / Overtime
            </span>
            <p className="font-semibold text-foreground">
              {formatOvertimeDuration(record.overtimeMinutes)}
            </p>
          </div>

          <div className="rounded-md border border-border p-3 space-y-1">
            <span className="text-xs text-muted-foreground">Earned Days</span>
            <p className="font-semibold text-foreground">
              {record.earnedDays} day{record.earnedDays === 1 ? "" : "s"}
            </p>
            {(record.redeemedDays !== undefined ||
              record.remainingDays !== undefined ||
              record.expiredDays !== undefined) && (
              <p className="text-[11px] text-muted-foreground">
                Remaining:{" "}
                {record.remainingDays ??
                  Math.max(
                    0,
                    record.earnedDays -
                      (record.redeemedDays ?? 0) -
                      (record.expiredDays ?? 0),
                  )}
                d · Redeemed: {record.redeemedDays ?? 0}d
                {(record.expiredDays ?? 0) > 0
                  ? ` · Expired: ${record.expiredDays}d`
                  : ""}
              </p>
            )}
          </div>

          <div className="rounded-md border border-border p-3 space-y-1">
            <span className="text-xs text-muted-foreground">Expiry Date</span>
            <p className="font-mono font-semibold text-foreground">
              {record.expiryDate}
            </p>
          </div>
        </div>

        <div className="rounded-md border border-border p-3.5 space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">
            Employee Justification
          </p>
          <p className="text-sm text-foreground whitespace-pre-wrap">
            {record.reason || "—"}
          </p>
        </div>

        <div className="rounded-lg border border-border p-4 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Review &amp; Redemption Audit Trail
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-muted-foreground block">Reviewed By</span>
              <span className="font-mono font-medium text-foreground">
                {record.reviewedBy || "Pending review"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">Reviewed At</span>
              <span className="font-medium text-foreground">
                {formatDateTime(record.reviewedAt)}
              </span>
            </div>
            <div className="sm:col-span-2">
              <span className="text-muted-foreground block">
                Review Remarks
              </span>
              <span className="font-medium text-foreground">
                {record.reviewRemarks || "No remarks recorded"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">Redeemed At</span>
              <span className="font-medium text-foreground">
                {record.redeemedAt
                  ? formatDateTime(record.redeemedAt)
                  : "Not redeemed"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">
                Redeemed Leave Request ID
              </span>
              <span className="font-mono font-medium text-foreground">
                {record.redeemedLeaveRequestId || "—"}
              </span>
              {redeemedLeave && (
                <div className="mt-1 text-[11px] text-muted-foreground">
                  {redeemedLeave.startDate} to {redeemedLeave.endDate} (
                  {redeemedLeave.totalDays} day
                  {redeemedLeave.totalDays === 1 ? "" : "s"}) ·{" "}
                  {LEAVE_REQUEST_STATUS_LABELS[
                    redeemedLeave.status as LeaveRequestStatusValue
                  ] ?? redeemedLeave.status}
                </div>
              )}
              {record.redeemedLeaveRequestId && canViewRedeemedLeave && (
                <Link
                  href={leavesHref}
                  className="mt-1 inline-block text-[11px] font-medium text-primary hover:underline"
                >
                  View in My Leaves
                </Link>
              )}
            </div>
            <div>
              <span className="text-muted-foreground block">Submitted At</span>
              <span className="font-medium text-foreground">
                {formatDateTime(record.createdAt)}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">Last Updated</span>
              <span className="font-medium text-foreground">
                {formatDateTime(record.updatedAt)}
              </span>
            </div>
          </div>
          {record.redemptions && record.redemptions.length > 0 && (
            <div className="pt-2 border-t border-border/60 space-y-1.5">
              <span className="text-[11px] font-semibold text-muted-foreground block">
                Partial &amp; Lot Redemptions ({record.redemptions.length})
              </span>
              <div className="space-y-1">
                {record.redemptions.map((entry, idx) => (
                  <div
                    key={`${entry.leaveRequestId}-${idx}`}
                    className="flex items-center justify-between text-[11px] rounded border border-border/60 px-2 py-1"
                  >
                    <span className="font-mono text-foreground">
                      Req #{entry.leaveRequestId.slice(-8)} · {entry.days}d
                    </span>
                    <span className="text-muted-foreground">
                      {formatDateTime(entry.redeemedAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {record.status === "PENDING" && (
            <p className="text-[11px] text-muted-foreground pt-1 border-t border-border/60">
              Pending claims await reporting manager or HR review and cannot be
              cancelled from self-service.
            </p>
          )}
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
