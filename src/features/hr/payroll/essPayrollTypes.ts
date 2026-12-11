export interface EssPayrollHistoryItem {
  periodId: string;
  periodCode: string;
  periodName: string;
  startDate: string;
  endDate: string;
  paymentDate: string;
  month: number;
  year: number;
  grossEarnings: string;
  totalDeductions: string;
  employerContributions: string;
  employerCost: string;
  netSalary: string;
  currency: string;
  payrollRecordId: string;
  payrollCalculationVersion: number;
  payslipAvailable: boolean;
}

export interface EssPayrollSnapshotComponent {
  componentId: string;
  componentCode: string;
  componentName: string;
  classification: "EARNING" | "EMPLOYEE_DEDUCTION" | "EMPLOYER_CONTRIBUTION";
  calculationMethod: string;
  monthlyBaseAmount: string;
  monthlyCalculatedAmount: string;
  prorationApplied: boolean;
  payableDays: number;
  calendarDays: number;
  finalAmount: string;
}

export interface EssPayrollLopSummary {
  calendarDays: number;
  payableDays: number;
  presentDays: number;
  halfDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  unpaidLeaveLopDays: number;
  attendanceAbsenceDays: number;
  attendanceAbsenceLopDays: number;
  halfDayDeductions: number;
  totalLopDays: number;
}

export interface EssPayrollHistoryDetails {
  periodId: string;
  periodCode: string;
  periodName: string;
  startDate: string;
  endDate: string;
  paymentDate: string;
  month: number;
  year: number;
  finalizedAt: string;
  payrollRecordId: string;
  employeeId: string;
  payrollCalculationVersion: number;
  payslipAvailable: boolean;
  grossEarnings: string;
  totalDeductions: string;
  employerContributions: string;
  employerCost: string;
  netSalary: string;
  currency: string;
  lopSummary: EssPayrollLopSummary;
  calculationSnapshot: {
    payrollPeriodId: string;
    periodCode: string;
    periodName: string;
    startDate: string;
    endDate: string;
    month: number;
    year: number;
    salaryStructureCode: string;
    salaryStructureName: string;
    salaryBasis: string;
    currency: string;
    calendarDays: number;
    payableDays: number;
    prorationApplied: boolean;
    prorationFactor: number;
    earnings: EssPayrollSnapshotComponent[];
    deductions: EssPayrollSnapshotComponent[];
    employerContributions: EssPayrollSnapshotComponent[];
    grossEarnings: string;
    totalDeductions: string;
    employerContributionsTotal: string;
    netSalary: string;
    netPayClamped: boolean;
  };
}

export interface EssPayslipMetadata {
  id: string;
  payrollPeriodId: string;
  payrollRecordId: string;
  employeeId: string;
  periodCode: string;
  periodName: string;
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
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface ListEssPayrollHistoryQueryParams {
  page?: number;
  limit?: number;
  year?: number;
  month?: number;
}

export interface EssPayrollPaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage?: boolean;
  hasPreviousPage?: boolean;
}

export interface PaginatedEssPayrollHistoryResponse {
  data: EssPayrollHistoryItem[];
  meta: EssPayrollPaginationMeta;
}
