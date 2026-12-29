import type { QueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient";
import { resolveOrgPaginationMeta } from "@/features/hr/shared/orgQueryParams";
import {
  AssignSalaryPayloadSchema,
  CalculateSalaryStructureSchema,
  CreateSalaryComponentSchema,
  CreateSalaryStructureSchema,
  normalizeEmployeeSalaryHistoryQueryParams,
  normalizeSalaryComponentQueryParams,
  normalizeSalaryStructureQueryParams,
  UpdateSalaryComponentSchema,
  UpdateSalaryStatusSchema,
  UpdateSalaryStructureSchema,
} from "@/schemas/salary.schema";
import type {
  CalculateSalaryStructureInput,
  CreateSalaryComponentInput,
  CreateSalaryStructureInput,
  EmployeeSalaryAssignment,
  EmployeeSalaryHistoryItem,
  ListEmployeeSalaryHistoryQueryParams,
  ListSalaryComponentsQueryParams,
  ListSalaryStructuresQueryParams,
  SalaryComponentItem,
  SalaryStructureBreakupResult,
  SalaryStructureCreateResponse,
  SalaryStructureDetail,
  SalaryStructureListItem,
} from "./types";
import type { PaginatedResponse, PaginationMeta } from "../leaves/types";

export const salaryComponentKeys = {
  all: ["salary-components"] as const,
  lists: () => [...salaryComponentKeys.all, "list"] as const,
  list: (params: ListSalaryComponentsQueryParams = {}) =>
    [
      ...salaryComponentKeys.lists(),
      normalizeSalaryComponentQueryParams(params),
    ] as const,
  details: () => [...salaryComponentKeys.all, "detail"] as const,
  detail: (id: string) => [...salaryComponentKeys.details(), id] as const,
};

export const salaryStructureKeys = {
  all: ["salary-structures"] as const,
  lists: () => [...salaryStructureKeys.all, "list"] as const,
  list: (params: ListSalaryStructuresQueryParams = {}) =>
    [
      ...salaryStructureKeys.lists(),
      normalizeSalaryStructureQueryParams(params),
    ] as const,
  details: () => [...salaryStructureKeys.all, "detail"] as const,
  detail: (id: string) => [...salaryStructureKeys.details(), id] as const,
};

export async function invalidateSalaryComponentQueries(
  queryClient: QueryClient,
  componentId?: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: salaryComponentKeys.lists() }),
    queryClient.invalidateQueries({ queryKey: salaryStructureKeys.lists() }),
    queryClient.invalidateQueries({ queryKey: salaryStructureKeys.details() }),
    ...(componentId
      ? [
          queryClient.invalidateQueries({
            queryKey: salaryComponentKeys.detail(componentId),
          }),
        ]
      : []),
  ]);
}

export async function invalidateSalaryStructureQueries(
  queryClient: QueryClient,
  structureId?: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: salaryStructureKeys.lists() }),
    queryClient.invalidateQueries({ queryKey: ["salary-structures-active"] }),
    ...(structureId
      ? [
          queryClient.invalidateQueries({
            queryKey: salaryStructureKeys.detail(structureId),
          }),
        ]
      : []),
  ]);
}

// ── 1. SALARY COMPONENTS ────────────────────────────────────────────────────

export async function listSalaryComponents(
  params?: ListSalaryComponentsQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<SalaryComponentItem>> {
  const normalized = normalizeSalaryComponentQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: SalaryComponentItem[];
    meta?: PaginationMeta;
  }>("/salary-components", {
    params: normalized,
    signal: options?.signal,
  });
  const data = res.data || [];
  return {
    data,
    meta: resolveOrgPaginationMeta(res.meta, data.length, normalized),
  };
}

export async function getSalaryComponentById(
  id: string,
  options?: { signal?: AbortSignal },
): Promise<SalaryComponentItem> {
  const res = await apiClient<{ success: boolean; data: SalaryComponentItem }>(
    `/salary-components/${id}`,
    { signal: options?.signal },
  );
  return res.data;
}

