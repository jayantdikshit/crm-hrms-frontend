"use client";

import * as React from "react";
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Home,
  Loader2,
  Plus,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { AsyncEmployeeSelect } from "@/features/hr/shared/components/AsyncEmployeeSelect";
import { formatEmployeeLookupLabel } from "@/features/hr/shared/components/asyncEmployeeSelectUtils";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  WORK_MODE_REQUEST_STATUS_LABELS,
  WORK_MODE_REQUEST_STATUSES,
  WORK_MODE_REQUEST_TYPE_LABELS,
  WORK_MODE_REQUEST_TYPES,
  type WorkModeRequestStatusValue,
  type WorkModeRequestTypeValue,
} from "@/schemas/attendance.schema";
import { formatEmployeeDisplayParts } from "@/features/hr/attendance/attendanceUiHelpers";
import type {
  WorkModeRequestItem,
  WorkModeRequestStatus,
  WorkModeRequestType,
} from "@/features/hr/attendance/types";
import type { PaginationMeta } from "@/features/hr/leaves/types";

const STATUS_BADGE_VARIANTS: Record<
  WorkModeRequestStatusValue,
  "warning" | "success" | "destructive" | "secondary"
> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "destructive",
  CANCELLED: "secondary",
};

export interface WorkModeRequestsTabSectionProps {
  canViewAttendance: boolean;
  canApprove: boolean;
  canCreate: boolean;
  canLookupAttendanceEmployees: boolean;
  isAuthLoading: boolean;
  currentEmployeeId?: string | null;
  typeFilter: WorkModeRequestType | "";
  onTypeFilterChange: (type: WorkModeRequestType | "") => void;
  statusFilter: WorkModeRequestStatus | "";
  onStatusFilterChange: (status: WorkModeRequestStatus | "") => void;
  employeeFilter: string;
  onEmployeeFilterChange: (employeeId: string) => void;
  startDate: string;
  onStartDateChange: (val: string) => void;
  endDate: string;
  onEndDateChange: (val: string) => void;
  onResetFilters: () => void;
  myRequests: WorkModeRequestItem[];
  pendingApprovals: WorkModeRequestItem[];
  allRequests: WorkModeRequestItem[];
  allMeta: PaginationMeta;
  page: number;
  onPageChange: (page: number) => void;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  onOpenCreateModal: (type?: WorkModeRequestTypeValue) => void;
  onOpenDetail: (item: WorkModeRequestItem) => void;
  onApprove: (id: string, remarks?: string) => Promise<void>;
  onReject: (id: string, reason: string) => Promise<void>;
  onCancel: (id: string, reason?: string) => Promise<void>;
}

type ReviewIntent = {
  item: WorkModeRequestItem;
  action: "approve" | "reject";
};

