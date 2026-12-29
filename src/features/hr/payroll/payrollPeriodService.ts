import type { QueryClient } from "@tanstack/react-query";
import { apiClient, apiDownloadBlob } from "@/lib/api/apiClient";
import { resolveOrgPaginationMeta } from "@/features/hr/shared/orgQueryParams";
import type { PaginatedResponse, PaginationMeta } from "../leaves/types";
import {
  ApprovePayrollPeriodSchema,
  CalculateEmployeePayrollSchema,
  CalculatePayrollConfigPreviewSchema,
  CalculatePayrollPreviewSchema,
  CreatePayrollPeriodSchema,
  normalizeAttendanceSummaryQueryParams,
  normalizePayrollFailuresQueryParams,
  normalizePayrollHistoryQueryParams,
  normalizePayrollPeriodsQueryParams,
  normalizePayrollReportsQueryParams,
  normalizePayrollReviewRecordsQueryParams,
  normalizePeriodPayslipsQueryParams,
  ProcessPayrollPeriodSchema,
  UpdateCalculationRulesPayloadSchema,
  UpdatePayrollPeriodSchema,
  UpdatePayrollPeriodStatusSchema,
  UpdatePayrollSettingsPayloadSchema,
} from "@/schemas/payrollPeriod.schema";
import type {
  ApprovePayrollPeriodInput,
  ApprovePayrollPeriodResponse,
  BranchWiseReportRow,
  CalculateEmployeePayrollInput,
  CalculatePayrollConfigPreviewInput,
  CalculatePayrollPreviewInput,
  CreatePayrollPeriodInput,
  DepartmentWiseReportRow,
  EmployeeWiseReportQueryParams,
  EmployeeWiseReportRow,
  ListPayrollHistoryQueryParams,
  ListPayrollPeriodsQueryParams,
  ListPayrollProcessingFailuresQueryParams,
  ListPayrollReviewRecordsQueryParams,
  ListPeriodPayslipsQueryParams,
  MonthlySummaryReportQueryParams,
  MonthlySummaryReportResponse,
  PayrollAttendanceSummaryQueryParams,
  PayrollCalculationPreviewResponse,
  PayrollCalculationRules,
  PayrollComponentReportQueryParams,
  PayrollComponentReportRow,
  PayrollConfigPreviewResult,
  PayrollHistoryDetails,
  PayrollHistoryListItem,
  PayrollPeriod,
  PayrollPeriodAttendanceSummaryResponse,
  PayrollPeriodProcessingStatusResponse,
  PayrollProcessingFailureItem,
  PayrollRecordCreateResponse,
  PayrollReviewRecordDetailResponse,
  PayrollReviewRecordListItem,
  PayrollReviewSummaryResponse,
  PayrollSettings,
  PayslipDetail,
  PayslipListItem,
  ProcessPayrollPeriodInput,
  UpdateCalculationRulesInput,
  UpdatePayrollPeriodInput,
  UpdatePayrollPeriodStatusInput,
  UpdatePayrollSettingsInput,
} from "./payrollPeriodTypes";

