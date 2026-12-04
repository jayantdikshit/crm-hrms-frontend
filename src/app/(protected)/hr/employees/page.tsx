"use client";

import * as React from "react";
import Link from "next/link";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { type ColumnDef } from "@tanstack/react-table";
import {
  AlertCircle,
  ClipboardCheck,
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
  Send,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import {
  getErrorMessage,
  mapValidationIssuesToFields,
} from "@/lib/error/apiError";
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
import { OnboardingReviewModal } from "@/features/hr/employees/components/OnboardingReviewModal";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import {
  EMPLOYEES_DEFAULT_LIMIT,
  employeeKeys,
  invalidateEmployeeQueries,
  listEligibleManagers,
  listEmployees,
  normalizeListEmployeesParams,
  deleteEmployee,
  updateEmployeeStatus,
  getEmployeeStatusHistory,
  getEmployeeBankDetails,
  updateEmployeeBankDetails,
  inviteEmployee,
  listEmployeeDocuments,
  uploadEmployeeDocument,
  getEmployeeDocumentDownloadUrl,
  deleteEmployeeDocument,
} from "@/features/hr/employees/employeesService";
import { SubmitBankDetailsSchema } from "@/schemas/employee.schema";
import { getAllDepartments } from "@/features/hr/departments/departmentsService";
import { getAllDesignations } from "@/features/hr/designations/designationsService";
import { getAllBranches } from "@/features/hr/branches/branchesService";
import { getAllTeams } from "@/features/hr/teams/teamsService";
import {
  listShifts,
  assignEmployeeShift,
  invalidateShiftQueries,
} from "@/features/hr/attendance/attendanceService";
import {
  listSalaryStructures,
  getCurrentEmployeeSalary,
  getEmployeeSalaryHistory,
  assignEmployeeSalary,
} from "@/features/hr/salary/salaryService";
import type {
  Employee,
  EmployeeSortField,
  EmploymentStatus,
  EmploymentType,
  OnboardingStatus,
  EmployeeDocumentCategory,
  SortOrder,
} from "@/features/hr/employees/types";
import {
  EMPLOYEE_DOCUMENT_CATEGORIES,
  EMPLOYMENT_TYPES,
} from "@/schemas/employee.schema";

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

const ONBOARDING_BADGE_MAP: Record<
  OnboardingStatus,
  { label: string; variant: "secondary" | "info" | "warning" | "success" }
> = {
  pending_invite: { label: "Pending Invite", variant: "secondary" },
  invited: { label: "Invited", variant: "info" },
  in_progress: { label: "In Progress", variant: "warning" },
  completed: { label: "Completed", variant: "success" },
};

const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  full_time: "Full Time",
  part_time: "Part Time",
  contract: "Contract",
  intern: "Intern",
};

const EMPLOYEE_SORT_OPTIONS: Array<{
  value: `${EmployeeSortField}:${SortOrder}`;
  label: string;
}> = [
  { value: "firstName:asc", label: "Sort: Name (A–Z)" },
  { value: "firstName:desc", label: "Sort: Name (Z–A)" },
  { value: "employeeCode:asc", label: "Sort: Code (Asc)" },
  { value: "employeeCode:desc", label: "Sort: Code (Desc)" },
  { value: "dateOfJoining:desc", label: "Sort: Joined (Newest)" },
  { value: "dateOfJoining:asc", label: "Sort: Joined (Oldest)" },
  { value: "createdAt:desc", label: "Sort: Created (Newest)" },
  { value: "createdAt:asc", label: "Sort: Created (Oldest)" },
];

