"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertCircle,
  BadgeCheck,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  FileText,
  Landmark,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  UserCheck,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import {
  approveEmployeeOnboarding,
  employeeKeys,
  getEmployeeById,
  getEmployeeDocumentDownloadUrl,
  getEmployeeOnboardingDetails,
  invalidateEmployeeDetailAndDirectory,
  invalidateOnboardingQueries,
  inviteEmployee,
  rejectEmployeeOnboarding,
  resendEmployeeInvite,
} from "@/features/hr/employees/employeesService";
import {
  formatDocumentCategoryLabel,
  formatEmploymentStatusLabel,
  mapOnboardingApprovalError,
  mapOnboardingInviteError,
  mapOnboardingRejectError,
  resolveOnboardingReviewGuidance,
} from "@/features/hr/employees/onboardingReviewHelpers";
import type { Employee } from "@/features/hr/employees/types";
import {
  ApproveOnboardingSchema,
  RejectOnboardingSchema,
} from "@/schemas/employee.schema";
import { getErrorMessage } from "@/lib/error/apiError";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB"];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(1)} ${units[idx]}`;
}

export interface OnboardingReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  employee: Employee | null;
  deptMap?: Record<string, string>;
  desigMap?: Record<string, string>;
  branchMap?: Record<string, string>;
  onActionSuccess?: (updatedEmployee: Employee) => void;
}

