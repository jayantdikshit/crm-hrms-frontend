"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileCheck2,
  Loader2,
  RefreshCw,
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
  REGULARIZATION_STATUS_LABELS,
  REGULARIZATION_STATUSES,
  REGULARIZATION_TYPE_LABELS,
  type RegularizationStatusValue,
  type RegularizationTypeValue,
} from "@/schemas/attendance.schema";
import {
  formatAttendanceDate,
  formatAttendanceDateTime,
  formatEmployeeDisplayParts,
  getAttendanceStatusVariant,
  resolveRegularizationRowActionState,
} from "@/features/hr/attendance/attendanceUiHelpers";
import type {
  AttendanceRegularizationItem,
  RegularizationStatus,
} from "@/features/hr/attendance/types";
import type { PaginationMeta } from "@/features/hr/leaves/types";

export interface RegularizationsTabSectionProps {
  canViewAttendance: boolean;
  canApprove: boolean;
  canCreate: boolean;
  canViewEmployees: boolean;
  canLookupAttendanceEmployees: boolean;
  currentEmployeeId?: string | null;
  isAuthLoading: boolean;
  regEmployeeFilter: string;
  onRegEmployeeFilterChange: (employeeId: string) => void;
  regStatusFilter: RegularizationStatus | "";
  onRegStatusFilterChange: (status: RegularizationStatus | "") => void;
  regStartDate: string;
  onRegStartDateChange: (val: string) => void;
  regEndDate: string;
  onRegEndDateChange: (val: string) => void;
  onResetFilters: () => void;
  regularizations: AttendanceRegularizationItem[];
  regMeta: PaginationMeta;
  regPage: number;
  onRegPageChange: (page: number) => void;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  onOpenDetail: (reg: AttendanceRegularizationItem) => void;
  onOpenRequestModal: () => void;
  onApprove: (id: string, reviewRemarks?: string) => Promise<void>;
  onReject: (id: string, reason: string) => Promise<void>;
}

type ReviewIntent = {
  reg: AttendanceRegularizationItem;
  action: "approve" | "reject";
};

