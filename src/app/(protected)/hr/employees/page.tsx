"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { type ColumnDef } from "@tanstack/react-table";
import {
  AlertCircle,
  ArrowRightLeft,
  ClipboardCheck,
  Plus,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  Users,
  Mail,
  Building,
  Calendar,
  ChevronDown,
  Eye,
  MapPin,
  Pencil,
  Phone,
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
  ApiError,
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
import { ConfirmActionModal } from "@/components/ui/confirm-modal";
import { EmployeeFormModal } from "@/features/hr/employees/components/EmployeeFormModal";
import { OnboardingReviewModal } from "@/features/hr/employees/components/OnboardingReviewModal";
import { TransferEmployeeModal } from "@/features/hr/employees/components/TransferEmployeeModal";
import { ReassignDirectReportsModal } from "@/features/hr/employees/components/ReassignDirectReportsModal";
import { formatEmploymentStatusLabel } from "@/features/hr/employees/onboardingReviewHelpers";
import {
  formatEmployeeCountLabel,
  formatEmployeeJoinedDate,
  getDirectoryOnboardingState,
  getEmployeeFullName,
  getEmployeeInitials,
  shouldShowDirectoryOnboardingReview,
} from "@/features/hr/employees/directoryHelpers";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import {
  ACTIVE_MANAGER_EMPLOYMENT_STATUSES,
  EMPLOYEES_DEFAULT_LIMIT,
  employeeKeys,
  getEmployeeById,
  invalidateEmployeeBankQueries,
  invalidateEmployeeDetailAndDirectory,
  invalidateEmployeeDocumentQueries,
  invalidateEmployeeSalaryQueries,
  invalidateEmployeeStatusQueries,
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
import { AsyncEmployeeSelect } from "@/features/hr/shared/components/AsyncEmployeeSelect";
import {
  SubmitBankDetailsSchema,
  UpdateEmploymentStatusSchema,
} from "@/schemas/employee.schema";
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
  getActiveAssignableShifts,
  resolveEmployeeShiftAssignment,
} from "@/features/hr/attendance/shiftUtils";
import {
  listSalaryStructures,
  getCurrentEmployeeSalary,
  getEmployeeSalaryHistory,
  assignEmployeeSalary,
} from "@/features/hr/salary/salaryService";
import {
  getInitialAssignEffectiveFrom,
  mapAssignSalaryError,
  toIsoCalendarDate,
  validateSalaryAssignmentEffectiveFrom,
  type SalaryAssignmentField,
} from "@/features/hr/salary/salaryAssignmentValidation";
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

const VALID_EMPLOYMENT_STATUSES = new Set<EmploymentStatus>([
  "pending_approval",
  "active",
  "probation",
  "notice_period",
  "terminated",
  "resigned",
]);
const VALID_ONBOARDING_STATUSES = new Set<OnboardingStatus>([
  "pending_invite",
  "invited",
  "in_progress",
  "completed",
]);

function EmployeesPageContent() {
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get("search") ?? "";
  const urlDeptId = searchParams.get("departmentId") ?? "";
  const urlBranchId = searchParams.get("branchId") ?? "";
  const urlStatusParam = searchParams.get("employmentStatus");
  const urlOnboardingParam = searchParams.get("onboardingStatus");
  const initialStatus: EmploymentStatus | "" =
    urlStatusParam &&
    VALID_EMPLOYMENT_STATUSES.has(urlStatusParam as EmploymentStatus)
      ? (urlStatusParam as EmploymentStatus)
      : "";
  const initialOnboarding: OnboardingStatus | "" =
    urlOnboardingParam &&
    VALID_ONBOARDING_STATUSES.has(urlOnboardingParam as OnboardingStatus)
      ? (urlOnboardingParam as OnboardingStatus)
      : "";

  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canView = hasPermission("employees.view");
  const canViewBankDetails = canView;
  const canCreate = hasPermission("employees.create");
  const canEdit = hasPermission("employees.edit");
  const canDelete = hasPermission("employees.delete");
  const canInvite = hasPermission("employees.assign");
  const canTransfer = hasPermission(PERMISSIONS.EMPLOYEES_TRANSFER);
  const canApproveOnboarding = hasPermission(PERMISSIONS.ONBOARDING_APPROVE);
  const canViewSalary = hasPermission(PERMISSIONS.EMPLOYEE_SALARIES_VIEW);
  const canAssignSalary = hasPermission(PERMISSIONS.EMPLOYEE_SALARIES_ASSIGN);
  const canShowSalaryTab = canViewSalary || canAssignSalary;
  const canAssignShift = hasPermission("attendance.edit");

  const [searchInput, setSearchInput] = React.useState(urlSearch);
  const [deptFilter, setDeptFilter] = React.useState(urlDeptId);
  const [teamFilter, setTeamFilter] = React.useState("");
  const [branchFilter, setBranchFilter] = React.useState(urlBranchId);
  const [designationFilter, setDesignationFilter] = React.useState("");
  const [employmentTypeFilter, setEmploymentTypeFilter] = React.useState<
    EmploymentType | ""
  >("");
  const [statusFilter, setStatusFilter] = React.useState<EmploymentStatus | "">(
    initialStatus,
  );
  const [onboardingFilter, setOnboardingFilter] = React.useState<
    OnboardingStatus | ""
  >(initialOnboarding);
  const [reportingManagerFilter, setReportingManagerFilter] =
    React.useState("");
  const [joiningDateFrom, setJoiningDateFrom] = React.useState("");
  const [joiningDateTo, setJoiningDateTo] = React.useState("");
  const [sortOption, setSortOption] = React.useState<
    `${EmployeeSortField}:${SortOrder}`
  >("firstName:asc");
  const [showMoreFilters, setShowMoreFilters] = React.useState(
    Boolean(urlBranchId || initialOnboarding),
  );
  const [invitingId, setInvitingId] = React.useState<string | null>(null);
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(EMPLOYEES_DEFAULT_LIMIT);

  React.useEffect(() => {
    setSearchInput(urlSearch);
    setDeptFilter(urlDeptId);
    setBranchFilter(urlBranchId);
    setStatusFilter(
      urlStatusParam &&
        VALID_EMPLOYMENT_STATUSES.has(urlStatusParam as EmploymentStatus)
        ? (urlStatusParam as EmploymentStatus)
        : "",
    );
    const nextOnboarding =
      urlOnboardingParam &&
      VALID_ONBOARDING_STATUSES.has(urlOnboardingParam as OnboardingStatus)
        ? (urlOnboardingParam as OnboardingStatus)
        : "";
    setOnboardingFilter(nextOnboarding);
    if (urlBranchId || nextOnboarding) {
      setShowMoreFilters(true);
    }
    setPage(1);
  }, [
    urlSearch,
    urlDeptId,
    urlBranchId,
    urlStatusParam,
    urlOnboardingParam,
  ]);

  // Create / Edit modal state
  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [editingEmployee, setEditingEmployee] = React.useState<Employee | null>(
    null,
  );

  // 360° Details modal state (selectedEmp is modal placeholder only; detail query is authoritative)
  const [selectedEmp, setSelectedEmp] = React.useState<Employee | null>(null);
  const [detailOpenTimestamp, setDetailOpenTimestamp] = React.useState(0);
  const [reviewingEmp, setReviewingEmp] = React.useState<Employee | null>(null);
  const [transferEmp, setTransferEmp] = React.useState<Employee | null>(null);
  const [reassignEmp, setReassignEmp] = React.useState<Employee | null>(null);
  const [confirmDeleteEmp, setConfirmDeleteEmp] =
    React.useState<Employee | null>(null);
  const [deletingEmp, setDeletingEmp] = React.useState(false);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = React.useState<{
    employeeId: string;
    docId: string;
    name: string;
  } | null>(null);
  const [statusNeedsHandover, setStatusNeedsHandover] = React.useState(false);
  const [detailTab, setDetailTab] = React.useState<
    "profile" | "status" | "bank" | "docs" | "salary"
  >("profile");
  const [newStatus, setNewStatus] = React.useState<EmploymentStatus>("active");
  const [statusReason, setStatusReason] = React.useState("");
  const [statusLastWorkingDate, setStatusLastWorkingDate] = React.useState("");
  const [statusTerminationDate, setStatusTerminationDate] = React.useState("");
  const [statusFieldErrors, setStatusFieldErrors] = React.useState<
    Partial<Record<"lastWorkingDate" | "terminationDate", string>>
  >({});
  const [statusFormError, setStatusFormError] = React.useState<string | null>(
    null,
  );
  const [updatingStatus, setUpdatingStatus] = React.useState(false);
  const [docCategory, setDocCategory] =
    React.useState<EmployeeDocumentCategory>("ID_PROOF");
  const [docFile, setDocFile] = React.useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = React.useState(false);
  const [deletingDocId, setDeletingDocId] = React.useState<string | null>(null);
  const docFileInputRef = React.useRef<HTMLInputElement>(null);
  const [assignStructId, setAssignStructId] = React.useState("");
  const [assignEffectiveFrom, setAssignEffectiveFrom] = React.useState(
    () => new Date().toISOString().split("T")[0],
  );
  const [assignServerFieldErrors, setAssignServerFieldErrors] = React.useState<
    Partial<Record<SalaryAssignmentField, string>>
  >({});
  const [assignFormError, setAssignFormError] = React.useState<string | null>(
    null,
  );
  const [assigningSalary, setAssigningSalary] = React.useState(false);
  const assignStructSelectId = React.useId();
  const assignEffectiveFromInputId = React.useId();
  const [selectedShiftId, setSelectedShiftId] = React.useState("");
  const [assigningShift, setAssigningShift] = React.useState(false);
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
  const selectedIdRef = React.useRef(selectedId);
  React.useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  const {
    data: detailedEmp,
    isLoading: loadingDetail,
    isFetching: fetchingDetail,
    isError: detailError,
    error: detailErrObj,
    dataUpdatedAt: detailDataUpdatedAt,
    refetch: refetchDetail,
  } = useQuery({
    queryKey: employeeKeys.detail(selectedId),
    queryFn: ({ signal }) => getEmployeeById(selectedId, { signal }),
    enabled: Boolean(selectedId) && canView,
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const hasCurrentDetail =
    Boolean(detailedEmp) &&
    detailedEmp?.id === selectedId &&
    !detailError &&
    detailDataUpdatedAt >= detailOpenTimestamp;
  const activeDetailEmp = hasCurrentDetail ? detailedEmp! : null;
  const assignEmployeeJoiningDate = (activeDetailEmp ?? selectedEmp)?.dateOfJoining;
  const assignJoiningDateMin = toIsoCalendarDate(assignEmployeeJoiningDate);
  const assignClientDateError = React.useMemo(() => {
    if (!assignEffectiveFrom) return null;
    return validateSalaryAssignmentEffectiveFrom(
      assignEffectiveFrom,
      assignEmployeeJoiningDate,
    );
  }, [assignEffectiveFrom, assignEmployeeJoiningDate]);
  const assignEffectiveFromError =
    assignClientDateError ?? assignServerFieldErrors.effectiveFrom ?? null;
  const assignStructError = assignServerFieldErrors.salaryStructureId ?? null;
  const isAssignDateInvalid =
    !assignEffectiveFrom || Boolean(assignEffectiveFromError);
  const isDetailLoading =
    Boolean(selectedId) &&
    !detailError &&
    (loadingDetail || (fetchingDetail && !hasCurrentDetail));

  const {
    data: shifts = [],
    isLoading: loadingShifts,
    isError: shiftsError,
    error: shiftsErrObj,
    isFetching: fetchingShifts,
    refetch: refetchShifts,
  } = useQuery({
    queryKey: ["shifts-for-emp"],
    queryFn: ({ signal }) => listShifts(undefined, { signal }),
    enabled:
      Boolean(selectedId) &&
      detailTab === "profile" &&
      canView &&
      canAssignShift,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
  const { data: salaryStructsRes } = useQuery({
    queryKey: ["salary-structures-active"],
    queryFn: ({ signal }) =>
      listSalaryStructures({ isActive: true, limit: 100 }, { signal }),
    enabled:
      Boolean(selectedId) &&
      detailTab === "salary" &&
      canView &&
      canAssignSalary,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
  const salaryStructures = salaryStructsRes?.data || [];

  const {
    data: statusHistoryRes,
    isLoading: loadingHistory,
    isError: historyError,
    error: historyErrObj,
    refetch: refetchHistory,
  } = useQuery({
    queryKey: employeeKeys.statusHistory(selectedId, { limit: 30 }),
    queryFn: ({ signal }) =>
      getEmployeeStatusHistory(selectedId, { limit: 30 }, { signal }),
    enabled: Boolean(selectedId) && detailTab === "status" && canView,
    staleTime: ORG_LIST_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
  const {
    data: bankDetails,
    isLoading: loadingBank,
    isError: bankError,
    error: bankErrObj,
    refetch: refetchBank,
  } = useQuery({
    queryKey: employeeKeys.bankDetails(selectedId),
    queryFn: ({ signal }) => getEmployeeBankDetails(selectedId, { signal }),
    enabled: Boolean(selectedId) && detailTab === "bank" && canViewBankDetails,
    staleTime: ORG_LIST_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
  const {
    data: docsRes,
    isLoading: loadingDocs,
    isError: docsError,
    error: docsErrObj,
    refetch: refetchDocs,
  } = useQuery({
    queryKey: employeeKeys.documents(selectedId, { limit: 50 }),
    queryFn: ({ signal }) =>
      listEmployeeDocuments(selectedId, { limit: 50 }, { signal }),
    enabled: Boolean(selectedId) && detailTab === "docs" && canView,
    staleTime: ORG_LIST_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
  const {
    data: currentSalary,
    isLoading: loadingCurrentSalary,
    isError: currentSalaryError,
    error: currentSalaryErrObj,
    refetch: refetchCurrentSal,
  } = useQuery({
    queryKey: employeeKeys.salaryCurrent(selectedId),
    queryFn: ({ signal }) =>
      getCurrentEmployeeSalary(selectedId, undefined, { signal }),
    enabled: Boolean(selectedId) && detailTab === "salary" && canViewSalary,
    staleTime: ORG_LIST_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
  const {
    data: salaryHistoryRes,
    isLoading: loadingSalaryHistory,
    isError: salaryHistoryError,
    error: salaryHistoryErrObj,
    refetch: refetchSalHistory,
  } = useQuery({
    queryKey: employeeKeys.salaryHistory(selectedId, { limit: 20 }),
    queryFn: ({ signal }) =>
      getEmployeeSalaryHistory(selectedId, { limit: 20 }, { signal }),
    enabled: Boolean(selectedId) && detailTab === "salary" && canViewSalary,
    staleTime: ORG_LIST_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });

  const resetEmployee360LocalState = React.useCallback(
    (emp: Employee | null) => {
      setDetailTab("profile");
      setNewStatus(
        emp
          ? emp.employmentStatus === "pending_approval"
            ? "resigned"
            : emp.employmentStatus
          : "active",
      );
      setStatusReason("");
      setStatusLastWorkingDate("");
      setStatusTerminationDate("");
      setStatusFieldErrors({});
      setStatusFormError(null);
      setUpdatingStatus(false);
      setDocCategory("ID_PROOF");
      setDocFile(null);
      if (docFileInputRef.current) {
        docFileInputRef.current.value = "";
      }
      setUploadingDoc(false);
      setDeletingDocId(null);
      setAssignStructId("");
      setAssignEffectiveFrom(
        getInitialAssignEffectiveFrom(emp?.dateOfJoining),
      );
      setAssignServerFieldErrors({});
      setAssignFormError(null);
      setAssigningSalary(false);
      setSelectedShiftId(emp ? emp.shiftId || "" : "");
      setAssigningShift(false);
      setIsEditingBank(false);
      setBankForm({
        accountHolderName: "",
        bankName: "",
        accountNumber: "",
        ifscCode: "",
        branchName: "",
      });
      setBankFieldErrors({});
      setSavingBank(false);
    },
    [],
  );

  const openDetails = React.useCallback(
    (emp: Employee) => {
      selectedIdRef.current = emp.id;
      setDetailOpenTimestamp(Date.now());
      setSelectedEmp(emp);
      resetEmployee360LocalState(emp);
    },
    [resetEmployee360LocalState],
  );

  const closeDetails = () => {
    selectedIdRef.current = "";
    setSelectedEmp(null);
    resetEmployee360LocalState(null);
  };

  React.useEffect(() => {
    if (!activeDetailEmp || activeDetailEmp.id !== selectedId) return;
    setSelectedShiftId(activeDetailEmp.shiftId || "");
    setNewStatus(
      activeDetailEmp.employmentStatus === "pending_approval"
        ? "resigned"
        : activeDetailEmp.employmentStatus,
    );
  }, [activeDetailEmp, selectedId]);

  const openBankEdit = () => {
    const empForName = activeDetailEmp;
    setBankForm({
      accountHolderName:
        bankDetails?.accountHolderName ||
        (empForName
          ? `${empForName.firstName} ${empForName.lastName}`.trim()
          : ""),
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
    if (!activeDetailEmp || !canEdit || savingBank) return;

    const targetEmployeeId = activeDetailEmp.id;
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
      await updateEmployeeBankDetails(targetEmployeeId, parsed.data);
      toast.success("Employee bank details updated");
      if (selectedIdRef.current === targetEmployeeId) {
        setIsEditingBank(false);
        setBankForm((prev) => ({ ...prev, accountNumber: "" }));
      }
      await invalidateEmployeeBankQueries(queryClient, targetEmployeeId);
    } catch (err: unknown) {
      if (selectedIdRef.current !== targetEmployeeId) return;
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
    if (!activeDetailEmp || !canEdit || updatingStatus) return;

    const targetEmployeeId = activeDetailEmp.id;
    setStatusFieldErrors({});
    setStatusFormError(null);

    if (
      activeDetailEmp.employmentStatus === "pending_approval" &&
      (newStatus === "active" || newStatus === "probation")
    ) {
      const msg =
        "Use Onboarding Review to verify and activate a pending_approval employee.";
      setStatusFormError(msg);
      toast.warning("Onboarding Verification Required", {
        description: msg,
      });
      return;
    }

    const candidatePayload = {
      employmentStatus: newStatus,
      reason: statusReason.trim() || undefined,
      ...(newStatus === "resigned"
        ? { lastWorkingDate: statusLastWorkingDate || undefined }
        : {}),
      ...(newStatus === "terminated"
        ? {
            terminationDate: statusTerminationDate || undefined,
            ...(statusLastWorkingDate
              ? { lastWorkingDate: statusLastWorkingDate }
              : {}),
          }
        : {}),
    };

    const parsed = UpdateEmploymentStatusSchema.safeParse(candidatePayload);
    if (!parsed.success) {
      const nextFieldErrors: Partial<
        Record<"lastWorkingDate" | "terminationDate", string>
      > = {};
      let generalMsg: string | null = null;
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === "lastWorkingDate" || key === "terminationDate") {
          if (!nextFieldErrors[key]) {
            nextFieldErrors[key] = issue.message;
          }
        } else if (!generalMsg) {
          generalMsg = issue.message;
        }
      }
      setStatusFieldErrors(nextFieldErrors);
      if (generalMsg) {
        setStatusFormError(generalMsg);
      }
      return;
    }

    setUpdatingStatus(true);
    setStatusNeedsHandover(false);
    try {
      const updated = await updateEmployeeStatus(targetEmployeeId, parsed.data);
      queryClient.setQueryData(employeeKeys.detail(targetEmployeeId), updated);
      toast.success("Employment status updated");
      if (selectedIdRef.current === targetEmployeeId) {
        setSelectedEmp(updated);
        setStatusReason("");
        setStatusLastWorkingDate("");
        setStatusTerminationDate("");
        setStatusFieldErrors({});
        setStatusFormError(null);
        setStatusNeedsHandover(false);
      }
      await invalidateEmployeeStatusQueries(queryClient, targetEmployeeId);
    } catch (err: unknown) {
      if (selectedIdRef.current !== targetEmployeeId) return;
      const mapped = mapValidationIssuesToFields(err, [
        "lastWorkingDate",
        "terminationDate",
      ] as const);
      if (Object.keys(mapped.fieldErrors).length > 0) {
        setStatusFieldErrors(mapped.fieldErrors);
      }
      const message = getErrorMessage(err, "Failed to update employment status.");
      setStatusFormError(message);
      const isHandoverBlock =
        (err instanceof ApiError && err.status === 409) ||
        message.toLowerCase().includes("direct report");
      setStatusNeedsHandover(isHandoverBlock);
      toast.error("Failed to update status", {
        description: message,
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAssignShift = async () => {
    if (!activeDetailEmp || assigningShift) return;
    if (!ACTIVE_MANAGER_EMPLOYMENT_STATUSES.includes(activeDetailEmp.employmentStatus)) {
      toast.error("Employee not eligible", {
        description: `Cannot assign shift while status is '${formatEmploymentStatusLabel(activeDetailEmp.employmentStatus)}'.`,
      });
      return;
    }
    const targetEmployeeId = activeDetailEmp.id;
    const nextShiftId = selectedShiftId || null;
    if ((activeDetailEmp.shiftId ?? null) === nextShiftId) {
      return;
    }
    if (
      nextShiftId &&
      !shifts.some((s) => s.id === nextShiftId && s.isActive)
    ) {
      toast.error("Invalid shift selection", {
        description: "Inactive or unavailable shifts cannot be assigned.",
      });
      return;
    }
    setAssigningShift(true);
    try {
      await assignEmployeeShift(targetEmployeeId, nextShiftId);
      toast.success(
        nextShiftId
          ? "Shift assigned to employee"
          : "Reverted to default shift",
      );
      queryClient.setQueryData<Employee | undefined>(
        employeeKeys.detail(targetEmployeeId),
        (prev) => (prev ? { ...prev, shiftId: nextShiftId } : prev),
      );
      if (selectedIdRef.current === targetEmployeeId) {
        setSelectedEmp((prev) =>
          prev && prev.id === targetEmployeeId
            ? { ...prev, shiftId: nextShiftId }
            : prev,
        );
      }
      await Promise.all([
        invalidateEmployeeDetailAndDirectory(queryClient, targetEmployeeId),
        invalidateShiftQueries(queryClient),
      ]);
    } catch (err: unknown) {
      toast.error("Shift assignment failed", {
        description: getErrorMessage(err),
      });
    } finally {
      setAssigningShift(false);
    }
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDetailEmp || !docFile || uploadingDoc) return;
    const targetEmployeeId = activeDetailEmp.id;
    setUploadingDoc(true);
    try {
      await uploadEmployeeDocument(targetEmployeeId, docFile, docCategory);
      toast.success("Document uploaded");
      if (selectedIdRef.current === targetEmployeeId) {
        setDocFile(null);
        if (docFileInputRef.current) {
          docFileInputRef.current.value = "";
        }
      }
      await invalidateEmployeeDocumentQueries(queryClient, targetEmployeeId);
    } catch (err: unknown) {
      toast.error("Upload failed", { description: getErrorMessage(err) });
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleAssignSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDetailEmp || assigningSalary) return;

    const targetEmployeeId = activeDetailEmp.id;
    const targetJoiningDate = activeDetailEmp.dateOfJoining;
    const dateValidationError = validateSalaryAssignmentEffectiveFrom(
      assignEffectiveFrom,
      targetJoiningDate,
    );

    if (!assignStructId || dateValidationError) {
      setAssignServerFieldErrors({
        ...(assignStructId
          ? {}
          : { salaryStructureId: "Please select a salary structure." }),
        ...(dateValidationError ? { effectiveFrom: dateValidationError } : {}),
      });
      return;
    }

    setAssignServerFieldErrors({});
    setAssignFormError(null);
    setAssigningSalary(true);
    try {
      await assignEmployeeSalary(targetEmployeeId, {
        salaryStructureId: assignStructId,
        effectiveFrom: assignEffectiveFrom,
      });
      toast.success("Salary structure assigned cleanly");
      if (selectedIdRef.current === targetEmployeeId) {
        setAssignStructId("");
        setAssignServerFieldErrors({});
        setAssignFormError(null);
      }
      await invalidateEmployeeSalaryQueries(queryClient, targetEmployeeId);
    } catch (err: unknown) {
      if (selectedIdRef.current !== targetEmployeeId) return;
      const mapped = mapAssignSalaryError(err, targetJoiningDate);
      if (mapped.shouldToast) {
        toast.error("Salary assignment failed", {
          description: getErrorMessage(err),
        });
      } else {
        setAssignServerFieldErrors(mapped.fieldErrors);
        setAssignFormError(mapped.formError);
      }
    } finally {
      setAssigningSalary(false);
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
        queryClient.setQueryData<Employee | undefined>(
          employeeKeys.detail(emp.id),
          (prev) =>
            prev ? { ...prev, onboardingStatus: res.onboardingStatus } : prev,
        );
        setSelectedEmp((prev) =>
          prev && prev.id === emp.id
            ? { ...prev, onboardingStatus: res.onboardingStatus }
            : prev,
        );
        await invalidateEmployeeDetailAndDirectory(queryClient, emp.id);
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

  const handleDeleteEmployee = React.useCallback((emp: Employee) => {
    setConfirmDeleteEmp(emp);
  }, []);

  const executeDeleteEmployee = React.useCallback(async () => {
    if (!confirmDeleteEmp || deletingEmp) return;
    const emp = confirmDeleteEmp;
    setDeletingEmp(true);
    try {
      await deleteEmployee(emp.id);
      toast.success("Employee deleted");
      setConfirmDeleteEmp(null);
      if (selectedIdRef.current === emp.id) {
        selectedIdRef.current = "";
        setSelectedEmp(null);
        resetEmployee360LocalState(null);
      }
      queryClient.removeQueries({ queryKey: employeeKeys.detail(emp.id) });
      if (employees.length === 1 && page > 1) {
        setPage((p) => p - 1);
      }
      await invalidateEmployeeDetailAndDirectory(queryClient, emp.id);
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      setConfirmDeleteEmp(null);
      if (
        (err instanceof ApiError && err.status === 409) ||
        msg.toLowerCase().includes("direct report")
      ) {
        setReassignEmp(emp);
        toast.error("Reassign direct reports before deleting", {
          description: msg,
        });
      } else {
        toast.error("Delete failed", { description: msg });
      }
    } finally {
      setDeletingEmp(false);
    }
  }, [
    confirmDeleteEmp,
    deletingEmp,
    employees.length,
    page,
    queryClient,
    resetEmployee360LocalState,
  ]);

  const executeDeleteDocument = React.useCallback(async () => {
    if (!confirmDeleteDoc) return;
    const { employeeId: targetEmployeeId, docId } = confirmDeleteDoc;
    setDeletingDocId(docId);
    try {
      await deleteEmployeeDocument(targetEmployeeId, docId);
      toast.success("Document removed");
      setConfirmDeleteDoc(null);
      await invalidateEmployeeDocumentQueries(queryClient, targetEmployeeId);
    } catch (err: unknown) {
      toast.error("Delete failed", {
        description: getErrorMessage(err),
      });
    } finally {
      setDeletingDocId((curr) => (curr === docId ? null : curr));
    }
  }, [confirmDeleteDoc, queryClient]);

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
        meta: {
          headerClassName: "whitespace-nowrap",
          cellClassName: "max-w-[210px]",
        },
        cell: ({ row }) => {
          const e = row.original;
          const fullName = getEmployeeFullName(e.firstName, e.lastName);
          const initials = getEmployeeInitials(e.firstName, e.lastName);
          const designation = desigMap[e.designationId] || "Staff";
          return (
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center font-semibold text-xs shrink-0 select-none ring-1 ring-primary/20"
                aria-hidden="true"
              >
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <div
                  className="text-sm font-bold text-foreground truncate leading-tight"
                  title={fullName}
                >
                  {fullName}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 min-w-0 text-xs text-muted-foreground">
                  <span className="truncate font-medium" title={designation}>
                    {designation}
                  </span>
                  <span
                    className="text-muted-foreground/40 shrink-0"
                    aria-hidden="true"
                  >
                    ·
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-muted-foreground/90 shrink-0">
                    {e.employeeCode}
                  </span>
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
        meta: {
          headerClassName: "whitespace-nowrap",
          cellClassName: "max-w-[160px]",
        },
        cell: ({ row }) => {
          const e = row.original;
          const deptName = deptMap[e.departmentId] || "Unassigned";
          const branchName = branchMap[e.branchId] || "Unassigned";
          return (
            <div className="min-w-0 space-y-1 text-xs">
              <div
                className="flex items-center gap-1.5 min-w-0 font-semibold text-foreground"
                title={deptName}
              >
                <Building
                  className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">{deptName}</span>
              </div>
              <div
                className="flex items-center gap-1.5 min-w-0 text-muted-foreground"
                title={branchName}
              >
                <MapPin
                  className="h-3 w-3 text-muted-foreground/70 shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate text-[11px]">{branchName}</span>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "contact",
        header: "Contact",
        enableSorting: false,
        meta: {
          headerClassName: "whitespace-nowrap",
          cellClassName: "max-w-[195px]",
        },
        cell: ({ row }) => {
          const email = row.original.workEmail;
          const phone = row.original.phoneNumber;
          return (
            <div className="min-w-0 space-y-1 text-xs">
              <div className="flex items-center gap-1.5 min-w-0" title={email}>
                <Mail
                  className="h-3 w-3 text-muted-foreground shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate text-foreground font-medium">{email}</span>
              </div>
              <div
                className="flex items-center gap-1.5 min-w-0 text-muted-foreground"
                title={phone || "No phone number"}
              >
                <Phone
                  className="h-3 w-3 text-muted-foreground/70 shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate tabular-nums text-[11px]">
                  {phone || "Not provided"}
                </span>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "employmentStatus",
        header: "Employment",
        enableSorting: false,
        meta: {
          headerClassName: "whitespace-nowrap",
          cellClassName: "whitespace-nowrap",
        },
        cell: ({ row }) => {
          const status = row.original.employmentStatus || "active";
          return (
            <Badge
              variant={EMP_STATUS_VARIANTS[status] || "secondary"}
              className="h-5 px-2 py-0 text-[10px] font-semibold whitespace-nowrap"
            >
              {formatEmploymentStatusLabel(status)}
            </Badge>
          );
        },
      },
      {
        accessorKey: "onboardingStatus",
        header: "Onboarding",
        enableSorting: false,
        meta: {
          headerClassName: "whitespace-nowrap",
          cellClassName: "whitespace-nowrap",
        },
        cell: ({ row }) => {
          const obState = getDirectoryOnboardingState(row.original);
          return (
            <Badge
              variant={obState.variant}
              className="h-5 px-2 py-0 text-[10px] font-semibold whitespace-nowrap"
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
        enableSorting: false,
        meta: {
          headerClassName: "whitespace-nowrap",
          cellClassName: "whitespace-nowrap",
        },
        cell: ({ row }) => {
          const joinedText = formatEmployeeJoinedDate(
            row.original.dateOfJoining,
          );
          return (
            <div
              className="flex items-center gap-1.5 text-xs text-muted-foreground whitespace-nowrap tabular-nums"
              title={joinedText}
            >
              <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="font-medium">{joinedText}</span>
            </div>
          );
        },
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        meta: {
          headerClassName: "text-right whitespace-nowrap",
          cellClassName: "text-right whitespace-nowrap",
        },
        cell: ({ row }) => {
          const emp = row.original;
          const fullName = getEmployeeFullName(emp.firstName, emp.lastName);
          const canSendInvite =
            canInvite &&
            !emp.userId &&
            emp.onboardingStatus === "pending_invite" &&
            emp.employmentStatus !== "resigned" &&
            emp.employmentStatus !== "terminated";
          const canReviewOnboarding =
            canApproveOnboarding && shouldShowDirectoryOnboardingReview(emp);
          return (
            <div className="inline-flex items-center justify-end gap-1 flex-nowrap">
              {canReviewOnboarding && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setReviewingEmp(emp)}
                  className="h-7 px-2 text-xs gap-1 border-indigo-500/40 bg-indigo-500/5 text-indigo-700 hover:bg-indigo-500/15 dark:text-indigo-300 shrink-0"
                  title="Review onboarding submission"
                >
                  <ClipboardCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Review</span>
                </Button>
              )}
              {canSendInvite && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={invitingId === emp.id}
                  onClick={() => handleInviteEmployee(emp)}
                  className="h-7 w-7 text-indigo-600 hover:bg-indigo-500/10 hover:text-indigo-700 shrink-0"
                  aria-label={`Send onboarding invite to ${fullName}`}
                  title="Send onboarding invite"
                >
                  {invitingId === emp.id ? (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                </Button>
              )}
              {canTransfer &&
                emp.employmentStatus !== "resigned" &&
                emp.employmentStatus !== "terminated" && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setTransferEmp(emp)}
                    className="h-7 w-7 text-indigo-600 hover:bg-indigo-500/10 hover:text-indigo-700 shrink-0"
                    title="Transfer / change reporting manager"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </Button>
                )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => openDetails(emp)}
                className="h-7 w-7 text-muted-foreground hover:text-foreground shrink-0"
                aria-label={`View profile for ${fullName}`}
                title="View complete employee profile"
              >
                <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </Button>
              {canEdit && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => openEditModal(emp)}
                  className="h-7 w-7 text-muted-foreground hover:text-foreground shrink-0"
                  aria-label={`Edit ${fullName}`}
                  title="Edit employee"
                >
                  <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </Button>
              )}
              {canDelete && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => handleDeleteEmployee(emp)}
                  className="h-7 w-7 text-destructive/70 hover:bg-destructive/10 hover:text-destructive shrink-0"
                  aria-label={`Delete ${fullName}`}
                  title="Delete employee"
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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
      canTransfer,
      canApproveOnboarding,
      invitingId,
      openDetails,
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

  const advancedFilterCount =
    (reportingManagerFilter ? 1 : 0) +
    (joiningDateFrom ? 1 : 0) +
    (joiningDateTo ? 1 : 0);

  const activeFilterCount =
    (debouncedSearch ? 1 : 0) +
    (deptFilter ? 1 : 0) +
    (compatibleTeamFilter ? 1 : 0) +
    (branchFilter ? 1 : 0) +
    (designationFilter ? 1 : 0) +
    (employmentTypeFilter ? 1 : 0) +
    (statusFilter ? 1 : 0) +
    (onboardingFilter ? 1 : 0) +
    advancedFilterCount;

  const hasActiveFilters =
    activeFilterCount > 0 || sortOption !== "firstName:asc";

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Employee Directory
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Complete staff profiles, organizational placement, status history,
            KYC documents, bank details, and salary snapshots.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 whitespace-nowrap"
          >
            <Link href="/hr/onboarding">
              <ClipboardCheck className="h-3.5 w-3.5 text-indigo-600" />
              Onboarding Queue
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-9 w-9 shrink-0"
            title="Refresh employee directory"
            aria-label="Refresh employee directory"
          >
            <RefreshCw
              className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
          </Button>
          {canCreate && (
            <Button
              size="sm"
              onClick={openCreateModal}
              className="h-9 gap-1.5 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Employee
            </Button>
          )}
        </div>
      </div>

      {/* Search & Filters */}
      <div className="rounded-xl border border-border bg-card p-3.5 sm:p-4 space-y-3 shadow-sm">
        {/* Top Bar: Search + Sort + Filters Toggle + Reset + Count */}
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="flex-1 min-w-0">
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
              className="w-full sm:max-w-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              className="hidden lg:block h-5 w-px bg-border mx-0.5"
              aria-hidden="true"
            />

            <div className="w-full sm:w-48">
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
              variant={
                showMoreFilters || advancedFilterCount > 0
                  ? "secondary"
                  : "outline"
              }
              size="sm"
              onClick={() => setShowMoreFilters((prev) => !prev)}
              aria-expanded={showMoreFilters}
              className="h-9 text-xs gap-1.5 whitespace-nowrap"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Filters
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary tabular-nums">
                  {activeFilterCount}
                </span>
              )}
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${showMoreFilters ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </Button>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="h-9 px-2.5 text-xs text-muted-foreground hover:text-foreground whitespace-nowrap"
              >
                Reset
                {activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
              </Button>
            )}

            <Badge
              variant="secondary"
              className="h-9 px-3 text-xs font-medium whitespace-nowrap tabular-nums rounded-md"
            >
              <UserCheck
                className="h-3.5 w-3.5 mr-1.5 text-emerald-500"
                aria-hidden="true"
              />
              {formatEmployeeCountLabel(totalCount)}
            </Badge>
          </div>
        </div>

        {/* Quick Status Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-muted-foreground">
            Quick Filter:
          </span>
          <Button
            type="button"
            size="sm"
            variant={!statusFilter ? "default" : "outline"}
            onClick={() => {
              setStatusFilter("");
              setPage(1);
            }}
            className="h-7 px-3 text-xs"
          >
            All Employees
          </Button>
          <Button
            type="button"
            size="sm"
            variant={statusFilter === "active" ? "default" : "outline"}
            onClick={() => {
              setStatusFilter("active");
              setPage(1);
            }}
            className="h-7 px-3 text-xs"
          >
            Active
          </Button>
          <Button
            type="button"
            size="sm"
            variant={statusFilter === "probation" ? "default" : "outline"}
            onClick={() => {
              setStatusFilter("probation");
              setPage(1);
            }}
            className="h-7 px-3 text-xs"
          >
            Probation
          </Button>
          <Button
            type="button"
            size="sm"
            variant={
              onboardingFilter === "completed" &&
              statusFilter === "pending_approval"
                ? "default"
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
            className="h-7 px-3 text-xs gap-1.5"
          >
            <ClipboardCheck
              className="h-3 w-3 shrink-0"
              aria-hidden="true"
            />
            Awaiting Approval
          </Button>
        </div>

        {/* Advanced Filters (Collapsible) */}
        {showMoreFilters && (
          <div className="pt-3 border-t border-border/70 space-y-3">
            {/* Organization Filters */}
            <div>
              <label className="block text-[11px] font-semibold text-foreground mb-2">
                Organization
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                <Select
                  aria-label="Department"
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

                <Select
                  aria-label="Team"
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

                <Select
                  aria-label="Branch"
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

                <Select
                  aria-label="Designation"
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
            </div>

            {/* Employment Filters */}
            <div>
              <label className="block text-[11px] font-semibold text-foreground mb-2">
                Employment
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                <Select
                  aria-label="Employment Type"
                  value={employmentTypeFilter}
                  onChange={(e) => {
                    setEmploymentTypeFilter(e.target.value as EmploymentType | "");
                    setPage(1);
                  }}
                  className="h-9 text-xs"
                >
                  <option value="">All Employment Types</option>
                  {EMPLOYMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {EMPLOYMENT_TYPE_LABELS[t]}
                    </option>
                  ))}
                </Select>

                <Select
                  aria-label="Employment Status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as EmploymentStatus | "");
                    setPage(1);
                  }}
                  className="h-9 text-xs"
                >
                  <option value="">All Statuses</option>
                  {EMPLOYMENT_STATUS_FILTER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>

                <Select
                  aria-label="Onboarding Status"
                  value={onboardingFilter}
                  onChange={(e) => {
                    setOnboardingFilter(e.target.value as OnboardingStatus | "");
                    setPage(1);
                  }}
                  className="h-9 text-xs"
                >
                  <option value="">All Onboarding Statuses</option>
                  {ONBOARDING_STATUS_FILTER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            {/* Additional Filters */}
            <div>
              <label className="block text-[11px] font-semibold text-foreground mb-2">
                Additional Filters
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="w-full">
                  <label className="block text-[11px] font-medium text-muted-foreground mb-1">
                    Reporting Manager
                  </label>
                  <AsyncEmployeeSelect
                    ariaLabel="Reporting manager"
                    value={reportingManagerFilter}
                    onChange={(id) => {
                      setReportingManagerFilter(id);
                      setPage(1);
                    }}
                    placeholder="All Managers"
                    searchPlaceholder="Search managers..."
                    employmentStatuses={[...ACTIVE_MANAGER_EMPLOYMENT_STATUSES]}
                    enabled={canView}
                  />
                </div>
                <div className="w-full">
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
                <div className="w-full">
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
              </div>
              {isJoiningRangeInvalid && (
                <p className="text-xs text-destructive mt-2" role="alert">
                  Joined From date cannot be after Joined To date.
                </p>
              )}
            </div>
          </div>
        )}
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
          tableClassName="w-full"
          headerCellClassName="px-3 h-10 text-[11px]"
          bodyCellClassName="px-3 py-2.5"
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
        onSaved={(updated) => {
          setSelectedEmp((prev) =>
            prev && prev.id === updated.id ? updated : prev,
          );
        }}
      />

      {/* 360° Employee Inspector Modal */}
      <Modal
        isOpen={Boolean(selectedEmp)}
        onClose={closeDetails}
        title={
          (activeDetailEmp ?? selectedEmp)
            ? `${(activeDetailEmp ?? selectedEmp)!.firstName} ${(activeDetailEmp ?? selectedEmp)!.lastName} (${(activeDetailEmp ?? selectedEmp)!.employeeCode})`
            : ""
        }
        description={(activeDetailEmp ?? selectedEmp)?.workEmail}
        className="max-w-3xl"
      >
        {selectedEmp &&
          (isDetailLoading ? (
            <div className="py-12 text-center text-xs text-muted-foreground space-y-2">
              <Loader2 className="h-5 w-5 animate-spin inline mr-2 text-primary" />
              <span>Loading fresh employee profile...</span>
            </div>
          ) : detailError || !activeDetailEmp ? (
            <div className="py-10 text-center space-y-3">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                <AlertCircle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  Unable to load employee details
                </p>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  {getErrorMessage(
                    detailErrObj,
                    "Failed to fetch employee profile from server.",
                  )}
                </p>
              </div>
              <div className="flex items-center justify-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void refetchDetail()}
                  className="gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={closeDetails}
                >
                  Close
                </Button>
              </div>
            </div>
          ) : (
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
                {canViewBankDetails && (
                  <Button
                    size="sm"
                    variant={detailTab === "bank" ? "default" : "ghost"}
                    onClick={() => setDetailTab("bank")}
                    className="h-7 text-xs gap-1"
                  >
                    <Landmark className="h-3.5 w-3.5" /> Bank Details
                  </Button>
                )}
                <Button
                  size="sm"
                  variant={detailTab === "docs" ? "default" : "ghost"}
                  onClick={() => setDetailTab("docs")}
                  className="h-7 text-xs gap-1"
                >
                  <FileArchive className="h-3.5 w-3.5" /> Documents
                </Button>
                {canShowSalaryTab && (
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
                        Employee Code
                      </span>
                      <strong className="font-mono">
                        {activeDetailEmp.employeeCode}
                      </strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">
                        Department
                      </span>
                      <strong>
                        {deptMap[activeDetailEmp.departmentId] || "—"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">
                        Designation
                      </span>
                      <strong>
                        {desigMap[activeDetailEmp.designationId] || "—"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">
                        Branch
                      </span>
                      <strong>
                        {branchMap[activeDetailEmp.branchId] || "—"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">
                        Employment Type
                      </span>
                      <strong className="capitalize">
                        {String(activeDetailEmp.employmentType).replace(
                          "_",
                          " ",
                        )}
                      </strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">
                        Current Status
                      </span>
                      <Badge
                        variant={
                          EMP_STATUS_VARIANTS[
                            activeDetailEmp.employmentStatus
                          ] || "secondary"
                        }
                      >
                        {activeDetailEmp.employmentStatus}
                      </Badge>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">
                        Remote Attendance
                      </span>
                      <Badge
                        variant={
                          activeDetailEmp.isRemoteAllowed
                            ? "success"
                            : "secondary"
                        }
                      >
                        {activeDetailEmp.isRemoteAllowed
                          ? "Allowed"
                          : "Office Only"}
                      </Badge>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">
                        User Account &amp; Onboarding
                      </span>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5">
                        <strong>
                          {activeDetailEmp.userId ? "Linked" : "Not Linked"}
                        </strong>
                        {activeDetailEmp.onboardingStatus && (
                          <Badge
                            variant={
                              ONBOARDING_BADGE_MAP[
                                activeDetailEmp.onboardingStatus
                              ]?.variant || "outline"
                            }
                            className="text-[10px]"
                          >
                            {ONBOARDING_BADGE_MAP[
                              activeDetailEmp.onboardingStatus
                            ]?.label || activeDetailEmp.onboardingStatus}
                          </Badge>
                        )}
                        {canInvite &&
                          !activeDetailEmp.userId &&
                          activeDetailEmp.onboardingStatus ===
                            "pending_invite" &&
                          activeDetailEmp.employmentStatus !== "resigned" &&
                          activeDetailEmp.employmentStatus !== "terminated" && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={invitingId === activeDetailEmp.id}
                              onClick={() =>
                                handleInviteEmployee(activeDetailEmp)
                              }
                              className="h-6 px-2 text-[11px] gap-1"
                            >
                              {invitingId === activeDetailEmp.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Send className="h-3 w-3" />
                              )}
                              Send Invite
                            </Button>
                          )}
                        {!activeDetailEmp.userId &&
                          activeDetailEmp.onboardingStatus === "invited" && (
                            <span className="text-[11px] text-muted-foreground">
                              Invitation pending acceptance (valid 7 days)
                            </span>
                          )}
                        {canApproveOnboarding &&
                          (activeDetailEmp.employmentStatus ===
                            "pending_approval" ||
                            activeDetailEmp.onboardingStatus === "completed") && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setReviewingEmp(activeDetailEmp)}
                              className="h-6 px-2 text-[11px] gap-1 border-indigo-500/30 text-indigo-600"
                            >
                              <ClipboardCheck className="h-3 w-3" />
                              Review Onboarding
                            </Button>
                          )}
                      </div>
                    </div>
                  </div>

                  {canTransfer &&
                    activeDetailEmp.employmentStatus !== "resigned" &&
                    activeDetailEmp.employmentStatus !== "terminated" && (
                      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-indigo-500/20 bg-indigo-500/5">
                        <span className="font-semibold text-foreground">
                          Hierarchy &amp; Reporting Governance
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs gap-1.5"
                            onClick={() => setTransferEmp(activeDetailEmp)}
                          >
                            <ArrowRightLeft className="h-3.5 w-3.5 text-indigo-600" />
                            Transfer / Reassign Manager
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs gap-1.5"
                            onClick={() => setReassignEmp(activeDetailEmp)}
                          >
                            <Users className="h-3.5 w-3.5 text-indigo-600" />
                            Handover Direct Reports
                          </Button>
                        </div>
                      </div>
                    )}

                  {canAssignShift &&
                    (() => {
                      const shiftById = new Map(shifts.map((s) => [s.id, s]));
                      const defaultShift =
                        shifts.find((s) => s.isDefault && s.isActive) ?? null;
                      const activeShiftOptions =
                        getActiveAssignableShifts(shifts);
                      const shiftResolution = resolveEmployeeShiftAssignment(
                        activeDetailEmp.shiftId,
                        shiftById,
                        defaultShift,
                      );
                      const isShiftEligible =
                        ACTIVE_MANAGER_EMPLOYMENT_STATUSES.includes(
                          activeDetailEmp.employmentStatus,
                        );
                      const currentShiftValue = activeDetailEmp.shiftId || "";
                      const isShiftUnchanged =
                        selectedShiftId === currentShiftValue;
                      const isSelectedInactive =
                        Boolean(selectedShiftId) &&
                        !activeShiftOptions.some(
                          (s) => s.id === selectedShiftId,
                        );
                      const canSubmitShift =
                        isShiftEligible &&
                        !assigningShift &&
                        !loadingShifts &&
                        !shiftsError &&
                        !isShiftUnchanged &&
                        !isSelectedInactive;

                      return (
                        <div className="p-3 rounded-lg border border-border space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold flex items-center gap-1.5">
                              <Clock className="h-3.5 w-3.5 text-indigo-600" />{" "}
                              Assigned Work Shift
                            </p>
                            {loadingShifts && shifts.length === 0 ? (
                              <Badge variant="outline" className="text-[10px]">
                                Loading shifts...
                              </Badge>
                            ) : shiftResolution.kind === "assigned" &&
                              shiftResolution.shift ? (
                              <Badge variant="info" className="text-[10px]">
                                {shiftResolution.shift.name} (
                                {shiftResolution.shift.code}:{" "}
                                {shiftResolution.shift.startTime}–
                                {shiftResolution.shift.endTime})
                              </Badge>
                            ) : shiftResolution.kind === "assigned_inactive" &&
                              shiftResolution.shift ? (
                              <Badge variant="warning" className="text-[10px]">
                                {shiftResolution.shift.name} (
                                {shiftResolution.shift.code}) — Inactive
                              </Badge>
                            ) : shiftResolution.kind === "assigned_missing" ? (
                              <Badge variant="warning" className="text-[10px]">
                                Assigned shift unavailable
                              </Badge>
                            ) : shiftResolution.kind === "org_default" &&
                              shiftResolution.shift ? (
                              <Badge variant="outline" className="text-[10px]">
                                Org Default ({shiftResolution.shift.name})
                              </Badge>
                            ) : (
                              <Badge variant="warning" className="text-[10px]">
                                Unassigned (No Org Default)
                              </Badge>
                            )}
                          </div>

                          {shiftsError ? (
                            <div className="rounded-md border border-destructive/30 bg-destructive/5 px-2.5 py-2 text-xs text-destructive flex items-center justify-between gap-2">
                              <span>
                                {getErrorMessage(
                                  shiftsErrObj,
                                  "Unable to load work shifts.",
                                )}
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={fetchingShifts}
                                onClick={() => refetchShifts()}
                                className="h-7 text-xs gap-1 shrink-0"
                              >
                                <RefreshCw
                                  className={`h-3 w-3 ${fetchingShifts ? "animate-spin" : ""}`}
                                  aria-hidden="true"
                                />
                                Retry
                              </Button>
                            </div>
                          ) : (
                            <>
                              {shiftResolution.kind === "assigned_inactive" &&
                                shiftResolution.shift && (
                                  <p className="text-[11px] text-amber-700 dark:text-amber-300">
                                    Assigned shift &ldquo;
                                    {shiftResolution.shift.name}&rdquo; is
                                    inactive. Attendance falls back to{" "}
                                    {shiftResolution.fallbackDefault
                                      ? `${shiftResolution.fallbackDefault.name} (${shiftResolution.fallbackDefault.code})`
                                      : "no organization default shift"}{" "}
                                    until reassigned.
                                  </p>
                                )}

                              {!isShiftEligible && (
                                <p className="text-[11px] text-destructive font-medium">
                                  Employees with status &ldquo;
                                  {formatEmploymentStatusLabel(
                                    activeDetailEmp.employmentStatus,
                                  )}
                                  &rdquo; cannot be assigned shifts.
                                </p>
                              )}

                              <div className="flex flex-wrap items-center gap-2">
                                <select
                                  aria-label="Assigned Work Shift"
                                  value={selectedShiftId}
                                  disabled={
                                    !isShiftEligible ||
                                    assigningShift ||
                                    loadingShifts
                                  }
                                  onChange={(e) =>
                                    setSelectedShiftId(e.target.value)
                                  }
                                  className="h-8 px-2.5 rounded-md border border-input bg-background text-xs flex-1 min-w-[200px]"
                                >
                                  <option value="">
                                    {loadingShifts
                                      ? "Loading shifts..."
                                      : defaultShift
                                        ? `Org Default (${defaultShift.name}: ${defaultShift.startTime}–${defaultShift.endTime})`
                                        : "Unassign (No Default Shift Configured)"}
                                  </option>
                                  {shiftResolution.kind ===
                                    "assigned_inactive" &&
                                    shiftResolution.shift && (
                                      <option
                                        value={shiftResolution.shift.id}
                                        disabled
                                      >
                                        {shiftResolution.shift.name} (
                                        {shiftResolution.shift.code}:{" "}
                                        {shiftResolution.shift.startTime}–
                                        {shiftResolution.shift.endTime})
                                        [Inactive]
                                      </option>
                                    )}
                                  {activeShiftOptions.map((s) => (
                                    <option key={s.id} value={s.id}>
                                      {s.name} ({s.code}: {s.startTime}–
                                      {s.endTime})
                                      {s.isDefault ? " [Default]" : ""}
                                    </option>
                                  ))}
                                </select>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={!canSubmitShift}
                                  onClick={handleAssignShift}
                                  className="h-8 text-xs gap-1"
                                >
                                  {assigningShift && (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  )}
                                  Update Shift
                                </Button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })()}
                </div>
              )}

              {detailTab === "status" && (
                <div className="space-y-4">
                  {activeDetailEmp.employmentStatus === "pending_approval" && (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <p className="font-semibold text-foreground">
                          Activation Requires Onboarding Verification
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Employees in <code>pending_approval</code> cannot be
                          moved to Active or Probation via manual status
                          transition.
                          {canApproveOnboarding
                            ? " Use Onboarding Review to verify checklist and approve."
                            : " Contact an authorized onboarding approver."}
                        </p>
                      </div>
                      {canApproveOnboarding && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setReviewingEmp(activeDetailEmp)}
                          className="h-7 text-xs gap-1 border-indigo-500/30 text-indigo-600"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" />
                          Open Onboarding Review
                        </Button>
                      )}
                    </div>
                  )}
                {canEdit && (
                  <form
                    noValidate
                    onSubmit={handleUpdateStatus}
                    className="p-3 rounded-lg border border-border bg-muted/20 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                      <div>
                        <label
                          htmlFor="emp-360-new-status"
                          className="block text-xs font-medium mb-1.5"
                        >
                          New Status
                        </label>
                        <select
                          id="emp-360-new-status"
                          value={newStatus}
                          disabled={updatingStatus}
                          onChange={(e) => {
                            const next = e.target.value as EmploymentStatus;
                            setNewStatus(next);
                            setStatusFieldErrors({});
                            setStatusFormError(null);
                            if (next !== "resigned" && next !== "terminated") {
                              setStatusLastWorkingDate("");
                            }
                            if (next !== "terminated") {
                              setStatusTerminationDate("");
                            }
                          }}
                          className="h-9 w-full px-2.5 rounded-md border border-input bg-background text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                        >
                          {activeDetailEmp.employmentStatus !==
                            "pending_approval" && (
                            <>
                              <option value="active">Active</option>
                              <option value="probation">Probation</option>
                              <option value="notice_period">
                                Notice Period
                              </option>
                            </>
                          )}
                          <option value="resigned">Resigned</option>
                          <option value="terminated">Terminated</option>
                        </select>
                      </div>

                      {newStatus === "resigned" && (
                        <Input
                          label="Last Working Date"
                          type="date"
                          required
                          disabled={updatingStatus}
                          value={statusLastWorkingDate}
                          error={statusFieldErrors.lastWorkingDate}
                          onChange={(e) => {
                            setStatusLastWorkingDate(e.target.value);
                            setStatusFieldErrors((prev) => ({
                              ...prev,
                              lastWorkingDate: undefined,
                            }));
                            setStatusFormError(null);
                          }}
                          className="h-9 text-xs"
                        />
                      )}

                      {newStatus === "terminated" && (
                        <>
                          <Input
                            label="Termination Date"
                            type="date"
                            required
                            disabled={updatingStatus}
                            value={statusTerminationDate}
                            error={statusFieldErrors.terminationDate}
                            onChange={(e) => {
                              setStatusTerminationDate(e.target.value);
                              setStatusFieldErrors((prev) => ({
                                ...prev,
                                terminationDate: undefined,
                              }));
                              setStatusFormError(null);
                            }}
                            className="h-9 text-xs"
                          />
                          <Input
                            label="Last Working Date"
                            optional
                            type="date"
                            disabled={updatingStatus}
                            value={statusLastWorkingDate}
                            error={statusFieldErrors.lastWorkingDate}
                            onChange={(e) => {
                              setStatusLastWorkingDate(e.target.value);
                              setStatusFieldErrors((prev) => ({
                                ...prev,
                                lastWorkingDate: undefined,
                              }));
                              setStatusFormError(null);
                            }}
                            className="h-9 text-xs"
                          />
                        </>
                      )}

                      <div
                        className={
                          newStatus === "terminated" ? "sm:col-span-1" : "sm:col-span-2"
                        }
                      >
                        <Input
                          label="Audit Reason"
                          optional
                          disabled={updatingStatus}
                          placeholder="Probation completed / resignation submitted..."
                          value={statusReason}
                          onChange={(e) => setStatusReason(e.target.value)}
                          className="h-9 text-xs"
                        />
                      </div>
                    </div>

                    {statusFormError && (
                      <div className="space-y-2" role="alert">
                        <p className="text-xs text-destructive">
                          {statusFormError}
                        </p>
                        {statusNeedsHandover && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs gap-1.5 border-destructive/40 text-destructive"
                            onClick={() => setReassignEmp(activeDetailEmp)}
                          >
                            <Users className="h-3.5 w-3.5" />
                            Reassign Active Direct Reports First
                          </Button>
                        )}
                      </div>
                    )}

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        size="sm"
                        disabled={updatingStatus}
                        className="h-8 gap-1.5"
                      >
                        {updatingStatus && (
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        )}
                        Apply Transition
                      </Button>
                    </div>
                  </form>
                )}
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {loadingHistory ? (
                    <p className="text-xs text-muted-foreground py-4 text-center">
                      <Loader2 className="h-4 w-4 animate-spin inline mr-1.5" />
                      Loading status history...
                    </p>
                  ) : historyError ? (
                    <div className="py-4 text-center space-y-2">
                      <p className="text-xs text-destructive">
                        {getErrorMessage(
                          historyErrObj,
                          "Unable to load status history.",
                        )}
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void refetchHistory()}
                        className="h-7 text-xs gap-1"
                      >
                        <RefreshCw className="h-3 w-3" /> Retry
                      </Button>
                    </div>
                  ) : (statusHistoryRes?.data || []).length === 0 ? (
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
                  <div className="space-y-2">
                    <p className="text-destructive">
                      {getErrorMessage(
                        bankErrObj,
                        "Unable to load bank details.",
                      )}
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void refetchBank()}
                      className="h-7 text-xs gap-1"
                    >
                      <RefreshCw className="h-3 w-3" /> Retry
                    </Button>
                  </div>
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
                      disabled={uploadingDoc}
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
                      ref={docFileInputRef}
                      type="file"
                      accept="application/pdf,image/jpeg,image/png"
                      disabled={uploadingDoc}
                      onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                      className="text-xs flex-1"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={!docFile || uploadingDoc}
                      className="gap-1 h-8"
                    >
                      {uploadingDoc ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}{" "}
                      Upload
                    </Button>
                  </form>
                )}
                {!loadingDocs && !docsError && (
                  <div className="flex items-center justify-between text-xs px-0.5">
                    <span className="font-medium text-muted-foreground">
                      Employee Documents
                    </span>
                    <Badge variant="secondary" className="text-[10px]">
                      {docsRes?.meta.total ?? (docsRes?.data || []).length} Files
                    </Badge>
                  </div>
                )}
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {loadingDocs ? (
                    <p className="text-xs text-muted-foreground text-center py-4">
                      <Loader2 className="h-4 w-4 animate-spin inline mr-1.5" />
                      Loading documents...
                    </p>
                  ) : docsError ? (
                    <div className="py-4 text-center space-y-2">
                      <p className="text-xs text-destructive">
                        {getErrorMessage(
                          docsErrObj,
                          "Unable to load employee documents.",
                        )}
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void refetchDocs()}
                        className="h-7 text-xs gap-1"
                      >
                        <RefreshCw className="h-3 w-3" /> Retry
                      </Button>
                    </div>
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
                                  activeDetailEmp.id,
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
                              disabled={deletingDocId === doc.id}
                              className="h-7 px-2 text-rose-600"
                              onClick={() => {
                                setConfirmDeleteDoc({
                                  employeeId: activeDetailEmp.id,
                                  docId: doc.id,
                                  name: doc.originalFileName,
                                });
                              }}
                            >
                              {deletingDocId === doc.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Trash2 className="h-3 w-3" />
                              )}
                            </Button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {detailTab === "salary" && canShowSalaryTab && (
              <div className="space-y-4 text-xs">
                {canAssignSalary && (
                  <form
                    noValidate
                    onSubmit={handleAssignSalary}
                    className="p-3 rounded border border-border bg-muted/20 space-y-2"
                  >
                    <div className="flex flex-wrap items-start gap-2">
                      <div className="flex-1 min-w-[200px]">
                        <label
                          htmlFor={assignStructSelectId}
                          className="block text-xs font-medium mb-1"
                        >
                          Assign Salary Structure
                        </label>
                        <select
                          id={assignStructSelectId}
                          value={assignStructId}
                          disabled={assigningSalary}
                          aria-invalid={Boolean(assignStructError)}
                          onChange={(e) => {
                            setAssignStructId(e.target.value);
                            setAssignServerFieldErrors((prev) =>
                              prev.salaryStructureId
                                ? { ...prev, salaryStructureId: undefined }
                                : prev,
                            );
                            setAssignFormError(null);
                          }}
                          required
                          className={`h-9 w-full px-2.5 rounded-md border bg-background text-xs transition-colors ${
                            assignStructError
                              ? "border-destructive focus:outline-none focus:ring-2 focus:ring-destructive/25"
                              : "border-input"
                          }`}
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
                        {assignStructError && (
                          <p
                            className="mt-1.5 text-xs font-medium text-destructive flex items-start gap-1.5 leading-snug"
                            role="alert"
                          >
                            <AlertCircle
                              className="h-3.5 w-3.5 shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>{assignStructError}</span>
                          </p>
                        )}
                      </div>
                      <div className="w-full sm:w-auto sm:min-w-[190px] sm:max-w-[280px]">
                        <label
                          htmlFor={assignEffectiveFromInputId}
                          className="block text-xs font-medium mb-1"
                        >
                          Effective From
                        </label>
                        <Input
                          id={assignEffectiveFromInputId}
                          type="date"
                          required
                          min={assignJoiningDateMin ?? undefined}
                          disabled={assigningSalary}
                          value={assignEffectiveFrom}
                          error={assignEffectiveFromError ?? undefined}
                          onChange={(e) => {
                            setAssignEffectiveFrom(e.target.value);
                            setAssignServerFieldErrors((prev) =>
                              prev.effectiveFrom
                                ? { ...prev, effectiveFrom: undefined }
                                : prev,
                            );
                            setAssignFormError(null);
                          }}
                        />
                      </div>
                      <div className="sm:pt-5">
                        <Button
                          type="submit"
                          size="sm"
                          disabled={
                            !assignStructId ||
                            isAssignDateInvalid ||
                            assigningSalary
                          }
                          className="h-9 gap-1"
                        >
                          {assigningSalary && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          Assign Salary
                        </Button>
                      </div>
                    </div>
                    {assignFormError && (
                      <p
                        className="text-xs font-medium text-destructive flex items-start gap-1.5 leading-snug"
                        role="alert"
                      >
                        <AlertCircle
                          className="h-3.5 w-3.5 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{assignFormError}</span>
                      </p>
                    )}
                  </form>
                )}

                {!canViewSalary ? (
                  <p className="text-muted-foreground py-2">
                    Salary snapshot and revision history require{" "}
                    <code>employee.salaries.view</code> permission.
                  </p>
                ) : loadingCurrentSalary || loadingSalaryHistory ? (
                  <p className="text-muted-foreground text-center py-4">
                    <Loader2 className="h-4 w-4 animate-spin inline mr-1.5" />
                    Loading salary details...
                  </p>
                ) : currentSalaryError || salaryHistoryError ? (
                  <div className="py-4 text-center space-y-2">
                    <p className="text-destructive">
                      {getErrorMessage(
                        currentSalaryErrObj ?? salaryHistoryErrObj,
                        "Unable to load salary information.",
                      )}
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        void Promise.all([
                          refetchCurrentSal(),
                          refetchSalHistory(),
                        ]);
                      }}
                      className="h-7 text-xs gap-1"
                    >
                      <RefreshCw className="h-3 w-3" /> Retry
                    </Button>
                  </div>
                ) : (
                  <>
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
                  </>
                )}
              </div>
            )}
          </div>
          ))}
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
          queryClient.setQueryData(employeeKeys.detail(updated.id), updated);
          setSelectedEmp((prev) =>
            prev && prev.id === updated.id ? updated : prev,
          );
        }}
      />

      <TransferEmployeeModal
        isOpen={Boolean(transferEmp)}
        onClose={() => setTransferEmp(null)}
        employee={transferEmp}
        departments={departments}
        designations={designations}
        branches={branches}
        teams={teams}
        deptMap={deptMap}
        desigMap={desigMap}
        branchMap={branchMap}
        onTransferred={(updated) => {
          queryClient.setQueryData(employeeKeys.detail(updated.id), updated);
          setSelectedEmp((prev) =>
            prev && prev.id === updated.id ? updated : prev,
          );
        }}
        onOpenReassignReports={(emp) => {
          setReassignEmp(emp);
        }}
      />

      <ReassignDirectReportsModal
        isOpen={Boolean(reassignEmp)}
        onClose={() => setReassignEmp(null)}
        managerEmployee={reassignEmp}
        onReassigned={() => {
          setStatusNeedsHandover(false);
          setStatusFormError(null);
        }}
      />

      <ConfirmActionModal
        isOpen={Boolean(confirmDeleteEmp)}
        onClose={() => setConfirmDeleteEmp(null)}
        onConfirm={executeDeleteEmployee}
        isPending={deletingEmp}
        title="Delete Employee Record"
        description={
          confirmDeleteEmp
            ? `Soft-delete employee ${confirmDeleteEmp.firstName} ${confirmDeleteEmp.lastName} (${confirmDeleteEmp.employeeCode})? Historical audit logs remain preserved.`
            : ""
        }
        confirmLabel="Delete Employee"
      />

      <ConfirmActionModal
        isOpen={Boolean(confirmDeleteDoc)}
        onClose={() => setConfirmDeleteDoc(null)}
        onConfirm={executeDeleteDocument}
        isPending={Boolean(deletingDocId)}
        title="Delete Employee Document"
        description={
          confirmDeleteDoc
            ? `Permanently remove "${confirmDeleteDoc.name}" from employee documents?`
            : ""
        }
        confirmLabel="Remove Document"
      />
    </div>
  );
}

export default function EmployeesPage() {
  return (
    <React.Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Loading employee directory...
        </div>
      }
    >
      <EmployeesPageContent />
    </React.Suspense>
  );
}
