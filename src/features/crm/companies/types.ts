export const COMPANY_INDUSTRIES = [
  "TECHNOLOGY",
  "HEALTHCARE",
  "FINANCE",
  "MANUFACTURING",
  "RETAIL",
  "EDUCATION",
  "REAL_ESTATE",
  "TELECOM",
  "CONSULTING",
  "MEDIA",
  "LOGISTICS",
  "ENERGY",
  "HOSPITALITY",
  "OTHER",
] as const;

export type CompanyIndustry = (typeof COMPANY_INDUSTRIES)[number];

export const COMPANY_TYPES = [
  "CUSTOMER",
  "PROSPECT",
  "PARTNER",
  "VENDOR",
  "RESELLER",
  "COMPETITOR",
  "OTHER",
] as const;

export type CompanyType = (typeof COMPANY_TYPES)[number];

export const COMPANY_STATUSES = [
  "ACTIVE",
  "INACTIVE",
  "PROSPECT",
  "CHURNED",
] as const;

export type CompanyStatus = (typeof COMPANY_STATUSES)[number];

export const COMPANY_TIERS = [
  "TIER_1",
  "TIER_2",
  "TIER_3",
  "ENTERPRISE",
  "MID_MARKET",
  "SMB",
  "STANDARD",
  "SILVER",
  "GOLD",
  "PLATINUM",
] as const;

export type CompanyTier = (typeof COMPANY_TIERS)[number];

export const EMPLOYEE_COUNT_RANGES = [
  "1-10",
  "11-50",
  "51-200",
  "201-500",
  "501-1000",
  "1000+",
] as const;

export const ACTIVITY_TYPES = [
  "CALL",
  "EMAIL",
  "MEETING",
  "SMS",
  "NOTE",
  "TASK",
] as const;

export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const ACTIVITY_OUTCOMES = [
  "CONNECTED",
  "BUSY",
  "LEFT_VOICEMAIL",
  "NO_ANSWER",
  "INTERESTED",
  "NOT_INTERESTED",
  "SCHEDULED",
  "SCHEDULED_MEETING",
  "COMPLETED",
  "DONE",
  "CANCELLED",
  "SUCCESS",
  "PENDING",
  "FOLLOW_UP",
  "IN_PROGRESS",
  "FAILED",
  "RESCHEDULED",
  "NO_SHOW",
  "ATTENDED",
  "WRONG_NUMBER",
  "QUALIFIED",
  "DISQUALIFIED",
  "WON",
  "LOST",
  "RESOLVED",
  "CLOSED",
] as const;

export type ActivityOutcome = (typeof ACTIVITY_OUTCOMES)[number];

export interface LabeledEntry {
  label: string;
  value: string;
}

export interface AddressInfo {
  street?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
}

export interface SocialLinksInfo {
  linkedin?: string | null;
  twitter?: string | null;
  facebook?: string | null;
  github?: string | null;
}

export interface EntityNote {
  id: string;
  content: string;
  createdBy: string;
  createdAt: string;
}

export interface EntityDocument {
  id: string;
  fileName: string;
  fileType?: string | null;
  fileSize?: number;
  uploadedBy: string;
  uploadedAt: string;
}

