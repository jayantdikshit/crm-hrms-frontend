"use client";

import * as React from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  CalendarDays,
  Plus,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Wallet,
  Sparkles,
  Settings,
  CalendarRange,
  Pencil,
  Trash2,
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
  listLeaveTypes,
  createLeaveType,
  updateLeaveType,
  toggleLeaveTypeStatus,
  deleteLeaveType,
  getMyLeaveBalances,
  getEmployeeLeaveBalances,
  allocateLeaveBalance,
  adjustLeaveBalance,
  processCarryForward,
  getMyLeaveRequests,
  getPendingLeaveApprovals,
  listLeaveRequests,
  applyLeave,
  approveLeaveRequest,
  rejectLeaveRequest,
  cancelLeaveRequest,
  getOrganizationLeaveCalendar,
  getTeamLeaveCalendar,
  getMyLeaveCalendar,
  claimCompOff,
  getMyCompOff,
  listCompOff,
  reviewCompOff,
} from "@/features/hr/leaves/leavesService";
import { listEmployees } from "@/features/hr/employees/employeesService";
import type {
  CreateLeaveTypeInput,
  HalfDaySession,
  LeaveTypeItem,
} from "@/features/hr/leaves/types";

const STATUS_BADGES: Record<string, "warning" | "success" | "destructive" | "secondary" | "info"> = {
  PENDING: "warning",
  CANCELLATION_PENDING: "info",
  APPROVED: "success",
  REJECTED: "destructive",
  CANCELLED: "secondary",
  REDEEMED: "info",
  EXPIRED: "secondary",
};

