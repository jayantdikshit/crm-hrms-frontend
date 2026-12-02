import { apiClient } from "@/lib/api/apiClient";
import type {
  BankDetails,
  CreateEmployeeInput,
  Employee,
  EmployeeDocumentCategory,
  EmployeeDocumentItem,
  EmployeeStatusHistoryItem,
} from "./types";
import type { PaginatedResponse } from "../leaves/types";

const DEFAULT_META = { total: 0, page: 1, limit: 20, totalPages: 1 };

function sanitizeEmployeePayload(input: Partial<CreateEmployeeInput>): Record<string, any> {
  const payload: Record<string, any> = {};

  if (input.firstName !== undefined) payload.firstName = input.firstName.trim();
  if (input.lastName !== undefined) payload.lastName = input.lastName.trim();
  if (input.workEmail !== undefined) payload.workEmail = input.workEmail.trim().toLowerCase();
  if (input.departmentId !== undefined) payload.departmentId = input.departmentId;
  if (input.designationId !== undefined) payload.designationId = input.designationId;
  if (input.branchId !== undefined) payload.branchId = input.branchId;
  if (input.employmentType !== undefined) payload.employmentType = input.employmentType;
  if (input.employmentStatus !== undefined) payload.employmentStatus = input.employmentStatus;

  if (input.dateOfJoining) {
    payload.dateOfJoining = new Date(input.dateOfJoining).toISOString();
  }
  if (input.dateOfBirth && input.dateOfBirth.trim()) {
    payload.dateOfBirth = new Date(input.dateOfBirth).toISOString();
  }
  if (input.phoneNumber && input.phoneNumber.trim()) {
    payload.phoneNumber = input.phoneNumber.trim();
  }
  if (input.teamId && input.teamId.trim()) {
    payload.teamId = input.teamId.trim();
  }
  if (input.reportingManagerId && input.reportingManagerId.trim()) {
    payload.reportingManagerId = input.reportingManagerId.trim();
  }
  if (input.emergencyContact?.name?.trim() && input.emergencyContact?.phoneNumber?.trim()) {
    payload.emergencyContact = {
      name: input.emergencyContact.name.trim(),
      relationship: input.emergencyContact.relationship?.trim() || "Family",
      phoneNumber: input.emergencyContact.phoneNumber.trim(),
    };
  }
  if (
    input.bankDetails?.bankName?.trim() &&
    input.bankDetails?.accountNumber?.trim() &&
    input.bankDetails?.ifscCode?.trim()
  ) {
    payload.bankDetails = {
      bankName: input.bankDetails.bankName.trim(),
      accountNumber: input.bankDetails.accountNumber.trim(),
      ifscCode: input.bankDetails.ifscCode.trim().toUpperCase(),
      branchName: input.bankDetails.branchName?.trim() || undefined,
    };
  }
  if (input.skills && input.skills.length > 0) {
    payload.skills = input.skills;
  }
  if (input.certifications && input.certifications.length > 0) {
    payload.certifications = input.certifications;
  }

  return payload;
}

export async function listEmployees(params?: {
  search?: string;
  departmentId?: string;
  teamId?: string;
  branchId?: string;
  employmentStatus?: string;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<Employee>> {
  const res = await apiClient<{ success: boolean; data: Employee[]; meta?: any }>("/employees", {
    params,
  });
  return { data: res.data || [], meta: res.meta || DEFAULT_META };
}

export async function getEmployees(params?: Record<string, any>): Promise<Employee[]> {
  const res = await listEmployees(params);
  return res.data;
}

export async function getEmployeeById(id: string): Promise<Employee> {
  const res = await apiClient<{ success: boolean; data: Employee }>(`/employees/${id}`);
  return res.data;
}

export async function createEmployee(input: CreateEmployeeInput): Promise<Employee> {
  const res = await apiClient<{ success: boolean; data: Employee }>("/employees", {
    method: "POST",
    body: JSON.stringify(sanitizeEmployeePayload(input)),
  });
  return res.data;
}

export async function updateEmployee(
  id: string,
  input: Partial<CreateEmployeeInput>
): Promise<Employee> {
  const res = await apiClient<{ success: boolean; data: Employee }>(`/employees/${id}`, {
    method: "PATCH",
    body: JSON.stringify(sanitizeEmployeePayload(input)),
  });
  return res.data;
}

export async function deleteEmployee(id: string): Promise<void> {
  await apiClient(`/employees/${id}`, { method: "DELETE" });
}

export async function updateEmployeeStatus(
  id: string,
  dto: {
    employmentStatus: "active" | "probation" | "notice_period" | "terminated" | "resigned";
    reason?: string;
  }
): Promise<Employee> {
  const res = await apiClient<{ success: boolean; data: Employee }>(`/employees/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify(dto),
  });
  return res.data;
}

export async function getEmployeeStatusHistory(
  id: string,
  params?: { page?: number; limit?: number }
): Promise<PaginatedResponse<EmployeeStatusHistoryItem>> {
  const res = await apiClient<{
    success: boolean;
    data: EmployeeStatusHistoryItem[];
    meta?: any;
  }>(`/employees/${id}/status-history`, { params });
  return { data: res.data || [], meta: res.meta || DEFAULT_META };
}

export async function getEmployeeBankDetails(id: string): Promise<BankDetails | null> {
  const res = await apiClient<{ success: boolean; data: BankDetails | null }>(
    `/employees/${id}/bank-details`
  );
  return res.data ?? null;
}

export async function linkEmployeeUser(
  employeeId: string,
  userId: string,
  reassign = false
): Promise<Employee> {
  const res = await apiClient<{ success: boolean; data: Employee }>(
    `/employees/${employeeId}/link-user`,
    {
      method: "POST",
      body: JSON.stringify({ userId, reassign }),
    }
  );
  return res.data;
}

export async function unlinkEmployeeUserById(employeeId: string): Promise<Employee> {
  const res = await apiClient<{ success: boolean; data: Employee }>(
    `/employees/${employeeId}/unlink-user`,
    { method: "POST" }
  );
  return res.data;
}

// ── EMPLOYEE DOCUMENTS ──────────────────────────────────────────────────────

export async function listEmployeeDocuments(
  employeeId: string,
  params?: { page?: number; limit?: number }
): Promise<PaginatedResponse<EmployeeDocumentItem>> {
  const res = await apiClient<{
    success: boolean;
    data: EmployeeDocumentItem[];
    meta?: any;
  }>(`/employees/${employeeId}/documents`, { params });
  return { data: res.data || [], meta: res.meta || DEFAULT_META };
}

export async function uploadEmployeeDocument(
  employeeId: string,
  file: File,
  category: EmployeeDocumentCategory
): Promise<EmployeeDocumentItem> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("category", category);

  const res = await apiClient<{ success: boolean; data: EmployeeDocumentItem }>(
    `/employees/${employeeId}/documents`,
    {
      method: "POST",
      body: formData,
    }
  );
  return res.data;
}

export async function getEmployeeDocumentDownloadUrl(
  employeeId: string,
  documentId: string
): Promise<string> {
  const res = await apiClient<{ success: boolean; data: { url: string } }>(
    `/employees/${employeeId}/documents/${documentId}/download`
  );
  return res.data.url;
}

export async function deleteEmployeeDocument(
  employeeId: string,
  documentId: string
): Promise<void> {
  await apiClient(`/employees/${employeeId}/documents/${documentId}`, {
    method: "DELETE",
  });
}
