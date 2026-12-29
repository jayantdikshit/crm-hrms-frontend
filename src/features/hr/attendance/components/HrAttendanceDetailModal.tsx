"use client";

import * as React from "react";
import { Calendar, Clock, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import {
  formatAttendanceDate,
  formatAttendanceDateTime,
  formatAttendanceTime,
  formatBreakSessionDisplay,
  formatEmployeeDisplayParts,
  formatLateDurationLabel,
  formatWorkModeLabel,
  getAttendanceOffDayBadge,
  getAttendanceStatusLabel,
  getAttendanceStatusVariant,
  isHrResolvedAttendance,
  resolveBreakDisplayMetrics,
} from "@/features/hr/attendance/attendanceUiHelpers";
import { formatMinutesDuration } from "@/schemas/attendance.schema";
import type { AttendanceRecord } from "@/features/hr/attendance/types";

export interface HrAttendanceDetailModalProps {
  isOpen: boolean;
  record: AttendanceRecord | null;
  onClose: () => void;
}

export function HrAttendanceDetailModal({
  isOpen,
  record,
  onClose,
}: HrAttendanceDetailModalProps) {
  if (!record) return null;

  const empParts = formatEmployeeDisplayParts(record);
  const statusVariant = getAttendanceStatusVariant(record.status);
  const statusLabel = getAttendanceStatusLabel(record.status);
  const breakMetrics = resolveBreakDisplayMetrics(record);
  const hrResolved = isHrResolvedAttendance(record);
  const offDayBadge = getAttendanceOffDayBadge(record);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Attendance Record Details"
      description={`Attendance date ${record.attendanceDate}`}
      className="max-w-xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 p-4">
          <div className="space-y-1">
            <p className="text-sm font-bold text-foreground">
              {empParts.name}
              {empParts.code && (
                <span className="ml-2 font-mono text-xs font-medium text-muted-foreground">
                  ({empParts.code})
                </span>
              )}
            </p>
            <p className="text-muted-foreground flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{formatAttendanceDate(record.attendanceDate)}</span>
              <span>&bull;</span>
              <span>{formatWorkModeLabel(record.workMode)}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={statusVariant}>{statusLabel}</Badge>
            {offDayBadge && (
              <Badge variant="secondary" className="font-semibold text-sky-700 dark:text-sky-300">
                {offDayBadge.label}
              </Badge>
            )}
            {hrResolved && (
              <Badge variant="info" className="font-semibold">
                HR Resolved
              </Badge>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-md border border-border p-3 space-y-1">
            <span className="text-muted-foreground flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Check-In / Check-Out
            </span>
            <p className="font-mono font-semibold text-foreground">
              {formatAttendanceTime(record.checkInTime)} &rarr;{" "}
              {formatAttendanceTime(record.checkOutTime)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Sources: {record.checkInSource ?? "—"} /{" "}
              {record.checkOutSource ?? "—"}
            </p>
          </div>

          <div className="rounded-md border border-border p-3 space-y-1">
            <span className="text-muted-foreground block">
              Server Work &amp; Punctuality Metrics
            </span>
            <p className="font-semibold text-foreground">
              Work: {formatMinutesDuration(record.totalWorkMinutes)}
              {breakMetrics.actualWorkMinutes !== null &&
                breakMetrics.hasPolicyBreakAdjustment && (
                  <span className="ml-1.5 font-normal text-muted-foreground">
                    (Actual: {formatMinutesDuration(breakMetrics.actualWorkMinutes)})
                  </span>
                )}
            </p>
            <p className="text-muted-foreground">
              {formatLateDurationLabel(
                record.isLate,
                record.lateMinutes,
                Boolean(record.checkInTime),
              )}
              {record.overtimeMinutes > 0 && (
                <span className="ml-2 text-emerald-600 font-semibold">
                  +{formatMinutesDuration(record.overtimeMinutes)} OT
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="rounded-md border border-border p-3 space-y-1.5">
          <span className="text-muted-foreground font-medium block">
            Breaks ({formatMinutesDuration(record.totalBreakMinutes)} actual
            {breakMetrics.hasPolicyBreakAdjustment &&
              breakMetrics.policyBreakMinutes !== null &&
              ` · Policy Break Deducted: ${formatMinutesDuration(breakMetrics.policyBreakMinutes)}`}
            )
          </span>
          {record.breaks && record.breaks.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {record.breaks.map((b, idx) => {
                const info = formatBreakSessionDisplay(b);
                return (
                  <span
                    key={`detail-break-${idx}`}
                    title={info.tooltip}
                    className="px-2 py-0.5 rounded bg-muted/40 border border-border text-[11px] font-mono text-foreground"
                  >
                    {info.summaryText}
                  </span>
                );
              })}
            </div>
          ) : (
            <p className="text-muted-foreground">No breaks recorded.</p>
          )}
        </div>

        {hrResolved && (
          <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 font-semibold text-foreground">
              <ShieldCheck className="h-4 w-4 text-sky-600" aria-hidden="true" />
              <span>HR Resolution Audit Metadata</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <span className="text-muted-foreground block">Resolved By (Actor ID)</span>
                <span className="font-mono font-medium text-foreground break-all">
                  {record.resolvedBy || "—"}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block">Resolved At</span>
                <span className="font-medium text-foreground">
                  {formatAttendanceDateTime(record.resolvedAt)}
                </span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-muted-foreground block">Resolution Reason</span>
                <p className="font-medium text-foreground break-words">
                  {record.resolutionReason || "—"}
                </p>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Current status: <span className="font-semibold">{statusLabel}</span>.
              Previous status snapshot before resolution is stored in server
              Audit Logs (not returned directly on the attendance list payload).
            </p>
          </div>
        )}
      </div>

      <div className="shrink-0 flex justify-end px-6 py-3.5 border-t border-border bg-muted/20">
        <Button type="button" size="sm" variant="outline" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
