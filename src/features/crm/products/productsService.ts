import { apiClient } from "@/lib/api/apiClient";
import type {
  CalculateQuotePriceInput,
  CreateDiscountApprovalInput,
  CreateProductCategoryInput,
  CreateProductInput,
  DiscountApprovalRequest,
  DiscountApprovalRequestStatus,
  ListProductsParams,
  PaginatedMeta,
  PriceHistoryItem,
  Product,
  ProductAuditLogEntry,
  ProductCategory,
  ProductCategoryTreeNode,
  ProductSummary,
  ProductUsageSummary,
  ProductsDashboardData,
  QuoteCalculationSummary,
  UpdateProductCategoryInput,
  UpdateProductMetadataInput,
  UpdateProductPricingInput,
  BundleItemInput,
} from "./types";
import type { SalesDashboardPeriodPreset } from "@/features/dashboard/types";

interface Envelope<T> {
  success?: boolean;
  data?: T;
  meta?: PaginatedMeta;
}

const DEFAULT_META: PaginatedMeta = {
  total: 0,
  page: 1,
  limit: 20,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

function toQueryRecord(
  params?: object
): Record<string, string | number | boolean | undefined> | undefined {
  if (!params) return undefined;
  const record: Record<string, string | number | boolean | undefined> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      record[key] = value as string | number | boolean;
    }
  }
  return record;
}

function unwrap<T>(res: Envelope<T> | T): T {
  if (res && typeof res === "object" && "data" in res && (res as Envelope<T>).data !== undefined) {
    return (res as Envelope<T>).data as T;
  }
  return res as T;
}

export function normalizeProduct(raw: Product): Product {
  return {
    ...raw,
    id: raw.id || raw._id || "",
    currency: raw.currency || "INR",
    pricingType: raw.pricingType || "ONE_TIME",
    billingCycle: raw.billingCycle || "ONE_OFF",
    unit: raw.unit || "UNIT",
    pricingTiers: Array.isArray(raw.pricingTiers) ? raw.pricingTiers : [],
    bundleItems: Array.isArray(raw.bundleItems) ? raw.bundleItems : [],
    tags: Array.isArray(raw.tags) ? raw.tags : [],
  };
}

// ─── Products Catalog (Preserves getProducts & createProduct signatures) ────

export async function getProducts(params?: ListProductsParams): Promise<Product[]> {
  const res = await apiClient<Envelope<Product[]> | Product[]>("/products", {
    params: toQueryRecord(params),
  });
  const rows = Array.isArray(res) ? res : res?.data || [];
  return rows.map(normalizeProduct);
}

export async function getProductsPaginated(
  params?: ListProductsParams
): Promise<{ data: Product[]; meta: PaginatedMeta }> {
  const res = await apiClient<Envelope<Product[]> | Product[]>("/products", {
    params: toQueryRecord(params),
  });
  if (Array.isArray(res)) {
    return {
      data: res.map(normalizeProduct),
      meta: { ...DEFAULT_META, total: res.length },
    };
  }
  const rows = (res?.data || []).map(normalizeProduct);
  return {
    data: rows,
    meta: res?.meta || { ...DEFAULT_META, total: rows.length },
  };
}

export async function getActiveCatalogProducts(
  params?: Pick<ListProductsParams, "type" | "categoryId" | "search" | "limit">
): Promise<Product[]> {
  const res = await apiClient<Envelope<Product[]> | Product[]>("/products/active", {
    params: toQueryRecord(params),
  });
  const rows = Array.isArray(res) ? res : res?.data || [];
  return rows.map(normalizeProduct);
}

export async function getProductBundles(page = 1, limit = 50): Promise<Product[]> {
  const res = await apiClient<Envelope<Product[]> | Product[]>("/products/bundles", {
    params: { page, limit },
  });
  const rows = Array.isArray(res) ? res : res?.data || [];
  return rows.map(normalizeProduct);
}

export async function getProductSummary(): Promise<ProductSummary> {
  const res = await apiClient<Envelope<ProductSummary> | ProductSummary>("/products/summary");
  return unwrap(res);
}

