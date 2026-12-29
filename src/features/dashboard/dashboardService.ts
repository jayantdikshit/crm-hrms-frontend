import type { QueryClient } from "@tanstack/react-query";
import { apiClient, triggerApiDownload } from "@/lib/api/apiClient";
import { getErrorMessage } from "@/lib/error/apiError";
import type { AssignableOwner } from "@/features/crm/companies/types";
import {
  listEmployees,
} from "@/features/hr/employees/employeesService";
import {
  createDepartment as createCanonicalDepartment,
  deleteDepartment as deleteCanonicalDepartment,
  getAllDepartments,
  updateDepartment as updateCanonicalDepartment,
  updateDepartmentStatus as updateCanonicalDepartmentStatus,
} from "@/features/hr/departments/departmentsService";
import {
  createDesignation as createCanonicalDesignation,
  deleteDesignation as deleteCanonicalDesignation,
  getAllDesignations,
  updateDesignation as updateCanonicalDesignation,
  updateDesignationStatus as updateCanonicalDesignationStatus,
} from "@/features/hr/designations/designationsService";
import {
  createBranch as createCanonicalBranch,
  deleteBranch as deleteCanonicalBranch,
  getAllBranches,
  updateBranch as updateCanonicalBranch,
  updateBranchStatus as updateCanonicalBranchStatus,
} from "@/features/hr/branches/branchesService";
import {
  createTeam as createCanonicalTeam,
  deleteTeam as deleteCanonicalTeam,
  getAllTeams,
  updateTeam as updateCanonicalTeam,
  updateTeamStatus as updateCanonicalTeamStatus,
} from "@/features/hr/teams/teamsService";
import type {
  CreateDepartmentInput,
  UpdateDepartmentInput,
} from "@/features/hr/departments/types";
import type {
  CreateDesignationInput,
  UpdateDesignationInput,
} from "@/features/hr/designations/types";
import type {
  CreateBranchInput,
  UpdateBranchInput,
} from "@/features/hr/branches/types";
import type {
  CreateTeamInput,
  UpdateTeamInput,
} from "@/features/hr/teams/types";
import type {
  DashboardKpiData,
  DailySummaryData,
  FunnelData,
  LeaderboardData,
  UserItem,
  RoleItem,
  EmployeeItem,
  DepartmentItem,
  DesignationItem,
  BranchItem,
  TeamItem,
  PermissionCatalogItem,
  SalesDashboardData,
  SalesDashboardPeriodPreset,
  AnalyticsForecastData,
  AnalyticsQuotaComparisonData,
  AnalyticsPerformanceData,
  AnalyticsConversionData,
  EmployeeDashboardData,
  HrDashboardData,
  ManagerDashboardData,
  ManagerTeamAttendanceCategory,
  ManagerTeamAttendanceQueryParams,
  ManagerTeamAttendanceResponse,
  ManagerTeamListResponse,
  ManagerTeamMemberProfile,
  ManagerTeamQueryParams,
  ManagerTodayAttendance,
} from "./types";

/**
 * 1. Executive KPIs (GET /api/v1/analytics/kpis)
 */
export async function getDashboardKpis(): Promise<DashboardKpiData | null> {
  const res = await apiClient<{ success: boolean; data: DashboardKpiData }>(
    "/analytics/kpis",
  );
  return res.data ?? null;
}

/**
 * 2. Daily Summary Cockpit (GET /api/v1/analytics/daily-summary)
 */
export async function getDailySummary(): Promise<DailySummaryData | null> {
  const res = await apiClient<{ success: boolean; data: DailySummaryData }>(
    "/analytics/daily-summary",
  );
  return res.data ?? null;
}

/**
 * 3. Funnel & Pipeline Breakdown (GET /api/v1/analytics/funnel)
 */
export async function getFunnelData(): Promise<FunnelData | null> {
  const res = await apiClient<{ success: boolean; data: FunnelData }>(
    "/analytics/funnel",
  );
  return res.data ?? null;
}

/**
 * 4. Sales Leaderboard (GET /api/v1/analytics/leaderboard)
 */
