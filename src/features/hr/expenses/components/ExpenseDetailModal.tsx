"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Receipt,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import {
  expenseKeys,
  fetchExpenseReceiptDownloadUrl,
  getExpenseById,
  getMyExpenseById,
} from "@/features/hr/expenses/expensesService";
import type { ExpenseItem, ExpenseStatus } from "@/features/hr/expenses/types";
import {
  EXPENSE_CATEGORY_LABELS,
  EXPENSE_STATUS_LABELS,
  type ExpenseCategoryValue,
} from "@/schemas/expense.schema";
import { formatIsoDateToDDMMYYYY } from "@/schemas/date.utils";

export const EXPENSE_STATUS_BADGE_VARIANTS: Record<
  ExpenseStatus,
  "warning" | "info" | "success" | "destructive"
> = {
  PENDING_MANAGER_APPROVAL: "warning",
  PENDING_HR_APPROVAL: "info",
  APPROVED: "info",
  REJECTED: "destructive",
  PAID: "success",
};

function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface ExpenseDetailModalProps {
  isOpen: boolean;
  expense: ExpenseItem | null;
  onClose: () => void;
  mode?: "my" | "hr" | "manager";
  renderFooterActions?: (record: ExpenseItem) => React.ReactNode;
}

export function ExpenseDetailModal({
  isOpen,
  expense,
  onClose,
  mode = "my",
  renderFooterActions,
}: ExpenseDetailModalProps) {
  const { user } = useAuth();
  const expenseId = expense?.id ?? "";
  const [downloadingReceipt, setDownloadingReceipt] = React.useState(false);
  const [receiptDownloadError, setReceiptDownloadError] = React.useState<
    string | null
  >(null);

  React.useEffect(() => {
    if (!isOpen) {
      setReceiptDownloadError(null);
      setDownloadingReceipt(false);
    }
  }, [isOpen, expenseId]);

  const {
    data: liveDetail,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey:
      mode === "manager"
        ? expenseKeys.managerDetail(expenseId, user?.id)
        : mode === "hr"
          ? expenseKeys.hrDetail(expenseId)
          : expenseKeys.myDetail(expenseId, user?.id),
    queryFn: ({ signal }) =>
      mode === "manager" || mode === "hr"
        ? getExpenseById(expenseId, { signal })
        : getMyExpenseById(expenseId, { signal }),
    enabled: isOpen && Boolean(expenseId),
    placeholderData: expense ?? undefined,
    staleTime: 30 * 1000,
  });

  const record = liveDetail ?? expense;

  const handleDownloadReceipt = async () => {
    if (!record?.id || downloadingReceipt) return;
    setReceiptDownloadError(null);
    setDownloadingReceipt(true);
    try {
      const info = await fetchExpenseReceiptDownloadUrl(record.id);
      if (!info?.url) {
        throw new Error("Signed download URL was not returned.");
      }
      const opened = window.open(info.url, "_blank", "noopener,noreferrer");
      if (!opened) {
        const anchor = document.createElement("a");
        anchor.href = info.url;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        anchor.download = info.fileName || "expense-receipt";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      }
      toast.success(`Opened receipt: ${info.fileName}`);
    } catch (err: unknown) {
      const msg = getErrorMessage(
        err,
        "Unable to download receipt. Signed links expire quickly—please try again.",
      );
      setReceiptDownloadError(msg);
      toast.error("Receipt download failed", { description: msg });
    } finally {
      setDownloadingReceipt(false);
    }
  };

  if (!record) return null;

  const statusLabel =
    EXPENSE_STATUS_LABELS[record.status] ?? record.status;
  const categoryLabel =
    EXPENSE_CATEGORY_LABELS[record.category as ExpenseCategoryValue] ??
    record.category;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={record.title}
      description={`${categoryLabel} · Expense Date ${formatIsoDateToDDMMYYYY(record.expenseDate)}`}
      className="max-w-2xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {isError && (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                {getErrorMessage(
                  error,
                  "Unable to refresh expense details from server.",
                )}
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => refetch()}
              className="gap-1 shrink-0"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </Button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 p-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant={EXPENSE_STATUS_BADGE_VARIANTS[record.status]}>
                {statusLabel}
              </Badge>
              {isFetching && (
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Refreshing...
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Submitted {formatDateTime(record.createdAt)}
            </p>
          </div>

          <div className="text-right">
            <span className="text-xs text-muted-foreground block">
              Claim Amount
            </span>
            <span className="text-xl font-extrabold text-foreground font-mono">
              {record.currency} {record.amount}
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-border p-4 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Claim Description &amp; Metadata
          </p>
          <p className="text-sm text-foreground whitespace-pre-wrap">
            {record.description || "No description provided."}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-border/60 text-xs text-muted-foreground">
            {(mode === "hr" ||
              mode === "manager" ||
              record.employeeName ||
              record.employeeCode ||
              record.branchName) && (
              <>
                <div>
                  Employee:{" "}
                  <strong className="text-foreground">
                    {record.employeeName || "Employee"}
                    {record.employeeCode ? ` (${record.employeeCode})` : ""}
                  </strong>
                </div>
                <div>
                  Branch:{" "}
                  <strong className="text-foreground">
                    {record.branchName || "—"}
                  </strong>
                </div>
              </>
            )}
            <div>
              Category: <strong className="text-foreground">{categoryLabel}</strong>
            </div>
            <div>
              Expense Date:{" "}
              <strong className="font-mono text-foreground">
                {formatIsoDateToDDMMYYYY(record.expenseDate)}
              </strong>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-border p-4 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
            <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
            Receipt Attachment
          </p>
          {record.receipt ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs space-y-0.5 min-w-0">
                <p className="font-medium text-foreground truncate">
                  {record.receipt.fileName}
                </p>
                <p className="text-muted-foreground">
                  {record.receipt.mimeType} &bull;{" "}
                  {formatBytes(record.receipt.fileSize)} &bull; Uploaded{" "}
                  {formatDateTime(record.receipt.uploadedAt)}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleDownloadReceipt}
                disabled={downloadingReceipt}
                className="gap-1.5 shrink-0"
              >
                {downloadingReceipt ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {downloadingReceipt ? "Generating link..." : "Download Receipt"}
              </Button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No receipt attached to this claim.
            </p>
          )}
          {receiptDownloadError && (
            <p className="text-xs text-destructive font-medium">
              {receiptDownloadError}
            </p>
          )}
        </div>

        <div className="rounded-lg border border-border p-4 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Approval &amp; Reimbursement Trail
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-md bg-muted/20 p-2.5 space-y-1">
              <span className="font-semibold text-foreground block">
                Stage 1 — Reporting Manager
              </span>
              {record.managerApproval ? (
                <>
                  <span className="text-emerald-600 dark:text-emerald-400 block font-medium">
                    Approved on {formatDateTime(record.managerApproval.actionAt)}
                  </span>
                  <span className="text-muted-foreground block">
                    Remarks: {record.managerApproval.remarks || "—"}
                  </span>
                </>
              ) : record.rejection?.stage === "MANAGER" ? (
                <span className="text-destructive flex items-center gap-1">
                  <XCircle className="h-3.5 w-3.5" />
                  Rejected at manager stage
                </span>
              ) : record.status === "PENDING_HR_APPROVAL" ||
                record.status === "APPROVED" ||
                record.status === "PAID" ? (
                <span className="text-emerald-600 dark:text-emerald-400 block font-medium">
                  Approved
                </span>
              ) : (
                <span className="text-muted-foreground">Pending manager review</span>
              )}
            </div>

            <div className="rounded-md bg-muted/20 p-2.5 space-y-1">
              <span className="font-semibold text-foreground block">
                Stage 2 — HR Approval
              </span>
              {record.hrApproval ? (
                <>
                  <span className="text-emerald-600 dark:text-emerald-400 block font-medium">
                    Approved on {formatDateTime(record.hrApproval.actionAt)}
                  </span>
                  <span className="text-muted-foreground block">
                    Remarks: {record.hrApproval.remarks || "—"}
                  </span>
                </>
              ) : record.rejection?.stage === "HR" ? (
                <span className="text-destructive flex items-center gap-1">
                  <XCircle className="h-3.5 w-3.5" />
                  Rejected at HR stage
                </span>
              ) : record.rejection?.stage === "MANAGER" ||
                record.status === "REJECTED" ? (
                <span className="text-muted-foreground">
                  Not reached (rejected at manager stage)
                </span>
              ) : record.status === "PENDING_MANAGER_APPROVAL" ? (
                <span className="text-muted-foreground">
                  Received — Awaiting manager approval
                </span>
              ) : record.status === "APPROVED" || record.status === "PAID" ? (
                <span className="text-emerald-600 dark:text-emerald-400 block font-medium">
                  Approved
                </span>
              ) : (
                <span className="text-muted-foreground">Pending HR review</span>
              )}
            </div>
          </div>

          {record.rejection && (
            <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs space-y-1">
              <p className="font-semibold text-destructive">
                Rejection Details ({record.rejection.stage} Stage)
              </p>
              <p className="text-foreground">{record.rejection.reason}</p>
              <p className="text-muted-foreground">
                Rejected on {formatDateTime(record.rejection.rejectedAt)}
              </p>
            </div>
          )}

          {record.reimbursement && (
            <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs space-y-1">
              <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                Reimbursement Recorded
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-muted-foreground">
                <div>
                  Paid Amount:{" "}
                  <strong className="font-mono text-foreground">
                    {record.currency} {record.reimbursement.paidAmount}
                  </strong>
                </div>
                <div>
                  Reimbursement Date:{" "}
                  <strong className="font-mono text-foreground">
                    {formatIsoDateToDDMMYYYY(record.reimbursement.reimbursementDate)}
                  </strong>
                </div>
                <div>
                  Payment Ref:{" "}
                  <strong className="font-mono text-foreground">
                    {record.reimbursement.paymentReference || "—"}
                  </strong>
                </div>
                <div>
                  Remarks:{" "}
                  <strong className="text-foreground">
                    {record.reimbursement.remarks || "—"}
                  </strong>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="px-6 py-3.5 border-t border-border bg-muted/20 flex items-center justify-end gap-2">
        {record && renderFooterActions ? renderFooterActions(record) : null}
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
