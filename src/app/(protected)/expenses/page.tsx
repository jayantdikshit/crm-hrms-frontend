"use client";

import * as React from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Download,
  Eye,
  FileText,
  Loader2,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useHrmsEligibility } from "@/hooks/useHrmsEligibility";
import {
  normalizeSearchTerm,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import { ORG_LIST_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import { DataTable } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  employeeDashboardKeys,
  getEmployeeDashboard,
} from "@/features/dashboard/dashboardService";
import { formatIsoDateToDDMMYYYY } from "@/schemas/date.utils";
import {
  expenseKeys,
  fetchExpenseReceiptDownloadUrl,
  listMyExpenses,
} from "@/features/hr/expenses/expensesService";
import type {
  ExpenseCategory,
  ExpenseItem,
  ExpenseStatus,
} from "@/features/hr/expenses/types";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  EXPENSE_STATUSES,
  EXPENSE_STATUS_LABELS,
  type ExpenseCategoryValue,
} from "@/schemas/expense.schema";
import {
  EXPENSE_STATUS_BADGE_VARIANTS,
  ExpenseDetailModal,
} from "@/features/hr/expenses/components/ExpenseDetailModal";
import { ExpenseFormModal } from "@/features/hr/expenses/components/ExpenseFormModal";
import { CancelExpenseModal } from "@/features/hr/expenses/components/CancelExpenseModal";

