export type SalaryComponentType =
  | "EARNING"
  | "EMPLOYEE_DEDUCTION"
  | "EMPLOYER_CONTRIBUTION";

export type SalaryStructureBasis = "CTC" | "GROSS";
export type SalaryStructureFrequency = "MONTHLY" | "ANNUAL";
export type StructureComponentCalculationType = "FIXED" | "PERCENTAGE" | "BALANCE";
export type StructureComponentPercentageBasis = "BASIC" | "GROSS_SALARY";
export type EmployeeSalaryStatus = "ACTIVE" | "SUPERSEDED";

export type SalaryComponentSortField =
  | "name"
  | "code"
  | "type"
  | "calculationType"
  | "isActive"
  | "createdAt";

export type SalaryStructureSortField =
  | "name"
  | "code"
  | "salaryBasis"
  | "salaryFrequency"
  | "salaryAmount"
  | "isActive"
  | "createdAt";

export type EmployeeSalarySortField = "effectiveFrom" | "createdAt";
export type SortOrder = "asc" | "desc";

export interface SalaryComponentItem {
  id: string;
  name: string;
  code: string;
  type: SalaryComponentType;
  calculationType?: StructureComponentCalculationType | null;
  percentageOf?: string | null;
  defaultValue?: number | null;
  isTaxable: boolean;
  isStatutory: boolean;
  description: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ListSalaryComponentsQueryParams {
  search?: string;
  type?: SalaryComponentType;
  isActive?: boolean;
  isStatutory?: boolean;
  sortBy?: SalaryComponentSortField;
  sortOrder?: SortOrder;
  page?: number;
  limit?: number;
}

export interface CreateSalaryComponentInput {
  name: string;
  code: string;
  type: SalaryComponentType;
  isTaxable?: boolean;
  isStatutory?: boolean;
  description?: string;
  isActive?: boolean;
}

export interface SalaryStructureComponentInput {
  componentId: string;
  calculationType: StructureComponentCalculationType;
  amount?: number;
  percentage?: number;
  percentageOf?: StructureComponentPercentageBasis;
}

export interface SalaryStructureListItem {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  salaryBasis: SalaryStructureBasis;
  salaryFrequency: SalaryStructureFrequency;
  salaryAmount: number;
  grossSalary: number;
  totalCtc: number;
  componentsCount: number;
  isActive: boolean;
  version: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalaryStructureEnrichedComponent {
  componentId: string;
  name: string;
  code: string;
  type: SalaryComponentType;
  calculationType: StructureComponentCalculationType;
  amount?: number;
  percentage?: number;
  percentageOf?: StructureComponentPercentageBasis;
  monthlyAmount: number;
  annualAmount: number;
}

export interface SalaryPeriodSummary {
  grossSalary: number;
  totalEmployeeDeductions?: number;
  employeeDeductions?: number;
  totalEmployerContributions?: number;
  employerContributions?: number;
  totalCtc: number;
  estimatedNetSalary: number;
}

export interface SalaryStructureDetail {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  salaryBasis: SalaryStructureBasis;
  salaryFrequency: SalaryStructureFrequency;
  salaryAmount: number;
  components: SalaryStructureEnrichedComponent[];
  summary: {
    monthly: SalaryPeriodSummary;
    annual: SalaryPeriodSummary;
  };
  isActive: boolean;
  version: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ListSalaryStructuresQueryParams {
  search?: string;
  salaryBasis?: SalaryStructureBasis;
  isActive?: boolean;
  sortBy?: SalaryStructureSortField;
  sortOrder?: SortOrder;
  page?: number;
  limit?: number;
}

export interface SalaryStructureCreateResponse {
  id: string;
  name: string;
  code: string;
  salaryBasis: SalaryStructureBasis;
  salaryFrequency: SalaryStructureFrequency;
  salaryAmount: number;
  isActive: boolean;
  version: number;
  summary: {
    monthly: SalaryPeriodSummary;
    annual: SalaryPeriodSummary;
  };
  createdAt?: string;
}

export interface CreateSalaryStructureInput {
  name: string;
  code: string;
  description?: string;
  salaryBasis: SalaryStructureBasis;
  salaryFrequency: SalaryStructureFrequency;
  salaryAmount: number;
  components: SalaryStructureComponentInput[];
  isActive?: boolean;
}

export interface CalculateSalaryStructureInput {
  salaryBasis: SalaryStructureBasis;
  salaryFrequency: SalaryStructureFrequency;
  salaryAmount: number;
  components: SalaryStructureComponentInput[];
  includeDiagnostics?: boolean;
}

export interface SalaryBreakupLineItem {
  componentId: string;
  name: string;
  code: string;
  type: SalaryComponentType;
  calculationType: StructureComponentCalculationType;
  monthlyAmount: number;
  annualAmount: number;
}

export interface SalaryStructureCalculationDiagnostic {
  componentId: string;
  code: string;
  name: string;
  category: SalaryComponentType;
  calculationType: StructureComponentCalculationType;
  calculationBase: StructureComponentPercentageBasis | "FIXED" | "BALANCE";
  frequency: SalaryStructureFrequency;
  resolvedPeriodAmount: number;
  monthlyAmount: number;
  annualAmount: number;
}

export interface SalaryStructureBreakupResult {
  salaryBasis: SalaryStructureBasis;
  salaryFrequency: SalaryStructureFrequency;
  inputSalaryAmount: number;
  grossSalaryMonthly: number;
  grossSalaryAnnual: number;
  totalEmployerContributionsMonthly: number;
  totalEmployerContributionsAnnual: number;
  totalCtcMonthly: number;
  totalCtcAnnual: number;
  totalEmployeeDeductionsMonthly: number;
  totalEmployeeDeductionsAnnual: number;
  estimatedNetSalaryMonthly: number;
  estimatedNetSalaryAnnual: number;
  summary?: {
    monthly: SalaryPeriodSummary;
    annual: SalaryPeriodSummary;
  };
  earnings: SalaryBreakupLineItem[];
  employeeDeductions: SalaryBreakupLineItem[];
  employerContributions: SalaryBreakupLineItem[];
  diagnostics?: SalaryStructureCalculationDiagnostic[];
}

export interface EmployeeSalarySnapshotComponent {
  componentId: string;
  name: string;
  code: string;
  type: SalaryComponentType;
  calculationType: StructureComponentCalculationType;
  amount: number | null;
  percentage: number | null;
  percentageOf: string | null;
  monthlyAmount: number;
  annualAmount: number;
}

export interface EmployeeSalaryAssignment {
  id: string;
  employeeId: string;
  salaryStructureId: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  salaryBasis: SalaryStructureBasis;
  salaryFrequency: SalaryStructureFrequency;
  salaryAmount: number;
  salaryStructureVersion: number;
  status: EmployeeSalaryStatus | string;
  salarySnapshot: {
    salaryBasis: SalaryStructureBasis;
    salaryFrequency: SalaryStructureFrequency;
    inputSalaryAmount: number;
    salaryStructureName?: string | null;
    salaryStructureCode?: string | null;
    salaryStructureVersion?: number | null;
    snapshotCapturedAt?: string | null;
    grossSalaryMonthly: number;
    grossSalaryAnnual: number;
    totalEmployerContributionsMonthly: number;
    totalEmployerContributionsAnnual: number;
    totalCtcMonthly: number;
    totalCtcAnnual: number;
    totalEmployeeDeductionsMonthly: number;
    totalEmployeeDeductionsAnnual: number;
    estimatedNetSalaryMonthly: number;
    estimatedNetSalaryAnnual: number;
    summary?: {
      monthly: SalaryPeriodSummary;
      annual: SalaryPeriodSummary;
    };
    earnings: EmployeeSalarySnapshotComponent[];
    employeeDeductions: EmployeeSalarySnapshotComponent[];
    employerContributions: EmployeeSalarySnapshotComponent[];
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface EmployeeSalaryHistoryItem {
  id: string;
  employeeId: string;
  salaryStructureId: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  salaryBasis: SalaryStructureBasis;
  salaryFrequency: SalaryStructureFrequency;
  salaryAmount: number;
  status: EmployeeSalaryStatus | string;
  grossSalaryMonthly: number;
  totalCtcMonthly: number;
  estimatedNetSalaryMonthly: number;
  createdAt?: string;
}

export interface ListEmployeeSalaryHistoryQueryParams {
  page?: number;
  limit?: number;
  sortBy?: EmployeeSalarySortField;
  sortOrder?: SortOrder;
}
