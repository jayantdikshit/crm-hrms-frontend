import type { QueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient";
import {
  normalizeOrgListParams,
  resolveOrgPaginationMeta,
} from "@/features/hr/shared/orgQueryParams";
import {
  CreateDepartmentSchema,
  UpdateDepartmentSchema,
  UpdateDepartmentStatusSchema,
} from "@/schemas/department.schema";
import type {
  CreateDepartmentInput,
  Department,
  ListDepartmentsQueryParams,
  PaginatedResponse,
  PaginationMeta,
  UpdateDepartmentInput,
} from "./types";

interface RawDepartmentRecord {
  id?: string;
  _id?: string;
  name?: string;
  description?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export const departmentKeys = {
  all: ["departments"] as const,
  lists: () => [...departmentKeys.all, "list"] as const,
  list: (params: ListDepartmentsQueryParams = {}) =>
    [...departmentKeys.lists(), normalizeOrgListParams(params)] as const,
  detail: (id: string) => [...departmentKeys.all, "detail", id] as const,
};

export async function invalidateDepartmentQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: departmentKeys.all }),
    queryClient.invalidateQueries({ queryKey: ["departments-active"] }),
    queryClient.invalidateQueries({ queryKey: ["teams-departments"] }),
    queryClient.invalidateQueries({ queryKey: ["attendance-departments"] }),
  ]);
}

function normalizeDepartment(raw: RawDepartmentRecord): Department {
  return {
    id: raw.id || raw._id || "",
    name: raw.name || "",
    ...(raw.description !== undefined ? { description: raw.description } : {}),
    isActive: raw.isActive !== false,
    ...(raw.createdAt !== undefined ? { createdAt: raw.createdAt } : {}),
    ...(raw.updatedAt !== undefined ? { updatedAt: raw.updatedAt } : {}),
  };
}

export function buildCreateDepartmentPayload(
  input: CreateDepartmentInput,
): CreateDepartmentInput {
  const parsed = CreateDepartmentSchema.parse(input);
  return {
    name: parsed.name,
    ...(parsed.description ? { description: parsed.description } : {}),
  };
}

export function buildUpdateDepartmentPayload(
  input: UpdateDepartmentInput,
): UpdateDepartmentInput {
  const parsed = UpdateDepartmentSchema.parse(input);
  return {
    ...(parsed.name !== undefined ? { name: parsed.name } : {}),
    ...(parsed.description !== undefined
      ? { description: parsed.description }
      : {}),
  };
}

export async function listDepartments(
  params?: ListDepartmentsQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<Department>> {
  const normalizedParams = params
    ? normalizeOrgListParams({
        page: params.page,
        limit: params.limit,
        search: params.search,
        isActive: params.isActive,
      })
    : undefined;

  const res = await apiClient<{
    success: boolean;
    data: RawDepartmentRecord[];
    meta?: PaginationMeta;
  }>("/departments", {
    params: normalizedParams
      ? {
          search: normalizedParams.search,
          isActive: normalizedParams.isActive,
          page: normalizedParams.page,
          limit: normalizedParams.limit,
        }
      : undefined,
    signal: options?.signal,
  });

  const data = (res.data || []).map(normalizeDepartment);
  const meta: PaginationMeta = resolveOrgPaginationMeta(
    res.meta,
    data.length,
    normalizedParams,
  );

  return { data, meta };
}

export async function getAllDepartments(
  onlyActive = false,
  options?: { signal?: AbortSignal },
): Promise<Department[]> {
  const firstPage = await listDepartments(
    {
      page: 1,
      limit: 100,
      ...(onlyActive ? { isActive: true } : {}),
    },
    options,
  );

  const results = [...firstPage.data];
  const totalPages = firstPage.meta.totalPages || 1;
  const maxPages = Math.min(totalPages, 25);

  if (maxPages > 1) {
    const remainingPages = Array.from(
      { length: maxPages - 1 },
      (_, idx) => idx + 2,
    );
    const responses = await Promise.all(
      remainingPages.map((page) =>
        listDepartments(
          {
            page,
            limit: 100,
            ...(onlyActive ? { isActive: true } : {}),
          },
          options,
        ),
      ),
    );
    for (const pageRes of responses) {
      results.push(...pageRes.data);
    }
  }

  return onlyActive ? results.filter((d) => d.isActive) : results;
}

export async function getDepartmentById(
  id: string,
  options?: { signal?: AbortSignal },
): Promise<Department> {
  const res = await apiClient<{ success: boolean; data: RawDepartmentRecord }>(
    `/departments/${id}`,
    { signal: options?.signal },
  );
  return normalizeDepartment(res.data);
}

export async function createDepartment(
  input: CreateDepartmentInput,
): Promise<Department> {
  const payload = buildCreateDepartmentPayload(input);
  const res = await apiClient<{ success: boolean; data: RawDepartmentRecord }>(
    "/departments",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return normalizeDepartment(res.data);
}

export async function updateDepartment(
  id: string,
  input: UpdateDepartmentInput,
): Promise<Department> {
  const payload = buildUpdateDepartmentPayload(input);
  const res = await apiClient<{ success: boolean; data: RawDepartmentRecord }>(
    `/departments/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return normalizeDepartment(res.data);
}

export async function updateDepartmentStatus(
  id: string,
  isActive: boolean,
): Promise<Department> {
  const payload = UpdateDepartmentStatusSchema.parse({ isActive });
  const res = await apiClient<{ success: boolean; data: RawDepartmentRecord }>(
    `/departments/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return normalizeDepartment(res.data);
}

export async function deleteDepartment(id: string): Promise<void> {
  await apiClient(`/departments/${id}`, { method: "DELETE" });
}
