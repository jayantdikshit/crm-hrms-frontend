import { apiClient } from "@/lib/api/apiClient";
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
      "/analytics/kpis"
    );
    return res.data;
  } catch (error: any) {
    console.warn("Dashboard KPIs currently unavailable:", error?.message || error);
    return null;
  }
}

/**
 * 2. Daily Summary Cockpit (GET /api/v1/analytics/daily-summary)
 */
export async function getDailySummary(): Promise<DailySummaryData | null> {
  try {
    const res = await apiClient<{ success: boolean; data: DailySummaryData }>(
      "/analytics/daily-summary"
    );
    return res.data;
  } catch (error: any) {
    console.warn("Daily summary currently unavailable:", error?.message || error);
    return null;
  }
}

/**
 * 3. Funnel & Pipeline Breakdown (GET /api/v1/analytics/funnel)
 */
export async function getFunnelData(): Promise<FunnelData | null> {
  try {
    const res = await apiClient<{ success: boolean; data: FunnelData }>(
      "/analytics/funnel"
    );
    return res.data;
  } catch (error: any) {
    console.warn("Funnel data currently unavailable:", error?.message || error);
    return null;
  }
}

/**
 * 4. Sales Leaderboard (GET /api/v1/analytics/leaderboard)
 */
export async function getLeaderboard(): Promise<LeaderboardData | null> {
  try {
    const res = await apiClient<{ success: boolean; data: LeaderboardData }>(
      "/analytics/leaderboard"
    );
    return res.data;
  } catch (error: any) {
    console.warn("Leaderboard data currently unavailable:", error?.message || error);
    return null;
  }
}

/**
 * 5. Users List for Governance (GET /api/v1/users)
 */
export async function getSystemUsers(): Promise<{ users: UserItem[]; total: number }> {
  try {
    const res = await apiClient<{ success: boolean; data: UserItem[]; meta?: { total: number } }>(
      "/users",
      { params: { limit: 100 } }
    );
    return {
      users: res.data || [],
      total: res.meta?.total || (res.data || []).length,
    };
  } catch (error: any) {
    console.warn("System users currently unavailable:", error?.message || error);
    return { users: [], total: 0 };
  }
}

/**
 * 6. Roles List for Governance (GET /api/v1/roles)
 */
export async function getSystemRoles(): Promise<{ roles: RoleItem[]; total: number }> {
  try {
    const res = await apiClient<{ success: boolean; data: RoleItem[]; meta?: { total: number } }>(
      "/roles"
    );
    return {
      roles: res.data || [],
      total: res.meta?.total || (res.data || []).length,
    };
  } catch (error: any) {
    console.warn("System roles currently unavailable:", error?.message || error);
    return { roles: [], total: 0 };
  }
}

/**
 * 7. Employees Count (GET /api/v1/employees)
 */
export async function getEmployeesCount(): Promise<number> {
  try {
    const res = await apiClient<{ success: boolean; data: any[]; meta?: { total: number } }>(
      "/employees"
    );
    return res.meta?.total || (res.data || []).length;
  } catch (error: any) {
    console.warn("Employees count currently unavailable:", error?.message || error);
    return 0;
  }
}

/**
 * 8. Assign User Roles (PUT /api/v1/users/:id/roles)
 * Exclusively permitted for Super Admin!
 */
export async function assignUserRoles(
  userId: string,
  roleIds: string[]
): Promise<{ success: boolean; message: string }> {
  return apiClient<{ success: boolean; message: string }>(`/users/${userId}/roles`, {
    method: "PUT",
    body: JSON.stringify({ roleIds }),
  });
}

/**
 * 8b. Update Role Permissions (PATCH /api/v1/roles/:id)
 * Super Admin can dynamically grant or revoke individual permissions on a role.
 */
export async function updateRolePermissions(
  roleId: string,
  permissionIds: string[]
): Promise<RoleItem> {
  const res = await apiClient<any>(`/roles/${roleId}`, {
    method: "PATCH",
    body: JSON.stringify({ permissionIds }),
  });
  return res.data || res;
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
  dto: { name?: string; description?: string; permissionIds?: string[] }
): Promise<RoleItem> {
  const res = await apiClient<{ success: boolean; data: RoleItem }>(`/roles/${roleId}`, {
    method: "PATCH",
    body: JSON.stringify(dto),
  });
  return res.data;
}

