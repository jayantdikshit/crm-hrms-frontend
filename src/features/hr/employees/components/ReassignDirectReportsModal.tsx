"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowRightLeft, Loader2, Users } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { AsyncEmployeeSelect } from "@/features/hr/shared/components/AsyncEmployeeSelect";
import {
  ACTIVE_MANAGER_EMPLOYMENT_STATUSES,
  invalidateEmployeeDetailAndDirectory,
  listEmployees,
  reassignDirectReports,
} from "@/features/hr/employees/employeesService";
import type { Employee } from "@/features/hr/employees/types";
import { getErrorMessage } from "@/lib/error/apiError";

export interface ReassignDirectReportsModalProps {
  isOpen: boolean;
  onClose: () => void;
  managerEmployee: Employee | null;
  crmHierarchyOnly?: boolean;
  scopedDirectReports?: Employee[];
  onReassigned?: (result: {
    reassignedCount: number;
    targetManagerId: string;
  }) => void;
}

export function ReassignDirectReportsModal({
  isOpen,
  onClose,
  managerEmployee,
  crmHierarchyOnly = false,
  scopedDirectReports,
  onReassigned,
}: ReassignDirectReportsModalProps) {
  const queryClient = useQueryClient();
  const [targetManagerId, setTargetManagerId] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const managerId = managerEmployee?.id ?? "";

  const {
    data: reportsData,
    isLoading: loadingReports,
    refetch: refetchReports,
  } = useQuery({
    queryKey: ["employees", "direct-reports", managerId],
    queryFn: ({ signal }) =>
      listEmployees(
        { reportingManagerId: managerId, limit: 100 },
        { signal },
      ),
    enabled: Boolean(isOpen && managerId && !crmHierarchyOnly),
  });

  const directReports = React.useMemo(() => {
    const source = crmHierarchyOnly
      ? (scopedDirectReports ?? []).filter(
          (r) => r.reportingManagerId === managerId,
        )
      : (reportsData?.data ?? []);
    return source.filter(
      (r) =>
        r.employmentStatus !== "resigned" &&
        r.employmentStatus !== "terminated",
    );
  }, [crmHierarchyOnly, scopedDirectReports, managerId, reportsData]);

  React.useEffect(() => {
    if (isOpen) {
      setTargetManagerId("");
      setReason("");
      setSelectedIds([]);
      setErrorMsg(null);
    }
  }, [isOpen, managerId]);

  const toggleReportSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managerEmployee || submitting) return;
    if (!targetManagerId) {
      setErrorMsg("Please select a replacement reporting manager.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const result = await reassignDirectReports(managerEmployee.id, {
        targetManagerId,
        ...(selectedIds.length > 0 ? { employeeIds: selectedIds } : {}),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      toast.success("Direct reports reassigned", {
        description: `${result.reassignedCount} employee(s) moved to new reporting manager.`,
      });
      await Promise.all([
        invalidateEmployeeDetailAndDirectory(queryClient, managerEmployee.id),
        invalidateEmployeeDetailAndDirectory(queryClient, targetManagerId),
        queryClient.invalidateQueries({
          queryKey: ["employees", "direct-reports", managerEmployee.id],
        }),
      ]);
      onReassigned?.(result);
      onClose();
    } catch (err: unknown) {
      const msg = getErrorMessage(
        err,
        "Failed to reassign direct reports.",
      );
      setErrorMsg(msg);
      toast.error("Reassignment failed", { description: msg });
    } finally {
      setSubmitting(false);
    }
  };

  if (!managerEmployee) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? () => {} : onClose}
      title={`Reassign Direct Reports — ${managerEmployee.firstName} ${managerEmployee.lastName}`}
      description="Transfer active direct reports to another valid manager before deactivating, offboarding, or moving this manager across hierarchy tiers."
      className="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-primary" />
              Active Direct Reports ({directReports.length})
            </span>
            {directReports.length > 0 && (
              <span className="text-[11px] text-muted-foreground">
                {selectedIds.length === 0
                  ? "All active direct reports will be reassigned"
                  : `${selectedIds.length} selected for partial handover`}
              </span>
            )}
          </div>

          {loadingReports ? (
            <div className="py-4 text-center text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin inline mr-1.5" />
              Loading direct reports...
            </div>
          ) : directReports.length === 0 ? (
            <div className="flex items-center justify-between text-xs text-muted-foreground py-2">
              <span>No active direct reports currently found under this employee.</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => void refetchReports()}
              >
                Refresh
              </Button>
            </div>
          ) : (
            <div className="max-h-44 overflow-y-auto divide-y divide-border rounded border border-border bg-background">
              {directReports.map((rep) => {
                const checked = selectedIds.includes(rep.id);
                return (
                  <label
                    key={rep.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-muted/30 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleReportSelection(rep.id)}
                        className="h-3.5 w-3.5 rounded border-input accent-primary"
                      />
                      <span className="font-medium truncate">
                        {rep.firstName} {rep.lastName}
                      </span>
                      <span className="text-[11px] text-muted-foreground font-mono">
                        ({rep.employeeCode})
                      </span>
                    </div>
                    <Badge variant="outline" className="text-[10px] capitalize shrink-0">
                      {rep.employmentStatus.replace("_", " ")}
                    </Badge>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <AsyncEmployeeSelect
          label="Replacement Reporting Manager"
          required
          value={targetManagerId}
          onChange={(id) => setTargetManagerId(id)}
          excludeEmployeeId={managerEmployee.id}
          employmentStatuses={[...ACTIVE_MANAGER_EMPLOYMENT_STATUSES]}
          purpose={crmHierarchyOnly ? "sales_hierarchy" : "directory"}
          canResolveById={!crmHierarchyOnly}
          placeholder="Search active replacement manager..."
        />

        <Input
          label="Handover Reason (optional)"
          placeholder="e.g. Q4 territory restructuring or manager offboarding handover"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={400}
        />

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
            disabled={submitting || !targetManagerId || directReports.length === 0}
            className="gap-1.5"
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ArrowRightLeft className="h-3.5 w-3.5" />
            )}
            {selectedIds.length > 0
              ? `Reassign Selected (${selectedIds.length})`
              : "Reassign All Direct Reports"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
