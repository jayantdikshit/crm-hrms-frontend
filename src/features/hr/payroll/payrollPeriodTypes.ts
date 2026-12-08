export type PayrollPeriodStatus =
  | "DRAFT"
  | "PROCESSING"
  | "COMPLETED"
  | "APPROVED"
  | "FINALIZED";

export type PayrollProcessingStatus =
  | "NOT_STARTED"
  | "PROCESSING"
  | "COMPLETED"
  | "COMPLETED_WITH_ERRORS"
  | "FAILED";

export type PayrollFrequency = "MONTHLY";

export type PayrollRecordStatus = "CALCULATED" | "APPROVED" | "INVALIDATED";

export type PayrollPeriodSortField =
  | "startDate"
  | "endDate"
  | "paymentDate"
  | "year"
  | "month"
  | "status"
  | "createdAt"
  | "periodCode";

export interface PayrollPeriodProcessingSummary {
  processingStatus: PayrollProcessingStatus;
  totalEligibleEmployees: number;
  processedEmployees: number;
  successfulEmployees: number;
  failedEmployees: number;
  skippedUpToDateEmployees: number;
  recalculatedEmployees: number;
  processingAttempts: number;
  startedAt: string | null;
  completedAt: string | null;
  lastAttemptAt: string | null;
  lastErrorSummary: string | null;
}

export interface PayrollPeriodApprovalSummary {
  approvedBy: string | null;
  approvedAt: string | null;
  approvedRecordsCount: number;
  alreadyApprovedRecordsCount: number;
  totalGrossEarnings: string | null;
  totalDeductions: string | null;
  totalEmployerContributions: string | null;
  totalNetSalary: string | null;
  totalEmployerCost: string | null;
  reason: string | null;
  acknowledgeAnomalies: boolean;
  acknowledgedAnomalyEmployees: number;
  acknowledgedWarningCodes: string[];
}

export interface PayrollPeriod {
  id: string;
  periodName: string;
  periodCode: string;
  payrollFrequency: PayrollFrequency;
  startDate: string;
  endDate: string;
  paymentDate: string;
  month: number;
  year: number;
  status: PayrollPeriodStatus;
  processing: PayrollPeriodProcessingSummary;
  approval?: PayrollPeriodApprovalSummary | null;
  notes: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface ListPayrollPeriodsQueryParams {
  search?: string;
  year?: number;
  month?: number;
  status?: PayrollPeriodStatus;
  payrollFrequency?: PayrollFrequency;
  sortBy?: PayrollPeriodSortField;
  sortOrder?: "asc" | "desc";
  page?: number;
  limit?: number;
}

export interface CreatePayrollPeriodInput {
  periodName: string;
  periodCode?: string;
  startDate: string;
  endDate: string;
  paymentDate: string;
  month: number;
  year: number;
  payrollFrequency?: PayrollFrequency;
  notes?: string;
}

export interface UpdatePayrollPeriodInput {
  periodName?: string;
  startDate?: string;
  endDate?: string;
  paymentDate?: string;
  notes?: string;
}

export interface UpdatePayrollPeriodStatusInput {
  status: PayrollPeriodStatus;
  reason?: string;
  acknowledgeAnomalies?: boolean;
}

export interface ProcessPayrollPeriodInput {
  batchSize?: number;
}

export interface PayrollPeriodProcessingStatusResponse {
  payrollPeriodId: string;
  periodCode: string;
  periodStatus: PayrollPeriodStatus;
  processingStatus: PayrollProcessingStatus;
  totalEligibleEmployees: number;
  processedEmployees: number;
  successfulEmployees: number;
  failedEmployees: number;
  remainingEmployees: number;
  staleEmployees: number;
  skippedUpToDateEmployees: number;
  recalculatedEmployees: number;
  processingAttempts: number;
  startedAt: string | null;
  completedAt: string | null;
  lastAttemptAt: string | null;
  lastErrorSummary: string | null;
  canRetry: boolean;
  canComplete: boolean;
}

export interface ListPayrollProcessingFailuresQueryParams {
  page?: number;
  limit?: number;
}

export interface PayrollProcessingFailureItem {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  errorCode: string;
  errorMessage: string;
  attemptNumber: number;
  lastAttemptAt: string;
  retryEligible: boolean;
  resolutionStatus: "UNRESOLVED";
}

export interface ListPayrollReviewRecordsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  departmentId?: string;
  branchId?: string;
  status?: PayrollRecordStatus;
  hasAnomalies?: boolean;
}

