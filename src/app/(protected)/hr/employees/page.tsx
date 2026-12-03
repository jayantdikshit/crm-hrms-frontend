"use client";

import * as React from "react";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { type ColumnDef } from "@tanstack/react-table";
import {
  AlertCircle,
  Plus,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  Mail,
  Building,
  Briefcase,
  Calendar,
  Eye,
  Pencil,
  Trash2,
  Landmark,
  FileArchive,
  DollarSign,
  History,
  Download,
  Upload,
  Loader2,
  Clock,
} from "lucide-react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import {
  ORG_SEARCH_DEBOUNCE_MS,
  normalizeSearchTerm,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import {
  ORG_LIST_STALE_TIME_MS,
  ORG_LOOKUP_STALE_TIME_MS,
} from "@/features/hr/shared/orgQueryParams";
import { OrgSearchInput } from "@/features/hr/shared/components/OrgSearchInput";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { DataTable } from "@/components/tables/DataTable";
import { EmployeeFormModal } from "@/features/hr/employees/components/EmployeeFormModal";
import {
  EMPLOYEES_DEFAULT_LIMIT,
  employeeKeys,
  invalidateEmployeeQueries,
  listEmployees,
  normalizeListEmployeesParams,
  deleteEmployee,
  updateEmployeeStatus,
  getEmployeeStatusHistory,
  getEmployeeBankDetails,
  listEmployeeDocuments,
  uploadEmployeeDocument,
  getEmployeeDocumentDownloadUrl,
  deleteEmployeeDocument,
} from "@/features/hr/employees/employeesService";
import { getAllDepartments } from "@/features/hr/departments/departmentsService";
import { getAllDesignations } from "@/features/hr/designations/designationsService";
import { getAllBranches } from "@/features/hr/branches/branchesService";
import { getAllTeams } from "@/features/hr/teams/teamsService";
import {
  listShifts,
  assignEmployeeShift,
} from "@/features/hr/attendance/attendanceService";
import {
  listSalaryStructures,
  getCurrentEmployeeSalary,
  getEmployeeSalaryHistory,
  assignEmployeeSalary,
} from "@/features/hr/salary/salaryService";
import type {
  Employee,
  EmploymentStatus,
  OnboardingStatus,
  EmployeeDocumentCategory,
} from "@/features/hr/employees/types";
import { EMPLOYEE_DOCUMENT_CATEGORIES } from "@/schemas/employee.schema";

const EMP_STATUS_VARIANTS: Record<
  string,
  "success" | "warning" | "secondary" | "destructive"
> = {
  pending_approval: "warning",
  active: "success",
  probation: "warning",
  notice_period: "secondary",
  terminated: "destructive",
  resigned: "secondary",
};

const EMPLOYMENT_STATUS_FILTER_OPTIONS: Array<{
  value: EmploymentStatus;
  label: string;
}> = [
  { value: "pending_approval", label: "Pending Approval" },
  { value: "active", label: "Active" },
  { value: "probation", label: "Probation" },
  { value: "notice_period", label: "Notice Period" },
  { value: "resigned", label: "Resigned" },
  { value: "terminated", label: "Terminated" },
];

const ONBOARDING_STATUS_FILTER_OPTIONS: Array<{
  value: OnboardingStatus;
  label: string;
}> = [
  { value: "pending_invite", label: "Pending Invite" },
  { value: "invited", label: "Invited" },
  { value: "in_progress", label: "In Progress" },
  { value: "completed", label: "Completed" },
];

