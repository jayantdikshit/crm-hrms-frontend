import type {
  Employee,
  UserLinkedEmployeeSummary,
} from "@/features/hr/employees/types";
import type { Department } from "@/features/hr/departments/types";
import type { Designation } from "@/features/hr/designations/types";
import type { Branch } from "@/features/hr/branches/types";
import type { Team } from "@/features/hr/teams/types";

export interface LeadMetrics {
  totalLeads: number;
  newLeads: number;
  qualifiedLeads: number;
  convertedLeads: number;
  lostLeads: number;
  conversionRate: number;
  qualificationRate: number;
}

export interface DealMetrics {
  totalDeals: number;
  openDeals: number;
  wonDeals: number;
  lostDeals: number;
  winRate: number;
  avgSalesCycleDays: number;
}

export interface FinancialMetrics {
  totalRevenue?: Record<string, number>;
  avgDealSize?: Record<string, number>;
  pipelineValue?: Record<string, number>;
}

export interface ActivityMetrics {
  totalActivities: number;
  tasksOverdue: number;
  tasksCompletedOnTime: number;
  taskCompletionRate: number;
}

export interface DashboardKpiData {
  period: {
    start: string | null;
    end: string | null;
  };
  scopeLevel: string;
  leadMetrics: LeadMetrics;
  dealMetrics: DealMetrics;
  financialMetrics: FinancialMetrics;
  financialDataHidden: boolean;
  activityMetrics: ActivityMetrics;
}

export interface RecentActivityItem {
  _id: string;
  entityType: string;
  entityId: string;
  type: string;
  subject: string;
  activityDate: string;
  outcome?: string;
  performedBy?: string;
}

export interface DailySummaryData {
  date: string;
  tasksOverdue: number;
  tasksDueToday: number;
  followUpsDueToday: number;
  leadsNeedingAttention: number;
  dealsExpectedToCloseThisWeek: number;
  recentActivities: RecentActivityItem[];
}

export interface FunnelStage {
  stage: string;
  count: number;
  percentOfTotal: number;
  totalAmount?: number;
}

export interface FunnelData {
  leadFunnel: {
    stages: FunnelStage[];
  };
  dealPipeline?: {
    stages: FunnelStage[];
  };
}

export interface LeaderboardRankItem {
  rank: number;
  userId: string;
  name: string;
  dealsWon: number;
  revenueGenerated: number | null;
  currency?: string;
  revenueByCurrency?: Record<string, number> | null;
  leadsConverted: number;
  activitiesCompleted: number;
  quotaAttainment: number | null;
}

export interface LeaderboardData {
  currency?: string;
  rankings: LeaderboardRankItem[];
  financialDataHidden?: boolean;
}