export async function getLeaderboard(): Promise<LeaderboardData | null> {
  const res = await apiClient<{ success: boolean; data: LeaderboardData }>(
    "/analytics/leaderboard",
  );
  return res.data ?? null;
}

/**
 * 5. Users List for Governance (GET /api/v1/users)
 */
export async function getSystemUsers(options?: {
  signal?: AbortSignal;
}): Promise<{
  users: UserItem[];
  total: number;
}> {
  const first = await apiClient<{
    success: boolean;
    data: UserItem[];
    meta?: { total?: number; totalPages?: number };
  }>("/users", { params: { page: 1, limit: 100 }, signal: options?.signal });
  const allUsers = [...(first.data || [])];
  const totalPages = first.meta?.totalPages ?? 1;

  if (totalPages > 1) {
    const rest = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, idx) =>
        apiClient<{
          success: boolean;
          data: UserItem[];
        }>("/users", { params: { page: idx + 2, limit: 100 }, signal: options?.signal }),
      ),
    );
    for (const pageRes of rest) {
      if (pageRes.data?.length) {
        allUsers.push(...pageRes.data);
      }
    }
  }

  return {
    users: allUsers,
    total: first.meta?.total ?? allUsers.length,
  };
}

/**
 * 6. Roles List for Governance (GET /api/v1/roles)
 */
export async function getSystemRoles(options?: {
  signal?: AbortSignal;
}): Promise<{
  roles: RoleItem[];
  total: number;
}> {
  const first = await apiClient<{
    success?: boolean;
    data: RoleItem[];
    meta?: { total?: number; totalPages?: number };
  }>("/roles", { params: { page: 1, limit: 100 }, signal: options?.signal });
  const allRoles = [...(first.data || [])];
  const totalPages = first.meta?.totalPages ?? 1;

  if (totalPages > 1) {
    const rest = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, idx) =>
        apiClient<{
          success?: boolean;
          data: RoleItem[];
        }>("/roles", { params: { page: idx + 2, limit: 100 }, signal: options?.signal }),
      ),
    );
    for (const pageRes of rest) {
      if (pageRes.data?.length) {
        allRoles.push(...pageRes.data);
      }
    }
  }

  return {
    roles: allRoles,
    total: first.meta?.total ?? allRoles.length,
  };
}

/**
 * 7. Employees Count (delegates to canonical employeesService.listEmployees)
 */
export async function getEmployeesCount(): Promise<number> {
  try {
    const res = await listEmployees({ limit: 1 });
    return res.meta.total ?? res.data.length;
  } catch (error: unknown) {
    console.warn("Employees count currently unavailable:", error);
    return 0;
  }
}

/**
 * 8. Assign User Roles (PUT /api/v1/users/:id/roles)
 * Exclusively permitted for Super Admin!
 */
export async function assignUserRoles(
  userId: string,
  roleIds: string[],
): Promise<{ success: boolean; message: string }> {
  return apiClient<{ success: boolean; message: string }>(
    `/users/${userId}/roles`,
    {
      method: "PUT",
      body: JSON.stringify({ roleIds }),
    },
  );
}

export interface UpdateRolePermissionsInput {
  addPermissionIds?: string[];
  removePermissionIds?: string[];
}

export interface RolePermissionDiff {
  addPermissionIds: string[];
  removePermissionIds: string[];
  hasChanges: boolean;
}

export interface UpdateRoleDetailsInput {
  name?: string;
  description?: string;
  isDefault?: boolean;
  permissionIds?: string[];
  originalPermissionIds?: string[];
}

export class RoleUpdatePartialError extends Error {
  readonly metadataUpdated: boolean;
  readonly permissionsPartiallyUpdated: boolean;
  readonly latestRole: RoleItem | null;
  readonly causeError: unknown;

  constructor(
    message: string,
    options: {
      metadataUpdated: boolean;
      permissionsPartiallyUpdated: boolean;
      latestRole: RoleItem | null;
      causeError: unknown;
    },
  ) {
    super(message);
    this.name = "RoleUpdatePartialError";
    this.metadataUpdated = options.metadataUpdated;
    this.permissionsPartiallyUpdated = options.permissionsPartiallyUpdated;
    this.latestRole = options.latestRole;
    this.causeError = options.causeError;
  }
}