export default function EmployeesPage() {
  const { hasPermission, hasAnyPermission } = useAuth();
  const queryClient = useQueryClient();

  const canView = hasPermission("employees.view");
  const canCreate = hasPermission("employees.create");
  const canEdit = hasPermission("employees.edit");
  const canDelete = hasPermission("employees.delete");
  const canInvite = hasPermission("employees.assign");
  const canApproveOnboarding = hasPermission(PERMISSIONS.ONBOARDING_APPROVE);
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
  const [designationFilter, setDesignationFilter] = React.useState("");
  const [employmentTypeFilter, setEmploymentTypeFilter] = React.useState<
    EmploymentType | ""
  >("");
  const [statusFilter, setStatusFilter] = React.useState<EmploymentStatus | "">(
    "",
  );
  const [onboardingFilter, setOnboardingFilter] = React.useState<
    OnboardingStatus | ""
  >("");
  const [reportingManagerFilter, setReportingManagerFilter] =
    React.useState("");
  const [joiningDateFrom, setJoiningDateFrom] = React.useState("");
  const [joiningDateTo, setJoiningDateTo] = React.useState("");
  const [sortOption, setSortOption] = React.useState<
    `${EmployeeSortField}:${SortOrder}`
  >("firstName:asc");
  const [showMoreFilters, setShowMoreFilters] = React.useState(false);
  const [invitingId, setInvitingId] = React.useState<string | null>(null);
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(EMPLOYEES_DEFAULT_LIMIT);

  // Create / Edit modal state
  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [editingEmployee, setEditingEmployee] = React.useState<Employee | null>(
    null,
  );

  // 360° Details modal state
  const [selectedEmp, setSelectedEmp] = React.useState<Employee | null>(null);
  const [reviewingEmp, setReviewingEmp] = React.useState<Employee | null>(null);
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
  const [isEditingBank, setIsEditingBank] = React.useState(false);
  const [savingBank, setSavingBank] = React.useState(false);
  const [bankForm, setBankForm] = React.useState({
    accountHolderName: "",
    bankName: "",
    accountNumber: "",
    ifscCode: "",
    branchName: "",
  });
  const [bankFieldErrors, setBankFieldErrors] = React.useState<
    Partial<
      Record<
        "accountHolderName" | "bankName" | "accountNumber" | "ifscCode" | "branchName",
        string
      >
    >
  >({});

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

  const {
    data: departments = [],
    isLoading: loadingDepartments,
    isError: departmentsError,
    refetch: refetchDepartments,
  } = useQuery({
    queryKey: ["departments-active"],
    queryFn: ({ signal }) => getAllDepartments(false, { signal }),
    enabled: canView,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });
  const {
    data: designations = [],
    isLoading: loadingDesignations,
    isError: designationsError,
    refetch: refetchDesignations,
  } = useQuery({
    queryKey: ["designations-active"],
    queryFn: ({ signal }) => getAllDesignations(false, { signal }),
    enabled: canView,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });
  const {
    data: branches = [],
    isLoading: loadingBranches,
    isError: branchesError,
    refetch: refetchBranches,
  } = useQuery({
    queryKey: ["branches-active"],
    queryFn: ({ signal }) => getAllBranches(false, { signal }),
    enabled: canView,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });
  const {
    data: teams = [],
    isLoading: loadingTeams,
    isError: teamsError,
    refetch: refetchTeams,
  } = useQuery({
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

  const isJoiningRangeInvalid = Boolean(
    joiningDateFrom && joiningDateTo && joiningDateFrom > joiningDateTo,
  );

  const [sortBy, sortOrder] = React.useMemo(
    () => sortOption.split(":") as [EmployeeSortField, SortOrder],
    [sortOption],
  );

  const queryParams = React.useMemo(
    () =>
      normalizeListEmployeesParams({
        page,
        limit,
        search: debouncedSearch,
        departmentId: deptFilter || undefined,
        teamId: compatibleTeamFilter || undefined,
        branchId: branchFilter || undefined,
        designationId: designationFilter || undefined,
        reportingManagerId: reportingManagerFilter || undefined,
        employmentType: employmentTypeFilter || undefined,
        employmentStatus: statusFilter || undefined,
        onboardingStatus: onboardingFilter || undefined,
        joiningDateFrom:
          !isJoiningRangeInvalid && joiningDateFrom
            ? joiningDateFrom
            : undefined,
        joiningDateTo:
          !isJoiningRangeInvalid && joiningDateTo ? joiningDateTo : undefined,
        sortBy,
        sortOrder,
      }),
    [
      page,
      limit,
      debouncedSearch,
      deptFilter,
      compatibleTeamFilter,
      branchFilter,
      designationFilter,
      reportingManagerFilter,
      employmentTypeFilter,
      statusFilter,
      onboardingFilter,
      joiningDateFrom,
      joiningDateTo,
      isJoiningRangeInvalid,
      sortBy,
      sortOrder,
    ],
  );

  const { data: managerFilterRes } = useQuery({
    queryKey: employeeKeys.managerLookup(""),
    queryFn: ({ signal }) => listEligibleManagers("", { signal }),
    enabled: canView && (showMoreFilters || Boolean(reportingManagerFilter)),
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });
  const managerFilterOptions = managerFilterRes?.managers ?? [];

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
    queryFn: ({ signal }) =>
      getEmployeeStatusHistory(selectedId, { limit: 30 }, { signal }),
    enabled: Boolean(selectedId) && detailTab === "status",
  });
  const {
    data: bankDetails,
    isLoading: loadingBank,
    isError: bankError,
    error: bankErrObj,
  } = useQuery({
    queryKey: ["emp-bank", selectedId],
    queryFn: ({ signal }) => getEmployeeBankDetails(selectedId, { signal }),
    enabled: Boolean(selectedId) && detailTab === "bank",
  });
  const {
    data: docsRes,
    isLoading: loadingDocs,
    isError: docsError,
    error: docsErrObj,
    refetch: refetchDocs,
  } = useQuery({
    queryKey: ["emp-docs-drawer", selectedId],
    queryFn: ({ signal }) =>
      listEmployeeDocuments(selectedId, { limit: 50 }, { signal }),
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
    setNewStatus(
      emp.employmentStatus === "pending_approval"
        ? "resigned"
        : emp.employmentStatus,
    );
    setStatusReason("");
    setSelectedShiftId(emp.shiftId || "");
    setIsEditingBank(false);
    setBankFieldErrors({});
  };

  const openBankEdit = () => {
    setBankForm({
      accountHolderName:
        bankDetails?.accountHolderName ||
        (selectedEmp ? `${selectedEmp.firstName} ${selectedEmp.lastName}`.trim() : ""),
      bankName: bankDetails?.bankName || "",
      accountNumber: "",
      ifscCode: bankDetails?.ifscCode || "",
      branchName: bankDetails?.branchName || "",
    });
    setBankFieldErrors({});
    setIsEditingBank(true);
  };

  const handleSaveBankDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmp || !canEdit || savingBank) return;

    const parsed = SubmitBankDetailsSchema.safeParse(bankForm);
    if (!parsed.success) {
      const nextErrors: typeof bankFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (
          typeof key === "string" &&
          !nextErrors[key as keyof typeof bankFieldErrors]
        ) {
          nextErrors[key as keyof typeof bankFieldErrors] = issue.message;
        }
      }
      setBankFieldErrors(nextErrors);
      return;
    }

    setSavingBank(true);
    setBankFieldErrors({});
    try {
      await updateEmployeeBankDetails(selectedEmp.id, parsed.data);
      toast.success("Employee bank details updated");
      setIsEditingBank(false);
      setBankForm((prev) => ({ ...prev, accountNumber: "" }));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["emp-bank", selectedEmp.id] }),
        invalidateEmployeeQueries(queryClient),
      ]);
    } catch (err: unknown) {
      const mapped = mapValidationIssuesToFields(err, [
        "accountHolderName",
        "bankName",
        "accountNumber",
        "ifscCode",
        "branchName",
      ] as const);
      if (Object.keys(mapped.fieldErrors).length > 0) {
        setBankFieldErrors(mapped.fieldErrors);
      } else {
        toast.error("Failed to update bank details", {
          description: getErrorMessage(err),
        });
      }
    } finally {
      setSavingBank(false);
    }
  };

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmp) return;
    if (
      selectedEmp.employmentStatus === "pending_approval" &&
      (newStatus === "active" || newStatus === "probation")
    ) {
      toast.warning("Onboarding Verification Required", {
        description:
          "Use Onboarding Review to verify and activate a pending_approval employee.",
      });
      return;
    }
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
      setSelectedEmp((prev) =>
        prev ? { ...prev, shiftId: selectedShiftId || null } : prev,
      );
      await Promise.all([
        invalidateEmployeeQueries(queryClient),
        invalidateShiftQueries(queryClient),
      ]);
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

  const handleInviteEmployee = React.useCallback(
    async (emp: Employee) => {
      if (invitingId) return;
      setInvitingId(emp.id);
      try {
        const res = await inviteEmployee(emp.id);
        if (res.emailSent) {
          toast.success("Invitation sent", { description: res.message });
        } else {
          toast.warning("Invitation created", { description: res.message });
        }
        setSelectedEmp((prev) =>
          prev && prev.id === emp.id
            ? { ...prev, onboardingStatus: res.onboardingStatus }
            : prev,
        );
        await invalidateEmployeeQueries(queryClient);
      } catch (err: unknown) {
        toast.error("Invitation failed", {
          description: getErrorMessage(err),
        });
      } finally {
        setInvitingId(null);
      }
    },
    [invitingId, queryClient],
  );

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
    setDesignationFilter("");
    setEmploymentTypeFilter("");
    setStatusFilter("");
    setOnboardingFilter("");
    setReportingManagerFilter("");
    setJoiningDateFrom("");
    setJoiningDateTo("");
    setSortOption("firstName:asc");
    setPage(1);
  }, [setDebouncedSearchImmediate]);

  const columns = React.useMemo<ColumnDef<Employee>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Employee",
        enableSorting: false,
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
        enableSorting: false,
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
        enableSorting: false,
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
        enableSorting: false,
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
        accessorKey: "onboardingStatus",
        header: "Onboarding",
        enableSorting: false,
        cell: ({ row }) => {
          const ob = row.original.onboardingStatus;
          if (!ob) {
            return <span className="text-xs text-muted-foreground">—</span>;
          }
          const cfg = ONBOARDING_BADGE_MAP[ob];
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
        enableSorting: false,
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
        enableSorting: false,
        cell: ({ row }) => {
          const emp = row.original;
          const canSendInvite =
            canInvite &&
            !emp.userId &&
            emp.onboardingStatus === "pending_invite" &&
            emp.employmentStatus !== "resigned" &&
            emp.employmentStatus !== "terminated";
          const canReviewOnboarding =
            emp.employmentStatus === "pending_approval" ||
            emp.onboardingStatus === "completed";
          return (
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => openDetails(emp)}
                className="h-7 px-2 text-xs gap-1"
                title="View 360 Profile, Status, Bank, Docs & Salary"
              >
                <Eye className="h-3.5 w-3.5" />
                360°
              </Button>
              {canReviewOnboarding && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setReviewingEmp(emp)}
                  className="h-7 px-2 text-xs gap-1 border-indigo-500/30 text-indigo-600"
                  title="Review Onboarding Details & Approval"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  Review
                </Button>
              )}
              {canSendInvite && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={invitingId === emp.id}
                  onClick={() => handleInviteEmployee(emp)}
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
              {canEdit && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => openEditModal(emp)}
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
                  onClick={() => handleDeleteEmployee(emp)}
                  className="h-7 px-2 text-rose-600"
                  title="Soft Delete Employee"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [
      deptMap,
      desigMap,
      branchMap,
      canEdit,
      canDelete,
      canInvite,
      invitingId,
      handleInviteEmployee,
      handleDeleteEmployee,
    ],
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
    (designationFilter ? 1 : 0) +
    (employmentTypeFilter ? 1 : 0) +
    (statusFilter ? 1 : 0) +
    (onboardingFilter ? 1 : 0) +
    (reportingManagerFilter ? 1 : 0) +
    (joiningDateFrom ? 1 : 0) +
    (joiningDateTo ? 1 : 0);
  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    activeFilterCount > 0 ||
    sortOption !== "firstName:asc";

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

        <div className="flex items-center gap-2 flex-wrap">
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link href="/hr/onboarding">
              <ClipboardCheck className="h-3.5 w-3.5 text-indigo-600" />
              Onboarding Queue
            </Link>
          </Button>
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
            aria-label="Filter employees by designation"
            value={designationFilter}
            onChange={(e) => {
              setDesignationFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 text-xs"
          >
            <option value="">All Designations</option>
            {designations.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
                {!d.isActive ? " (Inactive)" : ""}
              </option>
            ))}
          </Select>
        </div>

        <div className="w-full sm:w-40 sm:shrink-0">
          <Select
            aria-label="Filter employees by employment type"
            value={employmentTypeFilter}
            onChange={(e) => {
              setEmploymentTypeFilter(e.target.value as EmploymentType | "");
              setPage(1);
            }}
            className="h-9 text-xs"
          >
            <option value="">All Types</option>
            {EMPLOYMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {EMPLOYMENT_TYPE_LABELS[t]}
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

        <Button
          type="button"
          size="sm"
          variant={
            onboardingFilter === "completed" &&
            statusFilter === "pending_approval"
              ? "secondary"
              : "outline"
          }
          onClick={() => {
            if (
              onboardingFilter === "completed" &&
              statusFilter === "pending_approval"
            ) {
              setOnboardingFilter("");
              setStatusFilter("");
            } else {
              setOnboardingFilter("completed");
              setStatusFilter("pending_approval");
            }
            setPage(1);
          }}
          className="h-9 text-xs gap-1.5 sm:shrink-0"
        >
          <ClipboardCheck className="h-3.5 w-3.5 text-indigo-600" />
          Awaiting HR Approval
        </Button>

        <div className="w-full sm:w-48 sm:shrink-0">
          <Select
            aria-label="Sort employees"
            value={sortOption}
            onChange={(e) => {
              setSortOption(
                e.target.value as `${EmployeeSortField}:${SortOrder}`,
              );
              setPage(1);
            }}
            className="h-9 text-xs"
          >
            {EMPLOYEE_SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>

        <Button
          type="button"
          variant={showMoreFilters ? "secondary" : "outline"}
          size="sm"
          onClick={() => setShowMoreFilters((prev) => !prev)}
          className="h-9 text-xs gap-1.5 sm:shrink-0"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          More Filters
        </Button>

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

      {showMoreFilters && (
        <div className="rounded-lg border border-border bg-card/60 p-3 flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-3">
          <div className="w-full sm:w-56">
            <label className="block text-[11px] font-medium text-muted-foreground mb-1">
              Reporting Manager
            </label>
            <Select
              aria-label="Filter employees by reporting manager"
              value={reportingManagerFilter}
              onChange={(e) => {
                setReportingManagerFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 text-xs"
            >
              <option value="">All Managers</option>
              {managerFilterOptions.map((mgr) => (
                <option key={mgr.id} value={mgr.id}>
                  {mgr.firstName} {mgr.lastName} ({mgr.employeeCode})
                </option>
              ))}
            </Select>
          </div>
          <div className="w-full sm:w-44">
            <Input
              label="Joined From"
              type="date"
              value={joiningDateFrom}
              onChange={(e) => {
                setJoiningDateFrom(e.target.value);
                setPage(1);
              }}
              className="h-9 text-xs"
            />
          </div>
          <div className="w-full sm:w-44">
            <Input
              label="Joined To"
              type="date"
              value={joiningDateTo}
              onChange={(e) => {
                setJoiningDateTo(e.target.value);
                setPage(1);
              }}
              className="h-9 text-xs"
            />
          </div>
          {isJoiningRangeInvalid && (
            <p className="text-xs text-destructive" role="alert">
              Joined From date cannot be after Joined To date.
            </p>
          )}
        </div>
      )}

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
        optionsError={
          departmentsError ||
          designationsError ||
          branchesError ||
          teamsError
        }
        onRetryOptions={() => {
          void Promise.all([
            refetchDepartments(),
            refetchDesignations(),
            refetchBranches(),
            refetchTeams(),
          ]);
        }}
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
                      User Account &amp; Onboarding
                    </span>
                    <div className="flex flex-wrap items-center gap-2 mt-0.5">
                      <strong>
                        {selectedEmp.userId ? "Linked" : "Not Linked"}
                      </strong>
                      {selectedEmp.onboardingStatus && (
                        <Badge
                          variant={
                            ONBOARDING_BADGE_MAP[selectedEmp.onboardingStatus]
                              ?.variant || "outline"
                          }
                          className="text-[10px]"
                        >
                          {ONBOARDING_BADGE_MAP[selectedEmp.onboardingStatus]
                            ?.label || selectedEmp.onboardingStatus}
                        </Badge>
                      )}
                      {canInvite &&
                        !selectedEmp.userId &&
                        selectedEmp.onboardingStatus === "pending_invite" &&
                        selectedEmp.employmentStatus !== "resigned" &&
                        selectedEmp.employmentStatus !== "terminated" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={invitingId === selectedEmp.id}
                            onClick={() => handleInviteEmployee(selectedEmp)}
                            className="h-6 px-2 text-[11px] gap-1"
                          >
                            {invitingId === selectedEmp.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Send className="h-3 w-3" />
                            )}
                            Send Invite
                          </Button>
                        )}
                      {!selectedEmp.userId &&
                        selectedEmp.onboardingStatus === "invited" && (
                          <span className="text-[11px] text-muted-foreground">
                            Invitation pending acceptance (valid 7 days)
                          </span>
                        )}
                      {(selectedEmp.employmentStatus === "pending_approval" ||
                        selectedEmp.onboardingStatus === "completed") && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setReviewingEmp(selectedEmp)}
                          className="h-6 px-2 text-[11px] gap-1 border-indigo-500/30 text-indigo-600"
                        >
                          <ClipboardCheck className="h-3 w-3" />
                          Review Onboarding
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                {canAssignShift && (
                  <div className="p-3 rounded-lg border border-border space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-indigo-600" /> Assigned
                        Work Shift
                      </p>
                      <Badge variant="outline" className="text-[10px]">
                        {selectedEmp.shiftId
                          ? shifts.find((s) => s.id === selectedEmp.shiftId)
                              ?.name || "Custom Shift Assigned"
                          : "Organization Default Shift"}
                      </Badge>
                    </div>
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
                {selectedEmp.employmentStatus === "pending_approval" && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <p className="font-semibold text-foreground">
                        Activation Requires Onboarding Verification
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Employees in <code>pending_approval</code> cannot be
                        moved to Active or Probation via manual status transition.
                        {canApproveOnboarding
                          ? " Use Onboarding Review to verify checklist and approve."
                          : " Contact an authorized onboarding approver."}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setReviewingEmp(selectedEmp)}
                      className="h-7 text-xs gap-1 border-indigo-500/30 text-indigo-600"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      Open Onboarding Review
                    </Button>
                  </div>
                )}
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
                        {selectedEmp.employmentStatus !== "pending_approval" && (
                          <>
                            <option value="active">Active</option>
                            <option value="probation">Probation</option>
                            <option value="notice_period">Notice Period</option>
                          </>
                        )}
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
              <div className="p-4 rounded-lg border border-border text-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    Bank Account Information
                  </span>
                  {canEdit && !loadingBank && !bankError && !isEditingBank && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={openBankEdit}
                    >
                      <Pencil className="h-3.5 w-3.5 mr-1.5" />
                      {bankDetails?.accountNumber
                        ? "Edit Bank Details"
                        : "Add Bank Details"}
                    </Button>
                  )}
                </div>

                {loadingBank ? (
                  <Loader2 className="h-4 w-4 animate-spin inline mr-2" />
                ) : bankError ? (
                  <p className="text-destructive">
                    {getErrorMessage(
                      bankErrObj,
                      "Unable to load bank details.",
                    )}
                  </p>
                ) : isEditingBank && canEdit ? (
                  <form onSubmit={handleSaveBankDetails} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-muted-foreground block">
                          Account Holder Name *
                        </label>
                        <Input
                          value={bankForm.accountHolderName}
                          onChange={(e) =>
                            setBankForm((prev) => ({
                              ...prev,
                              accountHolderName: e.target.value,
                            }))
                          }
                          placeholder="Full name as per bank records"
                        />
                        {bankFieldErrors.accountHolderName && (
                          <p className="text-[11px] text-destructive">
                            {bankFieldErrors.accountHolderName}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-muted-foreground block">
                          Bank Name *
                        </label>
                        <Input
                          value={bankForm.bankName}
                          onChange={(e) =>
                            setBankForm((prev) => ({
                              ...prev,
                              bankName: e.target.value,
                            }))
                          }
                          placeholder="e.g. HDFC Bank"
                        />
                        {bankFieldErrors.bankName && (
                          <p className="text-[11px] text-destructive">
                            {bankFieldErrors.bankName}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-muted-foreground block">
                          Account Number *
                        </label>
                        <Input
                          value={bankForm.accountNumber}
                          onChange={(e) =>
                            setBankForm((prev) => ({
                              ...prev,
                              accountNumber: e.target.value,
                            }))
                          }
                          placeholder={
                            bankDetails?.accountNumber
                              ? `Current: ${bankDetails.accountNumber} — enter full 9-18 digits`
                              : "9 to 18 digit account number"
                          }
                          inputMode="numeric"
                          autoComplete="off"
                        />
                        {bankFieldErrors.accountNumber && (
                          <p className="text-[11px] text-destructive">
                            {bankFieldErrors.accountNumber}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-muted-foreground block">
                          IFSC Code *
                        </label>
                        <Input
                          value={bankForm.ifscCode}
                          onChange={(e) =>
                            setBankForm((prev) => ({
                              ...prev,
                              ifscCode: e.target.value.toUpperCase(),
                            }))
                          }
                          placeholder="e.g. HDFC0001234"
                        />
                        {bankFieldErrors.ifscCode && (
                          <p className="text-[11px] text-destructive">
                            {bankFieldErrors.ifscCode}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-muted-foreground block">
                          Branch Name
                        </label>
                        <Input
                          value={bankForm.branchName}
                          onChange={(e) =>
                            setBankForm((prev) => ({
                              ...prev,
                              branchName: e.target.value,
                            }))
                          }
                          placeholder="Optional branch location"
                        />
                        {bankFieldErrors.branchName && (
                          <p className="text-[11px] text-destructive">
                            {bankFieldErrors.branchName}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setIsEditingBank(false);
                          setBankFieldErrors({});
                        }}
                        disabled={savingBank}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" size="sm" disabled={savingBank}>
                        {savingBank && (
                          <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                        )}
                        Save Bank Details
                      </Button>
                    </div>
                  </form>
                ) : !bankDetails ||
                  (!bankDetails.bankName && !bankDetails.accountNumber) ? (
                  <p className="text-muted-foreground">
                    No bank details on file for this employee.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-muted-foreground block">
                        Account Holder
                      </span>
                      <strong>{bankDetails.accountHolderName || "—"}</strong>
                    </div>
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
                  {loadingDocs ? (
                    <p className="text-xs text-muted-foreground text-center py-4">
                      <Loader2 className="h-4 w-4 animate-spin inline mr-1.5" />
                      Loading documents...
                    </p>
                  ) : docsError ? (
                    <p className="text-xs text-destructive text-center py-4">
                      {getErrorMessage(
                        docsErrObj,
                        "Unable to load employee documents.",
                      )}
                    </p>
                  ) : (docsRes?.data || []).length === 0 ? (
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
                              try {
                                const url = await getEmployeeDocumentDownloadUrl(
                                  selectedEmp.id,
                                  doc.id,
                                );
                                window.open(url, "_blank", "noopener,noreferrer");
                              } catch (err: unknown) {
                                toast.error("Download failed", {
                                  description: getErrorMessage(err),
                                });
                              }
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
                                if (
                                  !confirm(
                                    `Delete document "${doc.originalFileName}"?`,
                                  )
                                ) {
                                  return;
                                }
                                try {
                                  await deleteEmployeeDocument(
                                    selectedEmp.id,
                                    doc.id,
                                  );
                                  toast.success("Document removed");
                                  refetchDocs();
                                } catch (err: unknown) {
                                  toast.error("Delete failed", {
                                    description: getErrorMessage(err),
                                  });
                                }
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

      <OnboardingReviewModal
        isOpen={Boolean(reviewingEmp)}
        onClose={() => setReviewingEmp(null)}
        employee={reviewingEmp}
        deptMap={deptMap}
        desigMap={desigMap}
        branchMap={branchMap}
        onActionSuccess={(updated) => {
          setReviewingEmp(updated);
          setSelectedEmp((prev) =>
            prev && prev.id === updated.id ? updated : prev,
          );
        }}
      />
    </div>
  );
}
