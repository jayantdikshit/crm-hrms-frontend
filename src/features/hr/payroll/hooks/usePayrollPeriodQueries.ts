import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ORG_LIST_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import {
  getBranchWiseReport,
  getComponentReport,
  getDepartmentWiseReport,
  getHrEmployeePayslip,
  getMonthlySummaryReport,
  getPayrollCalculationRules,
  getPayrollHistoryDetail,
  getPayrollPeriodById,
  getPayrollProcessingStatus,
  getPayrollReviewRecordDetail,
  getPayrollReviewSummary,
  getPayrollSettings,
  getPeriodAttendanceSummary,
  getEmployeeWiseReport,
  listAllPeriodPayslips,
  listPayrollHistory,
  listPayrollPeriods,
  listPayrollProcessingFailures,
  listPayrollReviewRecords,
  listPeriodPayslips,
  payrollPeriodKeys,
} from "@/features/hr/payroll/payrollPeriodService";
import {
  getMyPayrollHistory,
  normalizeEssPayrollHistoryParams,
} from "@/features/hr/payroll/essPayrollService";
import type { ListEssPayrollHistoryQueryParams } from "@/features/hr/payroll/essPayrollTypes";
import type {
  EmployeeWiseReportQueryParams,
  ListPayrollHistoryQueryParams,
  ListPayrollPeriodsQueryParams,
  ListPayrollProcessingFailuresQueryParams,
  ListPayrollReviewRecordsQueryParams,
  ListPeriodPayslipsQueryParams,
  MonthlySummaryReportQueryParams,
  PayrollAttendanceSummaryQueryParams,
  PayrollComponentReportQueryParams,
  PayrollPeriodProcessingStatusResponse,
  PayrollProcessingStatus,
} from "@/features/hr/payroll/payrollPeriodTypes";

export const PAYROLL_PROCESSING_POLL_INTERVAL_MS = 3000;

export function shouldPollPayrollProcessingStatus(
  isOpen: boolean,
  statusData?: Pick<
    PayrollPeriodProcessingStatusResponse,
    "processingStatus"
  > | null,
  fallbackPeriodProcessingStatus?: PayrollProcessingStatus | null,
  isProcessMutationPending = false,
): boolean {
  if (!isOpen) return false;
  if (isProcessMutationPending) return true;
  const activeStatus =
    statusData?.processingStatus ?? fallbackPeriodProcessingStatus ?? null;
  return activeStatus === "PROCESSING";
}

export function usePayrollPeriodsQuery(
  params: ListPayrollPeriodsQueryParams,
  enabled = true,
) {
  return useQuery({
    queryKey: payrollPeriodKeys.list(params),
    queryFn: ({ signal }) => listPayrollPeriods(params, { signal }),
    enabled,
    staleTime: ORG_LIST_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  });
}

export function usePayrollPeriodDetailQuery(
  periodId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: payrollPeriodKeys.detail(periodId),
    queryFn: ({ signal }) => getPayrollPeriodById(periodId, { signal }),
    enabled: Boolean(periodId) && enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}

export function usePayrollProcessingStatusQuery(
  periodId: string,
  enabled = true,
  options?: {
    isOpen?: boolean;
    fallbackProcessingStatus?: PayrollProcessingStatus | null;
    isProcessMutationPending?: boolean;
  },
) {
  const isOpen = options?.isOpen ?? enabled;
  return useQuery({
    queryKey: payrollPeriodKeys.processingStatus(periodId),
    queryFn: ({ signal }) => getPayrollProcessingStatus(periodId, { signal }),
    enabled: Boolean(periodId) && enabled,
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchInterval: (query) =>
      shouldPollPayrollProcessingStatus(
        isOpen,
        query.state.data,
        options?.fallbackProcessingStatus,
        options?.isProcessMutationPending,
      )
        ? PAYROLL_PROCESSING_POLL_INTERVAL_MS
        : false,
  });
}

export function usePayrollProcessingFailuresQuery(
  periodId: string,
  params: ListPayrollProcessingFailuresQueryParams,
  enabled = true,
) {
  return useQuery({
    queryKey: payrollPeriodKeys.failures(periodId, params),
    queryFn: ({ signal }) =>
      listPayrollProcessingFailures(periodId, params, { signal }),
    enabled: Boolean(periodId) && enabled,
    staleTime: 15_000,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  });
}

export function usePayrollReviewSummaryQuery(
  periodId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: payrollPeriodKeys.reviewSummary(periodId),
    queryFn: ({ signal }) => getPayrollReviewSummary(periodId, { signal }),
    enabled: Boolean(periodId) && enabled,
    staleTime: 15_000,
    refetchOnWindowFocus: false,
  });
}

export function usePayrollReviewRecordsQuery(
  periodId: string,
  params: ListPayrollReviewRecordsQueryParams,
  enabled = true,
) {
  return useQuery({
    queryKey: payrollPeriodKeys.reviewRecords(periodId, params),
    queryFn: ({ signal }) =>
      listPayrollReviewRecords(periodId, params, { signal }),
    enabled: Boolean(periodId) && enabled,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  });
}

export function usePayrollReviewRecordDetailQuery(
  periodId: string,
  recordId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: payrollPeriodKeys.reviewRecordDetail(periodId, recordId),
    queryFn: ({ signal }) =>
      getPayrollReviewRecordDetail(periodId, recordId, { signal }),
    enabled: Boolean(periodId) && Boolean(recordId) && enabled,
    staleTime: ORG_LIST_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
}