export default function MyExpensesPage() {
  const { user, hasPermission } = useAuth();
  const { isChecking: isCheckingEligibility, restrictionReason } =
    useHrmsEligibility();

  const isPendingApproval = restrictionReason === "PENDING_APPROVAL";
  const isSeparated = restrictionReason === "OFFBOARDED";

  const canViewOwn = hasPermission("expenses.view_own") && !isPendingApproval;
  const canCreate =
    hasPermission("expenses.create") && !isPendingApproval && !isSeparated;
  const canEdit =
    hasPermission("expenses.edit") && !isPendingApproval && !isSeparated;
  const canDelete =
    hasPermission("expenses.delete") && !isPendingApproval && !isSeparated;

  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(20);
  const [searchInput, setSearchInput] = React.useState("");
  const handleDebouncedSearch = React.useCallback(() => {
    setPage(1);
  }, []);
  const [debouncedSearch, setDebouncedSearch] = useDebouncedValue(
    searchInput,
    300,
    {
      normalize: normalizeSearchTerm,
      onSettledChange: handleDebouncedSearch,
    },
  );
  const [statusFilter, setStatusFilter] = React.useState<ExpenseStatus | "">("");
  const [categoryFilter, setCategoryFilter] = React.useState<
    ExpenseCategory | ""
  >("");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");

  const [formModalOpen, setFormModalOpen] = React.useState(false);
  const [editingExpense, setEditingExpense] =
    React.useState<ExpenseItem | null>(null);
  const [detailExpense, setDetailExpense] = React.useState<ExpenseItem | null>(
    null,
  );
  const [cancellingExpense, setCancellingExpense] =
    React.useState<ExpenseItem | null>(null);
  const [downloadingId, setDownloadingId] = React.useState<string | null>(null);

  const queryParams = React.useMemo(
    () => ({
      page,
      limit,
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(categoryFilter ? { category: categoryFilter } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
    }),
    [
      page,
      limit,
      statusFilter,
      categoryFilter,
      startDate,
      endDate,
      debouncedSearch,
    ],
  );

  const invalidDateRange =
    Boolean(startDate) && Boolean(endDate) && startDate > endDate;

  const {
    data: expensesRes,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: expenseKeys.myList(user?.id, queryParams),
    queryFn: ({ signal }) => listMyExpenses(queryParams, { signal }),
    enabled: !isCheckingEligibility && canViewOwn && !invalidDateRange,
    placeholderData: keepPreviousData,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  const {
    data: essDashboard,
    isLoading: isSummaryLoading,
    isFetching: isSummaryFetching,
    refetch: refetchSummary,
  } = useQuery({
    queryKey: employeeDashboardKeys.detail(user?.id),
    queryFn: ({ signal }) => getEmployeeDashboard({ signal }),
    enabled: !isCheckingEligibility && canViewOwn,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  const claims = React.useMemo(
    () => expensesRes?.data ?? [],
    [expensesRes?.data],
  );
  const meta = React.useMemo(
    () =>
      expensesRes?.meta ?? {
        total: 0,
        page,
        limit,
        totalPages: 0,
      },
    [expensesRes?.meta, page, limit],
  );

  React.useEffect(() => {
    if (!isFetching && meta.totalPages > 0 && page > meta.totalPages) {
      setPage(meta.totalPages);
    }
  }, [isFetching, meta.totalPages, page]);

  const datasetSummary = React.useMemo(() => {
    const exp = essDashboard?.expenses;
    if (!exp) return null;
    const approvedAndPaid = exp.approvedCount + exp.reimbursedCount;
    const rejected = Math.max(
      0,
      exp.totalCount - (exp.pendingCount + approvedAndPaid),
    );
    return {
      totalCount: exp.totalCount,
      pendingCount: exp.pendingCount,
      approvedAndPaidCount: approvedAndPaid,
      rejectedCount: rejected,
    };
  }, [essDashboard?.expenses]);

  const handleQuickReceiptDownload = React.useCallback(
    async (item: ExpenseItem) => {
      if (!item.receipt || downloadingId) return;
      setDownloadingId(item.id);
      try {
        const info = await fetchExpenseReceiptDownloadUrl(item.id);
        if (!info?.url) {
          throw new Error("Signed download URL was not returned.");
        }
        window.open(info.url, "_blank", "noopener,noreferrer");
        toast.success(`Opened receipt: ${info.fileName}`);
      } catch (err: unknown) {
        toast.error("Failed to download receipt", {
          description: getErrorMessage(
            err,
            "Receipt download failed. Please try again.",
          ),
        });
      } finally {
        setDownloadingId(null);
      }
    },
    [downloadingId],
  );

  const hasActiveFilters = Boolean(
    searchInput || statusFilter || categoryFilter || startDate || endDate,
  );

  const resetFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setStatusFilter("");
    setCategoryFilter("");
    setStartDate("");
    setEndDate("");
    setPage(1);
  };

  const columns = React.useMemo<ColumnDef<ExpenseItem, unknown>[]>(
    () => [
      {
        id: "expenseDate",
        header: "Date",
        enableSorting: false,
        meta: {
          headerClassName: "w-[100px]",
        },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-foreground whitespace-nowrap">
            {formatIsoDateToDDMMYYYY(row.original.expenseDate)}
          </span>
        ),
      },
      {
        id: "title",
        header: "Claim",
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const catLabel =
            EXPENSE_CATEGORY_LABELS[item.category as ExpenseCategoryValue] ??
            item.category;
          return (
            <div className="space-y-0.5 min-w-[180px] max-w-[320px]">
              <p className="text-xs font-semibold text-foreground truncate">
                {item.title}
              </p>
              <p className="text-[11px] text-muted-foreground truncate">{catLabel}</p>
            </div>
          );
        },
      },
      {
        id: "amount",
        header: "Amount",
        enableSorting: false,
        meta: {
          headerClassName: "w-[120px]",
        },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-foreground whitespace-nowrap">
            {row.original.currency} {row.original.amount}
          </span>
        ),
      },
      {
        id: "receipt",
        header: "Receipt",
        enableSorting: false,
        meta: {
          headerClassName: "w-[160px]",
        },
        cell: ({ row }) => {
          const item = row.original;
          if (!item.receipt) {
            return (
              <span className="text-[11px] text-muted-foreground">None</span>
            );
          }
          return (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={downloadingId === item.id}
              onClick={() => handleQuickReceiptDownload(item)}
              className="h-7 px-2 gap-1 text-xs text-primary"
              title={`Download ${item.receipt.fileName}`}
            >
              {downloadingId === item.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span className="max-w-[90px] truncate">
                {item.receipt.fileName}
              </span>
            </Button>
          );
        },
      },
      {
        id: "status",
        header: "Status",
        enableSorting: false,
        meta: {
          headerClassName: "w-[140px]",
        },
        cell: ({ row }) => {
          const st = row.original.status;
          return (
            <Badge
              variant={EXPENSE_STATUS_BADGE_VARIANTS[st]}
              className="text-[10px] whitespace-nowrap"
            >
              {EXPENSE_STATUS_LABELS[st] ?? st}
            </Badge>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-right">Actions</div>,
        enableSorting: false,
        meta: {
          headerClassName: "w-[180px] text-right",
        },
        cell: ({ row }) => {
          const item = row.original;
          const isMutable = item.status === "PENDING_MANAGER_APPROVAL";
          return (
            <div className="flex items-center justify-end gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 gap-1 text-xs"
                onClick={() => setDetailExpense(item)}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Details
              </Button>
              {canEdit && isMutable && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  title="Edit expense claim"
                  aria-label={`Edit ${item.title}`}
                  onClick={() => {
                    setEditingExpense(item);
                    setFormModalOpen(true);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              )}
              {canDelete && isMutable && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                  title="Cancel expense claim"
                  aria-label={`Cancel ${item.title}`}
                  onClick={() => setCancellingExpense(item)}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [canEdit, canDelete, downloadingId, handleQuickReceiptDownload],
  );

  if (isCheckingEligibility) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>Loading expense workspace...</span>
      </div>
    );
  }

  if (isPendingApproval) {
    return (
      <div className="py-12 flex items-center justify-center">
        <Card className="max-w-lg w-full p-6 border-amber-500/30 bg-amber-500/5 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-full bg-amber-500/15 text-amber-600 flex items-center justify-center">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-foreground">
              Expenses Disabled While Onboarding Is Pending Approval
            </h1>
            <p className="text-xs text-muted-foreground">
              Your employee onboarding is pending HR approval. Expense claims
              unlock once your employment status becomes active.
            </p>
          </div>
          <div className="flex justify-center gap-2">
            <Button asChild size="sm">
              <Link href="/onboarding">Complete My Onboarding</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/">Return to Dashboard</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Receipt className="h-5 w-5 text-primary" aria-hidden="true" />
            My Expenses
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Submit reimbursable expense claims, upload receipts, and track
            manager and HR approvals.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canViewOwn && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void refetch();
                void refetchSummary();
              }}
              disabled={isFetching || isSummaryFetching}
              className="gap-1.5"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isFetching || isSummaryFetching ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Refresh
            </Button>
          )}
          {canCreate && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingExpense(null);
                setFormModalOpen(true);
              }}
              className="gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Submit Expense
            </Button>
          )}
        </div>
      </div>

      {isSeparated && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs flex items-start gap-2.5">
          <FileText className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-foreground">
              Separated Account — Read-Only Historical Expense Access
            </p>
            <p className="text-muted-foreground mt-0.5">
              You can inspect past expense claims and download receipts, while
              new submissions, edits, and cancellations are disabled.
            </p>
          </div>
        </div>
      )}

      {!canViewOwn && !canCreate ? (
        <Card className="p-6 text-center text-xs text-muted-foreground">
          You do not have permission to view or submit personal expense claims.
        </Card>
      ) : (
        <>
          {canViewOwn && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Card className="p-4 border-border">
                <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                  Total Claims
                </p>
                <p className="text-2xl font-extrabold text-foreground mt-1.5 tabular-nums">
                  {datasetSummary
                    ? datasetSummary.totalCount
                    : isSummaryLoading
                      ? "—"
                      : meta.total}
                </p>
              </Card>
              <Card className="p-4 border-border">
                <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                  Pending Approval
                </p>
                <p className="text-2xl font-extrabold text-amber-600 mt-1.5 tabular-nums">
                  {datasetSummary ? datasetSummary.pendingCount : "—"}
                </p>
              </Card>
              <Card className="p-4 border-border">
                <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                  Approved / Paid
                </p>
                <p className="text-2xl font-extrabold text-emerald-600 mt-1.5 tabular-nums">
                  {datasetSummary ? datasetSummary.approvedAndPaidCount : "—"}
                </p>
              </Card>
              <Card className="p-4 border-border">
                <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                  Rejected
                </p>
                <p className="text-2xl font-extrabold text-rose-600 mt-1.5 tabular-nums">
                  {datasetSummary ? datasetSummary.rejectedCount : "—"}
                </p>
              </Card>
            </div>
          )}

          {canViewOwn && (
            <Card className="border-border overflow-hidden">
              <CardHeader className="pb-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-sm font-bold">
                    Expense Claims ({meta.total})
                  </CardTitle>
                  {hasActiveFilters && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={resetFilters}
                      className="h-7 px-2 gap-1 text-xs"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset Filters
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="my-expenses-search"
                      className="block text-[11px] font-medium text-muted-foreground"
                    >
                      Search
                    </label>
                    <Input
                      id="my-expenses-search"
                      type="search"
                      placeholder="Search title or description..."
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      className="h-9"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="my-expenses-status"
                      className="block text-[11px] font-medium text-muted-foreground"
                    >
                      Status
                    </label>
                    <Select
                      id="my-expenses-status"
                      value={statusFilter}
                      onChange={(e) => {
                        setStatusFilter(e.target.value as ExpenseStatus | "");
                        setPage(1);
                      }}
                      options={[
                        { value: "", label: "All Statuses" },
                        ...EXPENSE_STATUSES.map((st) => ({
                          value: st,
                          label: EXPENSE_STATUS_LABELS[st],
                        })),
                      ]}
                      className="h-9"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="my-expenses-category"
                      className="block text-[11px] font-medium text-muted-foreground"
                    >
                      Category
                    </label>
                    <Select
                      id="my-expenses-category"
                      value={categoryFilter}
                      onChange={(e) => {
                        setCategoryFilter(
                          e.target.value as ExpenseCategory | "",
                        );
                        setPage(1);
                      }}
                      options={[
                        { value: "", label: "All Categories" },
                        ...EXPENSE_CATEGORIES.map((cat) => ({
                          value: cat,
                          label: EXPENSE_CATEGORY_LABELS[cat],
                        })),
                      ]}
                      className="h-9"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="my-expenses-from-date"
                      className="block text-[11px] font-medium text-muted-foreground"
                    >
                      From Date
                    </label>
                    <Input
                      id="my-expenses-from-date"
                      type="date"
                      max={endDate || undefined}
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        setPage(1);
                      }}
                      className="h-9"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="my-expenses-to-date"
                      className="block text-[11px] font-medium text-muted-foreground"
                    >
                      To Date
                    </label>
                    <Input
                      id="my-expenses-to-date"
                      type="date"
                      min={startDate || undefined}
                      value={endDate}
                      onChange={(e) => {
                        setEndDate(e.target.value);
                        setPage(1);
                      }}
                      className="h-9"
                    />
                  </div>
                </div>
                {invalidDateRange && (
                  <p role="alert" className="text-xs text-destructive font-medium">
                    From Date cannot be later than To Date.
                  </p>
                )}
              </CardHeader>

              <CardContent className="pt-0">
                {isError ? (
                  <div
                    role="alert"
                    className="rounded-md border border-destructive/40 bg-destructive/5 px-3.5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2 text-xs text-destructive">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>
                        {getErrorMessage(
                          error,
                          "Unable to load your expense claims.",
                        )}
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => refetch()}
                    >
                      Retry
                    </Button>
                  </div>
                ) : (
                  <DataTable
                    columns={columns}
                    data={claims}
                    isLoading={isLoading}
                    isUpdating={isFetching && !isLoading}
                    totalCount={meta.total}
                    pageIndex={Math.max(0, page - 1)}
                    pageSize={limit}
                    showRangeSummary
                    hideWhenEmpty
                    onPageChange={(nextIndex) => setPage(nextIndex + 1)}
                    onPageSizeChange={(nextSize) => {
                      setLimit(nextSize);
                      setPage(1);
                    }}
                    bodyCellClassName="py-2.5"
                    emptyMessage={
                      hasActiveFilters
                        ? "No expense claims match your filters."
                        : undefined
                    }
                    emptyComponent={
                      !hasActiveFilters && (
                        <div className="flex flex-col items-center justify-center py-12 gap-3">
                          <div className="h-12 w-12 rounded-full bg-muted/50 flex items-center justify-center">
                            <Receipt className="h-6 w-6 text-muted-foreground" />
                          </div>
                          <div className="text-center space-y-1">
                            <p className="text-sm font-medium text-foreground">
                              No expense claims yet
                            </p>
                            <p className="text-xs text-muted-foreground max-w-md">
                              Submitted expense claims will appear here. Track approvals, upload receipts, and monitor reimbursement status.
                            </p>
                          </div>
                          {canCreate && (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => {
                                setEditingExpense(null);
                                setFormModalOpen(true);
                              }}
                              className="gap-1.5 mt-2"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              Submit Your First Expense
                            </Button>
                          )}
                        </div>
                      )
                    }
                    skeletonRows={4}
                  />
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}

      <ExpenseFormModal
        isOpen={formModalOpen}
        editingExpense={editingExpense}
        onClose={() => {
          setFormModalOpen(false);
          setEditingExpense(null);
        }}
      />

      <ExpenseDetailModal
        isOpen={Boolean(detailExpense)}
        expense={detailExpense}
        onClose={() => setDetailExpense(null)}
      />

      <CancelExpenseModal
        isOpen={Boolean(cancellingExpense)}
        expense={cancellingExpense}
        onClose={() => setCancellingExpense(null)}
      />
    </div>
  );
}
