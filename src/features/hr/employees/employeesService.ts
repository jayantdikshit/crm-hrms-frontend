import type { QueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient";
import { ApiError } from "@/lib/error/apiError";
import { normalizeSearchTerm } from "@/hooks/useDebouncedValue";
import { invalidateManagerHierarchyLeaveCaches } from "@/features/hr/shared/hierarchyCacheInvalidation";
import {
  ApproveOnboardingSchema,
  CompleteEmployeeProfileSchema,
  CreateEmployeeSchema,
  EmployeeDocumentCategorySchema,
  EssVisibleDocumentCategorySchema,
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
  EmployeeLookupItem,
  EmployeeLookupPurpose,
  EmployeePaginatedResponse,
  EmployeePaginationMeta,
  EmployeeSortField,
  EmployeeStatusHistoryItem,
  EmploymentStatus,
  EssVisibleDocumentCategory,
  InviteEmployeeResponse,
  ListEmployeesQueryParams,
  ListMyDocumentsQueryParams,
  LookupEmployeesQueryParams,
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
export const EMPLOYEES_LOOKUP_DEFAULT_LIMIT = 25;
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

const VALID_EMPLOYMENT_STATUSES = new Set<EmploymentStatus>([
  "pending_approval",
  "active",
  "probation",
  "notice_period",
  "resigned",
  "terminated",
]);

const VALID_LOOKUP_PURPOSES = new Set<EmployeeLookupPurpose>([
  "directory",
  "linking",
  "attendance",
  "leaves",
  "payroll",
]);

export function normalizeLookupEmployeesParams(
  params?: LookupEmployeesQueryParams,
): LookupEmployeesQueryParams {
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
      : EMPLOYEES_LOOKUP_DEFAULT_LIMIT;
  const limit = Math.min(rawLimit, EMPLOYEES_MAX_LIMIT);

  const search = params?.search ? normalizeSearchTerm(params.search) : "";
  const excludeEmployeeId = params?.excludeEmployeeId?.trim() || "";
  const departmentId = params?.departmentId?.trim() || "";
  const purpose =
    params?.purpose && VALID_LOOKUP_PURPOSES.has(params.purpose)
      ? params.purpose
      : undefined;
  const employmentStatuses = params?.employmentStatuses
    ? Array.from(
        new Set(
          params.employmentStatuses.filter((s) =>
            VALID_EMPLOYMENT_STATUSES.has(s),
          ),
        ),
      ).sort()
    : undefined;

  return {
    page,
    limit,
    ...(search ? { search } : {}),
    ...(employmentStatuses && employmentStatuses.length > 0
      ? { employmentStatuses }
      : {}),
    ...(excludeEmployeeId ? { excludeEmployeeId } : {}),
    ...(departmentId ? { departmentId } : {}),
    ...(params?.unlinkedOnly !== undefined
      ? { unlinkedOnly: Boolean(params.unlinkedOnly) }
      : {}),
    ...(purpose ? { purpose } : {}),
  };
}

function normalizeEmployeePaginationMeta(
  resMeta: EmployeePaginationMeta | undefined,
  dataLength: number,
  page: number,
  limit: number,
): EmployeePaginationMeta {
  if (resMeta) {
    return {
      total: resMeta.total ?? dataLength,
      page: resMeta.page ?? page,
      limit: resMeta.limit ?? limit,
      totalPages: resMeta.totalPages ?? (dataLength > 0 ? 1 : 0),
      ...(resMeta.hasNextPage !== undefined
        ? { hasNextPage: resMeta.hasNextPage }
        : {}),
      ...(resMeta.hasPreviousPage !== undefined
        ? { hasPreviousPage: resMeta.hasPreviousPage }
        : {}),
    };
  }

  return {
    total: dataLength,
    page,
    limit,
    totalPages: dataLength > 0 ? 1 : 0,
    hasNextPage: false,
    hasPreviousPage: page > 1,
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
  lookup: (
    paramsOrSearch: string | LookupEmployeesQueryParams = "",
    userId?: string | null,
    scope?: "org" | "team" | null,
  ) =>
    typeof paramsOrSearch === "string"
      ? ([
          ...employeeKeys.all,
          "lookup",
          ...(userId !== undefined ? [userId ?? null] : []),
          ...(scope !== undefined ? [scope ?? null] : []),
          normalizeSearchTerm(paramsOrSearch),
        ] as const)
      : ([
          ...employeeKeys.all,
          "lookup",
          ...(userId !== undefined ? [userId ?? null] : []),
          ...(scope !== undefined ? [scope ?? null] : []),
          normalizeLookupEmployeesParams(paramsOrSearch),
        ] as const),
  managerLookup: (
    search = "",
    options?: {
      excludeEmployeeId?: string;
      page?: number;
      limit?: number;
    },
  ) => {
    const cleanSearch = normalizeSearchTerm(search);
    const excludeEmployeeId = options?.excludeEmployeeId?.trim() || "";
    const page =
      options?.page !== undefined &&
      Number.isFinite(options.page) &&
      options.page >= 1
        ? Math.trunc(options.page)
        : 1;
    const limit =
      options?.limit !== undefined &&
      Number.isFinite(options.limit) &&
      options.limit >= 1
        ? Math.min(Math.trunc(options.limit), EMPLOYEES_MAX_LIMIT)
        : EMPLOYEES_LOOKUP_DEFAULT_LIMIT;

    if (
      !excludeEmployeeId &&
      page === 1 &&
      limit === EMPLOYEES_LOOKUP_DEFAULT_LIMIT
    ) {
      return [...employeeKeys.all, "manager-lookup", cleanSearch] as const;
    }

    return [
      ...employeeKeys.all,
      "manager-lookup",
      cleanSearch,
      { excludeEmployeeId: excludeEmployeeId || undefined, page, limit },
    ] as const;
  },
  detail: (id: string) => [...employeeKeys.all, "detail", id] as const,
  statusHistory: (id: string, params?: { page?: number; limit?: number }) =>
    params
      ? ([...employeeKeys.all, "status-history", id, params] as const)
      : ([...employeeKeys.all, "status-history", id] as const),
  bankDetails: (id: string) =>
    [...employeeKeys.all, "bank-details", id] as const,
  documents: (id: string, params?: { page?: number; limit?: number }) =>
    params
      ? ([...employeeKeys.all, "documents", id, params] as const)
      : ([...employeeKeys.all, "documents", id] as const),
  salaryCurrent: (id: string) =>
    [...employeeKeys.all, "salary-current", id] as const,
  salaryHistory: (
    id: string,
    params?: {
      page?: number;
      limit?: number;
      sortBy?: "effectiveFrom" | "createdAt";
      sortOrder?: "asc" | "desc";
    },
  ) =>
    params
      ? ([...employeeKeys.all, "salary-history", id, params] as const)
      : ([...employeeKeys.all, "salary-history", id] as const),
  myOnboarding: (userId?: string | null) =>
    userId !== undefined
      ? ([...employeeKeys.all, "my-onboarding", userId ?? null] as const)
      : ([...employeeKeys.all, "my-onboarding"] as const),
  onboardingDetail: (id: string) =>
    [...employeeKeys.all, "onboarding", id] as const,
};

export async function invalidateEmployeeQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: employeeKeys.all }),
    queryClient.invalidateQueries({ queryKey: ["employees-for-docs"] }),
    queryClient.invalidateQueries({ queryKey: ["my-employee-profile"] }),
    queryClient.invalidateQueries({ queryKey: ["attendance-today"] }),
    queryClient.invalidateQueries({ queryKey: ["employee-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["hr-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["attendance-employees"] }),
    queryClient.invalidateQueries({ queryKey: ["leaves-employees"] }),
    queryClient.invalidateQueries({ queryKey: ["payroll-employees"] }),
    invalidateManagerHierarchyLeaveCaches(queryClient),
  ]);
}

