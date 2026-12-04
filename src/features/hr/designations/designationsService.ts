import type { QueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient";
import {
  normalizeOrgListParams,
  resolveOrgPaginationMeta,
} from "@/features/hr/shared/orgQueryParams";
import {
  CreateDesignationSchema,
  UpdateDesignationSchema,
  UpdateDesignationStatusSchema,
} from "@/schemas/designation.schema";
import type {
  CreateDesignationInput,
  Designation,
  ListDesignationsQueryParams,
  PaginatedResponse,
  PaginationMeta,
  UpdateDesignationInput,
} from "./types";

interface RawDesignationRecord {
  id?: string;
  _id?: string;
  name?: string;
  description?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export const designationKeys = {
  all: ["designations"] as const,
  lists: () => [...designationKeys.all, "list"] as const,
  list: (params: ListDesignationsQueryParams = {}) =>
    [...designationKeys.lists(), normalizeOrgListParams(params)] as const,
  detail: (id: string) => [...designationKeys.all, "detail", id] as const,
};

export async function invalidateDesignationQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: designationKeys.all }),
    queryClient.invalidateQueries({ queryKey: ["designations-active"] }),
  ]);
}

function normalizeDesignation(raw: RawDesignationRecord): Designation {
  return {
    id: raw.id || raw._id || "",
    name: raw.name || "",
    ...(raw.description !== undefined ? { description: raw.description } : {}),
    isActive: raw.isActive !== false,
    ...(raw.createdAt !== undefined ? { createdAt: raw.createdAt } : {}),
    ...(raw.updatedAt !== undefined ? { updatedAt: raw.updatedAt } : {}),
  };
}

export function buildCreateDesignationPayload(
  input: CreateDesignationInput,
): CreateDesignationInput {
  const parsed = CreateDesignationSchema.parse(input);
  return {
    name: parsed.name,
    ...(parsed.description ? { description: parsed.description } : {}),
  };
}

export function buildUpdateDesignationPayload(
  input: UpdateDesignationInput,
): UpdateDesignationInput {
  const parsed = UpdateDesignationSchema.parse(input);
  return {
    ...(parsed.name !== undefined ? { name: parsed.name } : {}),
    ...(parsed.description !== undefined
      ? { description: parsed.description }
      : {}),
  };
}

export async function listDesignations(
  params?: ListDesignationsQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<Designation>> {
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
    data: RawDesignationRecord[];
    meta?: PaginationMeta;
  }>("/designations", {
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

  const data = (res.data || []).map(normalizeDesignation);
  const meta: PaginationMeta = resolveOrgPaginationMeta(
    res.meta,
    data.length,
    normalizedParams,
  );

  return { data, meta };
}

export async function getAllDesignations(
  onlyActive = false,
  options?: { signal?: AbortSignal },
): Promise<Designation[]> {
  const firstPage = await listDesignations(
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
        listDesignations(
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

export async function getDesignationById(
  id: string,
  options?: { signal?: AbortSignal },
): Promise<Designation> {
  const res = await apiClient<{
    success: boolean;
    data: RawDesignationRecord;
  }>(`/designations/${id}`, { signal: options?.signal });
  return normalizeDesignation(res.data);
}

export async function createDesignation(
  input: CreateDesignationInput,
): Promise<Designation> {
  const payload = buildCreateDesignationPayload(input);
  const res = await apiClient<{
    success: boolean;
    data: RawDesignationRecord;
  }>("/designations", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return normalizeDesignation(res.data);
}

export async function updateDesignation(
  id: string,
  input: UpdateDesignationInput,
): Promise<Designation> {
  const payload = buildUpdateDesignationPayload(input);
  const res = await apiClient<{
    success: boolean;
    data: RawDesignationRecord;
  }>(`/designations/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return normalizeDesignation(res.data);
}

export async function updateDesignationStatus(
  id: string,
  isActive: boolean,
): Promise<Designation> {
  const payload = UpdateDesignationStatusSchema.parse({ isActive });
  const res = await apiClient<{
    success: boolean;
    data: RawDesignationRecord;
  }>(`/designations/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return normalizeDesignation(res.data);
}

export async function deleteDesignation(id: string): Promise<void> {
  await apiClient(`/designations/${id}`, { method: "DELETE" });
}