export interface PayrollReviewAttentionEmployee {
  employeeId: string | null;
  employeeCode: string;
  employeeName: string | null;
  issueType:
    | "PROCESSING_FAILURE"
    | "STALE_RECORD"
    | "UNPROCESSED"
    | "INELIGIBLE_ACTIVE_RECORD"
    | "BLOCKING_ANOMALY"
    | "REVIEWABLE_ANOMALY";
  severity: "BLOCKING" | "WARNING";
  message: string;
  codes: string[];
}

export interface PayrollReviewSummaryResponse {
  period: {
    id: string;
    periodCode: string;
    periodName: string;
    payrollFrequency: string;
    startDate: string;
    endDate: string;
    paymentDate: string;
    month: number;
    year: number;
    version: number;
  };
  periodStatus: PayrollPeriodStatus;
  processingStatus: PayrollProcessingStatus;
  currency: string;
  totalEligibleEmployees: number;
  totalCalculatedEmployees: number;
  totalApprovedEmployees: number;
  totalPendingApprovalEmployees: number;
  totalInvalidatedEmployees: number;
  totalProcessingFailures: number;
  totalGrossEarnings: string;
  totalEmployeeDeductions: string;
  totalNetSalary: string;
  totalEmployerContributions: string;
  totalEmployerCost: string;
  employeesRequiringAttention: PayrollReviewAttentionEmployee[];
  readiness: {
    isProcessingActive: boolean;
    unprocessedCount: number;
    staleCount: number;
    unresolvedFailuresCount: number;
    ineligibleRecordsCount: number;
    hasBlockingAnomalies: boolean;
    reviewableAnomalyCount: number;
    blockingWarningCodes: string[];
    reviewableWarningCodes: string[];
  };
  approvalEligibility: {
    canApprove: boolean;
    alreadyApproved: boolean;
    requiresAnomalyAcknowledgment: boolean;
    blockingReasons: string[];
  };
  approval: PayrollPeriodApprovalSummary | null;
}

export interface PayrollReviewRecordListItem {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  employmentStatus: string;
  departmentId: string | null;
  branchId: string | null;
  status: PayrollRecordStatus;
  grossEarnings: string;
  employeeDeductions: string;
  netSalary: string;
  employerContributions: string;
  employerCost: string;
  payableDays: number;
  lopDays: number;
  calculationVersion: number;
  calculatedAt: string;
  approvedAt: string | null;
  approvedBy: string | null;
  invalidatedAt: string | null;
  invalidationReason: string | null;
  warnings: string[];
  leaveAttendanceMismatchDates: string[];
}

export interface PayrollSnapshotComponent {
  componentId: string;
  componentCode: string;
  componentName: string;
  classification: "EARNING" | "EMPLOYEE_DEDUCTION" | "EMPLOYER_CONTRIBUTION";
  calculationMethod: "FIXED" | "PERCENTAGE" | "BALANCE";
  percentage: number | null;
  percentageOf: string | null;
  monthlyBaseAmount: string;
  monthlyCalculatedAmount: string;
  prorationApplied: boolean;
  payableDays: number;
  calendarDays: number;
  finalAmount: string;
}

export interface PayrollReviewRecordDetailResponse {
  id: string;
  persisted: true;
  payrollPeriodId: string;
  employeeId: string;
  salaryAssignmentId: string;
  salaryStructureId: string;
  grossEarnings: string;
  totalDeductions: string;
  employerContributions: string;
  netSalary: string;
  employerCost: string;
  status: PayrollRecordStatus;
  calculatedAt: string;
  calculationVersion: number;
  version: number;
  approvedAt: string | null;
  approvedBy: string | null;
  invalidatedAt: string | null;
  invalidatedBy: string | null;
  invalidationReason: string | null;
  warnings: string[];
  leaveAttendanceMismatchDates: string[];
  calculationSnapshot: {
    engineVersion: string;
    periodCode: string;
    periodName: string;
    startDate: string;
    endDate: string;
    employeeCode: string;
    employeeName: string;
    salaryStructureCode: string;
    salaryStructureName: string;
    salaryBasis: string;
    currency: string;
    calendarDays: number;
    tenureCalendarDays: number;
    eligibleWorkingDays: number;
    presentDays: number;
    halfDays: number;
    paidLeaveDays: number;
    unpaidLeaveDays: number;
    totalLopDays: number;
    payableDays: number;
    prorationPolicy: string;
    prorationApplied: boolean;
    prorationFactor: string;
    earnings: PayrollSnapshotComponent[];
    deductions: PayrollSnapshotComponent[];
    employerContributions: PayrollSnapshotComponent[];
    grossEarnings: string;
    totalDeductions: string;
    employerContributionsTotal: string;
    netSalary: string;
    netPayClamped: boolean;
    attendanceLeaveWarnings: string[];
    leaveAttendanceMismatchDates: string[];
  };
}

