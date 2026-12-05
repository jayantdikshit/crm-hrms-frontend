import type { QueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient";
import { ApiError } from "@/lib/error/apiError";
import { normalizeSearchTerm } from "@/hooks/useDebouncedValue";
import {
  ApproveOnboardingSchema,
  CompleteEmployeeProfileSchema,
  CreateEmployeeSchema,
  EmployeeDocumentCategorySchema,
  EssVisibleDocumentCategorySchema,
  LinkEmployeeUserSchema,
  ListMyDocumentsQuerySchema,
  RejectOnboardingSchema,
  SignedDocumentUrlSchema,
  SubmitBankDetailsSchema,
  UpdateEmployeeSchema,
  UpdateEmploymentStatusSchema,
  UploadOnboardingDocumentSchema,
} from "@/schemas/employee.schema";
import type {
  ApproveOnboardingInput,
  BankDetails,
  CompleteEmployeeProfileInput,
  CreateEmployeeInput,
  Employee,
  EmployeeDocumentCategory,
  EmployeeDocumentItem,
  EmployeePaginatedResponse,
  EmployeePaginationMeta,
  EmployeeSortField,
  EmployeeStatusHistoryItem,
  EmploymentStatus,
  EssVisibleDocumentCategory,
  InviteEmployeeResponse,
  LinkEmployeeUserInput,
  ListEmployeesQueryParams,
  ListMyDocumentsQueryParams,
  OnboardingDetailsResponse,
  OnboardingDocumentCategory,
  OwnEmployeeProfile,
  RejectOnboardingInput,
  SortOrder,
  SubmitBankDetailsInput,
  UpdateEmployeeInput,
  UpdateEmploymentStatusInput,
} from "./types";
import type { PaginatedResponse, PaginationMeta } from "../leaves/types";

export const EMPLOYEES_DEFAULT_LIMIT = 20;
export const EMPLOYEES_MAX_LIMIT = 100;
export const MY_DOCUMENTS_DEFAULT_LIMIT = 10;
export const ACTIVE_MANAGER_EMPLOYMENT_STATUSES: ReadonlyArray<EmploymentStatus> =
  ["active", "probation", "notice_period"];

const DEFAULT_META: PaginationMeta = {
  total: 0,
  page: 1,
  limit: EMPLOYEES_DEFAULT_LIMIT,
  totalPages: 0,
};

const VALID_SORT_FIELDS = new Set<EmployeeSortField>([
  "firstName",
  "employeeCode",
  "dateOfJoining",
  "createdAt",
]);

export function normalizeListEmployeesParams(
  params?: ListEmployeesQueryParams,
): ListEmployeesQueryParams {
  const page =
    params?.page !== undefined &&
    Number.isFinite(params.page) &&
    params.page >= 1
      ? Math.trunc(params.page)
      : 1;
  const rawLimit =
    params?.limit !== undefined &&
    Number.isFinite(params.limit) &&
    params.limit >= 1
      ? Math.trunc(params.limit)
      : EMPLOYEES_DEFAULT_LIMIT;
  const limit = Math.min(rawLimit, EMPLOYEES_MAX_LIMIT);

  const search = params?.search ? normalizeSearchTerm(params.search) : "";
  const departmentId = params?.departmentId?.trim() || "";
  const teamId = params?.teamId?.trim() || "";
  const branchId = params?.branchId?.trim() || "";
  const designationId = params?.designationId?.trim() || "";
  const reportingManagerId = params?.reportingManagerId?.trim() || "";
  const joiningDateFrom = params?.joiningDateFrom?.trim() || "";
  const joiningDateTo = params?.joiningDateTo?.trim() || "";
  const sortBy =
    params?.sortBy && VALID_SORT_FIELDS.has(params.sortBy)
      ? params.sortBy
      : undefined;
  const sortOrder: SortOrder | undefined =
    params?.sortOrder === "asc" || params?.sortOrder === "desc"
      ? params.sortOrder
      : undefined;

  return {
    page,
    limit,
    ...(search ? { search } : {}),
    ...(departmentId ? { departmentId } : {}),
    ...(teamId ? { teamId } : {}),
    ...(branchId ? { branchId } : {}),
    ...(designationId ? { designationId } : {}),
    ...(reportingManagerId ? { reportingManagerId } : {}),
    ...(params?.employmentType
      ? { employmentType: params.employmentType }
      : {}),
    ...(params?.employmentStatus
      ? { employmentStatus: params.employmentStatus }
      : {}),
    ...(params?.onboardingStatus
      ? { onboardingStatus: params.onboardingStatus }
      : {}),
    ...(joiningDateFrom ? { joiningDateFrom } : {}),
    ...(joiningDateTo ? { joiningDateTo } : {}),
    ...(sortBy ? { sortBy } : {}),
    ...(sortOrder ? { sortOrder } : {}),
  };
}

export function normalizeListMyDocumentsParams(
  params?: ListMyDocumentsQueryParams,
): ListMyDocumentsQueryParams {
  const page =
    params?.page !== undefined &&
    Number.isFinite(params.page) &&
    params.page >= 1
      ? Math.trunc(params.page)
      : 1;
  const rawLimit =
    params?.limit !== undefined &&
    Number.isFinite(params.limit) &&
    params.limit >= 1
      ? Math.trunc(params.limit)
      : MY_DOCUMENTS_DEFAULT_LIMIT;
  const limit = Math.min(rawLimit, EMPLOYEES_MAX_LIMIT);
  const categoryResult = params?.category
    ? EssVisibleDocumentCategorySchema.safeParse(params.category)
    : null;
  const category: EssVisibleDocumentCategory | undefined =
    categoryResult?.success ? categoryResult.data : undefined;

  return {
    page,
    limit,
    ...(category ? { category } : {}),
  };
}

export const employeeKeys = {
  all: ["employees"] as const,
  lists: () => [...employeeKeys.all, "list"] as const,
  list: (params: ListEmployeesQueryParams = {}) =>
    [...employeeKeys.lists(), normalizeListEmployeesParams(params)] as const,
  lookup: (search = "") =>
    [...employeeKeys.all, "lookup", normalizeSearchTerm(search)] as const,
  managerLookup: (search = "") =>
    [
      ...employeeKeys.all,
      "manager-lookup",
      normalizeSearchTerm(search),
    ] as const,
  detail: (id: string) => [...employeeKeys.all, "detail", id] as const,
  myOnboarding: () => [...employeeKeys.all, "my-onboarding"] as const,
  onboardingDetail: (id: string) =>
    [...employeeKeys.all, "onboarding", id] as const,
};

export async function invalidateEmployeeQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: employeeKeys.all }),
    queryClient.invalidateQueries({ queryKey: ["my-employee-profile"] }),
    queryClient.invalidateQueries({ queryKey: ["hr-users-employees"] }),
    queryClient.invalidateQueries({ queryKey: ["employees-for-docs"] }),
    queryClient.invalidateQueries({ queryKey: ["attendance-employees"] }),
    queryClient.invalidateQueries({ queryKey: ["leaves-employees"] }),
    queryClient.invalidateQueries({ queryKey: ["payroll-employees"] }),
  ]);
}

