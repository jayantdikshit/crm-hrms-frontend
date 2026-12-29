import type { QueryClient } from "@tanstack/react-query";
import type { EmployeeSummary } from "@/features/hr/employees/types";
import { apiClient } from "@/lib/api/apiClient";
import { getErrorStatus } from "@/lib/error/apiError";
import { resolveOrgPaginationMeta } from "@/features/hr/shared/orgQueryParams";
import { COMP_OFF_TEAM_LISTS_QUERY_KEY } from "@/features/hr/shared/hierarchyCacheInvalidation";
import {
  ClaimCompOffSchema,
  normalizeCompOffQueryParams,
  ReviewCompOffSchema,
  UpdateCompOffConfigSchema,
} from "@/schemas/comp-off.schema";
import {
  CreateHolidaySchema,
  normalizeHolidayQueryParams,
  UpdateHolidaySchema,
} from "@/schemas/holiday.schema";
import {
  CreateLeaveTypeSchema,
  normalizeLeaveTypeQueryParams,
  UpdateLeaveTypeSchema,
  UpdateLeaveTypeStatusSchema,
} from "@/schemas/leave-type.schema";
import {
  AdjustBalanceFormSchema,
  AllocateBalanceFormSchema,
  ApplyLeaveSchema,
  ApproveLeaveSchema,
  CancelLeaveSchema,
  normalizeLeaveRequestsQueryParams,
  normalizeLeaveTransactionsQueryParams,
  normalizePendingApprovalsQueryParams,
  ProcessCarryForwardSchema,
  ReconcileLeaveSchema,
  RejectLeaveSchema,
} from "@/schemas/leave.schema";
import type {
  AdjustLeaveBalanceInput,
  AllocateLeaveInput,
  ApplyLeaveInput,
  ClaimCompOffInput,
  CompOffConfigItem,
  CompOffItem,
  CreateHolidayInput,
  CreateLeaveTypeInput,
  HalfDaySession,
  HolidayItem,
  HolidayType,
  LeaveBalanceItem,
  LeaveRequestItem,
  LeaveTransactionItem,
  EssLeaveTypeItem,
  LeaveTypeItem,
  ListCompOffQueryParams,
  ListHolidaysQueryParams,
  ListLeaveTypesQueryParams,
  PaginatedResponse,
  PaginationMeta,
  ProcessCarryForwardInput,
  ReconcileLeaveInput,
  ReviewCompOffInput,
  UpdateCompOffConfigInput,
  UpdateHolidayInput,
  UpdateLeaveTypeInput,
} from "./types";

export interface TeamCalendarMember {
  _id?: string;
  id?: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
}

export interface LeaveCalendarData {
  employeeId?: string;
  managerId?: string;
  startDate?: string;
  endDate?: string;
  teamMembers?: TeamCalendarMember[];
  leaves: Array<{
    id?: string;
    _id?: string;
    employeeName?: string;
    employeeId?: string;
    employee?: EmployeeSummary;
    leaveTypeSnapshot?: { name?: string; code?: string };
    code?: string;
    startDate?: string;
    endDate?: string;
    totalDays?: number;
    isHalfDay?: boolean;
    halfDaySession?: HalfDaySession | null;
    status?: string;
    yearBreakdown?: Array<{ year: number; days: number }>;
  }>;
  holidays: Array<{
    id?: string;
    _id?: string;
    name?: string;
    date?: string;
    type?: HolidayType | string;
    description?: string;
  }>;
}

export const leaveKeys = {
  all: ["leaves"] as const,
  myBalances: (userId?: string | null, year?: number) =>
    ["my-leave-balances", userId ?? null, year ?? null] as const,
  myTransactions: (userId?: string | null, params?: Record<string, unknown>) =>
    [
      "my-leave-transactions",
      userId ?? null,
      normalizeLeaveTransactionsQueryParams(params as never),
    ] as const,
  myRequests: (userId?: string | null, params?: Record<string, unknown>) =>
    [
      "my-leave-requests",
      userId ?? null,
      normalizeLeaveRequestsQueryParams(params as never),
    ] as const,
  requestDetail: (id: string, userId?: string | null) =>
    userId !== undefined
      ? (["leave-request-detail", id, userId ?? null] as const)
      : (["leave-request-detail", id] as const),
  myCalendar: (
    userId: string | null | undefined,
    params: { startDate: string; endDate: string },
  ) => ["leave-calendar", "me", userId ?? null, params] as const,
};

