"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { branchKeys, getAllBranches } from "@/features/hr/branches/branchesService";
import {
  departmentKeys,
  getAllDepartments,
} from "@/features/hr/departments/departmentsService";
import { ORG_LOOKUP_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import { usePeriodAttendanceSummaryQuery } from "@/features/hr/payroll/hooks/usePayrollPeriodQueries";
import type { PayrollPeriod } from "@/features/hr/payroll/payrollPeriodTypes";

export interface AttendanceReadinessModalProps {
  isOpen: boolean;
  period: PayrollPeriod | null;
  onClose: () => void;
}

export function AttendanceReadinessModal({
  isOpen,
  period,
  onClose,
}: AttendanceReadinessModalProps) {
  const { hasPermission } = useAuth();
  const canViewBranches = hasPermission(PERMISSIONS.BRANCHES_VIEW);
  const canViewDepartments = hasPermission(PERMISSIONS.DEPARTMENTS_VIEW);
  const periodId = period?.id ?? "";
  const [anomaliesOnly, setAnomaliesOnly] = React.useState(true);
  const [branchId, setBranchId] = React.useState("");
  const [departmentId, setDepartmentId] = React.useState("");

  React.useEffect(() => {
    setAnomaliesOnly(true);
    setBranchId("");
    setDepartmentId("");
  }, [periodId, isOpen]);

  const { data: branches = [] } = useQuery({
    queryKey: [...branchKeys.lists(), "all", "attendance-readiness"],
    queryFn: ({ signal }) => getAllBranches(false, { signal }),
    enabled: isOpen && canViewBranches,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });

  const { data: depts = [] } = useQuery({
    queryKey: [...departmentKeys.lists(), "all", "attendance-readiness"],
    queryFn: ({ signal }) => getAllDepartments(false, { signal }),
    enabled: isOpen && canViewDepartments,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });

  const summaryQ = usePeriodAttendanceSummaryQuery(
    periodId,
    {
      anomaliesOnly,
      ...(branchId ? { branchId } : {}),
      ...(departmentId ? { departmentId } : {}),
    },
    isOpen && Boolean(periodId),
  );

  const data = summaryQ.data;
  const finalization = data?.finalization;
  const totals = data?.summary.totals;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        period
          ? `Attendance & Leave Readiness: ${period.periodCode}`
          : "Attendance Readiness"
      }
      description={
        period
          ? `${period.startDate} to ${period.endDate} • Server-computed readiness before payroll processing and finalization.`
          : "Readiness diagnostics."
      }
      className="max-w-5xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="outline" className="h-7 text-xs gap-1">
              <Link href="/hr/attendance">
                Open Attendance <ArrowUpRight className="h-3 w-3" />
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline" className="h-7 text-xs gap-1">
              <Link href="/hr/leaves">
                Open Leaves <ArrowUpRight className="h-3 w-3" />
              </Link>
            </Button>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void summaryQ.refetch()}
            disabled={summaryQ.isFetching}
            className="h-7 text-xs gap-1"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                summaryQ.isFetching ? "animate-spin" : ""
              }`}
            />
            Refresh Readiness
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center rounded-lg border border-border p-3 bg-muted/15">
          {canViewBranches && (
            <Select
              aria-label="Filter readiness by branch"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              options={[
                { value: "", label: "All branches" },
                ...branches.map((b) => ({
                  value: b.id,
                  label: `${b.name}${b.isActive === false ? " (Inactive)" : ""}`,
                })),
              ]}
            />
          )}
          {canViewDepartments && (
            <Select
              aria-label="Filter readiness by department"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              options={[
                { value: "", label: "All departments" },
                ...depts.map((d) => ({
                  value: d.id,
                  label: `${d.name}${d.isActive === false ? " (Inactive)" : ""}`,
                })),
              ]}
            />
          )}
          <label className="flex items-center gap-2 cursor-pointer select-none px-2">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-input"
              checked={anomaliesOnly}
              onChange={(e) => setAnomaliesOnly(e.target.checked)}
            />
            <span>Show employees with gaps/anomalies only</span>
          </label>
        </div>

        {summaryQ.isLoading ? (
          <div className="py-12 text-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin inline mr-2" />
            Evaluating period attendance and leave inputs...
          </div>
        ) : summaryQ.isError ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-destructive flex items-center justify-between gap-2"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {getErrorMessage(
                summaryQ.error,
                "Unable to load attendance readiness summary.",
              )}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void summaryQ.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : data && finalization && totals ? (
          <>
            <div
              className={`rounded-lg border p-3.5 flex items-start gap-2.5 ${
                finalization.attendanceFinalized
                  ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-900 dark:text-emerald-300"
                  : "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-300"
              }`}
            >
              {finalization.attendanceFinalized ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              )}
              <div>
                <p className="font-semibold">
                  {finalization.attendanceFinalized
                    ? "Attendance Inputs Finalized — No Unresolved Gaps"
                    : "Attendance Gaps / Anomalies Present (Approval & Finalization Gate Active)"}
                </p>
                <p className="text-[11px] mt-0.5 opacity-90">
                  {finalization.periodEnded
                    ? "Period end date has passed."
                    : "Period end date has not yet passed."}{" "}
                  Backend validation remains authoritative: unresolved missing days, overlapping leaves, or unapproved regularizations will block approval/finalization.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
              <div className="p-2.5 rounded border border-border bg-muted/20">
                <span className="text-[10px] text-muted-foreground block">
                  Eligible Staff
                </span>
                <strong className="text-sm font-mono">
                  {data.summary.totalEligibleEmployees}
                </strong>
              </div>
              <div className="p-2.5 rounded border border-border bg-muted/20">
                <span className="text-[10px] text-muted-foreground block">
                  Present Days
                </span>
                <strong className="text-sm font-mono">
                  {totals.totalPresentDays}
                </strong>
              </div>
              <div className="p-2.5 rounded border border-border bg-muted/20">
                <span className="text-[10px] text-muted-foreground block">
                  Paid / Unpaid Leave
                </span>
                <strong className="text-sm font-mono">
                  {totals.totalPaidLeaveDays} / {totals.totalUnpaidLeaveDays}
                </strong>
              </div>
              <div className="p-2.5 rounded border border-border bg-muted/20">
                <span className="text-[10px] text-muted-foreground block">
                  Missing Days
                </span>
                <strong
                  className={`text-sm font-mono ${
                    finalization.totalMissingDays > 0 ? "text-rose-600" : ""
                  }`}
                >
                  {finalization.totalMissingDays}
                </strong>
              </div>
              <div className="p-2.5 rounded border border-border bg-muted/20">
                <span className="text-[10px] text-muted-foreground block">
                  Unapproved Reg.
                </span>
                <strong
                  className={`text-sm font-mono ${
                    finalization.totalUnapprovedRegularizedDays > 0
                      ? "text-amber-600"
                      : ""
                  }`}
                >
                  {finalization.totalUnapprovedRegularizedDays}
                </strong>
              </div>
              <div className="p-2.5 rounded border border-border bg-muted/20">
                <span className="text-[10px] text-muted-foreground block">
                  Staff w/ Anomalies
                </span>
                <strong className="text-sm font-mono">
                  {data.summary.employeesWithAnomalies}
                </strong>
              </div>
            </div>

            {data.employees.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border py-10 text-center text-muted-foreground">
                {anomaliesOnly
                  ? "No employees have attendance or leave anomalies for the selected filters."
                  : "No eligible employees found for this period."}
              </div>
            ) : (
              <div className="rounded-lg border border-border overflow-hidden">
                <div className="overflow-x-auto max-h-80 overflow-y-auto">
                  <table className="w-full text-[11px]">
                    <thead className="bg-muted/50 border-b border-border text-muted-foreground sticky top-0">
                      <tr>
                        <th className="py-2 px-3 text-left">Employee</th>
                        <th className="py-2 px-3 text-right">Present / Sched.</th>
                        <th className="py-2 px-3 text-right">Missing / Incomp.</th>
                        <th className="py-2 px-3 text-right">Unpaid Leave</th>
                        <th className="py-2 px-3 text-left">Warnings &amp; Dates</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {data.employees.map((emp) => (
                        <tr key={emp.employeeId}>
                          <td className="py-2 px-3">
                            <span className="font-semibold block">
                              {emp.firstName} {emp.lastName}
                            </span>
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {emp.employeeCode}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono">
                            {emp.presentDays} / {emp.scheduledWorkingDays}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">
                            <span
                              className={
                                emp.missingDays > 0 ? "text-rose-600 font-semibold" : ""
                              }
                            >
                              {emp.missingDays}
                            </span>{" "}
                            / {emp.incompleteDays}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">
                            {emp.leaveSummary.unpaidLeaveDays}d
                            {emp.leaveSummary.pendingCancellationLeaveDays > 0 && (
                              <span className="block text-[10px] text-amber-600">
                                ({emp.leaveSummary.pendingCancellationLeaveDays}d cancel req)
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 space-y-1">
                            {emp.anomalies.warnings.length === 0 ? (
                              <Badge variant="success" className="text-[10px]">
                                Clean
                              </Badge>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {emp.anomalies.warnings.map((w) => (
                                  <Badge
                                    key={w}
                                    variant="warning"
                                    className="text-[10px]"
                                  >
                                    {w}
                                  </Badge>
                                ))}
                              </div>
                            )}
                            {emp.anomalies.missingDates.length > 0 && (
                              <span className="block text-[10px] text-muted-foreground">
                                Missing: {emp.anomalies.missingDates.slice(0, 4).join(", ")}
                                {emp.anomalies.missingDates.length > 4
                                  ? ` +${emp.anomalies.missingDates.length - 4} more`
                                  : ""}
                              </span>
                            )}
                            {emp.anomalies.incompleteDates.length > 0 && (
                              <span className="block text-[10px] text-amber-700 dark:text-amber-400">
                                Incomplete: {emp.anomalies.incompleteDates.slice(0, 4).join(", ")}
                                {emp.anomalies.incompleteDates.length > 4
                                  ? ` +${emp.anomalies.incompleteDates.length - 4} more`
                                  : ""}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        ) : null}
      </div>

      <div className="shrink-0 flex justify-end px-6 py-3.5 border-t border-border bg-muted/20">
        <Button type="button" size="sm" variant="outline" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
