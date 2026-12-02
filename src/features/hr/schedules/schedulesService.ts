import { apiClient } from "@/lib/api/apiClient";
import type {
  CreateWeeklyOffConfigInput,
  EffectiveWeeklyOffResult,
  WeeklyOffConfigItem,
} from "./types";
import type { PaginatedResponse, PaginationMeta } from "../leaves/types";

const DEFAULT_META: PaginationMeta = { total: 0, page: 1, limit: 20, totalPages: 1 };

export async function listWeeklyOffConfigs(params?: {
  branchId?: string;
  isActive?: boolean;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<WeeklyOffConfigItem>> {
  const res = await apiClient<{ success: boolean; data: WeeklyOffConfigItem[]; meta?: PaginationMeta }>(
    "/work-schedules/weekly-offs",
    { params }
  );
  return { data: res.data || [], meta: res.meta || DEFAULT_META };
}

export async function getEffectiveWeeklyOff(params: {
  date: string;
  branchId?: string;
}): Promise<EffectiveWeeklyOffResult> {
  const res = await apiClient<{ success: boolean; data: EffectiveWeeklyOffResult }>(
    "/work-schedules/weekly-offs/effective",
    { params }
  );
  return res.data;
}

export async function createWeeklyOffConfig(
  dto: CreateWeeklyOffConfigInput
): Promise<WeeklyOffConfigItem> {
  const res = await apiClient<{ success: boolean; data: WeeklyOffConfigItem }>(
    "/work-schedules/weekly-offs",
    {
      method: "POST",
      body: JSON.stringify(dto),
    }
  );
  return res.data;
}

export async function updateWeeklyOffConfig(
  id: string,
  dto: Partial<CreateWeeklyOffConfigInput>
): Promise<WeeklyOffConfigItem> {
  const res = await apiClient<{ success: boolean; data: WeeklyOffConfigItem }>(
    `/work-schedules/weekly-offs/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(dto),
    }
  );
  return res.data;
}

export async function toggleWeeklyOffStatus(
  id: string,
  isActive: boolean
): Promise<WeeklyOffConfigItem> {
  const res = await apiClient<{ success: boolean; data: WeeklyOffConfigItem }>(
    `/work-schedules/weekly-offs/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    }
  );
  return res.data;
}

export async function deleteWeeklyOffConfig(id: string): Promise<void> {
  await apiClient(`/work-schedules/weekly-offs/${id}`, { method: "DELETE" });
}