/**
 * Targeted invalidation for employee profile/directory mutations without wiping
 * unrelated employee tab caches (bank, documents, salary) or other modules.
 */
export async function invalidateEmployeeDetailAndDirectory(
  queryClient: QueryClient,
  employeeId?: string,
): Promise<void> {
  await Promise.all([
    ...(employeeId
      ? [
          queryClient.invalidateQueries({
            queryKey: employeeKeys.detail(employeeId),
          }),
          queryClient.invalidateQueries({
            queryKey: employeeKeys.onboardingDetail(employeeId),
          }),
        ]
      : []),
    queryClient.invalidateQueries({ queryKey: employeeKeys.lists() }),
    queryClient.invalidateQueries({ queryKey: [...employeeKeys.all, "lookup"] }),
    queryClient.invalidateQueries({
      queryKey: [...employeeKeys.all, "manager-lookup"],
    }),
    queryClient.invalidateQueries({ queryKey: ["employees-for-docs"] }),
    queryClient.invalidateQueries({ queryKey: ["my-employee-profile"] }),
    queryClient.invalidateQueries({ queryKey: ["attendance-today"] }),
    queryClient.invalidateQueries({ queryKey: ["employee-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["hr-dashboard"] }),
    invalidateManagerHierarchyLeaveCaches(queryClient),
  ]);
}

export async function invalidateEmployeeStatusQueries(
  queryClient: QueryClient,
  employeeId: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: employeeKeys.statusHistory(employeeId),
    }),
    invalidateEmployeeDetailAndDirectory(queryClient, employeeId),
  ]);
}