export interface ApprovePayrollPeriodInput {
  reason?: string;
  acknowledgeAnomalies?: boolean;
}

export interface ApprovePayrollPeriodResponse {
  payrollPeriodId: string;
  periodCode: string;
  periodStatus: PayrollPeriodStatus;
  approvedRecordsCount: number;
  alreadyApprovedRecordsCount: number;
  approvedBy: string;
  approvedAt: string;
  totalGrossEarnings: string;
  totalEmployeeDeductions: string;
  totalEmployerContributions: string;
  totalNetSalary: string;
  totalEmployerCost: string;
  calculationVersionsApproved: Record<string, number>;
  eligibleForFinalization: boolean;
  version: number;
}

// ── Payroll Settings & Calculation Rules ────────────────────────────────────

export type WorkingDaysPolicy =
  | "CALENDAR_DAYS"
  | "EXCLUDE_WEEKLY_OFFS"
  | "FIXED_30_DAYS"
  | "FIXED_WORKING_DAYS";

export type PayrollRoundingMode =
  | "HALF_EVEN"
  | "HALF_UP"
  | "HALF_DOWN"
  | "FLOOR"
  | "CEIL";

export type PayrollProrationPolicy =
  | "CALENDAR_DAYS"
  | "FIXED_30_DAYS"
  | "WORKING_DAYS";

export type NegativeNetPayPolicy = "REJECT" | "CLAMP_TO_ZERO";

