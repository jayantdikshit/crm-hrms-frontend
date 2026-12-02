import { apiClient } from "@/lib/api/apiClient";
import type {
  ApproveDealInput,
  CloseDealInput,
  CreateDealInput,
  Deal,
  DealForecastResponse,
  DealRelatedSummary,
  DealStage,
  ListDealsParams,
  PaginatedMeta,
  PipelineColumn,
  ReopenDealInput,
  UpdateDealInput,
} from "./types";
import type {
  AssignableOwner,
  AuditHistoryEntry,
  CrmActivity,
  LogActivityInput,
} from "../companies/types";

interface ApiEnvelope<T> {
  success?: boolean;
  data?: T;
  meta?: PaginatedMeta;
  message?: string;
}

function normalizeDeal(raw: Deal): Deal {
  return {
    ...raw,
    id: raw.id || raw._id || "",
    amount: Number(raw.amount ?? raw.value ?? 0),
    value: Number(raw.amount ?? raw.value ?? 0),
  };
}

function unwrapData<T>(res: ApiEnvelope<T> | T): T {
  if (res && typeof res === "object" && "data" in res && (res as ApiEnvelope<T>).data !== undefined) {
    return (res as ApiEnvelope<T>).data as T;
  }
  return res as T;
}

function toQueryRecord(
  params?: object
): Record<string, string | number | boolean | undefined> | undefined {
  if (!params) return undefined;
  const out: Record<string, string | number | boolean | undefined> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      out[k] = v as string | number | boolean;
    }
  }
  return out;
}

