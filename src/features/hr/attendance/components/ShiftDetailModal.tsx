"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getShiftById,
  shiftKeys,
} from "@/features/hr/attendance/attendanceService";
import { ORG_LOOKUP_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import { getErrorMessage } from "@/lib/error/apiError";

export interface ShiftDetailModalProps {
  shiftId: string | null;
  onClose: () => void;
}

function fmtMins(mins?: number): string {
  if (mins === undefined || mins === null) return "0m";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m (${mins}m)` : `${m}m`;
}

export function ShiftDetailModal({ shiftId, onClose }: ShiftDetailModalProps) {
  const {
    data: shift,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: shiftKeys.detail(shiftId || ""),
    queryFn: ({ signal }) => getShiftById(shiftId!, { signal }),
    enabled: Boolean(shiftId),
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });

  return (
    <Modal
      isOpen={Boolean(shiftId)}
      onClose={onClose}
      title={shift ? `${shift.name} (${shift.code})` : "Shift Configuration"}
      description="Complete shift timings, thresholds, and lifecycle details."
      className="max-w-lg"
    >
      {isLoading ? (
        <div className="py-10 flex items-center justify-center text-xs text-muted-foreground gap-2">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading shift configuration...
        </div>
      ) : isError ? (
        <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4 flex items-center justify-between gap-3 text-xs">
          <span className="flex items-center gap-2 text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {getErrorMessage(error, "Unable to load shift details.")}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-7 text-xs gap-1"
          >
            <RefreshCw
              className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`}
            />
            Retry
          </Button>
        </div>
      ) : shift ? (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="font-mono">
              {shift.code}
            </Badge>
            <Badge variant={shift.isActive ? "success" : "secondary"}>
              {shift.isActive ? "Active" : "Inactive"}
            </Badge>
            {shift.isDefault && <Badge variant="info">Org Default</Badge>}
            {shift.isOvernight && (
              <Badge variant="warning">Overnight Shift</Badge>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-lg border border-border p-3 bg-muted/20">
            <div>
              <span className="text-muted-foreground block">Start Time</span>
              <strong className="font-mono text-sm">{shift.startTime}</strong>
            </div>
            <div>
              <span className="text-muted-foreground block">End Time</span>
              <strong className="font-mono text-sm">{shift.endTime}</strong>
            </div>
            <div>
              <span className="text-muted-foreground block">Grace Period</span>
              <strong>{shift.gracePeriodMinutes}m</strong>
            </div>
            <div>
              <span className="text-muted-foreground block">
                Expected Break
              </span>
              <strong>{shift.breakDurationMinutes}m</strong>
            </div>
            <div>
              <span className="text-muted-foreground block">
                Full Day Threshold
              </span>
              <strong>{fmtMins(shift.minWorkMinutesForFullDay)}</strong>
            </div>
            <div>
              <span className="text-muted-foreground block">
                Half Day Threshold
              </span>
              <strong>{fmtMins(shift.minWorkMinutesForHalfDay)}</strong>
            </div>
            <div>
              <span className="text-muted-foreground block">
                Overtime Threshold
              </span>
              <strong>{fmtMins(shift.overtimeThresholdMinutes)}</strong>
            </div>
            <div>
              <span className="text-muted-foreground block">Shift ID</span>
              <strong className="font-mono text-[11px]">{shift.id}</strong>
            </div>
          </div>

          {(shift.createdAt || shift.updatedAt) && (
            <div className="flex flex-wrap items-center justify-between text-[11px] text-muted-foreground border-t border-border/60 pt-2">
              <span>
                Created:{" "}
                {shift.createdAt
                  ? new Date(shift.createdAt).toLocaleDateString()
                  : "—"}
              </span>
              <span>
                Updated:{" "}
                {shift.updatedAt
                  ? new Date(shift.updatedAt).toLocaleDateString()
                  : "—"}
              </span>
            </div>
          )}

          <div className="flex justify-end">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