export async function invalidateEmployeeBankQueries(
  queryClient: QueryClient,
  employeeId: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: employeeKeys.bankDetails(employeeId),
    }),
    queryClient.invalidateQueries({
      queryKey: employeeKeys.detail(employeeId),
    }),
    queryClient.invalidateQueries({
      queryKey: employeeKeys.onboardingDetail(employeeId),
    }),
  ]);
}

export async function invalidateEmployeeDocumentQueries(
  queryClient: QueryClient,
  employeeId: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: employeeKeys.documents(employeeId),
    }),
    queryClient.invalidateQueries({
      queryKey: employeeKeys.detail(employeeId),
    }),
    queryClient.invalidateQueries({
      queryKey: employeeKeys.onboardingDetail(employeeId),
    }),
  ]);
}

export async function invalidateEmployeeSalaryQueries(
  queryClient: QueryClient,
  employeeId: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: employeeKeys.salaryCurrent(employeeId),
    }),
    queryClient.invalidateQueries({
      queryKey: employeeKeys.salaryHistory(employeeId),
    }),
    queryClient.invalidateQueries({ queryKey: ["my-salary"] }),
    queryClient.invalidateQueries({
      queryKey: ["payroll-periods", "review-summary"],
    }),
    queryClient.invalidateQueries({
      queryKey: ["payroll-periods", "attendance-summary"],
    }),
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
          queryClient.invalidateQueries({
            queryKey: employeeKeys.documents(employeeId),
          }),
          queryClient.invalidateQueries({
            queryKey: employeeKeys.bankDetails(employeeId),
          }),
        ]
      : []),
    queryClient.invalidateQueries({ queryKey: employeeKeys.lists() }),
    queryClient.invalidateQueries({ queryKey: ["manager-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["hr-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["employee-dashboard"] }),
  ]);
}

function toIsoDate(value: string): string {
  return new Date(value).toISOString();
}

