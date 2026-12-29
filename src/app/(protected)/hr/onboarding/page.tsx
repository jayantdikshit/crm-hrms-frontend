"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  ClipboardCheck,
  Eye,
  Loader2,
  Mail,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  X,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import {
  ORG_SEARCH_DEBOUNCE_MS,
  normalizeSearchTerm,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import { ORG_LIST_STALE_TIME_MS, ORG_LOOKUP_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import {
  EMPLOYEES_DEFAULT_LIMIT,
  employeeKeys,
  invalidateOnboardingQueries,
  inviteEmployee,
  listEmployees,
  normalizeListEmployeesParams,
} from "@/features/hr/employees/employeesService";
import {
  formatEmployeeJoinedDate,
  getDirectoryOnboardingState,
  getEmployeeFullName,
} from "@/features/hr/employees/directoryHelpers";
import { formatEmploymentStatusLabel } from "@/features/hr/employees/onboardingReviewHelpers";
import {
  DEFAULT_QUEUE_EMPLOYMENT_FILTER,
  DEFAULT_QUEUE_ONBOARDING_FILTER,
  DEFAULT_QUEUE_SORT_BY,
  DEFAULT_QUEUE_SORT_ORDER,
  apiSortToQueueSorting,
  getOnboardingQueueCountLabel,
  getOnboardingQueueEmptyMessage,
  isAwaitingHrApprovalPreset,
  mapQueueSortingToApiSort,
} from "@/features/hr/employees/onboardingQueueHelpers";
import { getAllDepartments } from "@/features/hr/departments/departmentsService";
import { getAllDesignations } from "@/features/hr/designations/designationsService";
import { getAllBranches } from "@/features/hr/branches/branchesService";
import type {
  Employee,
  EmployeeSortField,
  EmploymentStatus,
  OnboardingStatus,
  SortOrder,
} from "@/features/hr/employees/types";
import { OnboardingReviewModal } from "@/features/hr/employees/components/OnboardingReviewModal";
import { getErrorMessage } from "@/lib/error/apiError";
import { DataTable } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

const EMPLOYMENT_BADGES: Record<
  string,
  "warning" | "success" | "secondary" | "destructive"
> = {
  pending_approval: "warning",
  active: "success",
  probation: "warning",
  notice_period: "secondary",
  resigned: "secondary",
  terminated: "destructive",
};

const VALID_ONBOARDING_FILTERS = new Set<OnboardingStatus>([
  "pending_invite",
  "invited",
  "in_progress",
  "completed",
]);
const VALID_EMPLOYMENT_FILTERS = new Set<EmploymentStatus>([
  "pending_approval",
  "active",
  "probation",
  "notice_period",
  "terminated",
  "resigned",
]);

function HrOnboardingQueuePageContent() {
  const searchParams = useSearchParams();
  const urlOnboardingParam = searchParams.get("onboardingStatus");
  const urlEmploymentParam = searchParams.get("employmentStatus");
  const hasUrlOnboarding = Boolean(
    urlOnboardingParam &&
      VALID_ONBOARDING_FILTERS.has(urlOnboardingParam as OnboardingStatus),
  );
  const hasUrlEmployment = Boolean(
    urlEmploymentParam &&
      VALID_EMPLOYMENT_FILTERS.has(urlEmploymentParam as EmploymentStatus),
  );

  const queryClient = useQueryClient();
  const { hasPermission, hasAnyPermission } = useAuth();

  const canViewQueue = hasAnyPermission(
    PERMISSIONS.EMPLOYEES_VIEW,
    PERMISSIONS.ONBOARDING_APPROVE,
  );
  const canListEmployees = hasPermission(PERMISSIONS.EMPLOYEES_VIEW);
  const canInvite = hasPermission(PERMISSIONS.EMPLOYEES_ASSIGN);
  const canViewDepartments = hasPermission(PERMISSIONS.DEPARTMENTS_VIEW);
  const canViewDesignations = hasPermission(PERMISSIONS.DESIGNATIONS_VIEW);
  const canViewBranches = hasPermission(PERMISSIONS.BRANCHES_VIEW);

  const [searchInput, setSearchInput] = React.useState("");
  const [onboardingFilter, setOnboardingFilter] = React.useState<
    OnboardingStatus | ""
  >(
    hasUrlOnboarding
      ? (urlOnboardingParam as OnboardingStatus)
      : DEFAULT_QUEUE_ONBOARDING_FILTER,
  );
  const [employmentFilter, setEmploymentFilter] = React.useState<
    EmploymentStatus | ""
  >(
    hasUrlEmployment
      ? (urlEmploymentParam as EmploymentStatus)
      : hasUrlOnboarding
        ? ""
        : DEFAULT_QUEUE_EMPLOYMENT_FILTER,
  );
  const [sortBy, setSortBy] = React.useState<EmployeeSortField>(
    DEFAULT_QUEUE_SORT_BY,
  );
  const [sortOrder, setSortOrder] = React.useState<SortOrder>(
    DEFAULT_QUEUE_SORT_ORDER,
  );
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(EMPLOYEES_DEFAULT_LIMIT);
  const [invitingId, setInvitingId] = React.useState<string | null>(null);
  const [reviewEmployee, setReviewEmployee] = React.useState<Employee | null>(
    null,
  );

  React.useEffect(() => {
    const validOnboarding = Boolean(
      urlOnboardingParam &&
        VALID_ONBOARDING_FILTERS.has(urlOnboardingParam as OnboardingStatus),
    );
    const validEmployment = Boolean(
      urlEmploymentParam &&
        VALID_EMPLOYMENT_FILTERS.has(urlEmploymentParam as EmploymentStatus),
    );
    if (validOnboarding || validEmployment) {
      setOnboardingFilter(
        validOnboarding ? (urlOnboardingParam as OnboardingStatus) : "",
      );
      setEmploymentFilter(
        validEmployment ? (urlEmploymentParam as EmploymentStatus) : "",
      );
      setPage(1);
    }
  }, [urlOnboardingParam, urlEmploymentParam]);

  const handleDebouncedSearch = React.useCallback(() => {
    setPage(1);
  }, []);

  const [debouncedSearch, setDebouncedSearchImmediate] = useDebouncedValue(
    searchInput,
    ORG_SEARCH_DEBOUNCE_MS,
    {
      normalize: normalizeSearchTerm,
      onSettledChange: handleDebouncedSearch,
    },
  );

  const queryParams = React.useMemo(
    () =>
      normalizeListEmployeesParams({
        page,
        limit,
        search: debouncedSearch,
        onboardingStatus: onboardingFilter || undefined,
        employmentStatus: employmentFilter || undefined,
        sortBy,
        sortOrder,
      }),
    [
      page,
      limit,
      debouncedSearch,
      onboardingFilter,
      employmentFilter,
      sortBy,
      sortOrder,
    ],
  );

  const {
    data: empRes,
    isLoading,
    isPlaceholderData,
    isError,
    error,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: employeeKeys.list(queryParams),
    queryFn: ({ signal }) => listEmployees(queryParams, { signal }),
    enabled: canListEmployees,
    staleTime: ORG_LIST_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  });

  // Clamp page downward cleanly if totalPages shrinks after approval/rejection or filter change
  React.useEffect(() => {
    if (isPlaceholderData || isFetching || !empRes) return;
    const totalPages = empRes.meta.totalPages;
    if (totalPages === 0 && page !== 1) {
      setPage(1);
    } else if (totalPages > 0 && page > totalPages) {
      setPage(totalPages);
    }
  }, [isPlaceholderData, isFetching, empRes, page]);

  const { data: departments = [] } = useQuery({
    queryKey: ["departments-active"],
    queryFn: ({ signal }) => getAllDepartments(false, { signal }),
    enabled: canViewQueue && canViewDepartments,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });
  const { data: designations = [] } = useQuery({
    queryKey: ["designations-active"],
    queryFn: ({ signal }) => getAllDesignations(false, { signal }),
    enabled: canViewQueue && canViewDesignations,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });
  const { data: branches = [] } = useQuery({
    queryKey: ["branches-active"],
    queryFn: ({ signal }) => getAllBranches(false, { signal }),
    enabled: canViewQueue && canViewBranches,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });

  const deptMap = React.useMemo(
    () => Object.fromEntries(departments.map((d) => [d.id, d.name])),
    [departments],
  );
  const desigMap = React.useMemo(
    () => Object.fromEntries(designations.map((d) => [d.id, d.name || ""])),
    [designations],
  );
  const branchMap = React.useMemo(
    () => Object.fromEntries(branches.map((b) => [b.id, b.name])),
    [branches],
  );

  const handleInvite = React.useCallback(
    async (emp: Employee) => {
      if (invitingId) return;
      setInvitingId(emp.id);
      try {
        const res = await inviteEmployee(emp.id);
        if (res.emailSent) {
          toast.success("Invitation Sent", { description: res.message });
        } else {
          toast.warning("Invitation Created — Email Not Sent", {
            description: res.message,
          });
        }
        await invalidateOnboardingQueries(queryClient, emp.id);
      } catch (err: unknown) {
        toast.error("Invitation Failed", {
          description: getErrorMessage(err),
        });
      } finally {
        setInvitingId(null);
      }
    },
    [invitingId, queryClient],
  );

  const employees = empRes?.data || [];
  const totalCount = empRes?.meta.total ?? 0;

  const isDefaultAwaitingPreset = isAwaitingHrApprovalPreset(
    onboardingFilter,
    employmentFilter,
  );
  const hasNonDefaultControls =
    !isDefaultAwaitingPreset ||
    Boolean(searchInput.trim()) ||
    Boolean(debouncedSearch) ||
    sortBy !== DEFAULT_QUEUE_SORT_BY ||
    sortOrder !== DEFAULT_QUEUE_SORT_ORDER;

  const tableSorting = React.useMemo(
    () => apiSortToQueueSorting(sortBy, sortOrder),
    [sortBy, sortOrder],
  );

  const handleTableSortingChange = React.useCallback(
    (nextSorting: SortingState) => {
      const next = mapQueueSortingToApiSort(nextSorting);
      if (next.sortBy === sortBy && next.sortOrder === sortOrder) return;
      setSortBy(next.sortBy);
      setSortOrder(next.sortOrder);
      setPage(1);
    },
    [sortBy, sortOrder],
  );

  const handleClearSearch = React.useCallback(() => {
    setSearchInput("");
    setDebouncedSearchImmediate("");
  }, [setDebouncedSearchImmediate]);

  const handleResetFilters = React.useCallback(() => {
    setSearchInput("");
    setDebouncedSearchImmediate("");
    setOnboardingFilter(DEFAULT_QUEUE_ONBOARDING_FILTER);
    setEmploymentFilter(DEFAULT_QUEUE_EMPLOYMENT_FILTER);
    setSortBy(DEFAULT_QUEUE_SORT_BY);
    setSortOrder(DEFAULT_QUEUE_SORT_ORDER);
    setPage(1);
  }, [setDebouncedSearchImmediate]);

  const columns = React.useMemo<ColumnDef<Employee>[]>(
    () => [
      {
        accessorKey: "firstName",
        header: "Employee",
        enableSorting: true,
        meta: {
          headerClassName: "min-w-[220px]",
          cellClassName: "min-w-[220px]",
        },
        cell: ({ row }) => {
          const emp = row.original;
          return (
            <div className="space-y-1">
              <div className="font-bold text-foreground flex items-center gap-1.5">
                <span>{getEmployeeFullName(emp.firstName, emp.lastName)}</span>
                <Badge variant="outline" className="text-[10px] font-mono font-semibold">
                  {emp.employeeCode || "—"}
                </Badge>
              </div>
              <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Mail className="h-3 w-3 shrink-0" />
                <span className="truncate">{emp.workEmail || "Not provided"}</span>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "departmentId",
        header: "Department & Branch",
        enableSorting: false,
        meta: {
          headerClassName: "min-w-[150px]",
          cellClassName: "min-w-[150px]",
        },
        cell: ({ row }) => (
          <div className="text-xs space-y-0.5">
            <div className="font-semibold text-foreground">
              {deptMap[row.original.departmentId] || "—"}
            </div>
            <div className="text-muted-foreground text-[11px]">
              {branchMap[row.original.branchId] || "—"}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "designationId",
        header: "Designation",
        enableSorting: false,
        meta: {
          headerClassName: "min-w-[130px]",
          cellClassName: "min-w-[130px]",
        },
        cell: ({ row }) => (
          <span className="text-xs font-medium text-foreground">
            {desigMap[row.original.designationId] || "—"}
          </span>
        ),
      },
      {
        accessorKey: "employmentStatus",
        header: "Employment",
        enableSorting: false,
        meta: {
          headerClassName: "min-w-[115px]",
          cellClassName: "min-w-[115px]",
        },
        cell: ({ row }) => {
          const st = row.original.employmentStatus;
          return (
            <Badge
              variant={EMPLOYMENT_BADGES[st] || "secondary"}
              className="text-[10px] font-semibold whitespace-nowrap"
            >
              {formatEmploymentStatusLabel(st)}
            </Badge>
          );
        },
      },
      {
        accessorKey: "onboardingStatus",
        header: "Onboarding",
        enableSorting: false,
        meta: {
          headerClassName: "min-w-[115px]",
          cellClassName: "min-w-[115px]",
        },
        cell: ({ row }) => {
          const obState = getDirectoryOnboardingState(row.original);
          return (
            <Badge
              variant={obState.variant}
              className="text-[10px] font-semibold whitespace-nowrap"
              title={obState.tooltip}
            >
              {obState.label}
            </Badge>
          );
        },
      },
      {
        accessorKey: "dateOfJoining",
        header: "Joined",
        enableSorting: true,
        meta: {
          headerClassName: "min-w-[100px]",
          cellClassName: "min-w-[100px]",
        },
        cell: ({ row }) => (
          <div className="flex items-center gap-1 text-xs text-muted-foreground whitespace-nowrap tabular-nums">
            <Calendar className="h-3 w-3 shrink-0" />
            <span className="font-medium">{formatEmployeeJoinedDate(row.original.dateOfJoining)}</span>
          </div>
        ),
      },
      {
        id: "actions",
        header: "Review",
        enableSorting: false,
        meta: {
          headerClassName: "min-w-[140px] text-right",
          cellClassName: "min-w-[140px] text-right",
        },
        cell: ({ row }) => {
          const emp = row.original;
          const canSendInitialInvite =
            canInvite &&
            !emp.userId &&
            emp.onboardingStatus === "pending_invite" &&
            emp.employmentStatus !== "resigned" &&
            emp.employmentStatus !== "terminated";

          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setReviewEmployee(emp)}
                className="h-7 px-2.5 text-xs gap-1"
              >
                <Eye className="h-3.5 w-3.5" />
                Review
              </Button>
              {canSendInitialInvite && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={invitingId === emp.id}
                  onClick={() => handleInvite(emp)}
                  className="h-7 px-2 text-indigo-600"
                  title="Send onboarding invite"
                >
                  {invitingId === emp.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [deptMap, desigMap, branchMap, canInvite, invitingId, handleInvite],
  );

  if (!canViewQueue) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center max-w-lg mx-auto mt-10 space-y-2">
        <ShieldAlert className="h-8 w-8 text-muted-foreground mx-auto" />
        <h2 className="text-base font-semibold">Access Restricted</h2>
        <p className="text-xs text-muted-foreground">
          You lack <code>employees.view</code> or{" "}
          <code>onboarding.approve</code> permission to review onboarding queues.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-indigo-600" />
            Onboarding Review Queue
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Review completed submissions, verify employee details, and approve or reject account activation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching || !canListEmployees}
            className="gap-1.5 text-xs"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          {canListEmployees && (
            <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs">
              <Link href="/hr/employees">
                <ArrowLeft className="h-3.5 w-3.5" />
                Employee Directory
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground pointer-events-none" />
          <Input
            aria-label="Search employees"
            placeholder="Search by name, code, or email..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && searchInput) {
                e.preventDefault();
                handleClearSearch();
              }
            }}
            className={`pl-8 h-9 text-xs ${searchInput ? "pr-8" : ""}`}
          />
          {searchInput && (
            <button
              type="button"
              onClick={handleClearSearch}
              aria-label="Clear search"
              className="absolute right-2 top-2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="w-full sm:w-48">
          <Select
            aria-label="Onboarding Status"
            value={onboardingFilter}
            onChange={(e) => {
              const next = e.target.value as OnboardingStatus | "";
              if (next === onboardingFilter) return;
              setOnboardingFilter(next);
              setPage(1);
            }}
            className="h-9 text-xs"
          >
            <option value="">All Onboarding</option>
            <option value="completed">Completed</option>
            <option value="in_progress">In Progress</option>
            <option value="invited">Invited</option>
            <option value="pending_invite">Pending Invite</option>
          </Select>
        </div>

        <div className="w-full sm:w-44">
          <Select
            aria-label="Approval Status"
            value={employmentFilter}
            onChange={(e) => {
              const next = e.target.value as EmploymentStatus | "";
              if (next === employmentFilter) return;
              setEmploymentFilter(next);
              setPage(1);
            }}
            className="h-9 text-xs"
          >
            <option value="">All Statuses</option>
            <option value="pending_approval">Pending Approval</option>
            <option value="active">Active</option>
            <option value="probation">Probation</option>
          </Select>
        </div>

        {hasNonDefaultControls && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handleResetFilters}
            className="h-9 px-2.5 text-xs text-muted-foreground hover:text-foreground gap-1 shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        )}

        <Badge
          variant="secondary"
          className="h-7 px-3 text-xs font-medium tabular-nums shrink-0"
        >
          {getOnboardingQueueCountLabel(totalCount)}
        </Badge>
      </div>

      {!canListEmployees ? (
        <div className="rounded-lg border border-border bg-muted/20 p-5 flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>
            Viewing queue listings requires <code>employees.view</code>{" "}
            permission in addition to <code>onboarding.approve</code>.
          </span>
        </div>
      ) : isError ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-5 flex items-center justify-between gap-4 text-xs text-destructive">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{getErrorMessage(error)}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
          >
            Retry
          </Button>
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={employees}
          getRowId={(emp) => emp.id}
          manualSorting
          sorting={tableSorting}
          onSortingChange={handleTableSortingChange}
          isLoading={isLoading}
          isUpdating={isFetching && !isLoading}
          totalCount={totalCount}
          pageIndex={page - 1}
          pageSize={limit}
          onPageChange={(idx) => {
            const nextPage = idx + 1;
            if (nextPage === page) return;
            setPage(nextPage);
          }}
          onPageSizeChange={(next) => {
            if (next === limit && page === 1) return;
            setLimit(next);
            setPage(1);
          }}
          emptyMessage={getOnboardingQueueEmptyMessage({
            isDefaultPreset: isDefaultAwaitingPreset,
            hasSearch: Boolean(debouncedSearch),
          })}
        />
      )}

      <OnboardingReviewModal
        isOpen={Boolean(reviewEmployee)}
        onClose={() => setReviewEmployee(null)}
        employee={reviewEmployee}
        deptMap={deptMap}
        desigMap={desigMap}
        branchMap={branchMap}
        onActionSuccess={(updated) => setReviewEmployee(updated)}
      />
    </div>
  );
}

export default function HrOnboardingQueuePage() {
  return (
    <React.Suspense
      fallback={
        <div className="p-6 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading onboarding queue...
        </div>
      }
    >
      <HrOnboardingQueuePageContent />
    </React.Suspense>
  );
}