export async function createSalaryComponent(
  dto: CreateSalaryComponentInput,
): Promise<SalaryComponentItem> {
  const payload = CreateSalaryComponentSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: SalaryComponentItem }>(
    "/salary-components",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function updateSalaryComponent(
  id: string,
  dto: Partial<CreateSalaryComponentInput>,
): Promise<SalaryComponentItem> {
  const payload = UpdateSalaryComponentSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: SalaryComponentItem }>(
    `/salary-components/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function toggleSalaryComponentStatus(
  id: string,
  isActive: boolean,
): Promise<SalaryComponentItem> {
  const payload = UpdateSalaryStatusSchema.parse({ isActive });
  const res = await apiClient<{ success: boolean; data: SalaryComponentItem }>(
    `/salary-components/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function deleteSalaryComponent(
  id: string,
): Promise<{ deleted: true; id: string }> {
  const res = await apiClient<{
    success: boolean;
    data: { deleted: true; id: string };
  }>(`/salary-components/${id}`, {
    method: "DELETE",
  });
  return res.data;
}

// ── 2. SALARY STRUCTURES & PREVIEW CALCULATOR ───────────────────────────────

export async function listSalaryStructures(
  params?: ListSalaryStructuresQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<SalaryStructureListItem>> {
  const normalized = normalizeSalaryStructureQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: SalaryStructureListItem[];
    meta?: PaginationMeta;
  }>("/salary-structures", {
    params: normalized,
    signal: options?.signal,
  });
  const data = res.data || [];
  return {
    data,
    meta: resolveOrgPaginationMeta(res.meta, data.length, normalized),
  };
}

export async function getSalaryStructureById(
  id: string,
  options?: { signal?: AbortSignal },
): Promise<SalaryStructureDetail> {
  const res = await apiClient<{ success: boolean; data: SalaryStructureDetail }>(
    `/salary-structures/${id}`,
    { signal: options?.signal },
  );
  return res.data;
}

export async function createSalaryStructure(
  dto: CreateSalaryStructureInput,
): Promise<SalaryStructureCreateResponse> {
  const payload = CreateSalaryStructureSchema.parse(dto);
  const res = await apiClient<{
    success: boolean;
    data: SalaryStructureCreateResponse;
  }>("/salary-structures", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function updateSalaryStructure(
  id: string,
  dto: Partial<CreateSalaryStructureInput>,
): Promise<SalaryStructureDetail> {
  const payload = UpdateSalaryStructureSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: SalaryStructureDetail }>(
    `/salary-structures/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function toggleSalaryStructureStatus(
  id: string,
  isActive: boolean,
): Promise<SalaryStructureDetail> {
  const payload = UpdateSalaryStatusSchema.parse({ isActive });
  const res = await apiClient<{ success: boolean; data: SalaryStructureDetail }>(
    `/salary-structures/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function calculateSalaryPreview(
  dto: CalculateSalaryStructureInput,
  options?: { signal?: AbortSignal },
): Promise<SalaryStructureBreakupResult> {
  const payload = CalculateSalaryStructureSchema.parse(dto);
  const res = await apiClient<{
    success: boolean;
    data: SalaryStructureBreakupResult;
  }>("/salary-structures/calculate", {
    method: "POST",
    body: JSON.stringify(payload),
    signal: options?.signal,
  });
  return res.data;
}

// ── 3. EMPLOYEE SALARY ASSIGNMENTS ──────────────────────────────────────────

export async function assignEmployeeSalary(
  employeeId: string,
  dto: { salaryStructureId: string; effectiveFrom: string },
): Promise<EmployeeSalaryAssignment> {
  const payload = AssignSalaryPayloadSchema.parse(dto);
  const res = await apiClient<{
    success: boolean;
    data: EmployeeSalaryAssignment;
  }>(`/employees/${employeeId}/salary-assignments`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function getCurrentEmployeeSalary(
  employeeId: string,
  asOfDate?: string,
  options?: { signal?: AbortSignal },
): Promise<EmployeeSalaryAssignment | null> {
  const res = await apiClient<{
    success: boolean;
    data: EmployeeSalaryAssignment | null;
  }>(`/employees/${employeeId}/salary-assignments/current`, {
    params: asOfDate ? { asOfDate } : undefined,
    signal: options?.signal,
  });
  return res.data ?? null;
}

export const mySalaryKeys = {
  all: ["my-salary"] as const,
  current: (userId?: string | null, asOfDate?: string) =>
    ["my-salary", "current", userId ?? null, asOfDate || null] as const,
};

export async function getMySalaryAssignment(
  asOfDate?: string,
  options?: { signal?: AbortSignal },
): Promise<EmployeeSalaryAssignment | null> {
  const res = await apiClient<{
    success: boolean;
    data: EmployeeSalaryAssignment | null;
  }>("/employees/me/salary-assignment", {
    params: asOfDate?.trim() ? { asOfDate: asOfDate.trim() } : undefined,
    signal: options?.signal,
  });
  return res.data ?? null;
}

export async function getEmployeeSalaryHistory(
  employeeId: string,
  params?: ListEmployeeSalaryHistoryQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<EmployeeSalaryHistoryItem>> {
  const normalized = normalizeEmployeeSalaryHistoryQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: EmployeeSalaryHistoryItem[];
    meta?: PaginationMeta;
  }>(`/employees/${employeeId}/salary-assignments`, {
    params: normalized,
    signal: options?.signal,
  });
  const data = res.data || [];
  return {
    data,
    meta: resolveOrgPaginationMeta(res.meta, data.length, normalized),
  };
}
