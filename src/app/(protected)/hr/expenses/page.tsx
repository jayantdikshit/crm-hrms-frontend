"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useHrmsEligibility } from "@/hooks/useHrmsEligibility";
import {
  normalizeSearchTerm,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import { ORG_LIST_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import { clampQueuePage } from "@/features/dashboard/managerDashboardUtils";
import { DataTable } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/error/apiError";
import { formatIsoDateToDDMMYYYY } from "@/schemas/date.utils";
import {
  expenseKeys,
  fetchExpenseReceiptDownloadUrl,
  listHrExpenses,
  listHrPendingExpenses,
} from "@/features/hr/expenses/expensesService";
import type {
  ExpenseCategory,
  ExpenseItem,
  ExpenseSortField,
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
  ExpenseDetailModal,
  EXPENSE_STATUS_BADGE_VARIANTS,
} from "@/features/hr/expenses/components/ExpenseDetailModal";
import { HrExpenseDecisionModal } from "@/features/hr/expenses/components/HrExpenseDecisionModal";
import { ReimburseExpenseModal } from "@/features/hr/expenses/components/ReimburseExpenseModal";
import { PERMISSIONS } from "@/lib/permissions/permissions";

type HrExpensesTab = "directory" | "pending";

const SERVER_SORTABLE_COLUMNS = new Set<string>([
  "title",
  "category",
  "expenseDate",
  "amount",
  "status",
]);

function isValidExpenseStatus(value: string | null): value is ExpenseStatus {
  return Boolean(
    value && (EXPENSE_STATUSES as readonly string[]).includes(value),
  );
}

function isValidExpenseCategory(value: string | null): value is ExpenseCategory {
  return Boolean(
    value && (EXPENSE_CATEGORIES as readonly string[]).includes(value),
  );
}

function HrExpensesPageContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const {
    isAuthenticated,
    isLoading: isAuthLoading,
    isSuperAdmin,
    hasPermission,
  } = useAuth();
  const { employeeProfile, isChecking: isEligibilityChecking } =
    useHrmsEligibility();

  const canViewDirectory =
    isSuperAdmin || hasPermission(PERMISSIONS.EXPENSES_VIEW);
  const canHrApprove =
    isSuperAdmin || hasPermission(PERMISSIONS.EXPENSES_HR_APPROVE);
  const canReimburse =
    isSuperAdmin || hasPermission(PERMISSIONS.EXPENSES_REIMBURSE);
  const hasAnyHrExpenseAccess =
    canViewDirectory || canHrApprove || canReimburse;

  const urlTabParam = searchParams.get("tab");
  const urlStatusParam = searchParams.get("status");
  const urlCategoryParam = searchParams.get("category");
  const urlSearchParam = searchParams.get("search") ?? "";
  const urlStartDateParam = searchParams.get("startDate") ?? "";
  const urlEndDateParam = searchParams.get("endDate") ?? "";
  const urlEmployeeIdParam = searchParams.get("employeeId") ?? "";

  const initialTab: HrExpensesTab = React.useMemo(() => {
    if (urlTabParam === "pending" && canHrApprove) return "pending";
    if (!canViewDirectory && canHrApprove) return "pending";
    return "directory";
  }, [urlTabParam, canHrApprove, canViewDirectory]);

  const [activeTab, setActiveTab] = React.useState<HrExpensesTab>(initialTab);
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState<number>(20);
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [statusFilter, setStatusFilter] = React.useState<string>(
    isValidExpenseStatus(urlStatusParam) ? urlStatusParam : "",
  );
  const [categoryFilter, setCategoryFilter] = React.useState<string>(
    isValidExpenseCategory(urlCategoryParam) ? urlCategoryParam : "",
  );
  const [startDate, setStartDate] = React.useState<string>(urlStartDateParam);
  const [endDate, setEndDate] = React.useState<string>(urlEndDateParam);
  const [employeeIdFilter, setEmployeeIdFilter] =
    React.useState<string>(urlEmployeeIdParam);
  const [searchInput, setSearchInput] = React.useState<string>(urlSearchParam);
  const handleDebouncedSearchSettled = React.useCallback(() => {
    setPage(1);
  }, []);
  const [debouncedSearch, setDebouncedSearch] = useDebouncedValue(
    searchInput,
    300,
    {
      normalize: normalizeSearchTerm,
      onSettledChange: handleDebouncedSearchSettled,
    },
  );
  const lastInternalQsRef = React.useRef<string | null>(null);

  // Sync URL search params on external deep-link navigation without clobbering sibling local filters
  React.useEffect(() => {
    const currentQs = searchParams.toString();
    if (lastInternalQsRef.current !== null && lastInternalQsRef.current === currentQs) {
      lastInternalQsRef.current = null;
      return;
    }
    lastInternalQsRef.current = null;

    if (urlTabParam === "pending" && canHrApprove) {
      setActiveTab("pending");
    } else if (urlTabParam === "directory" && canViewDirectory) {
      setActiveTab("directory");
    } else if (!canViewDirectory && canHrApprove) {
      setActiveTab("pending");
    }
    setStatusFilter(isValidExpenseStatus(urlStatusParam) ? urlStatusParam : "");
    setCategoryFilter(
      isValidExpenseCategory(urlCategoryParam) ? urlCategoryParam : "",
    );
    setSearchInput(urlSearchParam);
    setDebouncedSearch(urlSearchParam);
    setStartDate(urlStartDateParam);
    setEndDate(urlEndDateParam);
    setEmployeeIdFilter(urlEmployeeIdParam);
    setPage(1);
  }, [
    searchParams,
    urlTabParam,
    urlStatusParam,
    urlCategoryParam,
    urlSearchParam,
    urlStartDateParam,
    urlEndDateParam,
    urlEmployeeIdParam,
    canHrApprove,
    canViewDirectory,
    setDebouncedSearch,
  ]);

  const [detailTarget, setDetailTarget] = React.useState<ExpenseItem | null>(
    null,
  );
  const [decisionModalState, setDecisionModalState] = React.useState<{
    expense: ExpenseItem;
    decision: "APPROVE" | "REJECT";
  } | null>(null);
  const [reimburseTarget, setReimburseTarget] =
    React.useState<ExpenseItem | null>(null);
  const [downloadingId, setDownloadingId] = React.useState<string | null>(null);

  const invalidDateRange =
    Boolean(startDate && endDate) && startDate > endDate;

  const isQueryEnabled = Boolean(
    isAuthenticated &&
      !isAuthLoading &&
      !isEligibilityChecking &&
      !invalidDateRange &&
      ((activeTab === "directory" && canViewDirectory) ||
        (activeTab === "pending" && canHrApprove)),
  );

  const activeSort = sorting[0];
  const sortBy =
    activeSort && SERVER_SORTABLE_COLUMNS.has(activeSort.id)
      ? (activeSort.id as ExpenseSortField)
      : undefined;
  const sortOrder = sortBy
    ? activeSort.desc
      ? ("desc" as const)
      : ("asc" as const)
    : undefined;

  const directoryParams = React.useMemo(
    () => ({
      page,
      limit,
      ...(statusFilter ? { status: statusFilter as ExpenseStatus } : {}),
      ...(categoryFilter ? { category: categoryFilter as ExpenseCategory } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
      ...(employeeIdFilter ? { employeeId: employeeIdFilter } : {}),
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      ...(sortBy ? { sortBy, sortOrder } : {}),
    }),
    [
      page,
      limit,
      statusFilter,
      categoryFilter,
      startDate,
      endDate,
      employeeIdFilter,
      debouncedSearch,
      sortBy,
      sortOrder,
    ],
  );

  const pendingQueueParams = React.useMemo(
    () => ({
      page,
      limit,
      ...(categoryFilter ? { category: categoryFilter as ExpenseCategory } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
      ...(employeeIdFilter ? { employeeId: employeeIdFilter } : {}),
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      ...(sortBy ? { sortBy, sortOrder } : {}),
    }),
    [
      page,
      limit,
      categoryFilter,
      startDate,
      endDate,
      employeeIdFilter,
      debouncedSearch,
      sortBy,
      sortOrder,
    ],
  );

  const directoryQuery = useQuery({
    queryKey: expenseKeys.hrList(directoryParams),
    queryFn: ({ signal }) => listHrExpenses(directoryParams, { signal }),
    enabled: isQueryEnabled && activeTab === "directory" && canViewDirectory,
    placeholderData: keepPreviousData,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  const pendingQuery = useQuery({
    queryKey: expenseKeys.hrPendingList(pendingQueueParams),
    queryFn: ({ signal }) =>
      listHrPendingExpenses(pendingQueueParams, { signal }),
    enabled: isQueryEnabled && activeTab === "pending" && canHrApprove,
    placeholderData: keepPreviousData,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  const activeQuery = activeTab === "pending" ? pendingQuery : directoryQuery;
  const claims = activeQuery.data?.data ?? [];
  const meta = React.useMemo(
    () =>
      activeQuery.data?.meta ?? {
        total: 0,
        page,
        limit,
        totalPages: 0,
      },
    [activeQuery.data?.meta, page, limit],
  );

  React.useEffect(() => {
    if (activeQuery.isFetching) return;
    const clamped = clampQueuePage(page, meta.totalPages);
    if (clamped !== page) {
      setPage(clamped);
    }
  }, [activeQuery.isFetching, meta.totalPages, page]);

  const syncUrlParams = React.useCallback(
    (next: {
      tab?: HrExpensesTab;
      status?: string;
      category?: string;
    }) => {
      const params = new URLSearchParams();
      const targetTab = next.tab ?? activeTab;
      const nextStatus =
        next.status !== undefined ? next.status : statusFilter;
      const nextCat =
        next.category !== undefined ? next.category : categoryFilter;
      if (targetTab === "pending") {
        params.set("tab", "pending");
      } else if (nextStatus) {
        params.set("status", nextStatus);
      }
      if (nextCat) {
        params.set("category", nextCat);
      }
      if (debouncedSearch) {
        params.set("search", debouncedSearch);
      }
      if (startDate) {
        params.set("startDate", startDate);
      }
      if (endDate) {
        params.set("endDate", endDate);
      }
      if (employeeIdFilter) {
        params.set("employeeId", employeeIdFilter);
      }
      const qs = params.toString();
      lastInternalQsRef.current = qs;
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [
      activeTab,
      statusFilter,
      categoryFilter,
      debouncedSearch,
      startDate,
      endDate,
      employeeIdFilter,
      pathname,
      router,
    ],
  );

  const handleTabChange = (nextTab: HrExpensesTab) => {
    if (nextTab === activeTab) return;
    setActiveTab(nextTab);
    setPage(1);
    syncUrlParams({ tab: nextTab });
  };

  const handleResetFilters = () => {
    setStatusFilter("");
    setCategoryFilter("");
    setStartDate("");
    setEndDate("");
    setEmployeeIdFilter("");
    setSearchInput("");
    setDebouncedSearch("");
    setSorting([]);
    setPage(1);
    const qs = activeTab === "pending" ? "tab=pending" : "";
    lastInternalQsRef.current = qs;
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const handlePageChange = React.useCallback((nextIndex: number) => {
    setPage(nextIndex + 1);
  }, []);

  const handlePageSizeChange = React.useCallback((nextSize: number) => {
    setLimit(Math.min(100, Math.max(1, nextSize)));
    setPage(1);
  }, []);

  const handleSortingChange = React.useCallback((next: SortingState) => {
    setSorting(next.slice(0, 1));
    setPage(1);
  }, []);

  const handleDownloadReceipt = React.useCallback(
    async (claim: ExpenseItem) => {
      if (!claim.receipt || downloadingId === claim.id) return;
      setDownloadingId(claim.id);
      try {
        const info = await fetchExpenseReceiptDownloadUrl(claim.id);
        window.open(info.url, "_blank", "noopener,noreferrer");
      } catch (err) {
        toast.error(getErrorMessage(err, "Unable to fetch receipt download URL."));
      } finally {
        setDownloadingId(null);
      }
    },
    [downloadingId],
  );

  const isOwnClaim = React.useCallback(
    (claim: ExpenseItem) =>
      Boolean(employeeProfile?.id && claim.employeeId === employeeProfile.id),
    [employeeProfile?.id],
  );

  const renderRowDecisionActions = React.useCallback(
    (claim: ExpenseItem) => {
      const selfClaim = isOwnClaim(claim);
      return (
        <>
          {claim.status === "PENDING_HR_APPROVAL" && canHrApprove && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={selfClaim}
                title={
                  selfClaim
                    ? "Self-approval of your own expense claim is prohibited"
                    : "Approve expense claim (HR)"
                }
                onClick={() =>
                  setDecisionModalState({ expense: claim, decision: "APPROVE" })
                }
                className="h-7 px-2 text-xs gap-1 text-emerald-700 border-emerald-500/40 hover:bg-emerald-500/10"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={selfClaim}
                title={
                  selfClaim
                    ? "Self-rejection of your own expense claim is prohibited"
                    : "Reject expense claim (HR)"
                }
                onClick={() =>
                  setDecisionModalState({ expense: claim, decision: "REJECT" })
                }
                className="h-7 px-2 text-xs gap-1 text-destructive border-destructive/40 hover:bg-destructive/10"
              >
                <XCircle className="h-3.5 w-3.5" />
                Reject
              </Button>
            </>
          )}
          {claim.status === "APPROVED" && canReimburse && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={selfClaim}
              title={
                selfClaim
                  ? "Self-reimbursement is prohibited"
                  : "Record payout and mark PAID"
              }
              onClick={() => setReimburseTarget(claim)}
              className="h-7 px-2 text-xs gap-1 text-primary border-primary/40 hover:bg-primary/10"
            >
              <Banknote className="h-3.5 w-3.5" />
              Mark Paid
            </Button>
          )}
        </>
      );
    },
    [canHrApprove, canReimburse, isOwnClaim],
  );

  const columns = React.useMemo<ColumnDef<ExpenseItem, unknown>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        enableSorting: false,
        meta: {
          headerClassName: "w-[18%]",
          cellClassName: "max-w-[170px]",
        },
        cell: ({ row }) => {
          const item = row.original;
          const empName = item.employeeName || "Employee";
          const codeAndBranch = [
            item.employeeCode || item.employeeId.slice(-8),
            item.branchName,
          ]
            .filter(Boolean)
            .join(" • ");
          return (
            <div className="min-w-0 max-w-[160px]">
              <p
                className="text-xs font-semibold text-foreground truncate"
                title={empName}
              >
                {empName}
              </p>
              <p
                className="text-[11px] text-muted-foreground font-mono truncate"
                title={codeAndBranch}
              >
                {codeAndBranch}
              </p>
            </div>
          );
        },
      },
      {
        id: "title",
        accessorKey: "title",
        header: "Claim",
        enableSorting: true,
        meta: {
          headerClassName: "w-[22%]",
          cellClassName: "max-w-[215px]",
        },
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="min-w-[115px] max-w-[205px]">
              <p
                className="text-xs font-semibold text-foreground truncate"
                title={item.title}
              >
                {item.title}
              </p>
              {item.description ? (
                <p
                  className="text-[11px] text-muted-foreground truncate"
                  title={item.description}
                >
                  {item.description}
                </p>
              ) : null}
            </div>
          );
        },
      },
      {
        id: "category",
        accessorKey: "category",
        header: "Category",
        enableSorting: true,
        meta: {
          headerClassName: "w-[11%]",
          cellClassName: "max-w-[110px]",
        },
        cell: ({ row }) => {
          const category = row.original.category as ExpenseCategoryValue;
          const label = EXPENSE_CATEGORY_LABELS[category] || category;
          return (
            <span
              className="block max-w-[100px] truncate text-xs text-foreground font-medium"
              title={label}
            >
              {label}
            </span>
          );
        },
      },
      {
        id: "expenseDate",
        accessorKey: "expenseDate",
        header: "Expense Date",
        enableSorting: true,
        meta: {
          headerClassName: "whitespace-nowrap w-[10%]",
          cellClassName: "whitespace-nowrap",
        },
        cell: ({ row }) => (
          <span className="text-xs font-mono text-muted-foreground whitespace-nowrap">
            {formatIsoDateToDDMMYYYY(row.original.expenseDate)}
          </span>
        ),
      },
      {
        id: "amount",
        accessorKey: "amount",
        header: "Amount",
        enableSorting: true,
        meta: {
          headerClassName: "whitespace-nowrap w-[10%]",
          cellClassName: "whitespace-nowrap",
        },
        cell: ({ row }) => (
          <span className="text-xs font-semibold font-mono text-foreground whitespace-nowrap">
            {row.original.currency} {row.original.amount}
          </span>
        ),
      },
      {
        id: "status",
        accessorKey: "status",
        header: "Status",
        enableSorting: true,
        meta: {
          headerClassName: "whitespace-nowrap w-[13%]",
          cellClassName: "whitespace-nowrap",
        },
        cell: ({ row }) => {
          const st = row.original.status;
          return (
            <Badge
              variant={EXPENSE_STATUS_BADGE_VARIANTS[st]}
              className="px-2 py-0.5 text-[10px] whitespace-nowrap"
            >
              {EXPENSE_STATUS_LABELS[st] || st}
            </Badge>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-right">Actions</div>,
        enableSorting: false,
        meta: {
          headerClassName: "text-right whitespace-nowrap w-[1%]",
          cellClassName: "text-right whitespace-nowrap",
        },
        cell: ({ row }) => {
          const claim = row.original;
          const isDownloading = downloadingId === claim.id;

          return (
            <div className="inline-flex items-center justify-end gap-1 whitespace-nowrap">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setDetailTarget(claim)}
                className="h-7 px-2 text-xs gap-1 shrink-0"
                title="View expense details"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                View
              </Button>

              {claim.receipt && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => handleDownloadReceipt(claim)}
                  disabled={isDownloading}
                  className="h-7 px-1.5 text-xs gap-1 shrink-0"
                  title={`Download receipt: ${claim.receipt.fileName}`}
                  aria-label={`Download receipt for ${claim.title}`}
                >
                  {isDownloading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Receipt
                </Button>
              )}

              {renderRowDecisionActions(claim)}
            </div>
          );
        },
      },
    ],
    [downloadingId, handleDownloadReceipt, renderRowDecisionActions],
  );

  if (!isAuthLoading && !isEligibilityChecking && !hasAnyHrExpenseAccess) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardContent className="p-6 flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h1 className="text-base font-semibold text-foreground">
                HR Expense Access Required
              </h1>
              <p className="text-sm text-muted-foreground">
                You do not have HR expense permissions to review organization
                expense claims.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const hasActiveFilters = Boolean(
    (activeTab === "directory" && statusFilter) ||
      categoryFilter ||
      startDate ||
      endDate ||
      employeeIdFilter ||
      searchInput.trim() ||
      sorting.length > 0,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Receipt className="h-6 w-6 text-primary" />
            HR Expense Management
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Review employee expense claims across the organization, approve or
            reject HR-stage claims, and record reimbursement payouts.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => activeQuery.refetch()}
            disabled={activeQuery.isFetching}
            className="gap-1.5"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${activeQuery.isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </div>
      </div>

      {/* Tabs */}
      {(canViewDirectory || canHrApprove) && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border pb-2">
          {canViewDirectory && (
            <Button
              type="button"
              size="sm"
              variant={activeTab === "directory" ? "default" : "ghost"}
              onClick={() => handleTabChange("directory")}
            >
              All Expense Claims
            </Button>
          )}
          {canHrApprove && (
            <Button
              type="button"
              size="sm"
              variant={activeTab === "pending" ? "default" : "ghost"}
              onClick={() => handleTabChange("pending")}
            >
              Pending HR Approval Queue
            </Button>
          )}
        </div>
      )}

      {/* Filters */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Filters</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="hr-expenses-search"
                className="block text-[11px] font-medium text-muted-foreground"
              >
                Search
              </label>
              <Input
                id="hr-expenses-search"
                type="search"
                placeholder="Search employee name, code, title, or description..."
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                }}
                aria-label="Search HR expenses"
              />
            </div>

            {activeTab === "directory" && (
              <div className="space-y-1">
                <label
                  htmlFor="hr-expenses-status"
                  className="block text-[11px] font-medium text-muted-foreground"
                >
                  Status
                </label>
                <Select
                  id="hr-expenses-status"
                  value={statusFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setStatusFilter(val);
                    setPage(1);
                    syncUrlParams({ status: val });
                  }}
                  aria-label="Filter by expense status"
                >
                  <option value="">All Statuses</option>
                  {EXPENSE_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {EXPENSE_STATUS_LABELS[st]}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <div className="space-y-1">
              <label
                htmlFor="hr-expenses-category"
                className="block text-[11px] font-medium text-muted-foreground"
              >
                Category
              </label>
              <Select
                id="hr-expenses-category"
                value={categoryFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setCategoryFilter(val);
                  setPage(1);
                  syncUrlParams({ category: val });
                }}
                aria-label="Filter by expense category"
              >
                <option value="">All Categories</option>
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {EXPENSE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="hr-expenses-start-date"
                className="block text-[11px] font-medium text-muted-foreground"
              >
                From Date
              </label>
              <Input
                id="hr-expenses-start-date"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
                aria-label="Expense filter from date"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="hr-expenses-end-date"
                className="block text-[11px] font-medium text-muted-foreground"
              >
                To Date
              </label>
              <Input
                id="hr-expenses-end-date"
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
                aria-label="Expense filter to date"
              />
            </div>
          </div>

          {invalidDateRange && (
            <p
              role="alert"
              className="text-xs text-destructive flex items-center gap-1.5"
            >
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
              From Date cannot be after To Date.
            </p>
          )}

          {hasActiveFilters && (
            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="gap-1.5 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Filters
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Main Table Card */}
      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base font-semibold">
              {activeTab === "pending"
                ? "Pending HR Approval Claims"
                : "Organization Expense Claims"}
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-0.5">
              {meta.total} {meta.total === 1 ? "claim" : "claims"} found
              {activeQuery.isFetching && !activeQuery.isLoading ? (
                <span className="ml-2 inline-flex items-center gap-1 text-primary">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Updating...
                </span>
              ) : null}
            </p>
          </div>
        </CardHeader>

        <CardContent className="p-3 sm:p-4">
          {!canViewDirectory && !canHrApprove && canReimburse ? (
            <div className="rounded-md border border-border bg-muted/30 px-4 py-6 text-sm text-muted-foreground">
              Reimbursement access (<code className="text-xs">expenses.reimburse</code>) is active, but browsing expense claims requires either <code className="text-xs">expenses.view</code> or <code className="text-xs">expenses.hr_approve</code>.
            </div>
          ) : activeQuery.isError ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-4 py-4 flex items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 text-sm text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  {getErrorMessage(
                    activeQuery.error,
                    "Unable to load HR expense claims.",
                  )}
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => activeQuery.refetch()}
                className="gap-1.5 shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </Button>
            </div>
          ) : (
            <DataTable
              columns={columns}
              data={claims}
              isLoading={activeQuery.isLoading}
              isUpdating={activeQuery.isFetching && !activeQuery.isLoading}
              totalCount={meta.total}
              pageIndex={Math.max(0, page - 1)}
              pageSize={limit}
              showRangeSummary
              hideWhenEmpty
              manualSorting
              sorting={sorting}
              onSortingChange={handleSortingChange}
              onPageChange={handlePageChange}
              onPageSizeChange={handlePageSizeChange}
              getRowId={(row) => row.id}
              tableClassName="w-full min-w-[820px] xl:min-w-0"
              headerCellClassName="px-2.5 py-2.5 text-[11px]"
              bodyCellClassName="px-2.5 py-2"
              emptyMessage={
                debouncedSearch
                  ? `No expense claims match "${debouncedSearch}".`
                  : hasActiveFilters
                    ? "No expense claims match your current filters."
                    : activeTab === "pending"
                      ? "No expense claims are currently awaiting HR approval."
                      : "No expense claims recorded in the organization yet."
              }
            />
          )}
        </CardContent>
      </Card>

      <ExpenseDetailModal
        isOpen={Boolean(detailTarget)}
        expense={detailTarget}
        mode="hr"
        onClose={() => setDetailTarget(null)}
        renderFooterActions={(record) => renderRowDecisionActions(record)}
      />

      <HrExpenseDecisionModal
        isOpen={Boolean(decisionModalState)}
        expense={decisionModalState?.expense ?? null}
        decision={decisionModalState?.decision ?? "APPROVE"}
        onClose={() => setDecisionModalState(null)}
        onSuccess={(updated) => {
          if (detailTarget?.id === updated.id) {
            setDetailTarget(updated);
          }
        }}
      />

      <ReimburseExpenseModal
        isOpen={Boolean(reimburseTarget)}
        expense={reimburseTarget}
        onClose={() => setReimburseTarget(null)}
        onSuccess={(updated) => {
          if (detailTarget?.id === updated.id) {
            setDetailTarget(updated);
          }
        }}
      />
    </div>
  );
}

export default function HrExpensesPage() {
  return (
    <React.Suspense
      fallback={
        <div className="p-6 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading HR expense workspace...
        </div>
      }
    >
      <HrExpensesPageContent />
    </React.Suspense>
  );
}
