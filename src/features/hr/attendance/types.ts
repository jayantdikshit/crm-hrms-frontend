import type { EmployeeSummary } from "@/features/hr/employees/types";

export type WorkMode = "OFFICE" | "WORK_FROM_HOME" | "ON_DUTY";

export type AttendanceSource =
  | "WEB"
  | "MOBILE"
  | "BIOMETRIC"
  | "REGULARIZED"
  | "ADMIN_MANUAL"
  | "SYSTEM";

export type AttendanceStatus =
  | "CHECKED_IN"
  | "ON_BREAK"
  | "PRESENT"
  | "LATE"
  | "HALF_DAY"
  | "ABSENT"
  | "ON_LEAVE"
  | "WEEK_OFF"
  | "HOLIDAY"
  | "INCOMPLETE"
  | "REGULARIZED";

export type BreakType = "LUNCH" | "TEA" | "PERSONAL" | "OTHER";

export type RegularizationStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED";

export type RegularizationType = "TIME_CORRECTION" | "FORGOT_PUNCH" | "ON_DUTY";

export interface BreakSessionItem {
  startTime: string;
  endTime: string | null;
  durationMinutes: number | null;
  type: BreakType;
  note?: string;
}

export interface ShiftSnapshot {
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  isOvernight: boolean;
  gracePeriodMinutes: number;
  breakDurationMinutes?: number;
  minWorkMinutesForFullDay: number;
  minWorkMinutesForHalfDay: number;
  overtimeThresholdMinutes: number;
}

export interface AttendanceRecord {
  id: string;
  _id?: string;
  employeeId: string;
  employee?: EmployeeSummary;
  employeeName?: string;
  attendanceDate: string;
  date: string;
  shiftId: string;
  shiftSnapshot?: ShiftSnapshot;
  checkInTime: string | null;
  checkOutTime: string | null;
  status: AttendanceStatus;
  workMode: WorkMode;
  breaks: BreakSessionItem[];
  totalBreakMinutes: number;
  totalWorkMinutes: number;
  isLate: boolean;
  lateMinutes: number;
  isEarlyDeparture: boolean;
  earlyDepartureMinutes: number;
  overtimeMinutes: number;
  checkInSource?: AttendanceSource;
  checkOutSource?: AttendanceSource;
  checkInNotes?: string;
  checkOutNotes?: string;
  regularizationId?: string | null;
  workHours?: number;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TodayAttendanceStatus {
  isCheckedIn: boolean;
  isOnBreak: boolean;
  attendance: AttendanceRecord | null;
}

export interface MonthlyAttendanceSummary {
  totalRecords: number;
  presentDays: number;
  halfDays: number;
  absentDays: number;
  incompleteDays: number;
  lateDays: number;
  earlyDepartures: number;
  totalWorkingMinutes: number;
  totalOvertimeMinutes: number;
  totalBreakMinutes: number;
}

export interface CheckInInput {
  workMode?: WorkMode;
  source?: AttendanceSource;
  notes?: string;
}

export interface CheckOutInput {
  source?: AttendanceSource;
  notes?: string;
}

export interface StartBreakInput {
  type?: BreakType;
  note?: string;
}

export interface ListRegularizationsQueryParams {
  employeeId?: string;
  status?: RegularizationStatus;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

export interface AdminManualAttendanceInput {
  employeeId: string;
  attendanceDate: string;
  checkInTime: string;
  checkOutTime?: string;
  shiftId?: string;
  workMode?: WorkMode;
  notes?: string;
}

export interface AttendanceRegularizationItem {
  id: string;
  employeeId: string;
  employee?: EmployeeSummary;
  attendanceId: string | null;
  attendanceDate: string;
  type: RegularizationType;
  originalCheckInTime: string | null;
  originalCheckOutTime: string | null;
  requestedCheckInTime: string | null;
  requestedCheckOutTime: string | null;
  reason: string;
  status: RegularizationStatus;
  appliedAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewRemarks?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateRegularizationInput {
  attendanceDate: string;
  type?: RegularizationType;
  requestedCheckInTime?: string | null;
  requestedCheckOutTime?: string | null;
  reason: string;
  attendanceId?: string;
}

export interface ShiftItem {
  id: string;
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  isOvernight: boolean;
  gracePeriodMinutes: number;
  breakDurationMinutes: number;
  minWorkMinutesForFullDay: number;
  minWorkMinutesForHalfDay: number;
  overtimeThresholdMinutes: number;
  isDefault: boolean;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateShiftInput {
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  isOvernight?: boolean;
  gracePeriodMinutes?: number;
  breakDurationMinutes?: number;
  minWorkMinutesForFullDay?: number;
  minWorkMinutesForHalfDay?: number;
  overtimeThresholdMinutes?: number;
  isDefault?: boolean;
  isActive?: boolean;
}

export interface UpdateShiftInput extends Partial<CreateShiftInput> {
  replacementDefaultShiftId?: string;
}

export interface AssignShiftInput {
  employeeId: string;
  shiftId: string | null;
}