export async function toggleRoleStatus(
  roleId: string,
  isActive: boolean
): Promise<RoleItem> {
  const res = await apiClient<{ success: boolean; data: RoleItem }>(`/roles/${roleId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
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
      }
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
  status: "active" | "inactive"
): Promise<{ success: boolean; data: UserItem }> {
  return apiClient<{ success: boolean; data: UserItem }>(`/users/${userId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

/**
 * 11. Update User Details (PATCH /api/v1/users/:id)
 */
export async function updateUserDetails(
  userId: string,
  dto: { email?: string }
): Promise<{ success: boolean; data: UserItem }> {
  return apiClient<{ success: boolean; data: UserItem }>(`/users/${userId}`, {
    method: "PATCH",
    body: JSON.stringify(dto),
  });
}

/**
 * 12. List Employees with full profile metadata (GET /api/v1/employees)
 */
export async function getEmployeesList(): Promise<EmployeeItem[]> {
  try {
    const res = await apiClient<{ success: boolean; data: EmployeeItem[] }>(
      "/employees",
      { params: { limit: 100 } }
    );
    return res.data || [];
  } catch (error: any) {
    console.warn("Failed to fetch employees list:", error?.message || error);
    return [];
  }
}

/**
 * 13. Link User to Employee (POST /api/v1/employees/:id/link-user)
 */
export async function linkEmployeeToUser(
  employeeId: string,
  userId: string,
  reassign = false
): Promise<{ success: boolean; data: EmployeeItem }> {
  return apiClient<{ success: boolean; data: EmployeeItem }>(
    `/employees/${employeeId}/link-user`,
    {
      method: "POST",
      body: JSON.stringify({ userId, reassign }),
    }
  );
}

/**
 * 13b. Unlink User from Employee (POST /api/v1/employees/:id/unlink-user)
 */
export async function unlinkEmployeeUser(
  employeeId: string
): Promise<{ success: boolean; data: EmployeeItem }> {
  return apiClient<{ success: boolean; data: EmployeeItem }>(
    `/employees/${employeeId}/unlink-user`,
    {
      method: "POST",
    }
  );
}

/**
 * 14. List Departments (GET /api/v1/departments)
 */
export async function getDepartmentsList(onlyActive = false): Promise<DepartmentItem[]> {
  try {
    const res = await apiClient<{ success: boolean; data: any[] }>(
      "/departments",
      { params: onlyActive ? { isActive: true, limit: 100 } : { limit: 100 } }
    );
    const list = res.data || [];
    return (onlyActive ? list.filter((d: any) => d.isActive !== false) : list).map((d: any) => ({
      id: d.id || d._id,
      name: d.name || "",
      code: d.code,
      description: d.description,
      isActive: d.isActive !== false,
      createdAt: d.createdAt,
    }));
  } catch (error: any) {
    console.warn("Failed to fetch departments:", error?.message || error);
    return [];
  }
}

/**
 * 15. List Designations (GET /api/v1/designations)
 */
export async function getDesignationsList(onlyActive = false): Promise<DesignationItem[]> {
  try {
    const res = await apiClient<{ success: boolean; data: any[] }>(
      "/designations",
      { params: onlyActive ? { isActive: true, limit: 100 } : { limit: 100 } }
    );
    const list = res.data || [];
    return (onlyActive ? list.filter((d: any) => d.isActive !== false) : list).map((d: any) => ({
      id: d.id || d._id,
      name: d.name || d.title || "",
      title: d.name || d.title || "",
      code: d.code,
      description: d.description,
      isActive: d.isActive !== false,
      createdAt: d.createdAt,
    }));
  } catch (error: any) {
    console.warn("Failed to fetch designations:", error?.message || error);
    return [];
  }
}

/**
 * 16. Get Permission Catalog (GET /api/v1/permissions)
 */
export async function getAllPermissionsCatalog(): Promise<PermissionCatalogItem[]> {
  try {
    const res = await apiClient<{ success: boolean; data: PermissionCatalogItem[] }>(
      "/permissions"
    );
    return res.data || [];
  } catch (error: any) {
    console.warn("Failed to fetch permissions catalog:", error?.message || error);
    return [];
  }
}

/**
 * 17. List Branches (GET /api/v1/branches)
 */
export async function getBranchesList(onlyActive = false): Promise<BranchItem[]> {
  try {
    const res = await apiClient<{ success: boolean; data: any[] }>(
      "/branches",
      { params: onlyActive ? { isActive: true, limit: 100 } : { limit: 100 } }
    );
    const list = res.data || [];
    return (onlyActive ? list.filter((b: any) => b.isActive !== false) : list).map((b: any) => ({
      id: b.id || b._id,
      name: b.name || "",
      code: b.code,
      address: b.address,
      timezone: b.timezone,
      isActive: b.isActive !== false,
      createdAt: b.createdAt,
    }));
  } catch (error: any) {
    console.warn("Failed to fetch branches:", error?.message || error);
    return [];
  }
}

/**
 * 17b. List Teams (GET /api/v1/teams)
 */
export async function getTeamsList(onlyActive = false): Promise<TeamItem[]> {
  try {
    const res = await apiClient<{ success: boolean; data: any[] }>(
      "/teams",
      { params: onlyActive ? { isActive: true, limit: 100 } : { limit: 100 } }
    );
    const list = res.data || [];
    return (onlyActive ? list.filter((t: any) => t.isActive !== false) : list).map((t: any) => ({
      id: t.id || t._id,
      name: t.name || "",
      description: t.description,
      departmentId:
        typeof t.departmentId === "object"
          ? t.departmentId?._id || t.departmentId?.id || ""
          : String(t.departmentId || ""),
      isActive: t.isActive !== false,
      createdAt: t.createdAt,
    }));
  } catch (error: any) {
    console.warn("Failed to fetch teams:", error?.message || error);
    return [];
  }
}

export async function createTeam(dto: {
  name: string;
  description?: string;
  departmentId: string;
}): Promise<TeamItem> {
  const res = await apiClient<{ success: boolean; data: any }>("/teams", {
    method: "POST",
    body: JSON.stringify(dto),
  });
  return res.data;
}

export async function updateTeam(
  id: string,
  dto: { name?: string; description?: string; departmentId?: string }
): Promise<TeamItem> {
  const res = await apiClient<{ success: boolean; data: any }>(`/teams/${id}`, {
    method: "PATCH",
    body: JSON.stringify(dto),
  });
  return res.data;
}

export async function toggleTeamStatus(id: string, isActive: boolean): Promise<TeamItem> {
  const res = await apiClient<{ success: boolean; data: any }>(`/teams/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
  return res.data;
}

export async function deleteTeam(id: string): Promise<void> {
  await apiClient(`/teams/${id}`, { method: "DELETE" });
}

/**
 * 17c. Department CRUD Operations
 */
export async function createDepartment(dto: {
  name: string;
  code?: string;
  description?: string;
}): Promise<DepartmentItem> {
  const res = await apiClient<{ success: boolean; data: any }>("/departments", {
    method: "POST",
    body: JSON.stringify(dto),
  });
  return res.data;
}

export async function updateDepartment(
  id: string,
  dto: { name?: string; code?: string; description?: string }
): Promise<DepartmentItem> {
  const res = await apiClient<{ success: boolean; data: any }>(`/departments/${id}`, {
    method: "PATCH",
    body: JSON.stringify(dto),
  });
  return res.data;
}

export async function toggleDepartmentStatus(
  id: string,
  isActive: boolean
): Promise<DepartmentItem> {
  const res = await apiClient<{ success: boolean; data: any }>(`/departments/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
  return res.data;
}

export async function deleteDepartment(id: string): Promise<void> {
  await apiClient(`/departments/${id}`, { method: "DELETE" });
}

/**
 * 17d. Designation CRUD Operations
 */
export async function createDesignation(dto: {
  name: string;
  description?: string;
}): Promise<DesignationItem> {
  const res = await apiClient<{ success: boolean; data: any }>("/designations", {
    method: "POST",
    body: JSON.stringify(dto),
  });
  return res.data;
}

export async function updateDesignation(
  id: string,
  dto: { name?: string; description?: string }
): Promise<DesignationItem> {
  const res = await apiClient<{ success: boolean; data: any }>(`/designations/${id}`, {
    method: "PATCH",
    body: JSON.stringify(dto),
  });
  return res.data;
}

export async function toggleDesignationStatus(
  id: string,
  isActive: boolean
): Promise<DesignationItem> {
  const res = await apiClient<{ success: boolean; data: any }>(`/designations/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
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
  const res = await apiClient<{ success: boolean; data: any }>("/branches", {
    method: "POST",
    body: JSON.stringify(dto),
  });
  return res.data;
}

export async function updateBranch(
  id: string,
  dto: { name?: string; address?: string; timezone?: string }
): Promise<BranchItem> {
  const res = await apiClient<{ success: boolean; data: any }>(`/branches/${id}`, {
    method: "PATCH",
    body: JSON.stringify(dto),
  });
  return res.data;
}

export async function toggleBranchStatus(
  id: string,
  isActive: boolean
): Promise<BranchItem> {
  const res = await apiClient<{ success: boolean; data: any }>(`/branches/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
  return res.data;
}

export async function deleteBranch(id: string): Promise<void> {
  await apiClient(`/branches/${id}`, { method: "DELETE" });
}

/**
 * 18. Create Brand New Employee Profile with Full Schema Fields & Auto-Link to User
 */
export async function createAndLinkEmployee(dto: {
  firstName: string;
  lastName: string;
  workEmail: string;
  departmentId: string;
  designationId: string;
  branchId: string;
  userId: string;
  phoneNumber?: string;
  dateOfJoining?: string;
  dateOfBirth?: string;
  teamId?: string;
  reportingManagerId?: string;
  employmentType?: string;
  employmentStatus?: string;
  emergencyContact?: {
    name?: string;
    relationship?: string;
    phoneNumber?: string;
  };
  bankDetails?: {
    bankName?: string;
    accountNumber?: string;
    ifscCode?: string;
    branchName?: string;
  };
  skills?: string[];
  certifications?: string[];
}): Promise<EmployeeItem> {
  const payload: Record<string, any> = {
    firstName: dto.firstName.trim(),
    lastName: dto.lastName.trim(),
    workEmail: dto.workEmail.trim().toLowerCase(),
    departmentId: dto.departmentId,
    designationId: dto.designationId,
    branchId: dto.branchId,
    dateOfJoining: dto.dateOfJoining ? new Date(dto.dateOfJoining).toISOString() : new Date().toISOString(),
    employmentType: dto.employmentType || "full_time",
    employmentStatus: dto.employmentStatus || "active",
  };

  if (dto.phoneNumber && dto.phoneNumber.trim()) {
    payload.phoneNumber = dto.phoneNumber.trim();
  }
  if (dto.dateOfBirth && dto.dateOfBirth.trim()) {
    payload.dateOfBirth = new Date(dto.dateOfBirth).toISOString();
  }
  if (dto.teamId && dto.teamId.trim()) {
    payload.teamId = dto.teamId.trim();
  }
  if (dto.reportingManagerId && dto.reportingManagerId.trim()) {
    payload.reportingManagerId = dto.reportingManagerId.trim();
  }

  // Emergency contact only if name and phone present
  if (
    dto.emergencyContact &&
    dto.emergencyContact.name?.trim() &&
    dto.emergencyContact.phoneNumber?.trim()
  ) {
    payload.emergencyContact = {
      name: dto.emergencyContact.name.trim(),
      relationship: dto.emergencyContact.relationship?.trim() || "Family",
      phoneNumber: dto.emergencyContact.phoneNumber.trim(),
    };
  }

  // Bank details only if required bank fields present
  if (
    dto.bankDetails &&
    dto.bankDetails.bankName?.trim() &&
    dto.bankDetails.accountNumber?.trim() &&
    dto.bankDetails.ifscCode?.trim()
  ) {
    payload.bankDetails = {
      bankName: dto.bankDetails.bankName.trim(),
      accountNumber: dto.bankDetails.accountNumber.trim(),
      ifscCode: dto.bankDetails.ifscCode.trim().toUpperCase(),
      branchName: dto.bankDetails.branchName?.trim() || undefined,
    };
  }

  if (dto.skills && dto.skills.length > 0) {
    payload.skills = dto.skills;
  }
  if (dto.certifications && dto.certifications.length > 0) {
    payload.certifications = dto.certifications;
  }

  const newEmpRes = await apiClient<{ success: boolean; data: EmployeeItem }>("/employees", {
    method: "POST",
    body: JSON.stringify(payload),
  });

  const emp = newEmpRes.data;
  if (!emp?.id) {
    throw new Error("Failed to create employee profile");
  }

  // Auto-link to user
  await apiClient(`/employees/${emp.id}/link-user`, {
    method: "POST",
    body: JSON.stringify({ userId: dto.userId }),
  });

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
      { params: cleanParams }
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
    const res = await apiClient<{ success: boolean; data: AnalyticsForecastData }>(
      "/analytics/forecast",
      { params: cleanParams }
    );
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
    const res = await apiClient<{ success: boolean; data: AnalyticsQuotaComparisonData }>(
      "/analytics/quota",
      { params: cleanParams }
    );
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