export async function invalidateOnboardingQueries(
  queryClient: QueryClient,
  employeeId?: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: employeeKeys.myOnboarding() }),
    queryClient.invalidateQueries({ queryKey: ["my-employee-profile"] }),
    queryClient.invalidateQueries({ queryKey: ["my-employee-documents"] }),
    ...(employeeId
      ? [
          queryClient.invalidateQueries({
            queryKey: employeeKeys.onboardingDetail(employeeId),
          }),
          queryClient.invalidateQueries({
            queryKey: employeeKeys.detail(employeeId),
          }),
        ]
      : []),
    queryClient.invalidateQueries({ queryKey: employeeKeys.lists() }),
    queryClient.invalidateQueries({ queryKey: ["hr-users-employees"] }),
  ]);
}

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
  options?: { signal?: AbortSignal },
): Promise<EmployeePaginatedResponse<Employee>> {
  const normalizedParams = params
    ? normalizeListEmployeesParams(params)
    : undefined;

  const res = await apiClient<{
    success: boolean;
    data: Employee[];
    meta?: EmployeePaginationMeta;
  }>("/employees", {
    params: normalizedParams
      ? {
          search: normalizedParams.search,
          departmentId: normalizedParams.departmentId,
          teamId: normalizedParams.teamId,
          branchId: normalizedParams.branchId,
          designationId: normalizedParams.designationId,
          reportingManagerId: normalizedParams.reportingManagerId,
          employmentType: normalizedParams.employmentType,
          employmentStatus: normalizedParams.employmentStatus,
          onboardingStatus: normalizedParams.onboardingStatus,
          joiningDateFrom: normalizedParams.joiningDateFrom,
          joiningDateTo: normalizedParams.joiningDateTo,
          sortBy: normalizedParams.sortBy,
          sortOrder: normalizedParams.sortOrder,
          page: normalizedParams.page,
          limit: normalizedParams.limit,
        }
      : undefined,
    signal: options?.signal,
  });

  const data = res.data || [];
  const meta: EmployeePaginationMeta = res.meta
    ? {
        total: res.meta.total ?? data.length,
        page: res.meta.page ?? normalizedParams?.page ?? 1,
        limit:
          res.meta.limit ?? normalizedParams?.limit ?? EMPLOYEES_DEFAULT_LIMIT,
        totalPages: res.meta.totalPages ?? (data.length > 0 ? 1 : 0),
        ...(res.meta.hasNextPage !== undefined
          ? { hasNextPage: res.meta.hasNextPage }
          : {}),
        ...(res.meta.hasPreviousPage !== undefined
          ? { hasPreviousPage: res.meta.hasPreviousPage }
          : {}),
      }
    : {
        total: data.length,
        page: normalizedParams?.page ?? 1,
        limit: normalizedParams?.limit ?? EMPLOYEES_DEFAULT_LIMIT,
        totalPages: data.length > 0 ? 1 : 0,
        hasNextPage: false,
        hasPreviousPage: (normalizedParams?.page ?? 1) > 1,
      };

  return { data, meta };
}