export async function getProductById(id: string): Promise<Product> {
  const res = await apiClient<Envelope<Product> | Product>(`/products/${id}`);
  return normalizeProduct(unwrap(res));
}

export async function getProductBySku(sku: string): Promise<Product> {
  const res = await apiClient<Envelope<Product> | Product>(
    `/products/sku/${encodeURIComponent(sku)}`
  );
  return normalizeProduct(unwrap(res));
}

export async function createProduct(input: CreateProductInput): Promise<Product> {
  const payload: CreateProductInput = {
    name: input.name.trim(),
    ...(input.sku?.trim() ? { sku: input.sku.trim().toUpperCase() } : {}),
    type: input.type,
    categoryId: input.categoryId,
    ...(input.description?.trim() ? { description: input.description.trim() } : {}),
    unitPrice: Number(input.unitPrice),
    ...(input.costPrice !== undefined ? { costPrice: Number(input.costPrice) } : {}),
    ...(input.floorPrice !== undefined ? { floorPrice: Number(input.floorPrice) } : {}),
    ...(input.currency ? { currency: input.currency.trim().toUpperCase() } : {}),
    ...(input.pricingType ? { pricingType: input.pricingType } : {}),
    ...(input.billingCycle ? { billingCycle: input.billingCycle } : {}),
    ...(input.unit?.trim() ? { unit: input.unit.trim().toUpperCase() } : {}),
    ...(input.pricingTiers?.length ? { pricingTiers: input.pricingTiers } : {}),
    ...(input.repMaxDiscountPercent !== undefined
      ? { repMaxDiscountPercent: Number(input.repMaxDiscountPercent) }
      : {}),
    ...(input.managerMaxDiscountPercent !== undefined
      ? { managerMaxDiscountPercent: Number(input.managerMaxDiscountPercent) }
      : {}),
    ...(input.hsnSacCode?.trim() ? { hsnSacCode: input.hsnSacCode.trim().toUpperCase() } : {}),
    ...(input.taxRate !== undefined ? { taxRate: Number(input.taxRate) } : {}),
    ...(input.isTaxInclusive !== undefined ? { isTaxInclusive: input.isTaxInclusive } : {}),
    ...(input.type === "SERVICE" && input.estimatedDeliveryHours !== undefined
      ? { estimatedDeliveryHours: Number(input.estimatedDeliveryHours) }
      : {}),
    ...(input.type === "SERVICE" && input.requiredSkillRole?.trim()
      ? { requiredSkillRole: input.requiredSkillRole.trim() }
      : {}),
    ...(input.type === "BUNDLE" && input.bundleItems?.length
      ? { bundleItems: input.bundleItems }
      : {}),
    ...(input.tags?.length ? { tags: input.tags } : {}),
  };

  const res = await apiClient<Envelope<Product> | Product>("/products", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return normalizeProduct(unwrap(res));
}

export async function updateProductMetadata(
  id: string,
  input: UpdateProductMetadataInput
): Promise<Product> {
  const res = await apiClient<Envelope<Product> | Product>(`/products/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return normalizeProduct(unwrap(res));
}

export async function updateProductPricing(
  id: string,
  input: UpdateProductPricingInput
): Promise<Product> {
  const res = await apiClient<Envelope<Product> | Product>(`/products/${id}/pricing`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return normalizeProduct(unwrap(res));
}

export async function updateProductBundleItems(
  id: string,
  bundleItems: BundleItemInput[]
): Promise<Product> {
  const res = await apiClient<Envelope<Product> | Product>(
    `/products/${id}/bundle-items`,
    {
      method: "PATCH",
      body: JSON.stringify({ bundleItems }),
    }
  );
  return normalizeProduct(unwrap(res));
}

export async function toggleProductStatus(
  id: string,
  isActive: boolean
): Promise<Product> {
  const res = await apiClient<Envelope<Product> | Product>(`/products/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
  return normalizeProduct(unwrap(res));
}

export async function bulkUpdateProductStatus(
  productIds: string[],
  isActive: boolean
): Promise<{ modifiedCount: number }> {
  const res = await apiClient<
    Envelope<{ modifiedCount: number }> | { modifiedCount: number }
  >("/products/bulk-status", {
    method: "POST",
    body: JSON.stringify({ productIds, isActive }),
  });
  return unwrap(res);
}

export async function duplicateProduct(id: string): Promise<Product> {
  const res = await apiClient<Envelope<Product> | Product>(`/products/${id}/duplicate`, {
    method: "POST",
  });
  return normalizeProduct(unwrap(res));
}

export async function deleteProduct(id: string): Promise<void> {
  await apiClient(`/products/${id}`, { method: "DELETE" });
}

export async function getProductPriceHistory(id: string): Promise<PriceHistoryItem[]> {
  const res = await apiClient<Envelope<PriceHistoryItem[]> | PriceHistoryItem[]>(
    `/products/${id}/price-history`
  );
  return Array.isArray(res) ? res : res?.data || [];
}

export async function getProductAuditHistory(
  id: string
): Promise<ProductAuditLogEntry[]> {
  const res = await apiClient<
    Envelope<ProductAuditLogEntry[]> | ProductAuditLogEntry[]
  >(`/products/${id}/audit-history`);
  return Array.isArray(res) ? res : res?.data || [];
}

export async function getProductUsage(id: string): Promise<ProductUsageSummary> {
  const res = await apiClient<Envelope<ProductUsageSummary> | ProductUsageSummary>(
    `/products/${id}/usage`
  );
  return unwrap(res);
}

export async function calculateCpqPrice(
  input: CalculateQuotePriceInput
): Promise<QuoteCalculationSummary> {
  const res = await apiClient<
    Envelope<QuoteCalculationSummary> | QuoteCalculationSummary
  >("/products/calculate-price", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return unwrap(res);
}

export async function exportProductsCsv(params?: ListProductsParams): Promise<void> {
  const searchParams = new URLSearchParams();
  const rec = toQueryRecord(params);
  if (rec) {
    Object.entries(rec).forEach(([k, v]) => {
      if (v !== undefined) searchParams.append(k, String(v));
    });
  }
  const qs = searchParams.toString();
  const url = `/api/products/export/csv${qs ? `?${qs}` : ""}`;
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) {
    throw new Error(`Export failed (${res.status})`);
  }
  const blob = await res.blob();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `products-catalog-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}

// ─── Product Categories ─────────────────────────────────────────────────────

export async function getProductCategories(params?: {
  isActive?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ data: ProductCategory[]; meta: PaginatedMeta }> {
  const res = await apiClient<Envelope<ProductCategory[]> | ProductCategory[]>(
    "/products/categories",
    { params: toQueryRecord({ ...params, limit: params?.limit ?? 100 }) }
  );
  if (Array.isArray(res)) {
    return {
      data: res,
      meta: { ...DEFAULT_META, total: res.length },
    };
  }
  return {
    data: res?.data || [],
    meta: res?.meta || DEFAULT_META,
  };
}

export async function getProductCategoryTree(): Promise<ProductCategoryTreeNode[]> {
  const res = await apiClient<
    Envelope<ProductCategoryTreeNode[]> | ProductCategoryTreeNode[]
  >("/products/categories", { params: { tree: true } });
  return Array.isArray(res) ? res : res?.data || [];
}

export async function createProductCategory(
  input: CreateProductCategoryInput
): Promise<ProductCategory> {
  const res = await apiClient<Envelope<ProductCategory> | ProductCategory>(
    "/products/categories",
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
  return unwrap(res);
}

export async function updateProductCategory(
  id: string,
  input: UpdateProductCategoryInput
): Promise<ProductCategory> {
  const res = await apiClient<Envelope<ProductCategory> | ProductCategory>(
    `/products/categories/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    }
  );
  return unwrap(res);
}

