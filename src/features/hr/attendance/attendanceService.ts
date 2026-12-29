import type { QueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient";
import { getErrorStatus } from "@/lib/error/apiError";
import { resolveOrgPaginationMeta } from "@/features/hr/shared/orgQueryParams";
import {
  AdminManualAttendanceSchema,
  CheckInSchema,
  CheckOutSchema,
  CreateRegularizationSchema,
  CreateWorkModeRequestSchema,
  EndBreakSchema,
  normalizeRegularizationQueryParams,
  normalizeWorkModeRequestQueryParams,
  ResolveAttendanceRecordPayloadSchema,
  StartBreakSchema,
} from "@/schemas/attendance.schema";
import {
  AssignShiftSchema,
  CreateShiftSchema,
  UpdateShiftSchema,
} from "@/schemas/shift.schema";
import type {
  AdminManualAttendanceInput,
  AssignShiftInput,
  AttendanceRecord,
  AttendanceRegularizationItem,
  CheckInInput,
  CheckOutInput,
  CreateRegularizationInput,
  CreateShiftInput,
  CreateWorkModeRequestInput,
  ListRegularizationsQueryParams,
  ListWorkModeRequestsQueryParams,
  MonthlyAttendanceSummary,
  ResolveAttendanceRecordInput,
  ShiftItem,
  StartBreakInput,
  TodayAttendanceStatus,
  UpdateShiftInput,
  WorkModeRequestItem,
} from "./types";
import type { PaginatedResponse, PaginationMeta } from "../leaves/types";

const DEFAULT_META: PaginationMeta = { total: 0, page: 1, limit: 20, totalPages: 1 };

export const attendanceKeys = {
  all: ["attendance"] as const,
  today: (userId?: string | null) => ["attendance-today", userId ?? null] as const,
  calendar: (
    userId: string | null | undefined,
    params: { employeeId?: string; startDate: string; endDate: string },
  ) => ["attendance-calendar", userId ?? null, params] as const,
  summary: (
    userId: string | null | undefined,
    params: { employeeId?: string; year: number; month: number },
  ) => ["attendance-summary", userId ?? null, params] as const,
  regularizations: (
    userId?: string | null,
    params?: ListRegularizationsQueryParams,
  ) =>
    [
      "attendance-regularizations",
      userId ?? null,
      normalizeRegularizationQueryParams(params),
    ] as const,
  reports: (params?: Record<string, unknown>, userId?: string | null) =>
    ["attendance-reports", userId ?? null, params ?? {}] as const,
};

export async function invalidateAttendanceQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["attendance-today"] }),
    queryClient.invalidateQueries({ queryKey: ["attendance-calendar"] }),
    queryClient.invalidateQueries({ queryKey: ["attendance-summary"] }),
    queryClient.invalidateQueries({ queryKey: ["attendance-regularizations"] }),
    queryClient.invalidateQueries({ queryKey: ["attendance-reports"] }),
    queryClient.invalidateQueries({ queryKey: ["employee-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["manager-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["hr-dashboard"] }),
  ]);
}

export async function invalidateAttendanceResolutionQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["attendance-reports"] }),
    queryClient.invalidateQueries({ queryKey: ["attendance-summary"] }),
    queryClient.invalidateQueries({ queryKey: ["attendance-calendar"] }),
    queryClient.invalidateQueries({ queryKey: ["attendance-today"] }),
    queryClient.invalidateQueries({ queryKey: ["attendance-regularizations"] }),
    queryClient.invalidateQueries({ queryKey: ["employee-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["manager-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["hr-dashboard"] }),
    queryClient.invalidateQueries({
      queryKey: ["payroll-periods", "attendance-summary"],
    }),
    queryClient.invalidateQueries({
      queryKey: ["payroll-periods", "review-summary"],
    }),
  ]);
}

// ── 1. SELF PUNCH, BREAKS & TODAY STATUS ────────────────────────────────────

export async function getTodayAttendance(options?: {
  signal?: AbortSignal;
}): Promise<TodayAttendanceStatus> {
  try {
    const res = await apiClient<{ success: boolean; data: TodayAttendanceStatus }>(
      "/attendance/today",
      { signal: options?.signal },
    );
    return res.data || { isCheckedIn: false, isOnBreak: false, attendance: null };
  } catch (err: unknown) {
    if (getErrorStatus(err) === 404) {
      return { isCheckedIn: false, isOnBreak: false, attendance: null };
    }
    throw err;
  }
}

