import { normalizeSearchTerm } from "@/hooks/useDebouncedValue";

export const ORG_LIST_STALE_TIME_MS = 2 * 60 * 1000;
export const ORG_LOOKUP_STALE_TIME_MS = 5 * 60 * 1000;

export interface OrgListPaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage?: boolean;
  hasPrevPage?: boolean;
}

export interface NormalizedOrgListParams {
  page: number;
  limit: number;
  search?: string;
  isActive?: boolean;
  departmentId?: string;
}

export interface BuildOrgListParamsInput {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: boolean;
  departmentId?: string;
}

/**
 * Produces a deterministic, clean query parameter object omitting unset/empty filters
 * so TanStack Query keys remain stable and obsolete parameters are excluded from requests.
 */
export function normalizeOrgListParams(
  params?: BuildOrgListParamsInput,
): NormalizedOrgListParams {
  const page = params?.page && params.page >= 1 ? Math.trunc(params.page) : 1;
  const limit =
    params?.limit && params.limit >= 1 ? Math.trunc(params.limit) : 20;
  const normalizedSearch = params?.search
    ? normalizeSearchTerm(params.search)
    : "";
  const normalizedDepartmentId = params?.departmentId?.trim() || "";

  return {
    page,
    limit,
    ...(normalizedSearch ? { search: normalizedSearch } : {}),
    ...(typeof params?.isActive === "boolean"
      ? { isActive: params.isActive }
      : {}),
    ...(normalizedDepartmentId
      ? { departmentId: normalizedDepartmentId }
      : {}),
  };
}

export function resolveOrgPaginationMeta(
  meta: Partial<OrgListPaginationMeta> | undefined,
  dataLength: number,
  params?: Pick<BuildOrgListParamsInput, "page" | "limit">,
): OrgListPaginationMeta {
  const page = params?.page ?? 1;
  const limit = params?.limit ?? 20;

  if (meta) {
    return {
      total: meta.total ?? dataLength,
      page: meta.page ?? page,
      limit: meta.limit ?? limit,
      totalPages: meta.totalPages ?? (dataLength > 0 ? 1 : 0),
      ...(meta.hasNextPage !== undefined
        ? { hasNextPage: meta.hasNextPage }
        : {}),
      ...(meta.hasPrevPage !== undefined
        ? { hasPrevPage: meta.hasPrevPage }
        : {}),
    };
  }

  return {
    total: dataLength,
    page,
    limit,
    totalPages: dataLength > 0 ? 1 : 0,
  };
}
