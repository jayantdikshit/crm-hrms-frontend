"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Clock,
  LogIn,
  LogOut,
  Coffee,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Calendar,
  Plus,
  Pencil,
  Trash2,
  UserCheck,
  FileCheck2,
  Loader2,
  Layers,
} from "lucide-react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import {
  getTodayAttendance,
  checkIn,
  checkOut,
  startBreak,
  endBreak,
  listAttendanceReports,
  getAttendanceSummary,
  recordManualAttendance,
  listRegularizations,
  createRegularization,
  approveRegularization,
  rejectRegularization,
  listShifts,
  createShift,
  updateShift,
  deleteShift,
  assignEmployeeShift,
} from "@/features/hr/attendance/attendanceService";
import { listEmployees } from "@/features/hr/employees/employeesService";
import { getDepartmentsList } from "@/features/dashboard/dashboardService";
import type {
  AttendanceStatus,
  BreakType,
  CreateShiftInput,
  RegularizationType,
  ShiftItem,
  WorkMode,
} from "@/features/hr/attendance/types";

const STATUS_VARIANTS: Record<string, "success" | "warning" | "secondary" | "destructive" | "info"> = {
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

function fmtMins(mins?: number) {
  if (!mins) return "0m";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export default function AttendancePage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canViewAttendance = hasPermission("attendance.view");
  const canCreate = hasPermission("attendance.create");
  const canEdit = hasPermission("attendance.edit");
  const canApprove = hasPermission("attendance.approve");
  const canViewEmployees = hasPermission("employees.view");
  const canViewDepartments = hasPermission("departments.view");
  const canManageAdminAttendance = canEdit || (canCreate && canViewEmployees);

  const [activeTab, setActiveTab] = React.useState<"reports" | "regularizations" | "shifts" | "manual">(
    "reports"
  );

  // Punch controls
  const [workMode, setWorkMode] = React.useState<WorkMode>("OFFICE");
  const [punchNotes, setPunchNotes] = React.useState("");
  const [breakType, setBreakType] = React.useState<BreakType>("LUNCH");

  // Reports filters
  const todayStr = new Date().toISOString().split("T")[0];
  const monthStartStr = `${todayStr.slice(0, 7)}-01`;
  const [startDate, setStartDate] = React.useState(monthStartStr);
  const [endDate, setEndDate] = React.useState(todayStr);
  const [statusFilter, setStatusFilter] = React.useState("");
  const [employeeFilter, setEmployeeFilter] = React.useState("");
  const [deptFilter, setDeptFilter] = React.useState("");
  const [summaryYear] = React.useState(() => new Date().getFullYear());
  const [summaryMonth] = React.useState(() => new Date().getMonth() + 1);

  // Regularization modal
  const [regModalOpen, setRegModalOpen] = React.useState(false);
  const [regForm, setRegForm] = React.useState({
    attendanceDate: todayStr,
    type: "TIME_CORRECTION" as RegularizationType,
    requestedCheckInTime: "09:00",
    requestedCheckOutTime: "18:00",
    reason: "",
  });

  // Manual attendance form
  const [manualForm, setManualForm] = React.useState({
    employeeId: "",
    attendanceDate: todayStr,
    checkInTime: "09:00",
    checkOutTime: "18:00",
    shiftId: "",
    workMode: "OFFICE" as WorkMode,
    notes: "",
  });

  // Shift modal + assignment
  const [shiftModalOpen, setShiftModalOpen] = React.useState(false);
  const [editingShift, setEditingShift] = React.useState<ShiftItem | null>(null);
  const [shiftForm, setShiftForm] = React.useState<CreateShiftInput>({
    name: "",
    code: "",
    startTime: "09:00",
    endTime: "18:00",
    isOvernight: false,
    gracePeriodMinutes: 15,
    breakDurationMinutes: 60,
    minWorkMinutesForFullDay: 480,
    minWorkMinutesForHalfDay: 240,
    overtimeThresholdMinutes: 480,
    isDefault: false,
    isActive: true,
  });
  const [assignEmpId, setAssignEmpId] = React.useState("");
  const [assignShiftId, setAssignShiftId] = React.useState("");

  // Queries
  const { data: todayStatus, refetch: refetchToday } = useQuery({
    queryKey: ["attendance-today"],
    queryFn: () => getTodayAttendance(),
    enabled: canViewAttendance,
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

  const {
    data: reportsRes,
    isLoading: loadingReports,
    refetch: refetchReports,
    isFetching: fetchingReports,
  } = useQuery({
    queryKey: ["attendance-reports", startDate, endDate, statusFilter, employeeFilter, deptFilter],
    queryFn: () =>
      listAttendanceReports({
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        status: statusFilter || undefined,
        employeeId: employeeFilter || undefined,
        departmentId: deptFilter || undefined,
        limit: 50,
      }),
    enabled: canViewAttendance,
  });
  const reports = reportsRes?.data || [];

  const { data: summaryData } = useQuery({
    queryKey: ["attendance-summary", employeeFilter, summaryYear, summaryMonth],
    queryFn: () =>
      getAttendanceSummary({
        employeeId: employeeFilter || undefined,
        year: summaryYear,
        month: summaryMonth,
      }),
    enabled: canViewAttendance,
  });

  const { data: regRes, refetch: refetchRegs } = useQuery({
    queryKey: ["attendance-regularizations"],
    queryFn: () => listRegularizations({ limit: 50 }),
    enabled: canViewAttendance && activeTab === "regularizations",
  });
  const regularizations = regRes?.data || [];

  const { data: shifts = [], refetch: refetchShifts } = useQuery({
    queryKey: ["attendance-shifts"],
    queryFn: () => listShifts(),
    enabled: canViewAttendance,
  });

  const empMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    employees.forEach((e) => {
      map[e.id] = `${e.firstName} ${e.lastName} (${e.employeeCode})`;
    });
    return map;
  }, [employees]);

  const refreshAll = async () => {
    const tasks: Promise<unknown>[] = [
      queryClient.invalidateQueries({ queryKey: ["attendance-regularizations"] }),
      queryClient.invalidateQueries({ queryKey: ["attendance-summary"] }),
    ];
    if (canViewAttendance) {
      tasks.push(refetchToday(), refetchReports(), refetchShifts());
    }
    await Promise.all(tasks);
  };

  // Punch mutations
  const punchMutation = useMutation({
    mutationFn: async (action: "in" | "out" | "break-start" | "break-end") => {
      if (action === "in") return checkIn({ workMode, notes: punchNotes.trim() || undefined });
      if (action === "out") return checkOut({ notes: punchNotes.trim() || undefined });
      if (action === "break-start") return startBreak({ type: breakType });
      return endBreak();
    },
    onSuccess: (_res, action) => {
      toast.success(
        action === "in"
          ? "Checked in successfully"
          : action === "out"
          ? "Checked out successfully"
          : action === "break-start"
          ? "Break started"
          : "Break ended"
      );
      setPunchNotes("");
      refreshAll();
    },
    onError: (err: unknown) => {
      toast.error("Punch operation failed", { description: getErrorMessage(err) });
    },
  });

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
    onSuccess: () => {
      toast.success("Manual attendance logged");
      refreshAll();
    },
    onError: (err: unknown) => toast.error("Failed to record attendance", { description: getErrorMessage(err) }),
  });

  const submitRegMutation = useMutation({
    mutationFn: () => createRegularization(regForm),
    onSuccess: () => {
      toast.success("Regularization request submitted");
      setRegModalOpen(false);
      setRegForm({ ...regForm, reason: "" });
      refetchRegs();
    },
    onError: (err: unknown) => toast.error("Regularization failed", { description: getErrorMessage(err) }),
  });

  const saveShiftMutation = useMutation({
    mutationFn: () => {
      if (editingShift) return updateShift(editingShift.id, shiftForm);
      return createShift(shiftForm);
    },
    onSuccess: () => {
      toast.success(editingShift ? "Shift updated" : "Shift created");
      setShiftModalOpen(false);
      refetchShifts();
    },
    onError: (err: unknown) => toast.error("Shift save failed", { description: getErrorMessage(err) }),
  });

  const handleApproveReg = async (id: string) => {
    try {
      await approveRegularization(id, "Approved by HR/Manager");
      toast.success("Regularization approved");
      refetchRegs();
      refetchReports();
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
      refetchRegs();
    } catch (err: unknown) {
      toast.error("Failed to reject", { description: getErrorMessage(err) });
    }
  };

  const handleAssignShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignEmpId) return;
    try {
      await assignEmployeeShift(assignEmpId, assignShiftId || null);
      toast.success(assignShiftId ? "Shift assigned to employee" : "Reverted to org default shift");
    } catch (err: unknown) {
      toast.error("Shift assignment failed", { description: getErrorMessage(err) });
    }
  };

  const isCheckedIn = Boolean(todayStatus?.isCheckedIn);
  const isOnBreak = Boolean(todayStatus?.isOnBreak);
  const att = todayStatus?.attendance;

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Attendance, Shifts &amp; Regularizations
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Live daily punch clock, break sessions, organization attendance logs, manual HR overrides, regularization workflow, and shift policies.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={refreshAll}
            disabled={fetchingReports}
            className="gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${fetchingReports ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          {canCreate && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRegModalOpen(true)}
              className="gap-1.5"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              Request Regularization
            </Button>
          )}
        </div>
      </div>

      {/* Today Punch Bar */}
      <Card className="border-indigo-500/20 bg-gradient-to-r from-indigo-500/5 via-card to-emerald-500/5">
        <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-indigo-600" />
              <span className="text-sm font-bold">My Today Attendance Status</span>
              <Badge variant={isOnBreak ? "warning" : isCheckedIn ? "success" : "secondary"}>
                {isOnBreak ? "On Break" : isCheckedIn ? "Checked In" : att?.checkOutTime ? "Checked Out" : "Not Punched In"}
              </Badge>
            </div>
            {att ? (
              <p className="text-xs text-muted-foreground">
                Shift: <strong>{att.shiftSnapshot?.name || "Default"}</strong> &bull; Work Mode:{" "}
                <strong>{att.workMode}</strong> &bull; Check-in:{" "}
                <strong>{att.checkInTime ? new Date(att.checkInTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}</strong>{" "}
                &bull; Work: <strong>{fmtMins(att.totalWorkMinutes)}</strong> &bull; Breaks:{" "}
                <strong>{fmtMins(att.totalBreakMinutes)}</strong>
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Select your work mode and punch in to start today&apos;s shift log.
              </p>
            )}
          </div>

          {canCreate && (
            <div className="flex flex-wrap items-center gap-2">
              {!isCheckedIn && !att?.checkOutTime && (
                <>
                  <select
                    value={workMode}
                    onChange={(e) => setWorkMode(e.target.value as WorkMode)}
                    className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
                  >
                    <option value="OFFICE">Office</option>
                    <option value="WORK_FROM_HOME">Work From Home</option>
                    <option value="ON_DUTY">On Duty</option>
                  </select>
                  <Input
                    placeholder="Check-in note (optional)"
                    value={punchNotes}
                    onChange={(e) => setPunchNotes(e.target.value)}
                    className="h-8 w-44 text-xs"
                  />
                  <Button
                    size="sm"
                    onClick={() => punchMutation.mutate("in")}
                    disabled={punchMutation.isPending}
                    className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <LogIn className="h-3.5 w-3.5" /> Check In
                  </Button>
                </>
              )}

              {isCheckedIn && !isOnBreak && (
                <>
                  <select
                    value={breakType}
                    onChange={(e) => setBreakType(e.target.value as BreakType)}
                    className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
                  >
                    <option value="LUNCH">Lunch Break</option>
                    <option value="TEA">Tea Break</option>
                    <option value="PERSONAL">Personal Break</option>
                    <option value="OTHER">Other Break</option>
                  </select>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => punchMutation.mutate("break-start")}
                    disabled={punchMutation.isPending}
                    className="gap-1.5"
                  >
                    <Coffee className="h-3.5 w-3.5" /> Start Break
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => punchMutation.mutate("out")}
                    disabled={punchMutation.isPending}
                    className="gap-1.5"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Check Out
                  </Button>
                </>
              )}

              {isCheckedIn && isOnBreak && (
                <Button
                  size="sm"
                  onClick={() => punchMutation.mutate("break-end")}
                  disabled={punchMutation.isPending}
                  className="gap-1.5 bg-amber-600 hover:bg-amber-700 text-white"
                >
                  <Coffee className="h-3.5 w-3.5" /> Resume Work (End Break)
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        <Button
          size="sm"
          variant={activeTab === "reports" ? "default" : "outline"}
          onClick={() => setActiveTab("reports")}
          className="text-xs gap-1.5"
        >
          <Calendar className="h-3.5 w-3.5" /> Attendance Reports &amp; Summary
        </Button>
        <Button
          size="sm"
          variant={activeTab === "regularizations" ? "default" : "outline"}
          onClick={() => setActiveTab("regularizations")}
          className="text-xs gap-1.5"
        >
          <FileCheck2 className="h-3.5 w-3.5" /> Regularizations
        </Button>
        <Button
          size="sm"
          variant={activeTab === "shifts" ? "default" : "outline"}
          onClick={() => setActiveTab("shifts")}
          className="text-xs gap-1.5"
        >
          <Layers className="h-3.5 w-3.5" /> Shifts &amp; Roster Assignment ({shifts.length})
        </Button>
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

      {/* TAB 1: REPORTS & SUMMARY */}
      {activeTab === "reports" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3 p-3 rounded-lg border border-border bg-card">
            <div>
              <label className="block text-[11px] font-medium mb-1">Start Date</label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1">End Date</label>
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            {canViewEmployees && (
              <div>
                <label className="block text-[11px] font-medium mb-1">Employee</label>
                <select
                  value={employeeFilter}
                  onChange={(e) => setEmployeeFilter(e.target.value)}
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
            {canViewDepartments && (
              <div>
                <label className="block text-[11px] font-medium mb-1">Department</label>
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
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
              <label className="block text-[11px] font-medium mb-1">Status</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 px-3 rounded-md border border-input bg-background text-xs"
              >
                <option value="">All Statuses</option>
                {([
                  "PRESENT",
                  "CHECKED_IN",
                  "LATE",
                  "HALF_DAY",
                  "ABSENT",
                  "ON_LEAVE",
                  "WEEK_OFF",
                  "HOLIDAY",
                  "REGULARIZED",
                ] as AttendanceStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {summaryData && (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
              {Object.entries(summaryData)
                .filter(([, val]) => typeof val === "number" || typeof val === "string")
                .slice(0, 6)
                .map(([key, val]) => (
                  <Card key={key} className="p-3 border-border">
                    <span className="text-[11px] text-muted-foreground capitalize block">
                      {key.replace(/([A-Z])/g, " $1")}
                    </span>
                    <span className="text-lg font-extrabold">{String(val)}</span>
                  </Card>
                ))}
            </div>
          )}

          <Card className="border-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase">
                  <tr>
                    <th className="py-2.5 px-4 text-left">Employee</th>
                    <th className="py-2.5 px-4 text-left">Date</th>
                    <th className="py-2.5 px-4 text-left">Status &amp; Mode</th>
                    <th className="py-2.5 px-4 text-left">Check In / Out</th>
                    <th className="py-2.5 px-4 text-left">Work / Break</th>
                    <th className="py-2.5 px-4 text-left">Late / OT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {loadingReports ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin inline mr-2" /> Loading attendance records...
                      </td>
                    </tr>
                  ) : reports.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-muted-foreground">
                        No attendance logs found for selected filters.
                      </td>
                    </tr>
                  ) : (
                    reports.map((r) => (
                      <tr key={r.id} className="hover:bg-muted/20">
                        <td className="py-2.5 px-4 font-semibold">
                          {empMap[r.employeeId] || r.employeeId}
                        </td>
                        <td className="py-2.5 px-4 font-mono">{r.attendanceDate || r.date?.slice(0, 10)}</td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-1.5">
                            <Badge variant={STATUS_VARIANTS[r.status] || "secondary"} className="text-[10px]">
                              {r.status}
                            </Badge>
                            <span className="text-muted-foreground">{r.workMode}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 font-mono">
                          {r.checkInTime ? new Date(r.checkInTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}{" "}
                          &rarr;{" "}
                          {r.checkOutTime ? new Date(r.checkOutTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Active"}
                        </td>
                        <td className="py-2.5 px-4">
                          {fmtMins(r.totalWorkMinutes)} / <span className="text-muted-foreground">{fmtMins(r.totalBreakMinutes)}</span>
                        </td>
                        <td className="py-2.5 px-4">
                          {r.isLate ? (
                            <span className="text-amber-600 font-medium">Late {r.lateMinutes}m</span>
                          ) : (
                            <span className="text-muted-foreground">On time</span>
                          )}
                          {r.overtimeMinutes > 0 && (
                            <span className="text-emerald-600 ml-2 font-medium">+{fmtMins(r.overtimeMinutes)} OT</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: REGULARIZATIONS */}
      {activeTab === "regularizations" && (
        <Card className="border-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase">
                <tr>
                  <th className="py-2.5 px-4 text-left">Employee</th>
                  <th className="py-2.5 px-4 text-left">Date &amp; Type</th>
                  <th className="py-2.5 px-4 text-left">Requested Times</th>
                  <th className="py-2.5 px-4 text-left">Reason</th>
                  <th className="py-2.5 px-4 text-left">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {regularizations.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-muted-foreground">
                      No regularization requests found.
                    </td>
                  </tr>
                ) : (
                  regularizations.map((reg) => (
                    <tr key={reg.id}>
                      <td className="py-2.5 px-4 font-semibold">{empMap[reg.employeeId] || reg.employeeId}</td>
                      <td className="py-2.5 px-4">
                        <div className="font-mono">{reg.attendanceDate}</div>
                        <div className="text-muted-foreground">{reg.type}</div>
                      </td>
                      <td className="py-2.5 px-4 font-mono">
                        {reg.requestedCheckInTime || "—"} &rarr; {reg.requestedCheckOutTime || "—"}
                      </td>
                      <td className="py-2.5 px-4 max-w-xs">{reg.reason}</td>
                      <td className="py-2.5 px-4">
                        <Badge variant={STATUS_VARIANTS[reg.status] || "secondary"}>{reg.status}</Badge>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {canApprove && reg.status === "PENDING" && (
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleApproveReg(reg.id)}
                              className="h-7 px-2 text-emerald-600"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleRejectReg(reg.id)}
                              className="h-7 px-2 text-rose-600"
                            >
                              <XCircle className="h-3.5 w-3.5 mr-1" /> Reject
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 3: SHIFTS MASTER & ASSIGN */}
      {activeTab === "shifts" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {canManageAdminAttendance && (
              <Button
                size="sm"
                onClick={() => {
                  setEditingShift(null);
                  setShiftForm({
                    name: "",
                    code: "",
                    startTime: "09:00",
                    endTime: "18:00",
                    isOvernight: false,
                    gracePeriodMinutes: 15,
                    breakDurationMinutes: 60,
                    minWorkMinutesForFullDay: 480,
                    minWorkMinutesForHalfDay: 240,
                    overtimeThresholdMinutes: 480,
                    isDefault: false,
                    isActive: true,
                  });
                  setShiftModalOpen(true);
                }}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" /> New Shift
              </Button>
            )}

            {canEdit && canViewEmployees && (
              <form onSubmit={handleAssignShift} className="flex flex-wrap items-center gap-2 p-2 rounded-lg border border-border bg-card">
                <select
                  value={assignEmpId}
                  onChange={(e) => setAssignEmpId(e.target.value)}
                  required
                  className="h-8 px-2.5 rounded border border-input bg-background text-xs"
                >
                  <option value="">Select Employee to Assign...</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.firstName} {e.lastName} ({e.employeeCode})
                    </option>
                  ))}
                </select>
                <select
                  value={assignShiftId}
                  onChange={(e) => setAssignShiftId(e.target.value)}
                  className="h-8 px-2.5 rounded border border-input bg-background text-xs"
                >
                  <option value="">Unassign (Use Default Shift)</option>
                  {shifts.filter((s) => s.isActive).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code}: {s.startTime}-{s.endTime})
                    </option>
                  ))}
                </select>
                <Button type="submit" size="sm" className="h-8 text-xs">
                  Assign Shift
                </Button>
              </form>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {shifts.map((s) => (
              <Card key={s.id} className="p-4 border-border space-y-2">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-bold text-sm flex items-center gap-1.5">
                      {s.name}
                      <Badge variant="outline" className="font-mono text-[10px]">{s.code}</Badge>
                      {s.isDefault && <Badge variant="info" className="text-[10px]">Default</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5 font-mono">
                      {s.startTime} &rarr; {s.endTime} {s.isOvernight ? "(Overnight)" : ""}
                    </p>
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2"
                        onClick={() => {
                          setEditingShift(s);
                          setShiftForm({ ...s });
                          setShiftModalOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-rose-600"
                        onClick={async () => {
                          if (!confirm(`Delete shift ${s.name}?`)) return;
                          await deleteShift(s.id);
                          refetchShifts();
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
                <div className="text-[11px] text-muted-foreground grid grid-cols-2 gap-1 pt-1 border-t border-border/50">
                  <span>Grace: {s.gracePeriodMinutes}m</span>
                  <span>Break: {s.breakDurationMinutes}m</span>
                  <span>Full Day: {fmtMins(s.minWorkMinutesForFullDay)}</span>
                  <span>Half Day: {fmtMins(s.minWorkMinutesForHalfDay)}</span>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: MANUAL HR ATTENDANCE ENTRY */}
      {activeTab === "manual" && canManageAdminAttendance && (
        <Card className="max-w-xl border-border">
          <CardHeader>
            <CardTitle className="text-base font-bold">Record Manual / Backdated Attendance</CardTitle>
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
                <label className="block text-sm font-medium mb-1">Employee *</label>
                <select
                  value={manualForm.employeeId}
                  onChange={(e) => setManualForm({ ...manualForm, employeeId: e.target.value })}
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
                  onChange={(e) => setManualForm({ ...manualForm, attendanceDate: e.target.value })}
                />
                <Input
                  label="Check In (HH:mm)"
                  type="time"
                  required
                  value={manualForm.checkInTime}
                  onChange={(e) => setManualForm({ ...manualForm, checkInTime: e.target.value })}
                />
                <Input
                  label="Check Out (HH:mm)"
                  type="time"
                  value={manualForm.checkOutTime}
                  onChange={(e) => setManualForm({ ...manualForm, checkOutTime: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Shift Override</label>
                  <select
                    value={manualForm.shiftId}
                    onChange={(e) => setManualForm({ ...manualForm, shiftId: e.target.value })}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value="">Employee Default Shift</option>
                    {shifts.filter((s) => s.isActive).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Work Mode</label>
                  <select
                    value={manualForm.workMode}
                    onChange={(e) => setManualForm({ ...manualForm, workMode: e.target.value as WorkMode })}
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
                onChange={(e) => setManualForm({ ...manualForm, notes: e.target.value })}
              />
              <Button type="submit" disabled={submitManualMutation.isPending}>
                {submitManualMutation.isPending ? "Saving..." : "Record Attendance"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Regularization Modal */}
      <Modal
        isOpen={regModalOpen}
        onClose={() => setRegModalOpen(false)}
        title="Submit Attendance Regularization"
        description="Correct missed check-in/out or log on-duty work within allowed SLA window."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitRegMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Attendance Date"
              type="date"
              required
              value={regForm.attendanceDate}
              onChange={(e) => setRegForm({ ...regForm, attendanceDate: e.target.value })}
            />
            <div>
              <label className="block text-sm font-medium mb-1.5">Type</label>
              <select
                value={regForm.type}
                onChange={(e) => setRegForm({ ...regForm, type: e.target.value as RegularizationType })}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="TIME_CORRECTION">Time Correction</option>
                <option value="FORGOT_PUNCH">Forgot Punch</option>
                <option value="ON_DUTY">On Duty</option>
              </select>
            </div>
            <Input
              label="Requested Check-In"
              type="time"
              value={regForm.requestedCheckInTime}
              onChange={(e) => setRegForm({ ...regForm, requestedCheckInTime: e.target.value })}
            />
            <Input
              label="Requested Check-Out"
              type="time"
              value={regForm.requestedCheckOutTime}
              onChange={(e) => setRegForm({ ...regForm, requestedCheckOutTime: e.target.value })}
            />
          </div>
          <Textarea
            label="Reason (Min 5 chars)"
            required
            minLength={5}
            value={regForm.reason}
            onChange={(e) => setRegForm({ ...regForm, reason: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRegModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitRegMutation.isPending}>
              {submitRegMutation.isPending ? "Submitting..." : "Submit Request"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Shift Create / Edit Modal */}
      <Modal
        isOpen={shiftModalOpen}
        onClose={() => setShiftModalOpen(false)}
        title={editingShift ? `Edit Shift: ${editingShift.code}` : "Create Work Shift"}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveShiftMutation.mutate();
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Shift Name"
              required
              value={shiftForm.name}
              onChange={(e) => setShiftForm({ ...shiftForm, name: e.target.value })}
            />
            <Input
              label="Shift Code"
              required
              value={shiftForm.code}
              onChange={(e) => setShiftForm({ ...shiftForm, code: e.target.value.toUpperCase() })}
            />
            <Input
              label="Start Time"
              type="time"
              required
              value={shiftForm.startTime}
              onChange={(e) => setShiftForm({ ...shiftForm, startTime: e.target.value })}
            />
            <Input
              label="End Time"
              type="time"
              required
              value={shiftForm.endTime}
              onChange={(e) => setShiftForm({ ...shiftForm, endTime: e.target.value })}
            />
            <Input
              label="Grace Period (mins)"
              type="number"
              value={shiftForm.gracePeriodMinutes ?? 15}
              onChange={(e) =>
                setShiftForm({ ...shiftForm, gracePeriodMinutes: Number(e.target.value) })
              }
            />
            <Input
              label="Break Duration (mins)"
              type="number"
              value={shiftForm.breakDurationMinutes ?? 60}
              onChange={(e) =>
                setShiftForm({ ...shiftForm, breakDurationMinutes: Number(e.target.value) })
              }
            />
          </div>
          <div className="flex items-center gap-4 text-xs pt-1">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(shiftForm.isOvernight)}
                onChange={(e) => setShiftForm({ ...shiftForm, isOvernight: e.target.checked })}
              />
              Overnight Shift
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(shiftForm.isDefault)}
                onChange={(e) => setShiftForm({ ...shiftForm, isDefault: e.target.checked })}
              />
              Set as Organization Default
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShiftModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveShiftMutation.isPending}>
              {saveShiftMutation.isPending ? "Saving..." : "Save Shift"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
