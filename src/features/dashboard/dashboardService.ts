import { apiClient } from "@/lib/api/apiClient";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  createEmployee,
  linkEmployeeUser,
  listEmployees,
} from "@/features/hr/employees/employeesService";
import {
  createDepartment as createCanonicalDepartment,
  deleteDepartment as deleteCanonicalDepartment,
  getAllDepartments,
  updateDepartment as updateCanonicalDepartment,
  updateDepartmentStatus as updateCanonicalDepartmentStatus,
} from "@/features/hr/departments/departmentsService";
import type { CreateEmployeeInput } from "@/features/hr/employees/types";
import type {
  CreateDepartmentInput,
  UpdateDepartmentInput,
} from "@/features/hr/departments/types";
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
} from "./types";

/**
 * 1. Executive KPIs (GET /api/v1/analytics/kpis)
 */
export async function getDashboardKpis(): Promise<DashboardKpiData | null> {
  try {
    const res = await apiClient<{ success: boolean; data: DashboardKpiData }>(
      "/analytics/kpis",
    );
    return res.data;
  } catch (error: unknown) {
    console.warn(
      "Dashboard KPIs currently unavailable:",
      getErrorMessage(error),
    );
    return null;
  }
}

/**
 * 2. Daily Summary Cockpit (GET /api/v1/analytics/daily-summary)
 */
export async function getDailySummary(): Promise<DailySummaryData | null> {
  try {
    const res = await apiClient<{ success: boolean; data: DailySummaryData }>(
      "/analytics/daily-summary",
    );
    return res.data;
  } catch (error: unknown) {
    console.warn(
      "Daily summary currently unavailable:",
      getErrorMessage(error),
    );
    return null;
  }
}

/**
 * 3. Funnel & Pipeline Breakdown (GET /api/v1/analytics/funnel)
 */
export async function getFunnelData(): Promise<FunnelData | null> {
  try {
    const res = await apiClient<{ success: boolean; data: FunnelData }>(
      "/analytics/funnel",
    );
    return res.data;
  } catch (error: unknown) {
    console.warn("Funnel data currently unavailable:", getErrorMessage(error));
    return null;
  }
}

/**
 * 4. Sales Leaderboard (GET /api/v1/analytics/leaderboard)
 */
export async function getLeaderboard(): Promise<LeaderboardData | null> {
  try {
    const res = await apiClient<{ success: boolean; data: LeaderboardData }>(
      "/analytics/leaderboard",
    );
    return res.data;
  } catch (error: unknown) {
    console.warn(
      "Leaderboard data currently unavailable:",
      getErrorMessage(error),
    );
    return null;
  }
}

/**
 * 5. Users List for Governance (GET /api/v1/users)
 */
export async function getSystemUsers(): Promise<{
  users: UserItem[];
  total: number;
}> {
  try {
    const res = await apiClient<{
      success: boolean;
      data: UserItem[];
      meta?: { total: number };
    }>("/users", { params: { limit: 100 } });
    return {
      users: res.data || [],
      total: res.meta?.total || (res.data || []).length,
    };
  } catch (error: unknown) {
    console.warn(
      "System users currently unavailable:",
      getErrorMessage(error),
    );
    return { users: [], total: 0 };
  }
}

/**
 * 6. Roles List for Governance (GET /api/v1/roles)
 */
