"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Info, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  invalidateLeaveEssQueries,
  processCarryForward,
} from "@/features/hr/leaves/leavesService";
import { AsyncEmployeeSelect } from "@/features/hr/shared/components/AsyncEmployeeSelect";
import type { LeaveTypeItem } from "@/features/hr/leaves/types";

export interface CarryForwardModalProps {
  isOpen: boolean;
  fromYear: number;
  toYear: number;
  leaveTypes: LeaveTypeItem[];
  canLookupEmployees?: boolean;
  canResolveById?: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function CarryForwardModal({
  isOpen,
  fromYear,
  toYear,
  leaveTypes,
  canLookupEmployees = false,
  canResolveById = false,
  onClose,
  onSuccess,
}: CarryForwardModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);
  const [selectedLeaveTypeId, setSelectedLeaveTypeId] = React.useState("");
  const [selectedEmployeeId, setSelectedEmployeeId] = React.useState("");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const carryForwardTypes = React.useMemo(
    () =>
      leaveTypes.filter(
        (lt) => lt.isActive && lt.isCarryForwardEnabled,
      ),
    [leaveTypes],
  );

  React.useEffect(() => {
    if (isOpen) {
      setSelectedLeaveTypeId("");
      setSelectedEmployeeId("");
      setErrorMsg(null);
    }
  }, [isOpen, fromYear, toYear]);

  const carryForwardMutation = useMutation({
    mutationFn: () =>
      processCarryForward({
        fromYear,
        toYear,
        ...(selectedLeaveTypeId ? { leaveTypeId: selectedLeaveTypeId } : {}),
        ...(selectedEmployeeId ? { employeeId: selectedEmployeeId } : {}),
      }),
    onSuccess: async (res) => {
      const processedEmployees = Number(res?.processedEmployees ?? 0);
      const totalCarried = Number(res?.totalCarriedForwardDays ?? 0);
      await invalidateLeaveEssQueries(queryClient);
      toast.success(
        `Carry-forward ${fromYear} → ${toYear} completed (${processedEmployees} employee(s) evaluated, ${totalCarried} day(s) carried forward)`,
      );
      onClose();
      onSuccess?.();
    },
    onError: (err: unknown) => {
      setErrorMsg(getErrorMessage(err));
    },
    onSettled: () => {
      submitLockRef.current = false;
    },
  });

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      disableClose={carryForwardMutation.isPending}
      title="Process Year-End Carry Forward"
      description={`Roll eligible unused leave balances from ${fromYear} into ${toYear}.`}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (submitLockRef.current || carryForwardMutation.isPending) return;
          setErrorMsg(null);
          submitLockRef.current = true;
          carryForwardMutation.mutate();
        }}
        className="space-y-4"
      >
        <div className="rounded-md border border-border bg-muted/30 p-3 flex items-start gap-2 text-xs text-muted-foreground">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-foreground" />
          <span>
            Only active employees and active leave types with carry-forward
            enabled are processed. A configured limit of 0 carries forward all
            eligible unused balance (unlimited). Duplicate runs for the same
            employee, leave type, and target year are skipped automatically.
          </span>
        </div>

        {errorMsg && (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">
            {errorMsg}
          </div>
        )}

        <div className="space-y-1">
          <label className="block text-xs font-medium text-foreground">
            Leave Type Scope
          </label>
          <select
            value={selectedLeaveTypeId}
            disabled={carryForwardMutation.isPending}
            onChange={(e) => setSelectedLeaveTypeId(e.target.value)}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
          >
            <option value="">
              All Eligible Carry-Forward Leave Types ({carryForwardTypes.length})
            </option>
            {carryForwardTypes.map((lt) => (
              <option key={lt.id} value={lt.id}>
                {lt.name} ({lt.code}) —{" "}
                {lt.maxCarryForwardDays > 0
                  ? `Max ${lt.maxCarryForwardDays}d`
                  : "Unlimited"}
              </option>
            ))}
          </select>
        </div>

        {canLookupEmployees && (
          <div className="space-y-1">
            <label className="block text-xs font-medium text-foreground">
              Employee Scope (Optional)
            </label>
            <AsyncEmployeeSelect
              ariaLabel="Scope carry-forward to specific employee"
              allowClear
              purpose="leaves"
              canResolveById={canResolveById}
              value={selectedEmployeeId}
              onChange={(id) => setSelectedEmployeeId(id)}
              placeholder="All Active Employees"
              searchPlaceholder="Search employee..."
              enabled={isOpen && canLookupEmployees}
              disabled={carryForwardMutation.isPending}
            />
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={carryForwardMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={carryForwardMutation.isPending}
            className="gap-1.5"
          >
            {carryForwardMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ArrowRight className="h-3.5 w-3.5" />
            )}
            {carryForwardMutation.isPending
              ? "Processing..."
              : `Run ${fromYear} → ${toYear}`}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
