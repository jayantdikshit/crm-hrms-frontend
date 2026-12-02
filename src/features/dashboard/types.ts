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
  leadsConverted: number;
  activitiesCompleted: number;
  quotaAttainment: number | null;
}

export interface LeaderboardData {
  rankings: LeaderboardRankItem[];
  financialDataHidden?: boolean;
}

export interface UserItem {
  id: string;
  email: string;
  status: "active" | "inactive" | string;
  roleIds: string[];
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
  permissionIds?: string[];
}

export interface EmployeeItem {
  id: string;
  userId?: string | null;
  employeeCode: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  phoneNumber?: string;
  departmentId?: string | null;
  designationId?: string | null;
  branchId?: string | null;
  teamId?: string | null;
  reportingManagerId?: string | null;
  employmentType?: string;
  employmentStatus?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DepartmentItem {
  id: string;
  name: string;
  code?: string;
  description?: string;
  isActive?: boolean;
  createdAt?: string;
}

export interface BranchItem {
  id: string;
  name: string;
  code?: string;
  address?: string;
  timezone?: string;
  isActive?: boolean;
  createdAt?: string;
}

export interface DesignationItem {
  id: string;
  name: string;
  title?: string;
  code?: string;
  description?: string;
  isActive?: boolean;
  createdAt?: string;
}

export interface TeamItem {
  id: string;
  name: string;
  description?: string;
  departmentId: string;
  isActive?: boolean;
  createdAt?: string;
}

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
  | "ORGANIZATION"
  | "RESTRICTED";

export interface SalesDashboardData {
  scopeLevel: "SELF" | "TEAM" | "SALES_DEPARTMENT" | "ORGANIZATION";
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
  pipelineValue: number;
  weightedForecast: number;
  closingThisQuarter: {
    count: number;
    pipelineAmount: number;
    weightedAmount: number;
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

