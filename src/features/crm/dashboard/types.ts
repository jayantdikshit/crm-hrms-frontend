export type DashboardScopeLevel =
  | "SELF"
  | "TEAM"
  | "SALES_DEPARTMENT"
  | "SALES_ORGANIZATION"
  | "ORGANIZATION";

export interface DistributionBucket {
  label: string;
  count: number;
}

export interface MonthlyTrendBucket {
  month: string;
  count: number;
}

export interface RepDistributionRow {
  userId: string;
  name: string;
  email: string;
  contactsCount: number;
  activeContactsCount: number;
  companiesCount: number;
  activeCustomersCount: number;
  activitiesCount: number;
}

export interface DuplicateAlertItem {
  matchType: "email" | "phone" | "domain" | "registrationNumber";
  matchValue: string;
  count: number;
  recordIds: string[];
  names: string[];
}

export interface FollowUpItem {
  id: string;
  sourceType: "task" | "activity" | "lead_followup";
  title: string;
  entityType: string;
  entityId: string;
  dueAt: string;
  ownerId: string | null;
  status: string;
  isOverdue: boolean;
}

export interface ContactsCompaniesDashboardData {
  scopeLevel: DashboardScopeLevel;
  roleView?:
    | "PERSONAL"
    | "TEAM"
    | "DEPARTMENT"
    | "BUSINESS_HEAD"
    | "ORGANIZATION"
    | "RESTRICTED";
  financialDataHidden: boolean;
  drillDownContext?: {
    targetUserId: string;
    targetName: string;
    targetEmail: string;
    scopeMode: "SELF" | "SUBTREE";
    effectiveOwnerIdsCount: number;
  };
  kpis: {
    totalContacts: number;
    totalCompanies: number;
    activeContacts: number;
    inactiveContacts: number;
    prospectiveCompanies: number;
    activeCustomers: number;
    totalDecisionMakers: number;
    totalStrategicAccounts?: number;
    unassignedContactsCount?: number;
    unassignedCompaniesCount?: number;
    companiesWithoutContactsCount: number;
    companiesWithoutPrimaryContactsCount: number;
    contactsWithoutCompanyCount: number;
    upcomingFollowUpsCount: number;
    overdueFollowUpsCount: number;
  };
  charts: {
    contactsByStatus: DistributionBucket[];
    companiesByIndustry: DistributionBucket[];
    companiesByType: DistributionBucket[];
    companiesByTier?: DistributionBucket[];
    companiesByLocation?: DistributionBucket[];
    monthlyContactCreation: MonthlyTrendBucket[];
    monthlyCompanyCreation: MonthlyTrendBucket[];
    decisionRoleDistribution: DistributionBucket[];
    contactsByExecutive?: Array<{ userId: string; name: string; count: number }>;
    companiesByExecutive?: Array<{ userId: string; name: string; count: number }>;
    contactsByManager?: Array<{ userId: string; name: string; count: number }>;
    companiesByManager?: Array<{ userId: string; name: string; count: number }>;
    activityDistribution?: DistributionBucket[];
    activityTrends?: Array<{ month: string; count: number }>;
  };
  lists: {
    recentContacts: Array<{
      id: string;
      firstName: string;
      lastName: string;
      email: string;
      status: string;
      decisionRole: string;
      companyId: string | null;
      ownerId: string | null;
      createdAt?: string;
    }>;
    recentlyAddedCompanies: Array<{
      id: string;
      name: string;
      industry: string;
      type: string;
      tier: string;
      status: string;
      annualRevenue: number | null;
      ownerId: string | null;
      createdAt?: string;
    }>;
    recentActivities: Array<{
      id: string;
      entityType: string;
      entityId: string;
      type: string;
      subject: string;
      activityDate: string;
      outcome?: string | null;
      performedBy: string;
    }>;
    upcomingFollowUps: FollowUpItem[];
    overdueFollowUps: FollowUpItem[];
    companiesWithoutContacts: Array<{
      id: string;
      name: string;
      industry: string;
      type: string;
      ownerId: string | null;
    }>;
    contactsWithoutCompany: Array<{
      id: string;
      firstName: string;
      lastName: string;
      email: string;
      decisionRole: string;
      ownerId: string | null;
    }>;
    unassignedContacts?: Array<{
      id: string;
      firstName: string;
      lastName: string;
      email: string;
      createdBy: string | null;
      createdAt?: string;
    }>;
    unassignedCompanies?: Array<{
      id: string;
      name: string;
      industry: string;
      type: string;
      createdBy: string | null;
      createdAt?: string;
    }>;
    companiesWithoutPrimaryContacts?: Array<{
      id: string;
      name: string;
      industry: string;
      type: string;
      ownerId: string | null;
    }>;
    highValueCompanies?: Array<{
      id: string;
      name: string;
      industry: string;
      tier: string;
      annualRevenue: number | null;
      currency: string;
      ownerId: string | null;
    }>;
    duplicateContactAlerts?: DuplicateAlertItem[];
    duplicateCompanyAlerts?: DuplicateAlertItem[];
    executivePerformance?: RepDistributionRow[];
    teamActivitySummary?: {
      totalActivities: number;
      byType: DistributionBucket[];
      byOutcome: DistributionBucket[];
    };
  };
}