export async function deleteProductCategory(id: string): Promise<void> {
  await apiClient(`/products/categories/${id}`, { method: "DELETE" });
}

// ─── Discount Approvals Workflow ────────────────────────────────────────────

export async function listDiscountApprovals(params?: {
  status?: DiscountApprovalRequestStatus;
  productId?: string;
  dealId?: string;
  quotationId?: string;
  page?: number;
  limit?: number;
}): Promise<{ data: DiscountApprovalRequest[]; meta: PaginatedMeta }> {
  const res = await apiClient<
    Envelope<DiscountApprovalRequest[]> | DiscountApprovalRequest[]
  >("/products/discount-approvals", {
    params: toQueryRecord(params),
  });
  if (Array.isArray(res)) {
    return {
      data: res,
      meta: { ...DEFAULT_META, total: res.length },
    };
  }
  return {
    data: res?.data || [],
    meta: res?.meta || DEFAULT_META,
  };
}

export async function createDiscountApprovalRequest(
  input: CreateDiscountApprovalInput
): Promise<DiscountApprovalRequest> {
  const res = await apiClient<
    Envelope<DiscountApprovalRequest> | DiscountApprovalRequest
  >("/products/discount-approvals", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return unwrap(res);
}

export async function reviewDiscountApprovalRequest(
  requestId: string,
  action: "APPROVE" | "REJECT",
  comment?: string
): Promise<DiscountApprovalRequest> {
  const res = await apiClient<
    Envelope<DiscountApprovalRequest> | DiscountApprovalRequest
  >(`/products/discount-approvals/${requestId}/review`, {
    method: "PATCH",
    body: JSON.stringify({ action, ...(comment ? { comment } : {}) }),
  });
  return unwrap(res);
}

export async function escalateDiscountApprovalRequest(
  requestId: string,
  reason: string,
  escalateToUserId?: string
): Promise<DiscountApprovalRequest> {
  const res = await apiClient<
    Envelope<DiscountApprovalRequest> | DiscountApprovalRequest
  >(`/products/discount-approvals/${requestId}/escalate`, {
    method: "PATCH",
    body: JSON.stringify({
      reason,
      ...(escalateToUserId ? { escalateToUserId } : {}),
    }),
  });
  return unwrap(res);
}

export async function cancelDiscountApprovalRequest(
  requestId: string
): Promise<DiscountApprovalRequest> {
  const res = await apiClient<
    Envelope<DiscountApprovalRequest> | DiscountApprovalRequest
  >(`/products/discount-approvals/${requestId}/cancel`, {
    method: "PATCH",
  });
  return unwrap(res);
}

export async function revalidateDiscountApprovalRequest(
  requestId: string
): Promise<{
  request: DiscountApprovalRequest;
  valid: boolean;
  liveUnitPrice: number;
  liveDiscountedPrice: number;
  liveGuardrailStatus: string;
  message?: string;
}> {
  const res = await apiClient<
    Envelope<{
      request: DiscountApprovalRequest;
      valid: boolean;
      liveUnitPrice: number;
      liveDiscountedPrice: number;
      liveGuardrailStatus: string;
      message?: string;
    }>
  >(`/products/discount-approvals/${requestId}/revalidate`, {
    method: "POST",
  });
  return unwrap(res);
}

// ─── Role-Based Products Analytics Dashboard ────────────────────────────────

export async function getProductsAnalyticsDashboard(params?: {
  period?: SalesDashboardPeriodPreset;
  startDate?: string;
  endDate?: string;
  categoryId?: string;
  productId?: string;
  ownerId?: string;
  currency?: string;
}): Promise<ProductsDashboardData | null> {
  try {
    const res = await apiClient<Envelope<ProductsDashboardData> | ProductsDashboardData>(
      "/analytics/products-dashboard",
      { params: toQueryRecord(params) }
    );
    return unwrap(res);
  } catch {
    return null;
  }
}

export async function exportProductsAnalyticsCsv(params?: {
  period?: SalesDashboardPeriodPreset;
  categoryId?: string;
  productId?: string;
  ownerId?: string;
}): Promise<void> {
  const searchParams = new URLSearchParams();
  const rec = toQueryRecord(params);
  if (rec) {
    Object.entries(rec).forEach(([k, v]) => {
      if (v !== undefined) searchParams.append(k, String(v));
    });
  }
  const qs = searchParams.toString();
  const url = `/api/v1/analytics/products-dashboard/export${qs ? `?${qs}` : ""}`;
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) {
    throw new Error(`Export failed (${res.status})`);
  }
  const blob = await res.blob();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `products-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}
