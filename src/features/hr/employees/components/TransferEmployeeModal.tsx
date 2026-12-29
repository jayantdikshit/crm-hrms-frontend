"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRightLeft,
  History,
  Loader2,
  ShieldCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { AsyncEmployeeSelect } from "@/features/hr/shared/components/AsyncEmployeeSelect";
import {
  ACTIVE_MANAGER_EMPLOYMENT_STATUSES,
  getEmployeeTransferHistory,
  invalidateEmployeeDetailAndDirectory,
  transferEmployee,
} from "@/features/hr/employees/employeesService";
import { getSystemRoles } from "@/features/dashboard/dashboardService";
import {
  isSuperAdminRoleKey,
  orderRolesForAssignment,
} from "@/features/dashboard/roleOptions";
import { useAuth } from "@/hooks/useAuth";
import { ApiError, getErrorMessage } from "@/lib/error/apiError";
import type { Employee } from "@/features/hr/employees/types";
import type {
  BranchItem,
  DepartmentItem,
  DesignationItem,
  RoleItem,
  TeamItem,
} from "@/features/dashboard/types";

export interface TransferEmployeeModalProps {
  isOpen: boolean;
  onClose: () => void;
  employee: Employee | null;
  departments: DepartmentItem[];
  designations: DesignationItem[];
  branches: BranchItem[];
  teams: TeamItem[];
  deptMap: Record<string, string>;
  desigMap: Record<string, string>;
  branchMap: Record<string, string>;
  onTransferred?: (updated: Employee) => void;
  onOpenReassignReports?: (emp: Employee) => void;
  crmHierarchyOnly?: boolean;
  managerSummaryMap?: Record<
    string,
    {
      id: string;
      employeeCode: string;
      firstName: string;
      lastName: string;
      employmentStatus?: Employee["employmentStatus"];
    }
  >;
}

