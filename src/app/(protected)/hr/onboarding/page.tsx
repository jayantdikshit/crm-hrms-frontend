"use client";

import * as React from "react";
import Link from "next/link";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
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
  Search,
  Send,
  ShieldAlert,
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
  invalidateEmployeeQueries,
  inviteEmployee,
  listEmployees,
  normalizeListEmployeesParams,
} from "@/features/hr/employees/employeesService";
import { getAllDepartments } from "@/features/hr/departments/departmentsService";
import { getAllDesignations } from "@/features/hr/designations/designationsService";
import { getAllBranches } from "@/features/hr/branches/branchesService";
import type {
  Employee,
  EmploymentStatus,
  OnboardingStatus,
} from "@/features/hr/employees/types";
import { OnboardingReviewModal } from "@/features/hr/employees/components/OnboardingReviewModal";
import { getErrorMessage } from "@/lib/error/apiError";
import { DataTable } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

const ONBOARDING_BADGES: Record<
  OnboardingStatus,
  { label: string; variant: "secondary" | "info" | "warning" | "success" }
> = {
  pending_invite: { label: "Pending Invite", variant: "secondary" },
  invited: { label: "Invited", variant: "info" },
  in_progress: { label: "In Progress", variant: "warning" },
  completed: { label: "Completed", variant: "success" },
};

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