export default function EmployeesPage() {
  const { hasPermission, hasAnyPermission } = useAuth();
  const queryClient = useQueryClient();

  const canView = hasPermission("employees.view");
  const canCreate = hasPermission("employees.create");
  const canEdit = hasPermission("employees.edit");
  const canDelete = hasPermission("employees.delete");
  const canViewSalary = hasAnyPermission(
    "employee.salaries.view",
    "salary.view",
  );
  const canAssignSalary = hasPermission("employee.salaries.assign");
  const canAssignShift = hasPermission("attendance.edit");

  const [searchInput, setSearchInput] = React.useState("");
  const [deptFilter, setDeptFilter] = React.useState("");
  const [teamFilter, setTeamFilter] = React.useState("");
  const [branchFilter, setBranchFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<EmploymentStatus | "">(
    "",
  );
  const [onboardingFilter, setOnboardingFilter] = React.useState<
    OnboardingStatus | ""
  >("");
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(EMPLOYEES_DEFAULT_LIMIT);

  // Create / Edit modal state
  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [editingEmployee, setEditingEmployee] = React.useState<Employee | null>(
    null,
  );

  // 360° Details modal state
  const [selectedEmp, setSelectedEmp] = React.useState<Employee | null>(null);
  const [detailTab, setDetailTab] = React.useState<
    "profile" | "status" | "bank" | "docs" | "salary"
  >("profile");
  const [newStatus, setNewStatus] = React.useState<EmploymentStatus>("active");
  const [statusReason, setStatusReason] = React.useState("");
  const [docCategory, setDocCategory] =
    React.useState<EmployeeDocumentCategory>("ID_PROOF");
  const [docFile, setDocFile] = React.useState<File | null>(null);
  const [assignStructId, setAssignStructId] = React.useState("");
  const [assignEffectiveFrom, setAssignEffectiveFrom] = React.useState(
    () => new Date().toISOString().split("T")[0],
  );
  const [selectedShiftId, setSelectedShiftId] = React.useState("");

  const handleDebouncedSearchChange = React.useCallback(() => {
    setPage(1);
  }, []);

  const [debouncedSearch, setDebouncedSearchImmediate] = useDebouncedValue(
    searchInput,
    ORG_SEARCH_DEBOUNCE_MS,
    {
      normalize: normalizeSearchTerm,
      onSettledChange: handleDebouncedSearchChange,
    },
  );

  const { data: departments = [], isLoading: loadingDepartments } = useQuery({
    queryKey: ["departments-active"],
    queryFn: ({ signal }) => getAllDepartments(false, { signal }),
    enabled: canView,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });
  const { data: designations = [], isLoading: loadingDesignations } = useQuery({
    queryKey: ["designations-active"],
    queryFn: ({ signal }) => getAllDesignations(false, { signal }),
    enabled: canView,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });
  const { data: branches = [], isLoading: loadingBranches } = useQuery({
    queryKey: ["branches-active"],
    queryFn: ({ signal }) => getAllBranches(false, { signal }),
    enabled: canView,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });
  const { data: teams = [], isLoading: loadingTeams } = useQuery({
    queryKey: ["teams-active"],
    queryFn: ({ signal }) => getAllTeams(false, { signal }),
    enabled: canView,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });

  const compatibleTeamFilter = React.useMemo(() => {
    if (!teamFilter) return "";
    if (!deptFilter) return teamFilter;
    const matched = teams.find((t) => t.id === teamFilter);
    return matched && matched.departmentId === deptFilter ? teamFilter : "";
  }, [deptFilter, teamFilter, teams]);

  const queryParams = React.useMemo(
    () =>
      normalizeListEmployeesParams({
        page,
        limit,
        search: debouncedSearch,
        departmentId: deptFilter || undefined,
        teamId: compatibleTeamFilter || undefined,
        branchId: branchFilter || undefined,
        employmentStatus: statusFilter || undefined,
        onboardingStatus: onboardingFilter || undefined,
      }),
    [
      page,
      limit,
      debouncedSearch,
      deptFilter,
      compatibleTeamFilter,
      branchFilter,
      statusFilter,
      onboardingFilter,
    ],
  );

  const {
    data: empRes,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
    isPlaceholderData,
  } = useQuery({
    queryKey: employeeKeys.list(queryParams),
    queryFn: ({ signal }) => listEmployees(queryParams, { signal }),
    enabled: canView,
    staleTime: ORG_LIST_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  });

  React.useEffect(() => {
    if (
      !isPlaceholderData &&
      !isFetching &&
      empRes &&
      empRes.meta.totalPages > 0 &&
      page > empRes.meta.totalPages
    ) {
      setPage(empRes.meta.totalPages);
    }
  }, [isPlaceholderData, isFetching, empRes, page]);

  const employees = React.useMemo(() => empRes?.data || [], [empRes?.data]);
  const totalCount = empRes?.meta.total ?? 0;

  const { data: shifts = [] } = useQuery({
    queryKey: ["shifts-for-emp"],
    queryFn: () => listShifts({ isActive: true }),
    enabled: canView && canAssignShift,
  });
  const { data: salaryStructsRes } = useQuery({
    queryKey: ["salary-structures-active"],
    queryFn: () => listSalaryStructures({ isActive: true, limit: 100 }),
    enabled: canView && (canViewSalary || canAssignSalary),
  });
  const salaryStructures = salaryStructsRes?.data || [];

  const deptMap = React.useMemo(() => {
    const m: Record<string, string> = {};
    departments.forEach((d) => (m[d.id] = d.name));
    return m;
  }, [departments]);

  const desigMap = React.useMemo(() => {
    const m: Record<string, string> = {};
    designations.forEach((d) => (m[d.id] = d.name || ""));
    return m;
  }, [designations]);

  const branchMap = React.useMemo(() => {
    const m: Record<string, string> = {};
    branches.forEach((b) => (m[b.id] = b.name));
    return m;
  }, [branches]);

  const openCreateModal = () => {
    setEditingEmployee(null);
    setIsFormOpen(true);
  };

  const openEditModal = (emp: Employee) => {
    setEditingEmployee(emp);
    setIsFormOpen(true);
  };

  // Queries for selected employee 360 modal
  const selectedId = selectedEmp?.id || "";
  const { data: statusHistoryRes, refetch: refetchHistory } = useQuery({
    queryKey: ["emp-status-history", selectedId],
    queryFn: () => getEmployeeStatusHistory(selectedId, { limit: 30 }),
    enabled: Boolean(selectedId) && detailTab === "status",
  });
  const { data: bankDetails, isLoading: loadingBank } = useQuery({
    queryKey: ["emp-bank", selectedId],
    queryFn: () => getEmployeeBankDetails(selectedId),
    enabled: Boolean(selectedId) && detailTab === "bank",
  });
  const { data: docsRes, refetch: refetchDocs } = useQuery({
    queryKey: ["emp-docs-drawer", selectedId],
    queryFn: () => listEmployeeDocuments(selectedId, { limit: 50 }),
    enabled: Boolean(selectedId) && detailTab === "docs",
  });
  const { data: currentSalary, refetch: refetchCurrentSal } = useQuery({
    queryKey: ["emp-sal-current", selectedId],
    queryFn: () => getCurrentEmployeeSalary(selectedId),
    enabled: Boolean(selectedId) && detailTab === "salary" && canViewSalary,
  });
  const { data: salaryHistoryRes, refetch: refetchSalHistory } = useQuery({
    queryKey: ["emp-sal-history", selectedId],
    queryFn: () => getEmployeeSalaryHistory(selectedId, { limit: 20 }),
    enabled: Boolean(selectedId) && detailTab === "salary" && canViewSalary,
  });

  const openDetails = (emp: Employee) => {
    setSelectedEmp(emp);
    setDetailTab("profile");
    setNewStatus(emp.employmentStatus);
    setStatusReason("");
    setSelectedShiftId("");
  };

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmp) return;
    try {
      const updated = await updateEmployeeStatus(selectedEmp.id, {
        employmentStatus: newStatus,
        reason: statusReason.trim() || undefined,
      });
      setSelectedEmp(updated);
      toast.success("Employment status updated");
      setStatusReason("");
      refetchHistory();
      await invalidateEmployeeQueries(queryClient);
    } catch (err: unknown) {
      toast.error("Failed to update status", {
        description: getErrorMessage(err),
      });
    }
  };

  const handleAssignShift = async () => {
    if (!selectedEmp) return;
    try {
      await assignEmployeeShift(selectedEmp.id, selectedShiftId || null);
      toast.success(
        selectedShiftId
          ? "Shift assigned to employee"
          : "Reverted to default shift",
      );
      await invalidateEmployeeQueries(queryClient);
    } catch (err: unknown) {
      toast.error("Shift assignment failed", {
        description: getErrorMessage(err),
      });
    }
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmp || !docFile) return;
    try {
      await uploadEmployeeDocument(selectedEmp.id, docFile, docCategory);
      toast.success("Document uploaded");
      setDocFile(null);
      refetchDocs();
    } catch (err: unknown) {
      toast.error("Upload failed", { description: getErrorMessage(err) });
    }
  };

  const handleAssignSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmp || !assignStructId) return;
    try {
      await assignEmployeeSalary(selectedEmp.id, {
        salaryStructureId: assignStructId,
        effectiveFrom: assignEffectiveFrom,
      });
      toast.success("Salary structure assigned cleanly");
      refetchCurrentSal();
      refetchSalHistory();
    } catch (err: unknown) {
      toast.error("Salary assignment failed", {
        description: getErrorMessage(err),
      });
    }
  };

  const handleDeleteEmployee = React.useCallback(
    async (emp: Employee) => {
      if (
        !confirm(
          `Soft-delete employee ${emp.firstName} ${emp.lastName} (${emp.employeeCode})?`,
        )
      ) {
        return;
      }
      try {
        await deleteEmployee(emp.id);
        toast.success("Employee deleted");
        if (employees.length === 1 && page > 1) {
          setPage((p) => p - 1);
        }
        await invalidateEmployeeQueries(queryClient);
      } catch (err: unknown) {
        toast.error("Delete failed", { description: getErrorMessage(err) });
      }
    },
    [employees.length, page, queryClient],
  );

  const availableTeamFilters = React.useMemo(() => {
    if (!deptFilter) return teams;
    return teams.filter((t) => t.departmentId === deptFilter);
  }, [teams, deptFilter]);

  const clearFilters = React.useCallback(() => {
    setSearchInput("");
    setDebouncedSearchImmediate("");
    setDeptFilter("");
    setTeamFilter("");
    setBranchFilter("");
    setStatusFilter("");
    setOnboardingFilter("");
    setPage(1);
  }, [setDebouncedSearchImmediate]);

  const columns = React.useMemo<ColumnDef<Employee>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Employee",
        cell: ({ row }) => {
          const e = row.original;
          return (
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                {e.firstName?.[0]}
                {e.lastName?.[0]}
              </div>
              <div>
                <div className="font-semibold text-foreground flex items-center gap-1.5">
                  {e.firstName} {e.lastName}
                  <Badge variant="outline" className="text-[10px] font-mono">
                    {e.employeeCode}
                  </Badge>
                </div>
                <div className="text-xs text-muted-foreground flex items-center gap-1">
                  <Briefcase className="h-3 w-3" />
                  {desigMap[e.designationId] || "Staff"}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "department",
        header: "Dept & Branch",
        cell: ({ row }) => {
          const e = row.original;
          return (
            <div className="text-xs">
              <div className="font-medium text-foreground flex items-center gap-1">
                <Building className="h-3 w-3 text-muted-foreground" />
                {deptMap[e.departmentId] || "—"}
              </div>
              <div className="text-muted-foreground">
                {branchMap[e.branchId] || "—"}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "contact",
        header: "Contact",
        cell: ({ row }) => (
          <div className="text-xs space-y-0.5">
            <div className="flex items-center gap-1.5">
              <Mail className="h-3 w-3 text-muted-foreground" />
              <span>{row.original.workEmail}</span>
            </div>
            {row.original.phoneNumber && (
              <div className="text-muted-foreground">
                {row.original.phoneNumber}
              </div>
            )}
          </div>
        ),
      },
      {
        accessorKey: "employmentStatus",
        header: "Status",
        cell: ({ row }) => {
          const status = row.original.employmentStatus || "active";
          return (
            <Badge
              variant={EMP_STATUS_VARIANTS[status] || "secondary"}
              className="text-[11px] capitalize"
            >
              {status.replace("_", " ")}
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
        header: "Actions",
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => openDetails(row.original)}
              className="h-7 px-2 text-xs gap-1"
              title="View 360 Profile, Status, Bank, Docs & Salary"
            >
              <Eye className="h-3.5 w-3.5" />
              360°
            </Button>
            {canEdit && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => openEditModal(row.original)}
                className="h-7 px-2"
                title="Edit Employee"
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
            )}
            {canDelete && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleDeleteEmployee(row.original)}
                className="h-7 px-2 text-rose-600"
                title="Soft Delete Employee"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        ),
      },
    ],
    [deptMap, desigMap, branchMap, canEdit, canDelete, handleDeleteEmployee],
  );

  if (!canView) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center max-w-lg mx-auto mt-10 space-y-2">
        <ShieldAlert className="h-8 w-8 text-muted-foreground mx-auto" />
        <h1 className="text-lg font-semibold text-foreground">
          Access Restricted
        </h1>
        <p className="text-sm text-muted-foreground">
          You do not have permission to view the Employee Directory.
        </p>
      </div>
    );
  }

  const activeFilterCount =
    (deptFilter ? 1 : 0) +
    (compatibleTeamFilter ? 1 : 0) +
    (branchFilter ? 1 : 0) +
    (statusFilter ? 1 : 0) +
    (onboardingFilter ? 1 : 0);
  const hasActiveFilters = Boolean(debouncedSearch) || activeFilterCount > 0;

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Employee Directory
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Complete staff profiles, organizational placement, status history,
            KYC documents, bank details, and salary snapshots.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-1.5"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          {canCreate && (
            <Button size="sm" onClick={openCreateModal} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Add Employee
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
        <OrgSearchInput
          ariaLabel="Search employees by name, code, or work email"
          placeholder="Search name, code, or work email..."
          value={searchInput}
          onChange={setSearchInput}
          onClear={() => {
            setSearchInput("");
            setDebouncedSearchImmediate("");
            setPage(1);
          }}
          isUpdating={isFetching && !isLoading}
        />

        <div className="w-full sm:w-44 sm:shrink-0">
          <Select
            aria-label="Filter employees by department"
            value={deptFilter}
            onChange={(e) => {
              const nextDept = e.target.value;
              setDeptFilter(nextDept);
              if (nextDept && teamFilter) {
                const selectedTeam = teams.find((t) => t.id === teamFilter);
                if (!selectedTeam || selectedTeam.departmentId !== nextDept) {
                  setTeamFilter("");
                }
              }
              setPage(1);
            }}
            className="h-9 text-xs"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
                {!d.isActive ? " (Inactive)" : ""}
              </option>
            ))}
          </Select>
        </div>

        <div className="w-full sm:w-44 sm:shrink-0">
          <Select
            aria-label="Filter employees by team"
            value={compatibleTeamFilter}
            onChange={(e) => {
              setTeamFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 text-xs"
          >
            <option value="">
              {deptFilter ? "All Teams in Dept" : "All Teams"}
            </option>
            {availableTeamFilters.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {!t.isActive ? " (Inactive)" : ""}
              </option>
            ))}
          </Select>
        </div>

        <div className="w-full sm:w-44 sm:shrink-0">
          <Select
            aria-label="Filter employees by branch"
            value={branchFilter}
            onChange={(e) => {
              setBranchFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 text-xs"
          >
            <option value="">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
                {!b.isActive ? " (Inactive)" : ""}
              </option>
            ))}
          </Select>
        </div>

        <div className="w-full sm:w-44 sm:shrink-0">
          <Select
            aria-label="Filter employees by employment status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as EmploymentStatus | "");
              setPage(1);
            }}
            className="h-9 text-xs"
          >
            <option value="">All Employment</option>
            {EMPLOYMENT_STATUS_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>

        <div className="w-full sm:w-44 sm:shrink-0">
          <Select
            aria-label="Filter employees by onboarding status"
            value={onboardingFilter}
            onChange={(e) => {
              setOnboardingFilter(e.target.value as OnboardingStatus | "");
              setPage(1);
            }}
            className="h-9 text-xs"
          >
            <option value="">All Onboarding</option>
            {ONBOARDING_STATUS_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>

        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearFilters}
            className="h-9 text-xs text-muted-foreground sm:shrink-0"
          >
            Reset filters
            {activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
          </Button>
        )}

        <Badge variant="secondary" className="text-xs px-3 py-1 sm:shrink-0">
          <UserCheck className="h-3.5 w-3.5 mr-1 text-emerald-500" />
          {totalCount.toLocaleString()} Staff
        </Badge>
      </div>

      {isError ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle
              className="h-5 w-5 text-destructive shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Unable to load employees
              </h2>
              <p className="text-xs text-muted-foreground mt-1">
                {getErrorMessage(
                  error,
                  "An unexpected error occurred while fetching the employee directory.",
                )}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-1.5 shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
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
          onPageChange={(nextPageIndex) => setPage(nextPageIndex + 1)}
          onPageSizeChange={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
          emptyMessage={
            hasActiveFilters
              ? "No employees match your current search or filter criteria."
              : "No employee profiles added yet."
          }
        />
      )}

      {/* Create / Edit Employee Modal */}
      <EmployeeFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingEmployee(null);
        }}
        editingEmployee={editingEmployee}
        departments={departments}
        designations={designations}
        branches={branches}
        teams={teams}
        employees={employees}
        isLoadingOptions={
          loadingDepartments ||
          loadingDesignations ||
          loadingBranches ||
          loadingTeams
        }
      />

      {/* 360° Employee Inspector Modal */}
      <Modal
        isOpen={Boolean(selectedEmp)}
        onClose={() => setSelectedEmp(null)}
        title={
          selectedEmp
            ? `${selectedEmp.firstName} ${selectedEmp.lastName} (${selectedEmp.employeeCode})`
            : ""
        }
        description={selectedEmp?.workEmail}
        className="max-w-3xl"
      >
        {selectedEmp && (
          <div className="space-y-4">
            {/* Tabs */}
            <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
              <Button
                size="sm"
                variant={detailTab === "profile" ? "default" : "ghost"}
                onClick={() => setDetailTab("profile")}
                className="h-7 text-xs gap-1"
              >
                <UserCheck className="h-3.5 w-3.5" /> Overview &amp; Shift
              </Button>
              <Button
                size="sm"
                variant={detailTab === "status" ? "default" : "ghost"}
                onClick={() => setDetailTab("status")}
                className="h-7 text-xs gap-1"
              >
                <History className="h-3.5 w-3.5" /> Status History
              </Button>
              <Button
                size="sm"
                variant={detailTab === "bank" ? "default" : "ghost"}
                onClick={() => setDetailTab("bank")}
                className="h-7 text-xs gap-1"
              >
                <Landmark className="h-3.5 w-3.5" /> Bank Details
              </Button>
              <Button
                size="sm"
                variant={detailTab === "docs" ? "default" : "ghost"}
                onClick={() => setDetailTab("docs")}
                className="h-7 text-xs gap-1"
              >
                <FileArchive className="h-3.5 w-3.5" /> Documents
              </Button>
              {canViewSalary && (
                <Button
                  size="sm"
                  variant={detailTab === "salary" ? "default" : "ghost"}
                  onClick={() => setDetailTab("salary")}
                  className="h-7 text-xs gap-1"
                >
                  <DollarSign className="h-3.5 w-3.5" /> Salary &amp; CTC
                </Button>
              )}
            </div>

            {detailTab === "profile" && (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 rounded-lg border border-border bg-muted/20">
                  <div>
                    <span className="text-muted-foreground block">
                      Department
                    </span>
                    <strong>
                      {deptMap[selectedEmp.departmentId] ||
                        selectedEmp.departmentId}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">
                      Designation
                    </span>
                    <strong>
                      {desigMap[selectedEmp.designationId] ||
                        selectedEmp.designationId}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Branch</span>
                    <strong>
                      {branchMap[selectedEmp.branchId] || selectedEmp.branchId}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">
                      Employment Type
                    </span>
                    <strong className="capitalize">
                      {String(selectedEmp.employmentType).replace("_", " ")}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">
                      Current Status
                    </span>
                    <Badge
                      variant={
                        EMP_STATUS_VARIANTS[selectedEmp.employmentStatus] ||
                        "secondary"
                      }
                    >
                      {selectedEmp.employmentStatus}
                    </Badge>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">
                      User Account Linked
                    </span>
                    <strong>{selectedEmp.userId ? "Yes" : "Not Linked"}</strong>
                  </div>
                </div>

                {canAssignShift && (
                  <div className="p-3 rounded-lg border border-border space-y-2">
                    <p className="font-semibold flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-indigo-600" /> Assigned
                      Work Shift
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedShiftId}
                        onChange={(e) => setSelectedShiftId(e.target.value)}
                        className="h-8 px-2.5 rounded-md border border-input bg-background text-xs flex-1 min-w-[200px]"
                      >
                        <option value="">Organization Default Shift</option>
                        {shifts.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.code}: {s.startTime} - {s.endTime})
                          </option>
                        ))}
                      </select>
                      <Button
                        size="sm"
                        onClick={handleAssignShift}
                        className="h-8 text-xs"
                      >
                        Update Shift
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {detailTab === "status" && (
              <div className="space-y-4">
                {canEdit && (
                  <form
                    onSubmit={handleUpdateStatus}
                    className="p-3 rounded-lg border border-border bg-muted/20 flex flex-wrap items-end gap-2"
                  >
                    <div>
                      <label className="block text-xs font-medium mb-1">
                        New Status
                      </label>
                      <select
                        value={newStatus}
                        onChange={(e) =>
                          setNewStatus(e.target.value as EmploymentStatus)
                        }
                        className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
                      >
                        <option value="active">Active</option>
                        <option value="probation">Probation</option>
                        <option value="notice_period">Notice Period</option>
                        <option value="resigned">Resigned</option>
                        <option value="terminated">Terminated</option>
                      </select>
                    </div>
                    <div className="flex-1 min-w-[180px]">
                      <Input
                        label="Audit Reason"
                        placeholder="Probation completed / resignation submitted..."
                        value={statusReason}
                        onChange={(e) => setStatusReason(e.target.value)}
                      />
                    </div>
                    <Button type="submit" size="sm">
                      Apply Transition
                    </Button>
                  </form>
                )}
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {(statusHistoryRes?.data || []).length === 0 ? (
                    <p className="text-xs text-muted-foreground py-4 text-center">
                      No status transitions recorded.
                    </p>
                  ) : (
                    (statusHistoryRes?.data || []).map((h, i) => (
                      <div
                        key={h.id || h._id || i}
                        className="p-2.5 rounded border border-border text-xs flex items-center justify-between"
                      >
                        <div>
                          <span className="font-semibold">
                            {h.previousStatus}
                          </span>{" "}
                          &rarr;{" "}
                          <span className="font-semibold text-indigo-600">
                            {h.newStatus}
                          </span>
                          {h.reason && (
                            <p className="text-muted-foreground mt-0.5">
                              {h.reason}
                            </p>
                          )}
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          {new Date(h.changedAt).toLocaleString()}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {detailTab === "bank" && (
              <div className="p-4 rounded-lg border border-border text-xs">
                {loadingBank ? (
                  <Loader2 className="h-4 w-4 animate-spin inline mr-2" />
                ) : !bankDetails ||
                  (!bankDetails.bankName && !bankDetails.accountNumber) ? (
                  <p className="text-muted-foreground">
                    No bank details on file for this employee.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-muted-foreground block">
                        Bank Name
                      </span>
                      <strong>{bankDetails.bankName || "—"}</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">
                        Account Number
                      </span>
                      <strong className="font-mono">
                        {bankDetails.accountNumber || "—"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">
                        IFSC Code
                      </span>
                      <strong className="font-mono">
                        {bankDetails.ifscCode || "—"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">
                        Branch
                      </span>
                      <strong>{bankDetails.branchName || "—"}</strong>
                    </div>
                  </div>
                )}
              </div>
            )}

            {detailTab === "docs" && (
              <div className="space-y-3">
                {canEdit && (
                  <form
                    onSubmit={handleUploadDoc}
                    className="flex flex-wrap items-end gap-2 p-3 rounded border border-border bg-muted/20"
                  >
                    <select
                      value={docCategory}
                      onChange={(e) =>
                        setDocCategory(
                          e.target.value as EmployeeDocumentCategory,
                        )
                      }
                      className="h-8 px-2 rounded border border-input bg-background text-xs"
                    >
                      {EMPLOYEE_DOCUMENT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <input
                      type="file"
                      accept="application/pdf,image/jpeg,image/png"
                      onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                      className="text-xs flex-1"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={!docFile}
                      className="gap-1 h-8"
                    >
                      <Upload className="h-3.5 w-3.5" /> Upload
                    </Button>
                  </form>
                )}
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {(docsRes?.data || []).length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-4">
                      No documents uploaded.
                    </p>
                  ) : (
                    (docsRes?.data || []).map((doc) => (
                      <div
                        key={doc.id}
                        className="p-2.5 rounded border border-border flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-semibold">
                            {doc.originalFileName}
                          </span>{" "}
                          <Badge variant="info" className="text-[10px] ml-1">
                            {doc.category}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs gap-1"
                            onClick={async () => {
                              const url = await getEmployeeDocumentDownloadUrl(
                                selectedEmp.id,
                                doc.id,
                              );
                              window.open(url, "_blank", "noopener,noreferrer");
                            }}
                          >
                            <Download className="h-3 w-3" /> Open
                          </Button>
                          {canEdit && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-rose-600"
                              onClick={async () => {
                                await deleteEmployeeDocument(
                                  selectedEmp.id,
                                  doc.id,
                                );
                                refetchDocs();
                              }}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {detailTab === "salary" && canViewSalary && (
              <div className="space-y-4 text-xs">
                {canAssignSalary && (
                  <form
                    onSubmit={handleAssignSalary}
                    className="p-3 rounded border border-border bg-muted/20 flex flex-wrap items-end gap-2"
                  >
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-xs font-medium mb-1">
                        Assign Salary Structure
                      </label>
                      <select
                        value={assignStructId}
                        onChange={(e) => setAssignStructId(e.target.value)}
                        required
                        className="h-8 w-full px-2.5 rounded border border-input bg-background text-xs"
                      >
                        <option value="">Select Template...</option>
                        {salaryStructures.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.code}) — {s.salaryBasis}{" "}
                            {s.salaryAmount.toLocaleString()} /{" "}
                            {s.salaryFrequency}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">
                        Effective From
                      </label>
                      <Input
                        type="date"
                        required
                        value={assignEffectiveFrom}
                        onChange={(e) => setAssignEffectiveFrom(e.target.value)}
                      />
                    </div>
                    <Button type="submit" size="sm">
                      Assign Salary
                    </Button>
                  </form>
                )}

                {currentSalary ? (
                  <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 space-y-2">
                    <div className="flex items-center justify-between font-semibold">
                      <span>
                        Current Compensation Snapshot (
                        {currentSalary.salaryBasis} • Effective{" "}
                        {currentSalary.effectiveFrom})
                      </span>
                      <Badge variant="success">{currentSalary.status}</Badge>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div>
                        <span className="text-muted-foreground block">
                          Monthly Gross
                        </span>
                        <strong>
                          {currentSalary.salarySnapshot.grossSalaryMonthly.toLocaleString()}
                        </strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">
                          Monthly CTC
                        </span>
                        <strong>
                          {currentSalary.salarySnapshot.totalCtcMonthly.toLocaleString()}
                        </strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">
                          Monthly Deductions
                        </span>
                        <strong>
                          {currentSalary.salarySnapshot.totalEmployeeDeductionsMonthly.toLocaleString()}
                        </strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">
                          Est. Net Monthly
                        </span>
                        <strong className="text-emerald-600">
                          {currentSalary.salarySnapshot.estimatedNetSalaryMonthly.toLocaleString()}
                        </strong>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-muted-foreground">
                    No currently effective salary assignment.
                  </p>
                )}

                {(salaryHistoryRes?.data || []).length > 0 && (
                  <div className="space-y-1.5">
                    <p className="font-semibold">Revision History</p>
                    {(salaryHistoryRes?.data || []).map((item) => (
                      <div
                        key={item.id}
                        className="p-2 rounded border border-border flex items-center justify-between"
                      >
                        <span>
                          {item.effectiveFrom} &rarr;{" "}
                          {item.effectiveTo || "Present"} ({item.salaryBasis})
                        </span>
                        <span>
                          CTC/mo: {item.totalCtcMonthly.toLocaleString()} •
                          Net/mo:{" "}
                          {item.estimatedNetSalaryMonthly.toLocaleString()}
                        </span>
                        <Badge variant="secondary">{item.status}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