function normalizeUniquePermissionIds(ids?: readonly string[]): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const raw of ids) {
    const trimmed = typeof raw === "string" ? raw.trim() : "";
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    normalized.push(trimmed);
  }
  return normalized;
}

export function computeRolePermissionDiff(
  originalPermissionIds: readonly string[] = [],
  selectedPermissionIds: readonly string[] = [],
): RolePermissionDiff {
  const originalNormalized = normalizeUniquePermissionIds(
    originalPermissionIds,
  );
  const selectedNormalized = normalizeUniquePermissionIds(
    selectedPermissionIds,
  );
  const originalSet = new Set(originalNormalized);
  const selectedSet = new Set(selectedNormalized);

  const addPermissionIds = selectedNormalized.filter(
    (id) => !originalSet.has(id),
  );
  const removePermissionIds = originalNormalized.filter(
    (id) => !selectedSet.has(id),
  );

  return {
    addPermissionIds,
    removePermissionIds,
    hasChanges: addPermissionIds.length > 0 || removePermissionIds.length > 0,
  };
}

function unwrapRoleResponse(
  res: { success?: boolean; data?: RoleItem } | RoleItem,
): RoleItem {
  if (res && typeof res === "object" && "data" in res && res.data) {
    return res.data;
  }
  return res as RoleItem;
}

/**
 * 8b. Update Role Permissions (PATCH /api/v1/roles/:id/permissions)
 * Backend expects either `{ addPermissionIds }` or `{ removePermissionIds }` per request.
 * When both additions and removals are present, executes them sequentially and reports partial failures cleanly.
 */
export async function updateRolePermissions(
  roleId: string,
  input: UpdateRolePermissionsInput,
): Promise<RoleItem | null> {
  const addPermissionIds = normalizeUniquePermissionIds(input.addPermissionIds);
  const removePermissionIds = normalizeUniquePermissionIds(
    input.removePermissionIds,
  );

  if (addPermissionIds.length === 0 && removePermissionIds.length === 0) {
    return null;
  }

  let latestRole: RoleItem | null = null;

  if (addPermissionIds.length > 0) {
    const res = await apiClient<
      { success?: boolean; data?: RoleItem } | RoleItem
    >(`/roles/${roleId}/permissions`, {
      method: "PATCH",
      body: JSON.stringify({ addPermissionIds }),
    });
    latestRole = unwrapRoleResponse(res);
  }

  if (removePermissionIds.length > 0) {
    try {
      const res = await apiClient<
        { success?: boolean; data?: RoleItem } | RoleItem
      >(`/roles/${roleId}/permissions`, {
        method: "PATCH",
        body: JSON.stringify({ removePermissionIds }),
      });
      latestRole = unwrapRoleResponse(res);
    } catch (err: unknown) {
      if (addPermissionIds.length > 0) {
        throw new RoleUpdatePartialError(
          `Added ${addPermissionIds.length} permission(s), but failed to remove ${removePermissionIds.length} permission(s). ${getErrorMessage(err)}`,
          {
            metadataUpdated: false,
            permissionsPartiallyUpdated: true,
            latestRole,
            causeError: err,
          },
        );
      }
      throw err;
    }
  }

  return latestRole;
}

export async function createRole(dto: {
  name: string;
  key: string;
  description?: string;
  permissionIds: string[];
  isDefault?: boolean;
}): Promise<RoleItem> {
  const res = await apiClient<{ success: boolean; data: RoleItem }>("/roles", {
    method: "POST",
    body: JSON.stringify(dto),
  });
  return res.data;
}

/**
 * 8c. Update Role Details (PATCH /api/v1/roles/:id)
 * Sends only supported metadata fields (`name`, `description`, `isDefault`) to `/roles/:id`.
 * When `permissionIds` are supplied, diffs against `originalPermissionIds` and calls
 * `updateRolePermissions()` only if there are actual additions or removals.
 */
