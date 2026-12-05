"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Coffee,
  Eye,
  FileCheck2,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  UserCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { ZodError } from "zod";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { ORG_LIST_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import {
  approveRegularization,
  attendanceKeys,
  checkIn,
  checkOut,
  createRegularization,
  endBreak,
  getAttendanceCalendar,
  getAttendanceSummary,
  getTodayAttendance,
  invalidateAttendanceQueries,
  listAttendanceReports,
  listRegularizations,
  listShifts,
  recordManualAttendance,
  rejectRegularization,
  shiftKeys,
  startBreak,
} from "@/features/hr/attendance/attendanceService";
import { RegularizationDetailModal } from "@/features/hr/attendance/components/RegularizationDetailModal";
import { ShiftsTabSection } from "@/features/hr/attendance/components/ShiftsTabSection";
import { listEmployees } from "@/features/hr/employees/employeesService";
import { getDepartmentsList } from "@/features/dashboard/dashboardService";
import {
  ATTENDANCE_STATUS_LABELS,
  BREAK_TYPE_LABELS,
  buildCreateRegularizationPayload,
  formatMinutesDuration,
  getAttendanceMonthDateRange,
  MAX_BREAKS_PER_DAY,
  REGULARIZATION_MAX_PAST_DAYS,
  REGULARIZATION_STATUS_LABELS,
  REGULARIZATION_STATUSES,
  REGULARIZATION_TYPE_LABELS,
  type BreakTypeValue,
  type RegularizationStatusValue,
  type RegularizationTypeValue,
} from "@/schemas/attendance.schema";
import { getLocalTodayIsoDate } from "@/schemas/date.utils";
import type {
  AttendanceRegularizationItem,
  AttendanceStatus,
  BreakType,
  RegularizationStatus,
  RegularizationType,
  WorkMode,
} from "@/features/hr/attendance/types";

const STATUS_VARIANTS: Record<
  string,
  "success" | "warning" | "secondary" | "destructive" | "info"
> = {
  PRESENT: "success",
  CHECKED_IN: "info",
  REGULARIZED: "success",
  ON_BREAK: "warning",
  LATE: "warning",
  HALF_DAY: "warning",
  ABSENT: "destructive",
  INCOMPLETE: "destructive",
  ON_LEAVE: "secondary",
  WEEK_OFF: "secondary",
  HOLIDAY: "secondary",
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "destructive",
  CANCELLED: "secondary",
};

function formatTime(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AttendancePage() {
  const { user, hasPermission, hasAnyPermission } = useAuth();
  const queryClient = useQueryClient();
  const punchLockRef = React.useRef(false);
  const regSubmitLockRef = React.useRef(false);

  const canViewAttendance = hasPermission("attendance.view");
  const canCreate = hasPermission("attendance.create");
  const canAccessEssAttendance = hasAnyPermission(
    "attendance.view",
    "attendance.create",
  );
  const canEdit = hasPermission("attendance.edit");
  const canApprove = hasPermission("attendance.approve");
  const canViewEmployees = hasPermission("employees.view");
  const canViewDepartments = hasPermission("departments.view");
  const canViewDesignations = hasPermission("designations.view");
  const canManageAdminAttendance = canEdit;

  const [activeTab, setActiveTab] = React.useState<
    "reports" | "regularizations" | "shifts" | "manual"
  >("reports");
  const [hrViewMode, setHrViewMode] = React.useState<"reports" | "my-calendar">(
    "reports",
  );

  // Punch controls
  const [workMode, setWorkMode] = React.useState<WorkMode>("OFFICE");
  const [punchNotes, setPunchNotes] = React.useState("");
  const [breakType, setBreakType] = React.useState<BreakType>("LUNCH");
  const [breakNote, setBreakNote] = React.useState("");

  // Dates & Filters
  const todayStr = getLocalTodayIsoDate();
  const initialRange = getAttendanceMonthDateRange(
    new Date().getFullYear(),
    new Date().getMonth() + 1,
  );
  const [startDate, setStartDate] = React.useState(initialRange.startDate);
  const [endDate, setEndDate] = React.useState(todayStr);
  const [statusFilter, setStatusFilter] = React.useState("");
  const [employeeFilter, setEmployeeFilter] = React.useState("");
  const [deptFilter, setDeptFilter] = React.useState("");
  const [reportsPage, setReportsPage] = React.useState(1);

  const [summaryYear, setSummaryYear] = React.useState(() =>
    new Date().getFullYear(),
  );
  const [summaryMonth, setSummaryMonth] = React.useState(
    () => new Date().getMonth() + 1,
  );

  // Regularization filters, pagination & modals
  const [regPage, setRegPage] = React.useState(1);
  const [regStatusFilter, setRegStatusFilter] = React.useState<
    RegularizationStatus | ""
  >("");
  const [regStartDate, setRegStartDate] = React.useState("");
  const [regEndDate, setRegEndDate] = React.useState("");
  const [regModalOpen, setRegModalOpen] = React.useState(false);
  const [regFormError, setRegFormError] = React.useState<string | null>(null);
  const [detailReg, setDetailReg] =
    React.useState<AttendanceRegularizationItem | null>(null);
  const [regForm, setRegForm] = React.useState<{
    attendanceDate: string;
    type: RegularizationType;
    requestedCheckInTime: string;
    requestedCheckOutTime: string;
    reason: string;
    attendanceId?: string;
  }>({
    attendanceDate: todayStr,
    type: "TIME_CORRECTION",
    requestedCheckInTime: "09:00",
    requestedCheckOutTime: "18:00",
    reason: "",
  });

  // Manual attendance form (HR/Admin only)
  const [manualForm, setManualForm] = React.useState({
    employeeId: "",
    attendanceDate: todayStr,
    checkInTime: "09:00",
    checkOutTime: "18:00",
    shiftId: "",
    workMode: "OFFICE" as WorkMode,
    notes: "",
  });

  // Queries
  const {
    data: todayStatus,
    isLoading: loadingToday,
    isError: isTodayError,
    error: todayError,
    refetch: refetchToday,
  } = useQuery({
    queryKey: attendanceKeys.today(user?.id),
    queryFn: ({ signal }) => getTodayAttendance({ signal }),
    enabled: canAccessEssAttendance,
  });

  const { data: empRes } = useQuery({
    queryKey: ["attendance-employees"],
    queryFn: () => listEmployees({ limit: 100 }),
    enabled: canViewEmployees,
  });
  const employees = React.useMemo(() => empRes?.data || [], [empRes?.data]);

  const { data: departments = [] } = useQuery({
    queryKey: ["attendance-departments"],
    queryFn: () => getDepartmentsList(false),
    enabled: canViewDepartments,
  });

  const showMyCalendar =
    !canViewAttendance || hrViewMode === "my-calendar";

  const {
    data: reportsRes,
    isLoading: loadingReports,
    isError: isReportsError,
    error: reportsError,
    refetch: refetchReports,
    isFetching: fetchingReports,
  } = useQuery({
    queryKey: attendanceKeys.reports({
      startDate,
      endDate,
      statusFilter,
      employeeFilter,
      deptFilter,
      page: reportsPage,
    }),
    queryFn: ({ signal }) =>
      listAttendanceReports(
        {
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          status: statusFilter || undefined,
          employeeId: employeeFilter || undefined,
          departmentId: deptFilter || undefined,
          page: reportsPage,
          limit: 20,
        },
        { signal },
      ),
    enabled: canViewAttendance && activeTab === "reports" && !showMyCalendar,
  });
  const reports = reportsRes?.data || [];
  const reportsMeta = reportsRes?.meta || {
    total: reports.length,
    page: reportsPage,
    limit: 20,
    totalPages: 1,
  };

  const {
    data: myCalendarRecords = [],
    isLoading: loadingCalendar,
    isFetching: fetchingCalendar,
    isError: isCalendarError,
    error: calendarError,
    refetch: refetchCalendar,
  } = useQuery({
    queryKey: attendanceKeys.calendar(user?.id, { startDate, endDate }),
    queryFn: ({ signal }) =>
      getAttendanceCalendar({ startDate, endDate }, { signal }),
    enabled:
      canAccessEssAttendance &&
      activeTab === "reports" &&
      showMyCalendar &&
      Boolean(startDate) &&
      Boolean(endDate) &&
      startDate <= endDate,
  });

  const filteredCalendarRecords = React.useMemo(() => {
    const list = statusFilter
      ? myCalendarRecords.filter((r) => r.status === statusFilter)
      : myCalendarRecords;
    return [...list].sort((a, b) =>
      b.attendanceDate.localeCompare(a.attendanceDate),
    );
  }, [myCalendarRecords, statusFilter]);

  const summaryEmployeeParam = canViewAttendance
    ? employeeFilter || undefined
    : undefined;

  const {
    data: summaryData,
    isLoading: loadingSummary,
  } = useQuery({
    queryKey: attendanceKeys.summary(user?.id, {
      employeeId: summaryEmployeeParam,
      year: summaryYear,
      month: summaryMonth,
    }),
    queryFn: ({ signal }) =>
      getAttendanceSummary(
        {
          employeeId: summaryEmployeeParam,
          year: summaryYear,
          month: summaryMonth,
        },
        { signal },
      ),
    enabled: canAccessEssAttendance && activeTab === "reports",
  });

  const regQueryParams = React.useMemo(
    () => ({
      page: regPage,
      limit: 20,
      ...(regStatusFilter ? { status: regStatusFilter } : {}),
      ...(regStartDate ? { startDate: regStartDate } : {}),
      ...(regEndDate ? { endDate: regEndDate } : {}),
    }),
    [regPage, regStatusFilter, regStartDate, regEndDate],
  );

  const {
    data: regRes,
    isLoading: loadingRegs,
    isFetching: fetchingRegs,
    isError: isRegError,
    error: regError,
    refetch: refetchRegs,
  } = useQuery({
    queryKey: attendanceKeys.regularizations(user?.id, regQueryParams),
    queryFn: ({ signal }) => listRegularizations(regQueryParams, { signal }),
    enabled: canAccessEssAttendance && activeTab === "regularizations",
  });
  const regularizations = regRes?.data || [];
  const regMeta = regRes?.meta || {
    total: regularizations.length,
    page: regPage,
    limit: 20,
    totalPages: 1,
  };

  const { data: shifts = [], refetch: refetchShifts } = useQuery({
    queryKey: shiftKeys.list(),
    queryFn: ({ signal }) => listShifts(undefined, { signal }),
    enabled: canViewAttendance,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  const empMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    employees.forEach((e) => {
      map[e.id] = `${e.firstName} ${e.lastName} (${e.employeeCode})`;
    });
    return map;
  }, [employees]);

  const refreshAll = async () => {
    await invalidateAttendanceQueries(queryClient);
    const tasks: Promise<unknown>[] = [];
    if (canAccessEssAttendance) {
      tasks.push(refetchToday());
      if (showMyCalendar) tasks.push(refetchCalendar());
      if (activeTab === "regularizations") tasks.push(refetchRegs());
    }
    if (canViewAttendance) {
      tasks.push(refetchShifts());
      if (!showMyCalendar) tasks.push(refetchReports());
    }
    await Promise.all(tasks);
  };

  // Punch mutations with duplicate-click guard
  const punchMutation = useMutation({
    mutationFn: async (action: "in" | "out" | "break-start" | "break-end") => {
      if (action === "in") {
        return checkIn({ workMode, notes: punchNotes.trim() || undefined });
      }
      if (action === "out") {
        return checkOut({ notes: punchNotes.trim() || undefined });
      }
      if (action === "break-start") {
        return startBreak({
          type: breakType,
          note: breakNote.trim() || undefined,
        });
      }
      return endBreak(breakNote.trim() || undefined);
    },
    onSuccess: async (_res, action) => {
      toast.success(
        action === "in"
          ? "Checked in successfully"
          : action === "out"
            ? "Checked out successfully"
            : action === "break-start"
              ? "Break started"
              : "Break ended",
      );
      setPunchNotes("");
      setBreakNote("");
      await invalidateAttendanceQueries(queryClient);
    },
    onError: (err: unknown) => {
      toast.error("Punch operation failed", {
        description: getErrorMessage(err),
      });
    },
    onSettled: () => {
      punchLockRef.current = false;
    },
  });

  const triggerPunch = (
    action: "in" | "out" | "break-start" | "break-end",
  ) => {
    if (punchLockRef.current || punchMutation.isPending) return;
    punchLockRef.current = true;
    punchMutation.mutate(action);
  };

  const submitManualMutation = useMutation({
    mutationFn: () =>
      recordManualAttendance({
        employeeId: manualForm.employeeId,
        attendanceDate: manualForm.attendanceDate,
        checkInTime: manualForm.checkInTime,
        checkOutTime: manualForm.checkOutTime || undefined,
        shiftId: manualForm.shiftId || undefined,
        workMode: manualForm.workMode,
        notes: manualForm.notes.trim() || undefined,
      }),
    onSuccess: async () => {
      toast.success("Manual attendance logged");
      await invalidateAttendanceQueries(queryClient);
    },
    onError: (err: unknown) =>
      toast.error("Failed to record attendance", {
        description: getErrorMessage(err),
      }),
  });

  const submitRegMutation = useMutation({
    mutationFn: async () => {
      const payload = buildCreateRegularizationPayload({
        attendanceDate: regForm.attendanceDate,
        type: regForm.type,
        requestedCheckInTime: regForm.requestedCheckInTime || undefined,
        requestedCheckOutTime: regForm.requestedCheckOutTime || undefined,
        reason: regForm.reason,
        attendanceId: regForm.attendanceId,
      });
      return createRegularization(payload);
    },
    onSuccess: async () => {
      toast.success("Regularization request submitted");
      setRegFormError(null);
      setRegModalOpen(false);
      setRegForm((prev) => ({
        ...prev,
        reason: "",
        attendanceId: undefined,
      }));
      await invalidateAttendanceQueries(queryClient);
      await refetchRegs();
    },
    onError: (err: unknown) => {
      if (err instanceof ZodError) {
        const msg = err.issues[0]?.message || "Please verify the regularization form fields.";
        setRegFormError(msg);
        return;
      }
      const msg = getErrorMessage(err);
      setRegFormError(msg);
      toast.error("Regularization failed", { description: msg });
    },
    onSettled: () => {
      regSubmitLockRef.current = false;
    },
  });

  const openRegularizationModal = (prefill?: {
    attendanceDate: string;
    attendanceId?: string;
    type?: RegularizationType;
  }) => {
    setRegFormError(null);
    setRegForm({
      attendanceDate: prefill?.attendanceDate || todayStr,
      type: prefill?.type || "TIME_CORRECTION",
      requestedCheckInTime: "09:00",
      requestedCheckOutTime: "18:00",
      reason: "",
      attendanceId: prefill?.attendanceId,
    });
    setRegModalOpen(true);
  };

  const handleApproveReg = async (id: string) => {
    try {
      await approveRegularization(id, "Approved by HR/Manager");
      toast.success("Regularization approved");
      await invalidateAttendanceQueries(queryClient);
      await refetchRegs();
    } catch (err: unknown) {
      toast.error("Failed to approve", { description: getErrorMessage(err) });
    }
  };

  const handleRejectReg = async (id: string) => {
    const reason = prompt("Enter rejection reason (mandatory):");
    if (!reason || reason.trim().length < 3) return;
    try {
      await rejectRegularization(id, reason.trim());
      toast.success("Regularization rejected");
      await invalidateAttendanceQueries(queryClient);
      await refetchRegs();
    } catch (err: unknown) {
      toast.error("Failed to reject", { description: getErrorMessage(err) });
    }
  };

  const isCheckedIn = Boolean(todayStatus?.isCheckedIn);
  const isOnBreak = Boolean(todayStatus?.isOnBreak);
  const att = todayStatus?.attendance;
  const breakCount = att?.breaks?.length ?? 0;
  const isFetchingMain = fetchingReports || fetchingCalendar || fetchingRegs;

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {canViewAttendance
              ? "Attendance, Shifts & Regularizations"
              : "My Attendance & Regularizations"}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {canViewAttendance
              ? "Daily punch clock, break sessions, organization attendance logs, manual HR overrides, regularization workflow, and shift policies."
              : "Live daily punch clock, break tracking, attendance history, monthly summary, and regularization requests."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={refreshAll}
            disabled={isFetchingMain}
            className="gap-1.5"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isFetchingMain ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          {canCreate && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => openRegularizationModal()}
              className="gap-1.5"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              Request Regularization
            </Button>
          )}
        </div>
      </div>

      {/* Today Punch Bar */}
      {canAccessEssAttendance && (
        <Card className="border-indigo-500/20 bg-gradient-to-r from-indigo-500/5 via-card to-emerald-500/5">
          <CardContent className="p-4 space-y-3">
            {loadingToday ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading today&apos;s attendance status...
              </div>
            ) : isTodayError ? (
              <div className="flex items-center justify-between gap-3 text-xs text-destructive py-1">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>
                    Unable to load today&apos;s attendance status:{" "}
                    {getErrorMessage(todayError)}
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => refetchToday()}
                >
                  Retry
                </Button>
              </div>
            ) : (
              <>
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Clock className="h-4 w-4 text-indigo-600" />
                      <span className="text-sm font-bold">
                        My Today Attendance Status
                      </span>
                      <Badge
                        variant={
                          isOnBreak
                            ? "warning"
                            : isCheckedIn
                              ? "success"
                              : STATUS_VARIANTS[att?.status ?? ""] || "secondary"
                        }
                      >
                        {isOnBreak
                          ? "On Break"
                          : isCheckedIn
                            ? "Checked In"
                            : att?.status
                              ? ATTENDANCE_STATUS_LABELS[att.status] || att.status
                              : "Not Punched In"}
                      </Badge>
                      {att?.shiftSnapshot?.isOvernight && (
                        <Badge variant="info" className="text-[10px]">
                          Overnight Shift ({att.attendanceDate})
                        </Badge>
                      )}
                      {att?.isLate && (
                        <Badge variant="warning" className="text-[10px]">
                          Late {att.lateMinutes}m
                        </Badge>
                      )}
                      {att?.isEarlyDeparture && (
                        <Badge variant="warning" className="text-[10px]">
                          Early {att.earlyDepartureMinutes}m
                        </Badge>
                      )}
                    </div>

                    {att ? (
                      <p className="text-xs text-muted-foreground">
                        Shift:{" "}
                        <strong>
                          {att.shiftSnapshot?.name || "Default"}
                          {att.shiftSnapshot
                            ? ` (${att.shiftSnapshot.startTime}–${att.shiftSnapshot.endTime})`
                            : ""}
                        </strong>{" "}
                        &bull; Mode: <strong>{att.workMode}</strong> &bull;
                        In: <strong>{formatTime(att.checkInTime)}</strong>
                        {att.checkOutTime && (
                          <>
                            {" "}
                            &bull; Out:{" "}
                            <strong>{formatTime(att.checkOutTime)}</strong>
                          </>
                        )}{" "}
                        &bull; Work:{" "}
                        <strong>
                          {formatMinutesDuration(att.totalWorkMinutes)}
                        </strong>{" "}
                        &bull; Breaks:{" "}
                        <strong>
                          {formatMinutesDuration(att.totalBreakMinutes)}
                        </strong>{" "}
                        ({breakCount}/{MAX_BREAKS_PER_DAY})
                        {att.overtimeMinutes > 0 && (
                          <>
                            {" "}
                            &bull; OT:{" "}
                            <strong className="text-emerald-600">
                              +{formatMinutesDuration(att.overtimeMinutes)}
                            </strong>
                          </>
                        )}
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Select your work mode and punch in to start today&apos;s
                        shift log.
                      </p>
                    )}
                  </div>

                  {canCreate && (
                    <div className="flex flex-wrap items-center gap-2">
                      {!isCheckedIn && !att?.checkOutTime && att?.status !== "ON_LEAVE" && (
                        <>
                          <select
                            aria-label="Work mode"
                            value={workMode}
                            disabled={punchMutation.isPending}
                            onChange={(e) =>
                              setWorkMode(e.target.value as WorkMode)
                            }
                            className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
                          >
                            <option value="OFFICE">Office</option>
                            <option value="WORK_FROM_HOME">
                              Work From Home
                            </option>
                            <option value="ON_DUTY">On Duty</option>
                          </select>
                          <Input
                            placeholder="Check-in note (optional)"
                            value={punchNotes}
                            disabled={punchMutation.isPending}
                            onChange={(e) => setPunchNotes(e.target.value)}
                            className="h-8 w-44 text-xs"
                          />
                          <Button
                            size="sm"
                            onClick={() => triggerPunch("in")}
                            disabled={punchMutation.isPending}
                            className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            {punchMutation.isPending ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <LogIn className="h-3.5 w-3.5" />
                            )}
                            Check In
                          </Button>
                        </>
                      )}

                      {isCheckedIn && !isOnBreak && (
                        <>
                          {breakCount < MAX_BREAKS_PER_DAY && (
                            <>
                              <select
                                aria-label="Break type"
                                value={breakType}
                                disabled={punchMutation.isPending}
                                onChange={(e) =>
                                  setBreakType(e.target.value as BreakType)
                                }
                                className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
                              >
                                <option value="LUNCH">Lunch Break</option>
                                <option value="TEA">Tea Break</option>
                                <option value="PERSONAL">Personal Break</option>
                                <option value="OTHER">Other Break</option>
                              </select>
                              <Input
                                placeholder="Break note (optional)"
                                value={breakNote}
                                disabled={punchMutation.isPending}
                                onChange={(e) => setBreakNote(e.target.value)}
                                className="h-8 w-36 text-xs"
                              />
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => triggerPunch("break-start")}
                                disabled={punchMutation.isPending}
                                className="gap-1.5"
                              >
                                <Coffee className="h-3.5 w-3.5" /> Start Break
                              </Button>
                            </>
                          )}
                          <Input
                            placeholder="Check-out note (optional)"
                            value={punchNotes}
                            disabled={punchMutation.isPending}
                            onChange={(e) => setPunchNotes(e.target.value)}
                            className="h-8 w-40 text-xs"
                          />
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => triggerPunch("out")}
                            disabled={punchMutation.isPending}
                            className="gap-1.5"
                          >
                            <LogOut className="h-3.5 w-3.5" /> Check Out
                          </Button>
                        </>
                      )}

                      {isCheckedIn && isOnBreak && (
                        <>
                          <Input
                            placeholder="End break note (optional)"
                            value={breakNote}
                            disabled={punchMutation.isPending}
                            onChange={(e) => setBreakNote(e.target.value)}
                            className="h-8 w-40 text-xs"
                          />
                          <Button
                            size="sm"
                            onClick={() => triggerPunch("break-end")}
                            disabled={punchMutation.isPending}
                            className="gap-1.5 bg-amber-600 hover:bg-amber-700 text-white"
                          >
                            <Coffee className="h-3.5 w-3.5" /> Resume Work (End
                            Break)
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {att && att.breaks && att.breaks.length > 0 && (
                  <div className="pt-2 border-t border-border/60 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                    <span className="font-semibold text-foreground">
                      Today&apos;s Breaks:
                    </span>
                    {att.breaks.map((b, idx) => (
                      <span
                        key={`${b.startTime}-${idx}`}
                        className="px-2 py-0.5 rounded bg-background border border-border font-mono"
                      >
                        {BREAK_TYPE_LABELS[b.type as BreakTypeValue] ?? b.type}{" "}
                        {formatTime(b.startTime)}&ndash;
                        {b.endTime ? formatTime(b.endTime) : "Active"}
                        {typeof b.durationMinutes === "number"
                          ? ` (${b.durationMinutes}m)`
                          : ""}
                      </span>
                    ))}
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        <Button
          size="sm"
          variant={activeTab === "reports" ? "default" : "outline"}
          onClick={() => setActiveTab("reports")}
          className="text-xs gap-1.5"
        >
          <Calendar className="h-3.5 w-3.5" />{" "}
          {canViewAttendance
            ? "Attendance Reports & Summary"
            : "My Attendance & Summary"}
        </Button>
        <Button
          size="sm"
          variant={activeTab === "regularizations" ? "default" : "outline"}
          onClick={() => setActiveTab("regularizations")}
          className="text-xs gap-1.5"
        >
          <FileCheck2 className="h-3.5 w-3.5" /> Regularizations
        </Button>
        {canViewAttendance && (
          <Button
            size="sm"
            variant={activeTab === "shifts" ? "default" : "outline"}
            onClick={() => setActiveTab("shifts")}
            className="text-xs gap-1.5"
          >
            <Layers className="h-3.5 w-3.5" /> Shifts &amp; Roster Assignment (
            {shifts.length})
          </Button>
        )}
        {canManageAdminAttendance && (
          <Button
            size="sm"
            variant={activeTab === "manual" ? "default" : "outline"}
            onClick={() => setActiveTab("manual")}
            className="text-xs gap-1.5"
          >
            <UserCheck className="h-3.5 w-3.5" /> HR Manual Entry
          </Button>
        )}
      </div>

      {/* TAB 1: REPORTS / PERSONAL CALENDAR & SUMMARY */}
      {activeTab === "reports" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 p-3 rounded-lg border border-border bg-card">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[11px] font-medium mb-1">
                  Start Date
                </label>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setReportsPage(1);
                  }}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">
                  End Date
                </label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setReportsPage(1);
                  }}
                />
              </div>
              {canViewAttendance && !showMyCalendar && canViewEmployees && (
                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    Employee
                  </label>
                  <select
                    value={employeeFilter}
                    onChange={(e) => {
                      setEmployeeFilter(e.target.value);
                      setReportsPage(1);
                    }}
                    className="h-9 px-3 rounded-md border border-input bg-background text-xs"
                  >
                    <option value="">All Employees</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.firstName} {e.lastName} ({e.employeeCode})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {canViewAttendance && !showMyCalendar && canViewDepartments && (
                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    Department
                  </label>
                  <select
                    value={deptFilter}
                    onChange={(e) => {
                      setDeptFilter(e.target.value);
                      setReportsPage(1);
                    }}
                    className="h-9 px-3 rounded-md border border-input bg-background text-xs"
                  >
                    <option value="">All Departments</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-[11px] font-medium mb-1">
                  Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setReportsPage(1);
                  }}
                  className="h-9 px-3 rounded-md border border-input bg-background text-xs"
                >
                  <option value="">All Statuses</option>
                  {(
                    [
                      "PRESENT",
                      "CHECKED_IN",
                      "LATE",
                      "HALF_DAY",
                      "ABSENT",
                      "INCOMPLETE",
                      "ON_LEAVE",
                      "WEEK_OFF",
                      "HOLIDAY",
                      "REGULARIZED",
                    ] as AttendanceStatus[]
                  ).map((s) => (
                    <option key={s} value={s}>
                      {ATTENDANCE_STATUS_LABELS[s] || s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end gap-2">
                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    Summary Month
                  </label>
                  <select
                    aria-label="Summary month"
                    value={summaryMonth}
                    onChange={(e) => setSummaryMonth(Number(e.target.value))}
                    className="h-9 px-2.5 rounded-md border border-input bg-background text-xs"
                  >
                    {Array.from({ length: 12 }, (_, idx) => idx + 1).map(
                      (m) => (
                        <option key={m} value={m}>
                          {new Date(Date.UTC(2026, m - 1, 1)).toLocaleString(
                            "en-US",
                            { month: "short", timeZone: "UTC" },
                          )}
                        </option>
                      ),
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    Summary Year
                  </label>
                  <Input
                    type="number"
                    min={2000}
                    max={2100}
                    value={summaryYear}
                    onChange={(e) =>
                      setSummaryYear(Number(e.target.value) || summaryYear)
                    }
                    className="w-20 h-9 text-xs"
                  />
                </div>
              </div>
            </div>

            {canViewAttendance && (
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant={hrViewMode === "reports" ? "default" : "outline"}
                  onClick={() => setHrViewMode("reports")}
                  className="text-xs h-8"
                >
                  Org Reports
                </Button>
                <Button
                  size="sm"
                  variant={
                    hrViewMode === "my-calendar" ? "default" : "outline"
                  }
                  onClick={() => setHrViewMode("my-calendar")}
                  className="text-xs h-8"
                >
                  My Calendar
                </Button>
              </div>
            )}
          </div>

          {/* Monthly Summary Cards */}
          {loadingSummary ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <Card key={i} className="p-3 border-border animate-pulse h-16" />
              ))}
            </div>
          ) : summaryData ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
              {[
                { label: "Total Records", value: String(summaryData.totalRecords) },
                { label: "Present Days", value: String(summaryData.presentDays) },
                { label: "Half Days", value: String(summaryData.halfDays) },
                { label: "Absent Days", value: String(summaryData.absentDays) },
                { label: "Late Days", value: String(summaryData.lateDays) },
                {
                  label: "Early Leave",
                  value: String(summaryData.earlyDepartures),
                },
                {
                  label: "Total Work",
                  value: formatMinutesDuration(summaryData.totalWorkingMinutes),
                },
                {
                  label: "Overtime",
                  value: formatMinutesDuration(summaryData.totalOvertimeMinutes),
                },
              ].map((stat) => (
                <Card key={stat.label} className="p-3 border-border">
                  <span className="text-[11px] text-muted-foreground block">
                    {stat.label}
                  </span>
                  <span className="text-base font-extrabold text-foreground">
                    {stat.value}
                  </span>
                </Card>
              ))}
            </div>
          ) : null}

          {startDate > endDate ? (
            <Card className="p-4 border-destructive/40 bg-destructive/5 text-xs text-destructive">
              Start date cannot be later than End date. Adjust the date range to
              view records.
            </Card>
          ) : showMyCalendar ? (
            /* ESS Personal Attendance History & Calendar */
            isCalendarError ? (
              <Card className="p-4 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-3 text-xs text-destructive">
                <span>
                  Failed to load attendance history:{" "}
                  {getErrorMessage(calendarError)}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => refetchCalendar()}
                >
                  Retry
                </Button>
              </Card>
            ) : (
              <Card className="border-border overflow-hidden">
                <CardHeader className="py-3 px-4 border-b border-border flex flex-row items-center justify-between">
                  <CardTitle className="text-sm font-bold">
                    My Attendance History ({filteredCalendarRecords.length})
                  </CardTitle>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs gap-1"
                    onClick={() => {
                      const range = getAttendanceMonthDateRange(
                        summaryYear,
                        summaryMonth,
                      );
                      setStartDate(range.startDate);
                      setEndDate(range.endDate);
                    }}
                  >
                    <RotateCcw className="h-3 w-3" /> Sync With Summary Month
                  </Button>
                </CardHeader>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase">
                      <tr>
                        <th className="py-2.5 px-4 text-left">Date</th>
                        <th className="py-2.5 px-4 text-left">Shift</th>
                        <th className="py-2.5 px-4 text-left">
                          Status &amp; Mode
                        </th>
                        <th className="py-2.5 px-4 text-left">
                          Check In / Out
                        </th>
                        <th className="py-2.5 px-4 text-left">Work / Break</th>
                        <th className="py-2.5 px-4 text-left">Late / OT</th>
                        {canCreate && (
                          <th className="py-2.5 px-4 text-right">Action</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {loadingCalendar ? (
                        <tr>
                          <td
                            colSpan={canCreate ? 7 : 6}
                            className="py-10 text-center text-muted-foreground"
                          >
                            <Loader2 className="h-4 w-4 animate-spin inline mr-2" />{" "}
                            Loading attendance history...
                          </td>
                        </tr>
                      ) : filteredCalendarRecords.length === 0 ? (
                        <tr>
                          <td
                            colSpan={canCreate ? 7 : 6}
                            className="py-10 text-center text-muted-foreground"
                          >
                            No attendance records found for {startDate} to{" "}
                            {endDate}.
                          </td>
                        </tr>
                      ) : (
                        filteredCalendarRecords.map((r) => {
                          const canRegularizeRow =
                            canCreate &&
                            !r.regularizationId &&
                            (r.status === "ABSENT" ||
                              r.status === "INCOMPLETE" ||
                              r.status === "HALF_DAY");
                          return (
                            <tr key={r.id} className="hover:bg-muted/20">
                              <td className="py-2.5 px-4 font-mono">
                                <div>
                                  {r.attendanceDate || r.date?.slice(0, 10)}
                                </div>
                                {r.shiftSnapshot?.isOvernight && (
                                  <span className="text-[10px] text-indigo-600">
                                    Overnight
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-4">
                                <div className="font-medium">
                                  {r.shiftSnapshot?.name || "—"}
                                </div>
                                {r.shiftSnapshot && (
                                  <div className="text-[11px] font-mono text-muted-foreground">
                                    {r.shiftSnapshot.startTime}&ndash;
                                    {r.shiftSnapshot.endTime}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-4">
                                <div className="flex items-center gap-1.5">
                                  <Badge
                                    variant={
                                      STATUS_VARIANTS[r.status] || "secondary"
                                    }
                                    className="text-[10px]"
                                  >
                                    {ATTENDANCE_STATUS_LABELS[r.status] ||
                                      r.status}
                                  </Badge>
                                  <span className="text-muted-foreground">
                                    {r.workMode}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 px-4 font-mono">
                                {formatTime(r.checkInTime)} &rarr;{" "}
                                {r.checkOutTime
                                  ? formatTime(r.checkOutTime)
                                  : r.status === "CHECKED_IN" ||
                                      r.status === "ON_BREAK"
                                    ? "Active"
                                    : "—"}
                              </td>
                              <td className="py-2.5 px-4">
                                {formatMinutesDuration(r.totalWorkMinutes)} /{" "}
                                <span className="text-muted-foreground">
                                  {formatMinutesDuration(r.totalBreakMinutes)}
                                </span>
                              </td>
                              <td className="py-2.5 px-4">
                                {r.isLate ? (
                                  <span className="text-amber-600 font-medium">
                                    Late {r.lateMinutes}m
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground">
                                    On time
                                  </span>
                                )}
                                {r.overtimeMinutes > 0 && (
                                  <span className="text-emerald-600 ml-2 font-medium">
                                    +{formatMinutesDuration(r.overtimeMinutes)}{" "}
                                    OT
                                  </span>
                                )}
                              </td>
                              {canCreate && (
                                <td className="py-2.5 px-4 text-right">
                                  {canRegularizeRow ? (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="h-7 px-2 text-xs"
                                      onClick={() =>
                                        openRegularizationModal({
                                          attendanceDate: r.attendanceDate,
                                          attendanceId: r.id,
                                          type: r.checkOutTime
                                            ? "TIME_CORRECTION"
                                            : "FORGOT_PUNCH",
                                        })
                                      }
                                    >
                                      Regularize
                                    </Button>
                                  ) : r.regularizationId ? (
                                    <span className="text-[11px] text-muted-foreground">
                                      Regularized
                                    </span>
                                  ) : null}
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            )
          ) : (
            /* HR / Managers Organization Reports */
            <Card className="border-border overflow-hidden">
              {isReportsError ? (
                <div className="p-4 flex items-center justify-between text-xs text-destructive">
                  <span>
                    Failed to load reports: {getErrorMessage(reportsError)}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => refetchReports()}
                  >
                    Retry
                  </Button>
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase">
                        <tr>
                          <th className="py-2.5 px-4 text-left">Employee</th>
                          <th className="py-2.5 px-4 text-left">Date</th>
                          <th className="py-2.5 px-4 text-left">
                            Status &amp; Mode
                          </th>
                          <th className="py-2.5 px-4 text-left">
                            Check In / Out
                          </th>
                          <th className="py-2.5 px-4 text-left">
                            Work / Break
                          </th>
                          <th className="py-2.5 px-4 text-left">Late / OT</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {loadingReports ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="py-10 text-center text-muted-foreground"
                            >
                              <Loader2 className="h-4 w-4 animate-spin inline mr-2" />{" "}
                              Loading attendance records...
                            </td>
                          </tr>
                        ) : reports.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="py-10 text-center text-muted-foreground"
                            >
                              No attendance logs found for selected filters.
                            </td>
                          </tr>
                        ) : (
                          reports.map((r) => (
                            <tr key={r.id} className="hover:bg-muted/20">
                              <td className="py-2.5 px-4 font-semibold">
                                {empMap[r.employeeId] || r.employeeId}
                              </td>
                              <td className="py-2.5 px-4 font-mono">
                                {r.attendanceDate || r.date?.slice(0, 10)}
                              </td>
                              <td className="py-2.5 px-4">
                                <div className="flex items-center gap-1.5">
                                  <Badge
                                    variant={
                                      STATUS_VARIANTS[r.status] || "secondary"
                                    }
                                    className="text-[10px]"
                                  >
                                    {ATTENDANCE_STATUS_LABELS[r.status] ||
                                      r.status}
                                  </Badge>
                                  <span className="text-muted-foreground">
                                    {r.workMode}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 px-4 font-mono">
                                {formatTime(r.checkInTime)} &rarr;{" "}
                                {r.checkOutTime
                                  ? formatTime(r.checkOutTime)
                                  : r.status === "CHECKED_IN" ||
                                      r.status === "ON_BREAK"
                                    ? "Active"
                                    : "—"}
                              </td>
                              <td className="py-2.5 px-4">
                                {formatMinutesDuration(r.totalWorkMinutes)} /{" "}
                                <span className="text-muted-foreground">
                                  {formatMinutesDuration(r.totalBreakMinutes)}
                                </span>
                              </td>
                              <td className="py-2.5 px-4">
                                {r.isLate ? (
                                  <span className="text-amber-600 font-medium">
                                    Late {r.lateMinutes}m
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground">
                                    On time
                                  </span>
                                )}
                                {r.overtimeMinutes > 0 && (
                                  <span className="text-emerald-600 ml-2 font-medium">
                                    +{formatMinutesDuration(r.overtimeMinutes)}{" "}
                                    OT
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                  {reportsMeta.totalPages > 1 && (
                    <div className="flex items-center justify-between px-4 py-2.5 border-t border-border text-xs text-muted-foreground">
                      <span>
                        Page {reportsMeta.page} of {reportsMeta.totalPages} (
                        {reportsMeta.total} total)
                      </span>
                      <div className="flex gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={reportsPage <= 1}
                          onClick={() =>
                            setReportsPage((p) => Math.max(1, p - 1))
                          }
                          className="h-7 px-2 text-xs"
                        >
                          Previous
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={reportsPage >= reportsMeta.totalPages}
                          onClick={() => setReportsPage((p) => p + 1)}
                          className="h-7 px-2 text-xs"
                        >
                          Next
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: REGULARIZATIONS */}
      {activeTab === "regularizations" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3 p-3 rounded-lg border border-border bg-card">
            <div>
              <label className="block text-[11px] font-medium mb-1">
                Status
              </label>
              <select
                value={regStatusFilter}
                onChange={(e) => {
                  setRegStatusFilter(
                    e.target.value as RegularizationStatus | "",
                  );
                  setRegPage(1);
                }}
                className="h-9 px-3 rounded-md border border-input bg-background text-xs"
              >
                <option value="">All Statuses</option>
                {REGULARIZATION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {REGULARIZATION_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1">
                From Date
              </label>
              <Input
                type="date"
                value={regStartDate}
                onChange={(e) => {
                  setRegStartDate(e.target.value);
                  setRegPage(1);
                }}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1">
                To Date
              </label>
              <Input
                type="date"
                value={regEndDate}
                onChange={(e) => {
                  setRegEndDate(e.target.value);
                  setRegPage(1);
                }}
              />
            </div>
            {(regStatusFilter || regStartDate || regEndDate) && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setRegStatusFilter("");
                  setRegStartDate("");
                  setRegEndDate("");
                  setRegPage(1);
                }}
                className="h-9 gap-1 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </Button>
            )}
          </div>

          <Card className="border-border overflow-hidden">
            {isRegError ? (
              <div className="p-4 flex items-center justify-between text-xs text-destructive">
                <span>
                  Failed to load regularization requests:{" "}
                  {getErrorMessage(regError)}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => refetchRegs()}
                >
                  Retry
                </Button>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase">
                      <tr>
                        {canViewAttendance && (
                          <th className="py-2.5 px-4 text-left">Employee</th>
                        )}
                        <th className="py-2.5 px-4 text-left">
                          Date &amp; Type
                        </th>
                        <th className="py-2.5 px-4 text-left">
                          Requested Times
                        </th>
                        <th className="py-2.5 px-4 text-left">
                          Reason &amp; Remarks
                        </th>
                        <th className="py-2.5 px-4 text-left">Status</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {loadingRegs ? (
                        <tr>
                          <td
                            colSpan={canViewAttendance ? 6 : 5}
                            className="py-10 text-center text-muted-foreground"
                          >
                            <Loader2 className="h-4 w-4 animate-spin inline mr-2" />{" "}
                            Loading regularization requests...
                          </td>
                        </tr>
                      ) : regularizations.length === 0 ? (
                        <tr>
                          <td
                            colSpan={canViewAttendance ? 6 : 5}
                            className="py-10 text-center text-muted-foreground"
                          >
                            No regularization requests found.
                          </td>
                        </tr>
                      ) : (
                        regularizations.map((reg) => (
                          <tr key={reg.id} className="hover:bg-muted/20">
                            {canViewAttendance && (
                              <td className="py-2.5 px-4 font-semibold">
                                {empMap[reg.employeeId] || reg.employeeId}
                              </td>
                            )}
                            <td className="py-2.5 px-4">
                              <div className="font-mono">
                                {reg.attendanceDate}
                              </div>
                              <div className="text-muted-foreground">
                                {REGULARIZATION_TYPE_LABELS[
                                  reg.type as RegularizationTypeValue
                                ] || reg.type}
                              </div>
                            </td>
                            <td className="py-2.5 px-4 font-mono">
                              {formatDateTime(reg.requestedCheckInTime)} &rarr;{" "}
                              {formatDateTime(reg.requestedCheckOutTime)}
                            </td>
                            <td className="py-2.5 px-4 max-w-xs space-y-0.5">
                              <p className="line-clamp-2">{reg.reason}</p>
                              {reg.reviewRemarks && (
                                <p className="text-[11px] text-muted-foreground">
                                  Review: {reg.reviewRemarks}
                                </p>
                              )}
                            </td>
                            <td className="py-2.5 px-4">
                              <Badge
                                variant={
                                  STATUS_VARIANTS[reg.status] || "secondary"
                                }
                              >
                                {REGULARIZATION_STATUS_LABELS[
                                  reg.status as RegularizationStatusValue
                                ] || reg.status}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setDetailReg(reg)}
                                  className="h-7 px-2 text-xs gap-1"
                                >
                                  <Eye className="h-3.5 w-3.5" /> Details
                                </Button>
                                {canApprove && reg.status === "PENDING" && (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => handleApproveReg(reg.id)}
                                      className="h-7 px-2 text-emerald-600"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5 mr-1" />{" "}
                                      Approve
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => handleRejectReg(reg.id)}
                                      className="h-7 px-2 text-rose-600"
                                    >
                                      <XCircle className="h-3.5 w-3.5 mr-1" />{" "}
                                      Reject
                                    </Button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                {regMeta.totalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-2.5 border-t border-border text-xs text-muted-foreground">
                    <span>
                      Page {regMeta.page} of {regMeta.totalPages} (
                      {regMeta.total} total)
                    </span>
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={regPage <= 1}
                        onClick={() => setRegPage((p) => Math.max(1, p - 1))}
                        className="h-7 px-2 text-xs"
                      >
                        Previous
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={regPage >= regMeta.totalPages}
                        onClick={() => setRegPage((p) => p + 1)}
                        className="h-7 px-2 text-xs"
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </Card>
        </div>
      )}

      {/* TAB 3: SHIFTS MASTER & ASSIGN */}
      {activeTab === "shifts" && canViewAttendance && (
        <ShiftsTabSection
          canEdit={canEdit}
          canViewEmployees={canViewEmployees}
          canViewDepartments={canViewDepartments}
          canViewDesignations={canViewDesignations}
        />
      )}

      {/* TAB 4: MANUAL HR ATTENDANCE ENTRY */}
      {activeTab === "manual" && canManageAdminAttendance && (
        <Card className="max-w-xl border-border">
          <CardHeader>
            <CardTitle className="text-base font-bold">
              Record Manual / Backdated Attendance
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitManualMutation.mutate();
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-sm font-medium mb-1">
                  Employee *
                </label>
                <select
                  value={manualForm.employeeId}
                  onChange={(e) =>
                    setManualForm({ ...manualForm, employeeId: e.target.value })
                  }
                  required
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="">Select Employee...</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.firstName} {e.lastName} ({e.employeeCode})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  label="Date"
                  type="date"
                  required
                  value={manualForm.attendanceDate}
                  onChange={(e) =>
                    setManualForm({
                      ...manualForm,
                      attendanceDate: e.target.value,
                    })
                  }
                />
                <Input
                  label="Check In (HH:mm)"
                  type="time"
                  required
                  value={manualForm.checkInTime}
                  onChange={(e) =>
                    setManualForm({
                      ...manualForm,
                      checkInTime: e.target.value,
                    })
                  }
                />
                <Input
                  label="Check Out (HH:mm)"
                  type="time"
                  value={manualForm.checkOutTime}
                  onChange={(e) =>
                    setManualForm({
                      ...manualForm,
                      checkOutTime: e.target.value,
                    })
                  }
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">
                    Shift Override
                  </label>
                  <select
                    value={manualForm.shiftId}
                    onChange={(e) =>
                      setManualForm({ ...manualForm, shiftId: e.target.value })
                    }
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value="">Employee Default Shift</option>
                    {shifts
                      .filter((s) => s.isActive)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.code})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">
                    Work Mode
                  </label>
                  <select
                    value={manualForm.workMode}
                    onChange={(e) =>
                      setManualForm({
                        ...manualForm,
                        workMode: e.target.value as WorkMode,
                      })
                    }
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value="OFFICE">Office</option>
                    <option value="WORK_FROM_HOME">Work From Home</option>
                    <option value="ON_DUTY">On Duty</option>
                  </select>
                </div>
              </div>
              <Textarea
                label="HR Audit Notes"
                placeholder="Biometric offline / approved manual entry..."
                value={manualForm.notes}
                onChange={(e) =>
                  setManualForm({ ...manualForm, notes: e.target.value })
                }
              />
              <Button type="submit" disabled={submitManualMutation.isPending}>
                {submitManualMutation.isPending
                  ? "Saving..."
                  : "Record Attendance"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Regularization Modal */}
      <Modal
        isOpen={regModalOpen}
        onClose={() => {
          setRegFormError(null);
          setRegModalOpen(false);
        }}
        title="Submit Attendance Regularization"
        description={`Correct missed punches or log on-duty work within the ${REGULARIZATION_MAX_PAST_DAYS}-day policy window.`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (regSubmitLockRef.current || submitRegMutation.isPending) return;
            setRegFormError(null);
            regSubmitLockRef.current = true;
            submitRegMutation.mutate();
          }}
          className="space-y-4"
        >
          {regFormError && (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              {regFormError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Attendance Date"
              type="date"
              required
              max={todayStr}
              value={regForm.attendanceDate}
              onChange={(e) =>
                setRegForm({
                  ...regForm,
                  attendanceDate: e.target.value,
                  attendanceId: undefined,
                })
              }
            />
            <div>
              <label className="block text-sm font-medium mb-1.5">Type</label>
              <select
                value={regForm.type}
                onChange={(e) =>
                  setRegForm({
                    ...regForm,
                    type: e.target.value as RegularizationType,
                  })
                }
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="TIME_CORRECTION">Time Correction</option>
                <option value="FORGOT_PUNCH">Forgot Punch</option>
                <option value="ON_DUTY">On Duty</option>
              </select>
            </div>
            <Input
              label="Requested Check-In (optional)"
              type="time"
              value={regForm.requestedCheckInTime}
              onChange={(e) =>
                setRegForm({ ...regForm, requestedCheckInTime: e.target.value })
              }
            />
            <Input
              label="Requested Check-Out (optional)"
              type="time"
              value={regForm.requestedCheckOutTime}
              onChange={(e) =>
                setRegForm({
                  ...regForm,
                  requestedCheckOutTime: e.target.value,
                })
              }
            />
          </div>
          <p className="text-[11px] text-muted-foreground">
            Times are evaluated in your branch timezone. Weekly offs, company
            holidays, full-day leaves, and already-present days cannot be
            regularized.
          </p>
          <Textarea
            label="Reason (Min 5 chars)"
            required
            minLength={5}
            maxLength={500}
            value={regForm.reason}
            onChange={(e) => setRegForm({ ...regForm, reason: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setRegFormError(null);
                setRegModalOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitRegMutation.isPending}>
              {submitRegMutation.isPending ? "Submitting..." : "Submit Request"}
            </Button>
          </div>
        </form>
      </Modal>

      <RegularizationDetailModal
        isOpen={Boolean(detailReg)}
        regularization={detailReg}
        employeeLabel={
          detailReg && canViewAttendance
            ? empMap[detailReg.employeeId] || detailReg.employeeId
            : undefined
        }
        onClose={() => setDetailReg(null)}
      />
    </div>
  );
}