export interface UserItem {
  id: string;
  email: string;
  status: "active" | "inactive" | string;
  roleIds: string[];
  employee?: UserLinkedEmployeeSummary | null;
  lastLoginAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface RoleItem {
  id: string;
  key: string;
  name: string;
  description?: string;
  isSystemRole?: boolean;
  isActive?: boolean;
  isDefault?: boolean;
  permissionIds?: string[];
}

export type EmployeeItem = Employee;

export type DepartmentItem = Department;

export type BranchItem = Branch;

export type DesignationItem = Designation;

export type TeamItem = Team;

export interface PermissionCatalogItem {
  _id: string;
  module: string;
  action: string;
  key: string;
  description?: string;
  isActive: boolean;
}

export type SalesDashboardPeriodPreset =
  | "today"
  | "week"
  | "month"
  | "quarter"
  | "year"
  | "custom";

export type SalesDashboardRoleView =
  | "PERSONAL"
  | "TEAM"
  | "DEPARTMENT"
  | "BUSINESS_HEAD"
  | "ORGANIZATION"
  | "RESTRICTED";

export interface SalesHeadComparisonItem {
  salesHeadId: string;
  salesHeadName: string;
  email: string;
  managersCount: number;
  teamSize: number;
  totalDeals: number;
  openDeals: number;
  wonDeals: number;
  lostDeals: number;
  winRate: number;
  openPipelineValue: number | null;
  weightedPipelineValue: number | null;
  closedWonRevenue: number | null;
  quotaTarget: number | null;
  quotaAttainmentPercent: number | null;
  overdueDealsCount: number;
}

export interface SalesDashboardDrillDownContext {
  targetUserId: string;
  targetName: string;
  targetEmail: string;
  targetRoleKeys: string[];
  scopeMode: "SELF" | "SUBTREE";
  effectiveOwnerIdsCount: number;
  hierarchyPath: Array<{
    userId: string;
    name: string;
    roleKeys: string[];
  }>;
}

export interface SalesDashboardData {
  scopeLevel:
    | "SELF"
    | "TEAM"
    | "SALES_DEPARTMENT"
    | "SALES_ORGANIZATION"
    | "ORGANIZATION";
  roleView: SalesDashboardRoleView;
  financialDataHidden: boolean;
  generatedAt: string;
  period: {
    preset: string;
    startDate: string | null;
    endDate: string | null;
    currency: string;
  };
  kpis: {
    totalDeals: number;
    openDeals: number;
    wonDeals: number;
    lostDeals: number;
    winRate: number;
    avgSalesCycleDays: number;
    periodDealsCreated: number;
    periodWonDeals: number;
    periodWonRevenue: number | null;
    totalPipelineValue: number | null;
    weightedPipelineValue: number | null;
    closedWonRevenue: number | null;
    avgDealSize: number | null;
    quotaTarget: number | null;
    quotaAttainmentPercent: number | null;
    closingThisWeekCount: number;
    overdueDealsCount: number;
    highRiskDealsCount: number;
    pendingApprovalsCount: number;
    stalledDealsCount: number;
  };
  currencyBreakdown: Array<{
    currency: string;
    openCount: number;
    openAmount: number | null;
    weightedAmount: number | null;
    wonCount: number;
    wonAmount: number | null;
    lostCount: number;
    lostAmount: number | null;
  }>;
  pipelineStages: Array<{
    stage: string;
    label: string;
    order: number;
    count: number;
    amount: number | null;
    weightedAmount: number | null;
    avgProbability: number;
  }>;
  forecastCategories: Array<{
    category: string;
    count: number;
    amount: number | null;
    weightedAmount: number | null;
  }>;
  monthlyTrends: Array<{
    month: string;
    dealsCreated: number;
    dealsWon: number;
    revenueWon: number | null;
    weightedPipeline: number | null;
  }>;
  lossAnalysis: {
    byReason: Array<{
      reason: string;
      count: number;
      lostValue: number | null;
    }>;
    byCompetitor: Array<{
      competitor: string;
      count: number;
      lostValue: number | null;
    }>;
  };
  agingAnalysis: {
    avgOpenAgeDays: number;
    avgWonCycleDays: number;
    buckets: Array<{
      label: string;
      count: number;
      amount: number | null;
    }>;
  };
  atRiskDeals: Array<{
    dealId: string;
    title: string;
    stage: string;
    status: string;
    amount: number | null;
    currency: string;
    expectedCloseDate: string | null;
    ownerId: string | null;
    ownerName: string;
    daysStalled: number;
    daysInCurrentStage: number;
    riskLevel: string;
    riskReasons: string[];
  }>;
  actionCenter: {
    dealsClosingSoon: Array<{
      dealId: string;
      title: string;
      stage: string;
      amount: number | null;
      currency: string;
      expectedCloseDate: string | null;
      nextStep: string | null;
      ownerId: string | null;
      ownerName: string;
      approvalStatus: string;
    }>;
    overdueDeals: Array<{
      dealId: string;
      title: string;
      stage: string;
      amount: number | null;
      currency: string;
      expectedCloseDate: string | null;
      nextStep: string | null;
      ownerId: string | null;
      ownerName: string;
      approvalStatus: string;
    }>;
    stalledDeals: Array<{
      dealId: string;
      title: string;
      stage: string;
      amount: number | null;
      currency: string;
      expectedCloseDate: string | null;
      nextStep: string | null;
      ownerId: string | null;
      ownerName: string;
      approvalStatus: string;
    }>;
    dealsMissingNextStep: Array<{
      dealId: string;
      title: string;
      stage: string;
      amount: number | null;
      currency: string;
      expectedCloseDate: string | null;
      nextStep: string | null;
      ownerId: string | null;
      ownerName: string;
      approvalStatus: string;
    }>;
    pendingApprovals: Array<{
      dealId: string;
      title: string;
      stage: string;
      amount: number | null;
      currency: string;
      expectedCloseDate: string | null;
      nextStep: string | null;
      ownerId: string | null;
      ownerName: string;
      approvalStatus: string;
    }>;
    pendingQuotations: Array<{
      id: string;
      quoteNumber: string;
      title: string | null;
      status: string;
      dealId: string | null;
      grandTotal: number | null;
      currency: string;
      expiryDate: string | null;
      ownerId: string;
    }>;
    overdueTasksCount: number;
    upcomingTasksCount: number;
    recentActivities: Array<{
      id: string;
      type: string;
      subject: string;
      entityType: string;
      entityId: string;
      activityDate: string;
      performedBy: string;
    }>;
  };
  teamPerformance?: Array<{
    userId: string;
    name: string;
    email: string;
    roleKeys: string[];
    openDeals: number;
    wonDeals: number;
    lostDeals: number;
    winRate: number;
    openPipelineValue: number | null;
    weightedPipelineValue: number | null;
    closedWonRevenue: number | null;
    quotaAmount: number | null;
    quotaAttainmentPercent: number | null;
    overdueDealsCount: number;
    highRiskDealsCount: number;
    activitiesCount: number;
  }>;
  managerComparison?: Array<{
    managerId: string;
    managerName: string;
    email: string;
    teamSize: number;
    totalDeals: number;
    openDeals: number;
    wonDeals: number;
    lostDeals: number;
    winRate: number;
    openPipelineValue: number | null;
    weightedPipelineValue: number | null;
    closedWonRevenue: number | null;
    quotaTarget: number | null;
    quotaAttainmentPercent: number | null;
    overdueDealsCount: number;
  }>;
  salesHeadComparison?: SalesHeadComparisonItem[];
  drillDownContext?: SalesDashboardDrillDownContext;
  orgOverview?: {
    unassignedDealsCount: number;
    activeSalesHeadsCount: number;
    activeSalesManagersCount: number;
    activeSalesExecutivesCount: number;
    quotaConfiguredUsersCount: number;
  };
}

export interface AnalyticsForecastData {
  forecastPeriod: string;
  currency: string;
  financialDataHidden: boolean;
  pipelineValue: number | null;
  weightedForecast: number | null;
  pipelineByCurrency?: Record<string, number> | null;
  weightedByCurrency?: Record<string, number> | null;
  closingThisQuarter: {
    count: number;
    pipelineAmount: number | null;
    weightedAmount: number | null;
  };
  atRiskDeals: Array<{
    dealId: string;
    name: string;
    expectedCloseDate: string | null;
    daysStalled: number;
    amount: number;
    stage: string;
  }>;
  confidence: "HIGH" | "MEDIUM" | "LOW";
  confidenceNote: string;
}

export interface AnalyticsQuotaComparisonData {
  year: number;
  month: number | null;
  currency: string;
  financialDataHidden: boolean;
  quotaRecords: Array<{
    userId: string;
    name: string;
    quotaAmount: number | null;
    actualRevenue: number | null;
    attainmentPercent: number | null;
    quotaExists: boolean;
    note?: string;
  }>;
}

export interface EmployeeDashboardAttendanceSummary {
  isCheckedIn: boolean;
  isOnBreak: boolean;
  checkInTime: string | null;
  checkOutTime: string | null;
  status: string | null;
  attendanceDate: string | null;
  officeVerificationMode?: "IP_ONLY" | "GPS_ONLY" | null;
  workMode?: "OFFICE" | "WORK_FROM_HOME" | "ON_DUTY" | null;
  approvedWorkMode?: "OFFICE" | "WORK_FROM_HOME" | "ON_DUTY" | null;
  isRemoteAllowed?: boolean;
}

export interface EmployeeDashboardLeaveBalanceItem {
  leaveTypeId: string;
  leaveTypeName: string;
  allocated: number;
  carriedForward?: number;
  used: number;
  pending: number;
  available: number;
}

export interface EmployeeDashboardLeaveSummary {
  totalAvailableDays: number;
  totalPendingDays: number;
  pendingRequestsCount: number;
  balances: EmployeeDashboardLeaveBalanceItem[];
}

export interface EmployeeDashboardSalarySummary {
  salaryBasis: string;
  salaryAmount: number;
  salaryFrequency: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: string;
  monthlyGrossSalary: number | null;
  monthlyNetSalary: number | null;
  monthlyTotalCtc: number | null;
}

export interface EmployeeDashboardExpenseSummary {
  pendingCount: number;
  approvedCount: number;
  reimbursedCount: number;
  totalCount: number;
  totalPendingAmount: number;
}

export interface EmployeeDashboardPayrollSummary {
  payslipId: string;
  payrollPeriodId: string;
  periodName: string;
  month: number;
  year: number;
  netSalary: number;
  currency: string;
  generatedAt: string;
}

export interface EmployeeDashboardOnboardingSummary {
  onboardingStatus: string;
  accountActivated: boolean;
  profileCompleted: boolean;
  bankDetailsSubmitted: boolean;
  documentsSubmitted: boolean;
  incompleteSections: string[];
}

export interface EmployeeDashboardData {
  employee: {
    profile: {
      id: string;
      employeeCode?: string;
      firstName?: string;
      lastName?: string;
      fullName?: string;
      email?: string;
      employmentStatus?: string;
      onboardingStatus?: string | null;
    };
    employmentStatus: string;
    onboardingStatus?: string | null;
  };
  attendance: EmployeeDashboardAttendanceSummary | null;
  leave: EmployeeDashboardLeaveSummary | null;
  salary: EmployeeDashboardSalarySummary | null;
  expenses: EmployeeDashboardExpenseSummary | null;
  payroll: EmployeeDashboardPayrollSummary | null;
  onboarding: EmployeeDashboardOnboardingSummary | null;
}

export interface HrDashboardEmployeeOverview {
  totalEmployees: number;
  active: number;
  probation: number;
  noticePeriod: number;
  pendingApproval: number;
  resigned: number;
  terminated: number;
}

export interface HrDashboardTodayAttendance {
  attendanceDate: string;
  present: number;
  currentlyCheckedIn: number;
  onBreak: number;
  late: number;
  onLeave: number;
  absentFinalized: number;
  notCheckedIn: number;
}

export interface HrDashboardLeaveOverview {
  pendingApprovals: number;
  approvedThisMonth?: number;
  rejectedThisMonth?: number;
}

export interface HrDashboardOnboardingOverview {
  awaitingHrApproval: number;
  inProgress: number;
  completed: number;
  pendingInvite?: number;
}

export interface HrDashboardPayrollOverview {
  periodId: string;
  periodCode: string;
  periodName: string;
  year: number;
  month: number;
  status: string;
  processingStatus: string;
  totalEligibleEmployees: number;
}

export interface HrDashboardPendingReimbursementByCurrency {
  currency: string;
  amount: string;
}

export interface HrDashboardExpenseOverview {
  pendingManagerApprovals: number;
  pendingHrApprovals: number;
  approved: number;
  paid: number;
  totalPendingReimbursementAmount: string;
  currency: string;
  pendingReimbursementsByCurrency: HrDashboardPendingReimbursementByCurrency[];
}

export interface HrDashboardData {
  employeeOverview: HrDashboardEmployeeOverview;
  todayAttendance: HrDashboardTodayAttendance;
  leaveOverview: HrDashboardLeaveOverview;
  onboardingOverview: HrDashboardOnboardingOverview;
  payrollOverview: HrPayrollOverviewNullable;
  expenseOverview: HrDashboardExpenseOverview;
  pendingRegularizations: number;
}

export type HrPayrollOverviewNullable = HrDashboardPayrollOverview | null;

export interface AnalyticsPerformanceTrendPoint {
  period: string;
  dealsCreated: number;
  dealsWon: number;
  dealsClosed: number;
  revenueWon: number;
  revenueByCurrency?: Record<string, number> | null;
}

export interface AnalyticsPerformanceData {
  granularity: "day" | "week" | "month" | "quarter";
  currency: string;
  isMixedCurrency: boolean;
  currencies: string[];
  financialDataHidden: boolean;
  trends: AnalyticsPerformanceTrendPoint[];
  summary: {
    totalRevenueWon: number;
    totalRevenueByCurrency: Record<string, number> | null;
    avgPeriodRevenue: number;
    peakPeriod: string;
    peakPeriodRevenue: number;
  };
}

export interface AnalyticsConversionData {
  period: {
    start: string | null;
    end: string | null;
  };
  leadToQualifiedRate: number;
  leadToWonRate: number;
  conversionBySource: Array<{
    source: string;
    totalLeads: number;
    wonDeals: number;
    conversionRate: number;
  }>;
}

export interface ManagerTeamOverview {
  totalDirectReports: number;
  activeTeamMembers: number;
  pendingApprovalEmployees: number;
  separatedEmployees: number;
}

export interface ManagerAttendanceSemantics {
  presentIncludesLate: boolean;
  lateIsOverlapCount: boolean;
  overlappingMetrics: string[];
  mutuallyExclusiveStates: string[];
}

export interface ManagerTodayAttendance {
  attendanceDate: string;
  activeTeamMembers: number;
  eligibleTeamMembers: number;
  present: number;
  currentlyCheckedIn: number;
  onBreak: number;
  late: number;
  onLeave: number;
  absent: number;
  incomplete: number;
  notCheckedIn: number;
  weeklyOffOrHoliday: number;
  evaluatedAt: string;
  semantics: ManagerAttendanceSemantics;
}

export interface ManagerPendingApprovals {
  leaveRequests: number | null;
  workModeRequests: number | null;
  regularizations: number | null;
  compOffRequests: number | null;
  expenseApprovals: number | null;
}

export interface ManagerDashboardMetadata {
  generatedAt: string;
  defaultTimezone: string;
}

export interface ManagerDashboardData {
  teamOverview: ManagerTeamOverview;
  todayAttendance: ManagerTodayAttendance | null;
  pendingApprovals: ManagerPendingApprovals;
  metadata: ManagerDashboardMetadata;
}

export type ManagerTeamAttendanceCategory =
  | "ALL"
  | "PRESENT"
  | "ARRIVED_LATE"
  | "CHECKED_IN_NOW"
  | "ON_BREAK"
  | "ON_LEAVE"
  | "NOT_CHECKED_IN"
  | "ABSENT"
  | "INCOMPLETE"
  | "OFF_HOLIDAY";

export type ManagerTeamAttendanceRowCategory =
  | Exclude<ManagerTeamAttendanceCategory, "ALL">
  | "BEFORE_SHIFT";

export interface ManagerTeamAttendanceNamedRef {
  id: string;
  name: string;
}

export interface ManagerTeamAttendanceEmployee {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  department: ManagerTeamAttendanceNamedRef | null;
  designation: ManagerTeamAttendanceNamedRef | null;
}

export interface ManagerTeamAttendanceStates {
  isPresent: boolean;
  isLate: boolean;
  isCheckedInNow: boolean;
  isOnBreak: boolean;
  isOnLeave: boolean;
  isNotCheckedIn: boolean;
  isAbsent: boolean;
  isIncomplete: boolean;
  isWeeklyOffOrHoliday: boolean;
  isBeforeShift: boolean;
}

export interface ManagerTeamAttendanceShift {
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  isOvernight: boolean;
}

export interface ManagerTeamAttendanceActiveBreak {
  startTime: string;
  type: "LUNCH" | "TEA" | "PERSONAL" | "OTHER";
  elapsedMinutes: number;
}

export interface ManagerTeamAttendanceItem {
  employee: ManagerTeamAttendanceEmployee;
  attendanceDate: string;
  attendanceStatus:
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
    | "REGULARIZED"
    | null;
  category: ManagerTeamAttendanceRowCategory;
  states: ManagerTeamAttendanceStates;
  shift: ManagerTeamAttendanceShift | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  lateMinutes: number;
  workMode: "OFFICE" | "WORK_FROM_HOME" | "ON_DUTY" | null;
  totalBreakMinutes: number;
  activeBreak: ManagerTeamAttendanceActiveBreak | null;
}

export interface ManagerTeamAttendancePaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface ManagerTeamAttendanceResponse {
  items: ManagerTeamAttendanceItem[];
  meta: ManagerTeamAttendancePaginationMeta;
}

export interface ManagerTeamAttendanceQueryParams {
  category?: ManagerTeamAttendanceCategory;
  search?: string;
  page?: number;
  limit?: number;
}

export type ManagerTeamEmploymentStatus =
  | "pending_approval"
  | "active"
  | "probation"
  | "notice_period"
  | "terminated"
  | "resigned";

export type ManagerTeamEmploymentType =
  | "full_time"
  | "part_time"
  | "contract"
  | "intern";

export interface ManagerTeamNamedRef {
  id: string;
  name: string;
}

export interface ManagerTeamMemberItem {
  employeeId: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  workEmail: string;
  department: ManagerTeamNamedRef | null;
  designation: ManagerTeamNamedRef | null;
  branch: ManagerTeamNamedRef | null;
  team: ManagerTeamNamedRef | null;
  employmentStatus: ManagerTeamEmploymentStatus;
  employmentType: ManagerTeamEmploymentType;
  dateOfJoining: string;
}

export interface ManagerTeamListResponse {
  items: ManagerTeamMemberItem[];
  availableDepartments: ManagerTeamNamedRef[];
  meta: ManagerTeamAttendancePaginationMeta;
}

export interface ManagerTeamQueryParams {
  search?: string;
  employmentStatus?: ManagerTeamEmploymentStatus | "";
  departmentId?: string;
  page?: number;
  limit?: number;
}

export interface ManagerTeamMemberShift {
  id: string;
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  isOvernight: boolean;
  isDefaultFallback: boolean;
}

export interface ManagerTeamMemberProfile extends ManagerTeamMemberItem {
  shift: ManagerTeamMemberShift | null;
  isRemoteAllowed: boolean;
}