export const payrollPeriodKeys = {
  all: ["payroll-periods"] as const,
  lists: () => [...payrollPeriodKeys.all, "list"] as const,
  list: (params: ListPayrollPeriodsQueryParams = {}) =>
    [
      ...payrollPeriodKeys.lists(),
      normalizePayrollPeriodsQueryParams(params),
    ] as const,
  details: () => [...payrollPeriodKeys.all, "detail"] as const,
  detail: (periodId: string) =>
    [...payrollPeriodKeys.details(), periodId] as const,
  processingStatus: (periodId: string) =>
    [...payrollPeriodKeys.all, "processing-status", periodId] as const,
  failures: (
    periodId: string,
    params: ListPayrollProcessingFailuresQueryParams = {},
  ) =>
    [
      ...payrollPeriodKeys.all,
      "processing-failures",
      periodId,
      normalizePayrollFailuresQueryParams(params),
    ] as const,
  reviewSummary: (periodId: string) =>
    [...payrollPeriodKeys.all, "review-summary", periodId] as const,
  reviewRecords: (
    periodId: string,
    params: ListPayrollReviewRecordsQueryParams = {},
  ) =>
    [
      ...payrollPeriodKeys.all,
      "review-records",
      periodId,
      normalizePayrollReviewRecordsQueryParams(params),
    ] as const,
  reviewRecordDetail: (periodId: string, recordId: string) =>
    [...payrollPeriodKeys.all, "review-record-detail", periodId, recordId] as const,
  attendanceSummary: (
    periodId: string,
    params: PayrollAttendanceSummaryQueryParams = {},
  ) =>
    [
      ...payrollPeriodKeys.all,
      "attendance-summary",
      periodId,
      normalizeAttendanceSummaryQueryParams(params),
    ] as const,
  payslips: (periodId: string, params: ListPeriodPayslipsQueryParams = {}) =>
    [
      ...payrollPeriodKeys.all,
      "payslips",
      periodId,
      normalizePeriodPayslipsQueryParams(params),
    ] as const,
  configuration: ["payroll-configuration"] as const,
  settings: () => [...payrollPeriodKeys.configuration, "settings"] as const,
  calculationRules: () =>
    [...payrollPeriodKeys.configuration, "calculation-rules"] as const,
  reports: ["payroll-reports"] as const,
  monthlySummaryReport: (params: MonthlySummaryReportQueryParams = {}) =>
    [
      ...payrollPeriodKeys.reports,
      "monthly-summary",
      normalizePayrollReportsQueryParams(params),
    ] as const,
  departmentReport: (params: MonthlySummaryReportQueryParams = {}) =>
    [
      ...payrollPeriodKeys.reports,
      "department-wise",
      normalizePayrollReportsQueryParams(params),
    ] as const,
  branchReport: (params: MonthlySummaryReportQueryParams = {}) =>
    [
      ...payrollPeriodKeys.reports,
      "branch-wise",
      normalizePayrollReportsQueryParams(params),
    ] as const,
  employeeReport: (params: EmployeeWiseReportQueryParams = {}) =>
    [
      ...payrollPeriodKeys.reports,
      "employee-wise",
      normalizePayrollReportsQueryParams(params),
    ] as const,
  componentReport: (params: PayrollComponentReportQueryParams = {}) =>
    [
      ...payrollPeriodKeys.reports,
      "components",
      normalizePayrollReportsQueryParams(params),
    ] as const,
  historyList: (params: ListPayrollHistoryQueryParams = {}) =>
    [
      ...payrollPeriodKeys.reports,
      "history",
      normalizePayrollHistoryQueryParams(params),
    ] as const,
  historyDetail: (periodId: string) =>
    [...payrollPeriodKeys.reports, "history-detail", periodId] as const,
  payslipsAll: (periodId: string) =>
    [...payrollPeriodKeys.all, "payslips-all", periodId] as const,
  payslipDetail: (periodId: string, employeeId: string) =>
    [...payrollPeriodKeys.all, "payslip-detail", periodId, employeeId] as const,
  hrEmployeeHistory: (employeeId: string, params: Record<string, number> = {}) =>
    [...payrollPeriodKeys.reports, "employee-history", employeeId, params] as const,
};

export async function invalidatePayrollPeriodQueries(
  queryClient: QueryClient,
  periodId?: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: payrollPeriodKeys.lists() }),
    queryClient.invalidateQueries({ queryKey: payrollPeriodKeys.reports }),
    queryClient.invalidateQueries({ queryKey: ["hr-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["ess-payroll"] }),
    ...(periodId
      ? [
          queryClient.invalidateQueries({
            queryKey: payrollPeriodKeys.detail(periodId),
          }),
          queryClient.invalidateQueries({
            queryKey: payrollPeriodKeys.processingStatus(periodId),
          }),
          queryClient.invalidateQueries({
            queryKey: [...payrollPeriodKeys.all, "processing-failures", periodId],
          }),
          queryClient.invalidateQueries({
            queryKey: payrollPeriodKeys.reviewSummary(periodId),
          }),
          queryClient.invalidateQueries({
            queryKey: [...payrollPeriodKeys.all, "review-records", periodId],
          }),
          queryClient.invalidateQueries({
            queryKey: payrollPeriodKeys.payslipsAll(periodId),
          }),
          queryClient.invalidateQueries({
            queryKey: [...payrollPeriodKeys.all, "payslips", periodId],
          }),
        ]
      : []),
  ]);
}

export async function listPayrollPeriods(
  params?: ListPayrollPeriodsQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<PayrollPeriod>> {
  const normalized = normalizePayrollPeriodsQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: PayrollPeriod[];
    meta?: PaginationMeta;
  }>("/payroll/periods", {
    params: normalized,
    signal: options?.signal,
  });
  const data = res.data || [];
  return {
    data,
    meta: resolveOrgPaginationMeta(res.meta, data.length, normalized),
  };
}

export async function getPayrollPeriodById(
  periodId: string,
  options?: { signal?: AbortSignal },
): Promise<PayrollPeriod> {
  const res = await apiClient<{ success: boolean; data: PayrollPeriod }>(
    `/payroll/periods/${periodId}`,
    { signal: options?.signal },
  );
  return res.data;
}

