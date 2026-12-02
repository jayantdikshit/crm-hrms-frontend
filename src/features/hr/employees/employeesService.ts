import { apiClient } from "@/lib/api/apiClient";
import { ApiError } from "@/lib/error/apiError";
import {
  CreateEmployeeSchema,
  EmployeeDocumentCategorySchema,
  LinkEmployeeUserSchema,
  UpdateEmployeeSchema,
  UpdateEmploymentStatusSchema,
} from "@/schemas/employee.schema";
import type {
  BankDetails,
  CreateEmployeeInput,
  Employee,
  EmployeeDocumentCategory,
  EmployeeDocumentItem,
  EmployeeStatusHistoryItem,
  LinkEmployeeUserInput,
  ListEmployeesQueryParams,
  OwnEmployeeProfile,
  UpdateEmployeeInput,
  UpdateEmploymentStatusInput,
} from "./types";
import type { PaginatedResponse, PaginationMeta } from "../leaves/types";

const DEFAULT_META: PaginationMeta = {
  total: 0,
  page: 1,
  limit: 20,
  totalPages: 1,
};

function toIsoDate(value: string): string {
  return new Date(value).toISOString();
}

export function buildCreateEmployeePayload(input: CreateEmployeeInput) {
  const parsed = CreateEmployeeSchema.parse(input);
  return {
    firstName: parsed.firstName,
    lastName: parsed.lastName,
    workEmail: parsed.workEmail,
    dateOfJoining: toIsoDate(parsed.dateOfJoining),
    departmentId: parsed.departmentId,
    designationId: parsed.designationId,
    branchId: parsed.branchId,
    ...(parsed.teamId !== undefined ? { teamId: parsed.teamId } : {}),
    ...(parsed.reportingManagerId !== undefined
      ? { reportingManagerId: parsed.reportingManagerId }
      : {}),
    employmentType: parsed.employmentType,
  };
}

export function buildUpdateEmployeePayload(input: UpdateEmployeeInput) {
  const parsed = UpdateEmployeeSchema.parse(input);
  return {
    ...(parsed.firstName !== undefined ? { firstName: parsed.firstName } : {}),
    ...(parsed.lastName !== undefined ? { lastName: parsed.lastName } : {}),
    ...(parsed.workEmail !== undefined ? { workEmail: parsed.workEmail } : {}),
    ...(parsed.dateOfJoining !== undefined
      ? { dateOfJoining: toIsoDate(parsed.dateOfJoining) }
      : {}),
    ...(parsed.departmentId !== undefined
      ? { departmentId: parsed.departmentId }
      : {}),
    ...(parsed.designationId !== undefined
      ? { designationId: parsed.designationId }
      : {}),
    ...(parsed.branchId !== undefined ? { branchId: parsed.branchId } : {}),
    ...(parsed.teamId !== undefined ? { teamId: parsed.teamId } : {}),
    ...(parsed.reportingManagerId !== undefined
      ? { reportingManagerId: parsed.reportingManagerId }
      : {}),
    ...(parsed.employmentType !== undefined
      ? { employmentType: parsed.employmentType }
      : {}),
  };
}

export function buildUpdateEmploymentStatusPayload(
  input: UpdateEmploymentStatusInput,
) {
  const parsed = UpdateEmploymentStatusSchema.parse(input);
  return {
    employmentStatus: parsed.employmentStatus,
    ...(parsed.reason ? { reason: parsed.reason } : {}),
    ...(parsed.lastWorkingDate !== undefined
      ? { lastWorkingDate: toIsoDate(parsed.lastWorkingDate) }
      : {}),
    ...(parsed.terminationDate !== undefined
      ? { terminationDate: toIsoDate(parsed.terminationDate) }
      : {}),
  };
}

export async function listEmployees(
  params?: ListEmployeesQueryParams,
): Promise<PaginatedResponse<Employee>> {
  const res = await apiClient<{
    success: boolean;
    data: Employee[];
    meta?: PaginationMeta;
  }>("/employees", {
    params: params
      ? {
          search: params.search,
          departmentId: params.departmentId,
          teamId: params.teamId,
          branchId: params.branchId,
          employmentStatus: params.employmentStatus,
          onboardingStatus: params.onboardingStatus,
          page: params.page,
          limit: params.limit,
        }
      : undefined,
  });
  return { data: res.data || [], meta: res.meta || DEFAULT_META };
}

