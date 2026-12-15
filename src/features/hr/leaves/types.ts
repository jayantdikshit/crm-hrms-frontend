import type { EmployeeSummary } from "@/features/hr/employees/types";

export type HolidayType = "PUBLIC" | "REGIONAL" | "COMPANY" | "OPTIONAL";

export type HalfDaySession = "FIRST_HALF" | "SECOND_HALF";

export type LeaveRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "CANCELLATION_REQUESTED";

export type CompOffStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "REDEEMED"
  | "EXPIRED";

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage?: boolean;
  hasPrevPage?: boolean;
  hasPreviousPage?: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface EssLeaveTypeItem {
  id: string;
  name: string;
  code: string;
  isPaid: boolean;
  allowHalfDay: boolean;
  allowNegativeBalance: boolean;
  allowDuringNoticePeriod: boolean;
  deductWeekends: boolean;
  deductHolidays: boolean;
  maxConsecutiveDays: number | null;
  requiresAttachment: boolean;
  isActive: boolean;
}

export interface LeaveTypeItem {
  id: string;
  name: string;
  code: string;
  description?: string;
  isPaid: boolean;
  annualAllocation: number;
  allowHalfDay: boolean;
  allowNegativeBalance: boolean;
  allowDuringNoticePeriod: boolean;
  applicableEmploymentStatuses: string[];
  deductWeekends: boolean;
  deductHolidays: boolean;
  maxConsecutiveDays: number | null;
  requiresAttachment: boolean;
  isCarryForwardEnabled: boolean;
  maxCarryForwardDays: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateLeaveTypeInput {
  name: string;
  code: string;
  description?: string;
  isPaid?: boolean;
  annualAllocation?: number;
  allowHalfDay?: boolean;
  allowNegativeBalance?: boolean;
  allowDuringNoticePeriod?: boolean;
  applicableEmploymentStatuses?: string[];
  deductWeekends?: boolean;
  deductHolidays?: boolean;
  maxConsecutiveDays?: number;
  requiresAttachment?: boolean;
  isCarryForwardEnabled?: boolean;
  maxCarryForwardDays?: number;
  isActive?: boolean;
}

export interface UpdateLeaveTypeInput extends Omit<
  Partial<CreateLeaveTypeInput>,
  "maxConsecutiveDays"
> {
  maxConsecutiveDays?: number | null;
}

export interface ListLeaveTypesQueryParams {
  page?: number;
  limit?: number;
  isActive?: boolean;
  isPaid?: boolean;
}

export interface HolidayItem {
  id: string;
  name: string;
  date: string;
  year: number;
  type: HolidayType;
  branchId: string | null;
  description?: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateHolidayInput {
  name: string;
  date: string;
  type?: HolidayType;
  branchId?: string | null;
  description?: string;
  isActive?: boolean;
}

export type UpdateHolidayInput = Partial<CreateHolidayInput>;

export interface ListHolidaysQueryParams {
  page?: number;
  limit?: number;
  year?: number;
  branchId?: string;
  startDate?: string;
  endDate?: string;
  isActive?: boolean;
}

export interface LeaveBalanceItem {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  year: number;
  allocatedDays: number;
  carriedForwardDays: number;
  creditedDays: number;
  debitedDays: number;
  pendingDays: number;
  usedDays: number;
  availableBalance: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface LeaveTransactionItem {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  year: number;
  transactionType: string;
  days: number;
  previousAvailable: number;
  newAvailable: number;
  referenceId: string | null;
  referenceType?: string;
  remarks?: string;
  actorId: string;
  createdAt?: string;
}

export interface LeaveRequestItem {
  id: string;
  employeeId: string;
  employee?: EmployeeSummary;
  leaveTypeId: string;
  leaveTypeSnapshot: {
    name: string;
    code: string;
    isPaid: boolean;
    allowHalfDay: boolean;
    deductWeekends: boolean;
    deductHolidays: boolean;
  };
  startDate: string;
  endDate: string;
  totalDays: number;
  isHalfDay: boolean;
  halfDaySession: HalfDaySession | null;
  yearBreakdown: Array<{ year: number; days: number }>;
  excludedDates?: string[];
  reason: string;
  attachmentUrl?: string;
  reportingManagerId: string | null;
  status: LeaveRequestStatus | string;
  rejectionReason?: string;
  cancellationReason?: string;
  cancellationReviewedBy?: string | null;
  cancellationReviewedAt?: string | null;
  reconciliationNotes?: string;
  approvalTimeline: Array<{
    approverId: string;
    fromStatus: string;
    toStatus: string;
    remarks?: string;
    timestamp: string;
    isOverride: boolean;
  }>;
  appliedAt: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ApplyLeaveInput {
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  isHalfDay?: boolean;
  halfDaySession?: HalfDaySession | null;
  reason: string;
  attachmentUrl?: string;
}

export interface AllocateLeaveInput {
  employeeId: string;
  leaveTypeId: string;
  year: number;
  days: number;
  carriedForwardDays?: number;
  isProRata?: boolean;
  remarks?: string;
}

export interface AdjustLeaveBalanceInput {
  employeeId: string;
  leaveTypeId: string;
  year: number;
  adjustmentType: "CREDIT" | "DEBIT";
  days: number;
  reason: string;
}

export interface ProcessCarryForwardInput {
  fromYear: number;
  toYear: number;
  leaveTypeId?: string;
  employeeId?: string;
}

export interface CompOffRedemptionItem {
  leaveRequestId: string;
  days: number;
  redeemedAt: string;
}

export interface CompOffItem {
  id: string;
  employeeId: string;
  employee?: EmployeeSummary;
  attendanceDate: string;
  overtimeMinutes: number;
  earnedDays: number;
  redeemedDays?: number;
  remainingDays?: number;
  expiredDays?: number;
  expiredAt?: string | null;
  redemptions?: CompOffRedemptionItem[];
  status: CompOffStatus;
  expiryDate: string;
  redeemedAt?: string | null;
  redeemedLeaveRequestId?: string | null;
  reason: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  reviewRemarks?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ListCompOffQueryParams {
  employeeId?: string;
  status?: CompOffStatus;
  scope?: "team" | "org";
  page?: number;
  limit?: number;
}

export interface ClaimCompOffInput {
  attendanceDate: string;
  reason: string;
}

export interface ReviewCompOffInput {
  status: "APPROVED" | "REJECTED";
  earnedDays?: 0.5 | 1;
  remarks?: string;
}

export interface CompOffConfigItem {
  id: string | null;
  validityDays: number;
  minimumQualifyingMinutes: number;
  fullDayThresholdMinutes: number;
  isDefault: boolean;
  leaveTypeHalfDayEnabled: boolean;
  leaveTypeExists: boolean;
  updatedBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface UpdateCompOffConfigInput {
  validityDays?: number;
  minimumQualifyingMinutes?: number;
  fullDayThresholdMinutes?: number;
}

export interface ReconcileLeaveInput {
  action: "APPROVE" | "REJECT";
  remarks: string;
  actualAttendanceDetails: string;
  refundedDays?: number;
  datesWorked?: string[];
  isPayrollProcessed?: boolean;
}
