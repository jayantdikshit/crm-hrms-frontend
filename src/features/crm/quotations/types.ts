export type QuotationStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "SENT"
  | "VIEWED"
  | "ACCEPTED"
  | "EXPIRED"
  | "SUPERSEDED"
  | "CANCELLED";

export interface QuotationLineItem {
  id?: string;
  productId?: string;
  name: string;
  sku?: string;
  hsnSacCode?: string | null;
  type?: string;
  quantity: number;
  unitPrice?: number;
  costPrice?: number;
  discountPercent?: number;
  discountAmount?: number;
  netLineTotal?: number;
  taxRate?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  totalTaxAmount?: number;
  lineGrandTotal?: number;
  total?: number;
}

export interface Quotation {
  id: string;
  _id?: string;
  quoteNumber: string;
  parentQuoteId?: string | null;
  rootQuoteId?: string;
  revision?: number;
  revisionNumber?: number;
  isLatestRevision?: boolean;
  title: string;
  status: QuotationStatus;
  approvalStatus?: string;
  requiredApprovalTiers?: number[];
  currentApprovalTier?: number;
  approvalRequestNote?: string | null;
  ownerId?: string | null;
  companyId?: string | null;
  company?: { id: string; name?: string } | null;
  contactId?: string;
  contact?: {
    id: string;
    firstName: string;
    lastName: string;
    email?: string;
  } | null;
  dealId?: string | null;
  deal?: {
    id: string;
    title: string;
    stage?: string;
  } | null;
  customerId?: string;
  customerName?: string;
  customerEmail?: string;
  items: QuotationLineItem[];
  subtotal?: number;
  subtotalAmount?: number;
  taxAmount?: number;
  totalTaxAmount?: number;
  taxableAmount?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  discountAmount?: number;
  totalDiscountAmount?: number;
  grandTotal?: number;
  totalMrr?: number;
  totalArr?: number;
  currency: string;
  sellerState?: string;
  buyerState?: string;
  expiryDate?: string;
  validUntil?: string;
  termsAndConditions?: string | null;
  notes?: string | null;
  convertedToOrder?: boolean;
  salesOrderId?: string | null;
  acceptedAt?: string | null;
  rejectedAt?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
}

export interface PaginatedQuotationsResponse {
  data: Quotation[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

export interface CreateQuotationItemInput {
  productId: string;
  quantity: number;
  discountPercent?: number;
  notes?: string;
}

export interface CreateQuotationInput {
  title?: string;
  companyId?: string;
  contactId: string;
  dealId?: string;
  leadId?: string;
  expiryDate: string;
  items: CreateQuotationItemInput[];
  currency?: string;
  sellerState?: string;
  buyerState: string;
  termsAndConditions?: string;
  notes?: string;
}

export type UpdateQuotationInput = Partial<CreateQuotationInput>;

export interface SendQuotationEmailInput {
  recipientEmail?: string;
  subject?: string;
  customMessage?: string;
}

export interface SpawnRevisionInput {
  revisionReason?: string;
  notes?: string;
  items?: CreateQuotationItemInput[];
}

export interface ExtendValidityInput {
  newExpiryDate: string;
  reason: string;
}

export interface ConvertToOrderInput {
  expectedDeliveryDate?: string;
  orderNotes?: string;
  notes?: string;
  billingAddress?: string;
  shippingAddress?: string;
}

export interface QuotationActivityLog {
  id?: string;
  _id?: string;
  action: string;
  description?: string | null;
  performedBy?:
    | {
        _id?: string;
        id?: string;
        email?: string;
        firstName?: string;
        lastName?: string;
      }
    | string
    | null;
  createdAt?: string;
}

export interface QuotationEmailLog {
  id?: string;
  _id?: string;
  recipientEmail: string;
  subject: string;
  status: string;
  sentAt?: string | null;
  createdAt?: string;
  lastError?: string | null;
}

export interface PublicPortalQuotation {
  quoteNumber: string;
  revisionNumber: number;
  title?: string | null;
  quoteDate: string;
  expiryDate: string;
  items: Array<{
    name: string;
    sku: string;
    quantity: number;
    unitPrice: number;
    discountPercent: number;
    discountAmount: number;
    netLineTotal: number;
    taxRate: number;
    cgstAmount: number;
    sgstAmount: number;
    igstAmount: number;
    totalTaxAmount: number;
    lineGrandTotal: number;
  }>;
  subtotalAmount: number;
  totalDiscountAmount: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTaxAmount: number;
  grandTotal: number;
  currency: string;
  sellerState: string;
  buyerState: string;
  isInterState: boolean;
  status: string;
  customerName?: string | null;
  customerEmail?: string | null;
  digitalSignatureName?: string | null;
  termsAndConditions?: string | null;
  notes?: string | null;
}