const DEFAULT_META: PaginatedMeta = {
  total: 0,
  page: 1,
  limit: 20,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

export async function getDeals(params?: ListDealsParams): Promise<Deal[]> {
  const res = await apiClient<ApiEnvelope<Deal[]> | Deal[]>("/deals", {
    params: toQueryRecord(params),
  });
  const list = Array.isArray(res) ? res : res?.data || [];
  return list.map(normalizeDeal);
}

export async function getDealsPaginated(
  params?: ListDealsParams
): Promise<{ data: Deal[]; meta: PaginatedMeta }> {
  const res = await apiClient<ApiEnvelope<Deal[]> | Deal[]>("/deals", {
    params: toQueryRecord(params),
  });
  if (Array.isArray(res)) {
    return {
      data: res.map(normalizeDeal),
      meta: { ...DEFAULT_META, total: res.length },
    };
  }
  const rows = (res?.data || []).map(normalizeDeal);
  return {
    data: rows,
    meta: res?.meta || { ...DEFAULT_META, total: rows.length },
  };
}

export async function getDealPipeline(pipeline = "STANDARD"): Promise<PipelineColumn[]> {
  const res = await apiClient<ApiEnvelope<PipelineColumn[]> | PipelineColumn[]>(
    "/deals/pipeline",
    { params: { pipeline } }
  );
  const cols = unwrapData(res) || [];
  return cols.map((c) => ({
    ...c,
    deals: (c.deals || []).map(normalizeDeal),
  }));
}

export async function getDealForecast(params?: {
  currency?: string;
  startDate?: string;
  endDate?: string;
}): Promise<DealForecastResponse> {
  const res = await apiClient<ApiEnvelope<DealForecastResponse> | DealForecastResponse>(
    "/deals/forecast",
    { params: toQueryRecord(params) }
  );
  return unwrapData(res);
}

export async function getDealAssignableOwners(): Promise<AssignableOwner[]> {
  try {
    const res = await apiClient<ApiEnvelope<AssignableOwner[]> | AssignableOwner[]>(
      "/deals/assignable-owners"
    );
    return unwrapData(res) || [];
  } catch {
    return [];
  }
}

export async function getDealById(id: string): Promise<Deal> {
  const res = await apiClient<ApiEnvelope<Deal> | Deal>(`/deals/${id}`);
  return normalizeDeal(unwrapData(res));
}

export async function createDeal(input: CreateDealInput): Promise<Deal> {
  const res = await apiClient<ApiEnvelope<Deal> | Deal>("/deals", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return normalizeDeal(unwrapData(res));
}

export async function updateDeal(id: string, input: UpdateDealInput): Promise<Deal> {
  const res = await apiClient<ApiEnvelope<Deal> | Deal>(`/deals/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return normalizeDeal(unwrapData(res));
}

export async function deleteDeal(id: string): Promise<void> {
  await apiClient(`/deals/${id}`, {
    method: "DELETE",
  });
}

export async function updateDealStage(
  id: string,
  stage: DealStage,
  probability?: number
): Promise<Deal> {
  const res = await apiClient<ApiEnvelope<Deal> | Deal>(`/deals/${id}/stage`, {
    method: "PATCH",
    body: JSON.stringify({
      stage,
      ...(probability !== undefined ? { probability } : {}),
    }),
  });
  return normalizeDeal(unwrapData(res));
}

export async function closeDeal(id: string, input: CloseDealInput): Promise<Deal> {
  const res = await apiClient<ApiEnvelope<Deal> | Deal>(`/deals/${id}/close`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return normalizeDeal(unwrapData(res));
}

export async function reopenDeal(id: string, input: ReopenDealInput): Promise<Deal> {
  const res = await apiClient<ApiEnvelope<Deal> | Deal>(`/deals/${id}/reopen`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return normalizeDeal(unwrapData(res));
}

export async function assignDealOwner(
  id: string,
  ownerId: string,
  reason?: string
): Promise<Deal> {
  const res = await apiClient<ApiEnvelope<Deal> | Deal>(`/deals/${id}/owner`, {
    method: "PATCH",
    body: JSON.stringify({
      ownerId,
      ...(reason?.trim() ? { reason: reason.trim() } : {}),
    }),
  });
  return normalizeDeal(unwrapData(res));
}

export async function bulkAssignDeals(
  dealIds: string[],
  ownerId: string
): Promise<{ assignedCount: number }> {
  const res = await apiClient<
    ApiEnvelope<{ assignedCount: number }> | { assignedCount: number }
  >("/deals/bulk-assign", {
    method: "POST",
    body: JSON.stringify({ dealIds, ownerId }),
  });
  return unwrapData(res);
}

export async function approveDeal(id: string, input: ApproveDealInput): Promise<Deal> {
  const res = await apiClient<ApiEnvelope<Deal> | Deal>(`/deals/${id}/approve`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return normalizeDeal(unwrapData(res));
}

export async function getDealRelatedSummary(id: string): Promise<DealRelatedSummary> {
  const res = await apiClient<ApiEnvelope<DealRelatedSummary> | DealRelatedSummary>(
    `/deals/${id}/related`
  );
  return unwrapData(res);
}

export async function getDealAuditHistory(id: string): Promise<AuditHistoryEntry[]> {
  const res = await apiClient<ApiEnvelope<AuditHistoryEntry[]> | AuditHistoryEntry[]>(
    `/deals/${id}/audit-history`
  );
  return unwrapData(res) || [];
}

export async function getDealActivities(id: string): Promise<CrmActivity[]> {
  const res = await apiClient<ApiEnvelope<CrmActivity[]> | CrmActivity[]>(
    `/deals/${id}/activities`
  );
  return unwrapData(res) || [];
}

export async function logDealActivity(
  id: string,
  payload: LogActivityInput
): Promise<CrmActivity> {
  const res = await apiClient<ApiEnvelope<CrmActivity> | CrmActivity>(
    `/deals/${id}/activities`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  return unwrapData(res);
}

export async function deleteDealActivity(dealId: string, activityId: string): Promise<void> {
  await apiClient(`/deals/${dealId}/activities/${activityId}`, {
    method: "DELETE",
  });
}

export async function addDealNote(id: string, content: string): Promise<Deal> {
  const res = await apiClient<ApiEnvelope<Deal> | Deal>(`/deals/${id}/notes`, {
    method: "POST",
    body: JSON.stringify({ content }),
  });
  return normalizeDeal(unwrapData(res));
}

export async function deleteDealNote(dealId: string, noteId: string): Promise<Deal> {
  const res = await apiClient<ApiEnvelope<Deal> | Deal>(
    `/deals/${dealId}/notes/${noteId}`,
    { method: "DELETE" }
  );
  return normalizeDeal(unwrapData(res));
}

export async function uploadDealDocument(
  dealId: string,
  file: File,
  fileName?: string
): Promise<Deal> {
  const formData = new FormData();
  formData.append("file", file);
  if (fileName && fileName.trim()) {
    formData.append("fileName", fileName.trim());
  }
  const res = await apiClient<ApiEnvelope<Deal> | Deal>(
    `/deals/${dealId}/documents`,
    {
      method: "POST",
      body: formData,
    }
  );
  return normalizeDeal(unwrapData(res));
}

export async function getDealDocumentDownloadUrl(
  dealId: string,
  docId: string
): Promise<string> {
  const res = await apiClient<ApiEnvelope<{ url: string }> | { url: string }>(
    `/deals/${dealId}/documents/${docId}/download`
  );
  return unwrapData(res).url;
}

export async function deleteDealDocument(dealId: string, docId: string): Promise<void> {
  await apiClient(`/deals/${dealId}/documents/${docId}`, {
    method: "DELETE",
  });
}

export async function exportDealsCsv(params?: ListDealsParams): Promise<void> {
  const qs = new URLSearchParams();
  const rec = toQueryRecord(params);
  if (rec) {
    for (const [k, v] of Object.entries(rec)) {
      if (v !== undefined) qs.set(k, String(v));
    }
  }
  const tenantId = process.env.NEXT_PUBLIC_TENANT_ID || "demo";
  const url = `/api/deals/export/csv${qs.toString() ? `?${qs.toString()}` : ""}`;
  const response = await fetch(url, {
    method: "GET",
    headers: { "X-Tenant-Id": tenantId },
    credentials: "include",
  });
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(errText || `Failed to export deals CSV (${response.status})`);
  }
  const blob = await response.blob();
  const downloadUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = downloadUrl;
  a.download = `deals-export-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(downloadUrl);
}
