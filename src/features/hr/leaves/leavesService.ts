import type { QueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient";
import { getErrorStatus } from "@/lib/error/apiError";
import { resolveOrgPaginationMeta } from "@/features/hr/shared/orgQueryParams";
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
import type {
  AdjustLeaveBalanceInput,
  AllocateLeaveInput,
  ApplyLeaveInput,
  ClaimCompOffInput,
  CompOffConfigItem,
  CompOffItem,
  CreateHolidayInput,
  CreateLeaveTypeInput,
  HolidayItem,
  LeaveBalanceItem,
  LeaveRequestItem,
  LeaveTransactionItem,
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

const DEFAULT_META: PaginationMeta = {
  total: 0,
  page: 1,
  limit: 20,
  totalPages: 1,
};

export interface LeaveCalendarData {
  leaves: Array<{
    id?: string;
    employeeName?: string;
    employeeId?: string;
    leaveTypeSnapshot?: { code?: string };
    code?: string;
    startDate?: string;
    endDate?: string;
  }>;
  holidays: Array<{
    id?: string;
    name?: string;
    date?: string;
  }>;
}

// ── 1. LEAVE TYPES ──────────────────────────────────────────────────────────

export const leaveTypeKeys = {
  all: ["leave-types"] as const,
  lists: () => [...leaveTypeKeys.all, "list"] as const,
  list: (params: ListLeaveTypesQueryParams) =>
    [...leaveTypeKeys.lists(), normalizeLeaveTypeQueryParams(params)] as const,
  details: () => [...leaveTypeKeys.all, "detail"] as const,
  detail: (id: string) => [...leaveTypeKeys.details(), id] as const,
};

export async function invalidateLeaveTypeQueries(
  queryClient: QueryClient,
  id?: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: leaveTypeKeys.lists() }),
    queryClient.invalidateQueries({ queryKey: leaveTypeKeys.all, exact: true }),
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
): Promise<LeaveBalanceItem[]> {
  try {
    const res = await apiClient<{ success: boolean; data: LeaveBalanceItem[] }>(
      "/leaves/balances/me",
      { params: year ? { year } : undefined },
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
): Promise<LeaveBalanceItem[]> {
  const res = await apiClient<{ success: boolean; data: LeaveBalanceItem[] }>(
    `/leaves/balances/employees/${employeeId}`,
    { params: year ? { year } : undefined },
  );
  return res.data || [];
}

export async function allocateLeaveBalance(
  dto: AllocateLeaveInput,
): Promise<LeaveBalanceItem[]> {
  const res = await apiClient<{ success: boolean; data: LeaveBalanceItem[] }>(
    "/leaves/balances/allocate",
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
  );
  return res.data || [];
}

export async function adjustLeaveBalance(
  dto: AdjustLeaveBalanceInput,
): Promise<LeaveBalanceItem> {
  const res = await apiClient<{ success: boolean; data: LeaveBalanceItem }>(
    "/leaves/balances/adjust",
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
  );
  return res.data;
}

export async function processCarryForward(
  dto: ProcessCarryForwardInput,
): Promise<Record<string, unknown>> {
  const res = await apiClient<{
    success: boolean;
    data: Record<string, unknown>;
  }>("/leaves/balances/carry-forward", {
    method: "POST",
    body: JSON.stringify(dto),
  });
  return res.data;
}

export async function getMyLeaveTransactions(params?: {
  year?: number;
  leaveTypeId?: string;
  transactionType?: string;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<LeaveTransactionItem>> {
  try {
    const res = await apiClient<{
      success: boolean;
      data: LeaveTransactionItem[];
      meta?: PaginationMeta;
    }>("/leaves/balances/me/transactions", { params });
    return { data: res.data || [], meta: res.meta || DEFAULT_META };
  } catch (err: unknown) {
    if (getErrorStatus(err) === 404) return { data: [], meta: DEFAULT_META };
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
): Promise<PaginatedResponse<LeaveTransactionItem>> {
  const res = await apiClient<{
    success: boolean;
    data: LeaveTransactionItem[];
    meta?: PaginationMeta;
  }>(`/leaves/balances/employees/${employeeId}/transactions`, { params });
  return { data: res.data || [], meta: res.meta || DEFAULT_META };
}

// ── 4. LEAVE REQUESTS & APPROVALS ───────────────────────────────────────────

export async function applyLeave(
  dto: ApplyLeaveInput,
): Promise<LeaveRequestItem> {
  const res = await apiClient<{ success: boolean; data: LeaveRequestItem }>(
    "/leaves/requests",
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
  );
  return res.data;
}

export async function getMyLeaveRequests(params?: {
  status?: string;
  leaveTypeId?: string;
  startDate?: string;
  endDate?: string;
  year?: number;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<LeaveRequestItem>> {
  try {
    const res = await apiClient<{
      success: boolean;
      data: LeaveRequestItem[];
      meta?: PaginationMeta;
    }>("/leaves/requests/me", { params });
    return { data: res.data || [], meta: res.meta || DEFAULT_META };
  } catch (err: unknown) {
    if (getErrorStatus(err) === 404) return { data: [], meta: DEFAULT_META };
    throw err;
  }
}

export async function getPendingLeaveApprovals(params?: {
  leaveTypeId?: string;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<LeaveRequestItem>> {
  try {
    const res = await apiClient<{
      success: boolean;
      data: LeaveRequestItem[];
      meta?: PaginationMeta;
    }>("/leaves/requests/approvals/pending", { params });
    return { data: res.data || [], meta: res.meta || DEFAULT_META };
  } catch (err: unknown) {
    if (getErrorStatus(err) === 404) return { data: [], meta: DEFAULT_META };
    throw err;
  }
}

export async function listLeaveRequests(params?: {
  employeeId?: string;
  status?: string;
  leaveTypeId?: string;
  startDate?: string;
  endDate?: string;
  year?: number;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<LeaveRequestItem>> {
  const res = await apiClient<{
    success: boolean;
    data: LeaveRequestItem[];
    meta?: PaginationMeta;
  }>("/leaves/requests", { params });
  return { data: res.data || [], meta: res.meta || DEFAULT_META };
}

export async function approveLeaveRequest(
  id: string,
  remarks?: string,
): Promise<LeaveRequestItem> {
  const res = await apiClient<{ success: boolean; data: LeaveRequestItem }>(
    `/leaves/requests/${id}/approve`,
    {
      method: "PATCH",
      body: JSON.stringify(remarks ? { remarks } : {}),
    },
  );
  return res.data;
}

export async function rejectLeaveRequest(
  id: string,
  reason: string,
): Promise<LeaveRequestItem> {
  const res = await apiClient<{ success: boolean; data: LeaveRequestItem }>(
    `/leaves/requests/${id}/reject`,
    {
      method: "PATCH",
      body: JSON.stringify({ reason }),
    },
  );
  return res.data;
}

export async function cancelLeaveRequest(
  id: string,
  reason: string,
): Promise<LeaveRequestItem> {
  const res = await apiClient<{ success: boolean; data: LeaveRequestItem }>(
    `/leaves/requests/${id}/cancel`,
    {
      method: "PATCH",
      body: JSON.stringify({ reason }),
    },
  );
  return res.data;
}

export async function reconcileLeaveCancellation(
  id: string,
  dto: ReconcileLeaveInput,
): Promise<LeaveRequestItem> {
  const res = await apiClient<{ success: boolean; data: LeaveRequestItem }>(
    `/leaves/requests/${id}/reconcile`,
    {
      method: "PATCH",
      body: JSON.stringify(dto),
    },
  );
  return res.data;
}

// ── 5. LEAVE CALENDARS ──────────────────────────────────────────────────────

export async function getMyLeaveCalendar(params: {
  startDate: string;
  endDate: string;
}): Promise<LeaveCalendarData> {
  try {
    const res = await apiClient<{ success: boolean; data: LeaveCalendarData }>(
      "/leaves/calendar/me",
      { params },
    );
    return res.data;
  } catch (err: unknown) {
    if (getErrorStatus(err) === 404) return { leaves: [], holidays: [] };
    throw err;
  }
}

export async function getTeamLeaveCalendar(params: {
  startDate: string;
  endDate: string;
}): Promise<LeaveCalendarData> {
  const res = await apiClient<{ success: boolean; data: LeaveCalendarData }>(
    "/leaves/calendar/team",
    { params },
  );
  return res.data;
}

export async function getOrganizationLeaveCalendar(params: {
  startDate: string;
  endDate: string;
  branchId?: string;
  departmentId?: string;
}): Promise<LeaveCalendarData> {
  const res = await apiClient<{ success: boolean; data: LeaveCalendarData }>(
    "/leaves/calendar/organization",
    {
      params,
    },
  );
  return res.data;
}

// ── 6. COMP-OFF ─────────────────────────────────────────────────────────────

export const compOffKeys = {
  all: ["comp-off"] as const,
  config: () => [...compOffKeys.all, "config"] as const,
  myLists: () => [...compOffKeys.all, "my"] as const,
  myList: (params: ListCompOffQueryParams = {}) =>
    [...compOffKeys.myLists(), normalizeCompOffQueryParams(params)] as const,
  teamLists: () => [...compOffKeys.all, "team"] as const,
  teamList: (params: ListCompOffQueryParams = {}) =>
    [...compOffKeys.teamLists(), normalizeCompOffQueryParams(params)] as const,
  details: () => [...compOffKeys.all, "detail"] as const,
  detail: (id: string) => [...compOffKeys.details(), id] as const,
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
