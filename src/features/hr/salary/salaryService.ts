import { apiClient } from "@/lib/api/apiClient";
import type {
  CalculateSalaryStructureInput,
  CreateSalaryComponentInput,
  CreateSalaryStructureInput,
  EmployeeSalaryAssignment,
  EmployeeSalaryHistoryItem,
  SalaryComponentItem,
  SalaryComponentType,
  SalaryStructureBreakupResult,
  SalaryStructureDetail,
  SalaryStructureListItem,
} from "./types";
import type { PaginatedResponse, PaginationMeta } from "../leaves/types";

const DEFAULT_META: PaginationMeta = { total: 0, page: 1, limit: 20, totalPages: 1 };

// ── 1. SALARY COMPONENTS ────────────────────────────────────────────────────

export async function listSalaryComponents(params?: {
  search?: string;
  type?: SalaryComponentType;
  isActive?: boolean;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<SalaryComponentItem>> {
  const res = await apiClient<{ success: boolean; data: SalaryComponentItem[]; meta?: PaginationMeta }>(
    "/salary-components",
    { params }
  );
  return { data: res.data || [], meta: res.meta || DEFAULT_META };
}

export async function createSalaryComponent(
  dto: CreateSalaryComponentInput
): Promise<SalaryComponentItem> {
  const res = await apiClient<{ success: boolean; data: SalaryComponentItem }>(
    "/salary-components",
    {
      method: "POST",
      body: JSON.stringify(dto),
    }
  );
  return res.data;
}

export async function updateSalaryComponent(
  id: string,
  dto: Partial<CreateSalaryComponentInput>
): Promise<SalaryComponentItem> {
  const res = await apiClient<{ success: boolean; data: SalaryComponentItem }>(
    `/salary-components/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(dto),
    }
  );
  return res.data;
}

export async function toggleSalaryComponentStatus(
  id: string,
  isActive: boolean
): Promise<SalaryComponentItem> {
  const res = await apiClient<{ success: boolean; data: SalaryComponentItem }>(
    `/salary-components/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    }
  );
  return res.data;
}

// ── 2. SALARY STRUCTURES & PREVIEW CALCULATOR ───────────────────────────────

export async function listSalaryStructures(params?: {
  search?: string;
  salaryBasis?: string;
  salaryFrequency?: string;
  isActive?: boolean;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<SalaryStructureListItem>> {
  const res = await apiClient<{ success: boolean; data: SalaryStructureListItem[]; meta?: PaginationMeta }>(
    "/salary-structures",
    { params }
  );
  return { data: res.data || [], meta: res.meta || DEFAULT_META };
}

export async function getSalaryStructureById(id: string): Promise<SalaryStructureDetail> {
  const res = await apiClient<{ success: boolean; data: SalaryStructureDetail }>(
    `/salary-structures/${id}`
  );
  return res.data;
}

export async function createSalaryStructure(
  dto: CreateSalaryStructureInput
): Promise<SalaryStructureListItem> {
  const res = await apiClient<{ success: boolean; data: SalaryStructureListItem }>(
    "/salary-structures",
    {
      method: "POST",
      body: JSON.stringify(dto),
    }
  );
  return res.data;
}

export async function updateSalaryStructure(
  id: string,
  dto: Partial<CreateSalaryStructureInput>
): Promise<SalaryStructureDetail> {
  const res = await apiClient<{ success: boolean; data: SalaryStructureDetail }>(
    `/salary-structures/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(dto),
    }
  );
  return res.data;
}

export async function toggleSalaryStructureStatus(
  id: string,
  isActive: boolean
): Promise<SalaryStructureDetail> {
  const res = await apiClient<{ success: boolean; data: SalaryStructureDetail }>(
    `/salary-structures/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    }
  );
  return res.data;
}

export async function calculateSalaryPreview(
  dto: CalculateSalaryStructureInput
): Promise<SalaryStructureBreakupResult> {
  const res = await apiClient<{ success: boolean; data: SalaryStructureBreakupResult }>(
    "/salary-structures/calculate",
    {
      method: "POST",
      body: JSON.stringify(dto),
    }
  );
  return res.data;
}

// ── 3. EMPLOYEE SALARY ASSIGNMENTS ──────────────────────────────────────────

export async function assignEmployeeSalary(
  employeeId: string,
  dto: { salaryStructureId: string; effectiveFrom: string }
): Promise<EmployeeSalaryAssignment> {
  const res = await apiClient<{ success: boolean; data: EmployeeSalaryAssignment }>(
    `/employees/${employeeId}/salary-assignments`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    }
  );
  return res.data;
}

export async function getCurrentEmployeeSalary(
  employeeId: string,
  asOfDate?: string,
  options?: { signal?: AbortSignal },
): Promise<EmployeeSalaryAssignment | null> {
  const res = await apiClient<{ success: boolean; data: EmployeeSalaryAssignment | null }>(
    `/employees/${employeeId}/salary-assignments/current`,
    {
      params: asOfDate ? { asOfDate } : undefined,
      signal: options?.signal,
    }
  );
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
  params?: { page?: number; limit?: number },
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<EmployeeSalaryHistoryItem>> {
  const res = await apiClient<{
    success: boolean;
    data: EmployeeSalaryHistoryItem[];
    meta?: PaginationMeta;
  }>(`/employees/${employeeId}/salary-assignments`, {
    params,
    signal: options?.signal,
  });
  return { data: res.data || [], meta: res.meta || DEFAULT_META };
}