export function buildCreateEmployeePayload(input: CreateEmployeeInput) {
  const parsed = CreateEmployeeSchema.parse(input);
  return {
    employeeCode: parsed.employeeCode,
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
    ...(parsed.isRemoteAllowed !== undefined
      ? { isRemoteAllowed: parsed.isRemoteAllowed }
      : {}),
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
    ...(parsed.isRemoteAllowed !== undefined
      ? { isRemoteAllowed: parsed.isRemoteAllowed }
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
  const meta = normalizeEmployeePaginationMeta(
    res.meta,
    data.length,
    normalizedParams?.page ?? 1,
    normalizedParams?.limit ?? EMPLOYEES_DEFAULT_LIMIT,
  );

  return { data, meta };
}

/**
 * GET /employees/lookup
 * Lightweight server-side paginated lookup for dropdowns and pickers.
 */
export async function lookupEmployees(
  params?: LookupEmployeesQueryParams,
  options?: { signal?: AbortSignal },
): Promise<EmployeePaginatedResponse<EmployeeLookupItem>> {
  const normalizedParams = normalizeLookupEmployeesParams(params);
  const page = normalizedParams.page ?? 1;
  const limit = normalizedParams.limit ?? EMPLOYEES_LOOKUP_DEFAULT_LIMIT;

  const res = await apiClient<{
    success: boolean;
    data: EmployeeLookupItem[];
    meta?: EmployeePaginationMeta;
  }>("/employees/lookup", {
    params: {
      search: normalizedParams.search,
      employmentStatuses: normalizedParams.employmentStatuses?.join(","),
      excludeEmployeeId: normalizedParams.excludeEmployeeId,
      departmentId: normalizedParams.departmentId,
      unlinkedOnly:
        normalizedParams.unlinkedOnly !== undefined
          ? String(normalizedParams.unlinkedOnly)
          : undefined,
      purpose: normalizedParams.purpose,
      page,
      limit,
    },
    signal: options?.signal,
  });

  const data = (res.data || []).map((item) => {
    const resolvedId = item.id || item.employeeId;
    return {
      ...item,
      id: resolvedId,
      employeeId: item.employeeId || resolvedId,
    };
  });
  const meta = normalizeEmployeePaginationMeta(
    res.meta,
    data.length,
    page,
    limit,
  );

  return { data, meta };
}

export interface EligibleManagersLookupResult {
  managers: EmployeeLookupItem[];
  hasMore: boolean;
  totalMatching: number;
  page: number;
  limit: number;
  totalPages: number;
}

/**
 * Fetches active reporting-manager candidates (`active`, `probation`, `notice_period`)
 * in a single lightweight `/employees/lookup` request.
 */
export async function listEligibleManagers(
  search?: string,
  options?: {
    signal?: AbortSignal;
    excludeEmployeeId?: string;
    page?: number;
    limit?: number;
  },
): Promise<EligibleManagersLookupResult> {
  const cleanSearch = search ? normalizeSearchTerm(search) : "";
  const page =
    options?.page !== undefined &&
    Number.isFinite(options.page) &&
    options.page >= 1
      ? Math.trunc(options.page)
      : 1;
  const limit =
    options?.limit !== undefined &&
    Number.isFinite(options.limit) &&
    options.limit >= 1
      ? Math.min(Math.trunc(options.limit), EMPLOYEES_MAX_LIMIT)
      : EMPLOYEES_LOOKUP_DEFAULT_LIMIT;

  const res = await lookupEmployees(
    {
      search: cleanSearch || undefined,
      employmentStatuses: [...ACTIVE_MANAGER_EMPLOYMENT_STATUSES],
      excludeEmployeeId: options?.excludeEmployeeId,
      page,
      limit,
    },
    { signal: options?.signal },
  );

  const byId = new Map<string, EmployeeLookupItem>();
  for (const emp of res.data) {
    if (!byId.has(emp.id)) {
      byId.set(emp.id, emp);
    }
  }

  const managers = Array.from(byId.values());
  const totalMatching = res.meta.total ?? managers.length;
  const hasMore =
    typeof res.meta.hasNextPage === "boolean"
      ? res.meta.hasNextPage
      : page * limit < totalMatching;

  return {
    managers,
    hasMore,
    totalMatching,
    page: res.meta.page ?? page,
    limit: res.meta.limit ?? limit,
    totalPages: res.meta.totalPages ?? (totalMatching > 0 ? 1 : 0),
  };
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


// ── EMPLOYEE DOCUMENTS ──────────────────────────────────────────────────────

export async function listEmployeeDocuments(
  employeeId: string,
  params?: {
    page?: number;
    limit?: number;
    category?: EmployeeDocumentCategory | "ALL";
  },
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<EmployeeDocumentItem>> {
  const page =
    params?.page !== undefined &&
    Number.isFinite(params.page) &&
    params.page >= 1
      ? Math.trunc(params.page)
      : 1;
  const limit =
    params?.limit !== undefined &&
    Number.isFinite(params.limit) &&
    params.limit >= 1
      ? Math.min(EMPLOYEES_MAX_LIMIT, Math.trunc(params.limit))
      : EMPLOYEES_DEFAULT_LIMIT;
  const category =
    params?.category && params.category !== "ALL"
      ? EmployeeDocumentCategorySchema.parse(params.category)
      : undefined;

  const queryParams: {
    page: number;
    limit: number;
    category?: EmployeeDocumentCategory;
  } = {
    page,
    limit,
    ...(category ? { category } : {}),
  };

  const res = await apiClient<{
    success: boolean;
    data: EmployeeDocumentItem[];
    meta?: PaginationMeta;
  }>(`/employees/${employeeId}/documents`, {
    params: queryParams,
    signal: options?.signal,
  });
  const items = res.data || [];
  const total = res.meta?.total ?? items.length;
  const totalPages =
    res.meta?.totalPages ?? (total > 0 ? Math.ceil(total / limit) : 0);
  return {
    data: items,
    meta: res.meta ?? {
      total,
      page,
      limit,
      totalPages,
    },
  };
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

// ── EMPLOYEE TRANSFER & DIRECT REPORT HANDOVER ───────────────────────────────

export interface TransferEmployeePayload {
  toDepartmentId?: string;
  toTeamId?: string | null;
  toBranchId?: string;
  toDesignationId?: string;
  toReportingManagerId?: string | null;
  toRoleIds?: string[];
  effectiveDate?: string;
  reason: string;
  preserveHistoricalOwnership?: boolean;
}

export interface ReassignDirectReportsPayload {
  targetManagerId: string;
  employeeIds?: string[];
  reason?: string;
}

export interface EmployeeTransferHistoryRecord {
  _id: string;
  employeeId: string;
  fromDepartmentId: string | null;
  toDepartmentId: string | null;
  fromTeamId: string | null;
  toTeamId: string | null;
  fromBranchId: string | null;
  toBranchId: string | null;
  fromDesignationId: string | null;
  toDesignationId: string | null;
  fromReportingManagerId: string | null;
  toReportingManagerId: string | null;
  fromRoleIds: string[];
  toRoleIds: string[];
  effectiveDate: string;
  reason: string;
  transferredBy: string;
  ownershipPreserved: boolean;
  createdAt?: string;
}

export async function transferEmployee(
  employeeId: string,
  payload: TransferEmployeePayload,
): Promise<Employee> {
  const res = await apiClient<{ success: boolean; data: Employee }>(
    `/employees/${employeeId}/transfer`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function reassignDirectReports(
  managerEmployeeId: string,
  payload: ReassignDirectReportsPayload,
): Promise<{ reassignedCount: number; targetManagerId: string }> {
  const res = await apiClient<{
    success: boolean;
    data: { reassignedCount: number; targetManagerId: string };
  }>(`/employees/${managerEmployeeId}/reassign-reports`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function getEmployeeTransferHistory(
  employeeId: string,
): Promise<EmployeeTransferHistoryRecord[]> {
  const res = await apiClient<{
    success: boolean;
    data: EmployeeTransferHistoryRecord[];
  }>(`/employees/${employeeId}/transfer-history`);
  return res.data ?? [];
}