export default function LeavesPage() {
  const { hasPermission, hasAnyPermission } = useAuth();

  const canApprove = hasPermission("leave_requests.approve");
  const canReject = hasPermission("leave_requests.reject");
  const canApply = hasPermission("leave_requests.apply");
  const canViewMyReqs = hasPermission("leave_requests.view_own");
  const canCancelOwn = hasPermission("leave_requests.cancel_own");
  const canViewTeamReqs = hasAnyPermission("leave_requests.view_team", "leave_requests.view");
  const canViewPending = hasPermission("leave_requests.view_pending_approvals");
  const canViewTypes = hasPermission("leave_types.view");
  const canManageTypes = hasAnyPermission("leave_types.create", "leave_types.edit");
  const canAllocateBal = hasPermission("leave_balances.allocate");
  const canAdjustBal = hasPermission("leave_balances.adjust");
  const canCarryForward = hasPermission("leave_balances.carry_forward");
  const canViewEmpBal = hasPermission("leave_balances.view_team");
  const canViewMyBal = hasPermission("leave_balances.view_own");
  const canClaimCompOff = hasPermission("comp_off.claim");
  const canViewMyCompOff = hasPermission("comp_off.view_own");
  const canReviewCompOff = hasPermission("comp_off.review");
  const canViewOrgCal = hasPermission("leave_calendar.view_organization");
  const canViewCal = hasAnyPermission(
    "leave_calendar.view_organization",
    "leave_calendar.view_team",
    "leave_calendar.view_own"
  );

  const [tab, setTab] = React.useState<"requests" | "balances" | "compoff" | "types" | "calendar">(
    canViewPending || canViewTeamReqs || canViewMyReqs
      ? "requests"
      : canViewMyBal || canViewEmpBal || canAllocateBal || canAdjustBal
      ? "balances"
      : canViewMyCompOff || canReviewCompOff || hasPermission("comp_off.view") || canClaimCompOff
      ? "compoff"
      : canViewTypes
      ? "types"
      : "calendar"
  );
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = React.useState(currentYear);
  const [selectedEmpId, setSelectedEmpId] = React.useState("");

  // Modals
  const [applyOpen, setApplyOpen] = React.useState(false);
  const [applyForm, setApplyForm] = React.useState({
    leaveTypeId: "",
    startDate: new Date().toISOString().split("T")[0],
    endDate: new Date().toISOString().split("T")[0],
    isHalfDay: false,
    halfDaySession: "FIRST_HALF" as HalfDaySession,
    reason: "",
  });

  const [typeModalOpen, setTypeModalOpen] = React.useState(false);
  const [editingType, setEditingType] = React.useState<LeaveTypeItem | null>(null);
  const [typeForm, setTypeForm] = React.useState<CreateLeaveTypeInput>({
    name: "",
    code: "",
    description: "",
    isPaid: true,
    annualAllocation: 12,
    allowHalfDay: true,
    allowNegativeBalance: false,
    allowDuringNoticePeriod: false,
    deductWeekends: false,
    deductHolidays: false,
    isCarryForwardEnabled: false,
    maxCarryForwardDays: 0,
  });

  const [allocForm, setAllocForm] = React.useState({
    employeeId: "",
    leaveTypeId: "",
    year: currentYear,
    days: 12,
    carriedForwardDays: 0,
    remarks: "",
  });

  const [adjustForm, setAdjustForm] = React.useState({
    employeeId: "",
    leaveTypeId: "",
    year: currentYear,
    adjustmentType: "CREDIT" as "CREDIT" | "DEBIT",
    days: 1,
    reason: "",
  });

  const [compOffForm, setCompOffForm] = React.useState({
    attendanceDate: new Date().toISOString().split("T")[0],
    reason: "",
  });

  const todayStr = new Date().toISOString().split("T")[0];
  const [calStart, setCalStart] = React.useState(`${todayStr.slice(0, 7)}-01`);
  const [calEnd, setCalEnd] = React.useState(`${todayStr.slice(0, 7)}-28`);

  // Core queries
  const { data: typesRes, refetch: refetchTypes } = useQuery({
    queryKey: ["leave-types"],
    queryFn: () => listLeaveTypes({ limit: 100 }),
    enabled: canViewTypes,
  });
  const leaveTypes = React.useMemo(() => typesRes?.data || [], [typesRes?.data]);

  const { data: empRes } = useQuery({
    queryKey: ["leaves-employees"],
    queryFn: () => listEmployees({ limit: 100 }),
    enabled: canViewEmpBal || canViewTeamReqs || canAllocateBal || canAdjustBal,
  });
  const employees = React.useMemo(() => empRes?.data || [], [empRes?.data]);

  const empMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    employees.forEach((e) => (map[e.id] = `${e.firstName} ${e.lastName} (${e.employeeCode})`));
    return map;
  }, [employees]);

  const typeMap = React.useMemo(() => {
    const map: Record<string, LeaveTypeItem> = {};
    leaveTypes.forEach((t) => (map[t.id] = t));
    return map;
  }, [leaveTypes]);

  const { data: myBalances = [], refetch: refetchMyBal } = useQuery({
    queryKey: ["my-leave-balances", selectedYear],
    queryFn: () => getMyLeaveBalances(selectedYear).catch(() => []),
    enabled: canViewMyBal,
  });

  const { data: empBalances = [], refetch: refetchEmpBal } = useQuery({
    queryKey: ["emp-leave-balances", selectedEmpId, selectedYear],
    queryFn: () => getEmployeeLeaveBalances(selectedEmpId, selectedYear),
    enabled: Boolean(selectedEmpId) && canViewEmpBal,
  });

  const { data: pendingRes, refetch: refetchPending } = useQuery({
    queryKey: ["pending-leave-approvals"],
    queryFn: () => getPendingLeaveApprovals({ limit: 50 }),
    enabled: canViewPending,
  });
  const pendingApprovals = pendingRes?.data || [];

  const { data: orgReqsRes, refetch: refetchOrgReqs } = useQuery({
    queryKey: ["org-leave-requests"],
    queryFn: () => listLeaveRequests({ limit: 50 }),
    enabled: canViewTeamReqs,
  });
  const orgRequests = orgReqsRes?.data || [];

  const { data: myReqsRes, refetch: refetchMyReqs } = useQuery({
    queryKey: ["my-leave-requests"],
    queryFn: () => getMyLeaveRequests({ limit: 50 }).catch(() => ({ data: [], meta: { total: 0, page: 1, limit: 50, totalPages: 1 } })),
    enabled: canViewMyReqs,
  });
  const myRequests = myReqsRes?.data || [];

  const { data: myCompOffRes, refetch: refetchMyCompOff } = useQuery({
    queryKey: ["my-comp-off"],
    queryFn: () => getMyCompOff({ limit: 50 }).catch(() => ({ data: [], meta: { total: 0, page: 1, limit: 50, totalPages: 1 } })),
    enabled: canViewMyCompOff,
  });

  const { data: teamCompOffRes, refetch: refetchTeamCompOff } = useQuery({
    queryKey: ["team-comp-off"],
    queryFn: () => listCompOff({ limit: 50 }),
    enabled: canReviewCompOff || hasPermission("comp_off.view"),
  });

  const { data: calendarData } = useQuery({
    queryKey: ["leave-calendar", calStart, calEnd, canViewOrgCal],
    queryFn: () =>
      canViewOrgCal
        ? getOrganizationLeaveCalendar({ startDate: calStart, endDate: calEnd })
        : hasPermission("leave_calendar.view_team")
        ? getTeamLeaveCalendar({ startDate: calStart, endDate: calEnd })
        : getMyLeaveCalendar({ startDate: calStart, endDate: calEnd }),
    enabled: tab === "calendar" && canViewCal,
  });

  const refreshAll = () => {
    if (canViewTypes) refetchTypes();
    if (canViewMyBal) refetchMyBal();
    if (Boolean(selectedEmpId) && canViewEmpBal) refetchEmpBal();
    if (canViewPending) refetchPending();
    if (canViewTeamReqs) refetchOrgReqs();
    if (canViewMyReqs) refetchMyReqs();
    if (canViewMyCompOff) refetchMyCompOff();
    if (canReviewCompOff || hasPermission("comp_off.view")) refetchTeamCompOff();
  };

  // Actions
  const applyMutation = useMutation({
    mutationFn: () =>
      applyLeave({
        leaveTypeId: applyForm.leaveTypeId,
        startDate: applyForm.startDate,
        endDate: applyForm.isHalfDay ? applyForm.startDate : applyForm.endDate,
        isHalfDay: applyForm.isHalfDay,
        halfDaySession: applyForm.isHalfDay ? applyForm.halfDaySession : null,
        reason: applyForm.reason.trim(),
      }),
    onSuccess: () => {
      toast.success("Leave request submitted");
      setApplyOpen(false);
      setApplyForm({ ...applyForm, reason: "" });
      refreshAll();
    },
    onError: (err: unknown) => toast.error("Application failed", { description: getErrorMessage(err) }),
  });

  const handleApprove = async (id: string) => {
    try {
      await approveLeaveRequest(id, "Approved via HR portal");
      toast.success("Leave request approved");
      refreshAll();
    } catch (err: unknown) {
      toast.error("Approval failed", { description: getErrorMessage(err) });
    }
  };

  const handleReject = async (id: string) => {
    const reason = prompt("Enter rejection reason (min 5 characters):");
    if (!reason || reason.trim().length < 5) {
      if (reason !== null) toast.warning("Reason must be at least 5 characters.");
      return;
    }
    try {
      await rejectLeaveRequest(id, reason.trim());
      toast.success("Leave request rejected");
      refreshAll();
    } catch (err: unknown) {
      toast.error("Rejection failed", { description: getErrorMessage(err) });
    }
  };

  const handleCancel = async (id: string) => {
    const reason = prompt("Cancellation reason (min 5 characters):");
    if (!reason || reason.trim().length < 5) return;
    try {
      await cancelLeaveRequest(id, reason.trim());
      toast.success("Cancellation submitted");
      refreshAll();
    } catch (err: unknown) {
      toast.error("Cancellation failed", { description: getErrorMessage(err) });
    }
  };

  const saveTypeMutation = useMutation({
    mutationFn: () =>
      editingType ? updateLeaveType(editingType.id, typeForm) : createLeaveType(typeForm),
    onSuccess: () => {
      toast.success(editingType ? "Leave type updated" : "Leave type created");
      setTypeModalOpen(false);
      refetchTypes();
    },
    onError: (err: unknown) => toast.error("Failed to save leave type", { description: getErrorMessage(err) }),
  });

  const handleAllocate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await allocateLeaveBalance(allocForm);
      toast.success("Leave balance allocated");
      refetchEmpBal();
      refetchMyBal();
    } catch (err: unknown) {
      toast.error("Allocation failed", { description: getErrorMessage(err) });
    }
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adjustLeaveBalance(adjustForm);
      toast.success("Leave balance adjusted");
      refetchEmpBal();
      refetchMyBal();
    } catch (err: unknown) {
      toast.error("Adjustment failed", { description: getErrorMessage(err) });
    }
  };

  const handleCarryForward = async () => {
    const fromYear = selectedYear - 1;
    if (!confirm(`Process year-end carry forward from ${fromYear} to ${selectedYear}?`)) return;
    try {
      await processCarryForward({ fromYear, toYear: selectedYear });
      toast.success(`Carry-forward ${fromYear} -> ${selectedYear} completed`);
      refetchEmpBal();
    } catch (err: unknown) {
      toast.error("Carry-forward failed", { description: getErrorMessage(err) });
    }
  };

  const handleClaimCompOff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await claimCompOff(compOffForm);
      toast.success("Comp-off claim submitted");
      setCompOffForm({ ...compOffForm, reason: "" });
      refreshAll();
    } catch (err: unknown) {
      toast.error("Comp-off claim failed", { description: getErrorMessage(err) });
    }
  };

  const handleReviewCompOff = async (id: string, status: "APPROVED" | "REJECTED") => {
    try {
      await reviewCompOff(id, {
        status,
        earnedDays: status === "APPROVED" ? 1 : undefined,
        remarks: `${status} via HR console`,
      });
      toast.success(`Comp-off ${status.toLowerCase()}`);
      refreshAll();
    } catch (err: unknown) {
      toast.error("Review failed", { description: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Leaves, Balances &amp; Comp-Off Portal
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Live leave request workflow, employee balance ledgers, carry-forward engine, compensatory off claims, and policy configuration.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={refreshAll} className="gap-1.5">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
          {canApply && (
            <Button
              size="sm"
              onClick={() => {
                if (!applyForm.leaveTypeId && leaveTypes[0]) {
                  setApplyForm((f) => ({ ...f, leaveTypeId: leaveTypes[0].id }));
                }
                setApplyOpen(true);
              }}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" /> Apply Leave
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {(canViewPending || canViewTeamReqs || canViewMyReqs) && (
          <Button
            size="sm"
            variant={tab === "requests" ? "default" : "outline"}
            onClick={() => setTab("requests")}
            className="text-xs gap-1.5"
          >
            <CalendarDays className="h-3.5 w-3.5" />{" "}
            {canViewPending
              ? `Requests & Approvals (${pendingApprovals.length})`
              : "Leave Requests"}
          </Button>
        )}
        {(canViewMyBal || canViewEmpBal || canAllocateBal || canAdjustBal) && (
          <Button
            size="sm"
            variant={tab === "balances" ? "default" : "outline"}
            onClick={() => setTab("balances")}
            className="text-xs gap-1.5"
          >
            <Wallet className="h-3.5 w-3.5" /> Leave Balances &amp; Allocations
          </Button>
        )}
        {(canViewMyCompOff || canReviewCompOff || hasPermission("comp_off.view") || canClaimCompOff) && (
          <Button
            size="sm"
            variant={tab === "compoff" ? "default" : "outline"}
            onClick={() => setTab("compoff")}
            className="text-xs gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5" /> Comp-Off
          </Button>
        )}
        {canViewTypes && (
          <Button
            size="sm"
            variant={tab === "types" ? "default" : "outline"}
            onClick={() => setTab("types")}
            className="text-xs gap-1.5"
          >
            <Settings className="h-3.5 w-3.5" /> Leave Types ({leaveTypes.length})
          </Button>
        )}
        {canViewCal && (
          <Button
            size="sm"
            variant={tab === "calendar" ? "default" : "outline"}
            onClick={() => setTab("calendar")}
            className="text-xs gap-1.5"
          >
            <CalendarRange className="h-3.5 w-3.5" /> Leave Calendar
          </Button>
        )}
      </div>

      {/* TAB 1: REQUESTS & APPROVALS */}
      {tab === "requests" && (
        <div className="space-y-6">
          {canViewPending && (
            <Card className="border-amber-500/20">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold flex items-center justify-between">
                  <span>Pending Approvals Queue</span>
                  <Badge variant="warning">{pendingApprovals.length} Pending</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 border-b border-border uppercase text-muted-foreground">
                      <tr>
                        <th className="py-2.5 px-4 text-left">Employee</th>
                        <th className="py-2.5 px-4 text-left">Leave Type</th>
                        <th className="py-2.5 px-4 text-left">Dates &amp; Days</th>
                        <th className="py-2.5 px-4 text-left">Reason</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {pendingApprovals.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-muted-foreground">
                            No pending approvals in queue.
                          </td>
                        </tr>
                      ) : (
                        pendingApprovals.map((req) => (
                          <tr key={req.id}>
                            <td className="py-2.5 px-4 font-semibold">
                              {empMap[req.employeeId] || req.employeeId}
                            </td>
                            <td className="py-2.5 px-4">
                              <Badge variant="outline">{req.leaveTypeSnapshot?.code}</Badge>{" "}
                              {req.leaveTypeSnapshot?.name}
                            </td>
                            <td className="py-2.5 px-4 font-mono">
                              {req.startDate} &rarr; {req.endDate} ({req.totalDays}d)
                            </td>
                            <td className="py-2.5 px-4 max-w-xs">{req.reason}</td>
                            <td className="py-2.5 px-4 text-right">
                              <div className="flex justify-end gap-1">
                                {canApprove && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleApprove(req.id)}
                                    className="h-7 px-2 text-emerald-600"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve
                                  </Button>
                                )}
                                {canReject && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => handleReject(req.id)}
                                    className="h-7 px-2 text-rose-600"
                                  >
                                    <XCircle className="h-3.5 w-3.5 mr-1" /> Reject
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}

          {canViewTeamReqs && (
            <Card className="border-border overflow-hidden">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold">Organization Leave Requests</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 border-b border-border uppercase text-muted-foreground">
                      <tr>
                        <th className="py-2.5 px-4 text-left">Employee</th>
                        <th className="py-2.5 px-4 text-left">Type</th>
                        <th className="py-2.5 px-4 text-left">Span</th>
                        <th className="py-2.5 px-4 text-left">Status</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {orgRequests.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-muted-foreground">
                            No leave requests recorded.
                          </td>
                        </tr>
                      ) : (
                        orgRequests.map((req) => (
                          <tr key={req.id}>
                            <td className="py-2.5 px-4 font-semibold">
                              {empMap[req.employeeId] || req.employeeId}
                            </td>
                            <td className="py-2.5 px-4">{req.leaveTypeSnapshot?.name}</td>
                            <td className="py-2.5 px-4 font-mono">
                              {req.startDate} &rarr; {req.endDate} ({req.totalDays}d)
                            </td>
                            <td className="py-2.5 px-4">
                              <Badge variant={STATUS_BADGES[req.status] || "secondary"}>
                                {req.status}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              {req.status === "PENDING" && canApprove && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleApprove(req.id)}
                                  className="h-7 px-2 text-emerald-600"
                                >
                                  Approve
                                </Button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}

          {/* My Requests */}
          {canViewMyReqs && (
            <Card className="border-border overflow-hidden">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold">My Leave Requests</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 border-b border-border uppercase text-muted-foreground">
                      <tr>
                        <th className="py-2.5 px-4 text-left">Leave Type</th>
                        <th className="py-2.5 px-4 text-left">Dates &amp; Days</th>
                        <th className="py-2.5 px-4 text-left">Reason</th>
                        <th className="py-2.5 px-4 text-left">Status</th>
                        <th className="py-2.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {myRequests.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-muted-foreground">
                            No personal leave requests yet.
                          </td>
                        </tr>
                      ) : (
                        myRequests.map((req) => (
                          <tr key={req.id}>
                            <td className="py-2.5 px-4 font-semibold">{req.leaveTypeSnapshot?.name}</td>
                            <td className="py-2.5 px-4 font-mono">
                              {req.startDate} &rarr; {req.endDate} ({req.totalDays}d)
                            </td>
                            <td className="py-2.5 px-4 max-w-xs">{req.reason}</td>
                            <td className="py-2.5 px-4">
                              <Badge variant={STATUS_BADGES[req.status] || "secondary"}>
                                {req.status}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              {canCancelOwn && (req.status === "PENDING" || req.status === "APPROVED") && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleCancel(req.id)}
                                  className="h-7 px-2 text-rose-600"
                                >
                                  Cancel
                                </Button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: BALANCES & ALLOCATIONS */}
      {tab === "balances" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium">Year:</label>
              <Input
                type="number"
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="w-24 h-8 text-xs"
              />
            </div>
            {canCarryForward && (
              <Button size="sm" variant="outline" onClick={handleCarryForward}>
                Run Year-End Carry Forward ({selectedYear - 1} &rarr; {selectedYear})
              </Button>
            )}
          </div>

          {myBalances.length > 0 && (
            <div>
              <h3 className="text-sm font-bold mb-2">My Leave Balances ({selectedYear})</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {myBalances.map((b) => {
                  const lt = typeMap[b.leaveTypeId];
                  return (
                    <Card key={b.id} className="p-4 border-border">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm">{lt?.name || b.leaveTypeId}</span>
                        <Badge variant="outline">{lt?.code || "LT"}</Badge>
                      </div>
                      <p className="text-2xl font-extrabold text-indigo-600 mt-1">
                        {b.availableBalance}{" "}
                        <span className="text-xs font-normal text-muted-foreground">avail</span>
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        Alloc: {b.allocatedDays} &bull; Used: {b.usedDays} &bull; Pending:{" "}
                        {b.pendingDays}
                      </p>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}

          {canViewEmpBal && (
            <Card className="p-4 border-border space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-bold">Employee Balance Inspector:</span>
                <select
                  value={selectedEmpId}
                  onChange={(e) => setSelectedEmpId(e.target.value)}
                  className="h-9 px-3 rounded-md border border-input bg-background text-xs min-w-[240px]"
                >
                  <option value="">Select Employee...</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.firstName} {e.lastName} ({e.employeeCode})
                    </option>
                  ))}
                </select>
              </div>
              {selectedEmpId && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {empBalances.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No leave balances allocated for {selectedYear}.</p>
                  ) : (
                    empBalances.map((b) => {
                      const lt = typeMap[b.leaveTypeId];
                      return (
                        <Card key={b.id} className="p-3 border-border bg-muted/20">
                          <div className="font-semibold text-xs">{lt?.name || b.leaveTypeId}</div>
                          <div className="text-xl font-bold text-indigo-600">{b.availableBalance} days</div>
                          <div className="text-[11px] text-muted-foreground">
                            Alloc {b.allocatedDays} + CF {b.carriedForwardDays} | Used {b.usedDays}
                          </div>
                        </Card>
                      );
                    })
                  )}
                </div>
              )}
            </Card>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {canAllocateBal && (
              <Card className="p-4 border-border">
                <h3 className="text-sm font-bold mb-3">Allocate Leave Grant</h3>
                <form onSubmit={handleAllocate} className="space-y-3">
                  <select
                    value={allocForm.employeeId}
                    onChange={(e) => setAllocForm({ ...allocForm, employeeId: e.target.value })}
                    required
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
                  >
                    <option value="">Select Employee...</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.firstName} {e.lastName} ({e.employeeCode})
                      </option>
                    ))}
                  </select>
                  <select
                    value={allocForm.leaveTypeId}
                    onChange={(e) => setAllocForm({ ...allocForm, leaveTypeId: e.target.value })}
                    required
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
                  >
                    <option value="">Select Leave Type...</option>
                    {leaveTypes.map((lt) => (
                      <option key={lt.id} value={lt.id}>
                        {lt.name} ({lt.code})
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-3 gap-2">
                    <Input
                      label="Year"
                      type="number"
                      required
                      value={allocForm.year}
                      onChange={(e) => setAllocForm({ ...allocForm, year: Number(e.target.value) })}
                    />
                    <Input
                      label="Days"
                      type="number"
                      step="0.5"
                      min="0.5"
                      required
                      value={allocForm.days}
                      onChange={(e) => setAllocForm({ ...allocForm, days: Number(e.target.value) })}
                    />
                    <Input
                      label="Carry Fwd"
                      type="number"
                      step="0.5"
                      min="0"
                      value={allocForm.carriedForwardDays}
                      onChange={(e) =>
                        setAllocForm({ ...allocForm, carriedForwardDays: Number(e.target.value) })
                      }
                    />
                  </div>
                  <Input
                    label="Remarks"
                    value={allocForm.remarks}
                    onChange={(e) => setAllocForm({ ...allocForm, remarks: e.target.value })}
                  />
                  <Button type="submit" size="sm">Allocate Balance</Button>
                </form>
              </Card>
            )}

            {canAdjustBal && (
              <Card className="p-4 border-border">
                <h3 className="text-sm font-bold mb-3">Credit / Debit Balance Adjustment</h3>
                <form onSubmit={handleAdjust} className="space-y-3">
                  <select
                    value={adjustForm.employeeId}
                    onChange={(e) => setAdjustForm({ ...adjustForm, employeeId: e.target.value })}
                    required
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
                  >
                    <option value="">Select Employee...</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.firstName} {e.lastName} ({e.employeeCode})
                      </option>
                    ))}
                  </select>
                  <select
                    value={adjustForm.leaveTypeId}
                    onChange={(e) => setAdjustForm({ ...adjustForm, leaveTypeId: e.target.value })}
                    required
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
                  >
                    <option value="">Select Leave Type...</option>
                    {leaveTypes.map((lt) => (
                      <option key={lt.id} value={lt.id}>
                        {lt.name} ({lt.code})
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-xs font-medium mb-1">Action</label>
                      <select
                        value={adjustForm.adjustmentType}
                        onChange={(e) =>
                          setAdjustForm({ ...adjustForm, adjustmentType: e.target.value as "CREDIT" | "DEBIT" })
                        }
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
                      >
                        <option value="CREDIT">CREDIT (+)</option>
                        <option value="DEBIT">DEBIT (-)</option>
                      </select>
                    </div>
                    <Input
                      label="Year"
                      type="number"
                      required
                      value={adjustForm.year}
                      onChange={(e) => setAdjustForm({ ...adjustForm, year: Number(e.target.value) })}
                    />
                    <Input
                      label="Days"
                      type="number"
                      step="0.5"
                      min="0.5"
                      required
                      value={adjustForm.days}
                      onChange={(e) => setAdjustForm({ ...adjustForm, days: Number(e.target.value) })}
                    />
                  </div>
                  <Input
                    label="Audit Reason (Min 5 chars)"
                    required
                    minLength={5}
                    value={adjustForm.reason}
                    onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
                  />
                  <Button type="submit" size="sm">Apply Adjustment</Button>
                </form>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: COMP-OFF */}
      {tab === "compoff" && (
        <div className="space-y-6">
          {canClaimCompOff && (
            <Card className="p-4 border-border max-w-xl">
              <h3 className="text-sm font-bold mb-3">Claim Compensatory Off</h3>
              <form onSubmit={handleClaimCompOff} className="space-y-3">
                <Input
                  label="Worked Attendance Date"
                  type="date"
                  required
                  value={compOffForm.attendanceDate}
                  onChange={(e) => setCompOffForm({ ...compOffForm, attendanceDate: e.target.value })}
                />
                <Textarea
                  label="Justification (Min 5 chars)"
                  required
                  minLength={5}
                  value={compOffForm.reason}
                  onChange={(e) => setCompOffForm({ ...compOffForm, reason: e.target.value })}
                />
                <Button type="submit" size="sm">Submit Comp-Off Claim</Button>
              </form>
            </Card>
          )}

          {(teamCompOffRes?.data || myCompOffRes?.data) && (
            <Card className="border-border overflow-hidden">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold">Comp-Off Claims</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 border-b border-border uppercase text-muted-foreground">
                      <tr>
                        <th className="py-2.5 px-4 text-left">Employee</th>
                        <th className="py-2.5 px-4 text-left">Worked Date</th>
                        <th className="py-2.5 px-4 text-left">Overtime / Days</th>
                        <th className="py-2.5 px-4 text-left">Reason</th>
                        <th className="py-2.5 px-4 text-left">Status</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {(teamCompOffRes?.data || myCompOffRes?.data || []).map((c) => (
                        <tr key={c.id}>
                          <td className="py-2.5 px-4 font-semibold">{empMap[c.employeeId] || c.employeeId}</td>
                          <td className="py-2.5 px-4 font-mono">{c.attendanceDate}</td>
                          <td className="py-2.5 px-4">{c.overtimeMinutes}m ({c.earnedDays}d)</td>
                          <td className="py-2.5 px-4">{c.reason}</td>
                          <td className="py-2.5 px-4">
                            <Badge variant={STATUS_BADGES[c.status] || "secondary"}>{c.status}</Badge>
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {canReviewCompOff && c.status === "PENDING" && (
                              <div className="flex justify-end gap-1">
                                <Button size="sm" variant="outline" onClick={() => handleReviewCompOff(c.id, "APPROVED")} className="h-7 px-2 text-emerald-600">
                                  Approve (1d)
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => handleReviewCompOff(c.id, "REJECTED")} className="h-7 px-2 text-rose-600">
                                  Reject
                                </Button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* TAB 4: LEAVE TYPES MASTER */}
      {tab === "types" && canViewTypes && (
        <div className="space-y-4">
          {canManageTypes && (
            <Button
              size="sm"
              onClick={() => {
                setEditingType(null);
                setTypeForm({
                  name: "",
                  code: "",
                  description: "",
                  isPaid: true,
                  annualAllocation: 12,
                  allowHalfDay: true,
                  allowNegativeBalance: false,
                  allowDuringNoticePeriod: false,
                  deductWeekends: false,
                  deductHolidays: false,
                  isCarryForwardEnabled: false,
                  maxCarryForwardDays: 0,
                });
                setTypeModalOpen(true);
              }}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" /> Create Leave Type
            </Button>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {leaveTypes.map((lt) => (
              <Card key={lt.id} className="p-4 border-border space-y-2">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-bold text-sm flex items-center gap-1.5">
                      {lt.name}
                      <Badge variant="outline" className="font-mono text-[10px]">{lt.code}</Badge>
                      <Badge variant={lt.isActive ? "success" : "secondary"} className="text-[10px]">
                        {lt.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">{lt.description || "Standard leave policy"}</p>
                  </div>
                  {canManageTypes && (
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2"
                        onClick={async () => {
                          await toggleLeaveTypeStatus(lt.id, !lt.isActive);
                          refetchTypes();
                        }}
                      >
                        {lt.isActive ? <XCircle className="h-3.5 w-3.5 text-rose-500" /> : <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2"
                        onClick={() => {
                          setEditingType(lt);
                          setTypeForm({ ...lt, maxConsecutiveDays: lt.maxConsecutiveDays || undefined });
                          setTypeModalOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      {hasPermission("leave_types.delete") && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-rose-600"
                          onClick={async () => {
                            if (!confirm(`Delete leave type ${lt.name}?`)) return;
                            await deleteLeaveType(lt.id);
                            refetchTypes();
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  )}
                </div>
                <div className="text-[11px] text-muted-foreground grid grid-cols-2 gap-1 pt-1 border-t border-border/50">
                  <span>Allocation: {lt.annualAllocation}d / yr</span>
                  <span>{lt.isPaid ? "Paid Leave" : "Unpaid Leave"}</span>
                  <span>Half Day: {lt.allowHalfDay ? "Yes" : "No"}</span>
                  <span>Carry Fwd: {lt.isCarryForwardEnabled ? `${lt.maxCarryForwardDays || "Unlimited"}d` : "No"}</span>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: LEAVE CALENDAR */}
      {tab === "calendar" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <Input label="Start Date" type="date" value={calStart} onChange={(e) => setCalStart(e.target.value)} />
            <Input label="End Date" type="date" value={calEnd} onChange={(e) => setCalEnd(e.target.value)} />
          </div>
          <Card className="p-4 border-border">
            <h3 className="text-sm font-bold mb-2">Calendar Window Entries</h3>
            {!calendarData ? (
              <p className="text-xs text-muted-foreground">Loading calendar...</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <h4 className="font-semibold mb-2">Scheduled Leaves</h4>
                  <div className="space-y-1.5">
                    {(calendarData.leaves || []).length === 0 ? (
                      <p className="text-muted-foreground">No leaves in this window.</p>
                    ) : (
                      (calendarData.leaves || []).map((l: {
                        id?: string;
                        employeeName?: string;
                        employeeId?: string;
                        leaveTypeSnapshot?: { code?: string };
                        code?: string;
                        startDate?: string;
                        endDate?: string;
                      }, idx: number) => (
                        <div key={l.id || idx} className="p-2 rounded border border-border flex justify-between">
                          <span>{l.employeeName || (l.employeeId ? empMap[l.employeeId] : undefined) || l.employeeId || "Staff"} ({l.leaveTypeSnapshot?.code || l.code || ""})</span>
                          <span className="font-mono">{l.startDate} &rarr; {l.endDate}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
                <div>
                  <h4 className="font-semibold mb-2">Holidays</h4>
                  <div className="space-y-1.5">
                    {(calendarData.holidays || []).length === 0 ? (
                      <p className="text-muted-foreground">No holidays in this window.</p>
                    ) : (
                      (calendarData.holidays || []).map((h: { id?: string; name?: string; date?: string }, idx: number) => (
                        <div key={h.id || idx} className="p-2 rounded border border-border flex justify-between">
                          <span>{h.name}</span>
                          <span className="font-mono">{h.date}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Apply Leave Modal */}
      <Modal
        isOpen={applyOpen}
        onClose={() => setApplyOpen(false)}
        title="Apply for Leave"
        description="Balance reservation & holiday/weekend deductions are automatically enforced."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            applyMutation.mutate();
          }}
          className="space-y-3"
        >
          <div>
            <label className="block text-sm font-medium mb-1">Leave Type *</label>
            <select
              value={applyForm.leaveTypeId}
              onChange={(e) => setApplyForm({ ...applyForm, leaveTypeId: e.target.value })}
              required
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              <option value="">Select Leave Type...</option>
              {leaveTypes.filter((t) => t.isActive).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.code})
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={applyForm.isHalfDay}
              onChange={(e) => setApplyForm({ ...applyForm, isHalfDay: e.target.checked })}
            />
            Half-Day Leave (Single Date Only)
          </label>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Start Date"
              type="date"
              required
              value={applyForm.startDate}
              onChange={(e) => setApplyForm({ ...applyForm, startDate: e.target.value })}
            />
            {applyForm.isHalfDay ? (
              <div>
                <label className="block text-sm font-medium mb-1">Half Day Session</label>
                <select
                  value={applyForm.halfDaySession}
                  onChange={(e) =>
                    setApplyForm({ ...applyForm, halfDaySession: e.target.value as HalfDaySession })
                  }
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="FIRST_HALF">First Half (Morning)</option>
                  <option value="SECOND_HALF">Second Half (Afternoon)</option>
                </select>
              </div>
            ) : (
              <Input
                label="End Date"
                type="date"
                required
                value={applyForm.endDate}
                onChange={(e) => setApplyForm({ ...applyForm, endDate: e.target.value })}
              />
            )}
          </div>
          <Textarea
            label="Reason (Min 5 chars)"
            required
            minLength={5}
            value={applyForm.reason}
            onChange={(e) => setApplyForm({ ...applyForm, reason: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setApplyOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={applyMutation.isPending}>
              {applyMutation.isPending ? "Submitting..." : "Submit Leave"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create / Edit Leave Type Modal */}
      <Modal
        isOpen={typeModalOpen}
        onClose={() => setTypeModalOpen(false)}
        title={editingType ? `Edit Leave Type: ${editingType.code}` : "Create Leave Type"}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveTypeMutation.mutate();
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Name"
              required
              value={typeForm.name}
              onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })}
            />
            <Input
              label="Code"
              required
              value={typeForm.code}
              onChange={(e) => setTypeForm({ ...typeForm, code: e.target.value.toUpperCase() })}
            />
            <Input
              label="Annual Allocation (Days)"
              type="number"
              min="0"
              value={typeForm.annualAllocation ?? 12}
              onChange={(e) => setTypeForm({ ...typeForm, annualAllocation: Number(e.target.value) })}
            />
            <Input
              label="Max Carry Forward Days"
              type="number"
              min="0"
              value={typeForm.maxCarryForwardDays ?? 0}
              onChange={(e) =>
                setTypeForm({ ...typeForm, maxCarryForwardDays: Number(e.target.value) })
              }
            />
          </div>
          <Textarea
            label="Description"
            value={typeForm.description || ""}
            onChange={(e) => setTypeForm({ ...typeForm, description: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(typeForm.isPaid)}
                onChange={(e) => setTypeForm({ ...typeForm, isPaid: e.target.checked })}
              />
              Paid Leave
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(typeForm.allowHalfDay)}
                onChange={(e) => setTypeForm({ ...typeForm, allowHalfDay: e.target.checked })}
              />
              Allow Half Day
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(typeForm.isCarryForwardEnabled)}
                onChange={(e) =>
                  setTypeForm({ ...typeForm, isCarryForwardEnabled: e.target.checked })
                }
              />
              Carry Forward Enabled
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(typeForm.allowNegativeBalance)}
                onChange={(e) =>
                  setTypeForm({ ...typeForm, allowNegativeBalance: e.target.checked })
                }
              />
              Allow Negative Balance
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setTypeModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveTypeMutation.isPending}>
              {saveTypeMutation.isPending ? "Saving..." : "Save Leave Type"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
