"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Briefcase,
  Calendar,
  FileCheck2,
  Layers,
  Loader2,
  RefreshCw,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { ZodError } from "zod";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { useMyProfileEligibility } from "@/hooks/useHrmsEligibility";
import { useWorkspace } from "@/hooks/useWorkspace";
import { ORG_LIST_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  approveRegularization,
  approveWorkModeRequest,
  attendanceKeys,
  cancelWorkModeRequest,
  checkIn,
  checkOut,
  createRegularization,
  createWorkModeRequest,
  endBreak,
  getAttendanceCalendar,
  getAttendanceSummary,
  getPendingWorkModeApprovals,
  getTodayAttendance,
  invalidateAttendanceQueries,
  invalidateAttendanceResolutionQueries,
  invalidateWorkModeRequestQueries,
  listAttendanceReports,
  listMyWorkModeRequests,
  listRegularizations,
  listShifts,
  listWorkModeRequests,
  recordManualAttendance,
  rejectRegularization,
  rejectWorkModeRequest,
  resolveAttendanceRecord,
  shiftKeys,
  startBreak,
  workModeRequestKeys,
} from "@/features/hr/attendance/attendanceService";
import {
  resolveCheckInLocationPayload,
  resolveCheckOutLocationPayload,
} from "@/features/hr/attendance/geolocation";
import { AttendancePunchClockCard } from "@/features/hr/attendance/components/AttendancePunchClockCard";
import { AttendanceReportsSection } from "@/features/hr/attendance/components/AttendanceReportsSection";
import { RegularizationsTabSection } from "@/features/hr/attendance/components/RegularizationsTabSection";
import { RegularizationDetailModal } from "@/features/hr/attendance/components/RegularizationDetailModal";
import { WorkModeRequestsTabSection } from "@/features/hr/attendance/components/WorkModeRequestsTabSection";
import { WorkModeRequestFormModal } from "@/features/hr/attendance/components/WorkModeRequestFormModal";
import { WorkModeRequestDetailModal } from "@/features/hr/attendance/components/WorkModeRequestDetailModal";
import { ShiftsTabSection } from "@/features/hr/attendance/components/ShiftsTabSection";
import { HrManualAttendanceCard } from "@/features/hr/attendance/components/HrManualAttendanceCard";
import { HrResolveAttendanceModal } from "@/features/hr/attendance/components/HrResolveAttendanceModal";
import { HrAttendanceDetailModal } from "@/features/hr/attendance/components/HrAttendanceDetailModal";
import {
  canResolveAttendanceRow,
  getAttendanceStatusLabel,
} from "@/features/hr/attendance/attendanceUiHelpers";
import { formatEmployeeLookupLabel } from "@/features/hr/shared/components/asyncEmployeeSelectUtils";
import { getDepartmentsList } from "@/features/dashboard/dashboardService";
import {
  buildCreateRegularizationPayload,
  getAttendanceMonthDateRange,
  REGULARIZATION_MAX_PAST_DAYS,
  type ResolveAttendancePayload,
  type WorkModeRequestTypeValue,
} from "@/schemas/attendance.schema";
import { getLocalTodayIsoDate } from "@/schemas/date.utils";
import type {
  AttendanceRecord,
  AttendanceRegularizationItem,
  BreakType,
  CreateWorkModeRequestInput,
  RegularizationStatus,
  RegularizationType,
  WorkMode,
  WorkModeRequestItem,
  WorkModeRequestStatus,
  WorkModeRequestType,
} from "@/features/hr/attendance/types";
import { cn } from "@/utils/cn";

type AttendanceWorkspaceTab =
  | "reports"
  | "work-mode-requests"
  | "regularizations"
  | "shifts"
  | "manual";

