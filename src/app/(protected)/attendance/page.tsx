"use client";

import * as React from "react";
import Link from "next/link";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  FileCheck2,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { ZodError } from "zod";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { useMyProfileEligibility } from "@/hooks/useHrmsEligibility";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  attendanceKeys,
  cancelWorkModeRequest,
  checkIn,
  checkOut,
  createRegularization,
  createWorkModeRequest,
  endBreak,
  getAttendanceCalendar,
  getAttendanceSummary,
  getTodayAttendance,
  invalidateAttendanceQueries,
  invalidateWorkModeRequestQueries,
  listMyWorkModeRequests,
  listRegularizations,
  startBreak,
  workModeRequestKeys,
} from "@/features/hr/attendance/attendanceService";
import {
  resolveCheckInLocationPayload,
  resolveCheckOutLocationPayload,
} from "@/features/hr/attendance/geolocation";
import { AttendancePunchClockCard } from "@/features/hr/attendance/components/AttendancePunchClockCard";
import { AttendanceReportsSection } from "@/features/hr/attendance/components/AttendanceReportsSection";
import { WorkModeRequestsTabSection } from "@/features/hr/attendance/components/WorkModeRequestsTabSection";
import { WorkModeRequestFormModal } from "@/features/hr/attendance/components/WorkModeRequestFormModal";
import { WorkModeRequestDetailModal } from "@/features/hr/attendance/components/WorkModeRequestDetailModal";
import { RegularizationsTabSection } from "@/features/hr/attendance/components/RegularizationsTabSection";
import { RegularizationDetailModal } from "@/features/hr/attendance/components/RegularizationDetailModal";
import {
  buildCreateRegularizationPayload,
  getAttendanceMonthDateRange,
  REGULARIZATION_MAX_PAST_DAYS,
  type WorkModeRequestTypeValue,
} from "@/schemas/attendance.schema";
import { getLocalTodayIsoDate } from "@/schemas/date.utils";
import type {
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

type EssAttendanceTab = "reports" | "work-mode-requests" | "regularizations";

export default function MyAttendancePage() {
  const { user, isLoading: isAuthLoading, hasPermission } = useAuth();
  const { canViewMyProfile, isCheckingProfile, linkedProfile } =
    useMyProfileEligibility();
  const queryClient = useQueryClient();
  const punchLockRef = React.useRef(false);
  const regSubmitLockRef = React.useRef(false);

  const canCreate = !isAuthLoading && hasPermission("attendance.create");
  const canAccessEssAttendance =
    !isAuthLoading && canCreate && Boolean(linkedProfile);

  const [activeTab, setActiveTab] =
    React.useState<EssAttendanceTab>("reports");

  const [workMode, setWorkMode] = React.useState<WorkMode>("OFFICE");
  const [punchNotes, setPunchNotes] = React.useState("");
  const [breakType, setBreakType] = React.useState<BreakType>("LUNCH");
  const [breakNote, setBreakNote] = React.useState("");
  const [punchError, setPunchError] = React.useState<string | null>(null);

  // Work mode requests (personal WFH / On Duty)
  const [wmrPage, setWmrPage] = React.useState(1);
  const [wmrTypeFilter, setWmrTypeFilter] = React.useState<
    WorkModeRequestType | ""
  >("");
  const [wmrStatusFilter, setWmrStatusFilter] = React.useState<
    WorkModeRequestStatus | ""
  >("");
  const [wmrStartDate, setWmrStartDate] = React.useState("");
  const [wmrEndDate, setWmrEndDate] = React.useState("");
  const [wmrModalOpen, setWmrModalOpen] = React.useState(false);
  const [wmrModalInitialType, setWmrModalInitialType] =
    React.useState<WorkModeRequestTypeValue>("WFH");
  const [detailWmr, setDetailWmr] =
    React.useState<WorkModeRequestItem | null>(null);

  // Calendar dates & filters
  const todayStr = getLocalTodayIsoDate();
  const initialRange = getAttendanceMonthDateRange(
    new Date().getFullYear(),
    new Date().getMonth() + 1,
  );
  const [startDate, setStartDate] = React.useState(initialRange.startDate);
  const [endDate, setEndDate] = React.useState(todayStr);
  const [statusFilter, setStatusFilter] = React.useState("");
  const [workModeFilter, setWorkModeFilter] = React.useState<WorkMode | "">("");
  const [lateFilter, setLateFilter] = React.useState<"" | "true" | "false">("");

  const [summaryYear, setSummaryYear] = React.useState(() =>
    new Date().getFullYear(),
  );
  const [summaryMonth, setSummaryMonth] = React.useState(
    () => new Date().getMonth() + 1,
  );

  // Personal regularizations
  const [regPage, setRegPage] = React.useState(1);
  const [regStatusFilter, setRegStatusFilter] = React.useState<
    RegularizationStatus | ""
  >("");
  const [regStartDate, setRegStartDate] = React.useState("");
  const [regEndDate, setRegEndDate] = React.useState("");
  const [regModalOpen, setRegModalOpen] = React.useState(false);
  const [regFormError, setRegFormError] = React.useState<string | null>(null);
  const [detailReg, setDetailReg] =
    React.useState<AttendanceRegularizationItem | null>(null);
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

  // Personal today status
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

  // Personal attendance history (calendar)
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
      activeTab === "reports" &&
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

  // Personal monthly summary (employeeId intentionally omitted — scoped to authenticated employee)
  const canFetchSummary =
    activeTab === "reports" &&
    summaryYear >= 2000 &&
    summaryYear <= 2100 &&
    canAccessEssAttendance;

  const {
    data: summaryData,
    isLoading: loadingSummary,
    isError: isSummaryError,
    error: summaryError,
    refetch: refetchSummary,
  } = useQuery({
    queryKey: attendanceKeys.summary(user?.id, {
      year: summaryYear,
      month: summaryMonth,
    }),
    queryFn: ({ signal }) =>
      getAttendanceSummary(
        {
          year: summaryYear,
          month: summaryMonth,
        },
        { signal },
      ),
    enabled: canFetchSummary,
  });

  // Personal regularization history
  const regQueryParams = React.useMemo(
    () => ({
      page: regPage,
      limit: 20,
      ...(regStatusFilter ? { status: regStatusFilter } : {}),
      ...(regStartDate ? { startDate: regStartDate } : {}),
      ...(regEndDate ? { endDate: regEndDate } : {}),
    }),
    [regPage, regStatusFilter, regStartDate, regEndDate],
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
      canAccessEssAttendance &&
      activeTab === "regularizations" &&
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

  // Personal WFH / On Duty requests
  const wmrQueryParams = React.useMemo(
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

  const {
    data: myWmrRes,
    isLoading: loadingMyWmr,
    isError: isMyWmrError,
    error: myWmrError,
    refetch: refetchMyWmr,
  } = useQuery({
    queryKey: workModeRequestKeys.my(user?.id, wmrQueryParams),
    queryFn: ({ signal }) => listMyWorkModeRequests(wmrQueryParams, { signal }),
    enabled: canAccessEssAttendance && activeTab === "work-mode-requests",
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

  const handleCancelWmr = async (id: string, reason?: string) => {
    await cancelWorkModeRequest(id, reason);
    toast.success("Request cancelled");
    await invalidateWorkModeRequestQueries(queryClient);
  };

  const refreshAll = async () => {
    await invalidateAttendanceQueries(queryClient);
    const tasks: Promise<unknown>[] = [];
    if (canAccessEssAttendance) {
      tasks.push(refetchToday());
      if (activeTab === "reports") tasks.push(refetchCalendar());
      if (activeTab === "regularizations") tasks.push(refetchRegs());
      if (activeTab === "work-mode-requests") tasks.push(refetchMyWmr());
      if (canFetchSummary) tasks.push(refetchSummary());
    }
    await Promise.all(tasks);
  };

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
      setPunchError(null);
      await invalidateAttendanceQueries(queryClient);
    },
    onError: (err: unknown) => {
      const message = getErrorMessage(err);
      setPunchError(message);
      toast.error("Punch operation failed", {
        description: message,
      });
    },
    onSettled: () => {
      punchLockRef.current = false;
    },
  });

  const triggerPunch = (action: "in" | "out" | "break-start" | "break-end") => {
    if (punchLockRef.current || punchMutation.isPending) return;
    punchLockRef.current = true;
    setPunchError(null);
    punchMutation.mutate(action);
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
      await refetchRegs();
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

  const resolveRegularizationShiftHint = React.useCallback(
    (attendanceDate?: string, attendanceId?: string) => {
      const targetRecord = attendanceDate
        ? myCalendarRecords.find(
            (r) =>
              (attendanceId && r.id === attendanceId) ||
              r.attendanceDate === attendanceDate,
          )
        : undefined;
      const shiftSnapshot =
        targetRecord?.shiftSnapshot ??
        todayStatus?.attendance?.shiftSnapshot ??
        myCalendarRecords.find((r) => Boolean(r.shiftSnapshot))?.shiftSnapshot ??
        null;
      return { targetRecord, shiftSnapshot };
    },
    [myCalendarRecords, todayStatus?.attendance?.shiftSnapshot],
  );

  const openRegularizationModal = (prefill?: {
    attendanceDate: string;
    attendanceId?: string;
    type?: RegularizationType;
  }) => {
    const { targetRecord, shiftSnapshot } = resolveRegularizationShiftHint(
      prefill?.attendanceDate,
      prefill?.attendanceId,
    );
    const defaultCheckIn = shiftSnapshot?.startTime || "09:00";
    const defaultCheckOut = shiftSnapshot?.endTime || "18:00";
    const isMissingCheckoutOnly = Boolean(
      targetRecord?.checkInTime && !targetRecord?.checkOutTime,
    );

    setRegFormError(null);
    setRegForm({
      attendanceDate: prefill?.attendanceDate || todayStr,
      type: prefill?.type || "TIME_CORRECTION",
      requestedCheckInTime: isMissingCheckoutOnly ? "" : defaultCheckIn,
      requestedCheckOutTime: defaultCheckOut,
      reason: "",
      attendanceId: prefill?.attendanceId,
    });
    setRegModalOpen(true);
  };

  const activeRegShiftHint = React.useMemo(
    () =>
      resolveRegularizationShiftHint(
        regForm.attendanceDate,
        regForm.attendanceId,
      ).shiftSnapshot,
    [
      resolveRegularizationShiftHint,
      regForm.attendanceDate,
      regForm.attendanceId,
    ],
  );

  const hasActiveFilters = Boolean(
    statusFilter ||
      workModeFilter ||
      lateFilter ||
      startDate !== initialRange.startDate ||
      endDate !== todayStr,
  );

  const handleResetFilters = () => {
    setStartDate(initialRange.startDate);
    setEndDate(todayStr);
    setStatusFilter("");
    setWorkModeFilter("");
    setLateFilter("");
  };

  if (isAuthLoading || isCheckingProfile) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>Loading your attendance workspace...</span>
      </div>
    );
  }

  if (!canViewMyProfile || !linkedProfile) {
    return (
      <div className="py-12 flex items-center justify-center">
        <Card className="max-w-lg w-full p-6 border-border text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-foreground">
              Employee Profile Required
            </h1>
            <p className="text-xs text-muted-foreground">
              Personal attendance check-in and logs require a linked employee profile.
            </p>
          </div>
          <Button asChild size="sm" variant="outline" className="gap-1.5">
            <Link href="/">
              <ArrowLeft className="h-3.5 w-3.5" />
              Return to Dashboard
            </Link>
          </Button>
        </Card>
      </div>
    );
  }

  const isFetchingMain = fetchingCalendar || fetchingRegs;

  const tabs: Array<{
    id: EssAttendanceTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "reports", label: "My Attendance & Summary", icon: Calendar },
    { id: "work-mode-requests", label: "My WFH & On Duty", icon: Briefcase },
    { id: "regularizations", label: "My Regularizations", icon: FileCheck2 },
  ];

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            My Attendance &amp; Regularizations
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Track your daily check-ins, breaks, monthly summary, WFH/On Duty requests, and regularizations.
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

      {canAccessEssAttendance ? (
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
          punchError={punchError}
          onDismissPunchError={() => setPunchError(null)}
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
      ) : (
        <Card className="p-4 border-amber-500/30 bg-amber-500/5 text-xs text-muted-foreground">
          Self-attendance permission (<code>attendance.create</code>) is required to record check-ins or view personal logs.
        </Card>
      )}

      <div className="border-b border-border overflow-x-auto">
        <nav
          role="tablist"
          aria-label="My attendance sections"
          className="flex items-center gap-1 min-w-max"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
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

      {activeTab === "reports" && (
        <AttendanceReportsSection
          canViewAttendance={false}
          allowMyCalendarToggle={false}
          canViewEmployees={false}
          canLookupAttendanceEmployees={false}
          canViewDepartments={false}
          canCreate={canCreate}
          isAuthLoading={isAuthLoading}
          hrViewMode="my-calendar"
          onHrViewModeChange={() => {}}
          showMyCalendar={true}
          startDate={startDate}
          endDate={endDate}
          onStartDateChange={setStartDate}
          onEndDateChange={setEndDate}
          employeeFilter=""
          onEmployeeFilterChange={() => {}}
          deptFilter=""
          onDeptFilterChange={() => {}}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          workModeFilter={workModeFilter}
          onWorkModeFilterChange={setWorkModeFilter}
          lateFilter={lateFilter}
          onLateFilterChange={setLateFilter}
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
          }}
          departments={[]}
          canFetchSummary={canFetchSummary}
          summaryData={summaryData}
          loadingSummary={loadingSummary}
          isSummaryError={isSummaryError}
          summaryError={summaryError}
          onRetrySummary={() => void refetchSummary()}
          reports={[]}
          reportsMeta={{ total: 0, page: 1, limit: 20, totalPages: 1 }}
          reportsPage={1}
          onReportsPageChange={() => {}}
          loadingReports={false}
          fetchingReports={false}
          isReportsError={false}
          reportsError={null}
          onRetryReports={() => {}}
          calendarRecords={filteredCalendarRecords}
          loadingCalendar={loadingCalendar}
          fetchingCalendar={fetchingCalendar}
          isCalendarError={isCalendarError}
          calendarError={calendarError}
          onRetryCalendar={() => void refetchCalendar()}
          onOpenRegularize={(prefill) => openRegularizationModal(prefill)}
        />
      )}

      {activeTab === "work-mode-requests" && (
        <WorkModeRequestsTabSection
          canViewAttendance={false}
          canApprove={false}
          canCreate={canAccessEssAttendance}
          canLookupAttendanceEmployees={false}
          isAuthLoading={isAuthLoading}
          currentEmployeeId={linkedProfile.id}
          typeFilter={wmrTypeFilter}
          onTypeFilterChange={setWmrTypeFilter}
          statusFilter={wmrStatusFilter}
          onStatusFilterChange={setWmrStatusFilter}
          employeeFilter=""
          onEmployeeFilterChange={() => {}}
          startDate={wmrStartDate}
          onStartDateChange={setWmrStartDate}
          endDate={wmrEndDate}
          onEndDateChange={setWmrEndDate}
          onResetFilters={() => {
            setWmrTypeFilter("");
            setWmrStatusFilter("");
            setWmrStartDate("");
            setWmrEndDate("");
            setWmrPage(1);
          }}
          myRequests={myWmrRes?.data || []}
          pendingApprovals={[]}
          allRequests={[]}
          allMeta={{ total: 0, page: 1, limit: 20, totalPages: 1 }}
          page={wmrPage}
          onPageChange={setWmrPage}
          isLoading={loadingMyWmr}
          isError={isMyWmrError}
          error={myWmrError}
          onRetry={() => void refetchMyWmr()}
          onOpenCreateModal={(type) => {
            setWmrModalInitialType(type || "WFH");
            setWmrModalOpen(true);
          }}
          onOpenDetail={setDetailWmr}
          onApprove={async () => {}}
          onReject={async () => {}}
          onCancel={handleCancelWmr}
        />
      )}

      {activeTab === "regularizations" && (
        <RegularizationsTabSection
          canViewAttendance={false}
          canApprove={false}
          canCreate={canAccessEssAttendance}
          canViewEmployees={false}
          canLookupAttendanceEmployees={false}
          currentEmployeeId={linkedProfile?.id ?? null}
          isAuthLoading={isAuthLoading}
          regEmployeeFilter=""
          onRegEmployeeFilterChange={() => {}}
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
          onApprove={async () => {}}
          onReject={async () => {}}
        />
      )}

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
            Times are evaluated in your branch timezone.
            {activeRegShiftHint
              ? ` Active shift default: ${activeRegShiftHint.name} (${activeRegShiftHint.startTime}–${activeRegShiftHint.endTime}${activeRegShiftHint.isOvernight ? ", Overnight" : ""}).`
              : ""}{" "}
            Weekly offs, company holidays, and approved full-day leaves are automatically blocked.
          </p>
          <Textarea
            label="Reason"
            required
            rows={3}
            minLength={5}
            maxLength={500}
            value={regForm.reason}
            onChange={(e) => {
              setRegFormError(null);
              setRegForm({ ...regForm, reason: e.target.value });
            }}
            placeholder="Explain why attendance requires regularization..."
          />
          <div className="flex justify-end gap-2 pt-2">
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
        onClose={() => setDetailWmr(null)}
      />
    </div>
  );
}