export async function updateRoleDetails(
  roleId: string,
  dto: UpdateRoleDetailsInput,
): Promise<RoleItem | null> {
  const metadataPayload: {
    name?: string;
    description?: string;
    isDefault?: boolean;
  } = {};

  if (dto.name !== undefined) {
    metadataPayload.name = dto.name;
  }
  if (dto.description !== undefined) {
    metadataPayload.description = dto.description;
  }
  if (dto.isDefault !== undefined) {
    metadataPayload.isDefault = dto.isDefault;
  }

  const hasMetadataChanges = Object.keys(metadataPayload).length > 0;
  const permissionDiff =
    dto.permissionIds !== undefined
      ? computeRolePermissionDiff(
          dto.originalPermissionIds ?? [],
          dto.permissionIds,
        )
      : null;

  let metadataUpdated = false;
  let latestRole: RoleItem | null = null;

  if (hasMetadataChanges) {
    const res = await apiClient<
      { success?: boolean; data?: RoleItem } | RoleItem
    >(`/roles/${roleId}`, {
      method: "PATCH",
      body: JSON.stringify(metadataPayload),
    });
    latestRole = unwrapRoleResponse(res);
    metadataUpdated = true;
  }

  if (permissionDiff?.hasChanges) {
    try {
      const updatedAfterPerms = await updateRolePermissions(roleId, {
        addPermissionIds: permissionDiff.addPermissionIds,
        removePermissionIds: permissionDiff.removePermissionIds,
      });
      if (updatedAfterPerms) {
        latestRole = updatedAfterPerms;
      }
    } catch (err: unknown) {
      if (metadataUpdated) {
        const partial = err instanceof RoleUpdatePartialError ? err : null;
        throw new RoleUpdatePartialError(
          partial
            ? `Role details updated and some permissions were added, but permission removal failed. ${getErrorMessage(partial.causeError)}`
            : `Role details were updated, but permission updates failed. ${getErrorMessage(err)}`,
          {
            metadataUpdated: true,
            permissionsPartiallyUpdated:
              partial?.permissionsPartiallyUpdated ?? false,
            latestRole: partial?.latestRole ?? latestRole,
            causeError: partial?.causeError ?? err,
          },
        );
      }
      throw err;
    }
  }

  return latestRole;
}

export async function toggleRoleStatus(
  roleId: string,
  isActive: boolean,
): Promise<RoleItem> {
  const res = await apiClient<{ success: boolean; data: RoleItem }>(
    `/roles/${roleId}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    },
  );
  return res.data;
}

export async function deleteRole(roleId: string): Promise<void> {
  await apiClient(`/roles/${roleId}`, { method: "DELETE" });
}

export interface AuditLogRecord {
  id: string;
  actorId: string | null;
  action: string;
  targetId: string | null;
  targetModel: string | null;
  details: Record<string, unknown>;
  ipAddress?: string | null;
  createdAt?: string | null;
}

export async function getGovernanceAuditLogs(params?: {
  targetModel?: string;
  targetId?: string;
  limit?: number;
}): Promise<AuditLogRecord[]> {
  try {
    const res = await apiClient<{ success: boolean; data: AuditLogRecord[] }>(
      "/audit-logs",
      {
        params: {
          targetModel: params?.targetModel ?? "Role,User",
          limit: params?.limit ?? 30,
          ...(params?.targetId ? { targetId: params.targetId } : {}),
        },
      },
    );
    return res.data || [];
  } catch {
    return [];
  }
}

/**
 * 9. Create User (POST /api/v1/users)
 */
export async function createSystemUser(dto: {
  email: string;
  password?: string;
  roleIds?: string[];
}): Promise<{ success: boolean; data: UserItem }> {
  return apiClient<{ success: boolean; data: UserItem }>("/users", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

/**
 * 10. Update User Status (PATCH /api/v1/users/:id/status)
 */
export async function updateUserStatus(
  userId: string,
  status: "active" | "inactive",
): Promise<{ success: boolean; data: UserItem }> {
  return apiClient<{ success: boolean; data: UserItem }>(
    `/users/${userId}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ status }),
    },
  );
}

