import type { QueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient";
import {
  normalizeOrgListParams,
  resolveOrgPaginationMeta,
} from "@/features/hr/shared/orgQueryParams";
import {
  CreateBranchSchema,
  DEFAULT_BRANCH_RADIUS_METERS,
  isBranchVerificationConfigValid,
  UpdateBranchSchema,
  UpdateBranchStatusSchema,
} from "@/schemas/branch.schema";
import type {
  Branch,
  CreateBranchInput,
  ListBranchesQueryParams,
  OfficeVerificationModeValue,
  PaginatedResponse,
  PaginationMeta,
  UpdateBranchInput,
} from "./types";

interface RawBranchRecord {
  id?: string;
  _id?: string;
  name?: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  radiusMeters?: number;
  allowedIps?: string[];
  verificationMode?: OfficeVerificationModeValue;
  enforceIpCheck?: boolean;
  isVerificationConfigValid?: boolean;
  timezone?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export const branchKeys = {
  all: ["branches"] as const,
  lists: () => [...branchKeys.all, "list"] as const,
  list: (params: ListBranchesQueryParams = {}) =>
    [...branchKeys.lists(), normalizeOrgListParams(params)] as const,
  detail: (id: string) => [...branchKeys.all, "detail", id] as const,
};

export async function invalidateBranchQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: branchKeys.all }),
    queryClient.invalidateQueries({ queryKey: ["branches-active"] }),
    queryClient.invalidateQueries({ queryKey: ["branches-list"] }),
    queryClient.invalidateQueries({ queryKey: ["holidays-branches"] }),
  ]);
}

function normalizeBranch(raw: RawBranchRecord): Branch {
  const verificationMode: OfficeVerificationModeValue =
    raw.verificationMode === "IP_ONLY" || raw.verificationMode === "GPS_ONLY"
      ? raw.verificationMode
      : raw.enforceIpCheck === false
        ? "GPS_ONLY"
        : "IP_ONLY";
  const allowedIps = Array.isArray(raw.allowedIps) ? raw.allowedIps : [];
  const radiusMeters = raw.radiusMeters ?? DEFAULT_BRANCH_RADIUS_METERS;
  const latitude = raw.latitude ?? null;
  const longitude = raw.longitude ?? null;

  return {
    id: raw.id || raw._id || "",
    name: raw.name || "",
    ...(raw.address !== undefined ? { address: raw.address } : {}),
    latitude,
    longitude,
    radiusMeters,
    allowedIps,
    verificationMode,
    isVerificationConfigValid:
      raw.isVerificationConfigValid ??
      isBranchVerificationConfigValid({
        verificationMode,
        allowedIps,
        latitude,
        longitude,
        radiusMeters,
      }),
    ...(raw.timezone !== undefined ? { timezone: raw.timezone } : {}),
    isActive: raw.isActive !== false,
    ...(raw.createdAt !== undefined ? { createdAt: raw.createdAt } : {}),
    ...(raw.updatedAt !== undefined ? { updatedAt: raw.updatedAt } : {}),
  };
}

export function buildCreateBranchPayload(
  input: CreateBranchInput,
): CreateBranchInput {
  const parsed = CreateBranchSchema.parse(input);
  return {
    name: parsed.name,
    ...(parsed.address ? { address: parsed.address } : {}),
    ...(parsed.timezone ? { timezone: parsed.timezone } : {}),
    ...(parsed.latitude !== undefined ? { latitude: parsed.latitude } : {}),
    ...(parsed.longitude !== undefined ? { longitude: parsed.longitude } : {}),
    ...(parsed.radiusMeters !== undefined
      ? { radiusMeters: parsed.radiusMeters }
      : {}),
    ...(parsed.allowedIps !== undefined
      ? { allowedIps: parsed.allowedIps }
      : {}),
    ...(parsed.verificationMode !== undefined
      ? { verificationMode: parsed.verificationMode }
      : {}),
  };
}

export function buildUpdateBranchPayload(
  input: UpdateBranchInput,
): UpdateBranchInput {
  const parsed = UpdateBranchSchema.parse(input);
  return {
    ...(parsed.name !== undefined ? { name: parsed.name } : {}),
    ...(parsed.address !== undefined ? { address: parsed.address } : {}),
    ...(parsed.timezone !== undefined ? { timezone: parsed.timezone } : {}),
    ...(parsed.latitude !== undefined ? { latitude: parsed.latitude } : {}),
    ...(parsed.longitude !== undefined ? { longitude: parsed.longitude } : {}),
    ...(parsed.radiusMeters !== undefined
      ? { radiusMeters: parsed.radiusMeters }
      : {}),
    ...(parsed.allowedIps !== undefined
      ? { allowedIps: parsed.allowedIps }
      : {}),
    ...(parsed.verificationMode !== undefined
      ? { verificationMode: parsed.verificationMode }
      : {}),
  };
}

export async function listBranches(
  params?: ListBranchesQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<Branch>> {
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
    data: RawBranchRecord[];
    meta?: PaginationMeta;
  }>("/branches", {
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

  const data = (res.data || []).map(normalizeBranch);
  const meta: PaginationMeta = resolveOrgPaginationMeta(
    res.meta,
    data.length,
    normalizedParams,
  );

  return { data, meta };
}

export async function getAllBranches(
  onlyActive = false,
  options?: { signal?: AbortSignal },
): Promise<Branch[]> {
  const firstPage = await listBranches(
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
        listBranches(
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

  return onlyActive ? results.filter((b) => b.isActive) : results;
}

export async function getBranchById(
  id: string,
  options?: { signal?: AbortSignal },
): Promise<Branch> {
  const res = await apiClient<{ success: boolean; data: RawBranchRecord }>(
    `/branches/${id}`,
    { signal: options?.signal },
  );
  return normalizeBranch(res.data);
}

export async function createBranch(input: CreateBranchInput): Promise<Branch> {
  const payload = buildCreateBranchPayload(input);
  const res = await apiClient<{ success: boolean; data: RawBranchRecord }>(
    "/branches",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return normalizeBranch(res.data);
}

export async function updateBranch(
  id: string,
  input: UpdateBranchInput,
): Promise<Branch> {
  const payload = buildUpdateBranchPayload(input);
  const res = await apiClient<{ success: boolean; data: RawBranchRecord }>(
    `/branches/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return normalizeBranch(res.data);
}

export async function updateBranchStatus(
  id: string,
  isActive: boolean,
): Promise<Branch> {
  const payload = UpdateBranchStatusSchema.parse({ isActive });
  const res = await apiClient<{ success: boolean; data: RawBranchRecord }>(
    `/branches/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return normalizeBranch(res.data);
}

export async function deleteBranch(id: string): Promise<void> {
  await apiClient(`/branches/${id}`, { method: "DELETE" });
}
