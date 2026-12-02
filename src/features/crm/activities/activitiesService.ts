import { apiClient } from "@/lib/api/apiClient";
import type {
  ActivityEntityType,
  ActivitySummary,
  CrmActivityItem,
  ListActivitiesParams,
  LogActivityPayload,
  MeetingConflictResult,
  RecordOutcomePayload,
  RecordOutcomeResponse,
  UpdateActivityPayload,
} from "./types";

interface ApiEnvelope<T> {
  success?: boolean;
  data: T;
  meta?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface PaginatedActivitiesResponse {
  data: CrmActivityItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

function unwrapObject<T>(res: ApiEnvelope<T> | T): T {
  if (
    typeof res === "object" &&
    res !== null &&
    "data" in res &&
    (res as ApiEnvelope<T>).data !== undefined &&
    !("id" in res && "subject" in res)
  ) {
    return (res as ApiEnvelope<T>).data;
  }
  return res as T;
}

function unwrapPaginated(
  res:
    | PaginatedActivitiesResponse
    | ApiEnvelope<CrmActivityItem[]>
    | CrmActivityItem[]
): PaginatedActivitiesResponse {
  if (Array.isArray(res)) {
    return {
      data: res,
      meta: { total: res.length, page: 1, limit: res.length || 20, totalPages: 1 },
    };
  }
  const items = Array.isArray(res.data) ? res.data : [];
  return {
    data: items,
    meta: res.meta ?? {
      total: items.length,
      page: 1,
      limit: items.length || 20,
      totalPages: 1,
    },
  };
}

function toQueryParams(
  params?: ListActivitiesParams | Record<string, string | number | boolean | undefined>
): Record<string, string | number | boolean | undefined> | undefined {
  if (!params) return undefined;
  const out: Record<string, string | number | boolean | undefined> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      out[k] = v;
    }
  }
  return out;
}

export async function getActivities(
  params?: ListActivitiesParams
): Promise<CrmActivityItem[]> {
  const res = await getActivitiesPaginated(params);
  return res.data;
}

export async function getActivitiesPaginated(
  params?: ListActivitiesParams
): Promise<PaginatedActivitiesResponse> {
  const res = await apiClient<PaginatedActivitiesResponse | CrmActivityItem[]>(
    "/activities",
    { params: toQueryParams(params) }
  );
  return unwrapPaginated(res);
}

export async function getActivitiesCalendar(params: {
  startDate: string;
  endDate: string;
  performedBy?: string;
  type?: "CALL" | "MEETING";
  meetingStatus?: string;
  callStatus?: string;
}): Promise<CrmActivityItem[]> {
  const res = await apiClient<CrmActivityItem[] | ApiEnvelope<CrmActivityItem[]>>(
    "/activities/calendar",
    { params: toQueryParams(params) }
  );
  return Array.isArray(res) ? res : res.data || [];
}

export async function getActivitiesSummary(): Promise<ActivitySummary> {
  const res = await apiClient<ActivitySummary | ApiEnvelope<ActivitySummary>>(
    "/activities/summary"
  );
  return unwrapObject(res);
}

export async function getActivityById(id: string): Promise<CrmActivityItem> {
  const res = await apiClient<CrmActivityItem | ApiEnvelope<CrmActivityItem>>(
    `/activities/${id}`
  );
  return unwrapObject(res);
}

export async function createActivity(
  input: LogActivityPayload
): Promise<CrmActivityItem> {
  const res = await apiClient<CrmActivityItem | ApiEnvelope<CrmActivityItem>>(
    "/activities",
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
  return unwrapObject(res);
}

export async function updateActivity(
  id: string,
  input: UpdateActivityPayload
): Promise<CrmActivityItem> {
  const res = await apiClient<CrmActivityItem | ApiEnvelope<CrmActivityItem>>(
    `/activities/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    }
  );
  return unwrapObject(res);
}

export async function recordActivityOutcome(
  id: string,
  payload: RecordOutcomePayload
): Promise<RecordOutcomeResponse> {
  const res = await apiClient<
    RecordOutcomeResponse | ApiEnvelope<RecordOutcomeResponse>
  >(`/activities/${id}/outcome`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return unwrapObject(res);
}

export async function deleteActivity(
  id: string
): Promise<{ success: boolean }> {
  return apiClient<{ success: boolean }>(`/activities/${id}`, {
    method: "DELETE",
  });
}

export async function checkMeetingConflicts(params: {
  startAt: string;
  endAt: string;
  excludeActivityId?: string;
  userId?: string;
}): Promise<MeetingConflictResult> {
  const res = await apiClient<
    MeetingConflictResult | ApiEnvelope<MeetingConflictResult>
  >("/activities/conflicts", { params: toQueryParams(params) });
  return unwrapObject(res);
}

export async function getPendingFollowUps(): Promise<CrmActivityItem[]> {
  const res = await apiClient<CrmActivityItem[] | ApiEnvelope<CrmActivityItem[]>>(
    "/activities/follow-ups"
  );
  return Array.isArray(res) ? res : res.data || [];
}

export async function getUnifiedEntityTimeline(
  entityType: ActivityEntityType,
  entityId: string,
  params?: ListActivitiesParams
): Promise<PaginatedActivitiesResponse> {
  const res = await apiClient<PaginatedActivitiesResponse | CrmActivityItem[]>(
    `/activities/timeline/${entityType}/${entityId}`,
    { params: toQueryParams(params) }
  );
  return unwrapPaginated(res);
}

export async function exportActivitiesCsv(
  params?: ListActivitiesParams
): Promise<void> {
  const qs = new URLSearchParams();
  const clean = toQueryParams(params);
  if (clean) {
    for (const [k, v] of Object.entries(clean)) {
      if (v !== undefined) qs.set(k, String(v));
    }
  }
  const tenantId = process.env.NEXT_PUBLIC_TENANT_ID || "demo";
  const url = `/api/activities/export/csv${qs.toString() ? `?${qs.toString()}` : ""}`;
  const response = await fetch(url, {
    method: "GET",
    headers: { "X-Tenant-Id": tenantId },
    credentials: "include",
  });
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(
      errText || `Failed to export activities CSV (${response.status})`
    );
  }
  const blob = await response.blob();
  const downloadUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = downloadUrl;
  a.download = `crm-activities-export-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(downloadUrl);
}