export interface EligibleManagersLookupResult {
  managers: Employee[];
  hasMore: boolean;
  totalMatching: number;
}

/**
 * Fetches active reporting-manager candidates (`active`, `probation`, `notice_period`)
 * directly via server-side `employmentStatus` filters so ineligible statuses
 * (`pending_approval`, `resigned`, `terminated`) never consume lookup page slots.
 */
export async function listEligibleManagers(
  search?: string,
  options?: { signal?: AbortSignal },
): Promise<EligibleManagersLookupResult> {
  const cleanSearch = search ? normalizeSearchTerm(search) : "";
  const responses = await Promise.all(
    ACTIVE_MANAGER_EMPLOYMENT_STATUSES.map((employmentStatus) =>
      listEmployees(
        {
          search: cleanSearch || undefined,
          employmentStatus,
          page: 1,
          limit: EMPLOYEES_MAX_LIMIT,
        },
        options,
      ),
    ),
  );

  const byId = new Map<string, Employee>();
  let totalMatching = 0;
  let hasMore = false;

  for (const res of responses) {
    totalMatching += res.meta.total;
    if (res.meta.total > res.data.length) {
      hasMore = true;
    }
    for (const emp of res.data) {
      if (!byId.has(emp.id)) {
        byId.set(emp.id, emp);
      }
    }
  }

  const managers = Array.from(byId.values()).sort((a, b) =>
    `${a.firstName} ${a.lastName}`.localeCompare(
      `${b.firstName} ${b.lastName}`,
    ),
  );

  return { managers, hasMore, totalMatching };
}

