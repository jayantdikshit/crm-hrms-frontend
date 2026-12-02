import { apiClient } from "@/lib/api/apiClient";
import type { CreateQuotationInput, Quotation, QuotationStatus } from "./types";

interface ApiEnvelope<T> {
  success?: boolean;
  data?: T;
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

export async function getQuotations(
  params?: Record<string, string | number | boolean | undefined>
): Promise<Quotation[]> {
  const res = await apiClient<ApiEnvelope<Quotation[]> | Quotation[]>("/quotes", {
    params,
  });
  return Array.isArray(res) ? res : res?.data || [];
}

export async function createQuotation(
  input: CreateQuotationInput
): Promise<Quotation> {
  const res = await apiClient<ApiEnvelope<Quotation> | Quotation>("/quotes", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return unwrap(res);
}

export async function updateQuotationStatus(
  id: string,
  status: QuotationStatus
): Promise<Quotation> {
  const res = await apiClient<ApiEnvelope<Quotation> | Quotation>(
    `/quotes/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }
  );
  return unwrap(res);
}

export async function submitQuotationApproval(
  id: string,
  requestNote?: string
): Promise<Quotation> {
  const res = await apiClient<ApiEnvelope<Quotation> | Quotation>(
    `/quotes/${id}/approval`,
    {
      method: "POST",
      body: JSON.stringify({ ...(requestNote ? { requestNote } : {}) }),
    }
  );
  return unwrap(res);
}

export async function reviewQuotationApproval(
  id: string,
  action: "APPROVE" | "REJECT",
  rejectionReason?: string
): Promise<Quotation> {
  const res = await apiClient<ApiEnvelope<Quotation> | Quotation>(
    `/quotes/${id}/approval`,
    {
      method: "PATCH",
      body: JSON.stringify({
        action,
        ...(rejectionReason ? { rejectionReason } : {}),
      }),
    }
  );
  return unwrap(res);
}

export async function downloadQuotationPdf(id: string, quoteNumber: string): Promise<void> {
  await apiClient(`/quotes/${id}/pdf`, { method: "POST" });
  const res = await fetch(`/api/quotes/${id}/pdf`, { credentials: "include" });
  if (!res.ok) throw new Error(`PDF download failed (${res.status})`);
  const blob = await res.blob();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${quoteNumber || "quotation"}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}