export async function getEmployees(
  params?: ListEmployeesQueryParams,
): Promise<Employee[]> {
  const res = await listEmployees(params);
  return res.data;
}

export async function getEmployeeById(id: string): Promise<Employee> {
  const res = await apiClient<{ success: boolean; data: Employee }>(
    `/employees/${id}`,
  );
  return res.data;
}

/**
 * GET /employees/me
 * Fetches own employee profile (exempt from HrmsAccessGuard, so offboarded /
 * pending-approval employees can still retrieve their lifecycle status).
 * Returns null if the authenticated user has no linked employee profile (404).
 */
export async function getMyEmployeeProfile(): Promise<OwnEmployeeProfile | null> {
  try {
    const res = await apiClient<{ success: boolean; data: OwnEmployeeProfile }>(
      "/employees/me",
    );
    return res.data ?? null;
  } catch (err: unknown) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    if (
      err &&
      typeof err === "object" &&
      (err as { status?: number }).status === 404
    ) {
      return null;
    }
    throw err;
  }
}

export async function createEmployee(
  input: CreateEmployeeInput,
): Promise<Employee> {
  const payload = buildCreateEmployeePayload(input);
  const res = await apiClient<{ success: boolean; data: Employee }>(
    "/employees",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function updateEmployee(
  id: string,
  input: UpdateEmployeeInput,
): Promise<Employee> {
  const payload = buildUpdateEmployeePayload(input);
  const res = await apiClient<{ success: boolean; data: Employee }>(
    `/employees/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function deleteEmployee(id: string): Promise<void> {
  await apiClient(`/employees/${id}`, { method: "DELETE" });
}

export async function updateEmployeeStatus(
  id: string,
  dto: UpdateEmploymentStatusInput,
): Promise<Employee> {
  const payload = buildUpdateEmploymentStatusPayload(dto);
  const res = await apiClient<{ success: boolean; data: Employee }>(
    `/employees/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function getEmployeeStatusHistory(
  id: string,
  params?: { page?: number; limit?: number },
): Promise<PaginatedResponse<EmployeeStatusHistoryItem>> {
  const res = await apiClient<{
    success: boolean;
    data: EmployeeStatusHistoryItem[];
    meta?: PaginationMeta;
  }>(`/employees/${id}/status-history`, { params });
  return { data: res.data || [], meta: res.meta || DEFAULT_META };
}

export async function getEmployeeBankDetails(
  id: string,
): Promise<BankDetails | null> {
  const res = await apiClient<{ success: boolean; data: BankDetails | null }>(
    `/employees/${id}/bank-details`,
  );
  return res.data ?? null;
}

export async function linkEmployeeUser(
  employeeId: string,
  dto: LinkEmployeeUserInput,
): Promise<Employee> {
  const payload = LinkEmployeeUserSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: Employee }>(
    `/employees/${employeeId}/link-user`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

// ── EMPLOYEE DOCUMENTS ──────────────────────────────────────────────────────

export async function listEmployeeDocuments(
  employeeId: string,
  params?: { page?: number; limit?: number },
): Promise<PaginatedResponse<EmployeeDocumentItem>> {
  const res = await apiClient<{
    success: boolean;
    data: EmployeeDocumentItem[];
    meta?: PaginationMeta;
  }>(`/employees/${employeeId}/documents`, { params });
  return { data: res.data || [], meta: res.meta || DEFAULT_META };
}

export async function uploadEmployeeDocument(
  employeeId: string,
  file: File,
  category: EmployeeDocumentCategory,
): Promise<EmployeeDocumentItem> {
  const validCategory = EmployeeDocumentCategorySchema.parse(category);
  const formData = new FormData();
  formData.append("file", file);
  formData.append("category", validCategory);

  const res = await apiClient<{ success: boolean; data: EmployeeDocumentItem }>(
    `/employees/${employeeId}/documents`,
    {
      method: "POST",
      body: formData,
    },
  );
  return res.data;
}

export async function getEmployeeDocumentDownloadUrl(
  employeeId: string,
  documentId: string,
): Promise<string> {
  const res = await apiClient<{ success: boolean; data: { url: string } }>(
    `/employees/${employeeId}/documents/${documentId}/download`,
  );
  return res.data.url;
}

export async function deleteEmployeeDocument(
  employeeId: string,
  documentId: string,
): Promise<void> {
  await apiClient(`/employees/${employeeId}/documents/${documentId}`, {
    method: "DELETE",
  });
}