/**
 * 11. Update User Details (PATCH /api/v1/users/:id)
 */
export async function updateUserDetails(
  userId: string,
  dto: { email?: string },
): Promise<{ success: boolean; data: UserItem }> {
  return apiClient<{ success: boolean; data: UserItem }>(`/users/${userId}`, {
    method: "PATCH",
    body: JSON.stringify(dto),
  });
}

/**
 * 12. List Employees (compatibility wrapper delegating to canonical employeesService)
 */
export async function getEmployeesList(): Promise<EmployeeItem[]> {
  try {
    const res = await listEmployees({ limit: 100 });
    return res.data;
  } catch (error: unknown) {
    console.warn("Failed to fetch employees list:", error);
    return [];
  }
}


/**
 * 14. List Departments (compatibility wrapper delegating to canonical departmentsService)
 */
export async function getDepartmentsList(
  onlyActive = false,
): Promise<DepartmentItem[]> {
  return getAllDepartments(onlyActive);
}

/**
 * 15. List Designations (compatibility wrapper delegating to canonical designationsService)
 */
export async function getDesignationsList(
  onlyActive = false,
): Promise<DesignationItem[]> {
  return getAllDesignations(onlyActive);
}

/**
 * 16. Get Permission Catalog (GET /api/v1/permissions)
 */
export async function getAllPermissionsCatalog(options?: {
  signal?: AbortSignal;
}): Promise<
  PermissionCatalogItem[]
> {
  const first = await apiClient<{
    success?: boolean;
    data: PermissionCatalogItem[];
    meta?: { totalPages?: number };
  }>("/permissions", { params: { page: 1, limit: 100 }, signal: options?.signal });
  const allPerms = [...(first.data || [])];
  const totalPages = first.meta?.totalPages ?? 1;

  if (totalPages > 1) {
    const rest = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, idx) =>
        apiClient<{
          success?: boolean;
          data: PermissionCatalogItem[];
        }>("/permissions", { params: { page: idx + 2, limit: 100 }, signal: options?.signal }),
      ),
    );
    for (const pageRes of rest) {
      if (pageRes.data?.length) {
        allPerms.push(...pageRes.data);
      }
    }
  }

  return allPerms;
}

/**
 * 17. List Branches (compatibility wrapper delegating to canonical branchesService)
 */
export async function getBranchesList(
  onlyActive = false,
): Promise<BranchItem[]> {
  return getAllBranches(onlyActive);
}

/**
 * 17b. List Teams (compatibility wrapper delegating to canonical teamsService)
 */
export async function getTeamsList(onlyActive = false): Promise<TeamItem[]> {
  try {
    return await getAllTeams(onlyActive);
  } catch (error: unknown) {
    console.warn("Failed to fetch teams:", getErrorMessage(error));
    return [];
  }
}

export async function createTeam(dto: CreateTeamInput): Promise<TeamItem> {
  return createCanonicalTeam(dto);
}

export async function updateTeam(
  id: string,
  dto: UpdateTeamInput,
): Promise<TeamItem> {
  return updateCanonicalTeam(id, dto);
}

export async function toggleTeamStatus(
  id: string,
  isActive: boolean,
): Promise<TeamItem> {
  return updateCanonicalTeamStatus(id, isActive);
}

export async function deleteTeam(id: string): Promise<void> {
  await deleteCanonicalTeam(id);
}

/**
 * 17c. Department CRUD Operations (compatibility wrappers delegating to departmentsService)
 */
export async function createDepartment(
  dto: CreateDepartmentInput,
): Promise<DepartmentItem> {
  return createCanonicalDepartment(dto);
}

export async function updateDepartment(
  id: string,
  dto: UpdateDepartmentInput,
): Promise<DepartmentItem> {
  return updateCanonicalDepartment(id, dto);
}

export async function toggleDepartmentStatus(
  id: string,
  isActive: boolean,
): Promise<DepartmentItem> {
  return updateCanonicalDepartmentStatus(id, isActive);
}

export async function deleteDepartment(id: string): Promise<void> {
  return deleteCanonicalDepartment(id);
}