export async function getSystemRoles(): Promise<{
  roles: RoleItem[];
  total: number;
}> {
  try {
    const res = await apiClient<{
      success: boolean;
      data: RoleItem[];
      meta?: { total: number };
    }>("/roles");
    return {
      roles: res.data || [],
      total: res.meta?.total || (res.data || []).length,
    };
  } catch (error: unknown) {
    console.warn(
      "System roles currently unavailable:",
      getErrorMessage(error),
    );
    return { roles: [], total: 0 };
  }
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

/**
 * 8b. Update Role Permissions (PATCH /api/v1/roles/:id)
 * Super Admin can dynamically grant or revoke individual permissions on a role.
 */
export async function updateRolePermissions(
  roleId: string,
  permissionIds: string[],
): Promise<RoleItem> {
  const res = await apiClient<{ success?: boolean; data?: RoleItem } | RoleItem>(
    `/roles/${roleId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ permissionIds }),
    },
  );
  if (res && typeof res === "object" && "data" in res && res.data) {
    return res.data;
  }
  return res as RoleItem;
}

export async function createRole(dto: {
  name: string;
  key: string;
  description?: string;
  permissionIds: string[];
}): Promise<RoleItem> {
  const res = await apiClient<{ success: boolean; data: RoleItem }>("/roles", {
    method: "POST",
    body: JSON.stringify(dto),
  });
  return res.data;
}

export async function updateRoleDetails(
  roleId: string,
  dto: { name?: string; description?: string; permissionIds?: string[] },
): Promise<RoleItem> {
  const res = await apiClient<{ success: boolean; data: RoleItem }>(
    `/roles/${roleId}`,
    {
      method: "PATCH",
      body: JSON.stringify(dto),
    },
  );
  return res.data;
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
 * 13. Link User to Employee (delegates to canonical employeesService.linkEmployeeUser)
 */
export async function linkEmployeeToUser(
  employeeId: string,
  userId: string,
): Promise<{ success: boolean; data: EmployeeItem }> {
  const data = await linkEmployeeUser(employeeId, { userId });
  return { success: true, data };
}

interface RawDesignation {
  id?: string;
  _id?: string;
  name?: string;
  title?: string;
  code?: string;
  description?: string;
  isActive?: boolean;
  createdAt?: string;
}

interface RawBranch {
  id?: string;
  _id?: string;
  name?: string;
  code?: string;
  address?: string;
  timezone?: string;
  isActive?: boolean;
  createdAt?: string;
}

interface RawTeam {
  id?: string;
  _id?: string;
  name?: string;
  description?: string;
  departmentId?: string | { _id?: string; id?: string };
  isActive?: boolean;
  createdAt?: string;
}

/**
 * 14. List Departments (compatibility wrapper delegating to canonical departmentsService)
 */
export async function getDepartmentsList(
  onlyActive = false,
): Promise<DepartmentItem[]> {
  try {
    return await getAllDepartments(onlyActive);
  } catch (error: unknown) {
    console.warn("Failed to fetch departments:", getErrorMessage(error));
    return [];
  }
}

/**
 * 15. List Designations (GET /api/v1/designations)
 */
export async function getDesignationsList(
  onlyActive = false,
): Promise<DesignationItem[]> {
  try {
    const res = await apiClient<{ success: boolean; data: RawDesignation[] }>(
      "/designations",
      { params: onlyActive ? { isActive: true, limit: 100 } : { limit: 100 } },
    );
    const list = res.data || [];
    return (
      onlyActive ? list.filter((d) => d.isActive !== false) : list
    ).map((d) => ({
      id: d.id || d._id || "",
      name: d.name || d.title || "",
      title: d.name || d.title || "",
      code: d.code,
      description: d.description,
      isActive: d.isActive !== false,
      createdAt: d.createdAt,
    }));
  } catch (error: unknown) {
    console.warn("Failed to fetch designations:", getErrorMessage(error));
    return [];
  }
}

/**
 * 16. Get Permission Catalog (GET /api/v1/permissions)
 */
export async function getAllPermissionsCatalog(): Promise<
  PermissionCatalogItem[]
> {
  try {
    const res = await apiClient<{
      success: boolean;
      data: PermissionCatalogItem[];
    }>("/permissions");
    return res.data || [];
  } catch (error: unknown) {
    console.warn(
      "Failed to fetch permissions catalog:",
      getErrorMessage(error),
    );
    return [];
  }
}

/**
 * 17. List Branches (GET /api/v1/branches)
 */
export async function getBranchesList(
  onlyActive = false,
): Promise<BranchItem[]> {
  try {
    const res = await apiClient<{ success: boolean; data: RawBranch[] }>(
      "/branches",
      { params: onlyActive ? { isActive: true, limit: 100 } : { limit: 100 } },
    );
    const list = res.data || [];
    return (
      onlyActive ? list.filter((b) => b.isActive !== false) : list
    ).map((b) => ({
      id: b.id || b._id || "",
      name: b.name || "",
      code: b.code,
      address: b.address,
      timezone: b.timezone,
      isActive: b.isActive !== false,
      createdAt: b.createdAt,
    }));
  } catch (error: unknown) {
    console.warn("Failed to fetch branches:", getErrorMessage(error));
    return [];
  }
}

/**
 * 17b. List Teams (GET /api/v1/teams)
 */
export async function getTeamsList(onlyActive = false): Promise<TeamItem[]> {
  try {
    const res = await apiClient<{ success: boolean; data: RawTeam[] }>("/teams", {
      params: onlyActive ? { isActive: true, limit: 100 } : { limit: 100 },
    });
    const list = res.data || [];
    return (
      onlyActive ? list.filter((t) => t.isActive !== false) : list
    ).map((t) => ({
      id: t.id || t._id || "",
      name: t.name || "",
      description: t.description,
      departmentId:
        typeof t.departmentId === "object"
          ? t.departmentId?._id || t.departmentId?.id || ""
          : String(t.departmentId || ""),
      isActive: t.isActive !== false,
      createdAt: t.createdAt,
    }));
  } catch (error: unknown) {
    console.warn("Failed to fetch teams:", getErrorMessage(error));
    return [];
  }
}

export async function createTeam(dto: {
  name: string;
  description?: string;
  departmentId: string;
}): Promise<TeamItem> {
  const res = await apiClient<{ success: boolean; data: TeamItem }>("/teams", {
    method: "POST",
    body: JSON.stringify(dto),
  });
  return res.data;
}

export async function updateTeam(
  id: string,
  dto: { name?: string; description?: string; departmentId?: string },
): Promise<TeamItem> {
  const res = await apiClient<{ success: boolean; data: TeamItem }>(`/teams/${id}`, {
    method: "PATCH",
    body: JSON.stringify(dto),
  });
  return res.data;
}

export async function toggleTeamStatus(
  id: string,
  isActive: boolean,
): Promise<TeamItem> {
  const res = await apiClient<{ success: boolean; data: TeamItem }>(
    `/teams/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    },
  );
  return res.data;
}