export function RegularizationsTabSection({
  canViewAttendance,
  canApprove,
  canCreate,
  canViewEmployees,
  canLookupAttendanceEmployees,
  currentEmployeeId,
  isAuthLoading,
  regEmployeeFilter,
  onRegEmployeeFilterChange,
  regStatusFilter,
  onRegStatusFilterChange,
  regStartDate,
  onRegStartDateChange,
  regEndDate,
  onRegEndDateChange,
  onResetFilters,
  regularizations,
  regMeta,
  regPage,
  onRegPageChange,
  isLoading,
  isFetching,
  isError,
  error,
  onRetry,
  onOpenDetail,
  onOpenRequestModal,
  onApprove,
  onReject,
}: RegularizationsTabSectionProps) {
  const [reviewIntent, setReviewIntent] = React.useState<ReviewIntent | null>(
    null,
  );
  const [reviewText, setReviewText] = React.useState("");
  const [reviewError, setReviewError] = React.useState<string | null>(null);
  const [isSubmittingReview, setIsSubmittingReview] = React.useState(false);
  const reviewSubmitLockRef = React.useRef(false);

  const hasFilters = Boolean(
    regEmployeeFilter || regStatusFilter || regStartDate || regEndDate,
  );
  const hasInvalidDateRange = Boolean(
    regStartDate && regEndDate && regStartDate > regEndDate,
  );

  const handleOpenReview = (
    reg: AttendanceRegularizationItem,
    action: "approve" | "reject",
  ) => {
    setReviewIntent({ reg, action });
    setReviewText("");
    setReviewError(null);
  };

  const handleCloseReview = () => {
    if (isSubmittingReview) return;
    setReviewIntent(null);
    setReviewText("");
    setReviewError(null);
  };

  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewIntent || isSubmittingReview || reviewSubmitLockRef.current) {
      return;
    }

    // Clear previous inline error immediately when a new submission starts
    setReviewError(null);

    const trimmed = reviewText.trim();
    if (reviewIntent.action === "reject" && trimmed.length < 3) {
      setReviewError("Enter at least 3 characters explaining the rejection.");
      return;
    }

    reviewSubmitLockRef.current = true;
    setIsSubmittingReview(true);
    try {
      if (reviewIntent.action === "approve") {
        await onApprove(
          reviewIntent.reg.id,
          trimmed || "Approved by HR/Manager",
        );
      } else {
        await onReject(reviewIntent.reg.id, trimmed);
      }
      // Reset and close only when the mutation succeeds
      setReviewIntent(null);
      setReviewText("");
      setReviewError(null);
    } catch (err: unknown) {
      // Keep dialog open and preserve user input; render error strictly inline
      setReviewError(getErrorMessage(err));
    } finally {
      reviewSubmitLockRef.current = false;
      setIsSubmittingReview(false);
    }
  };

  const reviewEmpLabel = reviewIntent
    ? reviewIntent.reg.employee
      ? formatEmployeeLookupLabel(reviewIntent.reg.employee)
      : formatEmployeeDisplayParts(reviewIntent.reg).name
    : "";

  return (
    <div className="space-y-4">
      {/* Compact Filter Bar */}
      <Card className="border-border bg-card shadow-xs p-3.5 sm:p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          {(canViewAttendance || canApprove) &&
            canLookupAttendanceEmployees && (
              <div className="lg:col-span-4 min-w-0">
                <label className="block text-sm font-medium text-foreground leading-snug mb-1.5">
                  Employee
                </label>
                <AsyncEmployeeSelect
                  ariaLabel="Filter regularizations by employee"
                  purpose="attendance"
                  canResolveById={canViewEmployees}
                  value={regEmployeeFilter}
                  onChange={onRegEmployeeFilterChange}
                  placeholder="All Employees"
                  searchPlaceholder="Search name or code..."
                  enabled={!isAuthLoading && canLookupAttendanceEmployees}
                />
              </div>
            )}

          <div className="lg:col-span-3">
            <Select
              label="Status"
              aria-label="Filter regularizations by status"
              value={regStatusFilter}
              onChange={(e) =>
                onRegStatusFilterChange(
                  e.target.value as RegularizationStatus | "",
                )
              }
              className="h-9 text-xs"
            >
              <option value="">All Statuses</option>
              {REGULARIZATION_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {REGULARIZATION_STATUS_LABELS[st]}
                </option>
              ))}
            </Select>
          </div>

          <div className="lg:col-span-2">
            <Input
              label="From Date"
              type="date"
              value={regStartDate}
              onChange={(e) => onRegStartDateChange(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          <div className="lg:col-span-2">
            <Input
              label="To Date"
              type="date"
              value={regEndDate}
              onChange={(e) => onRegEndDateChange(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          <div className="lg:col-span-1 flex items-center justify-end gap-2">
            {hasFilters && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onResetFilters}
                className="h-9 gap-1 text-xs w-full sm:w-auto"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </Button>
            )}
          </div>
        </div>
      </Card>

      {hasInvalidDateRange && (
        <Card className="p-4 border-destructive/40 bg-destructive/5 flex flex-wrap items-center justify-between gap-3 text-xs text-destructive">
          <span>
            From date cannot be later than To date. Adjust the date range to
            view regularization requests.
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onResetFilters}
            className="h-7 text-xs"
          >
            Reset Dates
          </Button>
        </Card>
      )}

      {/* Regularization List / Table */}
      <Card className="border-border bg-card shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              Regularization Requests
            </h3>
            <Badge variant="secondary" className="text-[11px] font-medium">
              {regMeta.total.toLocaleString()}
            </Badge>
            {isFetching && !isLoading && (
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-muted-foreground"
                aria-hidden="true"
              />
            )}
          </div>
          {canCreate && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onOpenRequestModal}
              className="h-8 text-xs gap-1.5"
            >
              <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
              New Request
            </Button>
          )}
        </div>

        {isError ? (
          <div className="px-6 py-12 text-center space-y-3">
            <AlertCircle
              className="h-6 w-6 text-destructive mx-auto"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">
                Failed to load regularization requests
              </p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                {getErrorMessage(error)}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onRetry}
              className="h-8 text-xs gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </Button>
          </div>
        ) : isLoading ? (
          <div className="p-4 space-y-2.5" aria-busy="true">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-11 rounded bg-muted/40 animate-pulse"
              />
            ))}
          </div>
        ) : regularizations.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2.5">
            <div className="h-10 w-10 rounded-full bg-muted/60 text-muted-foreground flex items-center justify-center mx-auto">
              <FileCheck2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold text-foreground">
              No regularization requests found
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              {hasFilters
                ? "Try clearing the status or date filters to see all regularization requests."
                : "Submitted missed-punch or time-correction requests will appear here."}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {hasFilters && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onResetFilters}
                  className="h-8 text-xs"
                >
                  Clear Filters
                </Button>
              )}
              {canCreate && (
                <Button
                  type="button"
                  size="sm"
                  onClick={onOpenRequestModal}
                  className="h-8 text-xs"
                >
                  Request Regularization
                </Button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Desktop / Tablet Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border/60 bg-muted/30 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    {canViewAttendance && (
                      <th className="py-2.5 pl-4 pr-3">Employee</th>
                    )}
                    <th className="py-2.5 px-3">Date &amp; Type</th>
                    <th className="py-2.5 px-3">Requested Times</th>
                    <th className="py-2.5 px-3">Reason &amp; Remarks</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 pl-3 pr-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50 text-xs">
                  {regularizations.map((reg) => {
                    const empParts = formatEmployeeDisplayParts(reg);
                    const statusVariant = getAttendanceStatusVariant(
                      reg.status,
                    );
                    const rowActions = resolveRegularizationRowActionState({
                      canApprove,
                      status: reg.status,
                      employeeId: reg.employeeId,
                      currentEmployeeId,
                    });

                    return (
                      <tr
                        key={reg.id}
                        className="hover:bg-muted/25 transition-colors"
                        data-employee-label={
                          reg.employee
                            ? formatEmployeeLookupLabel(reg.employee)
                            : ""
                        }
                      >
                        {canViewAttendance && (
                          <td className="py-3 pl-4 pr-3">
                            <p className="font-medium text-foreground">
                              {empParts.name}
                            </p>
                            {empParts.code && (
                              <p className="text-[11px] font-mono text-muted-foreground">
                                {empParts.code}
                              </p>
                            )}
                          </td>
                        )}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <p className="font-medium text-foreground">
                            {formatAttendanceDate(reg.attendanceDate)}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {REGULARIZATION_TYPE_LABELS[
                              reg.type as RegularizationTypeValue
                            ] || reg.type}
                          </p>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap font-mono">
                          {formatAttendanceDateTime(reg.requestedCheckInTime)}{" "}
                          <span className="text-muted-foreground">&rarr;</span>{" "}
                          {formatAttendanceDateTime(reg.requestedCheckOutTime)}
                        </td>
                        <td className="py-3 px-3 max-w-xs space-y-0.5">
                          <p className="line-clamp-2 text-foreground">
                            {reg.reason}
                          </p>
                          {reg.reviewRemarks && (
                            <p className="text-[11px] text-muted-foreground">
                              Review: {reg.reviewRemarks}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <Badge
                            variant={statusVariant}
                            className="text-[11px]"
                          >
                            {REGULARIZATION_STATUS_LABELS[
                              reg.status as RegularizationStatusValue
                            ] || reg.status}
                          </Badge>
                        </td>
                        <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => onOpenDetail(reg)}
                              className="h-7 px-2 text-xs gap-1"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              Details
                            </Button>
                            {canApprove && reg.status === "PENDING" && (
                              rowActions.canShowApproveReject ? (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      handleOpenReview(reg, "approve")
                                    }
                                    className="h-7 px-2.5 text-xs text-emerald-600 gap-1"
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
                                    onClick={() =>
                                      handleOpenReview(reg, "reject")
                                    }
                                    className="h-7 px-2.5 text-xs text-rose-600 hover:bg-rose-500/10 gap-1"
                                  >
                                    <XCircle
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                    Reject
                                  </Button>
                                </>
                              ) : rowActions.showOwnPendingIndicator ? (
                                <Badge
                                  variant="secondary"
                                  className="text-[11px] font-medium"
                                  title="Self-review is not allowed"
                                >
                                  Own Request — Awaiting Review
                                </Badge>
                              ) : null
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Layout */}
            <div className="sm:hidden divide-y divide-border/50">
              {regularizations.map((reg) => {
                const empParts = formatEmployeeDisplayParts(reg);
                const statusVariant = getAttendanceStatusVariant(reg.status);
                const rowActions = resolveRegularizationRowActionState({
                  canApprove,
                  status: reg.status,
                  employeeId: reg.employeeId,
                  currentEmployeeId,
                });

                return (
                  <div key={reg.id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        {canViewAttendance && (
                          <p className="font-semibold text-foreground truncate">
                            {empParts.name}{" "}
                            {empParts.code && (
                              <span className="font-mono font-normal text-muted-foreground">
                                &middot; {empParts.code}
                              </span>
                            )}
                          </p>
                        )}
                        <p className="text-[11px] text-muted-foreground">
                          {formatAttendanceDate(reg.attendanceDate)} &middot;{" "}
                          {REGULARIZATION_TYPE_LABELS[
                            reg.type as RegularizationTypeValue
                          ] || reg.type}
                        </p>
                      </div>
                      <Badge
                        variant={statusVariant}
                        className="text-[10px] shrink-0"
                      >
                        {REGULARIZATION_STATUS_LABELS[
                          reg.status as RegularizationStatusValue
                        ] || reg.status}
                      </Badge>
                    </div>

                    <p className="font-mono text-[11px] text-foreground bg-muted/20 rounded px-2.5 py-1.5">
                      {formatAttendanceDateTime(reg.requestedCheckInTime)}{" "}
                      &rarr;{" "}
                      {formatAttendanceDateTime(reg.requestedCheckOutTime)}
                    </p>

                    <p className="text-foreground">{reg.reason}</p>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onOpenDetail(reg)}
                        className="h-8 px-2.5 text-xs gap-1"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Details
                      </Button>
                      {canApprove && reg.status === "PENDING" && (
                        rowActions.canShowApproveReject ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenReview(reg, "approve")}
                              className="h-8 px-2.5 text-xs text-emerald-600 gap-1"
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
                              variant="outline"
                              onClick={() => handleOpenReview(reg, "reject")}
                              className="h-8 px-2.5 text-xs text-rose-600 border-rose-500/30 gap-1"
                            >
                              <XCircle
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              Reject
                            </Button>
                          </>
                        ) : rowActions.showOwnPendingIndicator ? (
                          <Badge
                            variant="secondary"
                            className="text-[11px] font-medium"
                            title="Self-review is not allowed"
                          >
                            Own Request — Awaiting Review
                          </Badge>
                        ) : null
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {regMeta.totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-2.5 border-t border-border/60 bg-muted/20 text-xs text-muted-foreground">
                <span>
                  Page {regMeta.page} of {regMeta.totalPages} (
                  {regMeta.total.toLocaleString()} total)
                </span>
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={regPage <= 1 || isFetching}
                    onClick={() => onRegPageChange(Math.max(1, regPage - 1))}
                    className="h-7 px-2.5 text-xs gap-0.5"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={regPage >= regMeta.totalPages || isFetching}
                    onClick={() => onRegPageChange(regPage + 1)}
                    className="h-7 px-2.5 text-xs gap-0.5"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {/* Approve / Reject Regularization Dialog (inline-only error handling) */}
      <Modal
        isOpen={Boolean(reviewIntent)}
        onClose={handleCloseReview}
        disableClose={isSubmittingReview}
        title={
          reviewIntent?.action === "approve"
            ? "Approve Regularization Request"
            : "Reject Regularization Request"
        }
        description={
          reviewIntent
            ? `${reviewEmpLabel} · ${formatAttendanceDate(reviewIntent.reg.attendanceDate)}`
            : undefined
        }
      >
        {reviewIntent && (
          <form onSubmit={handleConfirmReview} className="space-y-4">
            {reviewError && (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-start gap-2 text-xs text-destructive"
              >
                <AlertCircle
                  className="h-4 w-4 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{reviewError}</span>
              </div>
            )}

            <div className="rounded-md border border-border bg-muted/20 px-3 py-2.5 text-xs space-y-1">
              <p className="text-muted-foreground">
                Requested Times:{" "}
                <span className="font-mono font-medium text-foreground">
                  {formatAttendanceDateTime(
                    reviewIntent.reg.requestedCheckInTime,
                  )}{" "}
                  &rarr;{" "}
                  {formatAttendanceDateTime(
                    reviewIntent.reg.requestedCheckOutTime,
                  )}
                </span>
              </p>
              <p className="text-muted-foreground">
                Employee Reason:{" "}
                <span className="text-foreground">
                  {reviewIntent.reg.reason}
                </span>
              </p>
            </div>

            {reviewIntent.action === "approve" ? (
              <Textarea
                label="Review Remarks"
                optional
                maxLength={500}
                placeholder="Approved by HR/Manager"
                value={reviewText}
                disabled={isSubmittingReview}
                onChange={(e) => {
                  setReviewText(e.target.value);
                  if (reviewError) setReviewError(null);
                }}
              />
            ) : (
              <Textarea
                label="Rejection Reason"
                required
                minLength={3}
                maxLength={500}
                placeholder="Explain why this regularization request cannot be approved..."
                value={reviewText}
                disabled={isSubmittingReview}
                onChange={(e) => {
                  setReviewText(e.target.value);
                  if (reviewError) setReviewError(null);
                }}
              />
            )}

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSubmittingReview}
                onClick={handleCloseReview}
              >
                Cancel
              </Button>
              {reviewIntent.action === "approve" ? (
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSubmittingReview}
                  className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {isSubmittingReview ? (
                    <>
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden="true"
                      />
                      Approving...
                    </>
                  ) : (
                    <>
                      <CheckCircle2
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      Confirm Approval
                    </>
                  )}
                </Button>
              ) : (
                <Button
                  type="submit"
                  variant="destructive"
                  size="sm"
                  disabled={
                    isSubmittingReview || reviewText.trim().length < 3
                  }
                  className="gap-1.5"
                >
                  {isSubmittingReview ? (
                    <>
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden="true"
                      />
                      Rejecting...
                    </>
                  ) : (
                    <>
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Confirm Rejection
                    </>
                  )}
                </Button>
              )}
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