export default function HrOnboardingQueuePage() {
  const queryClient = useQueryClient();
  const { hasPermission, hasAnyPermission } = useAuth();

  const canViewQueue = hasAnyPermission(
    PERMISSIONS.EMPLOYEES_VIEW,
    PERMISSIONS.ONBOARDING_APPROVE,
  );
  const canInvite = hasPermission(PERMISSIONS.EMPLOYEES_ASSIGN);

  const [searchInput, setSearchInput] = React.useState("");
  const [onboardingFilter, setOnboardingFilter] = React.useState<
    OnboardingStatus | ""
  >("completed");
  const [employmentFilter, setEmploymentFilter] = React.useState<
    EmploymentStatus | ""
  >("pending_approval");
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(EMPLOYEES_DEFAULT_LIMIT);
  const [invitingId, setInvitingId] = React.useState<string | null>(null);
  const [reviewEmployee, setReviewEmployee] = React.useState<Employee | null>(
    null,
  );

  const handleDebouncedSearch = React.useCallback(() => {
    setPage(1);
  }, []);

  const [debouncedSearch] = useDebouncedValue(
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
        sortBy: "createdAt",
        sortOrder: "desc",
      }),
    [page, limit, debouncedSearch, onboardingFilter, employmentFilter],
  );

  const {
    data: empRes,
    isLoading,
    isError,
    error,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: employeeKeys.list(queryParams),
    queryFn: ({ signal }) => listEmployees(queryParams, { signal }),
    enabled: canViewQueue,
    staleTime: ORG_LIST_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  });

  const { data: departments = [] } = useQuery({
    queryKey: ["departments-active"],
    queryFn: ({ signal }) => getAllDepartments(false, { signal }),
    enabled: canViewQueue,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });
  const { data: designations = [] } = useQuery({
    queryKey: ["designations-active"],
    queryFn: ({ signal }) => getAllDesignations(false, { signal }),
    enabled: canViewQueue,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });
  const { data: branches = [] } = useQuery({
    queryKey: ["branches-active"],
    queryFn: ({ signal }) => getAllBranches(false, { signal }),
    enabled: canViewQueue,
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
        await invalidateEmployeeQueries(queryClient);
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

  const columns = React.useMemo<ColumnDef<Employee>[]>(
    () => [
      {
        accessorKey: "firstName",
        header: "Employee",
        cell: ({ row }) => {
          const emp = row.original;
          return (
            <div>
              <div className="font-semibold text-foreground flex items-center gap-1.5">
                <span>
                  {emp.firstName} {emp.lastName}
                </span>
                <Badge variant="outline" className="text-[10px] font-mono">
                  {emp.employeeCode}
                </Badge>
              </div>
              <div className="text-xs text-muted-foreground flex items-center gap-1">
                <Mail className="h-3 w-3" />
                <span>{emp.workEmail}</span>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "departmentId",
        header: "Department & Branch",
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-medium text-foreground">
              {deptMap[row.original.departmentId] || "—"}
            </div>
            <div className="text-muted-foreground">
              {branchMap[row.original.branchId] || "—"}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "designationId",
        header: "Designation",
        cell: ({ row }) => (
          <span className="text-xs text-foreground">
            {desigMap[row.original.designationId] || "—"}
          </span>
        ),
      },
      {
        accessorKey: "employmentStatus",
        header: "Employment",
        cell: ({ row }) => {
          const st = row.original.employmentStatus;
          return (
            <Badge
              variant={EMPLOYMENT_BADGES[st] || "secondary"}
              className="text-[11px] capitalize"
            >
              {st.replace("_", " ")}
            </Badge>
          );
        },
      },
      {
        accessorKey: "onboardingStatus",
        header: "Onboarding",
        cell: ({ row }) => {
          const ob = row.original.onboardingStatus || "pending_invite";
          const cfg = ONBOARDING_BADGES[ob];
          return (
            <Badge variant={cfg.variant} className="text-[11px]">
              {cfg.label}
            </Badge>
          );
        },
      },
      {
        accessorKey: "dateOfJoining",
        header: "Joined",
        cell: ({ row }) => (
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Calendar className="h-3 w-3" />
            {row.original.dateOfJoining
              ? new Date(row.original.dateOfJoining).toLocaleDateString()
              : "—"}
          </div>
        ),
      },
      {
        id: "actions",
        header: "Review",
        cell: ({ row }) => {
          const emp = row.original;
          const canSendInitialInvite =
            canInvite &&
            !emp.userId &&
            emp.onboardingStatus === "pending_invite" &&
            emp.employmentStatus !== "resigned" &&
            emp.employmentStatus !== "terminated";

          return (
            <div className="flex items-center gap-1.5">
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
                  title="Send Onboarding Invite"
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
          <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-indigo-600" />
            HR Onboarding Review Queue
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Verify completed employee self-service submissions, inspect masked
            bank details and ID proof, and approve or reject activation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-1.5 text-xs"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs">
            <Link href="/hr/employees">
              <ArrowLeft className="h-3.5 w-3.5" />
              Employee Directory
            </Link>
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, code, or email…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="pl-8 h-9 text-xs"
          />
        </div>

        <div className="w-full sm:w-48">
          <Select
            aria-label="Filter by onboarding status"
            value={onboardingFilter}
            onChange={(e) => {
              setOnboardingFilter(e.target.value as OnboardingStatus | "");
              setPage(1);
            }}
            className="h-9 text-xs"
          >
            <option value="">All Onboarding States</option>
            <option value="completed">Completed (Ready for Review)</option>
            <option value="in_progress">In Progress</option>
            <option value="invited">Invited</option>
            <option value="pending_invite">Pending Invite</option>
          </Select>
        </div>

        <div className="w-full sm:w-48">
          <Select
            aria-label="Filter by employment status"
            value={employmentFilter}
            onChange={(e) => {
              setEmploymentFilter(e.target.value as EmploymentStatus | "");
              setPage(1);
            }}
            className="h-9 text-xs"
          >
            <option value="">All Employment States</option>
            <option value="pending_approval">Pending Approval</option>
            <option value="active">Active</option>
            <option value="probation">Probation</option>
          </Select>
        </div>

        <Button
          type="button"
          size="sm"
          variant={
            onboardingFilter === "completed" &&
            employmentFilter === "pending_approval"
              ? "secondary"
              : "outline"
          }
          onClick={() => {
            setOnboardingFilter("completed");
            setEmploymentFilter("pending_approval");
            setPage(1);
          }}
          className="h-9 text-xs shrink-0"
        >
          Awaiting HR Approval
        </Button>

        <Badge variant="secondary" className="text-xs px-3 py-1 shrink-0">
          {totalCount.toLocaleString()} Records
        </Badge>
      </div>

      {isError ? (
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
          isLoading={isLoading}
          isUpdating={isFetching && !isLoading}
          totalCount={totalCount}
          pageIndex={page - 1}
          pageSize={limit}
          onPageChange={(idx) => setPage(idx + 1)}
          onPageSizeChange={(next) => {
            setLimit(next);
            setPage(1);
          }}
          emptyMessage="No employees match the selected onboarding filters."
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