/**
 * 17d. Designation CRUD Operations (compatibility wrappers delegating to designationsService)
 */
export async function createDesignation(
  dto: CreateDesignationInput,
): Promise<DesignationItem> {
  return createCanonicalDesignation(dto);
}

export async function updateDesignation(
  id: string,
  dto: UpdateDesignationInput,
): Promise<DesignationItem> {
  return updateCanonicalDesignation(id, dto);
}

export async function toggleDesignationStatus(
  id: string,
  isActive: boolean,
): Promise<DesignationItem> {
  return updateCanonicalDesignationStatus(id, isActive);
}

export async function deleteDesignation(id: string): Promise<void> {
  return deleteCanonicalDesignation(id);
}

/**
 * 17e. Branch CRUD Operations (compatibility wrappers delegating to branchesService)
 */
export async function createBranch(
  dto: CreateBranchInput,
): Promise<BranchItem> {
  return createCanonicalBranch(dto);
}

export async function updateBranch(
  id: string,
  dto: UpdateBranchInput,
): Promise<BranchItem> {
  return updateCanonicalBranch(id, dto);
}

export async function toggleBranchStatus(
  id: string,
  isActive: boolean,
): Promise<BranchItem> {
  return updateCanonicalBranchStatus(id, isActive);
}

export async function deleteBranch(id: string): Promise<void> {
  return deleteCanonicalBranch(id);
}


export { getContactsCompaniesDashboard } from "@/features/crm/dashboard/analyticsService";

export async function getSalesDashboard(params?: {
  period?: SalesDashboardPeriodPreset;
  startDate?: string;
  endDate?: string;
  currency?: string;
  ownerId?: string;
  scopeMode?: "SELF" | "SUBTREE";
}): Promise<SalesDashboardData | null> {
  const cleanParams: Record<string, string | undefined> = {};
  if (params?.period) cleanParams.period = params.period;
  if (params?.startDate) cleanParams.startDate = params.startDate;
  if (params?.endDate) cleanParams.endDate = params.endDate;
  if (params?.currency) cleanParams.currency = params.currency;
  if (params?.ownerId) cleanParams.ownerId = params.ownerId;
  if (params?.scopeMode) cleanParams.scopeMode = params.scopeMode;
  const res = await apiClient<{ success: boolean; data: SalesDashboardData }>(
    "/analytics/sales-dashboard",
    { params: cleanParams },
  );
  return res?.data ?? null;
}

export async function getDashboardForecast(params?: {
  year?: number;
  quarter?: number;
  currency?: string;
}): Promise<AnalyticsForecastData | null> {
  const cleanParams: Record<string, string | number | undefined> = {};
  if (params?.year) cleanParams.year = params.year;
  if (params?.quarter) cleanParams.quarter = params.quarter;
  if (params?.currency) cleanParams.currency = params.currency;
  const res = await apiClient<{
    success: boolean;
    data: AnalyticsForecastData;
  }>("/analytics/forecast", { params: cleanParams });
  return res?.data ?? null;
}

export async function getDashboardPerformance(params?: {
  startDate?: string;
  endDate?: string;
  granularity?: "day" | "week" | "month" | "quarter";
  currency?: string;
}): Promise<AnalyticsPerformanceData | null> {
  try {
    const cleanParams: Record<string, string | undefined> = {};
    if (params?.startDate) cleanParams.startDate = params.startDate;
    if (params?.endDate) cleanParams.endDate = params.endDate;
    if (params?.granularity) cleanParams.granularity = params.granularity;
    if (params?.currency) cleanParams.currency = params.currency;
    const res = await apiClient<{
      success: boolean;
      data: AnalyticsPerformanceData;
    }>("/analytics/performance", { params: cleanParams });
    return res?.data ?? null;
  } catch {
    return null;
  }
}

export async function getDashboardConversion(params?: {
  startDate?: string;
  endDate?: string;
}): Promise<AnalyticsConversionData | null> {
  try {
    const cleanParams: Record<string, string | undefined> = {};
    if (params?.startDate) cleanParams.startDate = params.startDate;
    if (params?.endDate) cleanParams.endDate = params.endDate;
    const res = await apiClient<{
      success: boolean;
      data: AnalyticsConversionData;
    }>("/analytics/conversion", { params: cleanParams });
    return res?.data ?? null;
  } catch {
    return null;
  }
}