export async function createPayrollPeriod(
  dto: CreatePayrollPeriodInput,
): Promise<PayrollPeriod> {
  const payload = CreatePayrollPeriodSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: PayrollPeriod }>(
    "/payroll/periods",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function updatePayrollPeriod(
  periodId: string,
  dto: UpdatePayrollPeriodInput,
): Promise<PayrollPeriod> {
  const payload = UpdatePayrollPeriodSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: PayrollPeriod }>(
    `/payroll/periods/${periodId}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function updatePayrollPeriodStatus(
  periodId: string,
  dto: UpdatePayrollPeriodStatusInput,
): Promise<PayrollPeriod> {
  const payload = UpdatePayrollPeriodStatusSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: PayrollPeriod }>(
    `/payroll/periods/${periodId}/status`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function processPayrollPeriod(
  periodId: string,
  dto: ProcessPayrollPeriodInput = {},
): Promise<PayrollPeriodProcessingStatusResponse> {
  const payload = ProcessPayrollPeriodSchema.parse(dto);
  const res = await apiClient<{
    success: boolean;
    data: PayrollPeriodProcessingStatusResponse;
  }>(`/payroll/periods/${periodId}/process`, {
    method: "POST",
    body: JSON.stringify(payload),
    timeoutMs: 180_000,
  });
  return res.data;
}

export async function getPayrollProcessingStatus(
  periodId: string,
  options?: { signal?: AbortSignal },
): Promise<PayrollPeriodProcessingStatusResponse> {
  const res = await apiClient<{
    success: boolean;
    data: PayrollPeriodProcessingStatusResponse;
  }>(`/payroll/periods/${periodId}/processing-status`, {
    signal: options?.signal,
  });
  return res.data;
}

export async function listPayrollProcessingFailures(
  periodId: string,
  params?: ListPayrollProcessingFailuresQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<PayrollProcessingFailureItem>> {
  const normalized = normalizePayrollFailuresQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: PayrollProcessingFailureItem[];
    meta?: PaginationMeta;
  }>(`/payroll/periods/${periodId}/processing-failures`, {
    params: normalized,
    signal: options?.signal,
  });
  const data = res.data || [];
  return {
    data,
    meta: resolveOrgPaginationMeta(res.meta, data.length, normalized),
  };
}

export async function getPayrollReviewSummary(
  periodId: string,
  options?: { signal?: AbortSignal },
): Promise<PayrollReviewSummaryResponse> {
  const res = await apiClient<{
    success: boolean;
    data: PayrollReviewSummaryResponse;
  }>(`/payroll/periods/${periodId}/review-summary`, {
    signal: options?.signal,
  });
  return res.data;
}

export async function listPayrollReviewRecords(
  periodId: string,
  params?: ListPayrollReviewRecordsQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<PayrollReviewRecordListItem>> {
  const normalized = normalizePayrollReviewRecordsQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: PayrollReviewRecordListItem[];
    meta?: PaginationMeta;
  }>(`/payroll/periods/${periodId}/records`, {
    params: normalized,
    signal: options?.signal,
  });
  const data = res.data || [];
  return {
    data,
    meta: resolveOrgPaginationMeta(res.meta, data.length, normalized),
  };
}

export async function getPayrollReviewRecordDetail(
  periodId: string,
  recordId: string,
  options?: { signal?: AbortSignal },
): Promise<PayrollReviewRecordDetailResponse> {
  const res = await apiClient<{
    success: boolean;
    data: PayrollReviewRecordDetailResponse;
  }>(`/payroll/periods/${periodId}/records/${recordId}`, {
    signal: options?.signal,
  });
  return res.data;
}

export async function approvePayrollPeriod(
  periodId: string,
  dto: ApprovePayrollPeriodInput = {},
): Promise<ApprovePayrollPeriodResponse> {
  const payload = ApprovePayrollPeriodSchema.parse(dto);
  const res = await apiClient<{
    success: boolean;
    data: ApprovePayrollPeriodResponse;
  }>(`/payroll/periods/${periodId}/approve`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.data;
}

// ── Payroll Settings & Calculation Rules ────────────────────────────────────

export async function getPayrollSettings(options?: {
  signal?: AbortSignal;
}): Promise<PayrollSettings> {
  const res = await apiClient<{ success: boolean; data: PayrollSettings }>(
    "/payroll/configuration/settings",
    { signal: options?.signal },
  );
  return res.data;
}

export async function updatePayrollSettings(
  dto: UpdatePayrollSettingsInput,
): Promise<PayrollSettings> {
  const payload = UpdatePayrollSettingsPayloadSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: PayrollSettings }>(
    "/payroll/configuration/settings",
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function getPayrollCalculationRules(options?: {
  signal?: AbortSignal;
}): Promise<PayrollCalculationRules> {
  const res = await apiClient<{
    success: boolean;
    data: PayrollCalculationRules;
  }>("/payroll/configuration/calculation-rules", {
    signal: options?.signal,
  });
  return res.data;
}

export async function updatePayrollCalculationRules(
  dto: UpdateCalculationRulesInput,
): Promise<PayrollCalculationRules> {
  const payload = UpdateCalculationRulesPayloadSchema.parse(dto);
  const res = await apiClient<{
    success: boolean;
    data: PayrollCalculationRules;
  }>("/payroll/configuration/calculation-rules", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function calculatePayrollConfigPreview(
  dto: CalculatePayrollConfigPreviewInput,
  options?: { signal?: AbortSignal },
): Promise<PayrollConfigPreviewResult> {
  const payload = CalculatePayrollConfigPreviewSchema.parse(dto);
  const res = await apiClient<{
    success: boolean;
    data: PayrollConfigPreviewResult;
  }>("/payroll/configuration/calculate-preview", {
    method: "POST",
    body: JSON.stringify(payload),
    signal: options?.signal,
  });
  return res.data;
}

export async function getPeriodAttendanceSummary(
  periodId: string,
  params?: PayrollAttendanceSummaryQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PayrollPeriodAttendanceSummaryResponse> {
  const normalized = normalizeAttendanceSummaryQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: PayrollPeriodAttendanceSummaryResponse;
  }>(`/payroll/periods/${periodId}/attendance-summary`, {
    params: normalized,
    signal: options?.signal,
  });
  return res.data;
}

// ── Individual Employee Payroll Preview & Calculation ───────────────────────

export async function previewEmployeePayroll(
  dto: CalculatePayrollPreviewInput,
  options?: { signal?: AbortSignal },
): Promise<PayrollCalculationPreviewResponse> {
  const payload = CalculatePayrollPreviewSchema.parse(dto);
  const res = await apiClient<{
    success: boolean;
    data: PayrollCalculationPreviewResponse;
  }>("/payroll/calculations/preview", {
    method: "POST",
    body: JSON.stringify(payload),
    signal: options?.signal,
  });
  return res.data;
}

export async function calculateEmployeePayroll(
  dto: CalculateEmployeePayrollInput,
): Promise<PayrollRecordCreateResponse> {
  const payload = CalculateEmployeePayrollSchema.parse(dto);
  const res = await apiClient<{
    success: boolean;
    data: PayrollRecordCreateResponse;
  }>("/payroll/calculations/employee", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.data;
}

// ── HR Payslip Management ───────────────────────────────────────────────────

export async function listPeriodPayslips(
  periodId: string,
  params?: ListPeriodPayslipsQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<PayslipListItem>> {
  const normalized = normalizePeriodPayslipsQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: PayslipListItem[];
    meta?: PaginationMeta;
  }>(`/payroll/periods/${periodId}/payslips`, {
    params: normalized,
    signal: options?.signal,
  });
  const data = res.data || [];
  return {
    data,
    meta: resolveOrgPaginationMeta(res.meta, data.length, normalized),
  };
}

export async function listAllPeriodPayslips(
  periodId: string,
  options?: { signal?: AbortSignal; search?: string },
): Promise<PayslipListItem[]> {
  const allItems: PayslipListItem[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const res = await listPeriodPayslips(
      periodId,
      {
        page,
        limit: 100,
        ...(options?.search ? { search: options.search } : {}),
      },
      { signal: options?.signal },
    );
    allItems.push(...res.data);
    totalPages = res.meta.totalPages || 1;
    if (!res.meta.hasNextPage) break;
    page += 1;
  } while (page <= totalPages && page <= 50);
  return allItems;
}

export async function getHrEmployeePayslip(
  periodId: string,
  employeeId: string,
  options?: { signal?: AbortSignal },
): Promise<PayslipDetail> {
  const res = await apiClient<{ success: boolean; data: PayslipDetail }>(
    `/payroll/periods/${periodId}/payslips/${employeeId}`,
    { signal: options?.signal },
  );
  return res.data;
}

export async function generateEmployeePayslip(
  periodId: string,
  employeeId: string,
): Promise<PayslipDetail> {
  const res = await apiClient<{ success: boolean; data: PayslipDetail }>(
    `/payroll/periods/${periodId}/payslips/${employeeId}/generate`,
    {
      method: "POST",
    },
  );
  return res.data;
}

export async function downloadHrPayslipPdf(
  periodId: string,
  employeeId: string,
  options?: { signal?: AbortSignal },
): Promise<{ blob: Blob; fileName: string; contentType: string }> {
  const res = await apiDownloadBlob(
    `/payroll/periods/${periodId}/payslips/${employeeId}/download`,
    { signal: options?.signal },
  );
  if (!res.blob || res.blob.size <= 0) {
    throw new Error("Downloaded payslip PDF is empty.");
  }
  return {
    blob: res.blob,
    fileName: res.fileName || `payslip-${periodId}-${employeeId}.pdf`,
    contentType: res.contentType,
  };
}

// ── Payroll Reports & Finalized History ─────────────────────────────────────

export async function getMonthlySummaryReport(
  params?: MonthlySummaryReportQueryParams,
  options?: { signal?: AbortSignal },
): Promise<MonthlySummaryReportResponse> {
  const normalized = normalizePayrollReportsQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: MonthlySummaryReportResponse;
  }>("/payroll/reports/monthly-summary", {
    params: normalized,
    signal: options?.signal,
  });
  return res.data;
}

export async function exportMonthlySummaryCsv(
  params?: MonthlySummaryReportQueryParams,
): Promise<{ blob: Blob; fileName: string }> {
  const normalized = normalizePayrollReportsQueryParams(params);
  const res = await apiDownloadBlob("/payroll/reports/monthly-summary/export", {
    params: normalized,
  });
  return {
    blob: res.blob,
    fileName: res.fileName || "payroll-monthly-summary.csv",
  };
}

export async function getDepartmentWiseReport(
  params?: MonthlySummaryReportQueryParams,
  options?: { signal?: AbortSignal },
): Promise<DepartmentWiseReportRow[]> {
  const normalized = normalizePayrollReportsQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: DepartmentWiseReportRow[];
  }>("/payroll/reports/department-wise", {
    params: normalized,
    signal: options?.signal,
  });
  return res.data || [];
}

export async function getBranchWiseReport(
  params?: MonthlySummaryReportQueryParams,
  options?: { signal?: AbortSignal },
): Promise<BranchWiseReportRow[]> {
  const normalized = normalizePayrollReportsQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: BranchWiseReportRow[];
  }>("/payroll/reports/branch-wise", {
    params: normalized,
    signal: options?.signal,
  });
  return res.data || [];
}

export async function getEmployeeWiseReport(
  params?: EmployeeWiseReportQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<EmployeeWiseReportRow>> {
  const normalized = normalizePayrollReportsQueryParams({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    ...params,
  });
  const res = await apiClient<{
    success: boolean;
    data: EmployeeWiseReportRow[];
    meta?: PaginationMeta;
  }>("/payroll/reports/employee-wise", {
    params: normalized,
    signal: options?.signal,
  });
  const data = res.data || [];
  return {
    data,
    meta: resolveOrgPaginationMeta(res.meta, data.length, {
      page: normalized.page ?? 1,
      limit: normalized.limit ?? 20,
    }),
  };
}

export async function exportEmployeeWiseCsv(
  params?: Omit<EmployeeWiseReportQueryParams, "page" | "limit">,
): Promise<{ blob: Blob; fileName: string }> {
  const normalized = normalizePayrollReportsQueryParams(params);
  const res = await apiDownloadBlob("/payroll/reports/employee-wise/export", {
    params: normalized,
  });
  return {
    blob: res.blob,
    fileName: res.fileName || "payroll-employee-wise.csv",
  };
}

export async function getComponentReport(
  params?: PayrollComponentReportQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PayrollComponentReportRow[]> {
  const normalized = normalizePayrollReportsQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: PayrollComponentReportRow[];
  }>("/payroll/reports/components", {
    params: normalized,
    signal: options?.signal,
  });
  return res.data || [];
}

export async function listPayrollHistory(
  params?: ListPayrollHistoryQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<PayrollHistoryListItem>> {
  const normalized = normalizePayrollHistoryQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: PayrollHistoryListItem[];
    meta?: PaginationMeta;
  }>("/payroll/history", {
    params: normalized,
    signal: options?.signal,
  });
  const data = res.data || [];
  return {
    data,
    meta: resolveOrgPaginationMeta(res.meta, data.length, normalized),
  };
}

export async function getPayrollHistoryDetail(
  periodId: string,
  options?: { signal?: AbortSignal },
): Promise<PayrollHistoryDetails> {
  const res = await apiClient<{ success: boolean; data: PayrollHistoryDetails }>(
    `/payroll/history/${periodId}`,
    { signal: options?.signal },
  );
  return res.data;
}
