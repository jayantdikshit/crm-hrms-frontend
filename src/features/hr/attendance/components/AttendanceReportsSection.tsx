
"use client";

import * as React from "react";
import {
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Filter,
  Loader2,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { AsyncEmployeeSelect } from "@/features/hr/shared/components/AsyncEmployeeSelect";
import { formatEmployeeLookupLabel } from "@/features/hr/shared/components/asyncEmployeeSelectUtils";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  ATTENDANCE_STATUS_LABELS,
  WORK_MODE_LABELS,
  WORK_MODES,
  formatMinutesDuration,
} from "@/schemas/attendance.schema";
import {
  ATTENDANCE_FILTER_STATUSES,
  canResolveAttendanceRow,
  formatAttendanceDate,
  formatAttendanceTime,
  formatBreakSessionDisplay,
  formatEmployeeDisplayParts,
  formatLateDurationLabel,
  formatWorkModeLabel,
  getAttendanceOffDayBadge,
  getAttendanceStatusLabel,
  getAttendanceStatusVariant,
  isHrResolvedAttendance,
  resolveBreakDisplayMetrics,
} from "@/features/hr/attendance/attendanceUiHelpers";
import type {
  AttendanceRecord,
  MonthlyAttendanceSummary,
  RegularizationType,
  WorkMode,
} from "@/features/hr/attendance/types";
import type { PaginationMeta } from "@/features/hr/leaves/types";
import type { DepartmentItem } from "@/features/dashboard/types";
import { cn } from "@/utils/cn";

export interface AttendanceReportsSectionProps {
  canViewAttendance: boolean;
  allowMyCalendarToggle?: boolean;
  canViewEmployees: boolean;
  canLookupAttendanceEmployees: boolean;
  canViewDepartments: boolean;
  canCreate: boolean;
  canEditAttendance?: boolean;
  currentEmployeeId?: string | null;
  isAuthLoading: boolean;
  hrViewMode: "reports" | "my-calendar";
  onHrViewModeChange: (mode: "reports" | "my-calendar") => void;
  showMyCalendar: boolean;
  startDate: string;
  endDate: string;
  onStartDateChange: (val: string) => void;
  onEndDateChange: (val: string) => void;
  employeeFilter: string;
  onEmployeeFilterChange: (id: string) => void;
  deptFilter: string;
  onDeptFilterChange: (id: string) => void;
  statusFilter: string;
  onStatusFilterChange: (status: string) => void;
  workModeFilter: WorkMode | "";
  onWorkModeFilterChange: (workMode: WorkMode | "") => void;
  lateFilter: "" | "true" | "false";
  onLateFilterChange: (late: "" | "true" | "false") => void;
  summaryMonth: number;
  summaryYear: number;
  onSummaryMonthChange: (month: number) => void;
  onSummaryYearChange: (year: number) => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  onSyncWithSummaryMonth: () => void;
  departments: DepartmentItem[];
  canFetchSummary: boolean;
  summaryData?: MonthlyAttendanceSummary | null;
  loadingSummary: boolean;
  isSummaryError: boolean;
  summaryError: unknown;
  onRetrySummary: () => void;
  reports: AttendanceRecord[];
  reportsMeta: PaginationMeta;
  reportsPage: number;
  onReportsPageChange: (page: number) => void;
  loadingReports: boolean;
  fetchingReports: boolean;
  isReportsError: boolean;
  reportsError: unknown;
  onRetryReports: () => void;
  calendarRecords: AttendanceRecord[];
  loadingCalendar: boolean;
  fetchingCalendar: boolean;
  isCalendarError: boolean;
  calendarError: unknown;
  onRetryCalendar: () => void;
  onOpenRegularize: (prefill: {
    attendanceDate: string;
    attendanceId?: string;
    type?: RegularizationType;
  }) => void;
  onOpenResolveAttendance?: (record: AttendanceRecord) => void;
  onOpenAttendanceDetails?: (record: AttendanceRecord) => void;
}