export interface CrmActivity {
  id: string;
  _id?: string;
  entityType: "Company" | "Contact" | "Deal" | "Lead" | "Task";
  entityId: string;
  type: ActivityType | string;
  subject: string;
  description?: string | null;
  activityDate: string;
  durationMinutes?: number | null;
  outcome?: ActivityOutcome | string | null;
  performedBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AssignableOwner {
  userId?: string;
  id?: string;
  email: string;
  name: string;
  firstName?: string | null;
  lastName?: string | null;
  employeeCode?: string | null;
  employeeId?: string | null;
  reportingManagerEmployeeId?: string | null;
  reportingManagerUserId?: string | null;
  departmentId?: string | null;
  teamId?: string | null;
  branchId?: string | null;
  designationId?: string | null;
  employmentStatus?: string | null;
  roles?: Array<{ key: string; name: string }>;
}

export interface AuditHistoryEntry {
  id: string;
  action: string;
  targetId: string | null;
  targetModel: string | null;
  actorId: string | null;
  details: Record<string, unknown>;
  createdAt?: string;
}

export interface PaginatedMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface Company {
  id: string;
  _id?: string;
  name: string;
  legalName?: string | null;
  registrationNumber?: string | null;
  taxId?: string | null;
  status: CompanyStatus | string;
  industry: CompanyIndustry | string;
  type: CompanyType | string;
  tier: CompanyTier | string;
  domain?: string | null;
  website?: string | null;
  email?: string | null;
  phone?: string | null;
  additionalPhones?: LabeledEntry[];
  additionalEmails?: LabeledEntry[];
  address?: AddressInfo | null;
  billingAddress?: AddressInfo | null;
  shippingAddress?: AddressInfo | null;
  socialLinks?: SocialLinksInfo | null;
  annualRevenue?: number | null;
  currency?: string;
  employeeCount?: number | null;
  employeeCountRange?: string | null;
  size?: string | null;
  ownerId?: string | null;
  owner?: { id: string; email?: string } | null;
  parentCompanyId?: string | null;
  parentCompany?: { id: string; name: string } | null;
  primaryContact?: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    jobTitle?: string | null;
  } | null;
  tags?: string[];
  notesCount?: number;
  documentsCount?: number;
  notes?: EntityNote[];
  documents?: EntityDocument[];
  createdBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateCompanyInput {
  name: string;
  legalName?: string;
  registrationNumber?: string;
  taxId?: string;
  industry?: CompanyIndustry | string;
  type?: CompanyType | string;
  tier?: CompanyTier | string;
  status?: CompanyStatus | string;
  domain?: string;
  website?: string;
  email?: string;
  phone?: string;
  additionalPhones?: LabeledEntry[];
  additionalEmails?: LabeledEntry[];
  address?: AddressInfo;
  billingAddress?: AddressInfo;
  shippingAddress?: AddressInfo;
  socialLinks?: SocialLinksInfo;
  annualRevenue?: number | null;
  currency?: string;
  employeeCount?: number | string;
  employeeCountRange?: string;
  size?: string;
  ownerId?: string;
  parentCompanyId?: string;
  tags?: string[];
}

export type UpdateCompanyInput = Partial<CreateCompanyInput>;

export interface ListCompaniesParams {
  search?: string;
  status?: string;
  industry?: string;
  type?: string;
  tier?: string;
  ownerId?: string;
  tag?: string;
  unassignedOnly?: boolean;
  page?: number;
  limit?: number;
  sortBy?: "name" | "createdAt" | "updatedAt" | "annualRevenue" | "employeeCount" | "type" | "tier" | "status";
  sortOrder?: "asc" | "desc";
}

export interface ExportCompaniesParams {
  format?: "csv" | "json";
  search?: string;
  status?: string;
  industry?: string;
  type?: string;
  tier?: string;
  ownerId?: string;
  tag?: string;
  limit?: number;
}

export interface DuplicateCheckCompanyResult {
  exists: boolean;
  duplicateId?: string;
  outsideScope?: boolean;
}

export interface CompanyRelatedSummary {
  contacts: Array<{
    id: string;
    firstName: string;
    lastName: string;
    fullName: string;
    email: string;
    phone: string;
    jobTitle?: string | null;
    isPrimaryContact: boolean;
    decisionRole: string;
    status: string;
    ownerId?: string | null;
  }>;
  primaryContact: Company["primaryContact"] | null;
  leads: Array<{
    id: string;
    firstName?: string | null;
    lastName?: string | null;
    email?: string | null;
    phone?: string | null;
    status: string;
    source: string;
    priority?: string;
    companyName?: string | null;
    estimatedValue?: number | null;
    ownerId: string | null;
    createdAt?: string;
  }>;
  deals: Array<{
    id: string;
    title: string;
    stage: string;
    status: string;
    amount: number | null;
    currency: string;
    probability: number;
    expectedCloseDate?: string | null;
    ownerId: string | null;
    createdAt?: string;
  }>;
  quotations: Array<{
    id: string;
    quoteNumber: string;
    title: string;
    status: string;
    approvalStatus: string;
    grandTotal: number | null;
    currency: string;
    expiryDate?: string;
    ownerId: string | null;
    createdAt?: string;
  }>;
  financialDataHidden: boolean;
}

export interface LogActivityInput {
  type: ActivityType;
  subject: string;
  description?: string;
  activityDate?: string;
  performedAt?: string;
  durationMinutes?: number;
  outcome?: ActivityOutcome;
}

export type UpdateActivityInput = Partial<LogActivityInput>;
