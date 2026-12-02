export type QuotationStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "SENT"
  | "VIEWED"
  | "ACCEPTED"
  | "DECLINED"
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
  unitPrice: number;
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
  revision?: number;
  revisionNumber?: number;
  title: string;
  status: QuotationStatus;
  approvalStatus?: string;
  companyId?: string;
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
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  discountAmount?: number;
  totalDiscountAmount?: number;
  grandTotal: number;
  totalMrr?: number;
  totalArr?: number;
  currency: string;
  sellerState?: string;
  buyerState?: string;
  expiryDate?: string;
  validUntil?: string;
  createdAt: string;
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