export function OnboardingReviewModal({
  isOpen,
  onClose,
  employee,
  deptMap = {},
  desigMap = {},
  branchMap = {},
  onActionSuccess,
}: OnboardingReviewModalProps) {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canApproveOrReject = hasPermission(PERMISSIONS.ONBOARDING_APPROVE);
  const canInviteEmployee = hasPermission(PERMISSIONS.EMPLOYEES_ASSIGN);
  const canViewEmployee = hasPermission(PERMISSIONS.EMPLOYEES_VIEW);

  const employeeId = employee?.id || "";

  const {
    data: details,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: employeeKeys.onboardingDetail(employeeId),
    queryFn: ({ signal }) => getEmployeeOnboardingDetails(employeeId, { signal }),
    enabled: isOpen && Boolean(employeeId),
    staleTime: 0,
    refetchOnWindowFocus: true,
    retry: false,
  });

  const { data: liveEmployee, refetch: refetchEmployee } = useQuery({
    queryKey: employeeKeys.detail(employeeId),
    queryFn: ({ signal }) => getEmployeeById(employeeId, { signal }),
    enabled: isOpen && Boolean(employeeId) && canViewEmployee,
    staleTime: 0,
    refetchOnWindowFocus: true,
    retry: false,
  });

  const [rejectMode, setRejectMode] = React.useState(false);
  const [targetStatus, setTargetStatus] = React.useState<
    "" | "active" | "probation"
  >("");
  const [approveRemarks, setApproveRemarks] = React.useState("");
  const [approveError, setApproveError] = React.useState<string | null>(null);
  const [rejectReason, setRejectReason] = React.useState("");
  const [rejectError, setRejectError] = React.useState<string | null>(null);
  const [downloadingDocId, setDownloadingDocId] = React.useState<string | null>(
    null,
  );

  React.useEffect(() => {
    if (!isOpen) return;
    setRejectMode(false);
    setTargetStatus("");
    setApproveRemarks("");
    setApproveError(null);
    setRejectReason("");
    setRejectError(null);
  }, [isOpen, employeeId]);

  const refreshReviewState = React.useCallback(async () => {
    if (!employeeId) return;
    await Promise.all([
      invalidateOnboardingQueries(queryClient, employeeId),
      invalidateEmployeeDetailAndDirectory(queryClient, employeeId),
    ]);
    await Promise.all([
      refetch(),
      ...(canViewEmployee ? [refetchEmployee()] : []),
    ]);
  }, [queryClient, employeeId, refetch, canViewEmployee, refetchEmployee]);

  const approveMutation = useMutation({
    mutationFn: (payload: {
      employmentStatus: "active" | "probation";
      remarks?: string;
    }) => approveEmployeeOnboarding(employeeId, payload),
    onSuccess: async (updated) => {
      queryClient.setQueryData(employeeKeys.detail(updated.id), updated);
      toast.success("Employee Onboarding Approved", {
        description: `${updated.firstName} ${updated.lastName} is now ${formatEmploymentStatusLabel(updated.employmentStatus)}.`,
      });
      await Promise.all([
        invalidateOnboardingQueries(queryClient, employeeId),
        invalidateEmployeeDetailAndDirectory(queryClient, employeeId),
      ]);
      onActionSuccess?.(updated);
      onClose();
    },
    onError: async (err: unknown) => {
      const mapped = mapOnboardingApprovalError(err);
      setApproveError(mapped.message);
      toast.error(mapped.title, {
        description: mapped.message,
      });
      if (mapped.shouldRefresh) {
        await refreshReviewState();
      }
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (payload: { reason: string }) =>
      rejectEmployeeOnboarding(employeeId, payload),
    onSuccess: async (updated) => {
      queryClient.setQueryData(employeeKeys.detail(updated.id), updated);
      toast.success("Changes Requested", {
        description:
          "Rejection feedback has been recorded. The employee must update and resubmit before approval.",
      });
      setRejectMode(false);
      setRejectReason("");
      setRejectError(null);
      setApproveError(null);
      await refreshReviewState();
      onActionSuccess?.(updated);
    },
    onError: async (err: unknown) => {
      const mapped = mapOnboardingRejectError(err);
      setRejectError(mapped.message);
      toast.error(mapped.title, {
        description: mapped.message,
      });
      if (mapped.shouldRefresh) {
        await refreshReviewState();
      }
    },
  });

  const inviteMutation = useMutation({
    mutationFn: (mode: "send" | "resend") =>
      mode === "resend"
        ? resendEmployeeInvite(employeeId)
        : inviteEmployee(employeeId),
    onSuccess: async (res) => {
      if (res.emailSent) {
        toast.success("Invitation Sent", {
          description: `Onboarding invitation sent to ${res.email}.`,
        });
      } else {
        toast.warning("Invitation Created", {
          description:
            "Invitation link created, but email delivery failed. You can try resending.",
        });
      }
      setApproveError(null);
      await refreshReviewState();
    },
    onError: async (err: unknown) => {
      const mapped = mapOnboardingInviteError(err);
      toast.error(mapped.title, {
        description: mapped.message,
      });
      if (mapped.shouldRefresh) {
        await refreshReviewState();
      }
    },
  });

  const effectiveEmploymentStatus =
    liveEmployee?.employmentStatus ?? employee?.employmentStatus;

  const guidance = React.useMemo(
    () =>
      details
        ? resolveOnboardingReviewGuidance(details, effectiveEmploymentStatus)
        : null,
    [details, effectiveEmploymentStatus],
  );

  React.useEffect(() => {
    if (guidance && !guidance.canReject && rejectMode) {
      setRejectMode(false);
    }
  }, [guidance, rejectMode]);

  const isBusy =
    approveMutation.isPending ||
    rejectMutation.isPending ||
    inviteMutation.isPending;

  const handleConfirmApprove = (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy || !guidance?.canApprove || !canApproveOrReject) return;

    const parsed = ApproveOnboardingSchema.safeParse({
      employmentStatus: targetStatus,
      remarks: approveRemarks,
    });
    if (!parsed.success) {
      setApproveError(
        parsed.error.issues[0]?.message ||
          "Please select Probation or Active status before confirming approval.",
      );
      return;
    }
    setApproveError(null);
    approveMutation.mutate(parsed.data);
  };

  const handleConfirmReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy || !guidance?.canReject || !canApproveOrReject) return;

    const parsed = RejectOnboardingSchema.safeParse({ reason: rejectReason });
    if (!parsed.success) {
      setRejectError(
        parsed.error.issues[0]?.message ||
          "Please provide a clear reason for rejecting this submission.",
      );
      return;
    }
    setRejectError(null);
    rejectMutation.mutate(parsed.data);
  };

  const handleDownload = async (documentId: string) => {
    if (!employeeId) return;
    setDownloadingDocId(documentId);
    try {
      const url = await getEmployeeDocumentDownloadUrl(employeeId, documentId);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err: unknown) {
      toast.error("Download Unavailable", {
        description: getErrorMessage(
          err,
          "Unable to download this document right now.",
        ),
      });
    } finally {
      setDownloadingDocId(null);
    }
  };

  const displayFirstName = details?.firstName ?? employee?.firstName ?? "";
  const displayLastName = details?.lastName ?? employee?.lastName ?? "";
  const displayCode = details?.employeeCode ?? employee?.employeeCode ?? "";
  const displayEmail = details?.workEmail ?? employee?.workEmail ?? "";

  const isApprovalDisabled =
    !guidance?.canApprove || !canApproveOrReject || isBusy;

  const checklistItems = details
    ? [
        {
          label: "Account Activation",
          ok: details.onboardingChecklist.accountActivated,
          optional: false,
        },
        {
          label: "Profile Details",
          ok: details.onboardingChecklist.profileCompleted,
          optional: false,
        },
        {
          label: "Bank Details",
          ok: details.onboardingChecklist.bankDetailsSubmitted,
          optional: true,
        },
        {
          label: "ID Proof Document",
          ok: details.onboardingChecklist.documentsSubmitted,
          optional: false,
        },
      ]
    : [];
  const requiredChecklistItems = checklistItems.filter(
    (item) => !item.optional,
  );
  const completedRequiredCount = requiredChecklistItems.filter(
    (item) => item.ok,
  ).length;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      disableClose={isBusy}
      title={
        displayCode
          ? `${displayFirstName} ${displayLastName}`.trim() +
            ` (${displayCode})`
          : "Onboarding Review"
      }
      description={displayEmail}
      className="max-w-3xl"
    >
      {isLoading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          <span>Loading onboarding details…</span>
        </div>
      ) : isError || !details || !guidance ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-xs text-destructive space-y-3">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Unable to load onboarding details</span>
          </div>
          <p>
            {getErrorMessage(
              error,
              "We couldn't load this employee's onboarding details. Please retry.",
            )}
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void refreshReviewState()}
            className="gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      ) : (
        <div className="space-y-5 text-xs">
          {/* Top Employee & Status Overview */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/40 px-3.5 py-2.5">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground">Onboarding Status:</span>
                <Badge variant={guidance.statusBadgeVariant}>
                  {guidance.statusLabel}
                </Badge>
              </div>
              {effectiveEmploymentStatus && (
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground">Employment:</span>
                  <Badge variant="outline">
                    {formatEmploymentStatusLabel(effectiveEmploymentStatus)}
                  </Badge>
                </div>
              )}
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isFetching || isBusy}
              onClick={() => void refreshReviewState()}
              className="h-7 px-2 text-[11px] gap-1 text-muted-foreground hover:text-foreground"
            >
              <RefreshCw
                className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
          </div>

          {/* Checklist Progress (4-Step Summary) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-semibold text-foreground flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Onboarding Progress
              </h4>
              <span className="text-[11px] text-muted-foreground font-medium">
                {completedRequiredCount} of {requiredChecklistItems.length} required steps completed
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {checklistItems.map((item) => (
                <div
                  key={item.label}
                  className={`px-3 py-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                    item.ok
                      ? "border-emerald-500/30 bg-emerald-500/5"
                      : "border-border bg-muted/20"
                  }`}
                >
                  <div>
                    <div className="font-medium text-foreground">
                      {item.label}
                    </div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        item.ok
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-muted-foreground"
                      }`}
                    >
                      {item.ok
                        ? "Completed"
                        : item.optional
                          ? "Optional (Not provided)"
                          : "Pending"}
                    </div>
                  </div>
                  {item.ok ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Circle className="h-4 w-4 text-muted-foreground shrink-0" />
                  )}
                </div>
              ))}
            </div>
            {guidance.pendingItems.length > 0 && (
              <p className="text-[11px] text-muted-foreground">
                <span className="font-medium text-foreground">
                  Still pending:
                </span>{" "}
                {guidance.pendingItems.join(", ")}
              </p>
            )}
          </div>

          {/* Prior Verification / Resubmission History (only when resolved or already approved) */}
          {details.onboardingChecklist.verifiedAt && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5 space-y-1">
              <div className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <BadgeCheck className="h-4 w-4 shrink-0" />
                <span>
                  Verified &amp; Approved on{" "}
                  {new Date(
                    details.onboardingChecklist.verifiedAt,
                  ).toLocaleString()}
                </span>
              </div>
              {details.onboardingChecklist.remarks && (
                <p className="text-foreground">
                  Remarks: {details.onboardingChecklist.remarks}
                </p>
              )}
            </div>
          )}

          {details.onboardingChecklist.rejectedAt &&
            !guidance.hasUnresolvedRejection && (
              <div className="rounded-lg bg-muted/40 p-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-muted-foreground">
                  Previously rejected on{" "}
                  {new Date(
                    details.onboardingChecklist.rejectedAt,
                  ).toLocaleDateString()}
                  {details.onboardingChecklist.rejectionReason
                    ? ` — "${details.onboardingChecklist.rejectionReason}"`
                    : ""}
                </span>
                {details.onboardingChecklist.resubmittedAt && (
                  <Badge variant="info" className="text-[10px]">
                    Resubmitted{" "}
                    {new Date(
                      details.onboardingChecklist.resubmittedAt,
                    ).toLocaleDateString()}
                  </Badge>
                )}
              </div>
            )}

          {/* Profile & Emergency Contact */}
          <div className="rounded-lg border border-border p-3.5 space-y-3">
            <h4 className="font-semibold text-foreground flex items-center gap-1.5">
              <UserCheck className="h-4 w-4 text-primary" />
              Submitted Profile &amp; Emergency Contact
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <span className="text-muted-foreground block">Department</span>
                <strong className="text-foreground">
                  {deptMap[details.profile.departmentId] ||
                    details.profile.departmentId ||
                    "—"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Designation</span>
                <strong className="text-foreground">
                  {desigMap[details.profile.designationId] ||
                    details.profile.designationId ||
                    "—"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Branch</span>
                <strong className="text-foreground">
                  {branchMap[details.profile.branchId] ||
                    details.profile.branchId ||
                    "—"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">
                  Date of Birth
                </span>
                <strong className="text-foreground">
                  {details.profile.dateOfBirth
                    ? new Date(details.profile.dateOfBirth).toLocaleDateString()
                    : "Not provided"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Gender</span>
                <strong className="capitalize text-foreground">
                  {details.profile.gender || "Not provided"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Phone</span>
                <strong className="text-foreground">
                  {details.profile.phoneNumber || "Not provided"}
                </strong>
              </div>
              <div className="col-span-2 sm:col-span-3">
                <span className="text-muted-foreground block">
                  Residential Address
                </span>
                <strong className="text-foreground">
                  {details.profile.address || "Not provided"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">
                  Emergency Contact
                </span>
                <strong className="text-foreground">
                  {details.profile.emergencyContact
                    ? `${details.profile.emergencyContact.name} (${details.profile.emergencyContact.relationship}) · ${details.profile.emergencyContact.phoneNumber}`
                    : "Not provided"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Skills</span>
                <strong className="text-foreground">
                  {(details.profile.skills || []).length > 0
                    ? details.profile.skills!.join(", ")
                    : "—"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">
                  Certifications
                </span>
                <strong className="text-foreground">
                  {(details.profile.certifications || []).length > 0
                    ? details.profile.certifications!.join(", ")
                    : "—"}
                </strong>
              </div>
            </div>
          </div>

          {/* Masked Bank Details */}
          <div className="rounded-lg border border-border p-3.5 space-y-2.5">
            <h4 className="font-semibold text-foreground flex items-center gap-1.5">
              <Landmark className="h-4 w-4 text-primary" />
              Bank Details
            </h4>
            {!details.bankDetails ? (
              <p className="text-muted-foreground">No bank details submitted yet.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <span className="text-muted-foreground block">
                    Account Holder
                  </span>
                  <strong className="text-foreground">
                    {details.bankDetails.accountHolderName || "—"}
                  </strong>
                </div>
                <div>
                  <span className="text-muted-foreground block">Bank Name</span>
                  <strong className="text-foreground">
                    {details.bankDetails.bankName || "—"}
                  </strong>
                </div>
                <div>
                  <span className="text-muted-foreground block">
                    Account Number
                  </span>
                  <strong className="font-mono text-foreground">
                    {details.bankDetails.accountNumber || "—"}
                  </strong>
                </div>
                <div>
                  <span className="text-muted-foreground block">IFSC Code</span>
                  <strong className="font-mono text-foreground">
                    {details.bankDetails.ifscCode || "—"}
                  </strong>
                </div>
                <div>
                  <span className="text-muted-foreground block">Branch</span>
                  <strong className="text-foreground">
                    {details.bankDetails.branchName || "—"}
                  </strong>
                </div>
              </div>
            )}
          </div>

          {/* Submitted Documents */}
          <div className="rounded-lg border border-border p-3.5 space-y-2.5">
            <h4 className="font-semibold text-foreground flex items-center gap-1.5">
              <FileText className="h-4 w-4 text-primary" />
              Submitted Documents ({details.documents.length})
            </h4>
            {details.documents.length === 0 ? (
              <p className="text-muted-foreground">No documents uploaded yet.</p>
            ) : (
              <div className="divide-y divide-border rounded-md border border-border">
                {details.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-foreground truncate">
                          {doc.originalFileName}
                        </span>
                        <Badge variant="info" className="text-[10px]">
                          {formatDocumentCategoryLabel(doc.category)}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {formatBytes(doc.fileSize)} &bull;{" "}
                        {new Date(doc.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={downloadingDocId === doc.id}
                      onClick={() => handleDownload(doc.id)}
                      className="h-7 px-2 text-xs gap-1 shrink-0"
                    >
                      {downloadingDocId === doc.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Download className="h-3 w-3" />
                      )}
                      Download
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Status-Aware HR Approval & Verification Section (always placed last) */}
          {!details.onboardingChecklist.verifiedAt && (
            <div className="rounded-lg border border-border bg-card p-4 space-y-4">
              {/* Contextual Guidance Banner */}
              <div
                className={`rounded-md p-3 flex flex-wrap items-start justify-between gap-3 ${
                  guidance.stage === "ready_for_verification"
                    ? "bg-emerald-500/10 text-emerald-900 dark:text-emerald-200"
                    : guidance.stage === "changes_required"
                      ? "bg-rose-500/10 text-rose-900 dark:text-rose-200"
                      : "bg-amber-500/10 text-amber-900 dark:text-amber-200"
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  {guidance.stage === "ready_for_verification" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : guidance.stage === "changes_required" ? (
                    <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  ) : guidance.inviteAction ? (
                    <Mail className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  ) : (
                    <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1">
                    <div className="font-semibold text-xs">
                      {guidance.title}
                    </div>
                    <p className="text-[11px] leading-relaxed opacity-90">
                      {guidance.message}
                    </p>
                    {guidance.hasUnresolvedRejection &&
                      details.onboardingChecklist.rejectionReason && (
                        <p className="text-[11px] pt-1">
                          <strong>Requested Changes:</strong>{" "}
                          {details.onboardingChecklist.rejectionReason}
                          {details.onboardingChecklist.rejectedAt
                            ? ` (${new Date(details.onboardingChecklist.rejectedAt).toLocaleDateString()})`
                            : ""}
                        </p>
                      )}
                  </div>
                </div>

                {/* Next Required Action: Send or Resend Invitation */}
                {guidance.inviteAction && (
                  <div className="shrink-0">
                    {canInviteEmployee ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy}
                        onClick={() =>
                          inviteMutation.mutate(guidance.inviteAction!)
                        }
                        className="gap-1.5"
                      >
                        {inviteMutation.isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        {guidance.inviteAction === "resend"
                          ? "Resend Invitation"
                          : "Send Invitation"}
                      </Button>
                    ) : (
                      <span className="text-[11px] opacity-80 block max-w-[180px] text-right">
                        You need invitation permission to{" "}
                        {guidance.inviteAction === "resend" ? "resend" : "send"}{" "}
                        the invite.
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Permission Guard: No Approval Permission */}
              {!canApproveOrReject ? (
                <div className="rounded-md bg-muted/50 px-3 py-2.5 text-[11px] text-muted-foreground flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>
                    You don&apos;t have permission to approve or reject
                    employee onboarding.
                  </span>
                </div>
              ) : rejectMode && guidance.canReject ? (
                <form onSubmit={handleConfirmReject} className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h5 className="font-semibold text-foreground">
                      Request Onboarding Changes
                    </h5>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={isBusy}
                      onClick={() => {
                        setRejectMode(false);
                        setRejectError(null);
                      }}
                    >
                      Back to Approval
                    </Button>
                  </div>
                  <Textarea
                    label="What needs to be updated?"
                    required
                    placeholder="Explain clearly what the employee should fix (e.g. Blurry ID proof, IFSC code mismatch)…"
                    disabled={isBusy}
                    value={rejectReason}
                    onChange={(e) => {
                      setRejectReason(e.target.value);
                      setRejectError(null);
                    }}
                    error={rejectError || undefined}
                  />
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => {
                        setRejectMode(false);
                        setRejectError(null);
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      variant="destructive"
                      disabled={isBusy}
                      className="gap-1.5"
                    >
                      {rejectMutation.isPending && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      Confirm Rejection
                    </Button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleConfirmApprove} className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-semibold text-foreground">
                        Select Employment Status Upon Approval
                      </label>
                      {!guidance.canApprove && (
                        <span className="text-[11px] text-muted-foreground">
                          Disabled until onboarding is submitted
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(["probation", "active"] as const).map((statusOption) => {
                        const selected = targetStatus === statusOption;
                        return (
                          <button
                            key={statusOption}
                            type="button"
                            disabled={isApprovalDisabled}
                            aria-pressed={selected}
                            onClick={() => {
                              setTargetStatus(statusOption);
                              setApproveError(null);
                            }}
                            className={`p-3 rounded-lg border text-left transition-all ${
                              isApprovalDisabled
                                ? "border-border bg-muted/40 opacity-60 cursor-not-allowed"
                                : selected
                                  ? "border-emerald-600 bg-emerald-500/10 ring-1 ring-emerald-600"
                                  : "border-border bg-card hover:bg-accent/50"
                            }`}
                          >
                            <div className="font-semibold text-foreground">
                              {formatEmploymentStatusLabel(statusOption)}
                            </div>
                            <div className="text-[11px] text-muted-foreground mt-0.5">
                              {statusOption === "probation"
                                ? "Activate employee with an initial probation period"
                                : "Activate employee with confirmed full status"}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <Textarea
                    label="Verification Remarks"
                    optional
                    placeholder="e.g. ID proof and bank details verified."
                    disabled={isApprovalDisabled}
                    value={approveRemarks}
                    onChange={(e) => setApproveRemarks(e.target.value)}
                  />

                  {approveError && (
                    <div
                      role="alert"
                      className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive flex items-start gap-2"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{approveError}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {guidance.canReject ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectError(null);
                          setRejectMode(true);
                        }}
                        className="text-rose-600 border-rose-500/30 hover:bg-rose-500/10 gap-1.5"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Request Changes
                      </Button>
                    ) : (
                      <span />
                    )}

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isBusy}
                        onClick={onClose}
                      >
                        Close
                      </Button>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={isApprovalDisabled}
                        className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white gap-1.5"
                      >
                        {approveMutation.isPending && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        Confirm Approval
                      </Button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
