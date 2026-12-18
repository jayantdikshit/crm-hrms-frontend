export type DealStage =
  | "NEW"
  | "QUALIFIED"
  | "DEMO_MEETING"
  | "PROPOSAL_SENT"
  | "NEGOTIATION"
  | "CLOSED_WON"
  | "CLOSED_LOST";

export type DealStatus = "OPEN" | "WON" | "LOST";

export type DealPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export type ForecastCategory =
  | "PIPELINE"
  | "BEST_CASE"
  | "COMMIT"
  | "CLOSED_WON"
  | "CLOSED_LOST";

export type DealApprovalStatus =
  | "NOT_REQUIRED"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED";

export type DealApprovalDecision = "APPROVE" | "REJECT";

export type DealSource =
  | "INBOUND"
  | "OUTBOUND"
  | "REFERRAL"
  | "PARTNER"
  | "LEAD_CONVERSION"
  | "EXISTING_CUSTOMER"
  | "EVENT"
  | "OTHER";

export type DealRiskLevel = "LOW" | "MEDIUM" | "HIGH";

export type DealLossReasonCategory =
  | "PRICE_BUDGET"
  | "COMPETITOR"
  | "TIMING"
  | "PRODUCT_FIT"
  | "NO_DECISION"
  | "CHAMPION_LEFT"
  | "OTHER";

export interface DealStageMeta {
  key: DealStage;
  label: string;
  defaultProbability: number;
  isTerminal: boolean;
  borderClass: string;
  bgClass: string;
}

export const DEAL_STAGES_META: DealStageMeta[] = [
  {
    key: "NEW",
    label: "New Opportunity",
    defaultProbability: 10,
    isTerminal: false,
    borderClass: "border-slate-400",
    bgClass: "bg-slate-50/70 dark:bg-slate-900/30",
  },
  {
    key: "QUALIFIED",
    label: "Qualified",
    defaultProbability: 25,
    isTerminal: false,
    borderClass: "border-blue-400",
    bgClass: "bg-blue-50/60 dark:bg-blue-950/25",
  },
  {
    key: "DEMO_MEETING",
    label: "Demo / Meeting",
    defaultProbability: 40,
    isTerminal: false,
    borderClass: "border-indigo-400",
    bgClass: "bg-indigo-50/60 dark:bg-indigo-950/25",
  },
  {
    key: "PROPOSAL_SENT",
    label: "Proposal Sent",
    defaultProbability: 60,
    isTerminal: false,
    borderClass: "border-amber-400",
    bgClass: "bg-amber-50/60 dark:bg-amber-950/25",
  },
  {
    key: "NEGOTIATION",
    label: "In Negotiation",
    defaultProbability: 80,
    isTerminal: false,
    borderClass: "border-orange-400",
    bgClass: "bg-orange-50/60 dark:bg-orange-950/25",
  },
  {
    key: "CLOSED_WON",
    label: "Closed Won",
    defaultProbability: 100,
    isTerminal: true,
    borderClass: "border-emerald-500",
    bgClass: "bg-emerald-50/60 dark:bg-emerald-950/25",
  },
  {
    key: "CLOSED_LOST",
    label: "Closed Lost",
    defaultProbability: 0,
    isTerminal: true,
    borderClass: "border-rose-500",
    bgClass: "bg-rose-50/60 dark:bg-rose-950/25",
  },
];

export interface DealProductItem {
  id?: string;
  productId?: string | null;
  name: string;
  sku?: string | null;
  quantity: number;
  unitPrice: number;
  discount?: number;
  total: number;
  description?: string | null;
}

export interface DealProductInput {
  productId?: string;
  name: string;
  sku?: string;
  quantity: number;
  unitPrice: number;
  discount?: number;
  description?: string;
}