export async function deleteTeam(id: string): Promise<void> {
  await apiClient(`/teams/${id}`, { method: "DELETE" });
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
 * 17d. Designation CRUD Operations
 */
export async function createDesignation(dto: {
  name: string;
  description?: string;
}): Promise<DesignationItem> {
  const res = await apiClient<{ success: boolean; data: DesignationItem }>(
    "/designations",
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
  );
  return res.data;
}

export async function updateDesignation(
  id: string,
  dto: { name?: string; description?: string },
): Promise<DesignationItem> {
  const res = await apiClient<{ success: boolean; data: DesignationItem }>(
    `/designations/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(dto),
    },
  );
  return res.data;
}

export async function toggleDesignationStatus(
  id: string,
  isActive: boolean,
): Promise<DesignationItem> {
  const res = await apiClient<{ success: boolean; data: DesignationItem }>(
    `/designations/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    },
  );
  return res.data;
}

export async function deleteDesignation(id: string): Promise<void> {
  await apiClient(`/designations/${id}`, { method: "DELETE" });
}

/**
 * 17e. Branch CRUD Operations
 */
export async function createBranch(dto: {
  name: string;
  address?: string;
  timezone?: string;
}): Promise<BranchItem> {
  const res = await apiClient<{ success: boolean; data: BranchItem }>("/branches", {
    method: "POST",
    body: JSON.stringify(dto),
  });
  return res.data;
}

export async function updateBranch(
  id: string,
  dto: { name?: string; address?: string; timezone?: string },
): Promise<BranchItem> {
  const res = await apiClient<{ success: boolean; data: BranchItem }>(
    `/branches/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(dto),
    },
  );
  return res.data;
}

export async function toggleBranchStatus(
  id: string,
  isActive: boolean,
): Promise<BranchItem> {
  const res = await apiClient<{ success: boolean; data: BranchItem }>(
    `/branches/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    },
  );
  return res.data;
}

export async function deleteBranch(id: string): Promise<void> {
  await apiClient(`/branches/${id}`, { method: "DELETE" });
}

/**
 * 18. Create Employee Profile & Link to User (delegates to canonical employeesService)
 */
export async function createAndLinkEmployee(
  dto: CreateEmployeeInput & { userId: string },
): Promise<EmployeeItem> {
  const { userId, ...createInput } = dto;
  const emp = await createEmployee(createInput);
  if (!emp?.id) {
    throw new Error("Failed to create employee profile");
  }
  await linkEmployeeUser(emp.id, { userId });
  return emp;
}

export { getContactsCompaniesDashboard } from "@/features/crm/dashboard/analyticsService";

export async function getSalesDashboard(params?: {
  period?: SalesDashboardPeriodPreset;
  startDate?: string;
  endDate?: string;
  currency?: string;
  ownerId?: string;
}): Promise<SalesDashboardData | null> {
  try {
    const cleanParams: Record<string, string | undefined> = {};
    if (params?.period) cleanParams.period = params.period;
    if (params?.startDate) cleanParams.startDate = params.startDate;
    if (params?.endDate) cleanParams.endDate = params.endDate;
    if (params?.currency) cleanParams.currency = params.currency;
    if (params?.ownerId) cleanParams.ownerId = params.ownerId;
    const res = await apiClient<{ success: boolean; data: SalesDashboardData }>(
      "/analytics/sales-dashboard",
      { params: cleanParams },
    );
    return res?.data ?? null;
  } catch (error) {
    console.warn("Sales dashboard unavailable:", error);
    return null;
  }
}

export async function getDashboardForecast(params?: {
  year?: number;
  quarter?: number;
  currency?: string;
}): Promise<AnalyticsForecastData | null> {
  try {
    const cleanParams: Record<string, string | number | undefined> = {};
    if (params?.year) cleanParams.year = params.year;
    if (params?.quarter) cleanParams.quarter = params.quarter;
    if (params?.currency) cleanParams.currency = params.currency;
    const res = await apiClient<{
      success: boolean;
      data: AnalyticsForecastData;
    }>("/analytics/forecast", { params: cleanParams });
    return res?.data ?? null;
  } catch {
    return null;
  }
}

export async function getDashboardQuota(params: {
  year: number;
  month?: number;
  currency?: string;
}): Promise<AnalyticsQuotaComparisonData | null> {
  try {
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
  } catch {
    return null;
  }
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
  try {
    const res = await apiClient<{
      success?: boolean;
      data?: AuditLogRecord[];
      meta?: { total?: number };
    }>("/audit-logs", { params: { limit: 1 } });
    return res?.meta?.total ?? res?.data?.length ?? 0;
  } catch {
    return 0;
  }
}
