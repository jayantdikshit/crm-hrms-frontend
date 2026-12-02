import { apiClient } from "@/lib/api/apiClient";
import { getErrorStatus } from "@/lib/error/apiError";
import type {
  AdminManualAttendanceInput,
  AttendanceRecord,
  AttendanceRegularizationItem,
  CheckInInput,
  CheckOutInput,
  CreateRegularizationInput,
  CreateShiftInput,
  ShiftItem,
  StartBreakInput,
  TodayAttendanceStatus,
} from "./types";
import type { PaginatedResponse, PaginationMeta } from "../leaves/types";

const DEFAULT_META: PaginationMeta = { total: 0, page: 1, limit: 20, totalPages: 1 };

// ── 1. SELF PUNCH, BREAKS & TODAY STATUS ────────────────────────────────────

export async function getTodayAttendance(): Promise<TodayAttendanceStatus> {
  try {
    const res = await apiClient<{ success: boolean; data: TodayAttendanceStatus }>(
      "/attendance/today"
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
  const res = await apiClient<{ success: boolean; data: AttendanceRecord }>(
    "/attendance/check-in",
    {
      method: "POST",
      body: JSON.stringify(input || {}),
    }
  );
  return res.data;
}

export async function checkOut(input?: CheckOutInput): Promise<AttendanceRecord> {
  const res = await apiClient<{ success: boolean; data: AttendanceRecord }>(
    "/attendance/check-out",
    {
      method: "POST",
      body: JSON.stringify(input || {}),
    }
  );
  return res.data;
}

export async function startBreak(input?: StartBreakInput): Promise<AttendanceRecord> {
  const res = await apiClient<{ success: boolean; data: AttendanceRecord }>(
    "/attendance/break/start",
    {
      method: "POST",
      body: JSON.stringify(input || {}),
    }
  );
  return res.data;
}

export async function endBreak(note?: string): Promise<AttendanceRecord> {
  const res = await apiClient<{ success: boolean; data: AttendanceRecord }>(
    "/attendance/break/end",
    {
      method: "POST",
      body: JSON.stringify(note ? { note } : {}),
    }
  );
  return res.data;
}

// ── 2. REPORTS, CALENDAR, SUMMARY & ADMIN MANUAL ENTRY ──────────────────────

export async function listAttendanceReports(params?: {
  employeeId?: string;
  departmentId?: string;
  startDate?: string;
  endDate?: string;
  status?: string;
  workMode?: string;
  isLate?: boolean;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<AttendanceRecord>> {
  const res = await apiClient<{ success: boolean; data: AttendanceRecord[]; meta?: PaginationMeta }>(
    "/attendance/reports",
    { params }
  );
  return { data: res.data || [], meta: res.meta || DEFAULT_META };
}

export async function getAttendanceCalendar(params: {
  employeeId?: string;
  startDate: string;
  endDate: string;
}): Promise<AttendanceRecord[]> {
  const res = await apiClient<{ success: boolean; data: AttendanceRecord[] }>(
    "/attendance/calendar",
    { params }
  );
  return res.data || [];
}

export async function getAttendanceSummary(params: {
  employeeId?: string;
  year: number;
  month: number;
}): Promise<Record<string, unknown> | null> {
  try {
    const res = await apiClient<{ success: boolean; data: Record<string, unknown> | null }>("/attendance/summary", {
      params,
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
  const res = await apiClient<{ success: boolean; data: AttendanceRecord }>(
    "/attendance/manual",
    {
      method: "POST",
      body: JSON.stringify(dto),
    }
  );
  return res.data;
}

// ── 3. REGULARIZATIONS ──────────────────────────────────────────────────────

export async function listRegularizations(params?: {
  employeeId?: string;
  status?: string;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<AttendanceRegularizationItem>> {
  try {
    const res = await apiClient<{
      success: boolean;
      data: AttendanceRegularizationItem[];
      meta?: PaginationMeta;
    }>("/attendance/regularizations", { params });
    return { data: res.data || [], meta: res.meta || DEFAULT_META };
  } catch (err: unknown) {
    if (getErrorStatus(err) === 404) {
      return { data: [], meta: DEFAULT_META };
    }
    throw err;
  }
}

export async function createRegularization(
  dto: CreateRegularizationInput
): Promise<AttendanceRegularizationItem> {
  const res = await apiClient<{ success: boolean; data: AttendanceRegularizationItem }>(
    "/attendance/regularizations",
    {
      method: "POST",
      body: JSON.stringify(dto),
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

export async function listShifts(params?: { isActive?: boolean }): Promise<ShiftItem[]> {
  const res = await apiClient<{ success: boolean; data: ShiftItem[] }>(
    "/attendance/shifts",
    { params }
  );
  return res.data || [];
}

export async function createShift(dto: CreateShiftInput): Promise<ShiftItem> {
  const res = await apiClient<{ success: boolean; data: ShiftItem }>("/attendance/shifts", {
    method: "POST",
    body: JSON.stringify(dto),
  });
  return res.data;
}

export async function updateShift(
  id: string,
  dto: Partial<CreateShiftInput>
): Promise<ShiftItem> {
  const res = await apiClient<{ success: boolean; data: ShiftItem }>(
    `/attendance/shifts/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(dto),
    }
  );
  return res.data;
}

export async function deleteShift(id: string): Promise<void> {
  await apiClient(`/attendance/shifts/${id}`, { method: "DELETE" });
}

export async function assignEmployeeShift(
  employeeId: string,
  shiftId: string | null
): Promise<void> {
  await apiClient("/attendance/shifts/assign", {
    method: "POST",
    body: JSON.stringify({ employeeId, shiftId }),
  });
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