export async function exportAnalyticsReport(params: {
  entity: "leads" | "deals" | "activities" | "tasks";
  format: "csv" | "xlsx";
  startDate?: string;
  endDate?: string;
  fields?: string[];
}): Promise<void> {
  const cleanParams: Record<string, string> = {
    entity: params.entity,
    format: params.format,
  };
  if (params.startDate) cleanParams.startDate = params.startDate;
  if (params.endDate) cleanParams.endDate = params.endDate;
  if (params.fields && params.fields.length > 0) {
    cleanParams.fields = params.fields.join(",");
  }
  await triggerApiDownload(
    "/analytics/export",
    `crm-${params.entity}-analytics-${new Date().toISOString().slice(0, 10)}.${params.format}`,
    { params: cleanParams },
  );
}

export async function getDashboardQuota(params: {
  year: number;
  month?: number;
  currency?: string;
}): Promise<AnalyticsQuotaComparisonData | null> {
  const cleanParams: Record<string, string | number | undefined> = {
    year: params.year,
    ...(params.month ? { month: params.month } : {}),
    ...(params.currency ? { currency: params.currency } : {}),
  };
  const res = await apiClient<{
    success: boolean;
    data: AnalyticsQuotaComparisonData;
  }>("/analytics/quota", { params: cleanParams });
  return res?.data ?? null;
}

export async function setDashboardQuota(dto: {
  userId: string;
  year: number;
  month?: number;
  currency?: string;
  quotaAmount: number;
}): Promise<boolean> {
  await apiClient("/analytics/quota", {
    method: "POST",
    body: JSON.stringify(dto),
  });
  return true;
}

export async function getAuditLogsTotalCount(): Promise<number> {
  const res = await apiClient<{
    success?: boolean;
    data?: AuditLogRecord[];
    meta?: { total?: number };
  }>("/audit-logs", { params: { limit: 1 } });
  return res?.meta?.total ?? res?.data?.length ?? 0;
}

export const employeeDashboardKeys = {
  all: ["employee-dashboard"] as const,
  detail: (userId?: string | null) =>
    ["employee-dashboard", "detail", userId ?? null] as const,
};

export async function getSalesHierarchy(): Promise<AssignableOwner[]> {
  const res = await apiClient<{
    success?: boolean;
    data?: AssignableOwner[];
  }>("/analytics/sales-hierarchy");
  return res?.data ?? [];
}

/**
 * Employee Self-Service Aggregated Dashboard (GET /api/v1/dashboard/employee)
 */
export async function getEmployeeDashboard(options?: {
  signal?: AbortSignal;
}): Promise<EmployeeDashboardData> {
  const res = await apiClient<{
    success: boolean;
    data: EmployeeDashboardData;
  }>("/dashboard/employee", { signal: options?.signal });
  return res.data;
}

export const hrDashboardKeys = {
  all: ["hr-dashboard"] as const,
  detail: (userId?: string | null) =>
    ["hr-dashboard", "detail", userId ?? null] as const,
};

/**
 * HR & Admin Aggregated Dashboard (GET /api/v1/dashboard/hr)
 */
export async function getHrDashboard(options?: {
  signal?: AbortSignal;
}): Promise<HrDashboardData> {
  const res = await apiClient<{
    success: boolean;
    data: HrDashboardData;
  }>("/dashboard/hr", { signal: options?.signal });
  return res.data;
}