export interface PayrollSettings {
  id: string;
  currency: string;
  currencyPrecision: number;
  payrollFrequency: PayrollFrequency;
  cutoffDay: number;
  paymentDay: number;
  financialYearStartMonth: number;
  workingDaysPolicy: WorkingDaysPolicy;
  fixedWorkingDaysPerMonth: number | null;
  isPayrollProcessingEnabled: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface UpdatePayrollSettingsInput {
  currency?: string;
  payrollFrequency?: PayrollFrequency;
  cutoffDay?: number;
  paymentDay?: number;
  financialYearStartMonth?: number;
  workingDaysPolicy?: WorkingDaysPolicy;
  fixedWorkingDaysPerMonth?: number | null;
  isPayrollProcessingEnabled?: boolean;
}

export interface StatutoryCalculationFlags {
  pfEnabled: boolean;
  esiEnabled: boolean;
  ptEnabled: boolean;
  tdsEnabled: boolean;
}

export interface PayrollCalculationRules {
  id: string;
  roundingMode: PayrollRoundingMode;
  roundingPrecision: number;
  prorationPolicy: PayrollProrationPolicy;
  prorateFixedComponents: boolean;
  prorateDeductions: boolean;
  prorateEmployerContributions: boolean;
  negativeNetPayPolicy: NegativeNetPayPolicy;
  statutoryConfig: StatutoryCalculationFlags;
  componentExecutionOrder: string[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateCalculationRulesInput {
  roundingMode?: PayrollRoundingMode;
  roundingPrecision?: number;
  prorationPolicy?: PayrollProrationPolicy;
  prorateFixedComponents?: boolean;
  prorateDeductions?: boolean;
  prorateEmployerContributions?: boolean;
  negativeNetPayPolicy?: NegativeNetPayPolicy;
  statutoryConfig?: Partial<StatutoryCalculationFlags>;
  componentExecutionOrder?: string[];
}

export type PayrollConfigPreviewCalculationType = "FIXED" | "PERCENTAGE";

export interface PayrollConfigPreviewComponentInput {
  componentId: string;
  calculationType: PayrollConfigPreviewCalculationType;
  amount?: number | null;
  percentage?: number | null;
  percentageOf?: string | null;
}

export interface CalculatePayrollConfigPreviewInput {
  components: PayrollConfigPreviewComponentInput[];
  totalDaysInPeriod?: number;
  payableDays?: number;
}

export interface PayrollConfigPreviewLineItem {
  componentId: string;
  code: string;
  name: string;
  type: "EARNING" | "EMPLOYEE_DEDUCTION" | "EMPLOYER_CONTRIBUTION";
  calculationType: PayrollConfigPreviewCalculationType;
  percentageOf: string | null;
  percentage: number | null;
  baseAmount: number | null;
  prorated: boolean;
  calculatedAmount: number;
}

export interface PayrollConfigPreviewResult {
  currency: string;
  roundingMode: PayrollRoundingMode;
  roundingPrecision: number;
  proration: {
    applied: boolean;
    policy: PayrollProrationPolicy;
    totalDaysInPeriod: number | null;
    payableDays: number | null;
    factor: number;
  };
  executionOrder: string[];
  earnings: PayrollConfigPreviewLineItem[];
  deductions: PayrollConfigPreviewLineItem[];
  employerContributions: PayrollConfigPreviewLineItem[];
  summary: {
    grossEarnings: number;
    totalDeductions: number;
    employerContributions: number;
    netSalary: number;
    netPayClamped: boolean;
  };
}

// ── HR Payslip Management ───────────────────────────────────────────────────

export interface ListPeriodPayslipsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
}

export interface PayslipListItem {
  id: string;
  payrollPeriodId: string;
  payrollRecordId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  currency: string;
  grossEarnings: string;
  totalDeductions: string;
  netSalary: string;
  payrollCalculationVersion: number;
  templateVersion: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  generatedAt: string;
  generatedBy: string;
}

export interface PayslipDetail extends PayslipListItem {
  periodCode: string;
  periodName: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

// ── Payroll Reports & Finalized History ─────────────────────────────────────

export interface MonthlySummaryReportQueryParams {
  year?: number;
  month?: number;
  branchId?: string;
  departmentId?: string;
}

export interface ReportPayrollPeriodMeta {
  periodId: string;
  periodCode: string;
  periodName: string;
  startDate: string;
  endDate: string;
  paymentDate: string;
  month: number;
  year: number;
  finalizedAt: string;
}

export interface MonthlySummaryCurrencyRow {
  currency: string;
  totalEmployees: number;
  totalRecords: number;
  totalGrossEarnings: string;
  totalEmployeeDeductions: string;
  totalNetSalary: string;
  totalEmployerContributions: string;
  totalEmployerCost: string;
  totalLOPDays: number;
}

export interface MonthlySummaryReportResponse {
  payrollPeriods: ReportPayrollPeriodMeta[];
  summaries: MonthlySummaryCurrencyRow[];
}

export interface DepartmentWiseReportRow {
  departmentId: string | null;
  departmentName: string;
  currency: string;
  employeeCount: number;
  recordCount: number;
  grossEarnings: string;
  employeeDeductions: string;
  netSalary: string;
  employerContributions: string;
  employerCost: string;
}

export interface BranchWiseReportRow {
  branchId: string | null;
  branchName: string;
  currency: string;
  employeeCount: number;
  recordCount: number;
  grossEarnings: string;
  deductions: string;
  netSalary: string;
  employerContributions: string;
  employerCost: string;
}

export interface EmployeeWiseReportQueryParams {
  year?: number;
  month?: number;
  departmentId?: string;
  branchId?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface EmployeeWiseReportRow {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  department: { id: string | null; name: string };
  branch: { id: string | null; name: string };
  currency: string;
  periodCount: number;
  grossEarnings: string;
  deductions: string;
  netSalary: string;
  employerContributions: string;
  employerCost: string;
  totalLOPDays: number;
}

export interface PayrollComponentReportQueryParams {
  year?: number;
  month?: number;
  componentType?: "EARNING" | "EMPLOYEE_DEDUCTION" | "EMPLOYER_CONTRIBUTION";
}

export interface PayrollComponentReportRow {
  componentId: string;
  componentName: string;
  componentCode: string;
  componentType: "EARNING" | "EMPLOYEE_DEDUCTION" | "EMPLOYER_CONTRIBUTION";
  currency: string;
  totalAmount: string;
  employeeCount: number;
  recordCount: number;
}

export interface ListPayrollHistoryQueryParams {
  page?: number;
  limit?: number;
  year?: number;
  month?: number;
  status?: PayrollPeriodStatus;
  search?: string;
}

export interface PayrollHistoryListItem {
  periodId: string;
  periodCode: string;
  periodName: string;
  startDate: string;
  endDate: string;
  paymentDate: string;
  month: number;
  year: number;
  status: PayrollPeriodStatus;
  currency: string | null;
  totalEmployees: number;
  totalGrossEarnings: string;
  totalDeductions: string;
  totalNetSalary: string;
  totalEmployerContributions: string;
  totalEmployerCost: string;
  finalizedAt: string;
}

export interface PayrollHistoryCurrencyTotals {
  currency: string;
  approvedEmployees: number;
  totalGrossEarnings: string;
  totalDeductions: string;
  totalNetSalary: string;
  totalEmployerContributions: string;
  totalEmployerCost: string;
}

export interface PayrollHistoryApprovalInfo {
  approvedBy: string | null;
  approvedAt: string | null;
  reason: string | null;
  acknowledgeAnomalies: boolean;
  acknowledgedAnomalyEmployees: number;
  acknowledgedWarningCodes: string[];
}

export interface PayrollHistoryDetails {
  periodId: string;
  periodCode: string;
  periodName: string;
  payrollFrequency: string;
  startDate: string;
  endDate: string;
  paymentDate: string;
  month: number;
  year: number;
  status: PayrollPeriodStatus;
  finalizedAt: string;
  finalizedBy: string | null;
  approvedEmployeeCount: number;
  excludedInvalidatedCount: number;
  generatedPayslipsCount: number;
  currency: string | null;
  totalGrossEarnings: string;
  totalDeductions: string;
  totalNetSalary: string;
  totalEmployerContributions: string;
  totalEmployerCost: string;
  totalsByCurrency: PayrollHistoryCurrencyTotals[];
  approval: PayrollHistoryApprovalInfo | null;
}

// ── Period Attendance Readiness Summary ─────────────────────────────────────

export type PayrollAttendanceWarningCode =
  | "UNFINALIZED_MISSING_DAYS"
  | "OPEN_ATTENDANCE_SESSION"
  | "INCOMPLETE_ATTENDANCE_RECORD"
  | "DUPLICATE_ATTENDANCE_RECORD"
  | "UNAPPROVED_REGULARIZED_ATTENDANCE"
  | "LEAVE_ATTENDANCE_MISMATCH"
  | "OUTSIDE_TENURE_ATTENDANCE"
  | "PENDING_LEAVE_CANCELLATION_RECONCILIATION";

export interface PayrollAttendanceSummaryQueryParams {
  branchId?: string;
  departmentId?: string;
  employeeId?: string;
  anomaliesOnly?: boolean;
}

export interface EmployeePayrollAttendanceSummary {
  employeeId: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  employmentStatus: string;
  branchId: string;
  departmentId: string;
  scheduledWorkingDays: number;
  evaluatableWorkingDays: number;
  presentDays: number;
  halfDays: number;
  absentDays: number;
  incompleteDays: number;
  missingDays: number;
  leaveSummary: {
    paidLeaveDays: number;
    unpaidLeaveDays: number;
    totalLeaveDays: number;
    pendingCancellationLeaveDays: number;
  };
  anomalies: {
    hasAnomalies: boolean;
    duplicateAttendanceDates: string[];
    unapprovedRegularizedDates: string[];
    openSessionDates: string[];
    incompleteDates: string[];
    missingDates: string[];
    leaveAttendanceMismatchDates: string[];
    outsideTenureAttendanceDates: string[];
    warnings: PayrollAttendanceWarningCode[];
  };
}

export interface PayrollPeriodAttendanceSummaryResponse {
  period: {
    id: string;
    periodCode: string;
    periodName: string;
    status: PayrollPeriodStatus;
    startDate: string;
    endDate: string;
    calendarDays: number;
  };
  finalization: {
    attendanceFinalized: boolean;
    finalizationBasis: string;
    periodEnded: boolean;
    hasUnresolvedGaps: boolean;
    unresolvedEmployeeCount: number;
    totalMissingDays: number;
    totalIncompleteDays: number;
    totalDuplicateAttendanceDays: number;
    totalUnapprovedRegularizedDays: number;
  };
  summary: {
    totalEligibleEmployees: number;
    returnedEmployeesCount: number;
    employeesWithAnomalies: number;
    totals: {
      totalScheduledWorkingDays: number;
      totalPresentDays: number;
      totalHalfDays: number;
      totalAbsentDays: number;
      totalIncompleteDays: number;
      totalMissingDays: number;
      totalPaidLeaveDays: number;
      totalUnpaidLeaveDays: number;
      totalPendingCancellationLeaveDays: number;
    };
  };
  employees: EmployeePayrollAttendanceSummary[];
}

// ── Individual Employee Payroll Preview & Calculation ───────────────────────

export interface CalculatePayrollPreviewInput {
  payrollPeriodId: string;
  employeeId: string;
}

export interface CalculateEmployeePayrollInput
  extends CalculatePayrollPreviewInput {
  recalculate?: boolean;
}

export interface PayrollCalculationPreviewResponse {
  persisted: false;
  snapshot: PayrollReviewRecordDetailResponse["calculationSnapshot"];
}

export interface PayrollRecordCreateResponse {
  id: string;
  persisted: true;
  payrollPeriodId: string;
  employeeId: string;
  grossEarnings: string;
  totalDeductions: string;
  employerContributions: string;
  netSalary: string;
  status: PayrollRecordStatus;
  calculatedAt: string;
  calculationVersion: number;
  version: number;
  calculationSnapshot: PayrollReviewRecordDetailResponse["calculationSnapshot"];
}