export async function checkIn(input?: CheckInInput): Promise<AttendanceRecord> {
  const payload = CheckInSchema.parse(input || {});
  const res = await apiClient<{ success: boolean; data: AttendanceRecord }>(
    "/attendance/check-in",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  return res.data;
}

export async function checkOut(input?: CheckOutInput): Promise<AttendanceRecord> {
  const payload = CheckOutSchema.parse(input || {});
  const res = await apiClient<{ success: boolean; data: AttendanceRecord }>(
    "/attendance/check-out",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  return res.data;
}

export async function startBreak(input?: StartBreakInput): Promise<AttendanceRecord> {
  const payload = StartBreakSchema.parse(input || {});
  const res = await apiClient<{ success: boolean; data: AttendanceRecord }>(
    "/attendance/break/start",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  return res.data;
}

export async function endBreak(note?: string): Promise<AttendanceRecord> {
  const payload = EndBreakSchema.parse(note?.trim() ? { note: note.trim() } : {});
  const res = await apiClient<{ success: boolean; data: AttendanceRecord }>(
    "/attendance/break/end",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  return res.data;
}

// ── 2. REPORTS, CALENDAR, SUMMARY & ADMIN MANUAL ENTRY ──────────────────────

export async function listAttendanceReports(
  params?: {
    employeeId?: string;
    departmentId?: string;
    startDate?: string;
    endDate?: string;
    status?: string;
    workMode?: string;
    isLate?: boolean;
    page?: number;
    limit?: number;
  },
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<AttendanceRecord>> {
  const res = await apiClient<{ success: boolean; data: AttendanceRecord[]; meta?: PaginationMeta }>(
    "/attendance/reports",
    { params, signal: options?.signal }
  );
  return { data: res.data || [], meta: res.meta || DEFAULT_META };
}

export async function getAttendanceCalendar(
  params: {
    employeeId?: string;
    startDate: string;
    endDate: string;
  },
  options?: { signal?: AbortSignal },
): Promise<AttendanceRecord[]> {
  const res = await apiClient<{ success: boolean; data: AttendanceRecord[] }>(
    "/attendance/calendar",
    { params, signal: options?.signal }
  );
  return res.data || [];
}

export async function getAttendanceSummary(
  params: {
    employeeId?: string;
    year: number;
    month: number;
  },
  options?: { signal?: AbortSignal },
): Promise<MonthlyAttendanceSummary | null> {
  try {
    const res = await apiClient<{
      success: boolean;
      data: MonthlyAttendanceSummary | null;
    }>("/attendance/summary", {
      params,
      signal: options?.signal,
    });
    return res.data;
  } catch (err: unknown) {
    if (getErrorStatus(err) === 404) return null;
    throw err;
  }
}

export async function recordManualAttendance(
  dto: AdminManualAttendanceInput
): Promise<AttendanceRecord> {
  const payload = AdminManualAttendanceSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: AttendanceRecord }>(
    "/attendance/manual",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  return res.data;
}

export async function resolveAttendanceRecord(
  attendanceId: string,
  dto: ResolveAttendanceRecordInput,
): Promise<AttendanceRecord> {
  const payload = ResolveAttendanceRecordPayloadSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: AttendanceRecord }>(
    `/attendance/${encodeURIComponent(attendanceId)}/resolve`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

// ── 3. REGULARIZATIONS ──────────────────────────────────────────────────────

export async function listRegularizations(
  params?: ListRegularizationsQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<AttendanceRegularizationItem>> {
  const normalized = normalizeRegularizationQueryParams(params);
  try {
    const res = await apiClient<{
      success: boolean;
      data: AttendanceRegularizationItem[];
      meta?: PaginationMeta;
    }>("/attendance/regularizations", {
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

export async function createRegularization(
  dto: CreateRegularizationInput
): Promise<AttendanceRegularizationItem> {
  const payload = CreateRegularizationSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: AttendanceRegularizationItem }>(
    "/attendance/regularizations",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  return res.data;
}

export async function approveRegularization(
  id: string,
  reviewRemarks?: string
): Promise<AttendanceRegularizationItem> {
  const res = await apiClient<{ success: boolean; data: AttendanceRegularizationItem }>(
    `/attendance/regularizations/${id}/approve`,
    {
      method: "PATCH",
      body: JSON.stringify(reviewRemarks ? { reviewRemarks } : {}),
    }
  );
  return res.data;
}

export async function rejectRegularization(
  id: string,
  reason: string
): Promise<AttendanceRegularizationItem> {
  const res = await apiClient<{ success: boolean; data: AttendanceRegularizationItem }>(
    `/attendance/regularizations/${id}/reject`,
    {
      method: "PATCH",
      body: JSON.stringify({ reason }),
    }
  );
  return res.data;
}

// ── 4. SHIFTS MASTER & ASSIGNMENT ───────────────────────────────────────────

interface RawShiftRecord {
  id?: string;
  _id?: string;
  name?: string;
  code?: string;
  startTime?: string;
  endTime?: string;
  isOvernight?: boolean;
  gracePeriodMinutes?: number;
  breakDurationMinutes?: number;
  minWorkMinutesForFullDay?: number;
  minWorkMinutesForHalfDay?: number;
  overtimeThresholdMinutes?: number;
  isDefault?: boolean;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

function normalizeShift(raw: RawShiftRecord): ShiftItem {
  return {
    id: raw.id || raw._id || "",
    name: raw.name || "",
    code: raw.code || "",
    startTime: raw.startTime || "09:00",
    endTime: raw.endTime || "18:00",
    isOvernight: Boolean(raw.isOvernight),
    gracePeriodMinutes: raw.gracePeriodMinutes ?? 15,
    breakDurationMinutes: raw.breakDurationMinutes ?? 60,
    minWorkMinutesForFullDay: raw.minWorkMinutesForFullDay ?? 480,
    minWorkMinutesForHalfDay: raw.minWorkMinutesForHalfDay ?? 240,
    overtimeThresholdMinutes: raw.overtimeThresholdMinutes ?? 480,
    isDefault: Boolean(raw.isDefault),
    isActive: raw.isActive !== false,
    ...(raw.createdAt !== undefined ? { createdAt: raw.createdAt } : {}),
    ...(raw.updatedAt !== undefined ? { updatedAt: raw.updatedAt } : {}),
  };
}

export const shiftKeys = {
  all: ["attendance-shifts"] as const,
  lists: () => [...shiftKeys.all, "list"] as const,
  list: (params?: { isActive?: boolean }) =>
    [
      ...shiftKeys.lists(),
      params?.isActive === undefined ? "all" : String(params.isActive),
    ] as const,
  details: () => [...shiftKeys.all, "detail"] as const,
  detail: (id: string) => [...shiftKeys.details(), id] as const,
};

export async function invalidateShiftQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: shiftKeys.all }),
    queryClient.invalidateQueries({ queryKey: ["shifts-for-emp"] }),
  ]);
}

export async function listShifts(
  params?: { isActive?: boolean },
  options?: { signal?: AbortSignal },
): Promise<ShiftItem[]> {
  const res = await apiClient<{ success: boolean; data: RawShiftRecord[] }>(
    "/attendance/shifts",
    {
      params:
        params?.isActive !== undefined
          ? { isActive: params.isActive }
          : undefined,
      signal: options?.signal,
    },
  );
  return (res.data || []).map(normalizeShift);
}

export async function getShiftById(
  id: string,
  options?: { signal?: AbortSignal },
): Promise<ShiftItem> {
  const res = await apiClient<{ success: boolean; data: RawShiftRecord }>(
    `/attendance/shifts/${id}`,
    { signal: options?.signal },
  );
  return normalizeShift(res.data);
}

export async function createShift(dto: CreateShiftInput): Promise<ShiftItem> {
  const parsed = CreateShiftSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: RawShiftRecord }>(
    "/attendance/shifts",
    {
      method: "POST",
      body: JSON.stringify(parsed),
    },
  );
  return normalizeShift(res.data);
}

export async function updateShift(
  id: string,
  dto: UpdateShiftInput,
): Promise<ShiftItem> {
  const parsed = UpdateShiftSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: RawShiftRecord }>(
    `/attendance/shifts/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(parsed),
    },
  );
  return normalizeShift(res.data);
}

export async function deleteShift(id: string): Promise<void> {
  await apiClient(`/attendance/shifts/${id}`, { method: "DELETE" });
}

export async function assignEmployeeShift(
  employeeId: string,
  shiftId: string | null,
): Promise<{ message?: string }> {
  const payload: AssignShiftInput = AssignShiftSchema.parse({
    employeeId,
    shiftId,
  });
  const res = await apiClient<{ success: boolean; message?: string }>(
    "/attendance/shifts/assign",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return { message: res?.message };
}

// ── 5. WFH & ON DUTY WORK MODE REQUESTS ─────────────────────────────────────

export const workModeRequestKeys = {
  all: ["attendance-work-mode-requests"] as const,
  my: (userId: string | null | undefined, params?: ListWorkModeRequestsQueryParams) =>
    [
      "attendance-work-mode-requests",
      "my",
      userId ?? null,
      normalizeWorkModeRequestQueryParams(params),
    ] as const,
  pending: (userId: string | null | undefined, params?: ListWorkModeRequestsQueryParams) =>
    [
      "attendance-work-mode-requests",
      "pending",
      userId ?? null,
      normalizeWorkModeRequestQueryParams(params),
    ] as const,
  list: (userId: string | null | undefined, params?: ListWorkModeRequestsQueryParams) =>
    [
      "attendance-work-mode-requests",
      "list",
      userId ?? null,
      normalizeWorkModeRequestQueryParams(params),
    ] as const,
};

export async function invalidateWorkModeRequestQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: workModeRequestKeys.all }),
    queryClient.invalidateQueries({ queryKey: ["attendance-today"] }),
    queryClient.invalidateQueries({ queryKey: ["employee-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["manager-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["hr-dashboard"] }),
  ]);
}

export async function createWorkModeRequest(
  dto: CreateWorkModeRequestInput,
): Promise<WorkModeRequestItem> {
  const payload = CreateWorkModeRequestSchema.parse(dto);
  const res = await apiClient<{ success: boolean; data: WorkModeRequestItem }>(
    "/attendance/work-mode-requests",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function listMyWorkModeRequests(
  params?: ListWorkModeRequestsQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<WorkModeRequestItem>> {
  const normalized = normalizeWorkModeRequestQueryParams(params);
  try {
    const res = await apiClient<{
      success: boolean;
      data: WorkModeRequestItem[];
      meta?: PaginationMeta;
    }>("/attendance/work-mode-requests/me", {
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

export async function getPendingWorkModeApprovals(
  params?: ListWorkModeRequestsQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<WorkModeRequestItem>> {
  const normalized = normalizeWorkModeRequestQueryParams(params);
  try {
    const res = await apiClient<{
      success: boolean;
      data: WorkModeRequestItem[];
      meta?: PaginationMeta;
    }>("/attendance/work-mode-requests/approvals/pending", {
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

export async function listWorkModeRequests(
  params?: ListWorkModeRequestsQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedResponse<WorkModeRequestItem>> {
  const normalized = normalizeWorkModeRequestQueryParams(params);
  try {
    const res = await apiClient<{
      success: boolean;
      data: WorkModeRequestItem[];
      meta?: PaginationMeta;
    }>("/attendance/work-mode-requests", {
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

export async function approveWorkModeRequest(
  id: string,
  reviewRemarks?: string,
): Promise<WorkModeRequestItem> {
  const res = await apiClient<{ success: boolean; data: WorkModeRequestItem }>(
    `/attendance/work-mode-requests/${id}/approve`,
    {
      method: "PATCH",
      body: JSON.stringify(reviewRemarks ? { reviewRemarks } : {}),
    },
  );
  return res.data;
}

export async function rejectWorkModeRequest(
  id: string,
  reason: string,
): Promise<WorkModeRequestItem> {
  const res = await apiClient<{ success: boolean; data: WorkModeRequestItem }>(
    `/attendance/work-mode-requests/${id}/reject`,
    {
      method: "PATCH",
      body: JSON.stringify({ reason }),
    },
  );
  return res.data;
}

export async function cancelWorkModeRequest(
  id: string,
  reason?: string,
): Promise<WorkModeRequestItem> {
  const res = await apiClient<{ success: boolean; data: WorkModeRequestItem }>(
    `/attendance/work-mode-requests/${id}/cancel`,
    {
      method: "PATCH",
      body: JSON.stringify(reason ? { reason } : {}),
    },
  );
  return res.data;
}

// Legacy compatibility exports
export async function getAttendanceRecords(
  params?: Record<string, string | number | boolean | undefined>
): Promise<AttendanceRecord[]> {
  try {
    const res = await listAttendanceReports(params);
    return res.data;
  } catch {
    return [];
  }
}

export const recordCheckIn = checkIn;
