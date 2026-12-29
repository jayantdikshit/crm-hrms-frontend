"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Coffee,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  MAX_BREAKS_PER_DAY,
  formatMinutesDuration,
} from "@/schemas/attendance.schema";
import {
  formatAttendanceTime,
  formatBreakSessionDisplay,
  formatLateDurationLabel,
  formatWorkModeLabel,
  resolveBreakDisplayMetrics,
  resolvePunchClockState,
  resolveWorkModeCheckInState,
} from "@/features/hr/attendance/attendanceUiHelpers";
import type {
  BreakType,
  TodayAttendanceStatus,
  WorkMode,
} from "@/features/hr/attendance/types";

export interface AttendancePunchClockCardProps {
  todayStatus?: TodayAttendanceStatus | null;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  canCreate: boolean;
  isRemoteAllowed?: boolean;
  workMode: WorkMode;
  onWorkModeChange: (mode: WorkMode) => void;
  punchNotes: string;
  onPunchNotesChange: (notes: string) => void;
  breakType: BreakType;
  onBreakTypeChange: (type: BreakType) => void;
  breakNote: string;
  onBreakNoteChange: (note: string) => void;
  isPending: boolean;
  punchError?: string | null;
  onDismissPunchError?: () => void;
  onPunch: (action: "in" | "out" | "break-start" | "break-end") => void;
  onRequestWorkMode?: () => void;
  breakReferenceTime?: Date | string | null;
}