export function WorkModeRequestsTabSection({
  canViewAttendance,
  canApprove,
  canCreate,
  canLookupAttendanceEmployees,
  isAuthLoading,
  currentEmployeeId,
  typeFilter,
  onTypeFilterChange,
  statusFilter,
  onStatusFilterChange,
  employeeFilter,
  onEmployeeFilterChange,
  startDate,
  onStartDateChange,
  endDate,
  onEndDateChange,
  onResetFilters,
  myRequests,
  pendingApprovals,
  allRequests,
  allMeta,
  page,
  onPageChange,
  isLoading,
  isError,
  error,
  onRetry,
  onOpenCreateModal,
  onOpenDetail,
  onApprove,
  onReject,
  onCancel,
}: WorkModeRequestsTabSectionProps) {
  const [subView, setSubView] = React.useState<"pending" | "all" | "my">(
    canApprove || pendingApprovals.length > 0 ? "pending" : canViewAttendance ? "all" : "my",
  );
  const [reviewIntent, setReviewIntent] = React.useState<ReviewIntent | null>(
    null,
  );
  const [reviewText, setReviewText] = React.useState("");
  const [reviewError, setReviewError] = React.useState<string | null>(null);
  const [isSubmittingReview, setIsSubmittingReview] = React.useState(false);
  const [cancellingId, setCancellingId] = React.useState<string | null>(null);

  const showPendingSubTab = canApprove || pendingApprovals.length > 0;
  const showAllSubTab = canViewAttendance || canApprove;

  const effectiveSubView =
    subView === "pending" && !showPendingSubTab
      ? showAllSubTab
        ? "all"
        : "my"
      : subView === "all" && !showAllSubTab
        ? "my"
        : subView;

  const activeItems =
    effectiveSubView === "pending"
      ? pendingApprovals
      : effectiveSubView === "all"
        ? allRequests
        : myRequests;

  const hasFilters = Boolean(
    typeFilter || statusFilter || employeeFilter || startDate || endDate,
  );

  const openReviewModal = (
    item: WorkModeRequestItem,
    action: "approve" | "reject",
  ) => {
    setReviewIntent({ item, action });
    setReviewText(action === "approve" ? "Approved" : "");
    setReviewError(null);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewIntent || isSubmittingReview) return;
    setReviewError(null);

    const trimmed = reviewText.trim();
    if (reviewIntent.action === "reject" && trimmed.length < 5) {
      setReviewError("Please provide a rejection reason (min 5 characters).");
      return;
    }

    setIsSubmittingReview(true);
    try {
      if (reviewIntent.action === "approve") {
        await onApprove(reviewIntent.item.id, trimmed || undefined);
      } else {
        await onReject(reviewIntent.item.id, trimmed);
      }
      setReviewIntent(null);
    } catch (err: unknown) {
      setReviewError(getErrorMessage(err));
    } finally {
      setIsSubmittingReview(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Row & Sub-View Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {showPendingSubTab && (
            <Button
              type="button"
              size="sm"
              variant={effectiveSubView === "pending" ? "default" : "outline"}
              onClick={() => setSubView("pending")}
              className="h-8 text-xs gap-1.5"
            >
              <span>Pending Approvals</span>
              {pendingApprovals.length > 0 && (
                <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                  {pendingApprovals.length}
                </Badge>
              )}
            </Button>
          )}
          {showAllSubTab && (
            <Button
              type="button"
              size="sm"
              variant={effectiveSubView === "all" ? "default" : "outline"}
              onClick={() => setSubView("all")}
              className="h-8 text-xs"
            >
              Organization History
            </Button>
          )}
          {canCreate && (
            <Button
              type="button"
              size="sm"
              variant={effectiveSubView === "my" ? "default" : "outline"}
              onClick={() => setSubView("my")}
              className="h-8 text-xs"
            >
              My WFH & On Duty Requests
            </Button>
          )}
        </div>

        {canCreate && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOpenCreateModal("WFH")}
              className="h-8 text-xs gap-1.5"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              Request WFH
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => onOpenCreateModal("ON_DUTY")}
              className="h-8 text-xs gap-1.5"
            >
              <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
              Request On Duty
            </Button>
          </div>
        )}
      </div>

      {/* Filters (shown for My & All views) */}
      {effectiveSubView !== "pending" && (
        <Card className="p-3.5 border-border bg-card shadow-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end">
            <div>
              <label className="text-[11px] font-medium text-muted-foreground mb-1 block">
                Request Type
              </label>
              <Select
                aria-label="Filter by request type"
                value={typeFilter}
                onChange={(e) => {
                  onTypeFilterChange(e.target.value as WorkModeRequestType | "");
                  onPageChange(1);
                }}
                className="h-8 text-xs"
              >
                <option value="">All Types</option>
                {WORK_MODE_REQUEST_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {WORK_MODE_REQUEST_TYPE_LABELS[t]}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="text-[11px] font-medium text-muted-foreground mb-1 block">
                Status
              </label>
              <Select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  onStatusFilterChange(
                    e.target.value as WorkModeRequestStatus | "",
                  );
                  onPageChange(1);
                }}
                className="h-8 text-xs"
              >
                <option value="">All Statuses</option>
                {WORK_MODE_REQUEST_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {WORK_MODE_REQUEST_STATUS_LABELS[st]}
                  </option>
                ))}
              </Select>
            </div>

            {effectiveSubView === "all" && canLookupAttendanceEmployees && (
              <div>
                <label className="text-[11px] font-medium text-muted-foreground mb-1 block">
                  Employee
                </label>
                <AsyncEmployeeSelect
                  ariaLabel="Filter work mode requests by employee"
                  purpose="attendance"
                  value={employeeFilter}
                  onChange={(val) => {
                    onEmployeeFilterChange(val);
                    onPageChange(1);
                  }}
                  enabled={!isAuthLoading && canLookupAttendanceEmployees}
                  placeholder="All Employees"
                  searchPlaceholder="Search name or code..."
                />
              </div>
            )}

            <Input
              label="From Date"
              type="date"
              value={startDate}
              onChange={(e) => {
                onStartDateChange(e.target.value);
                onPageChange(1);
              }}
              className="h-8 text-xs"
            />
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  label="To Date"
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    onEndDateChange(e.target.value);
                    onPageChange(1);
                  }}
                  className="h-8 text-xs"
                />
              </div>
              {hasFilters && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onResetFilters}
                  className="h-8 px-2.5 text-xs gap-1 shrink-0"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Reset
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* List */}
      <Card className="border-border bg-card shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Loading WFH &amp; On Duty requests...</span>
          </div>
        ) : isError ? (
          <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-destructive">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Failed to load requests: {getErrorMessage(error)}</span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onRetry}
              className="h-8 text-xs"
            >
              Retry
            </Button>
          </div>
        ) : activeItems.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2">
            <p className="text-sm font-medium text-foreground">
              {effectiveSubView === "pending"
                ? "No pending WFH or On Duty approvals"
                : "No WFH or On Duty requests found"}
            </p>
            <p className="text-xs text-muted-foreground">
              {effectiveSubView === "pending"
                ? "All submitted WFH and On Duty requests have been reviewed."
                : "Submit a WFH or On Duty request ahead of punching attendance."}
            </p>
            {canCreate && effectiveSubView === "my" && (
              <div className="pt-1">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onOpenCreateModal("WFH")}
                  className="h-8 text-xs gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  New WFH / On Duty Request
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/40 border-b border-border text-muted-foreground">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Employee</th>
                  <th className="text-left font-medium px-4 py-2.5">Type</th>
                  <th className="text-left font-medium px-4 py-2.5">Dates</th>
                  <th className="text-left font-medium px-4 py-2.5">
                    Details / Reason
                  </th>
                  <th className="text-left font-medium px-4 py-2.5">Status</th>
                  <th className="text-right font-medium px-4 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {activeItems.map((item) => {
                  const empParts = formatEmployeeDisplayParts(item);
                  const isOwnRequest = Boolean(
                    currentEmployeeId && item.employeeId === currentEmployeeId,
                  );
                  const canActOnPending =
                    item.status === "PENDING" &&
                    !isOwnRequest &&
                    (canApprove || effectiveSubView === "pending");
                  const canCancelOwn =
                    item.status === "PENDING" && isOwnRequest && canCreate;

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-muted/20 transition-colors"
                    >
                      <td className="px-4 py-3 align-top">
                        <div className="font-medium text-foreground">
                          {item.employee
                            ? formatEmployeeLookupLabel(item.employee)
                            : empParts.name}
                        </div>
                        {empParts.code && (
                          <div className="text-[11px] text-muted-foreground font-mono">
                            {empParts.code}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <Badge
                          variant={
                            item.requestType === "ON_DUTY" ? "info" : "outline"
                          }
                          className="text-[10px]"
                        >
                          {WORK_MODE_REQUEST_TYPE_LABELS[
                            item.requestType as WorkModeRequestTypeValue
                          ] ?? item.requestType}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 align-top whitespace-nowrap font-mono text-foreground">
                        <div>
                          {item.startDate}
                          {item.endDate !== item.startDate
                            ? ` → ${item.endDate}`
                            : ""}
                        </div>
                        <div className="text-[11px] font-sans text-muted-foreground">
                          {item.totalDays} day{item.totalDays === 1 ? "" : "s"}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top max-w-[300px]">
                        {item.requestType === "ON_DUTY" &&
                          (item.purpose || item.destination) && (
                            <p className="text-[11px] font-medium text-foreground truncate">
                              {item.purpose}
                              {item.destination ? ` · ${item.destination}` : ""}
                            </p>
                          )}
                        <p className="text-muted-foreground line-clamp-2">
                          {item.reason}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <Badge
                          variant={
                            STATUS_BADGE_VARIANTS[
                              item.status as WorkModeRequestStatusValue
                            ] ?? "secondary"
                          }
                          className="text-[10px]"
                        >
                          {WORK_MODE_REQUEST_STATUS_LABELS[
                            item.status as WorkModeRequestStatusValue
                          ] ?? item.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label="View request details"
                            onClick={() => onOpenDetail(item)}
                            className="h-7 px-2 text-xs gap-1"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            View
                          </Button>
                          {canActOnPending && (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => openReviewModal(item, "approve")}
                                className="h-7 px-2 text-xs text-emerald-600 hover:text-emerald-700 hover:bg-emerald-500/10 gap-1"
                              >
                                <CheckCircle2
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                Approve
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => openReviewModal(item, "reject")}
                                className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10 gap-1"
                              >
                                <XCircle
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                Reject
                              </Button>
                            </>
                          )}
                          {canCancelOwn && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={cancellingId === item.id}
                              onClick={async () => {
                                setCancellingId(item.id);
                                try {
                                  await onCancel(item.id);
                                } finally {
                                  setCancellingId(null);
                                }
                              }}
                              className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                            >
                              Cancel
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {effectiveSubView === "all" && allMeta.totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border text-xs text-muted-foreground">
            <span>
              Page {allMeta.page} of {allMeta.totalPages} ({allMeta.total}{" "}
              total)
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => onPageChange(Math.max(1, page - 1))}
                className="h-7 px-2 text-xs"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page >= allMeta.totalPages}
                onClick={() => onPageChange(page + 1)}
                className="h-7 px-2 text-xs"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Approve / Reject Modal */}
      <Modal
        isOpen={Boolean(reviewIntent)}
        onClose={() => !isSubmittingReview && setReviewIntent(null)}
        title={
          reviewIntent?.action === "approve"
            ? "Approve Request"
            : "Reject Request"
        }
        description={
          reviewIntent
            ? `${WORK_MODE_REQUEST_TYPE_LABELS[reviewIntent.item.requestType]} · ${reviewIntent.item.startDate}${reviewIntent.item.endDate !== reviewIntent.item.startDate ? ` to ${reviewIntent.item.endDate}` : ""}`
            : undefined
        }
        className="max-w-md p-0 shadow-lg"
        headerClassName="px-6 py-4"
        bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
      >
        <form onSubmit={handleSubmitReview} className="flex flex-col">
          <div className="px-6 py-4 space-y-3">
            {reviewError && (
              <div
                role="alert"
                className="rounded-md bg-destructive/10 border border-destructive/20 p-3 flex items-start gap-2 text-xs text-destructive"
              >
                <AlertCircle
                  className="h-4 w-4 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{reviewError}</span>
              </div>
            )}
            <Textarea
              label={
                reviewIntent?.action === "reject"
                  ? "Rejection Reason * (Min 5 chars)"
                  : "Approval Remarks (Optional)"
              }
              value={reviewText}
              disabled={isSubmittingReview}
              maxLength={500}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder={
                reviewIntent?.action === "reject"
                  ? "Explain why this request is rejected..."
                  : "Optional notes for the employee..."
              }
              className="min-h-[85px] text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 px-6 py-4 border-t border-border bg-muted/20">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmittingReview}
              onClick={() => setReviewIntent(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={
                reviewIntent?.action === "reject" ? "destructive" : "default"
              }
              disabled={isSubmittingReview}
              className="gap-1.5"
            >
              {isSubmittingReview && (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              )}
              {reviewIntent?.action === "approve"
                ? "Confirm Approval"
                : "Confirm Rejection"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
