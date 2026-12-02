import { apiClient } from "@/lib/api/apiClient";
import { getErrorStatus } from "@/lib/error/apiError";
import type {
  AdjustLeaveBalanceInput,
  AllocateLeaveInput,
  ApplyLeaveInput,
  ClaimCompOffInput,
  CompOffItem,
  CreateHolidayInput,
  CreateLeaveTypeInput,
  HolidayItem,
  LeaveBalanceItem,
  LeaveRequestItem,
  LeaveTransactionItem,
  LeaveTypeItem,
  PaginatedResponse,
  PaginationMeta,
  ProcessCarryForwardInput,
  ReconcileLeaveInput,
  ReviewCompOffInput,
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

export async function listLeaveTypes(params?: {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: boolean;
}): Promise<PaginatedResponse<LeaveTypeItem>> {
  const res = await apiClient<{
    success: boolean;
    data: LeaveTypeItem[];
    meta?: PaginationMeta;
  }>("/leaves/types", { params });
  return { data: res.data || [], meta: res.meta || DEFAULT_META };
}

export async function createLeaveType(
  dto: CreateLeaveTypeInput,
): Promise<LeaveTypeItem> {
  const res = await apiClient<{ success: boolean; data: LeaveTypeItem }>(
    "/leaves/types",
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
  );
  return res.data;
}

export async function updateLeaveType(
  id: string,
  dto: Partial<CreateLeaveTypeInput>,
): Promise<LeaveTypeItem> {
  const res = await apiClient<{ success: boolean; data: LeaveTypeItem }>(
    `/leaves/types/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(dto),
    },
  );
  return res.data;
}

export async function toggleLeaveTypeStatus(
  id: string,
  isActive?: boolean,
): Promise<LeaveTypeItem> {
  const res = await apiClient<{ success: boolean; data: LeaveTypeItem }>(
    `/leaves/types/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify(isActive === undefined ? {} : { isActive }),
    },
  );
  return res.data;
}

export async function deleteLeaveType(id: string): Promise<void> {
  await apiClient(`/leaves/types/${id}`, { method: "DELETE" });
}

// ── 2. HOLIDAYS ─────────────────────────────────────────────────────────────

export async function listHolidays(params?: {
  year?: number;
  branchId?: string;
  startDate?: string;
  endDate?: string;
  isActive?: boolean;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<HolidayItem>> {
  const res = await apiClient<{
    success: boolean;
    data: HolidayItem[];
    meta?: PaginationMeta;
  }>("/leaves/holidays", { params });
  return { data: res.data || [], meta: res.meta || DEFAULT_META };
}

export async function createHoliday(
  dto: CreateHolidayInput,
): Promise<HolidayItem> {
  const res = await apiClient<{ success: boolean; data: HolidayItem }>(
    "/leaves/holidays",
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
  );
  return res.data;
}

export async function updateHoliday(
  id: string,
  dto: Partial<CreateHolidayInput>,
): Promise<HolidayItem> {
  const res = await apiClient<{ success: boolean; data: HolidayItem }>(
    `/leaves/holidays/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(dto),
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

export async function claimCompOff(
  dto: ClaimCompOffInput,
): Promise<CompOffItem> {
  const res = await apiClient<{ success: boolean; data: CompOffItem }>(
    "/leaves/comp-off/claim",
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
  );
  return res.data;
}

export async function getMyCompOff(params?: {
  status?: string;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<CompOffItem>> {
  try {
    const res = await apiClient<{
      success: boolean;
      data: CompOffItem[];
      meta?: PaginationMeta;
    }>("/leaves/comp-off/me", { params });
    return { data: res.data || [], meta: res.meta || DEFAULT_META };
  } catch (err: unknown) {
    if (getErrorStatus(err) === 404) return { data: [], meta: DEFAULT_META };
    throw err;
  }
}

export async function listCompOff(params?: {
  employeeId?: string;
  status?: string;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<CompOffItem>> {
  const res = await apiClient<{
    success: boolean;
    data: CompOffItem[];
    meta?: PaginationMeta;
  }>("/leaves/comp-off", { params });
  return { data: res.data || [], meta: res.meta || DEFAULT_META };
}

export async function reviewCompOff(
  id: string,
  dto: ReviewCompOffInput,
): Promise<CompOffItem> {
  const res = await apiClient<{ success: boolean; data: CompOffItem }>(
    `/leaves/comp-off/${id}/review`,
    {
      method: "PATCH",
      body: JSON.stringify(dto),
    },
  );
  return res.data;
}