export const managerDashboardKeys = {
  all: ["manager-dashboard"] as const,
  detail: (userId?: string | null) =>
    ["manager-dashboard", "detail", userId ?? null] as const,
  teamAttendanceToday: (
    userId?: string | null,
    params?: ManagerTeamAttendanceQueryParams & {
      attendanceDate?: string | null;
    },
  ) =>
    [
      "manager-dashboard",
      "team-attendance-today",
      userId ?? null,
      params?.attendanceDate ?? null,
      params?.category ?? ("ALL" satisfies ManagerTeamAttendanceCategory),
      params?.search?.trim() ?? "",
      params?.page ?? 1,
      params?.limit ?? 25,
    ] as const,
  team: (userId?: string | null, params?: ManagerTeamQueryParams) =>
    [
      "manager-dashboard",
      "team",
      userId ?? null,
      params?.search?.trim() ?? "",
      params?.employmentStatus ?? "",
      params?.departmentId ?? "",
      params?.page ?? 1,
      params?.limit ?? 25,
    ] as const,
  teamMember: (userId?: string | null, employeeId?: string | null) =>
    [
      "manager-dashboard",
      "team-member",
      userId ?? null,
      employeeId ?? null,
    ] as const,
};

export async function invalidateManagerDashboardQueries(
  queryClient: QueryClient,
): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: managerDashboardKeys.all });
}

/**
 * Manager Workspace Aggregated Overview (GET /api/v1/dashboard/manager)
 */
export async function getManagerDashboard(options?: {
  signal?: AbortSignal;
}): Promise<ManagerDashboardData> {
  const res = await apiClient<{
    success: boolean;
    data: ManagerDashboardData;
  }>("/dashboard/manager", { signal: options?.signal });
  return res.data;
}

/**
 * Manager Team Today Attendance Summary (GET /api/v1/dashboard/manager/attendance/today)
 */
export async function getManagerTodayAttendance(options?: {
  signal?: AbortSignal;
}): Promise<ManagerTodayAttendance> {
  const res = await apiClient<{
    success: boolean;
    data: ManagerTodayAttendance;
  }>("/dashboard/manager/attendance/today", { signal: options?.signal });
  return res.data;
}

/**
 * Manager Employee-Wise Team Today Attendance (GET /api/v1/dashboard/manager/attendance/today/employees)
 */
export async function getManagerTodayTeamAttendance(
  params?: ManagerTeamAttendanceQueryParams,
  options?: { signal?: AbortSignal },
): Promise<ManagerTeamAttendanceResponse> {
  const normalizedSearch = params?.search?.trim();
  const queryParams: Record<string, string | number> = {
    category: params?.category ?? "ALL",
    page: params?.page ?? 1,
    limit: params?.limit ?? 25,
  };
  if (normalizedSearch) {
    queryParams.search = normalizedSearch;
  }

  const res = await apiClient<{
    success: boolean;
    data: ManagerTeamAttendanceResponse;
  }>("/dashboard/manager/attendance/today/employees", {
    params: queryParams,
    signal: options?.signal,
  });
  return res.data;
}

/**
 * Manager Paginated & Searchable My Team Roster (GET /api/v1/dashboard/manager/team)
 */
export async function getManagerTeam(
  params?: ManagerTeamQueryParams,
  options?: { signal?: AbortSignal },
): Promise<ManagerTeamListResponse> {
  const normalizedSearch = params?.search?.trim();
  const queryParams: Record<string, string | number> = {
    page: params?.page ?? 1,
    limit: params?.limit ?? 25,
  };
  if (normalizedSearch) {
    queryParams.search = normalizedSearch;
  }
  if (params?.employmentStatus) {
    queryParams.employmentStatus = params.employmentStatus;
  }
  if (params?.departmentId) {
    queryParams.departmentId = params.departmentId;
  }

  const res = await apiClient<{
    success: boolean;
    data: ManagerTeamListResponse;
  }>("/dashboard/manager/team", {
    params: queryParams,
    signal: options?.signal,
  });
  return res.data;
}

/**
 * Manager Safe Basic Employee Profile for Direct Reports (GET /api/v1/dashboard/manager/team/:employeeId)
 */
export async function getManagerTeamMemberProfile(
  employeeId: string,
  options?: { signal?: AbortSignal },
): Promise<ManagerTeamMemberProfile> {
  const res = await apiClient<{
    success: boolean;
    data: ManagerTeamMemberProfile;
  }>(`/dashboard/manager/team/${encodeURIComponent(employeeId)}`, {
    signal: options?.signal,
  });
  return res.data;
}
