import { apiClient, triggerApiDownload } from "@/lib/api/apiClient";

export type SalesOrderStatus =
  | "CONFIRMED"
  | "PENDING_FULFILLMENT"
  | "PARTIALLY_DELIVERED"
  | "COMPLETED"
  | "CANCELLED";

export interface SalesOrderLineItem {
  id?: string;
  productId: string;
  name: string;
  sku: string;
  hsnSacCode?: string | null;
  type: string;
  quantity: number;
  discountPercent: number;
  taxRate: number;
  unitPrice?: number;
  discountAmount?: number;
  netLineTotal?: number;
  totalTaxAmount?: number;
  lineGrandTotal?: number;
  costPrice?: number;
}

export interface SalesOrderRecord {
  id: string;
  orderNumber: string;
  quotationId: string | null;
  quoteNumber: string | null;
  companyId: string | null;
  company?: { id: string; name?: string } | null;
  contactId: string;
  contact?: {
    id: string;
    firstName?: string;
    lastName?: string;
    email?: string;
  } | null;
  dealId: string | null;
  deal?: { id: string; title?: string; stage?: string } | null;
  ownerId: string;
  owner?: {
    id: string;
    email?: string;
    firstName?: string;
    lastName?: string;
  } | null;
  status: SalesOrderStatus;
  items: SalesOrderLineItem[];
  currency: string;
  subtotalAmount?: number;
  totalDiscountAmount?: number;
  taxableAmount?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  totalTaxAmount?: number;
  grandTotal?: number;
  notes?: string | null;
  orderNotes?: string | null;
  billingAddress?: unknown;
  shippingAddress?: unknown;
  expectedDeliveryDate?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalesOrdersListResponse {
  data: SalesOrderRecord[];
  meta: {
    total?: number;
    totalItems: number;
    totalPages: number;
    page: number;
    limit: number;
    hasNextPage?: boolean;
    hasPreviousPage?: boolean;
  };
}

export async function listSalesOrders(params?: {
  page?: number;
  limit?: number;
  status?: SalesOrderStatus | "";
  search?: string;
  ownerId?: string;
}): Promise<SalesOrdersListResponse> {
  const clean: Record<string, string | number> = {};
  if (params?.page) clean.page = params.page;
  if (params?.limit) clean.limit = params.limit;
  if (params?.status) clean.status = params.status;
  if (params?.search?.trim()) clean.search = params.search.trim();
  if (params?.ownerId) clean.ownerId = params.ownerId;

  return apiClient<SalesOrdersListResponse>("/sales-orders", { params: clean });
}

export async function getSalesOrderById(id: string): Promise<SalesOrderRecord> {
  return apiClient<SalesOrderRecord>(`/sales-orders/${id}`);
}

export async function updateSalesOrderStatus(
  id: string,
  dto: { status: SalesOrderStatus; orderNotes?: string },
): Promise<SalesOrderRecord> {
  return apiClient<SalesOrderRecord>(`/sales-orders/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify(dto),
  });
}

export async function exportSalesOrdersCsv(params?: {
  status?: SalesOrderStatus | "";
  search?: string;
  ownerId?: string;
}): Promise<void> {
  await triggerApiDownload(
    "/sales-orders/export/csv",
    `sales-orders-${new Date().toISOString().slice(0, 10)}.csv`,
    {
      params: {
        status: params?.status || undefined,
        search: params?.search?.trim() || undefined,
        ownerId: params?.ownerId || undefined,
      },
    },
  );
}
