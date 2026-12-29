import type { EmployeeSummary } from "@/features/hr/employees/types";
import type { OfficeVerificationModeValue } from "@/schemas/branch.schema";

export type WorkMode = "OFFICE" | "WORK_FROM_HOME" | "ON_DUTY";
export type OfficeVerificationMode = OfficeVerificationModeValue;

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

export interface GeoLocationInfo {
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  address?: string;
  isWithinGeofence?: boolean | null;
  isGeofenceVerified?: boolean | null;
  isIpVerified?: boolean | null;
  distanceMeters?: number | null;
}

export interface GeoLocationPayload {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  address?: string;
}

export type AttendanceOffDayType =
  | "WEEKLY_OFF"
  | "HOLIDAY"
  | "WEEKLY_OFF_AND_HOLIDAY";

export interface AttendanceOffDayContext {
  isWeeklyOff: boolean;
  isHoliday: boolean;
  offDayType: AttendanceOffDayType;
  holidayName?: string | null;
  holidayType?: string | null;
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
  effectiveBreakMinutes?: number;
  actualWorkMinutes?: number;
  totalWorkMinutes: number;
  isLate: boolean;
  lateMinutes: number;
  isEarlyDeparture: boolean;
  earlyDepartureMinutes: number;
  overtimeMinutes: number;
  checkInSource?: AttendanceSource;
  checkOutSource?: AttendanceSource;
  checkInLocation?: GeoLocationInfo;
  checkOutLocation?: GeoLocationInfo;
  checkoutNeedsReview?: boolean;
  checkoutReviewReason?: string | null;
  checkInNotes?: string;
  checkOutNotes?: string;
  regularizationId?: string | null;
  workModeRequestId?: string | null;
  resolutionSource?: string | null;
  resolutionReason?: string | null;
  resolvedBy?: string | null;
  resolvedAt?: string | null;
  offDayContext?: AttendanceOffDayContext | null;
  deletedAt?: string | null;
  workHours?: number;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ApprovedWorkModeRequestSummary {
  id: string;
  requestType: WorkModeRequestType;
  startDate: string;
  endDate: string;
  purpose?: string | null;
  destination?: string | null;
}

export interface TodayAttendanceStatus {
  isCheckedIn: boolean;
  isOnBreak: boolean;
  isRemoteAllowed?: boolean;
  officeVerificationMode?: OfficeVerificationMode | null;
  approvedWorkMode?: WorkMode | null;
  approvedWorkModeRequest?: ApprovedWorkModeRequestSummary | null;
  attendance: AttendanceRecord | null;
}

export type WorkModeRequestType = "WFH" | "ON_DUTY";

export type WorkModeRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED";

export interface WorkModeApprovalHistoryEntry {
  actorId: string;
  fromStatus: WorkModeRequestStatus;
  toStatus: WorkModeRequestStatus;
  remarks?: string;
  timestamp: string;
  isOverride: boolean;
}

export interface WorkModeRequestItem {
  id: string;
  employeeId: string;
  employee?: EmployeeSummary;
  reportingManagerId: string | null;
  requestType: WorkModeRequestType;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  purpose: string | null;
  destination: string | null;
  attachmentUrl: string | null;
  status: WorkModeRequestStatus;
  appliedAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewRemarks: string | null;
  rejectionReason: string | null;
  approvalHistory: WorkModeApprovalHistoryEntry[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateWorkModeRequestInput {
  requestType: WorkModeRequestType;
  startDate: string;
  endDate?: string;
  reason: string;
  purpose?: string;
  destination?: string;
  attachmentUrl?: string;
}

export interface ListWorkModeRequestsQueryParams {
  page?: number;
  limit?: number;
  requestType?: WorkModeRequestType;
  status?: WorkModeRequestStatus;
  employeeId?: string;
  startDate?: string;
  endDate?: string;
  scope?: "team" | "org";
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
  location?: GeoLocationPayload;
  notes?: string;
}

export interface CheckOutInput {
  source?: AttendanceSource;
  location?: GeoLocationPayload;
  notes?: string;
}

export interface StartBreakInput {
  type?: BreakType;
  note?: string;
}

export type RegularizationScope = "me" | "team" | "org";

export interface ListRegularizationsQueryParams {
  employeeId?: string;
  status?: RegularizationStatus;
  startDate?: string;
  endDate?: string;
  scope?: RegularizationScope;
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

export interface ResolveAttendanceBreakInput {
  startTime: string;
  endTime: string;
  type?: BreakType;
  note?: string;
}

export interface ResolveAttendanceRecordInput {
  checkInTime: string;
  checkOutTime: string;
  breaks?: ResolveAttendanceBreakInput[];
  workMode?: WorkMode;
  branchId?: string;
  reason: string;
}
