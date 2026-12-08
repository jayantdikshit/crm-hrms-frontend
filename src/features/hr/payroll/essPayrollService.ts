import { apiClient, apiDownloadBlob } from "@/lib/api/apiClient";
import type {
  EssPayrollHistoryDetails,
  EssPayrollHistoryItem,
  EssPayrollPaginationMeta,
  EssPayslipMetadata,
  ListEssPayrollHistoryQueryParams,
  PaginatedEssPayrollHistoryResponse,
} from "./essPayrollTypes";

const DEFAULT_META: EssPayrollPaginationMeta = {
  total: 0,
  page: 1,
  limit: 20,
  totalPages: 0,
};

export function normalizeEssPayrollHistoryParams(
  params?: ListEssPayrollHistoryQueryParams,
): Record<string, number> {
  const out: Record<string, number> = {};
  if (!params) return out;
  if (params.page && params.page >= 1) out.page = Math.trunc(params.page);
  if (params.limit && params.limit >= 1) out.limit = Math.trunc(params.limit);
  if (params.year && params.year >= 2000) out.year = Math.trunc(params.year);
  if (params.month && params.month >= 1 && params.month <= 12) {
    out.month = Math.trunc(params.month);
  }
  return out;
}

export const essPayrollKeys = {
  all: ["ess-payroll"] as const,
  historyList: (
    userId: string | null | undefined,
    employeeId: string | null | undefined,
    params: ListEssPayrollHistoryQueryParams = {},
  ) =>
    [
      "ess-payroll",
      "history",
      userId ?? null,
      employeeId ?? null,
      normalizeEssPayrollHistoryParams(params),
    ] as const,
  historyDetail: (
    userId: string | null | undefined,
    employeeId: string | null | undefined,
    periodId: string,
  ) =>
    [
      "ess-payroll",
      "history-detail",
      userId ?? null,
      employeeId ?? null,
      periodId,
    ] as const,
  payslipDetail: (
    userId: string | null | undefined,
    employeeId: string | null | undefined,
    periodId: string,
  ) =>
    [
      "ess-payroll",
      "payslip",
      userId ?? null,
      employeeId ?? null,
      periodId,
    ] as const,
};

export async function getMyPayrollHistory(
  employeeId: string,
  params?: ListEssPayrollHistoryQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedEssPayrollHistoryResponse> {
  const normalized = normalizeEssPayrollHistoryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: EssPayrollHistoryItem[];
    meta?: EssPayrollPaginationMeta;
  }>(`/payroll/history/employees/${employeeId}`, {
    params: normalized,
    signal: options?.signal,
  });
  const data = res.data || [];
  return {
    data,
    meta: res.meta ?? {
      ...DEFAULT_META,
      total: data.length,
      page: normalized.page || 1,
      limit: normalized.limit || 20,
      totalPages: data.length > 0 ? 1 : 0,
    },
  };
}

export async function getMyPayrollPeriodDetails(
  employeeId: string,
  periodId: string,
  options?: { signal?: AbortSignal },
): Promise<EssPayrollHistoryDetails> {
  const res = await apiClient<{
    success: boolean;
    data: EssPayrollHistoryDetails;
  }>(`/payroll/history/employees/${employeeId}/${periodId}`, {
    signal: options?.signal,
  });
  return res.data;
}

export async function getMyPayslip(
  periodId: string,
  employeeId: string,
  options?: { signal?: AbortSignal },
): Promise<EssPayslipMetadata> {
  const res = await apiClient<{
    success: boolean;
    data: EssPayslipMetadata;
  }>(`/payroll/periods/${periodId}/payslips/${employeeId}`, {
    signal: options?.signal,
  });
  return res.data;
}

/**
 * Downloads the employee's PDF payslip directly from the backend stream without
 * persisting blobs or object URLs in React Query or web storage.
 */
export async function downloadMyPayslipPdf(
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
    fileName: res.fileName || `payslip-${periodId}.pdf`,
    contentType: res.contentType,
  };
}