export function usePayrollSettingsQuery(enabled = true) {
  return useQuery({
    queryKey: payrollPeriodKeys.settings(),
    queryFn: ({ signal }) => getPayrollSettings({ signal }),
    enabled,
    staleTime: ORG_LIST_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
}

export function usePayrollCalculationRulesQuery(enabled = true) {
  return useQuery({
    queryKey: payrollPeriodKeys.calculationRules(),
    queryFn: ({ signal }) => getPayrollCalculationRules({ signal }),
    enabled,
    staleTime: ORG_LIST_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
}

export function usePeriodAttendanceSummaryQuery(
  periodId: string,
  params: PayrollAttendanceSummaryQueryParams,
  enabled = true,
) {
  return useQuery({
    queryKey: payrollPeriodKeys.attendanceSummary(periodId, params),
    queryFn: ({ signal }) =>
      getPeriodAttendanceSummary(periodId, params, { signal }),
    enabled: Boolean(periodId) && enabled,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
    refetchOnWindowFocus: false,
  });
}

export function usePeriodPayslipsQuery(
  periodId: string,
  params: ListPeriodPayslipsQueryParams,
  enabled = true,
) {
  return useQuery({
    queryKey: payrollPeriodKeys.payslips(periodId, params),
    queryFn: ({ signal }) => listPeriodPayslips(periodId, params, { signal }),
    enabled: Boolean(periodId) && enabled,
    staleTime: 15_000,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  });
}

export function useMonthlySummaryReportQuery(
  params: MonthlySummaryReportQueryParams,
  enabled = true,
) {
  return useQuery({
    queryKey: payrollPeriodKeys.monthlySummaryReport(params),
    queryFn: ({ signal }) => getMonthlySummaryReport(params, { signal }),
    enabled,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });
}

export function useDepartmentWiseReportQuery(
  params: MonthlySummaryReportQueryParams,
  enabled = true,
) {
  return useQuery({
    queryKey: payrollPeriodKeys.departmentReport(params),
    queryFn: ({ signal }) => getDepartmentWiseReport(params, { signal }),
    enabled,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });
}

export function useBranchWiseReportQuery(
  params: MonthlySummaryReportQueryParams,
  enabled = true,
) {
  return useQuery({
    queryKey: payrollPeriodKeys.branchReport(params),
    queryFn: ({ signal }) => getBranchWiseReport(params, { signal }),
    enabled,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });
}

export function useEmployeeWiseReportQuery(
  params: EmployeeWiseReportQueryParams,
  enabled = true,
) {
  return useQuery({
    queryKey: payrollPeriodKeys.employeeReport(params),
    queryFn: ({ signal }) => getEmployeeWiseReport(params, { signal }),
    enabled,
    staleTime: ORG_LIST_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  });
}

export function useComponentReportQuery(
  params: PayrollComponentReportQueryParams,
  enabled = true,
) {
  return useQuery({
    queryKey: payrollPeriodKeys.componentReport(params),
    queryFn: ({ signal }) => getComponentReport(params, { signal }),
    enabled,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });
}

export function usePayrollHistoryQuery(
  params: ListPayrollHistoryQueryParams,
  enabled = true,
) {
  return useQuery({
    queryKey: payrollPeriodKeys.historyList(params),
    queryFn: ({ signal }) => listPayrollHistory(params, { signal }),
    enabled,
    staleTime: ORG_LIST_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  });
}

export function usePayrollHistoryDetailQuery(
  periodId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: payrollPeriodKeys.historyDetail(periodId),
    queryFn: ({ signal }) => getPayrollHistoryDetail(periodId, { signal }),
    enabled: Boolean(periodId) && enabled,
    staleTime: ORG_LIST_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
}

export function useAllPeriodPayslipsQuery(
  periodId: string,
  search?: string,
  enabled = true,
) {
  return useQuery({
    queryKey: [...payrollPeriodKeys.payslipsAll(periodId), search ?? ""],
    queryFn: ({ signal }) =>
      listAllPeriodPayslips(periodId, { signal, search }),
    enabled: Boolean(periodId) && enabled,
    staleTime: 15_000,
    refetchOnWindowFocus: false,
  });
}

export function useHrEmployeePayslipQuery(
  periodId: string,
  employeeId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: payrollPeriodKeys.payslipDetail(periodId, employeeId),
    queryFn: ({ signal }) =>
      getHrEmployeePayslip(periodId, employeeId, { signal }),
    enabled: Boolean(periodId) && Boolean(employeeId) && enabled,
    staleTime: 30_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function useHrEmployeePayrollHistoryQuery(
  employeeId: string,
  params: ListEssPayrollHistoryQueryParams,
  enabled = true,
) {
  const normalized = normalizeEssPayrollHistoryParams(params);
  return useQuery({
    queryKey: payrollPeriodKeys.hrEmployeeHistory(employeeId, normalized),
    queryFn: ({ signal }) =>
      getMyPayrollHistory(employeeId, normalized, { signal }),
    enabled: Boolean(employeeId) && enabled,
    staleTime: ORG_LIST_STALE_TIME_MS,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  });
}
