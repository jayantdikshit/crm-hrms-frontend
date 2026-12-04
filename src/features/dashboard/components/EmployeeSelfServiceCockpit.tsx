"use client";

import * as React from "react";
import Link from "next/link";
import {
  Clock,
  LogIn,
  LogOut,
  Coffee,
  CalendarDays,
  Palmtree,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  ArrowUpRight,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import {
  getTodayAttendance,
  checkIn,
  checkOut,
  startBreak,
  endBreak,
} from "@/features/hr/attendance/attendanceService";
import {
  getMyLeaveBalances,
  getMyLeaveRequests,
  getPendingLeaveApprovals,
  approveLeaveRequest,
  rejectLeaveRequest,
  listLeaveTypes,
  listHolidays,
} from "@/features/hr/leaves/leavesService";
import type { TodayAttendanceStatus } from "@/features/hr/attendance/types";
import type {
  HolidayItem,
  LeaveBalanceItem,
  LeaveRequestItem,
  LeaveTypeItem,
} from "@/features/hr/leaves/types";
import { EmployeeCompOffSection } from "@/features/hr/leaves/components/EmployeeCompOffSection";

export function EmployeeSelfServiceCockpit() {
  const { user, permissions, roleTitle, hasPermission, hasAnyPermission } =
    useAuth();

  const canPunch = hasAnyPermission("attendance.view", "attendance.create");
  const canViewMyBal = hasPermission("leave_balances.view_own");
  const canViewMyReqs = hasPermission("leave_requests.view_own");
  const canViewTypes = hasPermission("leave_types.view");
  const canViewHolidays = hasPermission("holidays.view");
  const canViewPending = hasPermission("leave_requests.view_pending_approvals");
  const canApproveLeave = hasPermission("leave_requests.approve");
  const canRejectLeave = hasPermission("leave_requests.reject");
  const canClaimCompOff = hasPermission("comp_off.claim");
  const canViewMyCompOff = hasPermission("comp_off.view_own");
  const canViewDetailCompOff = hasPermission("comp_off.view");

  const [todayAtt, setTodayAtt] = React.useState<TodayAttendanceStatus | null>(
    null,
  );
  const [balances, setBalances] = React.useState<LeaveBalanceItem[]>([]);
  const [myRequests, setMyRequests] = React.useState<LeaveRequestItem[]>([]);
  const [pendingApprovals, setPendingApprovals] = React.useState<
    LeaveRequestItem[]
  >([]);
  const [leaveTypes, setLeaveTypes] = React.useState<LeaveTypeItem[]>([]);
  const [holidays, setHolidays] = React.useState<HolidayItem[]>([]);
  const [busy, setBusy] = React.useState(false);

  const loadData = React.useCallback(async () => {
    if ((permissions as string[]).length === 0) return;

    const year = new Date().getFullYear();
    const [attRes, balRes, reqRes, pendRes, typeRes, holRes] =
      await Promise.allSettled([
        canPunch ? getTodayAttendance() : Promise.resolve(null),
        canViewMyBal ? getMyLeaveBalances(year) : Promise.resolve([]),
        canViewMyReqs
          ? getMyLeaveRequests({ limit: 5 })
          : Promise.resolve(null),
        canViewPending
          ? getPendingLeaveApprovals({ limit: 10 })
          : Promise.resolve(null),
        canViewTypes ? listLeaveTypes({ limit: 50 }) : Promise.resolve(null),
        canViewHolidays
          ? listHolidays({ year, limit: 10 })
          : Promise.resolve(null),
      ]);

    if (attRes.status === "fulfilled" && attRes.value)
      setTodayAtt(attRes.value);
    if (balRes.status === "fulfilled" && balRes.value)
      setBalances(balRes.value);
    if (reqRes.status === "fulfilled" && reqRes.value)
      setMyRequests(reqRes.value.data);
    if (pendRes.status === "fulfilled" && pendRes.value)
      setPendingApprovals(pendRes.value.data);
    if (typeRes.status === "fulfilled" && typeRes.value)
      setLeaveTypes(typeRes.value.data);
    if (holRes.status === "fulfilled" && holRes.value)
      setHolidays(holRes.value.data);
  }, [
    permissions,
    canPunch,
    canViewMyBal,
    canViewMyReqs,
    canViewPending,
    canViewTypes,
    canViewHolidays,
  ]);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  // Zero-Role / Pending Onboarding User View
  if ((permissions as string[]).length === 0) {
    return (
      <Card className="border-amber-500/30 bg-amber-500/5 p-6 max-w-2xl mx-auto">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-amber-500/15 text-amber-600 shrink-0">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-2">
            <h2 className="text-base font-bold text-foreground">
              Account Active — Pending RBAC Role Assignment
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              You are signed in as <strong>{user?.email}</strong>, but no active
              RBAC role or module permission is currently assigned to your
              account.
            </p>
            <p className="text-xs text-muted-foreground">
              Please contact your <strong>Super Admin</strong> to assign your
              role (Employee, Manager, HR Manager, or Sales Executive).
            </p>
          </div>
        </div>
      </Card>
    );
  }

  const typeMap = Object.fromEntries(leaveTypes.map((t) => [t.id, t]));
  const isCheckedIn = Boolean(todayAtt?.isCheckedIn);
  const isOnBreak = Boolean(todayAtt?.isOnBreak);
  const att = todayAtt?.attendance;

  const handlePunch = async (
    action: "in" | "out" | "break-start" | "break-end",
  ) => {
    setBusy(true);
    try {
      if (action === "in") await checkIn({ workMode: "OFFICE" });
      else if (action === "out") await checkOut({});
      else if (action === "break-start") await startBreak({ type: "LUNCH" });
      else await endBreak();
      toast.success("Attendance updated");
      await loadData();
    } catch (err: unknown) {
      toast.error("Action failed", { description: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async (id: string) => {
    try {
      await approveLeaveRequest(id, "Approved by Manager");
      toast.success("Leave request approved");
      await loadData();
    } catch (err: unknown) {
      toast.error("Failed to approve", { description: getErrorMessage(err) });
    }
  };

  const handleReject = async (id: string) => {
    const reason = prompt("Rejection reason (min 5 characters):");
    if (!reason || reason.trim().length < 5) return;
    try {
      await rejectLeaveRequest(id, reason.trim());
      toast.success("Leave request rejected");
      await loadData();
    } catch (err: unknown) {
      toast.error("Failed to reject", { description: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-6">
      {/* Daily Attendance Self-Punch */}
      {canPunch && (
        <Card className="border-indigo-500/20 bg-gradient-to-r from-indigo-500/5 via-card to-emerald-500/5">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-indigo-600" />
                <span className="text-sm font-bold">
                  My Daily Attendance ({roleTitle})
                </span>
                <Badge
                  variant={
                    isOnBreak
                      ? "warning"
                      : isCheckedIn
                        ? "success"
                        : "secondary"
                  }
                >
                  {isOnBreak
                    ? "On Break"
                    : isCheckedIn
                      ? "Checked In"
                      : att?.checkOutTime
                        ? "Checked Out"
                        : "Not Punched In"}
                </Badge>
              </div>
              {att ? (
                <p className="text-xs text-muted-foreground">
                  Check-in:{" "}
                  <strong>
                    {att.checkInTime
                      ? new Date(att.checkInTime).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "—"}
                  </strong>{" "}
                  &bull; Status: <strong>{att.status}</strong>
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Use Check In to record today&apos;s shift punch.
                </p>
              )}
            </div>

            {hasPermission("attendance.create") && (
              <div className="flex flex-wrap items-center gap-2">
                {!isCheckedIn && !att?.checkOutTime && (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => handlePunch("in")}
                    className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <LogIn className="h-3.5 w-3.5" /> Check In
                  </Button>
                )}
                {isCheckedIn && !isOnBreak && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => handlePunch("break-start")}
                      className="gap-1.5"
                    >
                      <Coffee className="h-3.5 w-3.5" /> Start Break
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={busy}
                      onClick={() => handlePunch("out")}
                      className="gap-1.5"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Check Out
                    </Button>
                  </>
                )}
                {isCheckedIn && isOnBreak && (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => handlePunch("break-end")}
                    className="gap-1.5 bg-amber-600 text-white"
                  >
                    <Coffee className="h-3.5 w-3.5" /> End Break
                  </Button>
                )}
                <Button asChild size="sm" variant="outline" className="text-xs">
                  <Link href="/hr/attendance">
                    Logs <ArrowUpRight className="h-3 w-3 ml-1" />
                  </Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Manager Team Approvals Queue */}
      {canViewPending && (
        <Card className="border-amber-500/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-500" />
                Team Pending Leave Approvals
              </span>
              <Link
                href="/hr/leaves"
                className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1"
              >
                Open Leaves Portal <ArrowUpRight className="h-3 w-3" />
              </Link>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {pendingApprovals.length === 0 ? (
              <p className="text-xs text-muted-foreground py-3">
                No pending team leave approvals.
              </p>
            ) : (
              <div className="divide-y divide-border/60 text-xs">
                {pendingApprovals.map((req) => (
                  <div
                    key={req.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-semibold">
                        {req.leaveTypeSnapshot?.name}
                      </span>{" "}
                      &bull;{" "}
                      <span className="font-mono">
                        {req.startDate} &rarr; {req.endDate} ({req.totalDays}d)
                      </span>
                      <p className="text-muted-foreground mt-0.5">
                        {req.reason}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {canApproveLeave && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleApprove(req.id)}
                          className="h-7 px-2 text-emerald-600"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve
                        </Button>
                      )}
                      {canRejectLeave && (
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
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Leave Balances Grid */}
      {canViewMyBal && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4 text-indigo-600" /> My Leave
              Balances
            </h2>
            <Link
              href="/hr/leaves"
              className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1"
            >
              Apply / Manage Leaves <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
          {balances.length === 0 ? (
            <Card className="p-4 text-xs text-muted-foreground">
              No leave balances allocated yet.
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {balances.map((b) => {
                const lt = typeMap[b.leaveTypeId];
                return (
                  <Card key={b.id} className="p-4 border-border">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs">
                        {lt?.name || "Leave"}
                      </span>
                      <Badge variant="outline" className="text-[10px]">
                        {lt?.code || "LT"}
                      </Badge>
                    </div>
                    <p className="text-2xl font-extrabold text-indigo-600 mt-1">
                      {b.availableBalance}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Allocated: {b.allocatedDays} &bull; Used: {b.usedDays}
                    </p>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Employee Self-Service Comp-Off (Claim & My Claims) */}
      {(canClaimCompOff || canViewMyCompOff) && (
        <EmployeeCompOffSection
          canClaim={canClaimCompOff}
          canViewOwn={canViewMyCompOff}
          canViewDetail={canViewDetailCompOff}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Recent Leave Requests */}
        {canViewMyReqs && (
          <Card className="border-border">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold flex items-center justify-between">
                <span>My Recent Leave Requests</span>
                <Link
                  href="/hr/leaves"
                  className="text-xs text-indigo-600 hover:underline"
                >
                  View All
                </Link>
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs">
              {myRequests.length === 0 ? (
                <p className="text-muted-foreground py-3">
                  No leave requests submitted.
                </p>
              ) : (
                <div className="divide-y divide-border/60">
                  {myRequests.map((r) => (
                    <div
                      key={r.id}
                      className="py-2 flex items-center justify-between"
                    >
                      <div>
                        <span className="font-semibold">
                          {r.leaveTypeSnapshot?.name}
                        </span>
                        <div className="font-mono text-muted-foreground">
                          {r.startDate} &rarr; {r.endDate}
                        </div>
                      </div>
                      <Badge
                        variant={
                          r.status === "APPROVED"
                            ? "success"
                            : r.status === "REJECTED"
                              ? "destructive"
                              : "warning"
                        }
                      >
                        {r.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Holidays */}
        {canViewHolidays && (
          <Card className="border-border">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Palmtree className="h-4 w-4 text-rose-500" /> Company
                  Holidays
                </span>
                <Link
                  href="/hr/holidays"
                  className="text-xs text-indigo-600 hover:underline"
                >
                  Calendar
                </Link>
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs">
              {holidays.length === 0 ? (
                <p className="text-muted-foreground py-3">
                  No holidays declared for this year.
                </p>
              ) : (
                <div className="divide-y divide-border/60">
                  {holidays.slice(0, 5).map((h) => (
                    <div
                      key={h.id}
                      className="py-2 flex items-center justify-between"
                    >
                      <span className="font-medium">{h.name}</span>
                      <span className="font-mono text-muted-foreground">
                        {h.date}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
