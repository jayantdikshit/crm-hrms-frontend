"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertCircle,
  BarChart3,
  Download,
  Eye,
  History,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { DataTable } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { OrgSearchInput } from "@/features/hr/shared/components/OrgSearchInput";
import {
  normalizeSearchTerm,
  ORG_SEARCH_DEBOUNCE_MS,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import { ORG_LOOKUP_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { branchKeys, getAllBranches } from "@/features/hr/branches/branchesService";
import {
  departmentKeys,
  getAllDepartments,
} from "@/features/hr/departments/departmentsService";
import {
  exportEmployeeWiseCsv,
  exportMonthlySummaryCsv,
} from "@/features/hr/payroll/payrollPeriodService";
import {
  useBranchWiseReportQuery,
  useComponentReportQuery,
  useDepartmentWiseReportQuery,
  useEmployeeWiseReportQuery,
  useMonthlySummaryReportQuery,
  usePayrollHistoryQuery,
  usePayrollPeriodsQuery,
} from "@/features/hr/payroll/hooks/usePayrollPeriodQueries";
import type {
  BranchWiseReportRow,
  DepartmentWiseReportRow,
  EmployeeWiseReportRow,
  PayrollComponentReportRow,
  PayrollHistoryListItem,
} from "@/features/hr/payroll/payrollPeriodTypes";
import { triggerBlobDownload } from "@/features/hr/payroll/components/PayslipDetailModal";
import { FinalizedPeriodHistoryModal } from "@/features/hr/payroll/components/FinalizedPeriodHistoryModal";
import { HrEmployeePayrollHistoryModal } from "@/features/hr/payroll/components/HrEmployeePayrollHistoryModal";
import { COMPONENT_REPORT_TYPES } from "@/schemas/payrollPeriod.schema";
import {
  formatMoneyString,
  formatPeriodStatusLabel,
  periodStatusBadgeVariant,
} from "@/features/hr/payroll/utils/payrollFormatters";

export interface PayrollReportsTabProps {
  canViewReports: boolean;
  canExportReports: boolean;
  canViewHistory: boolean;
  canViewPeriods: boolean;
  canExportPayslips?: boolean;
}

type ReportViewKey =
  | "monthly"
  | "employee"
  | "department"
  | "branch"
  | "component"
  | "history";

const MONTH_OPTIONS = [
  { value: "", label: "All months" },
  { value: "1", label: "January" },
  { value: "2", label: "February" },
  { value: "3", label: "March" },
  { value: "4", label: "April" },
  { value: "5", label: "May" },
  { value: "6", label: "June" },
  { value: "7", label: "July" },
  { value: "8", label: "August" },
  { value: "9", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

export function PayrollReportsTab({
  canViewReports,
  canExportReports,
  canViewHistory,
  canViewPeriods,
  canExportPayslips = false,
}: PayrollReportsTabProps) {
  const { hasPermission } = useAuth();
  const canViewDepartments = hasPermission(PERMISSIONS.DEPARTMENTS_VIEW);
  const canViewBranches = hasPermission(PERMISSIONS.BRANCHES_VIEW);
  const currentYear = React.useMemo(() => new Date().getUTCFullYear(), []);
  const yearOptions = React.useMemo(
    () => [
      { value: "", label: "All years" },
      ...[
        currentYear + 1,
        currentYear,
        currentYear - 1,
        currentYear - 2,
      ].map((y) => ({
        value: String(y),
        label: String(y),
      })),
    ],
    [currentYear],
  );

  const [view, setView] = React.useState<ReportViewKey>(
    canViewReports ? "monthly" : "history",
  );
  const [selectedPeriodId, setSelectedPeriodId] = React.useState("");
  const [yearFilter, setYearFilter] = React.useState<string>(
    String(currentYear),
  );
  const [monthFilter, setMonthFilter] = React.useState<string>("");
  const [departmentId, setDepartmentId] = React.useState<string>("");
  const [branchId, setBranchId] = React.useState<string>("");
  const [componentType, setComponentType] = React.useState<string>("");
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch] = useDebouncedValue(
    searchInput,
    ORG_SEARCH_DEBOUNCE_MS,
    {
      normalize: normalizeSearchTerm,
      onSettledChange: () => {
        setEmpPage(1);
        setHistoryPage(1);
      },
    },
  );
  const [empPage, setEmpPage] = React.useState(1);
  const [empLimit, setEmpLimit] = React.useState(20);
  const [historyPage, setHistoryPage] = React.useState(1);
  const [historyLimit, setHistoryLimit] = React.useState(20);
  const [exporting, setExporting] = React.useState(false);
  const [detailHistoryPeriodId, setDetailHistoryPeriodId] = React.useState<
    string | null
  >(null);
  const [selectedEmpHistoryTarget, setSelectedEmpHistoryTarget] =
    React.useState<{
      employeeId: string;
      employeeCode: string;
      employeeName: string;
    } | null>(null);

  const { data: periodsLookup } = usePayrollPeriodsQuery(
    { page: 1, limit: 50, status: "FINALIZED", sortBy: "startDate", sortOrder: "desc" },
    canViewPeriods || canViewHistory,
  );

  const { data: depts = [] } = useQuery({
    queryKey: [...departmentKeys.lists(), "all"],
    queryFn: ({ signal }) => getAllDepartments(false, { signal }),
    enabled: canViewReports && canViewDepartments,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });

  const { data: branches = [] } = useQuery({
    queryKey: [...branchKeys.lists(), "all"],
    queryFn: ({ signal }) => getAllBranches(false, { signal }),
    enabled: canViewReports && canViewBranches,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });

  const handlePeriodSelect = (periodId: string) => {
    setSelectedPeriodId(periodId);
    const found = periodsLookup?.data.find((p) => p.id === periodId);
    if (found) {
      setYearFilter(String(found.year));
      setMonthFilter(String(found.month));
    }
    setEmpPage(1);
    setHistoryPage(1);
  };

  const basePeriodParams = React.useMemo(
    () => ({
      ...(yearFilter ? { year: Number(yearFilter) } : {}),
      ...(monthFilter ? { month: Number(monthFilter) } : {}),
    }),
    [yearFilter, monthFilter],
  );

  const monthlyQ = useMonthlySummaryReportQuery(
    {
      ...basePeriodParams,
      ...(departmentId ? { departmentId } : {}),
      ...(branchId ? { branchId } : {}),
    },
    canViewReports && view === "monthly",
  );

  const employeeQ = useEmployeeWiseReportQuery(
    {
      ...basePeriodParams,
      ...(departmentId ? { departmentId } : {}),
      ...(branchId ? { branchId } : {}),
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      page: empPage,
      limit: empLimit,
    },
    canViewReports && view === "employee",
  );

  const deptQ = useDepartmentWiseReportQuery(
    {
      ...basePeriodParams,
      ...(branchId ? { branchId } : {}),
    },
    canViewReports && view === "department",
  );

  const branchQ = useBranchWiseReportQuery(
    basePeriodParams,
    canViewReports && view === "branch",
  );

  const componentQ = useComponentReportQuery(
    {
      ...basePeriodParams,
      ...(componentType
        ? {
            componentType:
              componentType as PayrollComponentReportRow["componentType"],
          }
        : {}),
    },
    canViewReports && view === "component",
  );

  const historyQ = usePayrollHistoryQuery(
    {
      page: historyPage,
      limit: historyLimit,
      ...basePeriodParams,
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
    },
    canViewHistory && view === "history",
  );

  const handleCsvExport = async (kind: "monthly" | "employee") => {
    if (!canExportReports || exporting) return;
    setExporting(true);
    try {
      const res =
        kind === "monthly"
          ? await exportMonthlySummaryCsv({
              ...basePeriodParams,
              ...(departmentId ? { departmentId } : {}),
              ...(branchId ? { branchId } : {}),
            })
          : await exportEmployeeWiseCsv({
              ...basePeriodParams,
              ...(departmentId ? { departmentId } : {}),
              ...(branchId ? { branchId } : {}),
              ...(debouncedSearch ? { search: debouncedSearch } : {}),
            });
      triggerBlobDownload(res.blob, res.fileName);
      toast.success(`Exported ${res.fileName}`);
    } catch (err) {
      toast.error("Export failed", {
        description: getErrorMessage(err, "Unable to download CSV report."),
      });
    } finally {
      setExporting(false);
    }
  };

  const empColumns = React.useMemo<ColumnDef<EmployeeWiseReportRow>[]>(
    () => [
      {
        accessorKey: "employeeCode",
        header: "Employee",
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-foreground">
              {row.original.employeeName}
            </div>
            <div className="font-mono text-[10px] text-muted-foreground">
              {row.original.employeeCode}
            </div>
          </div>
        ),
      },
      {
        id: "org",
        header: "Dept / Branch",
        cell: ({ row }) => (
          <div className="text-xs text-muted-foreground">
            <div>{row.original.department.name}</div>
            <div className="text-[11px]">{row.original.branch.name}</div>
          </div>
        ),
      },
      {
        accessorKey: "periodCount",
        header: "Periods",
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.periodCount}</span>
        ),
      },
      {
        accessorKey: "grossEarnings",
        header: () => <div className="text-right">Gross</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono">
            {formatMoneyString(row.original.grossEarnings, row.original.currency)}
          </div>
        ),
      },
      {
        accessorKey: "deductions",
        header: () => <div className="text-right">Deductions</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-rose-600">
            {formatMoneyString(row.original.deductions, row.original.currency)}
          </div>
        ),
      },
      {
        accessorKey: "netSalary",
        header: () => <div className="text-right">Net Pay</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
            {formatMoneyString(row.original.netSalary, row.original.currency)}
          </div>
        ),
      },
      {
        accessorKey: "employerCost",
        header: () => <div className="text-right">Employer Cost</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono">
            {formatMoneyString(row.original.employerCost, row.original.currency)}
          </div>
        ),
      },
      ...(canViewHistory
        ? [
            {
              id: "historyAction",
              enableSorting: false,
              header: () => <div className="text-right">History</div>,
              cell: ({ row }: { row: { original: EmployeeWiseReportRow } }) => (
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs gap-1"
                    onClick={() =>
                      setSelectedEmpHistoryTarget({
                        employeeId: row.original.employeeId,
                        employeeCode: row.original.employeeCode,
                        employeeName: row.original.employeeName,
                      })
                    }
                  >
                    <History className="h-3.5 w-3.5" />
                    History
                  </Button>
                </div>
              ),
            } satisfies ColumnDef<EmployeeWiseReportRow>,
          ]
        : []),
    ],
    [canViewHistory],
  );

  const deptColumns = React.useMemo<ColumnDef<DepartmentWiseReportRow>[]>(
    () => [
      { accessorKey: "departmentName", header: "Department" },
      { accessorKey: "employeeCount", header: "Employees" },
      {
        accessorKey: "grossEarnings",
        header: () => <div className="text-right">Gross</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono">
            {formatMoneyString(row.original.grossEarnings, row.original.currency)}
          </div>
        ),
      },
      {
        accessorKey: "employeeDeductions",
        header: () => <div className="text-right">Deductions</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-rose-600">
            {formatMoneyString(row.original.employeeDeductions, row.original.currency)}
          </div>
        ),
      },
      {
        accessorKey: "netSalary",
        header: () => <div className="text-right">Net Pay</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono font-semibold">
            {formatMoneyString(row.original.netSalary, row.original.currency)}
          </div>
        ),
      },
      {
        accessorKey: "employerCost",
        header: () => <div className="text-right">Employer Cost</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono">
            {formatMoneyString(row.original.employerCost, row.original.currency)}
          </div>
        ),
      },
    ],
    [],
  );

  const branchColumns = React.useMemo<ColumnDef<BranchWiseReportRow>[]>(
    () => [
      { accessorKey: "branchName", header: "Branch" },
      { accessorKey: "employeeCount", header: "Employees" },
      {
        accessorKey: "grossEarnings",
        header: () => <div className="text-right">Gross</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono">
            {formatMoneyString(row.original.grossEarnings, row.original.currency)}
          </div>
        ),
      },
      {
        accessorKey: "deductions",
        header: () => <div className="text-right">Deductions</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-rose-600">
            {formatMoneyString(row.original.deductions, row.original.currency)}
          </div>
        ),
      },
      {
        accessorKey: "netSalary",
        header: () => <div className="text-right">Net Pay</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono font-semibold">
            {formatMoneyString(row.original.netSalary, row.original.currency)}
          </div>
        ),
      },
      {
        accessorKey: "employerCost",
        header: () => <div className="text-right">Employer Cost</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono">
            {formatMoneyString(row.original.employerCost, row.original.currency)}
          </div>
        ),
      },
    ],
    [],
  );

  const componentColumns = React.useMemo<ColumnDef<PayrollComponentReportRow>[]>(
    () => [
      {
        accessorKey: "componentCode",
        header: "Component",
        cell: ({ row }) => (
          <div>
            <span className="font-semibold block">{row.original.componentName}</span>
            <span className="font-mono text-[10px] text-muted-foreground">
              {row.original.componentCode}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "componentType",
        header: "Type",
        cell: ({ row }) => (
          <Badge variant="outline" className="text-[10px]">
            {row.original.componentType}
          </Badge>
        ),
      },
      { accessorKey: "employeeCount", header: "Employees" },
      { accessorKey: "recordCount", header: "Records" },
      {
        accessorKey: "totalAmount",
        header: () => <div className="text-right">Total Amount</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono font-semibold">
            {formatMoneyString(row.original.totalAmount, row.original.currency)}
          </div>
        ),
      },
    ],
    [],
  );

  const historyColumns = React.useMemo<ColumnDef<PayrollHistoryListItem>[]>(
    () => [
      {
        accessorKey: "periodCode",
        header: "Period",
        cell: ({ row }) => (
          <div>
            <span className="font-semibold block">{row.original.periodName}</span>
            <span className="font-mono text-[10px] text-muted-foreground">
              {row.original.periodCode} • {row.original.startDate} to {row.original.endDate}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={periodStatusBadgeVariant(row.original.status)}>
            {formatPeriodStatusLabel(row.original.status)}
          </Badge>
        ),
      },
      { accessorKey: "totalEmployees", header: "Employees" },
      {
        accessorKey: "totalGrossEarnings",
        header: () => <div className="text-right">Gross</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono">
            {formatMoneyString(
              row.original.totalGrossEarnings,
              row.original.currency ?? "INR",
            )}
          </div>
        ),
      },
      {
        accessorKey: "totalNetSalary",
        header: () => <div className="text-right">Net Pay</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
            {formatMoneyString(
              row.original.totalNetSalary,
              row.original.currency ?? "INR",
            )}
          </div>
        ),
      },
      {
        accessorKey: "totalEmployerCost",
        header: () => <div className="text-right">Employer Cost</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono">
            {formatMoneyString(
              row.original.totalEmployerCost,
              row.original.currency ?? "INR",
            )}
          </div>
        ),
      },
      {
        id: "actions",
        enableSorting: false,
        header: () => <div className="text-right">Details</div>,
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs gap-1"
              onClick={() => setDetailHistoryPeriodId(row.original.periodId)}
            >
              <Eye className="h-3.5 w-3.5" />
              Inspect
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  if (!canViewReports && !canViewHistory) {
    return (
      <Card className="p-8 border-border text-center text-xs text-muted-foreground">
        Viewing payroll reports requires &ldquo;payroll.reports.view&rdquo; or &ldquo;payroll.history.view&rdquo; permission.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-foreground flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-primary" />
            Payroll Reports &amp; Finalized History
          </h2>
          <p className="text-xs text-muted-foreground">
            Financial summaries and CSV exports aggregated strictly from finalized, approved payroll snapshots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExportReports && (view === "monthly" || view === "employee") && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={exporting}
              onClick={() =>
                void handleCsvExport(view === "monthly" ? "monthly" : "employee")
              }
              className="gap-1.5 h-8 text-xs"
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              Export {view === "monthly" ? "Monthly Summary" : "Employee Register"} CSV
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={
              view === "monthly"
                ? monthlyQ.isFetching
                : view === "employee"
                  ? employeeQ.isFetching
                  : view === "department"
                    ? deptQ.isFetching
                    : view === "branch"
                      ? branchQ.isFetching
                      : view === "component"
                        ? componentQ.isFetching
                        : historyQ.isFetching
            }
            onClick={() => {
              if (view === "monthly") void monthlyQ.refetch();
              else if (view === "employee") void employeeQ.refetch();
              else if (view === "department") void deptQ.refetch();
              else if (view === "branch") void branchQ.refetch();
              else if (view === "component") void componentQ.refetch();
              else void historyQ.refetch();
            }}
            className="gap-1.5 h-8 text-xs"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                (
                  view === "monthly"
                    ? monthlyQ.isFetching
                    : view === "employee"
                      ? employeeQ.isFetching
                      : view === "department"
                        ? deptQ.isFetching
                        : view === "branch"
                          ? branchQ.isFetching
                          : view === "component"
                            ? componentQ.isFetching
                            : historyQ.isFetching
                )
                  ? "animate-spin"
                  : ""
              }`}
            />
            Refresh
          </Button>
        </div>
      </div>

      {/* Sub-view selector */}
      <div className="flex flex-wrap gap-1.5">
        {canViewReports && (
          <>
            {(
              [
                ["monthly", "Monthly Summary"],
                ["employee", "Employee Register"],
                ["department", "By Department"],
                ["branch", "By Branch"],
                ["component", "By Component"],
              ] as const
            ).map(([k, label]) => (
              <Button
                key={k}
                type="button"
                size="sm"
                variant={view === k ? "default" : "outline"}
                onClick={() => setView(k)}
                className="h-7 px-3 text-xs"
              >
                {label}
              </Button>
            ))}
          </>
        )}
        {canViewHistory && (
          <Button
            type="button"
            size="sm"
            variant={view === "history" ? "default" : "outline"}
            onClick={() => setView("history")}
            className="h-7 px-3 text-xs"
          >
            Finalized History
          </Button>
        )}
      </div>

      {/* Filters */}
      <Card className="p-3 border-border">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
          {(periodsLookup?.data?.length ?? 0) > 0 && (
            <div className="sm:col-span-3">
              <Select
                aria-label="Filter by finalized period"
                value={selectedPeriodId}
                onChange={(e) => handlePeriodSelect(e.target.value)}
                options={[
                  { value: "", label: "Select finalized period..." },
                  ...(periodsLookup?.data ?? []).map((p) => ({
                    value: p.id,
                    label: `${p.periodCode} (${p.year}-${String(p.month).padStart(2, "0")})`,
                  })),
                ]}
              />
            </div>
          )}

          <div className="sm:col-span-2">
            <Select
              aria-label="Filter report by year"
              value={yearFilter}
              onChange={(e) => {
                setSelectedPeriodId("");
                setYearFilter(e.target.value);
                setEmpPage(1);
                setHistoryPage(1);
              }}
              options={yearOptions}
            />
          </div>

          <div className="sm:col-span-2">
            <Select
              aria-label="Filter report by month"
              value={monthFilter}
              onChange={(e) => {
                setSelectedPeriodId("");
                setMonthFilter(e.target.value);
                setEmpPage(1);
                setHistoryPage(1);
              }}
              options={MONTH_OPTIONS}
            />
          </div>

          {(view === "monthly" || view === "employee" || view === "department") &&
            canViewBranches && (
              <div className="sm:col-span-2">
                <Select
                  aria-label="Filter by branch"
                  value={branchId}
                  onChange={(e) => {
                    setBranchId(e.target.value);
                    setEmpPage(1);
                  }}
                  options={[
                    { value: "", label: "All branches" },
                    ...branches.map((b) => ({
                      value: b.id,
                      label: `${b.name}${b.isActive === false ? " (Inactive)" : ""}`,
                    })),
                  ]}
                />
              </div>
            )}

          {(view === "monthly" || view === "employee") &&
            canViewDepartments && (
              <div className="sm:col-span-3">
                <Select
                  aria-label="Filter by department"
                  value={departmentId}
                  onChange={(e) => {
                    setDepartmentId(e.target.value);
                    setEmpPage(1);
                  }}
                  options={[
                    { value: "", label: "All departments" },
                    ...depts.map((d) => ({
                      value: d.id,
                      label: `${d.name}${d.isActive === false ? " (Inactive)" : ""}`,
                    })),
                  ]}
                />
              </div>
            )}

          {view === "component" && (
            <div className="sm:col-span-3">
              <Select
                aria-label="Filter by component type"
                value={componentType}
                onChange={(e) => setComponentType(e.target.value)}
                options={[
                  { value: "", label: "All component types" },
                  ...COMPONENT_REPORT_TYPES.map((t) => ({
                    value: t,
                    label: t,
                  })),
                ]}
              />
            </div>
          )}

          {(view === "employee" || view === "history") && (
            <div className="sm:col-span-4">
              <OrgSearchInput
                value={searchInput}
                onChange={setSearchInput}
                onClear={() => {
                  setSearchInput("");
                  setEmpPage(1);
                  setHistoryPage(1);
                }}
                ariaLabel="Search payroll report records"
                placeholder={
                  view === "history"
                    ? "Search period name or code..."
                    : "Search employee name or code..."
                }
              />
            </div>
          )}
        </div>
      </Card>

      {/* MONTHLY SUMMARY */}
      {view === "monthly" && (
        <div className="space-y-4">
          {monthlyQ.isLoading ? (
            <Card className="p-8 text-center text-xs text-muted-foreground">
              Loading monthly payroll summary...
            </Card>
          ) : monthlyQ.isError ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>
                  {getErrorMessage(
                    monthlyQ.error,
                    "Unable to load monthly summary.",
                  )}
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs shrink-0"
                onClick={() => void monthlyQ.refetch()}
              >
                Retry
              </Button>
            </div>
          ) : (monthlyQ.data?.summaries.length ?? 0) === 0 ? (
            <Card className="p-8 text-center text-xs text-muted-foreground">
              No finalized payroll periods match the selected filters.
            </Card>
          ) : (
            monthlyQ.data?.summaries.map((row) => (
              <Card key={row.currency} className="p-4 border-border space-y-3">
                <div className="flex items-center justify-between">
                  <Badge variant="outline">{row.currency}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {row.totalEmployees} employee(s) • {row.totalRecords} record(s) • LOP {row.totalLOPDays}d
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                  <div className="p-2.5 rounded border border-border bg-muted/20">
                    <span className="text-[10px] text-muted-foreground block">
                      Total Gross Earnings
                    </span>
                    <strong className="text-sm font-mono">
                      {formatMoneyString(row.totalGrossEarnings, row.currency)}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded border border-border bg-muted/20">
                    <span className="text-[10px] text-muted-foreground block">
                      Total Deductions
                    </span>
                    <strong className="text-sm font-mono text-rose-600">
                      {formatMoneyString(row.totalEmployeeDeductions, row.currency)}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded border border-emerald-500/30 bg-emerald-500/10">
                    <span className="text-[10px] text-muted-foreground block">
                      Total Net Salary
                    </span>
                    <strong className="text-sm font-mono text-emerald-700 dark:text-emerald-400">
                      {formatMoneyString(row.totalNetSalary, row.currency)}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded border border-border bg-muted/20">
                    <span className="text-[10px] text-muted-foreground block">
                      Employer Contrib.
                    </span>
                    <strong className="text-sm font-mono">
                      {formatMoneyString(row.totalEmployerContributions, row.currency)}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded border border-border bg-muted/20">
                    <span className="text-[10px] text-muted-foreground block">
                      Total Employer Cost
                    </span>
                    <strong className="text-sm font-mono text-indigo-600">
                      {formatMoneyString(row.totalEmployerCost, row.currency)}
                    </strong>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* EMPLOYEE REGISTER */}
      {view === "employee" &&
        (employeeQ.isError ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive flex items-center justify-between gap-2"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {getErrorMessage(
                employeeQ.error,
                "Unable to load employee-wise payroll report.",
              )}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void employeeQ.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : (
          <DataTable
            columns={empColumns}
            data={employeeQ.data?.data ?? []}
            isLoading={employeeQ.isLoading}
            isUpdating={employeeQ.isFetching && !employeeQ.isLoading}
            totalCount={employeeQ.data?.meta.total ?? 0}
            pageIndex={empPage - 1}
            pageSize={empLimit}
            onPageChange={(idx) => setEmpPage(idx + 1)}
            onPageSizeChange={(sz) => {
              setEmpLimit(sz);
              setEmpPage(1);
            }}
            getRowId={(r) => `${r.employeeId}-${r.currency}`}
            emptyMessage="No finalized employee payroll records match these filters."
          />
        ))}

      {/* DEPARTMENT */}
      {view === "department" &&
        (deptQ.isError ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive flex items-center justify-between gap-2"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {getErrorMessage(
                deptQ.error,
                "Unable to load department-wise payroll report.",
              )}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void deptQ.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : (
          <DataTable
            columns={deptColumns}
            data={deptQ.data ?? []}
            isLoading={deptQ.isLoading}
            isUpdating={deptQ.isFetching && !deptQ.isLoading}
            getRowId={(r) => `${r.departmentId ?? "unassigned"}-${r.currency}`}
            emptyMessage="No department payroll summary available."
          />
        ))}

      {/* BRANCH */}
      {view === "branch" &&
        (branchQ.isError ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive flex items-center justify-between gap-2"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {getErrorMessage(
                branchQ.error,
                "Unable to load branch-wise payroll report.",
              )}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void branchQ.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : (
          <DataTable
            columns={branchColumns}
            data={branchQ.data ?? []}
            isLoading={branchQ.isLoading}
            isUpdating={branchQ.isFetching && !branchQ.isLoading}
            getRowId={(r) => `${r.branchId ?? "unassigned"}-${r.currency}`}
            emptyMessage="No branch payroll summary available."
          />
        ))}

      {/* COMPONENT */}
      {view === "component" &&
        (componentQ.isError ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive flex items-center justify-between gap-2"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {getErrorMessage(
                componentQ.error,
                "Unable to load component payroll breakdown.",
              )}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void componentQ.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : (
          <DataTable
            columns={componentColumns}
            data={componentQ.data ?? []}
            isLoading={componentQ.isLoading}
            isUpdating={componentQ.isFetching && !componentQ.isLoading}
            getRowId={(r) => `${r.componentId}-${r.currency}`}
            emptyMessage="No component breakdown data available."
          />
        ))}

      {/* FINALIZED HISTORY */}
      {view === "history" &&
        (historyQ.isError ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive flex items-center justify-between gap-2"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {getErrorMessage(
                historyQ.error,
                "Unable to load finalized payroll history.",
              )}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void historyQ.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : (
          <DataTable
            columns={historyColumns}
            data={historyQ.data?.data ?? []}
            isLoading={historyQ.isLoading}
            isUpdating={historyQ.isFetching && !historyQ.isLoading}
            totalCount={historyQ.data?.meta.total ?? 0}
            pageIndex={historyPage - 1}
            pageSize={historyLimit}
            onPageChange={(idx) => setHistoryPage(idx + 1)}
            onPageSizeChange={(sz) => {
              setHistoryLimit(sz);
              setHistoryPage(1);
            }}
            getRowId={(r) => r.periodId}
            emptyMessage="No finalized payroll periods found in history."
          />
        ))}

      <FinalizedPeriodHistoryModal
        periodId={detailHistoryPeriodId}
        onClose={() => setDetailHistoryPeriodId(null)}
      />

      <HrEmployeePayrollHistoryModal
        isOpen={Boolean(selectedEmpHistoryTarget)}
        employeeId={selectedEmpHistoryTarget?.employeeId ?? null}
        employeeCode={selectedEmpHistoryTarget?.employeeCode}
        employeeName={selectedEmpHistoryTarget?.employeeName}
        canDownloadPayslip={canExportPayslips}
        onClose={() => setSelectedEmpHistoryTarget(null)}
      />
    </div>
  );
}
