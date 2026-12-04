import type { QueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient";
import {
  normalizeOrgListParams,
  resolveOrgPaginationMeta,
} from "@/features/hr/shared/orgQueryParams";
import {
  CreateTeamSchema,
  UpdateTeamSchema,
  UpdateTeamStatusSchema,
} from "@/schemas/team.schema";
import type {
  CreateTeamInput,
  ListTeamsQueryParams,
  PaginatedResponse,
  PaginationMeta,
  Team,
  UpdateTeamInput,
} from "./types";

interface RawTeamRecord {
  id?: string;
  _id?: string;
  name?: string;
  description?: string;
  departmentId?: string | { _id?: string; id?: string };
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export const teamKeys = {
  all: ["teams"] as const,
  lists: () => [...teamKeys.all, "list"] as const,
  list: (params: ListTeamsQueryParams = {}) =>
    [...teamKeys.lists(), normalizeOrgListParams(params)] as const,
  byDepartment: (departmentId: string, onlyActive = true) =>
    [...teamKeys.all, "by-department", departmentId, { onlyActive }] as const,
  detail: (id: string) => [...teamKeys.all, "detail", id] as const,
};

export async function invalidateTeamQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: teamKeys.all }),
    queryClient.invalidateQueries({ queryKey: ["teams-active"] }),
  ]);
}

function normalizeTeam(raw: RawTeamRecord): Team {
  const departmentId =
    typeof raw.departmentId === "object" && raw.departmentId !== null
      ? raw.departmentId.id || raw.departmentId._id || ""
      : String(raw.departmentId || "");

  return {
    id: raw.id || raw._id || "",
    name: raw.name || "",
    ...(raw.description !== undefined ? { description: raw.description } : {}),
    departmentId,
    isActive: raw.isActive !== false,
    ...(raw.createdAt !== undefined ? { createdAt: raw.createdAt } : {}),
    ...(raw.updatedAt !== undefined ? { updatedAt: raw.updatedAt } : {}),
  };
}

export function buildCreateTeamPayload(input: CreateTeamInput): CreateTeamInput {
  const parsed = CreateTeamSchema.parse(input);
  return {
    name: parsed.name,
    ...(parsed.description ? { description: parsed.description } : {}),
    departmentId: parsed.departmentId,
  };
}

export function buildUpdateTeamPayload(input: UpdateTeamInput): UpdateTeamInput {
  const parsed = UpdateTeamSchema.parse(input);
  return {
    ...(parsed.name !== undefined ? { name: parsed.name } : {}),
    ...(parsed.description !== undefined
      ? { description: parsed.description }
      : {}),
    ...(parsed.departmentId !== undefined
      ? { departmentId: parsed.departmentId }
      : {}),
  };
}

export async function listTeams(
  params?: ListTeamsQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<Team>> {
  const normalizedParams = params
    ? normalizeOrgListParams({
        page: params.page,
        limit: params.limit,
        search: params.search,
        departmentId: params.departmentId,
        isActive: params.isActive,
      })
    : undefined;

  const res = await apiClient<{
    success: boolean;
    data: RawTeamRecord[];
    meta?: PaginationMeta;
  }>("/teams", {
    params: normalizedParams
      ? {
          search: normalizedParams.search,
          departmentId: normalizedParams.departmentId,
          isActive: normalizedParams.isActive,
          page: normalizedParams.page,
          limit: normalizedParams.limit,
        }
      : undefined,
    signal: options?.signal,
  });

  const data = (res.data || []).map(normalizeTeam);
  const meta: PaginationMeta = resolveOrgPaginationMeta(
    res.meta,
    data.length,
    normalizedParams,
  );

  return { data, meta };
}

export async function listTeamsByDepartment(
  departmentId: string,
  onlyActive = true,
  options?: { signal?: AbortSignal },
): Promise<Team[]> {
  if (!departmentId) return [];
  const firstPage = await listTeams(
    {
      departmentId,
      page: 1,
      limit: 100,
      ...(onlyActive ? { isActive: true } : {}),
    },
    options,
  );

  const results = [...firstPage.data];
  const maxPages = Math.min(firstPage.meta.totalPages || 1, 25);

  if (maxPages > 1) {
    const remainingPages = Array.from(
      { length: maxPages - 1 },
      (_, idx) => idx + 2,
    );
    const responses = await Promise.all(
      remainingPages.map((page) =>
        listTeams(
          {
            departmentId,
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

  return onlyActive ? results.filter((t) => t.isActive) : results;
}

export async function getAllTeams(
  onlyActive = false,
  options?: { signal?: AbortSignal },
): Promise<Team[]> {
  const firstPage = await listTeams(
    {
      page: 1,
      limit: 100,
      ...(onlyActive ? { isActive: true } : {}),
    },
    options,
  );

  const results = [...firstPage.data];
  const maxPages = Math.min(firstPage.meta.totalPages || 1, 25);

  if (maxPages > 1) {
    const remainingPages = Array.from(
      { length: maxPages - 1 },
      (_, idx) => idx + 2,
    );
    const responses = await Promise.all(
      remainingPages.map((page) =>
        listTeams(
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

  return onlyActive ? results.filter((t) => t.isActive) : results;
}

export async function getTeamById(
  id: string,
  options?: { signal?: AbortSignal },
): Promise<Team> {
  const res = await apiClient<{ success: boolean; data: RawTeamRecord }>(
    `/teams/${id}`,
    { signal: options?.signal },
  );
  return normalizeTeam(res.data);
}

export async function createTeam(input: CreateTeamInput): Promise<Team> {
  const payload = buildCreateTeamPayload(input);
  const res = await apiClient<{ success: boolean; data: RawTeamRecord }>(
    "/teams",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return normalizeTeam(res.data);
}

export async function updateTeam(
  id: string,
  input: UpdateTeamInput,
): Promise<Team> {
  const payload = buildUpdateTeamPayload(input);
  const res = await apiClient<{ success: boolean; data: RawTeamRecord }>(
    `/teams/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return normalizeTeam(res.data);
}

export async function updateTeamStatus(
  id: string,
  isActive: boolean,
): Promise<Team> {
  const payload = UpdateTeamStatusSchema.parse({ isActive });
  const res = await apiClient<{ success: boolean; data: RawTeamRecord }>(
    `/teams/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return normalizeTeam(res.data);
}

export async function deleteTeam(id: string): Promise<void> {
  await apiClient(`/teams/${id}`, { method: "DELETE" });
}
