export type ProductType = "PRODUCT" | "SERVICE" | "BUNDLE";
export type PricingType = "ONE_TIME" | "RECURRING" | "USAGE_BASED";
export type BillingCycle = "ONE_OFF" | "MONTHLY" | "QUARTERLY" | "ANNUALLY";

export type DiscountApprovalGuardrailStatus =
  | "APPROVED"
  | "MANAGER_APPROVAL_REQUIRED"
  | "REJECTED_FLOOR_BREACH";

export type DiscountApprovalRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "EXPIRED"
  | "ESCALATED";

export type DiscountApprovalTier =
  | "SALES_MANAGER"
  | "SALES_HEAD"
  | "PRICE_OVERRIDE";

export interface PricingTier {
  minQuantity: number;
  maxQuantity?: number | null;
  unitPrice: number;
}

export interface BundleItemPopulatedProduct {
  _id?: string;
  id?: string;
  name: string;
  sku: string;
  unitPrice: number;
  type: ProductType;
}

export interface BundleItem {
  productId: string | BundleItemPopulatedProduct;
  quantity: number;
  discountPercent: number;
}

export interface BundleItemInput {
  productId: string;
  quantity: number;
  discountPercent?: number;
}

export interface ProductCategory {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  parentCategoryId?: string | null;
  isActive: boolean;
  productCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductCategoryTreeNode extends ProductCategory {
  children: ProductCategoryTreeNode[];
}

export interface CreateProductCategoryInput {
  name: string;
  code: string;
  description?: string;
  parentCategoryId?: string;
}

export interface UpdateProductCategoryInput {
  name?: string;
  description?: string;
  parentCategoryId?: string | null;
  isActive?: boolean;
}

export interface Product {
  id: string;
  _id?: string;
  name: string;
  sku: string;
  type: ProductType;
  categoryId: string;
  category?: {
    id: string;
    name: string;
    code: string;
  };
  description?: string | null;
  isActive: boolean;
  unitPrice: number;
  costPrice?: number;
  floorPrice?: number;
  grossMarginPercent?: number;
  currency: string;
  pricingType: PricingType;
  billingCycle: BillingCycle;
  unit: string;
  pricingTiers: PricingTier[];
  repMaxDiscountPercent: number;
  managerMaxDiscountPercent: number;
  hsnSacCode?: string | null;
  taxRate: number;
  isTaxInclusive: boolean;
  estimatedDeliveryHours?: number | null;
  requiredSkillRole?: string | null;
  bundleItems: BundleItem[];
  tags: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateProductInput {
  name: string;
  sku?: string;
  type: ProductType;
  categoryId: string;
  description?: string;
  unitPrice: number;
  costPrice?: number;
  floorPrice?: number;
  currency?: string;
  pricingType?: PricingType;
  billingCycle?: BillingCycle;
  unit?: string;
  pricingTiers?: PricingTier[];
  repMaxDiscountPercent?: number;
  managerMaxDiscountPercent?: number;
  hsnSacCode?: string;
  taxRate?: number;
  isTaxInclusive?: boolean;
  estimatedDeliveryHours?: number;
  requiredSkillRole?: string;
  bundleItems?: BundleItemInput[];
  tags?: string[];
}

export interface UpdateProductMetadataInput {
  name?: string;
  description?: string;
  categoryId?: string;
  unit?: string;
  pricingType?: PricingType;
  billingCycle?: BillingCycle;
  hsnSacCode?: string;
  estimatedDeliveryHours?: number;
  requiredSkillRole?: string;
  tags?: string[];
}

export interface UpdateProductPricingInput {
  unitPrice: number;
  costPrice?: number;
  floorPrice?: number;
  taxRate?: number;
  pricingTiers?: PricingTier[];
  repMaxDiscountPercent?: number;
  managerMaxDiscountPercent?: number;
  isTaxInclusive?: boolean;
  reason: string;
}

export interface PriceHistoryItem {
  oldUnitPrice: number;
  newUnitPrice: number;
  oldCostPrice?: number | null;
  newCostPrice?: number | null;
  oldFloorPrice?: number | null;
  newFloorPrice?: number | null;
  reason: string;
  changedBy: string;
  changedAt: string;
}

export interface ProductSummary {
  totalProducts: number;
  activeCount: number;
  inactiveCount: number;
  byType: {
    product: number;
    service: number;
    bundle: number;
  };
  byBillingCycle: {
    oneOff: number;
    monthly: number;
    quarterly: number;
    annually: number;
  };
  averageGrossMarginPercent?: number;
}

export interface ListProductsParams {
  page?: number;
  limit?: number;
  type?: ProductType;
  categoryId?: string;
  isActive?: boolean;
  billingCycle?: BillingCycle;
  minPrice?: number;
  maxPrice?: number;
  tag?: string;
  search?: string;
  sortBy?: "name" | "unitPrice" | "createdAt" | "sku";
  sortOrder?: "asc" | "desc";
}

export interface PaginatedMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface QuoteLineItemInput {
  productId: string;
  quantity: number;
  requestedDiscountPercent?: number;
}

export interface CalculateQuotePriceInput {
  lineItems: QuoteLineItemInput[];
  sellerState?: string;
  buyerState?: string;
}

export interface GstSplitResult {
  taxableAmount: number;
  taxRate: number;
  isTaxInclusive: boolean;
  isInterState: boolean;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  igstRate: number;
  igstAmount: number;
  totalTax: number;
  grandTotal: number;
}

export interface DiscountGuardrailResult {
  status: DiscountApprovalGuardrailStatus;
  effectiveDiscountPercent: number;
  unitPriceAfterDiscount: number;
  discountPerUnit: number;
  totalDiscount: number;
  reason?: string;
}

export interface CalculatedQuoteLineItem {
  productId: string;
  name: string;
  sku: string;
  type: ProductType;
  quantity: number;
  baseUnitPrice: number;
  effectiveUnitPrice: number;
  requestedDiscountPercent: number;
  guardrail: DiscountGuardrailResult;
  netLineTotal: number;
  gst: GstSplitResult;
  mrr: number;
  arr: number;
}

export interface QuoteCalculationSummary {
  lineItems: CalculatedQuoteLineItem[];
  totalBaseAmount: number;
  totalDiscountAmount: number;
  totalTaxableAmount: number;
  totalCgstAmount: number;
  totalSgstAmount: number;
  totalIgstAmount: number;
  totalTaxAmount: number;
  grandTotal: number;
  totalMrr: number;
  totalArr: number;
  requiresManagerApproval: boolean;
  hasRejections: boolean;
}

export interface DiscountApprovalHistoryEntry {
  action: string;
  actorId: string;
  comment?: string | null;
  previousStatus?: string | null;
  newStatus: string;
  timestamp: string;
}

export interface DiscountApprovalRequest {
  id: string;
  requestNumber: string;
  productId: string;
  productName: string;
  productSku: string;
  dealId?: string | null;
  quotationId?: string | null;
  companyId?: string | null;
  quantity: number;
  currency: string;
  baseUnitPrice: number;
  effectiveUnitPrice: number;
  requestedDiscountPercent: number;
  requestedUnitPrice: number;
  discountAmountPerUnit: number;
  commercialImpact: number;
  floorPriceSnapshot?: number;
  repMaxDiscountSnapshot: number;
  managerMaxDiscountSnapshot: number;
  requiredTier: DiscountApprovalTier;
  assignedApproverId?: string | null;
  requestReason: string;
  status: DiscountApprovalRequestStatus;
  requestedBy: string;
  ownerId: string;
  expiresAt: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  reviewComment?: string | null;
  escalatedTo?: string | null;
  escalatedAt?: string | null;
  approvalHistory: DiscountApprovalHistoryEntry[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateDiscountApprovalInput {
  productId: string;
  quantity: number;
  requestedDiscountPercent: number;
  requestReason: string;
  dealId?: string;
  quotationId?: string;
  companyId?: string;
  assignedApproverId?: string;
  expiryDays?: number;
}

export interface ProductUsageSummary {
  productId: string;
  scopeLevel: string;
  financialDataHidden: boolean;
  totalScopedDeals: number;
  wonScopedDeals: number;
  totalScopedQuotations: number;
  recentDeals: Array<{
    id: string;
    title: string;
    stage: string;
    status: string;
    amount: number | null;
    currency: string;
  }>;
  recentQuotations: Array<{
    id: string;
    quoteNumber: string;
    status: string;
    grandTotal: number | null;
    currency: string;
  }>;
}

export interface ProductAuditLogEntry {
  id: string;
  actorId: string | null;
  action: string;
  targetId: string | null;
  targetModel: string | null;
  details: Record<string, unknown>;
  createdAt: string | null;
}

export interface ProductsDashboardProductMetric {
  productId: string;
  name: string;
  sku: string;
  type: string;
  categoryName: string;
  currency: string;
  selectionCount: number;
  totalQuantity: number;
  dealCount: number;
  wonDealCount: number;
  quotationCount: number;
  conversionRate: number;
  pipelineValue: number | null;
  wonDealValue: number | null;
  quotationValue: number | null;
  avgDiscountPercent: number;
}

export interface ProductsDashboardData {
  scopeLevel:
    | "SELF"
    | "TEAM"
    | "SALES_DEPARTMENT"
    | "SALES_ORGANIZATION"
    | "ORGANIZATION";
  roleView:
    | "PERSONAL"
    | "TEAM"
    | "DEPARTMENT"
    | "BUSINESS_HEAD"
    | "ORGANIZATION"
    | "RESTRICTED";
  financialDataHidden: boolean;
  fieldPermissions: {
    canViewCost: boolean;
    canViewMargin: boolean;
    canViewFloorPrice: boolean;
    canApproveDiscount: boolean;
  };
  generatedAt: string;
  period: {
    preset: string;
    startDate: string | null;
    endDate: string | null;
    currency: string;
    isMixedCurrency?: boolean;
    currencies?: string[];
  };
  drillDownContext?: {
    targetUserId: string;
    targetName: string;
    targetEmail: string;
    scopeMode: "SELF" | "SUBTREE";
    effectiveOwnerIdsCount: number;
  };
  kpis: {
    availableActiveProducts: number;
    availableServices: number;
    availableBundles: number;
    totalCategories: number;
    averageCatalogGrossMarginPercent: number | null;
    dealsUsingProductsCount: number;
    quotationsUsingProductsCount: number;
    openPipelineProductValue: number | null;
    wonDealProductValue: number | null;
    quotationProductValue: number | null;
    productSelectionCount: number;
    pendingDiscountRequestsCount: number;
    discountApprovalRate: number;
    averageDiscountPercent: number;
    belowFloorAlertsCount: number | null;
    recurringMrrTotal: number | null;
    recurringArrTotal: number | null;
    currencyBreakdown?: Array<{
      currency: string;
      pipelineValue: number | null;
      wonDealValue: number | null;
      quotationValue: number | null;
      recurringMrrTotal: number | null;
      recurringArrTotal: number | null;
    }>;
  };
  charts: {
    selectionByCategory: Array<{
      categoryId: string;
      categoryName: string;
      selections: number;
      wonValue: number | null;
      pipelineValue: number | null;
    }>;
    usageTrends: Array<{
      month: string;
      dealSelections: number;
      quoteSelections: number;
      wonValue: number | null;
    }>;
    wonValueByProduct: ProductsDashboardProductMetric[];
    productConversion: Array<{
      productId: string;
      name: string;
      totalDeals: number;
      wonDeals: number;
      conversionRate: number;
    }>;
    serviceSales: {
      serviceSelectionCount: number;
      serviceDealValue: number | null;
      serviceQuotationValue: number | null;
      estimatedDeliveryHoursTotal: number;
      monthlyServiceTrend: Array<{
        month: string;
        selections: number;
        value: number | null;
      }>;
    };
    discountTrends: Array<{
      month: string;
      avgDiscountPercent: number;
      approvedCount: number;
      pendingCount: number;
      rejectedCount: number;
    }>;
    teamMemberPerformance?: Array<{
      userId: string;
      name: string;
      email: string;
      selectionsCount: number;
      dealsUsingProducts: number;
      wonProductValue: number | null;
      avgDiscountPercent: number;
      pendingDiscounts: number;
    }>;
    managerComparison?: Array<{
      managerId: string;
      managerName: string;
      email: string;
      teamSize: number;
      selectionsCount: number;
      wonProductValue: number | null;
      quotationValue: number | null;
      avgDiscountPercent: number;
    }>;
  };
  tables: {
    mostUsedProducts: ProductsDashboardProductMetric[];
    underperformingProducts?: Array<{
      productId: string;
      name: string;
      sku: string;
      type: string;
      categoryName: string;
      selectionCount: number;
      wonDealValue: number | null;
    }>;
    recentProductSelections: Array<{
      sourceType: "DEAL" | "QUOTATION";
      sourceId: string;
      sourceTitle: string;
      productId: string;
      productName: string;
      quantity: number;
      discountPercent: number;
      lineTotal: number | null;
      currency: string;
      date: string;
    }>;
    pendingDiscountApprovals: Array<{
      id: string;
      requestNumber: string;
      productName: string;
      productSku: string;
      requestedDiscountPercent: number;
      requestedUnitPrice: number | null;
      commercialImpact: number | null;
      floorPriceSnapshot?: number;
      requiredTier: string;
      status: string;
      requestedBy: string;
      expiresAt: string;
    }>;
    recentProductDeals: Array<{
      dealId: string;
      title: string;
      stage: string;
      status: string;
      amount: number | null;
      currency: string;
      productsCount: number;
      ownerName: string;
    }>;
    recentProductQuotations: Array<{
      id: string;
      quoteNumber: string;
      title: string;
      status: string;
      grandTotal: number | null;
      totalMrr: number | null;
      currency: string;
      itemsCount: number;
    }>;
    pricingExceptions: Array<{
      requestNumber: string;
      productName: string;
      requestedDiscountPercent: number;
      commercialImpact: number | null;
      requiredTier: string;
      status: string;
    }>;
  };
}