export interface DealNote {
  id: string;
  content: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DealDocumentItem {
  id: string;
  fileName: string;
  fileKey?: string;
  fileType?: string | null;
  fileSize?: number;
  uploadedBy: string;
  uploadedAt: string;
}

export interface DealStageHistoryEntry {
  id: string;
  previousStage?: string | null;
  newStage: string;
  previousProbability?: number | null;
  newProbability: number;
  changedBy: string;
  changedAt: string;
  reason?: string | null;
}

export interface DealClosureHistoryEntry {
  id: string;
  closedAt: string;
  closedBy: string;
  closedStatus: string;
  closedStage: string;
  lostReason?: string | null;
  lostCompetitor?: string | null;
  closingQuotationId?: string | null;
  reopenedAt?: string | null;
  reopenedBy?: string | null;
  reopenReason?: string | null;
}

export interface Deal {
  id: string;
  _id?: string;
  title: string;
  description?: string | null;
  pipeline: string;
  stage: DealStage;
  status: DealStatus;
  amount: number;
  value?: number; // optional legacy alias normalized by frontend mapper
  currency: string;
  probability: number;
  weightedAmount: number;
  expectedCloseDate?: string | null;
  actualCloseDate?: string | null;
  companyId?: string | null;
  company?: { id: string; name: string } | null;
  contactId?: string | null;
  contact?: {
    id: string;
    firstName: string;
    lastName: string;
    email?: string;
    phone?: string;
  } | null;
  ownerId?: string | null;
  owner?: { id: string; email?: string } | null;
  leadId?: string | null;
  products: DealProductItem[];
  notesCount: number;
  notes?: DealNote[];
  documentsCount: number;
  documents?: DealDocumentItem[];
  closureHistory: DealClosureHistoryEntry[];
  stageHistory: DealStageHistoryEntry[];
  lostReason?: string | null;
  lossReasonCategory?: DealLossReasonCategory | string | null;
  lostCompetitor?: string | null;
  competitor?: string | null;
  tags: string[];
  priority: DealPriority;
  nextStep?: string | null;
  forecastCategory: ForecastCategory;
  lastActivityAt?: string | null;
  lastStageChangedAt?: string | null;
  source?: DealSource | string | null;
  approvalStatus: DealApprovalStatus;
  approvedBy?: string | null;
  approvedAt?: string | null;
  approvalNote?: string | null;
  closingQuotationId?: string | null;
  strategicAccount: boolean;
  riskLevel: DealRiskLevel;
  riskReasons: string[];
  dealAgeDays: number;
  daysInCurrentStage: number;
  isOverdue: boolean;
  salesCycleDays?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDealInput {
  title: string;
  description?: string;
  pipeline?: string;
  stage?: DealStage;
  amount: number;
  currency?: string;
  probability?: number;
  expectedCloseDate?: string;
  companyId?: string;
  contactId?: string;
  ownerId?: string;
  leadId?: string;
  products?: DealProductInput[];
  tags?: string[];
  priority?: DealPriority;
  nextStep?: string;
  forecastCategory?: ForecastCategory;
  source?: DealSource;
  strategicAccount?: boolean;
}

export type UpdateDealInput = Partial<CreateDealInput>;

export interface ListDealsParams {
  page?: number;
  limit?: number;
  search?: string;
  pipeline?: string;
  stage?: DealStage | "";
  status?: DealStatus | "";
  forecastCategory?: ForecastCategory | "";
  approvalStatus?: DealApprovalStatus | "";
  priority?: DealPriority | "";
  ownerId?: string;
  companyId?: string;
  contactId?: string;
  leadId?: string;
  currency?: string;
  strategicAccount?: boolean;
  overdueOnly?: boolean;
  closingSoon?: boolean;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export interface CloseDealInput {
  stage: "CLOSED_WON" | "CLOSED_LOST";
  lostReason?: string;
  lossReasonCategory?: DealLossReasonCategory;
  lostCompetitor?: string;
  competitor?: string;
  actualCloseDate?: string;
  closingQuotationId?: string;
}

export interface ReopenDealInput {
  targetStage: "NEW" | "QUALIFIED" | "DEMO_MEETING" | "PROPOSAL_SENT" | "NEGOTIATION";
  reopenReason: string;
}

export interface ApproveDealInput {
  decision: DealApprovalDecision;
  note?: string;
  forecastCategoryOverride?: ForecastCategory;
}

export interface PipelineColumn {
  stage: DealStage;
  count: number;
  totalAmount: number;
  deals: Deal[];
}

export interface DealForecastResponse {
  currency: string;
  totalPipeline: number;
  weightedPipeline: number;
  count: number;
  byStage: Array<{
    stage: DealStage;
    count: number;
    totalAmount: number;
    weightedAmount: number;
  }>;
  byForecastCategory?: Array<{
    forecastCategory: ForecastCategory;
    count: number;
    totalAmount: number;
    weightedAmount: number;
  }>;
}

export interface DealRelatedSummary {
  company: {
    id: string;
    name: string;
    domain?: string | null;
    industry?: string | null;
    phone?: string | null;
    email?: string | null;
  } | null;
  contact: {
    id: string;
    firstName: string;
    lastName: string;
    email?: string;
    phone?: string;
    jobTitle?: string | null;
    decisionRole?: string | null;
  } | null;
  lead: {
    id: string;
    firstName?: string | null;
    lastName?: string | null;
    email?: string | null;
    phone?: string | null;
    status?: string;
    source?: string;
  } | null;
  quotations: Array<{
    id: string;
    quoteNumber: string;
    title: string;
    status: string;
    grandTotal: number | null;
    currency: string;
    validUntil?: string | null;
    createdAt?: string;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    status: string;
    priority: string;
    dueDate: string;
    assignedTo: string;
    createdAt?: string;
  }>;
  financialDataHidden: boolean;
}

export interface PaginatedMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}