export async function invalidateLeaveEssQueries(
  queryClient: QueryClient,
  options?: { requestId?: string; includeCompOff?: boolean },
): Promise<void> {
  const tasks: Promise<unknown>[] = [
    queryClient.invalidateQueries({ queryKey: ["my-leave-balances"] }),
    queryClient.invalidateQueries({ queryKey: ["my-leave-transactions"] }),
    queryClient.invalidateQueries({ queryKey: ["my-leave-requests"] }),
    queryClient.invalidateQueries({ queryKey: ["pending-leave-approvals"] }),
    queryClient.invalidateQueries({ queryKey: ["org-leave-requests"] }),
    queryClient.invalidateQueries({ queryKey: ["emp-leave-balances"] }),
    queryClient.invalidateQueries({ queryKey: ["emp-leave-transactions"] }),
    queryClient.invalidateQueries({ queryKey: ["leave-calendar"] }),
    queryClient.invalidateQueries({ queryKey: ["attendance-calendar"] }),
    queryClient.invalidateQueries({ queryKey: ["attendance-summary"] }),
    queryClient.invalidateQueries({ queryKey: ["attendance-reports"] }),
    queryClient.invalidateQueries({ queryKey: ["attendance-today"] }),
    queryClient.invalidateQueries({
      queryKey: ["payroll-periods", "attendance-summary"],
    }),
    queryClient.invalidateQueries({ queryKey: ["employee-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["manager-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["hr-dashboard"] }),
  ];
  if (options?.requestId) {
    tasks.push(
      queryClient.invalidateQueries({
        queryKey: leaveKeys.requestDetail(options.requestId),
      }),
    );
  }
  if (options?.includeCompOff) {
    tasks.push(invalidateCompOffQueries(queryClient, { scope: "ess" }));
  }
  await Promise.all(tasks);
}

// ── 1. LEAVE TYPES ──────────────────────────────────────────────────────────

export const leaveTypeKeys = {
  all: ["leave-types"] as const,
  lists: () => [...leaveTypeKeys.all, "list"] as const,
  list: (params: ListLeaveTypesQueryParams) =>
    [...leaveTypeKeys.lists(), normalizeLeaveTypeQueryParams(params)] as const,
  myApplicable: (userId?: string | null) =>
    [...leaveTypeKeys.all, "me", userId ?? null] as const,
  details: () => [...leaveTypeKeys.all, "detail"] as const,
  detail: (id: string) => [...leaveTypeKeys.details(), id] as const,
};

export async function invalidateLeaveTypeQueries(
  queryClient: QueryClient,
  id?: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: leaveTypeKeys.lists() }),
    queryClient.invalidateQueries({ queryKey: [...leaveTypeKeys.all, "me"] }),
    queryClient.invalidateQueries({ queryKey: leaveTypeKeys.all, exact: true }),
    queryClient.invalidateQueries({ queryKey: ["comp-off", "config"] }),
    queryClient.invalidateQueries({ queryKey: ["hr-dashboard"] }),
    ...(id
      ? [queryClient.invalidateQueries({ queryKey: leaveTypeKeys.detail(id) })]
      : []),
  ]);
}

export async function listLeaveTypes(
  params?: ListLeaveTypesQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<LeaveTypeItem>> {
  const normalized = normalizeLeaveTypeQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: LeaveTypeItem[];
    meta?: PaginationMeta;
  }>("/leaves/types", { params: normalized, signal: options?.signal });
  const data = res.data || [];
  return {
    data,
    meta: resolveOrgPaginationMeta(res.meta, data.length, normalized),
  };
}

export async function getMyApplicableLeaveTypes(options?: {
  signal?: AbortSignal;
}): Promise<EssLeaveTypeItem[]> {
  const res = await apiClient<{
    success: boolean;
    data: EssLeaveTypeItem[];
  }>("/leaves/types/me", { signal: options?.signal });
  return res.data || [];
}