export function AttendancePunchClockCard({
  todayStatus,
  isLoading,
  isError,
  error,
  onRetry,
  canCreate,
  isRemoteAllowed,
  workMode,
  onWorkModeChange,
  punchNotes,
  onPunchNotesChange,
  breakType,
  onBreakTypeChange,
  breakNote,
  onBreakNoteChange,
  isPending,
  punchError,
  onDismissPunchError,
  onPunch,
  onRequestWorkMode,
  breakReferenceTime,
}: AttendancePunchClockCardProps) {
  const att = todayStatus?.attendance ?? null;
  const breakCount = att?.breaks?.length ?? 0;
  const breakMetrics = att ? resolveBreakDisplayMetrics(att) : null;
  const clockState = resolvePunchClockState(todayStatus);
  const workModeState = resolveWorkModeCheckInState({
    todayStatus,
    isRemoteAllowed,
    selectedWorkMode: workMode,
    phase: clockState.phase,
  });
  const approvedWorkMode = workModeState.approvedWorkMode;
  const approvedReq = todayStatus?.approvedWorkModeRequest ?? null;
  const effectiveSelectWorkMode = workModeState.effectiveWorkMode;

  return (
    <Card className="border-border bg-card shadow-xs">
      <CardContent className="p-4 sm:p-5">
        {isLoading ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Loading today&apos;s attendance status...</span>
          </div>
        ) : isError ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-destructive py-1">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Unable to load today&apos;s attendance status:{" "}
                {getErrorMessage(error)}
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onRetry}
              className="h-8 text-xs gap-1.5 self-start sm:self-auto"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Today's Attendance Summary */}
            <div className="space-y-3">
              {/* Status badges row */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="h-7 w-7 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                </div>
                <h2 className="text-sm font-semibold text-foreground">
                  Today&apos;s Attendance
                </h2>
                <Badge variant={clockState.variant} className="text-[11px]">
                  {clockState.label}
                </Badge>
                <Badge
                  variant={workModeState.remoteBadgeVariant}
                  className="text-[10px]"
                >
                  {workModeState.remoteBadgeLabel}
                </Badge>
                {approvedWorkMode === "WORK_FROM_HOME" && (
                  <Badge variant="info" className="text-[10px]">
                    WFH Approved
                  </Badge>
                )}
                {approvedWorkMode === "ON_DUTY" && (
                  <Badge variant="info" className="text-[10px]">
                    On Duty Approved
                    {approvedReq?.destination
                      ? ` \u00b7 ${approvedReq.destination}`
                      : ""}
                  </Badge>
                )}
                {att?.checkoutNeedsReview && (
                  <Badge variant="warning" className="text-[10px]">
                    Checkout Review Flagged
                  </Badge>
                )}
                {att?.isLate && (att.lateMinutes ?? 0) > 0 && (
                  <Badge variant="warning" className="text-[10px]">
                    {formatLateDurationLabel(att.isLate, att.lateMinutes)}
                  </Badge>
                )}
                {att?.isEarlyDeparture && (
                  <Badge variant="warning" className="text-[10px]">
                    Early Leave {formatMinutesDuration(att.earlyDepartureMinutes)}
                  </Badge>
                )}
                {att?.shiftSnapshot?.isOvernight && (
                  <Badge variant="info" className="text-[10px]">
                    Overnight
                  </Badge>
                )}
              </div>

              {/* Attendance detail grid or pre-checkin message */}
              {att ? (
                <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-2.5 text-xs">
                  <div className="space-y-0.5">
                    <dt className="text-muted-foreground">Shift</dt>
                    <dd className="font-medium text-foreground">
                      {att.shiftSnapshot?.name || "Default"}
                      {att.shiftSnapshot && (
                        <span className="text-muted-foreground font-normal ml-1">
                          ({att.shiftSnapshot.startTime}&ndash;
                          {att.shiftSnapshot.endTime})
                        </span>
                      )}
                    </dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-muted-foreground">Work Mode</dt>
                    <dd className="font-medium text-foreground">
                      {formatWorkModeLabel(att.workMode)}
                    </dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-muted-foreground">Check In</dt>
                    <dd className="font-mono font-medium text-foreground">
                      {formatAttendanceTime(att.checkInTime)}
                    </dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-muted-foreground">Check Out</dt>
                    <dd className="font-mono font-medium">
                      {att.checkOutTime ? (
                        <span className="text-foreground">
                          {formatAttendanceTime(att.checkOutTime)}
                        </span>
                      ) : clockState.phase === "CHECKED_IN" ||
                        clockState.phase === "ON_BREAK" ? (
                        <span className="text-primary">Active</span>
                      ) : (
                        <span className="text-muted-foreground">&mdash;</span>
                      )}
                    </dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-muted-foreground">
                      {breakMetrics?.hasPolicyBreakAdjustment
                        ? "Counted Working Time"
                        : "Working Duration"}
                    </dt>
                    <dd className="font-medium text-foreground tabular-nums">
                      {formatMinutesDuration(att.totalWorkMinutes)}
                    </dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-muted-foreground">
                      {breakMetrics?.hasPolicyBreakAdjustment
                        ? "Actual Break"
                        : "Break Duration"}
                    </dt>
                    <dd
                      className="font-medium text-foreground tabular-nums"
                      title={
                        breakCount > 0
                          ? "Completed whole break minutes summed across closed breaks (FLOOR policy). See individual break durations below for exact elapsed seconds."
                          : undefined
                      }
                    >
                      {formatMinutesDuration(att.totalBreakMinutes)}
                      <span className="text-muted-foreground font-normal ml-1">
                        ({breakCount}/{MAX_BREAKS_PER_DAY}
                        {att.breaks.some((b) => Boolean(b.endTime))
                          ? " · completed mins"
                          : ""}
                        )
                      </span>
                    </dd>
                  </div>
                  {breakMetrics?.hasPolicyBreakAdjustment &&
                    breakMetrics.policyBreakMinutes !== null && (
                      <div className="space-y-0.5">
                        <dt className="text-muted-foreground">
                          Policy Break Deducted
                        </dt>
                        <dd className="font-medium text-foreground tabular-nums">
                          {formatMinutesDuration(
                            breakMetrics.policyBreakMinutes,
                          )}
                        </dd>
                      </div>
                    )}
                  {att.overtimeMinutes > 0 && (
                    <div className="space-y-0.5">
                      <dt className="text-muted-foreground">Overtime</dt>
                      <dd className="font-semibold text-emerald-600 tabular-nums">
                        +{formatMinutesDuration(att.overtimeMinutes)}
                      </dd>
                    </div>
                  )}
                  {todayStatus?.officeVerificationMode && (
                    <div className="space-y-0.5">
                      <dt className="text-muted-foreground">Verification</dt>
                      <dd className="font-medium text-foreground">
                        {todayStatus.officeVerificationMode === "GPS_ONLY"
                          ? "GPS Geofence"
                          : "Office IP"}
                      </dd>
                    </div>
                  )}
                </dl>
              ) : (
                <div className="space-y-1.5">
                  {todayStatus?.officeVerificationMode && (
                    <p className="text-xs text-muted-foreground">
                      Verification:{" "}
                      <span className="font-medium text-foreground">
                        {todayStatus.officeVerificationMode === "GPS_ONLY"
                          ? "GPS Geofence Required"
                          : "Office IP"}
                      </span>
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">
                      {workModeState.statusMessage}
                    </p>
                    {canCreate &&
                      workModeState.canRequestWorkMode &&
                      onRequestWorkMode && (
                        <Button
                          type="button"
                          size="sm"
                          variant="link"
                          onClick={onRequestWorkMode}
                          className="h-auto p-0 text-xs font-medium shrink-0"
                        >
                          Request WFH / On Duty
                        </Button>
                      )}
                  </div>
                </div>
              )}

              {clockState.phase === "CHECKED_OUT" && (
                <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/40 px-3 py-1.5 rounded-md">
                  <CheckCircle2
                    className="h-3.5 w-3.5 text-emerald-600 shrink-0"
                    aria-hidden="true"
                  />
                  <span>Today&apos;s shift logged</span>
                </div>
              )}
            </div>

            {/* Punch Controls */}
            {punchError && (
              <div
                role="alert"
                className="flex items-start justify-between gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{punchError}</span>
                </div>
                {onDismissPunchError && (
                  <button
                    type="button"
                    onClick={onDismissPunchError}
                    className="text-[11px] font-medium underline underline-offset-2 shrink-0 hover:opacity-80"
                  >
                    Dismiss
                  </button>
                )}
              </div>
            )}
            {canCreate &&
              (clockState.canCheckIn ||
                clockState.canCheckOut ||
                clockState.canEndBreak) && (
                <div className="pt-3 border-t border-border/60 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
                  {clockState.canCheckIn && (
                    <div className="grid grid-cols-1 sm:grid-cols-[180px_minmax(0,1fr)_auto] gap-2.5 w-full items-center">
                      <Select
                        aria-label="Work mode"
                        value={effectiveSelectWorkMode}
                        disabled={isPending}
                        onChange={(e) =>
                          onWorkModeChange(e.target.value as WorkMode)
                        }
                        className="h-9 text-xs"
                      >
                        <option value="OFFICE">Office</option>
                        {approvedWorkMode === "WORK_FROM_HOME" && (
                          <option value="WORK_FROM_HOME">
                            Work From Home (Approved)
                          </option>
                        )}
                        {approvedWorkMode === "ON_DUTY" && (
                          <option value="ON_DUTY">On Duty (Approved)</option>
                        )}
                      </Select>
                      <Input
                        placeholder="Optional check-in note..."
                        value={punchNotes}
                        disabled={isPending}
                        maxLength={200}
                        onChange={(e) => onPunchNotesChange(e.target.value)}
                        className="h-9 text-xs"
                      />
                      <Button
                        type="button"
                        onClick={() => onPunch("in")}
                        disabled={isPending}
                        className="h-9 px-4 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shrink-0 w-full sm:w-auto"
                      >
                        {isPending ? (
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        Check In
                      </Button>
                    </div>
                  )}

                  {clockState.phase === "CHECKED_IN" && (
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 w-full">
                      {breakCount < MAX_BREAKS_PER_DAY ? (
                        <div className="grid grid-cols-1 sm:grid-cols-[145px_minmax(140px,1fr)_auto] gap-2 items-center flex-1">
                          <Select
                            aria-label="Break type"
                            value={breakType}
                            disabled={isPending}
                            onChange={(e) =>
                              onBreakTypeChange(e.target.value as BreakType)
                            }
                            className="h-9 text-xs"
                          >
                            <option value="LUNCH">Lunch Break</option>
                            <option value="TEA">Tea Break</option>
                            <option value="PERSONAL">Personal Break</option>
                            <option value="OTHER">Other Break</option>
                          </Select>
                          <Input
                            placeholder="Break note (optional)"
                            value={breakNote}
                            disabled={isPending}
                            maxLength={200}
                            onChange={(e) => onBreakNoteChange(e.target.value)}
                            className="h-9 text-xs"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => onPunch("break-start")}
                            disabled={isPending}
                            className="h-9 px-3 text-xs gap-1.5 shrink-0"
                          >
                            <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                            Start Break
                          </Button>
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          Daily break limit ({MAX_BREAKS_PER_DAY}) reached.
                        </p>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-[minmax(160px,220px)_auto] gap-2 items-center shrink-0">
                        <Input
                          placeholder="Check-out note (optional)"
                          value={punchNotes}
                          disabled={isPending}
                          maxLength={200}
                          onChange={(e) => onPunchNotesChange(e.target.value)}
                          className="h-9 text-xs"
                        />
                        <Button
                          type="button"
                          variant="destructive"
                          onClick={() => onPunch("out")}
                          disabled={isPending}
                          className="h-9 px-4 text-xs gap-1.5 shrink-0"
                        >
                          {isPending ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <LogOut
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          )}
                          Check Out
                        </Button>
                      </div>
                    </div>
                  )}

                  {clockState.phase === "ON_BREAK" && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 w-full">
                      <Input
                        placeholder="End break note (optional)"
                        value={breakNote}
                        disabled={isPending}
                        maxLength={200}
                        onChange={(e) => onBreakNoteChange(e.target.value)}
                        className="h-9 text-xs sm:max-w-xs"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          onClick={() => onPunch("break-end")}
                          disabled={isPending}
                          className="h-9 px-4 text-xs gap-1.5 bg-amber-600 hover:bg-amber-700 text-white"
                        >
                          {isPending ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <Coffee
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          )}
                          Resume Work (End Break)
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => onPunch("out")}
                          disabled={isPending}
                          className="h-9 px-3 text-xs gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10"
                        >
                          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                          Check Out
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}

            {/* Today's Breaks Pills */}
            {att && att.breaks && att.breaks.length > 0 && (
              <div className="pt-2.5 border-t border-border/50 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                <span className="font-medium text-foreground">
                  Today&apos;s Breaks:
                </span>
                {att.breaks.map((b, idx) => {
                  const breakInfo = formatBreakSessionDisplay(b, {
                    activeReferenceTime: breakReferenceTime,
                  });
                  return (
                    <span
                      key={`${b.startTime}-${idx}`}
                      data-testid={`break-pill-${idx}`}
                      title={breakInfo.tooltip}
                      className="px-2 py-0.5 rounded bg-muted/40 border border-border/60 font-mono"
                    >
                      {breakInfo.summaryText}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