const VALID_ATTENDANCE_TABS = new Set<AttendanceWorkspaceTab>([
  "reports",
  "work-mode-requests",
  "regularizations",
  "shifts",
  "manual",
]);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function AttendancePageContent() {
  const searchParams = useSearchParams();
  const urlTabParam = searchParams.get("tab");
  const urlStartDateParam = searchParams.get("startDate");
  const urlEndDateParam = searchParams.get("endDate");
  const urlStatusParam = searchParams.get("status") ?? "";
  const urlIsLateParam = searchParams.get("isLate");
  const {
    user,
    isSuperAdmin,
    hasHrmsAccess,
    isLoading: isAuthLoading,
    hasPermission,
    hasAnyPermission,
  } = useAuth();
  const { linkedProfile } = useMyProfileEligibility();
  const { effectiveWorkspace, canAccessHrWorkspace } = useWorkspace();
  const queryClient = useQueryClient();
  const punchLockRef = React.useRef(false);
  const regSubmitLockRef = React.useRef(false);

  const isHrWorkspace =
    !isSuperAdmin && canAccessHrWorkspace && effectiveWorkspace === "hr";
  const isEssWorkspace = !isSuperAdmin && effectiveWorkspace === "ess";

  const canViewAttendance = !isAuthLoading && hasPermission("attendance.view");
  const canEdit = !isAuthLoading && hasPermission("attendance.edit");
  const rawCanCreate = !isAuthLoading && hasPermission("attendance.create");
  const rawCanApprove = !isAuthLoading && hasPermission("attendance.approve");
  const canAccessHrAttendancePage =
    isSuperAdmin ||
    (hasHrmsAccess &&
      (canEdit ||
        rawCanApprove ||
        (canAccessHrWorkspace && canViewAttendance)));

  const scopedCanViewAttendance = isEssWorkspace ? false : canViewAttendance;
  const canCreate = isHrWorkspace ? false : rawCanCreate;
  // Personal punch clock & ESS today-status require self-attendance permission
  // and a linked employee profile so unlinked HR Admins never hit 404s or
  // confuse personal attendance with HR admin operations.
  const canAccessEssAttendance =
    !isAuthLoading &&
    canAccessHrAttendancePage &&
    canCreate && Boolean(linkedProfile);
  const scopedCanEdit =
    isEssWorkspace || !canAccessHrAttendancePage ? false : canEdit;
  const scopedCanApprove =
    isEssWorkspace || !canAccessHrAttendancePage ? false : rawCanApprove;
  const canViewEmployees =
    !isEssWorkspace &&
    canAccessHrAttendancePage &&
    !isAuthLoading &&
    hasPermission("employees.view");
  const canLookupAttendanceEmployees =
    !isEssWorkspace &&
    canAccessHrAttendancePage &&
    !isAuthLoading &&
    hasAnyPermission(
      "employees.view",
      "attendance.view",
      "attendance.edit",
      "attendance.approve",
    );
  const canViewDepartments =
    !isEssWorkspace &&
    canAccessHrAttendancePage &&
    !isAuthLoading &&
    hasPermission("departments.view");
  const canViewBranches =
    !isEssWorkspace &&
    canAccessHrAttendancePage &&
    !isAuthLoading &&
    hasPermission("branches.view");
  const canViewDesignations =
    !isEssWorkspace &&
    canAccessHrAttendancePage &&
    !isAuthLoading &&
    hasPermission("designations.view");
  const canViewShifts =
    canAccessHrAttendancePage && (scopedCanViewAttendance || scopedCanEdit);
  const canManageAdminAttendance = scopedCanEdit;

  const initialTab: AttendanceWorkspaceTab =
    urlTabParam && VALID_ATTENDANCE_TABS.has(urlTabParam as AttendanceWorkspaceTab)
      ? (urlTabParam as AttendanceWorkspaceTab)
      : "reports";

  const [activeTab, setActiveTab] =
    React.useState<AttendanceWorkspaceTab>(initialTab);
  const effectiveActiveTab =
    activeTab === "shifts" && !canViewShifts
      ? "reports"
      : activeTab === "manual" && !canManageAdminAttendance
        ? "reports"
        : activeTab;

  React.useEffect(() => {
    if (effectiveActiveTab !== activeTab) {
      setActiveTab(effectiveActiveTab);
    }
  }, [activeTab, effectiveActiveTab]);

  const [hrViewMode, setHrViewMode] = React.useState<"reports" | "my-calendar">(
    "reports",
  );

  // Punch controls (remote work mode strictly gated by approved WFH / On Duty request for today)
  const [workMode, setWorkMode] = React.useState<WorkMode>("OFFICE");
  const [punchNotes, setPunchNotes] = React.useState("");
  const [breakType, setBreakType] = React.useState<BreakType>("LUNCH");
  const [breakNote, setBreakNote] = React.useState("");

  // Work mode (WFH / On Duty) filters & modals
  const [wmrPage, setWmrPage] = React.useState(1);
  const [wmrTypeFilter, setWmrTypeFilter] = React.useState<
    WorkModeRequestType | ""
  >("");
  const [wmrStatusFilter, setWmrStatusFilter] = React.useState<
    WorkModeRequestStatus | ""
  >(
    initialTab === "work-mode-requests" && urlStatusParam
      ? (urlStatusParam as WorkModeRequestStatus)
      : "",
  );
  const [wmrEmployeeFilter, setWmrEmployeeFilter] = React.useState("");
  const [wmrStartDate, setWmrStartDate] = React.useState("");
  const [wmrEndDate, setWmrEndDate] = React.useState("");
  const [wmrModalOpen, setWmrModalOpen] = React.useState(false);
  const [wmrModalInitialType, setWmrModalInitialType] =
    React.useState<WorkModeRequestTypeValue>("WFH");
  const [detailWmr, setDetailWmr] =
    React.useState<WorkModeRequestItem | null>(null);

  // Dates & Filters
  const todayStr = getLocalTodayIsoDate();
  const initialRange = getAttendanceMonthDateRange(
    new Date().getFullYear(),
    new Date().getMonth() + 1,
  );
  const [startDate, setStartDate] = React.useState(
    urlStartDateParam && ISO_DATE_RE.test(urlStartDateParam)
      ? urlStartDateParam
      : initialRange.startDate,
  );
  const [endDate, setEndDate] = React.useState(
    urlEndDateParam && ISO_DATE_RE.test(urlEndDateParam)
      ? urlEndDateParam
      : todayStr,
  );
  const [statusFilter, setStatusFilter] = React.useState(
    initialTab === "reports" ? urlStatusParam : "",
  );
  const [workModeFilter, setWorkModeFilter] = React.useState<WorkMode | "">("");
  const [lateFilter, setLateFilter] = React.useState<"" | "true" | "false">(
    urlIsLateParam === "true" || urlIsLateParam === "false"
      ? urlIsLateParam
      : "",
  );
  const [employeeFilter, setEmployeeFilter] = React.useState("");
  const [deptFilter, setDeptFilter] = React.useState("");
  const [reportsPage, setReportsPage] = React.useState(1);

  const [summaryYear, setSummaryYear] = React.useState(() =>
    new Date().getFullYear(),
  );
  const [summaryMonth, setSummaryMonth] = React.useState(
    () => new Date().getMonth() + 1,
  );

  // Regularization filters, pagination & modals
  const [regPage, setRegPage] = React.useState(1);
  const [regEmployeeFilter, setRegEmployeeFilter] = React.useState("");
  const [regStatusFilter, setRegStatusFilter] = React.useState<
    RegularizationStatus | ""
  >(
    initialTab === "regularizations" && urlStatusParam
      ? (urlStatusParam as RegularizationStatus)
      : "",
  );

  const prevSearchStringRef = React.useRef(searchParams.toString());

  React.useEffect(() => {
    const currentSearch = searchParams.toString();
    if (currentSearch === prevSearchStringRef.current) {
      return;
    }
    prevSearchStringRef.current = currentSearch;

    if (
      urlTabParam &&
      VALID_ATTENDANCE_TABS.has(urlTabParam as AttendanceWorkspaceTab)
    ) {
      setActiveTab(urlTabParam as AttendanceWorkspaceTab);
    } else if (!urlTabParam) {
      setActiveTab("reports");
    }

    if (urlStartDateParam && ISO_DATE_RE.test(urlStartDateParam)) {
      setStartDate(urlStartDateParam);
    }
    if (urlEndDateParam && ISO_DATE_RE.test(urlEndDateParam)) {
      setEndDate(urlEndDateParam);
    }
    setLateFilter(
      urlIsLateParam === "true" || urlIsLateParam === "false"
        ? urlIsLateParam
        : "",
    );

    if (urlTabParam === "regularizations") {
      setRegStatusFilter(
        urlStatusParam ? (urlStatusParam as RegularizationStatus) : "",
      );
      setRegPage(1);
    } else if (urlTabParam === "work-mode-requests") {
      setWmrStatusFilter(
        urlStatusParam ? (urlStatusParam as WorkModeRequestStatus) : "",
      );
      setWmrPage(1);
    } else {
      setStatusFilter(urlStatusParam);
      setReportsPage(1);
    }
  }, [
    searchParams,
    urlTabParam,
    urlStartDateParam,
    urlEndDateParam,
    urlStatusParam,
    urlIsLateParam,
  ]);
  const [regStartDate, setRegStartDate] = React.useState("");
  const [regEndDate, setRegEndDate] = React.useState("");
  const [regModalOpen, setRegModalOpen] = React.useState(false);
  const [regFormError, setRegFormError] = React.useState<string | null>(null);
  const [manualFormError, setManualFormError] = React.useState<string | null>(
    null,
  );
  const [detailReg, setDetailReg] =
    React.useState<AttendanceRegularizationItem | null>(null);
  const [resolvingRecord, setResolvingRecord] =
    React.useState<AttendanceRecord | null>(null);
  const [detailAttendanceRecord, setDetailAttendanceRecord] =
    React.useState<AttendanceRecord | null>(null);
  const [regForm, setRegForm] = React.useState<{
    attendanceDate: string;
    type: RegularizationType;
    requestedCheckInTime: string;
    requestedCheckOutTime: string;
    reason: string;
    attendanceId?: string;
  }>({
    attendanceDate: todayStr,
    type: "TIME_CORRECTION",
    requestedCheckInTime: "09:00",
    requestedCheckOutTime: "18:00",
    reason: "",
  });

  // Manual attendance form (HR/Admin only)
  const [manualForm, setManualForm] = React.useState({
    employeeId: "",
    attendanceDate: todayStr,
    checkInTime: "09:00",
    checkOutTime: "18:00",
    shiftId: "",
    workMode: "OFFICE" as WorkMode,
    notes: "",
  });

  // Queries
  const {
    data: todayStatus,
    isLoading: loadingToday,
    isError: isTodayError,
    error: todayError,
    refetch: refetchToday,
    dataUpdatedAt: todayDataUpdatedAt,
  } = useQuery({
    queryKey: attendanceKeys.today(user?.id),
    queryFn: ({ signal }) => getTodayAttendance({ signal }),
    enabled: canAccessEssAttendance,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => (query.state.data?.isOnBreak ? 30_000 : false),
    refetchIntervalInBackground: false,
  });

  const approvedTodayWorkMode = todayStatus?.approvedWorkMode ?? null;
  const prevApprovedWorkModeRef = React.useRef<WorkMode | null | undefined>(
    undefined,
  );
  React.useEffect(() => {
    const prev = prevApprovedWorkModeRef.current;
    prevApprovedWorkModeRef.current = approvedTodayWorkMode;
    if (
      (approvedTodayWorkMode === "WORK_FROM_HOME" ||
        approvedTodayWorkMode === "ON_DUTY") &&
      prev !== approvedTodayWorkMode
    ) {
      setWorkMode(approvedTodayWorkMode);
    } else if (!approvedTodayWorkMode) {
      setWorkMode((curr) => (curr !== "OFFICE" ? "OFFICE" : curr));
    }
  }, [approvedTodayWorkMode]);

  const { data: departments = [] } = useQuery({
    queryKey: ["attendance-departments", user?.id ?? null],
    queryFn: () => getDepartmentsList(false),
    enabled:
      !isAuthLoading &&
      !isEssWorkspace &&
      canViewAttendance &&
      hrViewMode !== "my-calendar" &&
      canViewDepartments,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  React.useEffect(() => {
    if (isHrWorkspace && hrViewMode !== "reports") {
      setHrViewMode("reports");
    }
  }, [isHrWorkspace, hrViewMode]);

  const showMyCalendar =
    !isHrWorkspace && (!scopedCanViewAttendance || hrViewMode === "my-calendar");

  const {
    data: reportsRes,
    isLoading: loadingReports,
    isError: isReportsError,
    error: reportsError,
    refetch: refetchReports,
    isFetching: fetchingReports,
    isPlaceholderData: isReportsPlaceholder,
  } = useQuery({
    queryKey: attendanceKeys.reports(
      {
        startDate,
        endDate,
        statusFilter,
        workModeFilter,
        lateFilter,
        employeeFilter,
        deptFilter,
        page: reportsPage,
      },
      user?.id,
    ),
    queryFn: ({ signal }) =>
      listAttendanceReports(
        {
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          status: statusFilter || undefined,
          workMode: workModeFilter || undefined,
          isLate:
            lateFilter === "true"
              ? true
              : lateFilter === "false"
                ? false
                : undefined,
          employeeId: employeeFilter || undefined,
          departmentId: deptFilter || undefined,
          page: reportsPage,
          limit: 20,
        },
        { signal },
      ),
    enabled:
      canAccessHrAttendancePage &&
      scopedCanViewAttendance &&
      effectiveActiveTab === "reports" &&
      !showMyCalendar &&
      (!startDate || !endDate || startDate <= endDate),
    placeholderData: keepPreviousData,
  });
  const reports = React.useMemo(
    () => reportsRes?.data || [],
    [reportsRes?.data],
  );
  const reportsMeta = React.useMemo(
    () =>
      reportsRes?.meta || {
        total: reports.length,
        page: reportsPage,
        limit: 20,
        totalPages: 1,
      },
    [reportsRes?.meta, reports.length, reportsPage],
  );

  React.useEffect(() => {
    if (
      !isReportsPlaceholder &&
      !fetchingReports &&
      reportsRes &&
      reportsMeta.totalPages > 0 &&
      reportsPage > reportsMeta.totalPages
    ) {
      setReportsPage(reportsMeta.totalPages);
    }
  }, [
    isReportsPlaceholder,
    fetchingReports,
    reportsRes,
    reportsMeta.totalPages,
    reportsPage,
  ]);

  const {
    data: myCalendarRecords = [],
    isLoading: loadingCalendar,
    isFetching: fetchingCalendar,
    isError: isCalendarError,
    error: calendarError,
    refetch: refetchCalendar,
  } = useQuery({
    queryKey: attendanceKeys.calendar(user?.id, { startDate, endDate }),
    queryFn: ({ signal }) =>
      getAttendanceCalendar({ startDate, endDate }, { signal }),
    enabled:
      canAccessEssAttendance &&
      effectiveActiveTab === "reports" &&
      showMyCalendar &&
      Boolean(startDate) &&
      Boolean(endDate) &&
      startDate <= endDate,
  });

  const filteredCalendarRecords = React.useMemo(() => {
    const list = myCalendarRecords.filter((r) => {
      if (statusFilter && r.status !== statusFilter) return false;
      if (workModeFilter && r.workMode !== workModeFilter) return false;
      if (lateFilter === "true" && !r.isLate) return false;
      if (lateFilter === "false" && r.isLate) return false;
      return true;
    });
    return [...list].sort((a, b) =>
      b.attendanceDate.localeCompare(a.attendanceDate),
    );
  }, [myCalendarRecords, statusFilter, workModeFilter, lateFilter]);

  const summaryEmployeeParam = scopedCanViewAttendance
    ? employeeFilter || undefined
    : undefined;
  const canFetchSummary =
    canAccessHrAttendancePage &&
    effectiveActiveTab === "reports" &&
    summaryYear >= 2000 &&
    summaryYear <= 2100 &&
    (Boolean(summaryEmployeeParam) || canAccessEssAttendance);

  const {
    data: summaryData,
    isLoading: loadingSummary,
    isError: isSummaryError,
    error: summaryError,
    refetch: refetchSummary,
  } = useQuery({
    queryKey: attendanceKeys.summary(user?.id, {
      employeeId: summaryEmployeeParam,
      year: summaryYear,
      month: summaryMonth,
    }),
    queryFn: ({ signal }) =>
      getAttendanceSummary(
        {
          employeeId: summaryEmployeeParam,
          year: summaryYear,
          month: summaryMonth,
        },
        { signal },
      ),
    enabled: canFetchSummary,
  });

  const regQueryParams = React.useMemo(
    () => ({
      page: regPage,
      limit: 20,
      ...(regEmployeeFilter && (scopedCanViewAttendance || scopedCanApprove)
        ? { employeeId: regEmployeeFilter }
        : {}),
      ...(regStatusFilter ? { status: regStatusFilter } : {}),
      ...(regStartDate ? { startDate: regStartDate } : {}),
      ...(regEndDate ? { endDate: regEndDate } : {}),
    }),
    [
      regPage,
      regEmployeeFilter,
      scopedCanViewAttendance,
      scopedCanApprove,
      regStatusFilter,
      regStartDate,
      regEndDate,
    ],
  );

  const {
    data: regRes,
    isLoading: loadingRegs,
    isFetching: fetchingRegs,
    isPlaceholderData: isRegsPlaceholder,
    isError: isRegError,
    error: regError,
    refetch: refetchRegs,
  } = useQuery({
    queryKey: attendanceKeys.regularizations(user?.id, regQueryParams),
    queryFn: ({ signal }) => listRegularizations(regQueryParams, { signal }),
    enabled:
      canAccessHrAttendancePage &&
      (canAccessEssAttendance || scopedCanViewAttendance || scopedCanApprove) &&
      effectiveActiveTab === "regularizations" &&
      (!regStartDate || !regEndDate || regStartDate <= regEndDate),
    placeholderData: keepPreviousData,
  });
  const regularizations = React.useMemo(
    () => regRes?.data || [],
    [regRes?.data],
  );
  const regMeta = React.useMemo(
    () =>
      regRes?.meta || {
        total: regularizations.length,
        page: regPage,
        limit: 20,
        totalPages: 1,
      },
    [regRes?.meta, regularizations.length, regPage],
  );

  React.useEffect(() => {
    if (
      !isRegsPlaceholder &&
      !fetchingRegs &&
      regRes &&
      regMeta.totalPages > 0 &&
      regPage > regMeta.totalPages
    ) {
      setRegPage(regMeta.totalPages);
    }
  }, [
    isRegsPlaceholder,
    fetchingRegs,
    regRes,
    regMeta.totalPages,
    regPage,
  ]);

  const shouldLoadShifts =
    !isAuthLoading &&
    canViewShifts &&
    (effectiveActiveTab === "shifts" ||
      (effectiveActiveTab === "manual" && canManageAdminAttendance));

  const { data: shifts = [], refetch: refetchShifts } = useQuery({
    queryKey: shiftKeys.list(),
    queryFn: ({ signal }) => listShifts(undefined, { signal }),
    enabled: shouldLoadShifts,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  // Work mode requests (WFH & On Duty)
  const wmrMyQueryParams = React.useMemo(
    () => ({
      page: wmrPage,
      limit: 20,
      requestType: wmrTypeFilter || undefined,
      status: wmrStatusFilter || undefined,
      startDate: wmrStartDate || undefined,
      endDate: wmrEndDate || undefined,
    }),
    [wmrPage, wmrTypeFilter, wmrStatusFilter, wmrStartDate, wmrEndDate],
  );

  const wmrQueryParams = React.useMemo(
    () => ({
      ...wmrMyQueryParams,
      employeeId: wmrEmployeeFilter || undefined,
    }),
    [wmrMyQueryParams, wmrEmployeeFilter],
  );

  const canQueryWmrTab =
    !isAuthLoading && effectiveActiveTab === "work-mode-requests";

  const {
    data: myWmrRes,
    isLoading: loadingMyWmr,
    isError: isMyWmrError,
    error: myWmrError,
    refetch: refetchMyWmr,
  } = useQuery({
    queryKey: workModeRequestKeys.my(user?.id, wmrMyQueryParams),
    queryFn: ({ signal }) => listMyWorkModeRequests(wmrMyQueryParams, { signal }),
    enabled: canQueryWmrTab && canAccessEssAttendance,
  });

  const {
    data: pendingWmrRes,
    isLoading: loadingPendingWmr,
    isError: isPendingWmrError,
    error: pendingWmrError,
    refetch: refetchPendingWmr,
  } = useQuery({
    queryKey: workModeRequestKeys.pending(user?.id, { page: 1, limit: 50 }),
    queryFn: ({ signal }) =>
      getPendingWorkModeApprovals({ page: 1, limit: 50 }, { signal }),
    enabled:
      canAccessHrAttendancePage &&
      !isAuthLoading &&
      !isEssWorkspace &&
      (scopedCanApprove || canAccessEssAttendance || scopedCanViewAttendance),
  });

  const {
    data: allWmrRes,
    isLoading: loadingAllWmr,
    isError: isAllWmrError,
    error: allWmrError,
    refetch: refetchAllWmr,
  } = useQuery({
    queryKey: workModeRequestKeys.list(user?.id, wmrQueryParams),
    queryFn: ({ signal }) => listWorkModeRequests(wmrQueryParams, { signal }),
    enabled:
      canAccessHrAttendancePage &&
      canQueryWmrTab &&
      (scopedCanViewAttendance || scopedCanApprove),
    placeholderData: keepPreviousData,
  });

  const submitWmrMutation = useMutation({
    mutationFn: (payload: CreateWorkModeRequestInput) =>
      createWorkModeRequest(payload),
    onSuccess: async (created) => {
      toast.success(
        `${created.requestType === "ON_DUTY" ? "On Duty" : "WFH"} request submitted`,
      );
      setWmrModalOpen(false);
      await invalidateWorkModeRequestQueries(queryClient);
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err));
    },
  });

  const handleApproveWmr = async (id: string, remarks?: string) => {
    await approveWorkModeRequest(id, remarks);
    toast.success("Request approved");
    await invalidateWorkModeRequestQueries(queryClient);
  };

  const handleRejectWmr = async (id: string, reason: string) => {
    await rejectWorkModeRequest(id, reason);
    toast.success("Request rejected");
    await invalidateWorkModeRequestQueries(queryClient);
  };

  const handleCancelWmr = async (id: string, reason?: string) => {
    await cancelWorkModeRequest(id, reason);
    toast.success("Request cancelled");
    await invalidateWorkModeRequestQueries(queryClient);
  };

  const refreshAll = async () => {
    await Promise.all([
      invalidateAttendanceQueries(queryClient),
      ...(effectiveActiveTab === "work-mode-requests"
        ? [queryClient.invalidateQueries({ queryKey: workModeRequestKeys.all })]
        : []),
      ...(shouldLoadShifts ? [refetchShifts()] : []),
    ]);
  };

  // Punch mutations with duplicate-click guard
  const punchMutation = useMutation({
    mutationFn: async (action: "in" | "out" | "break-start" | "break-end") => {
      if (action === "in") {
        const location = await resolveCheckInLocationPayload(
          todayStatus?.officeVerificationMode,
          workMode,
        );
        return checkIn({
          workMode,
          ...(location ? { location } : {}),
          notes: punchNotes.trim() || undefined,
        });
      }
      if (action === "out") {
        const activeWorkMode = todayStatus?.attendance?.workMode ?? "OFFICE";
        const { location, warningMessage } =
          await resolveCheckOutLocationPayload(
            todayStatus?.officeVerificationMode,
            activeWorkMode,
          );
        const result = await checkOut({
          ...(location ? { location } : {}),
          notes: punchNotes.trim() || undefined,
        });
        return { result, warningMessage };
      }
      if (action === "break-start") {
        return startBreak({
          type: breakType,
          note: breakNote.trim() || undefined,
        });
      }
      return endBreak(breakNote.trim() || undefined);
    },
    onSuccess: async (res, action) => {
      if (action === "out") {
        const warning =
          res && typeof res === "object" && "warningMessage" in res
            ? (res as { warningMessage?: string | null }).warningMessage
            : null;
        if (warning) {
          toast.warning("Checked out (Verification Pending Review)", {
            description: warning,
          });
        } else {
          toast.success("Checked out successfully");
        }
      } else {
        toast.success(
          action === "in"
            ? "Checked in successfully"
            : action === "break-start"
              ? "Break started"
              : "Break ended",
        );
      }
      setPunchNotes("");
      setBreakNote("");
      await invalidateAttendanceQueries(queryClient);
    },
    onError: (err: unknown) => {
      toast.error("Punch operation failed", {
        description: getErrorMessage(err),
      });
    },
    onSettled: () => {
      punchLockRef.current = false;
    },
  });

  const triggerPunch = (action: "in" | "out" | "break-start" | "break-end") => {
    if (punchLockRef.current || punchMutation.isPending) return;
    punchLockRef.current = true;
    punchMutation.mutate(action);
  };

  const submitManualMutation = useMutation({
    mutationFn: () =>
      recordManualAttendance({
        employeeId: manualForm.employeeId,
        attendanceDate: manualForm.attendanceDate,
        checkInTime: manualForm.checkInTime,
        checkOutTime: manualForm.checkOutTime || undefined,
        shiftId: manualForm.shiftId || undefined,
        workMode: manualForm.workMode,
        notes: manualForm.notes.trim() || undefined,
      }),
    onMutate: () => {
      setManualFormError(null);
    },
    onSuccess: async () => {
      toast.success("Manual attendance logged");
      setManualFormError(null);
      setManualForm((prev) => ({
        ...prev,
        employeeId: "",
        shiftId: "",
        notes: "",
      }));
      await invalidateAttendanceQueries(queryClient);
    },
    onError: (err: unknown) => {
      setManualFormError(getErrorMessage(err));
    },
  });

  const resolveRecordMutation = useMutation({
    mutationFn: ({
      attendanceId,
      payload,
    }: {
      attendanceId: string;
      payload: ResolveAttendancePayload;
    }) => resolveAttendanceRecord(attendanceId, payload),
    onSuccess: async (updated) => {
      toast.success(
        `Attendance resolved (${getAttendanceStatusLabel(updated.status)})`,
      );
      setResolvingRecord(null);
      await invalidateAttendanceResolutionQueries(queryClient);
    },
  });

  const handleRefreshResolvingRecord = async () => {
    if (!resolvingRecord) return;
    const targetId = resolvingRecord.id;
    const refreshed = await refetchReports();
    const freshRecord = refreshed.data?.data.find((item) => item.id === targetId);
    if (!freshRecord) {
      setResolvingRecord(null);
      toast.info("Attendance record is no longer present in the report view.");
      return;
    }
    if (
      !canResolveAttendanceRow({
        canEditAttendance: scopedCanEdit,
        showMyCalendar,
        currentEmployeeId: linkedProfile?.id ?? null,
        record: freshRecord,
      })
    ) {
      setResolvingRecord(null);
      toast.info(
        `Record status changed to ${getAttendanceStatusLabel(freshRecord.status)} and no longer requires HR resolution.`,
      );
      return;
    }
    setResolvingRecord(freshRecord);
    toast.info("Record refreshed from server. Please review before submitting.");
  };

  const submitRegMutation = useMutation({
    mutationFn: async () => {
      const payload = buildCreateRegularizationPayload({
        attendanceDate: regForm.attendanceDate,
        type: regForm.type,
        requestedCheckInTime: regForm.requestedCheckInTime || undefined,
        requestedCheckOutTime: regForm.requestedCheckOutTime || undefined,
        reason: regForm.reason,
        attendanceId: regForm.attendanceId,
      });
      return createRegularization(payload);
    },
    onSuccess: async () => {
      toast.success("Regularization request submitted");
      setRegFormError(null);
      setRegModalOpen(false);
      setRegForm((prev) => ({
        ...prev,
        reason: "",
        attendanceId: undefined,
      }));
      await invalidateAttendanceQueries(queryClient);
    },
    onError: (err: unknown) => {
      if (err instanceof ZodError) {
        const msg =
          err.issues[0]?.message ||
          "Please verify the regularization form fields.";
        setRegFormError(msg);
        return;
      }
      setRegFormError(getErrorMessage(err));
    },
    onSettled: () => {
      regSubmitLockRef.current = false;
    },
  });

  const openRegularizationModal = (prefill?: {
    attendanceDate: string;
    attendanceId?: string;
    type?: RegularizationType;
  }) => {
    setRegFormError(null);
    setRegForm({
      attendanceDate: prefill?.attendanceDate || todayStr,
      type: prefill?.type || "TIME_CORRECTION",
      requestedCheckInTime: "09:00",
      requestedCheckOutTime: "18:00",
      reason: "",
      attendanceId: prefill?.attendanceId,
    });
    setRegModalOpen(true);
  };

  const approveRegMutation = useMutation({
    mutationFn: ({
      id,
      reviewRemarks,
    }: {
      id: string;
      reviewRemarks?: string;
    }) => approveRegularization(id, reviewRemarks || "Approved by HR/Manager"),
    onSuccess: async () => {
      toast.success("Regularization approved");
      await invalidateAttendanceResolutionQueries(queryClient);
    },
  });

  const rejectRegMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      rejectRegularization(id, reason),
    onSuccess: async () => {
      toast.success("Regularization rejected");
      await invalidateAttendanceResolutionQueries(queryClient);
    },
  });

  const handleApproveReg = async (id: string, reviewRemarks?: string) => {
    await approveRegMutation.mutateAsync({ id, reviewRemarks });
  };

  const handleRejectReg = async (id: string, reason: string) => {
    await rejectRegMutation.mutateAsync({ id, reason });
  };

  const hasActiveFilters = Boolean(
    statusFilter ||
      workModeFilter ||
      lateFilter ||
      employeeFilter ||
      deptFilter ||
      startDate !== initialRange.startDate ||
      endDate !== todayStr,
  );

  const handleResetFilters = () => {
    setStartDate(initialRange.startDate);
    setEndDate(todayStr);
    setStatusFilter("");
    setWorkModeFilter("");
    setLateFilter("");
    setEmployeeFilter("");
    setDeptFilter("");
    setReportsPage(1);
  };

  const isFetchingMain = fetchingReports || fetchingCalendar || fetchingRegs;

  const workspaceTabs: Array<{
    id: AttendanceWorkspaceTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: "reports",
      label: scopedCanViewAttendance
        ? "Attendance Reports & Summary"
        : "My Attendance & Summary",
      icon: Calendar,
    },
    {
      id: "work-mode-requests",
      label:
        scopedCanViewAttendance || scopedCanApprove
          ? "WFH & On Duty"
          : "My WFH & On Duty",
      icon: Briefcase,
    },
    {
      id: "regularizations",
      label: scopedCanViewAttendance ? "Regularizations" : "My Regularizations",
      icon: FileCheck2,
    },
    ...(canViewShifts
      ? [
          {
            id: "shifts" as const,
            label: scopedCanEdit
              ? `Shifts & Roster Assignment${shifts.length > 0 ? ` (${shifts.length})` : ""}`
              : `Shift Configuration${shifts.length > 0 ? ` (${shifts.length})` : ""}`,
            icon: Layers,
          },
        ]
      : []),
    ...(canManageAdminAttendance
      ? [
          {
            id: "manual" as const,
            label: "HR Manual Entry",
            icon: UserCheck,
          },
        ]
      : []),
  ];

  if (isAuthLoading) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>Loading attendance permissions...</span>
      </div>
    );
  }

  if (!canAccessHrAttendancePage) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <div className="rounded-lg border border-border bg-card p-6 text-center space-y-2">
          <h1 className="text-lg font-semibold text-foreground">
            HR Attendance Access Required
          </h1>
          <p className="text-sm text-muted-foreground">
            HR attendance administration requires HR management access or attendance edit/approval permissions.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            {scopedCanViewAttendance
              ? "Attendance, Shifts & Regularizations"
              : "My Attendance & Regularizations"}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {canManageAdminAttendance
              ? "Review daily attendance logs, manage shift policies, approve regularizations, and record manual entries."
              : scopedCanViewAttendance
                ? "Monitor organization attendance reports, shift schedules, and employee regularization requests."
                : "Track your daily check-ins, breaks, monthly summary, and attendance regularization requests."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refreshAll}
            disabled={isFetchingMain}
            className="h-9 px-3 text-xs gap-1.5"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isFetchingMain ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </Button>
          {canAccessEssAttendance && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setWmrModalInitialType("WFH");
                  setWmrModalOpen(true);
                }}
                className="h-9 px-3 text-xs gap-1.5"
              >
                <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                WFH / On Duty
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => openRegularizationModal()}
                className="h-9 px-3 text-xs gap-1.5"
              >
                <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                Request Regularization
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Personal Punch Clock (only when user has self-attendance permission & linked employee profile) */}
      {canAccessEssAttendance && (
        <AttendancePunchClockCard
          todayStatus={todayStatus}
          isLoading={loadingToday}
          isError={isTodayError}
          error={todayError}
          onRetry={() => void refetchToday()}
          canCreate={canCreate}
          isRemoteAllowed={
            todayStatus?.isRemoteAllowed ?? linkedProfile?.isRemoteAllowed
          }
          workMode={workMode}
          onWorkModeChange={setWorkMode}
          punchNotes={punchNotes}
          onPunchNotesChange={setPunchNotes}
          breakType={breakType}
          onBreakTypeChange={setBreakType}
          breakNote={breakNote}
          onBreakNoteChange={setBreakNote}
          isPending={punchMutation.isPending}
          onPunch={triggerPunch}
          breakReferenceTime={
            todayDataUpdatedAt
              ? new Date(todayDataUpdatedAt).toISOString()
              : undefined
          }
          onRequestWorkMode={() => {
            setWmrModalInitialType("WFH");
            setWmrModalOpen(true);
          }}
        />
      )}

      {/* Workspace Navigation Tabs */}
      <div className="border-b border-border overflow-x-auto">
        <nav
          role="tablist"
          aria-label="Attendance workspace sections"
          className="flex items-center gap-1 min-w-max"
        >
          {workspaceTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = effectiveActiveTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-inset rounded-t-md",
                  isActive
                    ? "border-primary text-primary font-semibold bg-primary/5"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/40",
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* TAB 1: REPORTS / PERSONAL CALENDAR & SUMMARY */}
      {effectiveActiveTab === "reports" && (
        <AttendanceReportsSection
          canViewAttendance={scopedCanViewAttendance}
          allowMyCalendarToggle={!isHrWorkspace}
          canViewEmployees={canViewEmployees}
          canLookupAttendanceEmployees={canLookupAttendanceEmployees}
          canViewDepartments={canViewDepartments}
          canCreate={canCreate}
          canEditAttendance={scopedCanEdit}
          isAuthLoading={isAuthLoading}
          hrViewMode={hrViewMode}
          onHrViewModeChange={setHrViewMode}
          showMyCalendar={showMyCalendar}
          startDate={startDate}
          endDate={endDate}
          onStartDateChange={(val) => {
            setStartDate(val);
            setReportsPage(1);
          }}
          onEndDateChange={(val) => {
            setEndDate(val);
            setReportsPage(1);
          }}
          employeeFilter={employeeFilter}
          onEmployeeFilterChange={(id) => {
            setEmployeeFilter(id);
            setReportsPage(1);
          }}
          deptFilter={deptFilter}
          onDeptFilterChange={(id) => {
            setDeptFilter(id);
            setReportsPage(1);
          }}
          statusFilter={statusFilter}
          onStatusFilterChange={(st) => {
            setStatusFilter(st);
            setReportsPage(1);
          }}
          workModeFilter={workModeFilter}
          onWorkModeFilterChange={(wm) => {
            setWorkModeFilter(wm);
            setReportsPage(1);
          }}
          lateFilter={lateFilter}
          onLateFilterChange={(late) => {
            setLateFilter(late);
            setReportsPage(1);
          }}
          summaryMonth={summaryMonth}
          summaryYear={summaryYear}
          onSummaryMonthChange={setSummaryMonth}
          onSummaryYearChange={setSummaryYear}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={handleResetFilters}
          onSyncWithSummaryMonth={() => {
            const range = getAttendanceMonthDateRange(
              summaryYear,
              summaryMonth,
            );
            setStartDate(range.startDate);
            setEndDate(range.endDate);
            setReportsPage(1);
          }}
          departments={departments}
          canFetchSummary={canFetchSummary}
          summaryData={summaryData}
          loadingSummary={loadingSummary}
          isSummaryError={isSummaryError}
          summaryError={summaryError}
          onRetrySummary={() => void refetchSummary()}
          reports={reports}
          reportsMeta={reportsMeta}
          reportsPage={reportsPage}
          onReportsPageChange={setReportsPage}
          loadingReports={loadingReports}
          fetchingReports={fetchingReports}
          isReportsError={isReportsError}
          reportsError={reportsError}
          onRetryReports={() => void refetchReports()}
          calendarRecords={filteredCalendarRecords}
          loadingCalendar={loadingCalendar}
          fetchingCalendar={fetchingCalendar}
          isCalendarError={isCalendarError}
          calendarError={calendarError}
          onRetryCalendar={() => void refetchCalendar()}
          onOpenRegularize={(prefill) => openRegularizationModal(prefill)}
          onOpenResolveAttendance={
            scopedCanEdit ? (rec) => setResolvingRecord(rec) : undefined
          }
          currentEmployeeId={linkedProfile?.id ?? null}
          onOpenAttendanceDetails={(rec) => setDetailAttendanceRecord(rec)}
        />
      )}

      {/* TAB 2: WFH & ON DUTY REQUESTS */}
      {effectiveActiveTab === "work-mode-requests" && (
        <WorkModeRequestsTabSection
          canViewAttendance={scopedCanViewAttendance}
          canApprove={scopedCanApprove}
          canCreate={canAccessEssAttendance}
          canLookupAttendanceEmployees={canLookupAttendanceEmployees}
          isAuthLoading={isAuthLoading}
          currentEmployeeId={linkedProfile?.id ?? null}
          typeFilter={wmrTypeFilter}
          onTypeFilterChange={setWmrTypeFilter}
          statusFilter={wmrStatusFilter}
          onStatusFilterChange={setWmrStatusFilter}
          employeeFilter={wmrEmployeeFilter}
          onEmployeeFilterChange={setWmrEmployeeFilter}
          startDate={wmrStartDate}
          onStartDateChange={setWmrStartDate}
          endDate={wmrEndDate}
          onEndDateChange={setWmrEndDate}
          onResetFilters={() => {
            setWmrTypeFilter("");
            setWmrStatusFilter("");
            setWmrEmployeeFilter("");
            setWmrStartDate("");
            setWmrEndDate("");
            setWmrPage(1);
          }}
          myRequests={myWmrRes?.data || []}
          pendingApprovals={pendingWmrRes?.data || []}
          allRequests={allWmrRes?.data || []}
          allMeta={
            allWmrRes?.meta || {
              total: 0,
              page: wmrPage,
              limit: 20,
              totalPages: 1,
            }
          }
          page={wmrPage}
          onPageChange={setWmrPage}
          isLoading={
            loadingPendingWmr ||
            (scopedCanViewAttendance || scopedCanApprove
              ? loadingAllWmr
              : loadingMyWmr)
          }
          isError={
            isPendingWmrError ||
            (scopedCanViewAttendance || scopedCanApprove
              ? isAllWmrError
              : isMyWmrError)
          }
          error={pendingWmrError || allWmrError || myWmrError}
          onRetry={() => {
            if (canAccessEssAttendance) void refetchMyWmr();
            if (
              !isEssWorkspace &&
              (scopedCanApprove ||
                canAccessEssAttendance ||
                scopedCanViewAttendance)
            ) {
              void refetchPendingWmr();
            }
            if (scopedCanViewAttendance || scopedCanApprove) {
              void refetchAllWmr();
            }
          }}
          onOpenCreateModal={(type) => {
            setWmrModalInitialType(type || "WFH");
            setWmrModalOpen(true);
          }}
          onOpenDetail={setDetailWmr}
          onApprove={handleApproveWmr}
          onReject={handleRejectWmr}
          onCancel={handleCancelWmr}
        />
      )}

      {/* TAB 3: REGULARIZATIONS */}
      {effectiveActiveTab === "regularizations" && (
        <RegularizationsTabSection
          canViewAttendance={scopedCanViewAttendance}
          canApprove={scopedCanApprove}
          canCreate={canAccessEssAttendance}
          canViewEmployees={canViewEmployees}
          canLookupAttendanceEmployees={canLookupAttendanceEmployees}
          currentEmployeeId={linkedProfile?.id ?? null}
          isAuthLoading={isAuthLoading}
          regEmployeeFilter={regEmployeeFilter}
          onRegEmployeeFilterChange={(id) => {
            setRegEmployeeFilter(id);
            setRegPage(1);
          }}
          regStatusFilter={regStatusFilter}
          onRegStatusFilterChange={(st) => {
            setRegStatusFilter(st);
            setRegPage(1);
          }}
          regStartDate={regStartDate}
          onRegStartDateChange={(val) => {
            setRegStartDate(val);
            setRegPage(1);
          }}
          regEndDate={regEndDate}
          onRegEndDateChange={(val) => {
            setRegEndDate(val);
            setRegPage(1);
          }}
          onResetFilters={() => {
            setRegEmployeeFilter("");
            setRegStatusFilter("");
            setRegStartDate("");
            setRegEndDate("");
            setRegPage(1);
          }}
          regularizations={regularizations}
          regMeta={regMeta}
          regPage={regPage}
          onRegPageChange={setRegPage}
          isLoading={loadingRegs}
          isFetching={fetchingRegs}
          isError={isRegError}
          error={regError}
          onRetry={() => void refetchRegs()}
          onOpenDetail={setDetailReg}
          onOpenRequestModal={() => openRegularizationModal()}
          onApprove={handleApproveReg}
          onReject={handleRejectReg}
        />
      )}

      {/* TAB 3: SHIFTS MASTER & ASSIGN */}
      {effectiveActiveTab === "shifts" && canViewShifts && (
        <ShiftsTabSection
          canViewShifts={canViewShifts}
          canEdit={scopedCanEdit}
          canViewEmployees={canViewEmployees}
          canLookupEmployees={canLookupAttendanceEmployees}
          canViewDepartments={canViewDepartments}
          canViewDesignations={canViewDesignations}
        />
      )}

      {/* TAB 4: MANUAL HR ATTENDANCE ENTRY */}
      {effectiveActiveTab === "manual" && canManageAdminAttendance && (
        <HrManualAttendanceCard
          canManageManualAttendance={canManageAdminAttendance}
          canViewEmployees={canViewEmployees}
          canLookupEmployees={canLookupAttendanceEmployees}
          form={manualForm}
          shifts={shifts}
          isSubmitting={submitManualMutation.isPending}
          serverError={manualFormError}
          onClearServerError={() => setManualFormError(null)}
          onChange={setManualForm}
          onSubmit={() => submitManualMutation.mutate()}
        />
      )}

      {/* Regularization Modal */}
      <Modal
        isOpen={regModalOpen}
        disableClose={submitRegMutation.isPending}
        onClose={() => {
          if (submitRegMutation.isPending) return;
          setRegFormError(null);
          setRegModalOpen(false);
        }}
        title="Submit Attendance Regularization"
        description={`Correct missed punches or log on-duty work within the ${REGULARIZATION_MAX_PAST_DAYS}-day policy window.`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (regSubmitLockRef.current || submitRegMutation.isPending) return;
            setRegFormError(null);
            regSubmitLockRef.current = true;
            submitRegMutation.mutate();
          }}
          className="space-y-4"
        >
          {regFormError && (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
            >
              {regFormError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Attendance Date"
              type="date"
              required
              max={todayStr}
              value={regForm.attendanceDate}
              onChange={(e) => {
                setRegFormError(null);
                setRegForm({
                  ...regForm,
                  attendanceDate: e.target.value,
                  attendanceId: undefined,
                });
              }}
            />
            <Select
              label="Type"
              value={regForm.type}
              onChange={(e) => {
                setRegFormError(null);
                setRegForm({
                  ...regForm,
                  type: e.target.value as RegularizationType,
                });
              }}
            >
              <option value="TIME_CORRECTION">Time Correction</option>
              <option value="FORGOT_PUNCH">Forgot Punch</option>
              <option value="ON_DUTY">On Duty</option>
            </Select>
            <Input
              label="Requested Check-In (optional)"
              type="time"
              value={regForm.requestedCheckInTime}
              onChange={(e) => {
                setRegFormError(null);
                setRegForm({ ...regForm, requestedCheckInTime: e.target.value });
              }}
            />
            <Input
              label="Requested Check-Out (optional)"
              type="time"
              value={regForm.requestedCheckOutTime}
              onChange={(e) => {
                setRegFormError(null);
                setRegForm({
                  ...regForm,
                  requestedCheckOutTime: e.target.value,
                });
              }}
            />
          </div>
          <p className="text-[11px] text-muted-foreground">
            Times are evaluated in your branch timezone. Weekly offs, company
            holidays, full-day leaves, and already-present days cannot be
            regularized.
          </p>
          <Textarea
            label="Reason (Min 5 chars)"
            required
            minLength={5}
            maxLength={500}
            value={regForm.reason}
            onChange={(e) => {
              setRegFormError(null);
              setRegForm({ ...regForm, reason: e.target.value });
            }}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitRegMutation.isPending}
              onClick={() => {
                setRegFormError(null);
                setRegModalOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitRegMutation.isPending}>
              {submitRegMutation.isPending ? "Submitting..." : "Submit Request"}
            </Button>
          </div>
        </form>
      </Modal>

      <RegularizationDetailModal
        isOpen={Boolean(detailReg)}
        regularization={detailReg}
        employeeLabel={
          detailReg && (scopedCanViewAttendance || scopedCanApprove)
            ? detailReg.employee
              ? formatEmployeeLookupLabel(detailReg.employee)
              : detailReg.employeeId
            : undefined
        }
        onClose={() => setDetailReg(null)}
      />

      <WorkModeRequestFormModal
        isOpen={wmrModalOpen}
        initialType={wmrModalInitialType}
        isSubmitting={submitWmrMutation.isPending}
        onClose={() => setWmrModalOpen(false)}
        onSubmit={async (payload) => {
          await submitWmrMutation.mutateAsync(payload);
        }}
      />

      <WorkModeRequestDetailModal
        isOpen={Boolean(detailWmr)}
        request={detailWmr}
        employeeLabel={
          detailWmr && (scopedCanViewAttendance || scopedCanApprove)
            ? detailWmr.employee
              ? formatEmployeeLookupLabel(detailWmr.employee)
              : detailWmr.employeeId
            : undefined
        }
        onClose={() => setDetailWmr(null)}
      />

      <HrResolveAttendanceModal
        isOpen={Boolean(resolvingRecord)}
        record={resolvingRecord}
        departments={departments}
        canViewEmployees={canViewEmployees}
        canViewBranches={canViewBranches}
        isSubmitting={resolveRecordMutation.isPending}
        onClose={() => setResolvingRecord(null)}
        onSubmit={async (attendanceId, payload) => {
          await resolveRecordMutation.mutateAsync({ attendanceId, payload });
        }}
        onRefreshRecord={handleRefreshResolvingRecord}
      />

      <HrAttendanceDetailModal
        isOpen={Boolean(detailAttendanceRecord)}
        record={detailAttendanceRecord}
        onClose={() => setDetailAttendanceRecord(null)}
      />
    </div>
  );
}

export default function AttendancePage() {
  return (
    <React.Suspense
      fallback={
        <div className="p-6 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading HR attendance workspace...
        </div>
      }
    >
      <AttendancePageContent />
    </React.Suspense>
  );
}
