import type {
  AddressInfo,
  AuditHistoryEntry,
  AssignableOwner,
  CrmActivity,
  EntityDocument,
  EntityNote,
  LabeledEntry,
  LogActivityInput,
  PaginatedMeta,
  SocialLinksInfo,
  UpdateActivityInput,
} from "../companies/types";

export type {
  AddressInfo,
  AuditHistoryEntry,
  AssignableOwner,
  CrmActivity,
  EntityDocument,
  EntityNote,
  LabeledEntry,
  LogActivityInput,
  PaginatedMeta,
  SocialLinksInfo,
  UpdateActivityInput,
};

export const CONTACT_STATUSES = [
  "ACTIVE",
  "INACTIVE",
  "BOUNCED",
  "UNRESPONSIVE",
] as const;

export type ContactStatus = (typeof CONTACT_STATUSES)[number];

export const DECISION_ROLES = [
  "DECISION_MAKER",
  "INFLUENCER",
  "EVALUATOR",
  "END_USER",
  "GATEKEEPER",
  "CHAMPION",
  "OTHER",
] as const;

export type DecisionRole = (typeof DECISION_ROLES)[number];

export interface ContactCompanySummary {
  id: string;
  name: string;
  domain?: string | null;
  isDeleted?: boolean;
}

export interface Contact {
  id: string;
  _id?: string;
  firstName: string;
  lastName: string;
  fullName?: string;
  email: string;
  phone: string;
  mobilePhone?: string | null;
  workPhone?: string | null;
  additionalPhones?: LabeledEntry[];
  alternateEmail?: string | null;
  additionalEmails?: LabeledEntry[];
  companyId?: string | null;
  company?: ContactCompanySummary | null;
  jobTitle?: string | null;
  department?: string | null;
  isPrimaryContact?: boolean;
  decisionRole?: DecisionRole | string;
  address?: AddressInfo | null;
  socialLinks?: SocialLinksInfo | null;
  ownerId?: string | null;
  owner?: { id: string; email?: string } | null;
  leadId?: string | null;
  status: ContactStatus | string;
  tags?: string[];
  notesCount?: number;
  documentsCount?: number;
  notes?: EntityNote[];
  documents?: EntityDocument[];
  createdBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateContactInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  mobilePhone?: string;
  workPhone?: string;
  additionalPhones?: LabeledEntry[];
  alternateEmail?: string;
  additionalEmails?: LabeledEntry[];
  companyId?: string;
  jobTitle?: string;
  department?: string;
  isPrimaryContact?: boolean;
  decisionRole?: DecisionRole | string;
  address?: AddressInfo;
  socialLinks?: SocialLinksInfo;
  ownerId?: string;
  leadId?: string;
  status?: ContactStatus | string;
  tags?: string[];
}

export interface UpdateContactInput extends Partial<Omit<CreateContactInput, "companyId">> {
  companyId?: string | null;
}

export interface LinkCompanyInput {
  companyId: string;
  isPrimaryContact?: boolean;
  jobTitle?: string;
  department?: string;
}

export interface ListContactsParams {
  search?: string;
  companyId?: string;
  ownerId?: string;
  status?: string;
  decisionRole?: string;
  tag?: string;
  unlinkedOnly?: boolean;
  unassignedOnly?: boolean;
  isPrimaryContact?: boolean;
  page?: number;
  limit?: number;
  sortBy?:
    | "firstName"
    | "lastName"
    | "email"
    | "createdAt"
    | "updatedAt"
    | "status"
    | "jobTitle"
    | "decisionRole";
  sortOrder?: "asc" | "desc";
}

export interface ExportContactsParams {
  format?: "csv" | "json";
  search?: string;
  companyId?: string;
  ownerId?: string;
  status?: string;
  decisionRole?: string;
  tag?: string;
  limit?: number;
}

export interface DuplicateCheckContactResult {
  exists: boolean;
  duplicateId?: string;
  outsideScope?: boolean;
}

export interface ContactRelatedSummary {
  company: ContactCompanySummary | null;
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
  financialDataHidden: boolean;
}