export async function getLeaveTypeById(
  id: string,
  options?: { signal?: AbortSignal },
): Promise<LeaveTypeItem> {
  const res = await apiClient<{ success: boolean; data: LeaveTypeItem }>(
    `/leaves/types/${id}`,
    { signal: options?.signal },
  );
  return res.data;
}

export async function createLeaveType(
  dto: CreateLeaveTypeInput,
): Promise<LeaveTypeItem> {
  const payload = CreateLeaveTypeSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: LeaveTypeItem }>(
    "/leaves/types",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function updateLeaveType(
  id: string,
  dto: UpdateLeaveTypeInput,
): Promise<LeaveTypeItem> {
  const payload = UpdateLeaveTypeSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: LeaveTypeItem }>(
    `/leaves/types/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function toggleLeaveTypeStatus(
  id: string,
  isActive?: boolean,
): Promise<LeaveTypeItem> {
  const payload = UpdateLeaveTypeStatusSchema.parse(
    isActive === undefined ? {} : { isActive },
  );
  const res = await apiClient<{ success: boolean; data: LeaveTypeItem }>(
    `/leaves/types/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function deleteLeaveType(id: string): Promise<void> {
  await apiClient(`/leaves/types/${id}`, { method: "DELETE" });
}

// ── 2. HOLIDAYS ─────────────────────────────────────────────────────────────

export const holidayKeys = {
  all: ["holidays"] as const,
  lists: () => [...holidayKeys.all, "list"] as const,
  list: (params: ListHolidaysQueryParams) =>
    [...holidayKeys.lists(), normalizeHolidayQueryParams(params)] as const,
  details: () => [...holidayKeys.all, "detail"] as const,
  detail: (id: string) => [...holidayKeys.details(), id] as const,
};

export async function invalidateHolidayQueries(
  queryClient: QueryClient,
  id?: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: holidayKeys.lists() }),
    queryClient.invalidateQueries({ queryKey: ["leave-calendar"] }),
    queryClient.invalidateQueries({ queryKey: ["employee-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["manager-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["hr-dashboard"] }),
    ...(id
      ? [queryClient.invalidateQueries({ queryKey: holidayKeys.detail(id) })]
      : []),
  ]);
}

export async function listHolidays(
  params?: ListHolidaysQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<HolidayItem>> {
  const normalized = normalizeHolidayQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: HolidayItem[];
    meta?: PaginationMeta;
  }>("/leaves/holidays", { params: normalized, signal: options?.signal });
  const data = res.data || [];
  return {
    data,
    meta: resolveOrgPaginationMeta(res.meta, data.length, normalized),
  };
}

export async function getHolidayById(
  id: string,
  options?: { signal?: AbortSignal },
): Promise<HolidayItem> {
  const res = await apiClient<{ success: boolean; data: HolidayItem }>(
    `/leaves/holidays/${id}`,
    { signal: options?.signal },
  );
  return res.data;
}

