"use client";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  Calculator,
  CalendarCheck2,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { DataTable } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { OrgSearchInput } from "@/features/hr/shared/components/OrgSearchInput";
import {
  normalizeSearchTerm,
  ORG_SEARCH_DEBOUNCE_MS,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import { getErrorMessage, getErrorStatus } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { ORG_LOOKUP_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import { branchKeys, getAllBranches } from "@/features/hr/branches/branchesService";
import {
  departmentKeys,
  getAllDepartments,
} from "@/features/hr/departments/departmentsService";
import {
  approvePayrollPeriod,
  invalidatePayrollPeriodQueries,
  processPayrollPeriod,
  updatePayrollPeriodStatus,
} from "@/features/hr/payroll/payrollPeriodService";
import {
  usePayrollPeriodDetailQuery,
  usePayrollProcessingFailuresQuery,
  usePayrollProcessingStatusQuery,
  usePayrollReviewRecordsQuery,
  usePayrollReviewSummaryQuery,
} from "@/features/hr/payroll/hooks/usePayrollPeriodQueries";
import type {
  PayrollProcessingFailureItem,
  PayrollReviewRecordListItem,
} from "@/features/hr/payroll/payrollPeriodTypes";
import { PAYROLL_RECORD_STATUSES } from "@/schemas/payrollPeriod.schema";
import {
  formatMoneyString,
  formatPeriodStatusLabel,
  formatProcessingStatusLabel,
  periodStatusBadgeVariant,
  processingStatusBadgeVariant,
  recordStatusBadgeVariant,
} from "@/features/hr/payroll/utils/payrollFormatters";
import { PayrollRecordDetailModal } from "@/features/hr/payroll/components/PayrollRecordDetailModal";
import { AttendanceReadinessModal } from "@/features/hr/payroll/components/AttendanceReadinessModal";
import { EmployeePayrollPreviewModal } from "@/features/hr/payroll/components/EmployeePayrollPreviewModal";
import { PeriodPayslipsModal } from "@/features/hr/payroll/components/PeriodPayslipsModal";

export interface PayrollPeriodDetailModalProps {
  periodId: string | null;
  onClose: () => void;
  canViewPeriods: boolean;
  canEditPeriod: boolean;
  canApprovePeriod: boolean;
  canViewCalculations: boolean;
  canCreateCalculations: boolean;
  canViewPayslips: boolean;
  canCreatePayslips: boolean;
  canExportPayslips?: boolean;
}

type LifecycleConfirmMode = "approve" | "finalize" | "reopen" | null;

export function PayrollPeriodDetailModal({
  periodId,
  onClose,
  canViewPeriods,
  canEditPeriod,
  canApprovePeriod,
  canViewCalculations,
  canCreateCalculations,
  canViewPayslips,
  canCreatePayslips,
  canExportPayslips = false,
}: PayrollPeriodDetailModalProps) {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canViewDepartments = hasPermission(PERMISSIONS.DEPARTMENTS_VIEW);
  const canViewBranches = hasPermission(PERMISSIONS.BRANCHES_VIEW);
  const isOpen = Boolean(periodId);

  const [failurePage, setFailurePage] = React.useState(1);
  const [failureLimit, setFailureLimit] = React.useState(10);

  const [recordPage, setRecordPage] = React.useState(1);
  const [recordLimit, setRecordLimit] = React.useState(10);
  const [recordSearchInput, setRecordSearchInput] = React.useState("");
  const [debouncedRecordSearch] = useDebouncedValue(
    recordSearchInput,
    ORG_SEARCH_DEBOUNCE_MS,
    {
      normalize: normalizeSearchTerm,
      onSettledChange: () => setRecordPage(1),
    },
  );
  const [recordStatusFilter, setRecordStatusFilter] = React.useState<
    "ALL" | "CALCULATED" | "APPROVED" | "INVALIDATED"
  >("ALL");
  const [recordDepartmentId, setRecordDepartmentId] = React.useState("");
  const [recordBranchId, setRecordBranchId] = React.useState("");
  const [anomaliesOnly, setAnomaliesOnly] = React.useState(false);
  const [selectedRecordId, setSelectedRecordId] = React.useState<string | null>(
    null,
  );
  const [readinessOpen, setReadinessOpen] = React.useState(false);
  const [empPreviewOpen, setEmpPreviewOpen] = React.useState(false);
  const [payslipsOpen, setPayslipsOpen] = React.useState(false);

  const [confirmMode, setConfirmMode] =
    React.useState<LifecycleConfirmMode>(null);
  const [actionReason, setActionReason] = React.useState("");
  const [acknowledgeAnomalies, setAcknowledgeAnomalies] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setFailurePage(1);
    setRecordPage(1);
    setRecordSearchInput("");
    setRecordStatusFilter("ALL");
    setRecordDepartmentId("");
    setRecordBranchId("");
    setAnomaliesOnly(false);
    setSelectedRecordId(null);
    setReadinessOpen(false);
    setEmpPreviewOpen(false);
    setPayslipsOpen(false);
    setConfirmMode(null);
    setActionReason("");
    setAcknowledgeAnomalies(false);
    setActionError(null);
  }, [periodId, isOpen]);

  const {
    data: period,
    isLoading: loadingPeriod,
    isError: periodError,
    error: periodErrObj,
    refetch: refetchPeriod,
  } = usePayrollPeriodDetailQuery(periodId ?? "", isOpen);

  const processMutation = useMutation({
    mutationFn: () => processPayrollPeriod(periodId ?? "", {}),
    onSuccess: async (statusRes) => {
      await invalidatePayrollPeriodQueries(queryClient, periodId ?? undefined);
      setActionError(null);
      toast.success(
        `Processing finished for ${statusRes.periodCode}: ${statusRes.successfulEmployees}/${statusRes.totalEligibleEmployees} succeeded`,
      );
    },
    onError: (err) => {
      const status = getErrorStatus(err);
      if (status === 408) {
        void invalidatePayrollPeriodQueries(queryClient, periodId ?? undefined);
        const msg =
          "Payroll batch request timed out while processing may still be continuing on the server. Live status polling will update progress automatically.";
        setActionError(msg);
        toast.info("Processing continuing in background", { description: msg });
        return;
      }
      const msg = getErrorMessage(err, "Unable to process payroll period.");
      setActionError(msg);
      toast.error("Payroll processing failed", { description: msg });
    },
  });

  const {
    data: processingStatus,
    isLoading: loadingProcStatus,
    isError: procStatusError,
    error: procStatusErrObj,
    refetch: refetchProcStatus,
  } = usePayrollProcessingStatusQuery(
    periodId ?? "",
    isOpen && canViewCalculations,
    {
      isOpen,
      fallbackProcessingStatus: period?.processing.processingStatus ?? null,
      isProcessMutationPending: processMutation.isPending,
    },
  );

  const effectiveProcStatus =
    processingStatus?.processingStatus ?? period?.processing.processingStatus;
  const effectiveFailedCount =
    processingStatus?.failedEmployees ??
    period?.processing.failedEmployees ??
    0;

  const {
    data: failuresRes,
    isLoading: loadingFailures,
    isFetching: fetchingFailures,
    isError: failuresError,
    error: failuresErrObj,
    refetch: refetchFailures,
  } = usePayrollProcessingFailuresQuery(
    periodId ?? "",
    { page: failurePage, limit: failureLimit },
    isOpen && canViewCalculations && effectiveFailedCount > 0,
  );

  const showReviewSection =
    isOpen &&
    canViewCalculations &&
    Boolean(period) &&
    (period?.status !== "DRAFT" ||
      (processingStatus?.processedEmployees ?? 0) > 0);

  const {
    data: reviewSummary,
    isLoading: loadingReviewSummary,
    isError: reviewSummaryError,
    error: reviewSummaryErrObj,
    refetch: refetchReviewSummary,
  } = usePayrollReviewSummaryQuery(periodId ?? "", showReviewSection);

  const { data: depts = [] } = useQuery({
    queryKey: [...departmentKeys.lists(), "all"],
    queryFn: ({ signal }) => getAllDepartments(false, { signal }),
    enabled: showReviewSection && canViewDepartments,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });

  const { data: branches = [] } = useQuery({
    queryKey: [...branchKeys.lists(), "all"],
    queryFn: ({ signal }) => getAllBranches(false, { signal }),
    enabled: showReviewSection && canViewBranches,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });

  const reviewRecordParams = React.useMemo(
    () => ({
      page: recordPage,
      limit: recordLimit,
      ...(debouncedRecordSearch ? { search: debouncedRecordSearch } : {}),
      ...(recordDepartmentId ? { departmentId: recordDepartmentId } : {}),
      ...(recordBranchId ? { branchId: recordBranchId } : {}),
      ...(recordStatusFilter !== "ALL"
        ? { status: recordStatusFilter }
        : {}),
      ...(anomaliesOnly ? { hasAnomalies: true } : {}),
    }),
    [
      recordPage,
      recordLimit,
      debouncedRecordSearch,
      recordDepartmentId,
      recordBranchId,
      recordStatusFilter,
      anomaliesOnly,
    ],
  );

  const {
    data: reviewRecordsRes,
    isLoading: loadingRecords,
    isFetching: fetchingRecords,
    isError: recordsError,
    error: recordsErrObj,
    refetch: refetchRecords,
  } = usePayrollReviewRecordsQuery(
    periodId ?? "",
    reviewRecordParams,
    showReviewSection,
  );

  const statusMutation = useMutation({
    mutationFn: (payload: {
      status: "COMPLETED" | "FINALIZED" | "PROCESSING";
      reason?: string;
      acknowledgeAnomalies?: boolean;
    }) => updatePayrollPeriodStatus(periodId ?? "", payload),
    onSuccess: async (updated) => {
      await invalidatePayrollPeriodQueries(queryClient, periodId ?? undefined);
      setConfirmMode(null);
      setActionReason("");
      setAcknowledgeAnomalies(false);
      setActionError(null);
      toast.success(
        `Payroll period '${updated.periodCode}' moved to ${formatPeriodStatusLabel(
          updated.status,
        )}`,
      );
    },
    onError: (err) => {
      const msg = getErrorMessage(
        err,
        "Unable to update payroll period status.",
      );
      setActionError(msg);
    },
  });

  const approveMutation = useMutation({
    mutationFn: (payload: {
      reason?: string;
      acknowledgeAnomalies?: boolean;
    }) => approvePayrollPeriod(periodId ?? "", payload),
    onSuccess: async (res) => {
      await invalidatePayrollPeriodQueries(queryClient, periodId ?? undefined);
      setConfirmMode(null);
      setActionReason("");
      setAcknowledgeAnomalies(false);
      setActionError(null);
      toast.success(
        `Payroll period '${res.periodCode}' approved (${res.approvedRecordsCount} records)`,
      );
    },
    onError: (err) => {
      const msg = getErrorMessage(err, "Unable to approve payroll period.");
      setActionError(msg);
    },
  });

  const anyActionPending =
    processMutation.isPending ||
    statusMutation.isPending ||
    approveMutation.isPending;

  const isProcessingActive =
    effectiveProcStatus === "PROCESSING" || processMutation.isPending;

  // Respect backend capability flags; only infer initial DRAFT run if calculations.view isn't held.
  const canTriggerRunOrRetry =
    Boolean(period) &&
    canCreateCalculations &&
    !isProcessingActive &&
    period?.status !== "COMPLETED" &&
    period?.status !== "APPROVED" &&
    period?.status !== "FINALIZED" &&
    (processingStatus
      ? processingStatus.canRetry ||
        (period?.status === "DRAFT" &&
          processingStatus.processingStatus === "NOT_STARTED")
      : !canViewCalculations &&
        (period?.status === "DRAFT" || period?.status === "PROCESSING"));

  const canMarkCompleted =
    Boolean(period) &&
    period?.status === "PROCESSING" &&
    canEditPeriod &&
    Boolean(processingStatus?.canComplete) &&
    !anyActionPending;

  const canShowApproveButton =
    period?.status === "COMPLETED" && canApprovePeriod;

  const canFinalizePeriod =
    period?.status === "APPROVED" && canApprovePeriod && canEditPeriod;

  const canReopenCompleted =
    period?.status === "COMPLETED" && canEditPeriod && canCreateCalculations;

  const failureColumns = React.useMemo<
    ColumnDef<PayrollProcessingFailureItem>[]
  >(
    () => [
      {
        accessorKey: "employeeCode",
        header: "Employee",
        cell: ({ row }) => (
          <div>
            <span className="font-medium text-foreground block">
              {row.original.employeeName}
            </span>
            <span className="font-mono text-[10px] text-muted-foreground">
              {row.original.employeeCode}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "errorCode",
        header: "Error",
        cell: ({ row }) => (
          <div className="space-y-0.5 max-w-md">
            <Badge variant="destructive" className="text-[10px]">
              {row.original.errorCode}
            </Badge>
            <p className="text-[11px] text-foreground">
              {row.original.errorMessage}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "attemptNumber",
        header: "Attempts",
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.attemptNumber}</span>
        ),
      },
    ],
    [],
  );

  const reviewCurrency = reviewSummary?.currency ?? "INR";

  const recordColumns = React.useMemo<ColumnDef<PayrollReviewRecordListItem>[]>(
    () => [
      {
        accessorKey: "employeeCode",
        header: "Employee",
        cell: ({ row }) => (
          <div>
            <span className="font-medium text-foreground block">
              {row.original.employeeName}
            </span>
            <span className="font-mono text-[10px] text-muted-foreground">
              {row.original.employeeCode}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-1">
            <Badge variant={recordStatusBadgeVariant(row.original.status)}>
              {row.original.status}
            </Badge>
            {row.original.warnings.length > 0 && (
              <Badge variant="warning" className="text-[10px]">
                {row.original.warnings.length} alert(s)
              </Badge>
            )}
          </div>
        ),
      },
      {
        id: "attendance",
        header: "Payable / LOP",
        cell: ({ row }) => (
          <span className="text-xs font-mono">
            {row.original.payableDays}d / LOP {row.original.lopDays}d
          </span>
        ),
      },
      {
        accessorKey: "grossEarnings",
        header: () => <div className="text-right">Gross</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono">
            {formatMoneyString(row.original.grossEarnings, reviewCurrency)}
          </div>
        ),
      },
      {
        accessorKey: "netSalary",
        header: () => <div className="text-right">Net Pay</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
            {formatMoneyString(row.original.netSalary, reviewCurrency)}
          </div>
        ),
      },
      {
        id: "actions",
        header: () => <div className="text-right">Details</div>,
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs gap-1"
              onClick={() => setSelectedRecordId(row.original.id)}
            >
              <Eye className="h-3.5 w-3.5" />
              Inspect
            </Button>
          </div>
        ),
      },
    ],
    [reviewCurrency],
  );

  const handleConfirmLifecycleAction = () => {
    setActionError(null);
    if (confirmMode === "approve") {
      if (acknowledgeAnomalies && actionReason.trim().length < 5) {
        setActionError(
          "Provide a descriptive reason (at least 5 characters) when acknowledging anomalies.",
        );
        return;
      }
      approveMutation.mutate({
        ...(actionReason.trim() ? { reason: actionReason.trim() } : {}),
        ...(acknowledgeAnomalies ? { acknowledgeAnomalies: true } : {}),
      });
      return;
    }

    if (confirmMode === "finalize") {
      if (acknowledgeAnomalies && actionReason.trim().length < 5) {
        setActionError(
          "Provide a descriptive reason (at least 5 characters) when acknowledging anomalies.",
        );
        return;
      }
      statusMutation.mutate({
        status: "FINALIZED",
        ...(actionReason.trim() ? { reason: actionReason.trim() } : {}),
        ...(acknowledgeAnomalies ? { acknowledgeAnomalies: true } : {}),
      });
      return;
    }

    if (confirmMode === "reopen") {
      if (actionReason.trim().length < 5) {
        setActionError(
          "Provide an operational reason (at least 5 characters) before reopening a completed payroll period.",
        );
        return;
      }
      statusMutation.mutate({
        status: "PROCESSING",
        reason: actionReason.trim(),
      });
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={
          period
            ? `${period.periodName} (${period.periodCode})`
            : "Payroll Period Details"
        }
        description={
          period
            ? `${period.startDate} to ${period.endDate} • Payment ${period.paymentDate} • ${period.payrollFrequency}`
            : "Inspect payroll period status, run processing, review totals, and approve or finalize."
        }
        disableClose={anyActionPending}
        className="max-w-5xl p-0 shadow-lg"
        headerClassName="px-6 py-4"
        bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
      >
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-5 text-xs">
          {loadingPeriod ? (
            <div className="py-14 text-center text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin inline mr-2" />
              Loading payroll period details...
            </div>
          ) : periodError ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 flex items-center justify-between gap-3 text-destructive"
            >
              <span>
                {getErrorMessage(
                  periodErrObj,
                  "Unable to load payroll period.",
                )}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void refetchPeriod()}
              >
                Retry
              </Button>
            </div>
          ) : period ? (
            <>
              {/* Header badges & lifecycle bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={periodStatusBadgeVariant(period.status)}>
                    {period.status === "FINALIZED" && (
                      <Lock className="h-3 w-3 mr-1" />
                    )}
                    Status: {formatPeriodStatusLabel(period.status)}
                  </Badge>
                  <Badge
                    variant={processingStatusBadgeVariant(
                      effectiveProcStatus ?? "NOT_STARTED",
                    )}
                  >
                    {isProcessingActive && (
                      <Loader2 className="h-3 w-3 animate-spin mr-1" />
                    )}
                    Processing:{" "}
                    {formatProcessingStatusLabel(
                      effectiveProcStatus ?? "NOT_STARTED",
                    )}
                  </Badge>
                  <Badge variant="outline">
                    Cycle {String(period.month).padStart(2, "0")}/{period.year}
                  </Badge>
                  <Badge variant="outline">v{period.version}</Badge>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canViewPeriods && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={anyActionPending}
                      onClick={() => setReadinessOpen(true)}
                      className="gap-1.5 h-8 text-xs"
                    >
                      <CalendarCheck2 className="h-3.5 w-3.5" />
                      Attendance Readiness
                    </Button>
                  )}

                  {canViewCalculations && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={anyActionPending}
                      onClick={() => setEmpPreviewOpen(true)}
                      className="gap-1.5 h-8 text-xs"
                    >
                      <Calculator className="h-3.5 w-3.5" />
                      Employee Preview
                    </Button>
                  )}

                  {period.status === "FINALIZED" &&
                    (canViewPayslips || canCreatePayslips) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={anyActionPending}
                        onClick={() => setPayslipsOpen(true)}
                        className="gap-1.5 h-8 text-xs"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5" />
                        Manage Payslips
                      </Button>
                    )}

                  {canTriggerRunOrRetry && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={anyActionPending}
                      onClick={() => processMutation.mutate()}
                      className="gap-1.5 h-8 text-xs"
                    >
                      {processMutation.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : effectiveFailedCount > 0 ||
                        period.status === "PROCESSING" ? (
                        <RotateCcw className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      {processMutation.isPending
                        ? "Processing..."
                        : processingStatus?.canRetry &&
                            period.processing.processingAttempts > 0
                          ? "Retry Processing"
                          : "Run Payroll"}
                    </Button>
                  )}

                  {canMarkCompleted && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={anyActionPending}
                      onClick={() =>
                        statusMutation.mutate({
                          status: "COMPLETED",
                          reason: "Payroll processing completed cleanly.",
                        })
                      }
                      className="gap-1.5 h-8 text-xs"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark Completed
                    </Button>
                  )}

                  {canShowApproveButton && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        anyActionPending ||
                        (Boolean(reviewSummary) &&
                          !reviewSummary?.approvalEligibility.canApprove)
                      }
                      onClick={() => {
                        setActionError(null);
                        setActionReason("");
                        setAcknowledgeAnomalies(false);
                        setConfirmMode("approve");
                      }}
                      className="gap-1.5 h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Approve Payroll
                    </Button>
                  )}

                  {canFinalizePeriod && (
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={anyActionPending}
                      onClick={() => {
                        setActionError(null);
                        setActionReason("");
                        setAcknowledgeAnomalies(false);
                        setConfirmMode("finalize");
                      }}
                      className="gap-1.5 h-8 text-xs"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      Finalize &amp; Lock
                    </Button>
                  )}

                  {canReopenCompleted && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={anyActionPending}
                      onClick={() => {
                        setActionError(null);
                        setActionReason("");
                        setConfirmMode("reopen");
                      }}
                      className="gap-1.5 h-8 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reopen for Recalculation
                    </Button>
                  )}
                </div>
              </div>

              {actionError && !confirmMode && (
                <div
                  role="alert"
                  className="rounded-md border border-destructive/40 bg-destructive/5 px-3.5 py-2.5 flex items-start gap-2 text-destructive"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{actionError}</span>
                </div>
              )}

              {/* Confirmation Panel for Approve / Finalize / Reopen */}
              {confirmMode && (
                <div
                  role="region"
                  aria-label="Payroll lifecycle confirmation"
                  className="rounded-lg border border-border bg-muted/30 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-foreground">
                        {confirmMode === "approve"
                          ? "Confirm Payroll Period Approval"
                          : confirmMode === "finalize"
                            ? "Confirm Permanent Payroll Finalization"
                            : "Confirm Reopen Completed Period"}
                      </h4>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {confirmMode === "approve"
                          ? "Atomically transitions eligible CALCULATED records to APPROVED and locks period totals before finalization."
                          : confirmMode === "finalize"
                            ? "FINALIZED is permanent and irreversible. Payroll records are locked and payslips become immutable."
                            : "Moves this COMPLETED period back to PROCESSING so modified employee salaries or attendance can be recalculated."}
                      </p>
                    </div>
                  </div>

                  {confirmMode === "approve" &&
                    reviewSummary?.approvalEligibility
                      .requiresAnomalyAcknowledgment && (
                      <label className="flex items-start gap-2 rounded border border-amber-500/40 bg-amber-500/10 p-2.5 text-amber-900 dark:text-amber-300 cursor-pointer">
                        <input
                          type="checkbox"
                          className="mt-0.5 h-4 w-4"
                          checked={acknowledgeAnomalies}
                          onChange={(e) =>
                            setAcknowledgeAnomalies(e.target.checked)
                          }
                        />
                        <span>
                          Acknowledge{" "}
                          <strong>
                            {reviewSummary.readiness.reviewableAnomalyCount}
                          </strong>{" "}
                          reviewable anomaly employee(s) (
                          {reviewSummary.readiness.reviewableWarningCodes.join(
                            ", ",
                          )}
                          ). Requires an explanatory reason below.
                        </span>
                      </label>
                    )}

                  {confirmMode === "finalize" &&
                    reviewSummary?.readiness.reviewableAnomalyCount ? (
                    <label className="flex items-start gap-2 rounded border border-amber-500/40 bg-amber-500/10 p-2.5 text-amber-900 dark:text-amber-300 cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4"
                        checked={acknowledgeAnomalies}
                        onChange={(e) =>
                          setAcknowledgeAnomalies(e.target.checked)
                        }
                      />
                      <span>
                        Acknowledge remaining non-blocking anomalies (
                        {reviewSummary.readiness.reviewableWarningCodes.join(
                          ", ",
                        )}
                        ) with justification reason below.
                      </span>
                    </label>
                  ) : null}

                  <Textarea
                    label={
                      confirmMode === "reopen" || acknowledgeAnomalies
                        ? "Reason (Required, min 5 characters)"
                        : "Approval / Transition Note"
                    }
                    optional={confirmMode !== "reopen" && !acknowledgeAnomalies}
                    rows={2}
                    placeholder="Enter operational reason or approval note..."
                    value={actionReason}
                    onChange={(e) => setActionReason(e.target.value)}
                  />

                  {actionError && (
                    <p className="text-xs text-destructive" role="alert">
                      {actionError}
                    </p>
                  )}

                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={anyActionPending}
                      onClick={() => {
                        setConfirmMode(null);
                        setActionError(null);
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        confirmMode === "finalize" ? "destructive" : "default"
                      }
                      disabled={anyActionPending}
                      onClick={handleConfirmLifecycleAction}
                      className="gap-1.5"
                    >
                      {(statusMutation.isPending || approveMutation.isPending) && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      {confirmMode === "approve"
                        ? "Confirm Approve"
                        : confirmMode === "finalize"
                          ? "Confirm Finalize & Lock"
                          : "Confirm Reopen"}
                    </Button>
                  </div>
                </div>
              )}

              {/* Period Metadata + Approval Summary */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-lg border border-border p-3.5 space-y-2">
                  <h3 className="font-semibold text-foreground">
                    Period Schedule &amp; Notes
                  </h3>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <span className="text-muted-foreground block">
                        Start Date
                      </span>
                      <strong className="font-mono">{period.startDate}</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">
                        End Date
                      </span>
                      <strong className="font-mono">{period.endDate}</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">
                        Payment Date
                      </span>
                      <strong className="font-mono">{period.paymentDate}</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">
                        Frequency
                      </span>
                      <strong>{period.payrollFrequency}</strong>
                    </div>
                  </div>
                  {period.notes && (
                    <p className="text-[11px] text-muted-foreground pt-1 border-t border-border/60">
                      {period.notes}
                    </p>
                  )}
                </div>

                {/* Live Processing Progress */}
                <div className="rounded-lg border border-border p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-foreground">
                      Processing Progress
                    </h3>
                    {canViewCalculations && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2 text-[11px] gap-1"
                        onClick={() => void refetchProcStatus()}
                        disabled={loadingProcStatus}
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${
                            isProcessingActive ? "animate-spin" : ""
                          }`}
                        />
                        Sync
                      </Button>
                    )}
                  </div>

                  {procStatusError && canViewCalculations ? (
                    <p className="text-[11px] text-destructive">
                      {getErrorMessage(
                        procStatusErrObj,
                        "Unable to load live processing status.",
                      )}
                    </p>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-[11px]">
                      <div>
                        <span className="text-muted-foreground block">
                          Eligible
                        </span>
                        <strong className="font-mono">
                          {processingStatus?.totalEligibleEmployees ??
                            period.processing.totalEligibleEmployees}
                        </strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">
                          Succeeded
                        </span>
                        <strong className="font-mono text-emerald-600">
                          {processingStatus?.successfulEmployees ??
                            period.processing.successfulEmployees}
                        </strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">
                          Failed
                        </span>
                        <strong className="font-mono text-rose-600">
                          {effectiveFailedCount}
                        </strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">
                          Remaining
                        </span>
                        <strong className="font-mono">
                          {processingStatus?.remainingEmployees ?? 0}
                        </strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">
                          Stale
                        </span>
                        <strong className="font-mono">
                          {processingStatus?.staleEmployees ?? 0}
                        </strong>
                      </div>
                    </div>
                  )}

                  {(processingStatus?.lastErrorSummary ||
                    period.processing.lastErrorSummary) && (
                    <div className="rounded border border-destructive/30 bg-destructive/5 px-2.5 py-1.5 text-[11px] text-destructive">
                      {processingStatus?.lastErrorSummary ??
                        period.processing.lastErrorSummary}
                    </div>
                  )}
                </div>
              </div>

              {/* Approval Summary */}
              {period.approval?.approvedAt && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold text-foreground">
                      Approval Summary
                    </h3>
                    <span className="text-[11px] text-muted-foreground">
                      Approved at{" "}
                      {new Date(period.approval.approvedAt).toLocaleString()} •{" "}
                      {period.approval.approvedRecordsCount} record(s)
                    </span>
                  </div>
                  {period.approval.reason && (
                    <p className="text-[11px] text-muted-foreground">
                      Note: {period.approval.reason}
                    </p>
                  )}
                </div>
              )}

              {/* Processing Failures List */}
              {canViewCalculations && effectiveFailedCount > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-rose-600 flex items-center gap-1.5">
                      <AlertTriangle className="h-4 w-4" />
                      Unresolved Employee Failures ({effectiveFailedCount})
                    </h3>
                    <span className="text-[11px] text-muted-foreground">
                      Fix employee salary/attendance issues, then click Retry Processing.
                    </span>
                  </div>
                  {failuresError ? (
                    <div
                      role="alert"
                      className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center justify-between gap-2 text-xs text-destructive"
                    >
                      <span>
                        {getErrorMessage(
                          failuresErrObj,
                          "Unable to load processing failures.",
                        )}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs shrink-0"
                        onClick={() => void refetchFailures()}
                      >
                        Retry
                      </Button>
                    </div>
                  ) : (
                    <DataTable
                      columns={failureColumns}
                      data={failuresRes?.data ?? []}
                      isLoading={loadingFailures}
                      isUpdating={fetchingFailures && !loadingFailures}
                      totalCount={failuresRes?.meta.total ?? 0}
                      pageIndex={failurePage - 1}
                      pageSize={failureLimit}
                      onPageChange={(nextIdx) => setFailurePage(nextIdx + 1)}
                      onPageSizeChange={(nextSize) => {
                        setFailureLimit(nextSize);
                        setFailurePage(1);
                      }}
                      getRowId={(row) => `${row.employeeId}-${row.attemptNumber}`}
                      emptyMessage="No unresolved processing failures."
                      skeletonRows={3}
                    />
                  )}
                </div>
              )}

              {/* Review Totals, Attention Issues & Employee Records */}
              {showReviewSection && (
                <div className="space-y-3 pt-2 border-t border-border">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-foreground">
                      Payroll Review &amp; Employee Records
                    </h3>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs gap-1"
                      onClick={() => void refetchReviewSummary()}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Refresh Review
                    </Button>
                  </div>

                  {loadingReviewSummary ? (
                    <div className="py-6 text-center text-muted-foreground">
                      Loading review summary...
                    </div>
                  ) : reviewSummaryError ? (
                    <p className="text-destructive">
                      {getErrorMessage(
                        reviewSummaryErrObj,
                        "Unable to load payroll review summary.",
                      )}
                    </p>
                  ) : reviewSummary ? (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        <div className="p-2.5 rounded-lg border border-border bg-muted/20">
                          <span className="text-[10px] text-muted-foreground block">
                            Total Gross Earnings
                          </span>
                          <strong className="text-sm font-mono">
                            {formatMoneyString(
                              reviewSummary.totalGrossEarnings,
                              reviewSummary.currency,
                            )}
                          </strong>
                        </div>
                        <div className="p-2.5 rounded-lg border border-border bg-muted/20">
                          <span className="text-[10px] text-muted-foreground block">
                            Total Deductions
                          </span>
                          <strong className="text-sm font-mono text-rose-600">
                            {formatMoneyString(
                              reviewSummary.totalEmployeeDeductions,
                              reviewSummary.currency,
                            )}
                          </strong>
                        </div>
                        <div className="p-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10">
                          <span className="text-[10px] text-muted-foreground block">
                            Total Net Salary
                          </span>
                          <strong className="text-sm font-mono text-emerald-700 dark:text-emerald-400">
                            {formatMoneyString(
                              reviewSummary.totalNetSalary,
                              reviewSummary.currency,
                            )}
                          </strong>
                        </div>
                        <div className="p-2.5 rounded-lg border border-border bg-muted/20">
                          <span className="text-[10px] text-muted-foreground block">
                            Employer Contrib.
                          </span>
                          <strong className="text-sm font-mono">
                            {formatMoneyString(
                              reviewSummary.totalEmployerContributions,
                              reviewSummary.currency,
                            )}
                          </strong>
                        </div>
                        <div className="p-2.5 rounded-lg border border-border bg-muted/20">
                          <span className="text-[10px] text-muted-foreground block">
                            Total Employer Cost
                          </span>
                          <strong className="text-sm font-mono text-indigo-600">
                            {formatMoneyString(
                              reviewSummary.totalEmployerCost,
                              reviewSummary.currency,
                            )}
                          </strong>
                        </div>
                      </div>

                      {reviewSummary.approvalEligibility.blockingReasons.length >
                        0 && (
                        <div
                          role="alert"
                          className="rounded-md border border-destructive/40 bg-destructive/5 p-3 space-y-1 text-destructive"
                        >
                          <p className="font-semibold">
                            Approval Blocked by Backend Safeguards
                          </p>
                          <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                            {reviewSummary.approvalEligibility.blockingReasons.map(
                              (reason, i) => (
                                <li key={`${reason}-${i}`}>{reason}</li>
                              ),
                            )}
                          </ul>
                        </div>
                      )}

                      {reviewSummary.employeesRequiringAttention.length > 0 && (
                        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 space-y-1.5">
                          <p className="font-semibold text-amber-900 dark:text-amber-300">
                            Employees Requiring Attention (
                            {reviewSummary.employeesRequiringAttention.length})
                          </p>
                          <div className="space-y-1 max-h-36 overflow-y-auto">
                            {reviewSummary.employeesRequiringAttention.map(
                              (att, idx) => (
                                <div
                                  key={`${att.employeeCode}-${att.issueType}-${idx}`}
                                  className="flex flex-wrap items-center justify-between gap-2 text-[11px] border-b border-amber-500/20 pb-1 last:border-b-0"
                                >
                                  <span>
                                    <strong className="font-mono">
                                      {att.employeeCode}
                                    </strong>{" "}
                                    {att.employeeName ? `(${att.employeeName})` : ""}{" "}
                                    — {att.message}
                                  </span>
                                  <Badge
                                    variant={
                                      att.severity === "BLOCKING"
                                        ? "destructive"
                                        : "warning"
                                    }
                                    className="text-[10px]"
                                  >
                                    {att.severity}
                                  </Badge>
                                </div>
                              ),
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  ) : null}

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-4">
                      <OrgSearchInput
                        value={recordSearchInput}
                        onChange={setRecordSearchInput}
                        onClear={() => {
                          setRecordSearchInput("");
                          setRecordPage(1);
                        }}
                        ariaLabel="Search employee payroll records"
                        placeholder="Search employee code or name..."
                      />
                    </div>
                    {canViewDepartments && (
                      <div className="sm:col-span-2">
                        <Select
                          aria-label="Filter payroll records by department"
                          value={recordDepartmentId}
                          onChange={(e) => {
                            setRecordDepartmentId(e.target.value);
                            setRecordPage(1);
                          }}
                          options={[
                            { value: "", label: "All depts" },
                            ...depts.map((d) => ({
                              value: d.id,
                              label: `${d.name}${d.isActive === false ? " (Inactive)" : ""}`,
                            })),
                          ]}
                        />
                      </div>
                    )}
                    {canViewBranches && (
                      <div className="sm:col-span-2">
                        <Select
                          aria-label="Filter payroll records by branch"
                          value={recordBranchId}
                          onChange={(e) => {
                            setRecordBranchId(e.target.value);
                            setRecordPage(1);
                          }}
                          options={[
                            { value: "", label: "All branches" },
                            ...branches.map((b) => ({
                              value: b.id,
                              label: `${b.name}${b.isActive === false ? " (Inactive)" : ""}`,
                            })),
                          ]}
                        />
                      </div>
                    )}
                    <div className="sm:col-span-2">
                      <Select
                        aria-label="Filter payroll records by status"
                        value={recordStatusFilter}
                        onChange={(e) => {
                          setRecordStatusFilter(
                            e.target.value as typeof recordStatusFilter,
                          );
                          setRecordPage(1);
                        }}
                        options={[
                          { value: "ALL", label: "All statuses" },
                          ...PAYROLL_RECORD_STATUSES.map((s) => ({
                            value: s,
                            label: s,
                          })),
                        ]}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-input"
                          checked={anomaliesOnly}
                          onChange={(e) => {
                            setAnomaliesOnly(e.target.checked);
                            setRecordPage(1);
                          }}
                        />
                        <span>Anomalies</span>
                      </label>
                    </div>
                  </div>

                  {recordsError ? (
                    <div
                      role="alert"
                      className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center justify-between gap-2 text-xs text-destructive"
                    >
                      <span>
                        {getErrorMessage(
                          recordsErrObj,
                          "Unable to load employee payroll records.",
                        )}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs shrink-0"
                        onClick={() => void refetchRecords()}
                      >
                        Retry
                      </Button>
                    </div>
                  ) : (
                    <DataTable
                      columns={recordColumns}
                      data={reviewRecordsRes?.data ?? []}
                      isLoading={loadingRecords}
                      isUpdating={fetchingRecords && !loadingRecords}
                      totalCount={reviewRecordsRes?.meta.total ?? 0}
                      pageIndex={recordPage - 1}
                      pageSize={recordLimit}
                      onPageChange={(nextIdx) => setRecordPage(nextIdx + 1)}
                      onPageSizeChange={(nextSize) => {
                        setRecordLimit(nextSize);
                        setRecordPage(1);
                      }}
                      getRowId={(row) => row.id}
                      emptyMessage="No calculated employee payroll records match the current filters."
                      skeletonRows={5}
                    />
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>

        <div className="shrink-0 flex justify-end px-6 py-3.5 border-t border-border bg-muted/20">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={anyActionPending}
            onClick={onClose}
          >
            Close
          </Button>
        </div>
      </Modal>

      <PayrollRecordDetailModal
        periodId={periodId}
        recordId={selectedRecordId}
        onClose={() => setSelectedRecordId(null)}
      />

      <AttendanceReadinessModal
        isOpen={readinessOpen}
        period={period ?? null}
        onClose={() => setReadinessOpen(false)}
      />

      <EmployeePayrollPreviewModal
        isOpen={empPreviewOpen}
        period={period ?? null}
        onClose={() => setEmpPreviewOpen(false)}
        canCreateCalculations={canCreateCalculations}
      />

      <PeriodPayslipsModal
        isOpen={payslipsOpen}
        period={period ?? null}
        periodCurrency={reviewSummary?.currency}
        onClose={() => setPayslipsOpen(false)}
        canViewPayslips={canViewPayslips}
        canCreatePayslips={canCreatePayslips}
        canExportPayslips={canExportPayslips}
        canViewCalculations={canViewCalculations}
      />
    </>
  );
}