export function TransferEmployeeModal({
  isOpen,
  onClose,
  employee,
  departments,
  designations,
  branches,
  teams,
  deptMap,
  desigMap,
  branchMap,
  onTransferred,
  onOpenReassignReports,
  crmHierarchyOnly = false,
  managerSummaryMap,
}: TransferEmployeeModalProps) {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canUpdateRoles =
    hasPermission("roles.view") && hasPermission("users.edit");

  const [tab, setTab] = React.useState<"transfer" | "history">("transfer");
  const [toDepartmentId, setToDepartmentId] = React.useState("");
  const [toTeamId, setToTeamId] = React.useState("");
  const [toBranchId, setToBranchId] = React.useState("");
  const [toDesignationId, setToDesignationId] = React.useState("");
  const [toReportingManagerId, setToReportingManagerId] = React.useState("");
  const [selectedRoleIds, setSelectedRoleIds] = React.useState<string[]>([]);
  const [rolesEnabled, setRolesEnabled] = React.useState(false);
  const [effectiveDate, setEffectiveDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [reason, setReason] = React.useState("");
  const [preserveOwnership, setPreserveOwnership] = React.useState(true);

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [needsHandover, setNeedsHandover] = React.useState(false);

  const employeeId = employee?.id ?? "";

  React.useEffect(() => {
    if (isOpen && employee) {
      setTab("transfer");
      setToDepartmentId(employee.departmentId || "");
      setToTeamId(employee.teamId || "");
      setToBranchId(employee.branchId || "");
      setToDesignationId(employee.designationId || "");
      setToReportingManagerId(employee.reportingManagerId || "");
      setSelectedRoleIds([]);
      setRolesEnabled(false);
      setEffectiveDate(new Date().toISOString().slice(0, 10));
      setReason("");
      setPreserveOwnership(true);
      setErrorMsg(null);
      setNeedsHandover(false);
    }
  }, [isOpen, employee]);

  const { data: rolesRes } = useQuery({
    queryKey: ["system-roles", "transfer-modal"],
    queryFn: ({ signal }) => getSystemRoles({ signal }),
    enabled: Boolean(isOpen && canUpdateRoles && employee?.userId),
    staleTime: 60_000,
  });

  const availableRoles: RoleItem[] = React.useMemo(
    () =>
      orderRolesForAssignment(
        (rolesRes?.roles ?? []).filter(
          (r) => r.isActive !== false && !isSuperAdminRoleKey(r),
        ),
      ),
    [rolesRes],
  );

  const {
    data: history = [],
    isLoading: loadingHistory,
    refetch: refetchHistory,
  } = useQuery({
    queryKey: ["employees", employeeId, "transfer-history"],
    queryFn: () => getEmployeeTransferHistory(employeeId),
    enabled: Boolean(isOpen && employeeId && tab === "history"),
  });

  const compatibleTeams = React.useMemo(() => {
    if (!toDepartmentId) return teams;
    return teams.filter((t) => t.departmentId === toDepartmentId);
  }, [teams, toDepartmentId]);

  const handleDepartmentChange = (nextDeptId: string) => {
    setToDepartmentId(nextDeptId);
    if (toTeamId) {
      const matched = teams.find((t) => t.id === toTeamId);
      if (matched && matched.departmentId !== nextDeptId) {
        setToTeamId("");
      }
    }
  };

  const toggleRoleId = (roleId: string) => {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId)
        ? prev.filter((id) => id !== roleId)
        : [...prev, roleId],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee || submitting) return;

    if (reason.trim().length < 3) {
      setErrorMsg("Transfer reason must be at least 3 characters.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setNeedsHandover(false);

    try {
      const updated = await transferEmployee(employee.id, {
        ...(toDepartmentId && toDepartmentId !== employee.departmentId
          ? { toDepartmentId }
          : {}),
        ...(toTeamId !== (employee.teamId || "")
          ? { toTeamId: toTeamId || null }
          : {}),
        ...(toBranchId && toBranchId !== employee.branchId
          ? { toBranchId }
          : {}),
        ...(toDesignationId && toDesignationId !== employee.designationId
          ? { toDesignationId }
          : {}),
        ...(toReportingManagerId !== (employee.reportingManagerId || "")
          ? { toReportingManagerId: toReportingManagerId || null }
          : {}),
        ...(rolesEnabled && selectedRoleIds.length > 0
          ? { toRoleIds: selectedRoleIds }
          : {}),
        effectiveDate,
        reason: reason.trim(),
        preserveHistoricalOwnership: preserveOwnership,
      });

      toast.success("Employee transfer completed", {
        description: `${updated.firstName} ${updated.lastName} updated with immutable transfer audit log.`,
      });
      await Promise.all([
        invalidateEmployeeDetailAndDirectory(queryClient, employee.id),
        queryClient.invalidateQueries({
          queryKey: ["employees", employee.id, "transfer-history"],
        }),
      ]);
      onTransferred?.(updated);
      onClose();
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "Failed to transfer employee.");
      setErrorMsg(msg);
      const isDirectReportConflict =
        (err instanceof ApiError && err.status === 409) ||
        msg.toLowerCase().includes("direct report") ||
        msg.toLowerCase().includes("reassign");
      setNeedsHandover(isDirectReportConflict);
      toast.error("Transfer blocked", { description: msg });
    } finally {
      setSubmitting(false);
    }
  };

  if (!employee) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? () => {} : onClose}
      title={`Transfer & Hierarchy Move — ${employee.firstName} ${employee.lastName}`}
      description="Atomically transfer department, team, branch, designation, reporting manager, or roles with audit trail and direct-report safety checks."
      className="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Tabs */}
        <div className="flex items-center gap-2 border-b border-border pb-2">
          <Button
            type="button"
            size="sm"
            variant={tab === "transfer" ? "default" : "ghost"}
            className="h-7 text-xs gap-1.5"
            onClick={() => setTab("transfer")}
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            New Transfer
          </Button>
          <Button
            type="button"
            size="sm"
            variant={tab === "history" ? "default" : "ghost"}
            className="h-7 text-xs gap-1.5"
            onClick={() => setTab("history")}
          >
            <History className="h-3.5 w-3.5" />
            Transfer History
          </Button>
        </div>

        {tab === "transfer" ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMsg && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
                {needsHandover && onOpenReassignReports && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs border-destructive/40 text-destructive hover:bg-destructive/10 gap-1.5"
                    onClick={() => onOpenReassignReports(employee)}
                  >
                    <Users className="h-3.5 w-3.5" />
                    Reassign Active Direct Reports First
                  </Button>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Department"
                value={toDepartmentId}
                onChange={(e) => handleDepartmentChange(e.target.value)}
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>

              <Select
                label="Team"
                value={toTeamId}
                onChange={(e) => setToTeamId(e.target.value)}
              >
                <option value="">No Specific Team</option>
                {compatibleTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>

              <Select
                label="Branch"
                value={toBranchId}
                onChange={(e) => setToBranchId(e.target.value)}
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>

              <Select
                label="Designation"
                value={toDesignationId}
                onChange={(e) => setToDesignationId(e.target.value)}
              >
                {designations.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>

            <AsyncEmployeeSelect
              label="New Reporting Manager"
              value={toReportingManagerId}
              onChange={(id) => setToReportingManagerId(id)}
              excludeEmployeeId={employee.id}
              employmentStatuses={[...ACTIVE_MANAGER_EMPLOYMENT_STATUSES]}
              purpose={crmHierarchyOnly ? "sales_hierarchy" : "directory"}
              canResolveById={!crmHierarchyOnly}
              fallbackEmployee={
                toReportingManagerId && managerSummaryMap?.[toReportingManagerId]
                  ? managerSummaryMap[toReportingManagerId]
                  : null
              }
              allowClear
              placeholder="Select reporting manager (optional clear)..."
            />

            {canUpdateRoles && employee.userId && availableRoles.length > 0 && (
              <div className="rounded-lg border border-border p-3 space-y-2">
                <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                    Update System Roles During Transfer
                  </span>
                  <input
                    type="checkbox"
                    checked={rolesEnabled}
                    onChange={(e) => setRolesEnabled(e.target.checked)}
                    className="h-3.5 w-3.5 accent-primary"
                  />
                </label>
                {rolesEnabled && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {availableRoles.map((r) => {
                      const active = selectedRoleIds.includes(r.id);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => toggleRoleId(r.id)}
                          className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                            active
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-background text-foreground border-border hover:bg-muted/40"
                          }`}
                        >
                          {r.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Effective Date"
                type="date"
                required
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
              />
              <Input
                label="Transfer Reason"
                required
                placeholder="e.g. Promoted to Regional Sales Manager"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
              />
            </div>

            <label className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/20 p-3 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={preserveOwnership}
                onChange={(e) => setPreserveOwnership(e.target.checked)}
                className="h-3.5 w-3.5 mt-0.5 accent-primary"
              />
              <div>
                <span className="font-semibold block text-foreground">
                  Preserve Historical CRM Ownership &amp; Closed Revenue Attribution
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Recommended: keeps past leads, deals, and closed revenue linked to this rep across reporting history.
                </span>
              </div>
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClose}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={submitting}
                className="gap-1.5"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                )}
                Execute Transfer
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-2.5 text-xs">
            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => void refetchHistory()}
              >
                Refresh History
              </Button>
            </div>
            {loadingHistory ? (
              <div className="py-8 text-center text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin inline mr-1.5" />
                Loading transfer history...
              </div>
            ) : history.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground">
                No transfers recorded for this employee yet.
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-2">
                {history.map((item) => (
                  <div
                    key={item._id}
                    className="rounded-lg border border-border p-3 space-y-1.5 bg-muted/10"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        Effective{" "}
                        {new Date(item.effectiveDate).toLocaleDateString()}
                      </span>
                      <Badge variant="outline" className="text-[10px]">
                        {item.ownershipPreserved
                          ? "Historical Ownership Preserved"
                          : "Ownership Transitioned"}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">{item.reason}</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground pt-1 border-t border-border/50">
                      {(item.fromDepartmentId || item.toDepartmentId) && (
                        <span>
                          Dept:{" "}
                          <strong>
                            {(item.fromDepartmentId &&
                              deptMap[item.fromDepartmentId]) ||
                              item.fromDepartmentId ||
                              "—"}
                          </strong>{" "}
                          &rarr;{" "}
                          <strong>
                            {(item.toDepartmentId &&
                              deptMap[item.toDepartmentId]) ||
                              item.toDepartmentId ||
                              "—"}
                          </strong>
                        </span>
                      )}
                      {(item.fromDesignationId || item.toDesignationId) && (
                        <span>
                          Role/Title:{" "}
                          <strong>
                            {(item.fromDesignationId &&
                              desigMap[item.fromDesignationId]) ||
                              item.fromDesignationId ||
                              "—"}
                          </strong>{" "}
                          &rarr;{" "}
                          <strong>
                            {(item.toDesignationId &&
                              desigMap[item.toDesignationId]) ||
                              item.toDesignationId ||
                              "—"}
                          </strong>
                        </span>
                      )}
                      {(item.fromBranchId || item.toBranchId) && (
                        <span>
                          Branch:{" "}
                          <strong>
                            {(item.fromBranchId &&
                              branchMap[item.fromBranchId]) ||
                              item.fromBranchId ||
                              "—"}
                          </strong>{" "}
                          &rarr;{" "}
                          <strong>
                            {(item.toBranchId && branchMap[item.toBranchId]) ||
                              item.toBranchId ||
                              "—"}
                          </strong>
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