const SUMMARY_MONTH_OPTIONS = Array.from({ length: 12 }, (_, idx) => {
  const month = idx + 1;
  return {
    value: month,
    label: new Date(Date.UTC(2026, idx, 1)).toLocaleString("en-US", {
      month: "short",
      timeZone: "UTC",
    }),
  };
});

export function AttendanceReportsSection({
  canViewAttendance,
  allowMyCalendarToggle = true,
  canViewEmployees,
  canLookupAttendanceEmployees,
  canViewDepartments,
  canCreate,
  canEditAttendance = false,
  currentEmployeeId = null,
  isAuthLoading,
  hrViewMode,
  onHrViewModeChange,
  showMyCalendar,
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  employeeFilter,
  onEmployeeFilterChange,
  deptFilter,
  onDeptFilterChange,
  statusFilter,
  onStatusFilterChange,
  workModeFilter,
  onWorkModeFilterChange,
  lateFilter,
  onLateFilterChange,
  summaryMonth,
  summaryYear,
  onSummaryMonthChange,
  onSummaryYearChange,
  hasActiveFilters,
  onResetFilters,
  onSyncWithSummaryMonth,
  departments,
  canFetchSummary,
  summaryData,
  loadingSummary,
  isSummaryError,
  summaryError,
  onRetrySummary,
  reports,
  reportsMeta,
  reportsPage,
  onReportsPageChange,
  loadingReports,
  fetchingReports,
  isReportsError,
  reportsError,
  onRetryReports,
  calendarRecords,
  loadingCalendar,
  fetchingCalendar,
  isCalendarError,
  calendarError,
  onRetryCalendar,
  onOpenRegularize,
  onOpenResolveAttendance,
  onOpenAttendanceDetails,
}: AttendanceReportsSectionProps) {
  const [mobileFiltersOpen, setMobileFiltersOpen] = React.useState(false);

  const showHrActionCol =
    !showMyCalendar && Boolean(canEditAttendance || onOpenAttendanceDetails);

  const records = showMyCalendar ? calendarRecords : reports;
  const isLoadingRows = showMyCalendar ? loadingCalendar : loadingReports;
  const isFetchingRows = showMyCalendar ? fetchingCalendar : fetchingReports;
  const isRowsError = showMyCalendar ? isCalendarError : isReportsError;
  const rowsError = showMyCalendar ? calendarError : reportsError;
  const onRetryRows = showMyCalendar ? onRetryCalendar : onRetryReports;

  const summaryMetrics = React.useMemo(() => {
    if (!summaryData) return [];
    return [
      {
        label: "Total Records",
        value: summaryData.totalRecords.toLocaleString(),
        tone: "text-foreground",
      },
      {
        label: "Present Days",
        value: summaryData.presentDays.toLocaleString(),
        tone: "text-emerald-600",
      },
      {
        label: "Half Days",
        value: summaryData.halfDays.toLocaleString(),
        tone: "text-foreground",
      },
      {
        label: "Absent Days",
        value: summaryData.absentDays.toLocaleString(),
        tone:
          summaryData.absentDays > 0 ? "text-rose-600" : "text-foreground",
      },
      {
        label: "Late Days",
        value: summaryData.lateDays.toLocaleString(),
        tone:
          summaryData.lateDays > 0 ? "text-amber-600" : "text-foreground",
      },
      {
        label: "Early Leave",
        value: summaryData.earlyDepartures.toLocaleString(),
        tone:
          summaryData.earlyDepartures > 0
            ? "text-amber-600"
            : "text-foreground",
      },
      {
        label: "Total Work",
        value: formatMinutesDuration(summaryData.totalWorkingMinutes),
        tone: "text-foreground",
      },
      {
        label: "Overtime",
        value: formatMinutesDuration(summaryData.totalOvertimeMinutes),
        tone:
          summaryData.totalOvertimeMinutes > 0
            ? "text-emerald-600"
            : "text-foreground",
      },
    ];
  }, [summaryData]);

  const summaryYearOptions = React.useMemo(() => {
    const maxYear = Math.max(new Date().getFullYear() + 1, summaryYear);
    const minYear = Math.min(2020, summaryYear);
    const years: number[] = [];
    for (let y = maxYear; y >= minYear; y -= 1) {
      years.push(y);
    }
    return years;
  }, [summaryYear]);

  return (
    <div className="space-y-4">
      {/* Compact Filter Toolbar */}
      <Card className="border-border bg-card shadow-xs p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-foreground">
              {showMyCalendar
                ? "Personal Attendance & Summary"
                : "Organization Attendance Reports"}
            </span>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onResetFilters}
                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground gap-1"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {canViewAttendance && allowMyCalendarToggle && (
              <div
                role="group"
                aria-label="Report scope"
                className="inline-flex rounded-md border border-border bg-muted/30 p-0.5"
              >
                <button
                  type="button"
                  onClick={() => onHrViewModeChange("reports")}
                  className={cn(
                    "px-2.5 py-1 text-xs font-medium rounded transition-colors",
                    hrViewMode === "reports"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Org Reports
                </button>
                <button
                  type="button"
                  onClick={() => onHrViewModeChange("my-calendar")}
                  className={cn(
                    "px-2.5 py-1 text-xs font-medium rounded transition-colors",
                    hrViewMode === "my-calendar"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  My Calendar
                </button>
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              aria-expanded={mobileFiltersOpen}
              className="md:hidden h-8 px-2.5 text-xs gap-1"
            >
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              Filters
            </Button>
          </div>
        </div>

        {/* Grouped Responsive Filters Grid (always visible on md+, collapsible on mobile) */}
        <div
          className={cn(
            "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end",
            mobileFiltersOpen ? "grid" : "hidden md:grid",
          )}
        >
          {/* Reporting Date Range */}
          <div className="lg:col-span-2">
            <Input
              label="Start Date"
              type="date"
              value={startDate}
              onChange={(e) => onStartDateChange(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
          <div className="lg:col-span-2">
            <Input
              label="End Date"
              type="date"
              value={endDate}
              onChange={(e) => onEndDateChange(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          {/* Employee & Department Filters (HR / Managers in Org Reports mode) */}
          {canViewAttendance && !showMyCalendar && canLookupAttendanceEmployees && (
            <div className="lg:col-span-3 min-w-0">
              <label className="block text-sm font-medium text-foreground leading-snug mb-1.5">
                Employee
              </label>
              <AsyncEmployeeSelect
                ariaLabel="Filter attendance reports by employee"
                purpose="attendance"
                canResolveById={canViewEmployees}
                departmentId={deptFilter || undefined}
                value={employeeFilter}
                onChange={onEmployeeFilterChange}
                placeholder="All Employees"
                searchPlaceholder="Search name or code..."
                enabled={!isAuthLoading && canLookupAttendanceEmployees}
              />
            </div>
          )}

          {canViewAttendance && !showMyCalendar && canViewDepartments && (
            <div className="lg:col-span-2">
              <Select
                label="Department"
                aria-label="Filter attendance reports by department"
                value={deptFilter}
                onChange={(e) => onDeptFilterChange(e.target.value)}
                className="h-9 text-xs"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>
          )}

          {/* Status Filter */}
          <div className="lg:col-span-2">
            <Select
              label="Status"
              aria-label="Filter attendance records by status"
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value)}
              className="h-9 text-xs"
            >
              <option value="">All Statuses</option>
              {ATTENDANCE_FILTER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {ATTENDANCE_STATUS_LABELS[s] || s}
                </option>
              ))}
            </Select>
          </div>

          {/* Work Mode Filter */}
          <div className="lg:col-span-2">
            <Select
              label="Work Mode"
              aria-label="Filter attendance records by work mode"
              value={workModeFilter}
              onChange={(e) =>
                onWorkModeFilterChange(e.target.value as WorkMode | "")
              }
              className="h-9 text-xs"
            >
              <option value="">All Modes</option>
              {WORK_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {WORK_MODE_LABELS[mode]}
                </option>
              ))}
            </Select>
          </div>

          {/* Punctuality Filter */}
          <div className="lg:col-span-2">
            <Select
              label="Punctuality"
              aria-label="Filter attendance records by punctuality"
              value={lateFilter}
              onChange={(e) =>
                onLateFilterChange(e.target.value as "" | "true" | "false")
              }
              className="h-9 text-xs"
            >
              <option value="">All Check-ins</option>
              <option value="true">Late Only</option>
              <option value="false">On Time Only</option>
            </Select>
          </div>

          {/* Summary Month & Year — visually separated within the same card */}
          <div className="lg:col-span-12 border-t border-border/50 pt-3 mt-0.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="hidden lg:block lg:col-span-5">
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                Monthly Summary
              </p>
            </div>
            <div className="sm:col-span-1 lg:col-span-3">
              <Select
                label="Summary Month"
                aria-label="Summary month"
                value={summaryMonth}
                onChange={(e) => onSummaryMonthChange(Number(e.target.value))}
                className="h-9 text-xs"
              >
                {SUMMARY_MONTH_OPTIONS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-1 lg:col-span-2">
              <Select
                label="Year"
                aria-label="Summary year"
                value={summaryYear}
                onChange={(e) => onSummaryYearChange(Number(e.target.value))}
                className="h-9 text-xs"
              >
                {summaryYearOptions.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </Select>
            </div>
            <div className="lg:col-span-2 flex items-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onSyncWithSummaryMonth}
                title="Sync report date range to selected summary month"
                aria-label="Sync date range to selected summary month"
                className="h-9 px-3 text-xs gap-1.5 w-full sm:w-auto"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Sync to Month
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Monthly Summary KPI Strip */}
      {!canFetchSummary ? (
        <Card className="px-5 py-3.5 border-border bg-muted/20 text-sm text-muted-foreground">
          <span className="font-medium">
            Select an employee above to view monthly attendance summary
          </span>
        </Card>
      ) : loadingSummary ? (
        <div
          className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5"
          aria-busy="true"
        >
          {Array.from({ length: 8 }).map((_, i) => (
            <Card
              key={i}
              className="p-3 border-border h-[68px] animate-pulse bg-card"
            />
          ))}
        </div>
      ) : isSummaryError ? (
        <Card className="p-3.5 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-3 text-xs text-destructive">
          <span>
            Unable to load monthly summary: {getErrorMessage(summaryError)}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onRetrySummary}
            className="h-7 text-xs gap-1 shrink-0"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Retry
          </Button>
        </Card>
      ) : summaryData && summaryData.totalRecords === 0 ? (
        <Card className="px-4 py-3 border-border bg-muted/20 text-xs text-muted-foreground">
          No attendance summary records found for{" "}
          <span className="font-medium text-foreground">
            {SUMMARY_MONTH_OPTIONS[summaryMonth - 1]?.label} {summaryYear}
          </span>
          .
        </Card>
      ) : summaryMetrics.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
          {summaryMetrics.map((stat) => (
            <Card
              key={stat.label}
              className="px-3.5 py-3 border-border bg-card shadow-xs flex flex-col justify-between min-h-[72px]"
            >
              <span className="text-[11px] font-medium text-muted-foreground leading-snug">
                {stat.label}
              </span>
              <span
                className={cn(
                  "text-xl font-bold tracking-tight tabular-nums leading-tight mt-2",
                  stat.tone,
                )}
              >
                {stat.value}
              </span>
            </Card>
          ))}
        </div>
      ) : null}

      {/* Attendance Records Table / Cards */}
      {startDate > endDate ? (
        <Card className="p-4 border-destructive/40 bg-destructive/5 flex flex-wrap items-center justify-between gap-3 text-xs text-destructive">
          <span>
            Start date cannot be later than End date. Adjust the reporting range
            to view records.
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
      ) : (
        <Card className="border-border bg-card shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                {showMyCalendar ? "My Attendance History" : "Attendance Log"}
              </h3>
              <Badge variant="secondary" className="text-[11px] font-medium">
                {showMyCalendar
                  ? `${records.length} ${records.length === 1 ? "Record" : "Records"}`
                  : `${reportsMeta.total.toLocaleString()} ${reportsMeta.total === 1 ? "Record" : "Records"}`}
              </Badge>
              {isFetchingRows && !isLoadingRows && (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin text-muted-foreground"
                  aria-hidden="true"
                />
              )}
            </div>
            {showMyCalendar && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={onSyncWithSummaryMonth}
                className="h-7 px-2 text-xs gap-1 hidden sm:inline-flex"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Sync to Summary Month
              </Button>
            )}
          </div>

          {isRowsError ? (
            <div className="px-6 py-12 text-center space-y-3">
              <AlertCircle
                className="h-6 w-6 text-destructive mx-auto"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  Unable to load attendance records
                </p>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  {getErrorMessage(rowsError)}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onRetryRows}
                className="h-8 text-xs gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </Button>
            </div>
          ) : isLoadingRows ? (
            <div className="p-4 space-y-2.5" aria-busy="true">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-10 rounded bg-muted/40 animate-pulse"
                />
              ))}
            </div>
          ) : records.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2.5">
              <div className="h-10 w-10 rounded-full bg-muted/60 text-muted-foreground flex items-center justify-center mx-auto">
                <Calendar className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-foreground">
                No attendance records found
              </p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                {hasActiveFilters
                  ? "No attendance logs match the selected date range, employee, department, or status filters."
                  : `No attendance entries were recorded between ${formatAttendanceDate(startDate)} and ${formatAttendanceDate(endDate)}.`}
              </p>
              {hasActiveFilters && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onResetFilters}
                  className="h-8 text-xs gap-1"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Clear Filters
                </Button>
              )}
            </div>
          ) : (
            <>
              {/* Desktop & Tablet Table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border/60 bg-muted/30 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <th className="py-3 pl-5 pr-3 min-w-[180px]">
                        {showMyCalendar ? "Shift" : "Employee"}
                      </th>
                      <th className="py-3 px-3 w-[115px]">Date</th>
                      <th className="py-3 px-3 w-[130px]">Status</th>
                      <th className="py-3 px-3 w-[110px]">Work Mode</th>
                      <th className="py-3 px-3 min-w-[170px]">Check In / Out</th>
                      <th className="py-3 px-3 w-[140px]">Work / Break</th>
                      <th className="py-3 px-3 w-[140px]">Late / OT</th>
                      {((showMyCalendar && canCreate) || showHrActionCol) && (
                        <th className="py-3 pl-3 pr-5 text-right w-[160px]">Action</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50 text-xs">
                    {records.map((r) => {
                      const empParts = formatEmployeeDisplayParts(r);
                      const breakMetrics = resolveBreakDisplayMetrics(r);
                      const statusVariant = getAttendanceStatusVariant(r.status);
                      const statusLabel = getAttendanceStatusLabel(r.status);
                      const isLive =
                        r.status === "CHECKED_IN" || r.status === "ON_BREAK";
                      const canRegularizeRow =
                        showMyCalendar &&
                        canCreate &&
                        !r.regularizationId &&
                        (r.status === "ABSENT" ||
                          r.status === "INCOMPLETE" ||
                          r.status === "HALF_DAY");
                      const canResolveRow =
                        canResolveAttendanceRow({
                          canEditAttendance,
                          showMyCalendar,
                          currentEmployeeId,
                          record: r,
                        }) && Boolean(onOpenResolveAttendance);
                      const hrResolved = isHrResolvedAttendance(r);
                      const offDayBadge = !showMyCalendar
                        ? getAttendanceOffDayBadge(r)
                        : null;

                      return (
                        <tr
                          key={r.id}
                          className="hover:bg-muted/30 transition-colors"
                          data-employee-label={
                            r.employee ? formatEmployeeLookupLabel(r.employee) : ""
                          }
                        >
                          <td className="py-3.5 pl-5 pr-3">
                            {showMyCalendar ? (
                              <div className="space-y-0.5">
                                <p className="text-sm font-semibold text-foreground">
                                  {r.shiftSnapshot?.name || "Default Shift"}
                                </p>
                                {r.shiftSnapshot && (
                                  <p className="text-xs font-mono text-muted-foreground">
                                    {r.shiftSnapshot.startTime}&nbsp;&ndash;&nbsp;
                                    {r.shiftSnapshot.endTime}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <div className="space-y-0.5">
                                <p className="text-sm font-bold text-foreground" title={empParts.name}>
                                  {empParts.name}
                                </p>
                                {empParts.code && (
                                  <p className="text-xs font-mono text-muted-foreground">
                                    {empParts.code}
                                  </p>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span className="text-sm font-semibold text-foreground">
                              {formatAttendanceDate(
                                r.attendanceDate || r.date?.slice(0, 10),
                              )}
                            </span>
                            {offDayBadge && (
                              <span
                                className="block text-[10px] text-sky-700 dark:text-sky-400 font-semibold mt-0.5"
                                title={offDayBadge.detail ?? offDayBadge.label}
                              >
                                {offDayBadge.label}
                              </span>
                            )}
                            {r.shiftSnapshot?.isOvernight && (
                              <span className="block text-[10px] text-indigo-600 font-semibold mt-0.5">
                                Overnight
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <div className="flex flex-wrap items-center gap-1">
                              <Badge
                                variant={statusVariant}
                                className="text-[11px] font-semibold"
                              >
                                {statusLabel}
                              </Badge>
                              {hrResolved && (
                                <Badge
                                  variant="info"
                                  className="text-[10px] font-semibold"
                                  title={
                                    r.resolutionReason ??
                                    "Resolved via HR single-record attendance resolution"
                                  }
                                >
                                  HR Resolved
                                </Badge>
                              )}
                              {r.checkoutNeedsReview && (
                                <Badge
                                  variant="warning"
                                  className="text-[10px] font-semibold"
                                  title={
                                    r.checkoutReviewReason ??
                                    "Unverified checkout requires HR review"
                                  }
                                >
                                  Review
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap text-sm text-muted-foreground">
                            {formatWorkModeLabel(r.workMode)}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap font-mono text-xs">
                            <span className="text-foreground font-medium">
                              {formatAttendanceTime(r.checkInTime)}
                            </span>
                            <span className="text-muted-foreground mx-1.5">→</span>
                            <span
                              className={
                                isLive && !r.checkOutTime
                                  ? "text-primary font-semibold"
                                  : "text-foreground font-medium"
                              }
                            >
                              {r.checkOutTime
                                ? formatAttendanceTime(r.checkOutTime)
                                : isLive
                                  ? "Active"
                                  : "—"}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap tabular-nums text-xs">
                            <span
                              className="font-semibold text-foreground"
                              title={
                                breakMetrics.hasPolicyBreakAdjustment
                                  ? `Counted working time: ${formatMinutesDuration(breakMetrics.countedWorkMinutes)}`
                                  : undefined
                              }
                            >
                              {formatMinutesDuration(r.totalWorkMinutes)}
                            </span>
                            <span
                              className="text-muted-foreground font-medium"
                              title={
                                breakMetrics.hasPolicyBreakAdjustment
                                  ? `Actual break: ${formatMinutesDuration(breakMetrics.actualBreakMinutes)} (completed whole minutes)`
                                  : "Completed whole break minutes across closed breaks (FLOOR policy)"
                              }
                            >
                              {" / "}
                              {formatMinutesDuration(r.totalBreakMinutes)}
                            </span>
                            {r.breaks && r.breaks.length > 0 && (
                              <div className="flex flex-col gap-0.5 mt-1">
                                {r.breaks.map((b, bIdx) => {
                                  const breakInfo = formatBreakSessionDisplay(b);
                                  return (
                                    <span
                                      key={`${r.id}-break-${bIdx}`}
                                      title={breakInfo.tooltip}
                                      className="text-[11px] font-mono text-muted-foreground"
                                    >
                                      {breakInfo.summaryText}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                            {breakMetrics.hasPolicyBreakAdjustment &&
                              breakMetrics.policyBreakMinutes !== null && (
                                <span className="block text-[11px] text-muted-foreground mt-0.5">
                                  Policy Break Deducted:{" "}
                                  {formatMinutesDuration(
                                    breakMetrics.policyBreakMinutes,
                                  )}
                                </span>
                              )}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap text-xs">
                            <span
                              className={
                                r.isLate && r.lateMinutes > 0
                                  ? "text-amber-600 font-semibold"
                                  : "text-muted-foreground font-medium"
                              }
                            >
                              {formatLateDurationLabel(
                                r.isLate,
                                r.lateMinutes,
                                Boolean(r.checkInTime),
                              )}
                            </span>
                            {r.overtimeMinutes > 0 && (
                              <span className="block text-emerald-600 font-semibold tabular-nums mt-1">
                                +{formatMinutesDuration(r.overtimeMinutes)} OT
                              </span>
                            )}
                          </td>
                          {showMyCalendar && canCreate && (
                            <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                              {canRegularizeRow ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-8 px-3 text-xs"
                                  onClick={() =>
                                    onOpenRegularize({
                                      attendanceDate: r.attendanceDate,
                                      attendanceId: r.id,
                                      type: r.checkOutTime
                                        ? "TIME_CORRECTION"
                                        : "FORGOT_PUNCH",
                                    })
                                  }
                                >
                                  Regularize
                                </Button>
                              ) : r.regularizationId ? (
                                <span className="text-xs text-muted-foreground font-medium">
                                  Regularized
                                </span>
                              ) : null}
                            </td>
                          )}
                          {showHrActionCol && (
                            <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {canResolveRow && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-8 px-2.5 text-xs"
                                    onClick={() => onOpenResolveAttendance?.(r)}
                                  >
                                    Resolve Attendance
                                  </Button>
                                )}
                                {(hrResolved || !showMyCalendar) &&
                                  onOpenAttendanceDetails && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      className="h-8 px-2.5 text-xs"
                                      onClick={() => onOpenAttendanceDetails(r)}
                                    >
                                      Details
                                    </Button>
                                  )}
                                {!canResolveRow && !onOpenAttendanceDetails && (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card View */}
              <div className="sm:hidden divide-y divide-border/50">
                {records.map((r) => {
                  const empParts = formatEmployeeDisplayParts(r);
                  const breakMetrics = resolveBreakDisplayMetrics(r);
                  const statusVariant = getAttendanceStatusVariant(r.status);
                  const statusLabel = getAttendanceStatusLabel(r.status);
                  const isLive =
                    r.status === "CHECKED_IN" || r.status === "ON_BREAK";
                  const canRegularizeRow =
                    showMyCalendar &&
                    canCreate &&
                    !r.regularizationId &&
                    (r.status === "ABSENT" ||
                      r.status === "INCOMPLETE" ||
                      r.status === "HALF_DAY");
                  const canResolveRow =
                    canResolveAttendanceRow({
                      canEditAttendance,
                      showMyCalendar,
                      currentEmployeeId,
                      record: r,
                    }) && Boolean(onOpenResolveAttendance);
                  const hrResolved = isHrResolvedAttendance(r);
                  const offDayBadge = !showMyCalendar
                    ? getAttendanceOffDayBadge(r)
                    : null;

                  return (
                    <div key={r.id} className="p-4 space-y-3 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-bold text-foreground truncate" title={!showMyCalendar ? empParts.name : undefined}>
                            {showMyCalendar
                              ? r.shiftSnapshot?.name || "Default Shift"
                              : empParts.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {!showMyCalendar && empParts.code && (
                              <span className="font-mono font-medium mr-2">
                                {empParts.code}
                              </span>
                            )}
                            {formatAttendanceDate(
                              r.attendanceDate || r.date?.slice(0, 10),
                            )}
                            {offDayBadge && (
                              <span className="ml-2 text-[10px] font-semibold text-sky-700 dark:text-sky-400">
                                {offDayBadge.label}
                              </span>
                            )}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                          <Badge
                            variant={statusVariant}
                            className="text-[11px] font-semibold"
                          >
                            {statusLabel}
                          </Badge>
                          {hrResolved && (
                            <Badge
                              variant="info"
                              className="text-[10px] font-semibold"
                            >
                              HR Resolved
                            </Badge>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 text-xs rounded-md bg-muted/20 p-3">
                        <div>
                          <span className="text-muted-foreground block font-medium mb-1">
                            Check In / Out
                          </span>
                          <span className="font-mono font-semibold text-foreground">
                            {formatAttendanceTime(r.checkInTime)} &rarr;{" "}
                            {r.checkOutTime
                              ? formatAttendanceTime(r.checkOutTime)
                              : isLive
                                ? "Active"
                                : "—"}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block font-medium mb-1">
                            Mode &amp; Work
                          </span>
                          <span className="font-semibold text-foreground">
                            {formatWorkModeLabel(r.workMode)} &middot;{" "}
                            {formatMinutesDuration(r.totalWorkMinutes)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div>
                          <span
                            className={
                              r.isLate && r.lateMinutes > 0
                                ? "text-amber-600 font-semibold"
                                : "text-muted-foreground font-medium"
                            }
                          >
                            {formatLateDurationLabel(
                              r.isLate,
                              r.lateMinutes,
                              Boolean(r.checkInTime),
                            )}
                          </span>
                          <span
                            className="text-muted-foreground font-medium ml-2"
                            title="Completed whole break minutes across closed breaks (FLOOR policy)"
                          >
                            {breakMetrics.hasPolicyBreakAdjustment
                              ? "Actual Break: "
                              : "Break: "}
                            {formatMinutesDuration(r.totalBreakMinutes)}
                          </span>
                          {breakMetrics.hasPolicyBreakAdjustment &&
                            breakMetrics.policyBreakMinutes !== null && (
                              <span className="text-muted-foreground font-medium ml-2">
                                &middot; Policy Break Deducted:{" "}
                                {formatMinutesDuration(
                                  breakMetrics.policyBreakMinutes,
                                )}
                              </span>
                            )}
                          {r.overtimeMinutes > 0 && (
                            <span className="text-emerald-600 ml-2 font-semibold">
                              +{formatMinutesDuration(r.overtimeMinutes)} OT
                            </span>
                          )}
                        </div>
                        {canRegularizeRow && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 px-3 text-xs"
                            onClick={() =>
                              onOpenRegularize({
                                attendanceDate: r.attendanceDate,
                                attendanceId: r.id,
                                type: r.checkOutTime
                                  ? "TIME_CORRECTION"
                                  : "FORGOT_PUNCH",
                              })
                            }
                          >
                            Regularize
                          </Button>
                        )}
                        {(canResolveRow ||
                          ((hrResolved || !showMyCalendar) &&
                            onOpenAttendanceDetails)) && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {canResolveRow && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-8 px-2.5 text-xs"
                                onClick={() => onOpenResolveAttendance?.(r)}
                              >
                                Resolve Attendance
                              </Button>
                            )}
                            {(hrResolved || !showMyCalendar) &&
                              onOpenAttendanceDetails && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-8 px-2.5 text-xs"
                                  onClick={() => onOpenAttendanceDetails(r)}
                                >
                                  Details
                                </Button>
                              )}
                          </div>
                        )}
                      </div>
                      {r.breaks && r.breaks.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-border/40">
                          {r.breaks.map((b, bIdx) => {
                            const breakInfo = formatBreakSessionDisplay(b);
                            return (
                              <span
                                key={`${r.id}-mobile-break-${bIdx}`}
                                title={breakInfo.tooltip}
                                className="px-2 py-0.5 rounded bg-muted/40 border border-border/60 text-[11px] font-mono text-muted-foreground"
                              >
                                {breakInfo.summaryText}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Pagination Footer (Org Reports) */}
              {!showMyCalendar && reportsMeta.totalPages > 1 && (
                <div className="flex items-center justify-between px-4 py-2.5 border-t border-border/60 bg-muted/20 text-xs text-muted-foreground">
                  <span>
                    Page {reportsMeta.page} of {reportsMeta.totalPages} (
                    {reportsMeta.total.toLocaleString()} total)
                  </span>
                  <div className="flex gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={reportsPage <= 1 || fetchingReports}
                      onClick={() =>
                        onReportsPageChange(Math.max(1, reportsPage - 1))
                      }
                      className="h-7 px-2.5 text-xs gap-0.5"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      Previous
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={
                        reportsPage >= reportsMeta.totalPages || fetchingReports
                      }
                      onClick={() => onReportsPageChange(reportsPage + 1)}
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
      )}
    </div>
  );
}