export async function createHoliday(
  dto: CreateHolidayInput,
): Promise<HolidayItem> {
  const payload = CreateHolidaySchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: HolidayItem }>(
    "/leaves/holidays",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function updateHoliday(
  id: string,
  dto: UpdateHolidayInput,
): Promise<HolidayItem> {
  const payload = UpdateHolidaySchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: HolidayItem }>(
    `/leaves/holidays/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function deleteHoliday(id: string): Promise<void> {
  await apiClient(`/leaves/holidays/${id}`, { method: "DELETE" });
}

// ── 3. BALANCES & TRANSACTIONS ──────────────────────────────────────────────

export async function getMyLeaveBalances(
  year?: number,
  options?: { signal?: AbortSignal },
): Promise<LeaveBalanceItem[]> {
  try {
    const res = await apiClient<{ success: boolean; data: LeaveBalanceItem[] }>(
      "/leaves/balances/me",
      {
        params: year ? { year } : undefined,
        signal: options?.signal,
      },
    );
    return res.data || [];
  } catch (err: unknown) {
    if (getErrorStatus(err) === 404) return [];
    throw err;
  }
}

export async function getEmployeeLeaveBalances(
  employeeId: string,
  year?: number,
  options?: { signal?: AbortSignal },
): Promise<LeaveBalanceItem[]> {
  const res = await apiClient<{ success: boolean; data: LeaveBalanceItem[] }>(
    `/leaves/balances/employees/${employeeId}`,
    {
      params: year ? { year } : undefined,
      signal: options?.signal,
    },
  );
  return res.data || [];
}

export async function allocateLeaveBalance(
  dto: AllocateLeaveInput,
): Promise<LeaveBalanceItem[]> {
  const parsed = AllocateBalanceFormSchema.parse(dto);
  const payload: AllocateLeaveInput = {
    employeeId: parsed.employeeId,
    leaveTypeId: parsed.leaveTypeId,
    year: parsed.year,
    days: parsed.days,
    carriedForwardDays: parsed.carriedForwardDays,
    ...(parsed.isProRata ? { isProRata: true } : {}),
    ...(parsed.remarks ? { remarks: parsed.remarks } : {}),
  };
  const res = await apiClient<{ success: boolean; data: LeaveBalanceItem[] }>(
    "/leaves/balances/allocate",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data || [];
}

export async function adjustLeaveBalance(
  dto: AdjustLeaveBalanceInput,
): Promise<LeaveBalanceItem> {
  const payload = AdjustBalanceFormSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: LeaveBalanceItem }>(
    "/leaves/balances/adjust",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function processCarryForward(
  dto: ProcessCarryForwardInput,
): Promise<Record<string, unknown>> {
  const payload = ProcessCarryForwardSchema.parse(dto);
  const res = await apiClient<{
    success: boolean;
    data: Record<string, unknown>;
  }>("/leaves/balances/carry-forward", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.data;
}

interface RawLeaveTransaction {
  id?: string;
  _id?: string;
  employeeId?: string;
  leaveTypeId?: string;
  year?: number;
  transactionType?: string;
  days?: number;
  previousAvailable?: number;
  newAvailable?: number;
  referenceId?: string | null;
  referenceType?: string;
  remarks?: string;
  actorId?: string;
  createdAt?: string;
}

function normalizeLeaveTransaction(
  raw: RawLeaveTransaction,
): LeaveTransactionItem {
  return {
    id: String(raw.id || raw._id || ""),
    employeeId: String(raw.employeeId || ""),
    leaveTypeId: String(raw.leaveTypeId || ""),
    year: Number(raw.year || 0),
    transactionType: String(raw.transactionType || ""),
    days: Number(raw.days || 0),
    previousAvailable: Number(raw.previousAvailable || 0),
    newAvailable: Number(raw.newAvailable || 0),
    referenceId: raw.referenceId ? String(raw.referenceId) : null,
    ...(raw.referenceType !== undefined
      ? { referenceType: raw.referenceType }
      : {}),
    ...(raw.remarks !== undefined ? { remarks: raw.remarks } : {}),
    actorId: String(raw.actorId || ""),
    ...(raw.createdAt !== undefined ? { createdAt: raw.createdAt } : {}),
  };
}

export async function getMyLeaveTransactions(
  params?: {
    year?: number;
    leaveTypeId?: string;
    transactionType?: string;
    page?: number;
    limit?: number;
  },
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<LeaveTransactionItem>> {
  const normalized = normalizeLeaveTransactionsQueryParams(params as never);
  try {
    const res = await apiClient<{
      success: boolean;
      data: RawLeaveTransaction[];
      meta?: PaginationMeta;
    }>("/leaves/balances/me/transactions", {
      params: normalized,
      signal: options?.signal,
    });
    const data = (res.data || []).map(normalizeLeaveTransaction);
    return {
      data,
      meta: resolveOrgPaginationMeta(res.meta, data.length, normalized),
    };
  } catch (err: unknown) {
    if (getErrorStatus(err) === 404) {
      return {
        data: [],
        meta: resolveOrgPaginationMeta(undefined, 0, normalized),
      };
    }
    throw err;
  }
}

export async function getEmployeeLeaveTransactions(
  employeeId: string,
  params?: {
    year?: number;
    leaveTypeId?: string;
    transactionType?: string;
    page?: number;
    limit?: number;
  },
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<LeaveTransactionItem>> {
  const normalized = normalizeLeaveTransactionsQueryParams(params as never);
  const res = await apiClient<{
    success: boolean;
    data: RawLeaveTransaction[];
    meta?: PaginationMeta;
  }>(`/leaves/balances/employees/${employeeId}/transactions`, {
    params: normalized,
    signal: options?.signal,
  });
  const data = (res.data || []).map(normalizeLeaveTransaction);
  return {
    data,
    meta: resolveOrgPaginationMeta(res.meta, data.length, normalized),
  };
}

// ── 4. LEAVE REQUESTS & APPROVALS ───────────────────────────────────────────

export async function applyLeave(
  dto: ApplyLeaveInput,
): Promise<LeaveRequestItem> {
  const payload = ApplyLeaveSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: LeaveRequestItem }>(
    "/leaves/requests",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function getMyLeaveRequests(
  params?: {
    status?: string;
    leaveTypeId?: string;
    startDate?: string;
    endDate?: string;
    year?: number;
    page?: number;
    limit?: number;
  },
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<LeaveRequestItem>> {
  const normalized = normalizeLeaveRequestsQueryParams(params as never);
  try {
    const res = await apiClient<{
      success: boolean;
      data: LeaveRequestItem[];
      meta?: PaginationMeta;
    }>("/leaves/requests/me", {
      params: normalized,
      signal: options?.signal,
    });
    const data = res.data || [];
    return {
      data,
      meta: resolveOrgPaginationMeta(res.meta, data.length, normalized),
    };
  } catch (err: unknown) {
    if (getErrorStatus(err) === 404) {
      return {
        data: [],
        meta: resolveOrgPaginationMeta(undefined, 0, normalized),
      };
    }
    throw err;
  }
}

export async function getLeaveRequestById(
  id: string,
  options?: { signal?: AbortSignal },
): Promise<LeaveRequestItem> {
  const res = await apiClient<{ success: boolean; data: LeaveRequestItem }>(
    `/leaves/requests/${id}`,
    { signal: options?.signal },
  );
  return res.data;
}

export async function getPendingLeaveApprovals(
  params?: {
    employeeId?: string;
    leaveTypeId?: string;
    startDate?: string;
    endDate?: string;
    year?: number;
    page?: number;
    limit?: number;
  },
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<LeaveRequestItem>> {
  const normalized = normalizePendingApprovalsQueryParams(params as never);
  try {
    const res = await apiClient<{
      success: boolean;
      data: LeaveRequestItem[];
      meta?: PaginationMeta;
    }>("/leaves/requests/approvals/pending", {
      params: normalized,
      signal: options?.signal,
    });
    const data = res.data || [];
    return {
      data,
      meta: resolveOrgPaginationMeta(res.meta, data.length, normalized),
    };
  } catch (err: unknown) {
    if (getErrorStatus(err) === 404) {
      return {
        data: [],
        meta: resolveOrgPaginationMeta(undefined, 0, normalized),
      };
    }
    throw err;
  }
}

export async function listLeaveRequests(
  params?: {
    employeeId?: string;
    status?: string;
    leaveTypeId?: string;
    startDate?: string;
    endDate?: string;
    year?: number;
    scope?: "team" | "org";
    page?: number;
    limit?: number;
  },
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<LeaveRequestItem>> {
  const normalized = normalizeLeaveRequestsQueryParams(params as never);
  const res = await apiClient<{
    success: boolean;
    data: LeaveRequestItem[];
    meta?: PaginationMeta;
  }>("/leaves/requests", {
    params: normalized,
    signal: options?.signal,
  });
  const data = res.data || [];
  return {
    data,
    meta: resolveOrgPaginationMeta(res.meta, data.length, normalized),
  };
}

export async function approveLeaveRequest(
  id: string,
  remarks?: string,
): Promise<LeaveRequestItem> {
  const trimmed = remarks?.trim();
  const payload = ApproveLeaveSchema.parse(
    trimmed ? { remarks: trimmed } : {},
  );
  const res = await apiClient<{ success: boolean; data: LeaveRequestItem }>(
    `/leaves/requests/${id}/approve`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function rejectLeaveRequest(
  id: string,
  reason: string,
): Promise<LeaveRequestItem> {
  const payload = RejectLeaveSchema.parse({ reason });
  const res = await apiClient<{ success: boolean; data: LeaveRequestItem }>(
    `/leaves/requests/${id}/reject`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function cancelLeaveRequest(
  id: string,
  reason: string,
): Promise<LeaveRequestItem> {
  const payload = CancelLeaveSchema.parse({ reason });
  const res = await apiClient<{ success: boolean; data: LeaveRequestItem }>(
    `/leaves/requests/${id}/cancel`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function reconcileLeaveCancellation(
  id: string,
  dto: ReconcileLeaveInput,
): Promise<LeaveRequestItem> {
  const payload = ReconcileLeaveSchema.parse({
    action: dto.action,
    remarks: dto.remarks,
    actualAttendanceDetails: dto.actualAttendanceDetails,
    ...(dto.refundedDays !== undefined
      ? { refundedDays: dto.refundedDays }
      : {}),
    ...(dto.datesWorked && dto.datesWorked.length > 0
      ? { datesWorked: dto.datesWorked }
      : {}),
    ...(typeof dto.isPayrollProcessed === "boolean"
      ? { isPayrollProcessed: dto.isPayrollProcessed }
      : {}),
  });
  const res = await apiClient<{ success: boolean; data: LeaveRequestItem }>(
    `/leaves/requests/${id}/reconcile`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

// ── 5. LEAVE CALENDARS ──────────────────────────────────────────────────────

export async function getMyLeaveCalendar(
  params: {
    startDate: string;
    endDate: string;
  },
  options?: { signal?: AbortSignal },
): Promise<LeaveCalendarData> {
  try {
    const res = await apiClient<{ success: boolean; data: LeaveCalendarData }>(
      "/leaves/calendar/me",
      { params, signal: options?.signal },
    );
    return res.data;
  } catch (err: unknown) {
    if (getErrorStatus(err) === 404) return { leaves: [], holidays: [] };
    throw err;
  }
}

export async function getTeamLeaveCalendar(
  params: {
    startDate: string;
    endDate: string;
  },
  options?: { signal?: AbortSignal },
): Promise<LeaveCalendarData> {
  const res = await apiClient<{ success: boolean; data: LeaveCalendarData }>(
    "/leaves/calendar/team",
    { params, signal: options?.signal },
  );
  return res.data;
}

export async function getOrganizationLeaveCalendar(
  params: {
    startDate: string;
    endDate: string;
    branchId?: string;
    departmentId?: string;
  },
  options?: { signal?: AbortSignal },
): Promise<LeaveCalendarData> {
  const res = await apiClient<{ success: boolean; data: LeaveCalendarData }>(
    "/leaves/calendar/organization",
    {
      params,
      signal: options?.signal,
    },
  );
  return res.data;
}

// ── 6. COMP-OFF ─────────────────────────────────────────────────────────────

export const compOffKeys = {
  all: ["comp-off"] as const,
  config: () => [...compOffKeys.all, "config"] as const,
  myLists: () => [...compOffKeys.all, "my"] as const,
  myList: (params: ListCompOffQueryParams = {}, userId?: string | null) =>
    [
      ...compOffKeys.myLists(),
      normalizeCompOffQueryParams(params),
      ...(userId ? [userId] : []),
    ] as const,
  teamLists: () => COMP_OFF_TEAM_LISTS_QUERY_KEY,
  teamList: (
    params: ListCompOffQueryParams = {},
    userId?: string | null,
    scope?: "org" | "team" | null,
  ) =>
    [
      ...compOffKeys.teamLists(),
      ...(userId !== undefined ? [userId ?? null] : []),
      ...(scope !== undefined ? [scope ?? null] : []),
      normalizeCompOffQueryParams(params),
    ] as const,
  details: () => [...compOffKeys.all, "detail"] as const,
  detail: (id: string, userId?: string | null) =>
    [...compOffKeys.details(), id, ...(userId ? [userId] : [])] as const,
};

export async function invalidateCompOffConfigQueries(
  queryClient: QueryClient,
): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: compOffKeys.config() });
}

export interface InvalidateCompOffOptions {
  id?: string;
  includeLeaveBalances?: boolean;
  scope?: "all" | "hr" | "ess";
}

export async function invalidateCompOffQueries(
  queryClient: QueryClient,
  options?: InvalidateCompOffOptions,
): Promise<void> {
  const scope = options?.scope ?? "all";
  const tasks: Promise<unknown>[] = [];

  if (scope === "all" || scope === "hr") {
    tasks.push(
      queryClient.invalidateQueries({ queryKey: compOffKeys.teamLists() }),
      queryClient.invalidateQueries({ queryKey: ["team-comp-off"] }),
      queryClient.invalidateQueries({ queryKey: ["manager-dashboard"] }),
    );
  }

  if (scope === "all" || scope === "ess") {
    tasks.push(
      queryClient.invalidateQueries({ queryKey: compOffKeys.myLists() }),
      queryClient.invalidateQueries({ queryKey: ["my-comp-off"] }),
    );
  }

  if (options?.id) {
    tasks.push(
      queryClient.invalidateQueries({
        queryKey: compOffKeys.detail(options.id),
      }),
    );
  }

  if (options?.includeLeaveBalances) {
    tasks.push(
      queryClient.invalidateQueries({ queryKey: ["my-leave-balances"] }),
      queryClient.invalidateQueries({ queryKey: ["my-leave-transactions"] }),
      queryClient.invalidateQueries({ queryKey: ["emp-leave-balances"] }),
    );
  }

  await Promise.all(tasks);
}

export async function claimCompOff(
  dto: ClaimCompOffInput,
): Promise<CompOffItem> {
  const payload = ClaimCompOffSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: CompOffItem }>(
    "/leaves/comp-off/claim",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function getMyCompOff(
  params?: ListCompOffQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<CompOffItem>> {
  const normalized = normalizeCompOffQueryParams(params);
  try {
    const res = await apiClient<{
      success: boolean;
      data: CompOffItem[];
      meta?: PaginationMeta;
    }>("/leaves/comp-off/me", {
      params: normalized,
      signal: options?.signal,
    });
    const data = res.data || [];
    return {
      data,
      meta: resolveOrgPaginationMeta(res.meta, data.length, normalized),
    };
  } catch (err: unknown) {
    if (getErrorStatus(err) === 404) {
      return {
        data: [],
        meta: resolveOrgPaginationMeta(undefined, 0, normalized),
      };
    }
    throw err;
  }
}

export async function listCompOff(
  params?: ListCompOffQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<CompOffItem>> {
  const normalized = normalizeCompOffQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: CompOffItem[];
    meta?: PaginationMeta;
  }>("/leaves/comp-off", {
    params: normalized,
    signal: options?.signal,
  });
  const data = res.data || [];
  return {
    data,
    meta: resolveOrgPaginationMeta(res.meta, data.length, normalized),
  };
}

export async function getCompOffById(
  id: string,
  options?: { signal?: AbortSignal },
): Promise<CompOffItem> {
  const res = await apiClient<{ success: boolean; data: CompOffItem }>(
    `/leaves/comp-off/${id}`,
    { signal: options?.signal },
  );
  return res.data;
}

export async function reviewCompOff(
  id: string,
  dto: ReviewCompOffInput,
): Promise<CompOffItem> {
  const payload = ReviewCompOffSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: CompOffItem }>(
    `/leaves/comp-off/${id}/review`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function getCompOffConfig(options?: {
  signal?: AbortSignal;
}): Promise<CompOffConfigItem> {
  const res = await apiClient<{ success: boolean; data: CompOffConfigItem }>(
    "/leaves/comp-off/config",
    { signal: options?.signal },
  );
  return res.data;
}

export async function updateCompOffConfig(
  dto: UpdateCompOffConfigInput,
): Promise<CompOffConfigItem> {
  const payload = UpdateCompOffConfigSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: CompOffConfigItem }>(
    "/leaves/comp-off/config",
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}
