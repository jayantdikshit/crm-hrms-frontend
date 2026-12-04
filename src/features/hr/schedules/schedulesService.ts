import type { QueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient";
import { resolveOrgPaginationMeta } from "@/features/hr/shared/orgQueryParams";
import {
  CheckWeeklyOffQuerySchema,
  CreateWeeklyOffSchema,
  normalizeWeeklyOffQueryParams,
  UpdateWeeklyOffSchema,
  UpdateWeeklyOffStatusSchema,
} from "@/schemas/weekly-off.schema";
import type {
  CreateWeeklyOffConfigInput,
  EffectiveWeeklyOffQueryParams,
  EffectiveWeeklyOffResult,
  ListWeeklyOffQueryParams,
  UpdateWeeklyOffConfigInput,
  WeeklyOffConfigItem,
} from "./types";
import type { PaginatedResponse, PaginationMeta } from "../leaves/types";

export const weeklyOffKeys = {
  all: ["weekly-offs"] as const,
  lists: () => [...weeklyOffKeys.all, "list"] as const,
  list: (params: ListWeeklyOffQueryParams) =>
    [...weeklyOffKeys.lists(), normalizeWeeklyOffQueryParams(params)] as const,
  details: () => [...weeklyOffKeys.all, "detail"] as const,
  detail: (id: string) => [...weeklyOffKeys.details(), id] as const,
  effectiveAll: () => [...weeklyOffKeys.all, "effective"] as const,
  effective: (params: EffectiveWeeklyOffQueryParams) =>
    [
      ...weeklyOffKeys.effectiveAll(),
      CheckWeeklyOffQuerySchema.parse(params),
    ] as const,
};

export async function invalidateWeeklyOffQueries(
  queryClient: QueryClient,
  id?: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: weeklyOffKeys.lists() }),
    queryClient.invalidateQueries({ queryKey: weeklyOffKeys.effectiveAll() }),
    ...(id
      ? [queryClient.invalidateQueries({ queryKey: weeklyOffKeys.detail(id) })]
      : []),
  ]);
}

export async function listWeeklyOffConfigs(
  params?: ListWeeklyOffQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<WeeklyOffConfigItem>> {
  const normalized = normalizeWeeklyOffQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: WeeklyOffConfigItem[];
    meta?: PaginationMeta;
  }>("/work-schedules/weekly-offs", {
    params: normalized,
    signal: options?.signal,
  });
  const data = res.data || [];
  return {
    data,
    meta: resolveOrgPaginationMeta(res.meta, data.length, normalized),
  };
}

export async function getWeeklyOffConfigById(
  id: string,
  options?: { signal?: AbortSignal },
): Promise<WeeklyOffConfigItem> {
  const res = await apiClient<{ success: boolean; data: WeeklyOffConfigItem }>(
    `/work-schedules/weekly-offs/${id}`,
    { signal: options?.signal },
  );
  return res.data;
}

export async function getEffectiveWeeklyOff(
  params: EffectiveWeeklyOffQueryParams,
  options?: { signal?: AbortSignal },
): Promise<EffectiveWeeklyOffResult> {
  const normalized = CheckWeeklyOffQuerySchema.parse(params);
  const res = await apiClient<{
    success: boolean;
    data: EffectiveWeeklyOffResult;
  }>("/work-schedules/weekly-offs/effective", {
    params: normalized,
    signal: options?.signal,
  });
  return res.data;
}

export async function createWeeklyOffConfig(
  dto: CreateWeeklyOffConfigInput,
): Promise<WeeklyOffConfigItem> {
  const payload = CreateWeeklyOffSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: WeeklyOffConfigItem }>(
    "/work-schedules/weekly-offs",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function updateWeeklyOffConfig(
  id: string,
  dto: UpdateWeeklyOffConfigInput,
): Promise<WeeklyOffConfigItem> {
  const payload = UpdateWeeklyOffSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: WeeklyOffConfigItem }>(
    `/work-schedules/weekly-offs/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function toggleWeeklyOffStatus(
  id: string,
  isActive: boolean,
): Promise<WeeklyOffConfigItem> {
  const payload = UpdateWeeklyOffStatusSchema.parse({ isActive });
  const res = await apiClient<{ success: boolean; data: WeeklyOffConfigItem }>(
    `/work-schedules/weekly-offs/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function deleteWeeklyOffConfig(id: string): Promise<void> {
  await apiClient(`/work-schedules/weekly-offs/${id}`, { method: "DELETE" });
}
