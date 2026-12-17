export type LeadStatus =
  | "new"
  | "contacted"
  | "qualified"
  | "proposal"
  | "negotiation"
  | "won"
  | "lost"
  | "disqualified";

export type LeadSource =
  | "website"
  | "referral"
  | "cold_call"
  | "advertisement"
  | "linkedin"
  | "naukri"
  | "email_campaign"
  | "event"
  | "other";

export type LeadPriority = "low" | "medium" | "high" | "urgent";

export type LeadIndustry =
  | "TECHNOLOGY"
  | "HEALTHCARE"
  | "FINANCE"
  | "MANUFACTURING"
  | "RETAIL"
  | "EDUCATION"
  | "REAL_ESTATE"
  | "TELECOM"
  | "CONSULTING"
  | "MEDIA"
  | "LOGISTICS"
  | "ENERGY"
  | "HOSPITALITY"
  | "OTHER";

export interface LeadAddress {
  street?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
}

export interface AssignableOwner {
  id: string;
  userId?: string;
  email: string;
  name: string;
  employeeCode?: string | null;
  employeeId?: string | null;
  reportingManagerEmployeeId?: string | null;
  reportingManagerUserId?: string | null;
  roles?: Array<{ key: string; name: string }>;
}

export interface Lead {
  id: string;
  _id?: string;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  alternatePhone?: string | null;
  companyName?: string | null;
  jobTitle?: string | null;
  industry?: LeadIndustry | string | null;
  source: LeadSource | string;
  websiteUrl?: string | null;
  linkedinUrl?: string | null;
  status: LeadStatus | string;
  priority?: LeadPriority | string;
  estimatedValue?: number | null;
  address?: LeadAddress | null;
  nextFollowUpDate?: string | null;
  description?: string | null;
  score?: number;
  tags?: string[];
  ownerId?: string | null;
  notes?: Array<{ id: string; content: string; createdBy: string; createdAt?: string }> | string;
  followUps?: Array<{
    id: string;
    scheduledAt: string;
    assignedTo: string;
    status: string;
    notes?: string | null;
    createdBy?: string;
    createdAt?: string;
  }>;
  documents?: Array<{
    id: string;
    fileName: string;
    fileUrl: string;
    fileType?: string | null;
    fileSize?: number;
    uploadedBy?: string;
    uploadedAt?: string;
  }>;
  convertedAt?: string | null;
  convertedCompanyId?: string | null;
  convertedContactId?: string | null;
  convertedDealId?: string | null;
  deletedAt?: string | null;
  deletedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeadAuditTimelineItem {
  id: string;
  action: string;
  targetId?: string | null;
  targetModel?: string | null;
  actorId?: string | null;
  details?: Record<string, unknown>;
  createdAt?: string;
}

export interface ImportLeadsResult {
  total: number;
  successful: number;
  failed: number;
  errors: Array<{ row: number; email?: string; error: string }>;
  created: Lead[];
}

export interface BulkAssignLeadsResult {
  assignedCount: number;
  leadIds: string[];
}

export interface CreateLeadInput {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  alternatePhone?: string;
  companyName?: string;
  jobTitle?: string;
  industry?: LeadIndustry | "";
  source?: LeadSource;
  websiteUrl?: string;
  linkedinUrl?: string;
  status?: LeadStatus;
  priority?: LeadPriority;
  estimatedValue?: number | "";
  score?: number;
  tags?: string[];
  address?: {
    street?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
  };
  nextFollowUpDate?: string;
  description?: string;
  ownerId?: string;
}
