import { apiClient, triggerApiDownload } from "@/lib/api/apiClient";
import type {
  ConvertToOrderInput,
  CreateQuotationInput,
  ExtendValidityInput,
  PaginatedQuotationsResponse,
  Quotation,
  QuotationActivityLog,
  QuotationEmailLog,
  QuotationStatus,
  SendQuotationEmailInput,
  SpawnRevisionInput,
  UpdateQuotationInput,
} from "./types";

interface ApiEnvelope<T> {
  success?: boolean;
  data?: T;
  meta?: PaginatedQuotationsResponse["meta"];
}

function unwrap<T>(res: ApiEnvelope<T> | T): T {
  if (
    res &&
    typeof res === "object" &&
    "data" in res &&
    (res as ApiEnvelope<T>).data !== undefined
  ) {
    return (res as ApiEnvelope<T>).data as T;
  }
  return res as T;
}

export async function getQuotationsPaginated(
  params?: Record<string, string | number | boolean | undefined>,
): Promise<PaginatedQuotationsResponse> {
  const res = await apiClient<ApiEnvelope<Quotation[]> | Quotation[]>("/quotes", {
    params,
  });
  if (Array.isArray(res)) {
    return {
      data: res,
      meta: {
        total: res.length,
        page: Number(params?.page || 1),
        limit: Number(params?.limit || 20),
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    };
  }
  const items = res?.data || [];
  return {
    data: items,
    meta: res?.meta ?? {
      total: items.length,
      page: Number(params?.page || 1),
      limit: Number(params?.limit || 20),
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    },
  };
}

export async function getQuotations(
  params?: Record<string, string | number | boolean | undefined>,
): Promise<Quotation[]> {
  const paged = await getQuotationsPaginated(params);
  return paged.data;
}

export async function getQuotationById(id: string): Promise<Quotation> {
  const res = await apiClient<ApiEnvelope<Quotation> | Quotation>(`/quotes/${id}`);
  return unwrap(res);
}

export async function createQuotation(
  input: CreateQuotationInput,
): Promise<Quotation> {
  const res = await apiClient<ApiEnvelope<Quotation> | Quotation>("/quotes", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return unwrap(res);
}

export async function updateQuotation(
  id: string,
  input: UpdateQuotationInput,
): Promise<Quotation> {
  const res = await apiClient<ApiEnvelope<Quotation> | Quotation>(`/quotes/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return unwrap(res);
}

export async function deleteQuotation(id: string): Promise<void> {
  await apiClient(`/quotes/${id}`, {
    method: "DELETE",
  });
}

export async function updateQuotationStatus(
  id: string,
  status: QuotationStatus,
): Promise<Quotation> {
  const res = await apiClient<ApiEnvelope<Quotation> | Quotation>(
    `/quotes/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ status }),
    },
  );
  return unwrap(res);
}

export async function submitQuotationApproval(
  id: string,
  requestNote?: string,
): Promise<Quotation> {
  const res = await apiClient<ApiEnvelope<Quotation> | Quotation>(
    `/quotes/${id}/approval`,
    {
      method: "POST",
      body: JSON.stringify({ ...(requestNote ? { requestNote } : {}) }),
    },
  );
  return unwrap(res);
}

export async function reviewQuotationApproval(
  id: string,
  action: "APPROVE" | "REJECT",
  rejectionReason?: string,
): Promise<Quotation> {
  const res = await apiClient<ApiEnvelope<Quotation> | Quotation>(
    `/quotes/${id}/approval`,
    {
      method: "PATCH",
      body: JSON.stringify({
        action,
        ...(rejectionReason ? { rejectionReason } : {}),
      }),
    },
  );
  return unwrap(res);
}

export async function sendQuotationEmail(
  id: string,
  input: SendQuotationEmailInput = {},
): Promise<{ message: string; outboxId: string }> {
  return apiClient<{ message: string; outboxId: string }>(`/quotes/${id}/send`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function resendQuotationEmail(
  id: string,
): Promise<{ message: string; outboxId: string }> {
  return apiClient<{ message: string; outboxId: string }>(`/quotes/${id}/resend`, {
    method: "POST",
  });
}

export async function duplicateQuotation(id: string): Promise<Quotation> {
  const res = await apiClient<ApiEnvelope<Quotation> | Quotation>(
    `/quotes/${id}/duplicate`,
    { method: "POST" },
  );
  return unwrap(res);
}

export async function getQuotationRevisions(id: string): Promise<Quotation[]> {
  const res = await apiClient<ApiEnvelope<Quotation[]> | Quotation[]>(
    `/quotes/${id}/revisions`,
  );
  return unwrap(res) || [];
}

export async function spawnQuotationRevision(
  id: string,
  input: SpawnRevisionInput,
): Promise<Quotation> {
  const res = await apiClient<ApiEnvelope<Quotation> | Quotation>(
    `/quotes/${id}/revisions`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
  return unwrap(res);
}

export async function extendQuotationValidity(
  id: string,
  input: ExtendValidityInput,
): Promise<Quotation> {
  const res = await apiClient<ApiEnvelope<Quotation> | Quotation>(
    `/quotes/${id}/validity`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
  );
  return unwrap(res);
}

export async function convertQuotationToOrder(
  id: string,
  input: ConvertToOrderInput = {},
): Promise<{ salesOrder: { id: string; orderNumber: string }; quotation: Quotation }> {
  return apiClient<{ salesOrder: { id: string; orderNumber: string }; quotation: Quotation }>(
    `/quotes/${id}/convert-to-order`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
}

export async function getQuotationEmails(id: string): Promise<QuotationEmailLog[]> {
  const res = await apiClient<ApiEnvelope<QuotationEmailLog[]> | QuotationEmailLog[]>(
    `/quotes/${id}/emails`,
  );
  return unwrap(res) || [];
}

export async function getQuotationActivities(
  id: string,
): Promise<QuotationActivityLog[]> {
  const res = await apiClient<
    ApiEnvelope<QuotationActivityLog[]> | QuotationActivityLog[]
  >(`/quotes/${id}/activities`);
  return unwrap(res) || [];
}

export async function downloadQuotationPdf(id: string, quoteNumber: string): Promise<void> {
  await apiClient(`/quotes/${id}/pdf`, { method: "POST" });
  await triggerApiDownload(
    `/quotes/${id}/pdf`,
    `${quoteNumber || "quotation"}.pdf`,
  );
}