export async function getEmployees(
  params?: ListEmployeesQueryParams,
  options?: { signal?: AbortSignal },
): Promise<Employee[]> {
  const res = await listEmployees(params, options);
  return res.data;
}

export async function getEmployeeById(
  id: string,
  options?: { signal?: AbortSignal },
): Promise<Employee> {
  const res = await apiClient<{ success: boolean; data: Employee }>(
    `/employees/${id}`,
    { signal: options?.signal },
  );
  return res.data;
}

/**
 * GET /employees/me
 * Fetches own employee profile (exempt from HrmsAccessGuard, so offboarded /
 * pending-approval employees can still retrieve their lifecycle status).
 * Returns null if the authenticated user has no linked employee profile (404).
 */
export async function getMyEmployeeProfile(options?: {
  signal?: AbortSignal;
}): Promise<OwnEmployeeProfile | null> {
  try {
    const res = await apiClient<{ success: boolean; data: OwnEmployeeProfile }>(
      "/employees/me",
      { signal: options?.signal },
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
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<EmployeeStatusHistoryItem>> {
  const res = await apiClient<{
    success: boolean;
    data: EmployeeStatusHistoryItem[];
    meta?: PaginationMeta;
  }>(`/employees/${id}/status-history`, { params, signal: options?.signal });
  return { data: res.data || [], meta: res.meta || DEFAULT_META };
}

export async function getEmployeeBankDetails(
  id: string,
  options?: { signal?: AbortSignal },
): Promise<BankDetails | null> {
  const res = await apiClient<{ success: boolean; data: BankDetails | null }>(
    `/employees/${id}/bank-details`,
    { signal: options?.signal },
  );
  return res.data ?? null;
}

export async function updateEmployeeBankDetails(
  id: string,
  dto: SubmitBankDetailsInput,
): Promise<BankDetails | null> {
  const payload = SubmitBankDetailsSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: BankDetails | null }>(
    `/employees/${id}/bank-details`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data ?? null;
}

export async function inviteEmployee(
  employeeId: string,
): Promise<InviteEmployeeResponse> {
  const res = await apiClient<{
    success: boolean;
    data: InviteEmployeeResponse;
  }>(`/employees/${employeeId}/invite`, {
    method: "POST",
  });
  return res.data;
}

export async function resendEmployeeInvite(
  employeeId: string,
): Promise<InviteEmployeeResponse> {
  const res = await apiClient<{
    success: boolean;
    data: InviteEmployeeResponse;
  }>(`/employees/${employeeId}/invite/resend`, {
    method: "POST",
  });
  return res.data;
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
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<EmployeeDocumentItem>> {
  const res = await apiClient<{
    success: boolean;
    data: EmployeeDocumentItem[];
    meta?: PaginationMeta;
  }>(`/employees/${employeeId}/documents`, { params, signal: options?.signal });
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

// ── ESS MY DOCUMENTS ─────────────────────────────────────────────────────────

export async function listMyDocuments(
  params?: ListMyDocumentsQueryParams,
  options?: { signal?: AbortSignal },
): Promise<EmployeePaginatedResponse<EmployeeDocumentItem>> {
  const normalized = normalizeListMyDocumentsParams(params);
  const query = ListMyDocumentsQuerySchema.parse(normalized);

  const res = await apiClient<{
    success: boolean;
    data: EmployeeDocumentItem[];
    meta?: EmployeePaginationMeta;
  }>("/employees/me/documents", {
    params: query,
    signal: options?.signal,
  });

  const visibleDocs = (res.data || []).filter(
    (doc) => EssVisibleDocumentCategorySchema.safeParse(doc.category).success,
  );
  const page = res.meta?.page ?? query.page ?? 1;
  const limit = res.meta?.limit ?? query.limit ?? MY_DOCUMENTS_DEFAULT_LIMIT;
  const total = res.meta?.total ?? visibleDocs.length;
  const totalPages =
    res.meta?.totalPages ?? (total > 0 ? Math.ceil(total / limit) : 0);

  return {
    data: visibleDocs,
    meta: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: res.meta?.hasNextPage ?? page < totalPages,
      hasPreviousPage: res.meta?.hasPreviousPage ?? page > 1,
    },
  };
}

export async function getMyDocumentDownloadUrl(
  documentId: string,
): Promise<string> {
  const trimmedId = documentId.trim();
  if (!trimmedId) {
    throw new ApiError({
      status: 400,
      message: "Document identifier is required",
    });
  }

  const res = await apiClient<{ success: boolean; data: { url: string } }>(
    `/employees/me/documents/${encodeURIComponent(trimmedId)}/download`,
  );
  const parsed = SignedDocumentUrlSchema.parse(res.data);
  return parsed.url;
}

// ── ESS ONBOARDING ───────────────────────────────────────────────────────────

export async function getMyOnboardingDetails(options?: {
  signal?: AbortSignal;
}): Promise<OnboardingDetailsResponse> {
  const res = await apiClient<{
    success: boolean;
    data: OnboardingDetailsResponse;
  }>("/employees/me/onboarding", { signal: options?.signal });
  return res.data;
}

export async function completeMyOnboardingProfile(
  input: CompleteEmployeeProfileInput,
): Promise<OnboardingDetailsResponse> {
  const payload = CompleteEmployeeProfileSchema.parse(input);
  const res = await apiClient<{
    success: boolean;
    data: OnboardingDetailsResponse;
  }>("/employees/me/onboarding/profile", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function submitMyOnboardingBankDetails(
  input: SubmitBankDetailsInput,
): Promise<OnboardingDetailsResponse> {
  const payload = SubmitBankDetailsSchema.parse(input);
  const res = await apiClient<{
    success: boolean;
    data: OnboardingDetailsResponse;
  }>("/employees/me/onboarding/bank-details", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function uploadMyOnboardingDocument(
  file: File,
  category: OnboardingDocumentCategory,
): Promise<OnboardingDetailsResponse> {
  const parsed = UploadOnboardingDocumentSchema.parse({ category });
  const formData = new FormData();
  formData.append("file", file);
  formData.append("category", parsed.category);

  const res = await apiClient<{
    success: boolean;
    data: OnboardingDetailsResponse;
  }>("/employees/me/onboarding/documents", {
    method: "POST",
    body: formData,
  });
  return res.data;
}

export async function getMyOnboardingDocumentDownloadUrl(
  documentId: string,
): Promise<string> {
  const res = await apiClient<{ success: boolean; data: { url: string } }>(
    `/employees/me/onboarding/documents/${documentId}/download`,
  );
  return res.data.url;
}

// ── HR ONBOARDING REVIEW & VERIFICATION ──────────────────────────────────────

export async function getEmployeeOnboardingDetails(
  employeeId: string,
  options?: { signal?: AbortSignal },
): Promise<OnboardingDetailsResponse> {
  const res = await apiClient<{
    success: boolean;
    data: OnboardingDetailsResponse;
  }>(`/employees/${employeeId}/onboarding`, { signal: options?.signal });
  return res.data;
}

export async function approveEmployeeOnboarding(
  employeeId: string,
  input: ApproveOnboardingInput,
): Promise<Employee> {
  const payload = ApproveOnboardingSchema.parse(input);
  const res = await apiClient<{ success: boolean; data: Employee }>(
    `/employees/${employeeId}/onboarding/approve`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function rejectEmployeeOnboarding(
  employeeId: string,
  input: RejectOnboardingInput,
): Promise<Employee> {
  const payload = RejectOnboardingSchema.parse(input);
  const res = await apiClient<{ success: boolean; data: Employee }>(
    `/employees/${employeeId}/onboarding/reject`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}
