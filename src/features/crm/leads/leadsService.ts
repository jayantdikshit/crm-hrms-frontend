import { apiClient } from "@/lib/api/apiClient";
import type {
  Lead,
  CreateLeadInput,
  LeadStatus,
  AssignableOwner,
} from "./types";

interface LeadsResponse {
  success?: boolean;
  data: Lead[];
  meta?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

type LeadQueryParams = Record<string, string | number | boolean | undefined>;

interface ApiItemResponse<T> {
  success?: boolean;
  data: T;
}

function unwrapData<T>(res: ApiItemResponse<T> | T): T {
  if (res && typeof res === "object" && "data" in res && res.data !== undefined) {
    return res.data;
  }
  return res as T;
}

function buildLeadPayload(input: Partial<CreateLeadInput>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};

  if (input.firstName !== undefined) payload.firstName = input.firstName.trim();
  if (input.lastName !== undefined) payload.lastName = input.lastName.trim();
  if (input.email !== undefined) payload.email = input.email.trim();
  if (input.phone !== undefined) payload.phone = input.phone.trim();
  if (input.alternatePhone !== undefined && input.alternatePhone.trim()) {
    payload.alternatePhone = input.alternatePhone.trim();
  }
  if (input.companyName !== undefined && input.companyName.trim()) {
    payload.companyName = input.companyName.trim();
  }
  if (input.jobTitle !== undefined && input.jobTitle.trim()) {
    payload.jobTitle = input.jobTitle.trim();
  }
  if (input.industry) payload.industry = input.industry;
  if (input.source) payload.source = input.source;
  if (input.status) payload.status = input.status;
  if (input.priority) payload.priority = input.priority;
  if (
    input.estimatedValue !== undefined &&
    input.estimatedValue !== "" &&
    !Number.isNaN(Number(input.estimatedValue))
  ) {
    payload.estimatedValue = Number(input.estimatedValue);
  }
  if (input.score !== undefined && !Number.isNaN(Number(input.score))) {
    payload.score = Number(input.score);
  }
  if (input.tags && input.tags.length > 0) {
    payload.tags = input.tags;
  }
  if (input.address) {
    const addr = {
      ...(input.address.street?.trim() ? { street: input.address.street.trim() } : {}),
      ...(input.address.city?.trim() ? { city: input.address.city.trim() } : {}),
      ...(input.address.state?.trim() ? { state: input.address.state.trim() } : {}),
      ...(input.address.postalCode?.trim()
        ? { postalCode: input.address.postalCode.trim() }
        : {}),
      ...(input.address.country?.trim() ? { country: input.address.country.trim() } : {}),
    };
    if (Object.keys(addr).length > 0) {
      payload.address = addr;
    }
  }
  if (input.nextFollowUpDate && input.nextFollowUpDate.trim()) {
    const parsed = new Date(input.nextFollowUpDate);
    if (!Number.isNaN(parsed.getTime())) {
      payload.nextFollowUpDate = parsed.toISOString();
    }
  }
  if (input.description !== undefined && input.description.trim()) {
    payload.description = input.description.trim();
  }
  if (input.ownerId && input.ownerId.trim()) {
    payload.ownerId = input.ownerId.trim();
  }

  return payload;
}

export async function getLeads(params?: LeadQueryParams): Promise<LeadsResponse> {
  const res = await apiClient<LeadsResponse | Lead[]>("/leads", { params });
  if (Array.isArray(res)) {
    return { data: res };
  }
  return {
    data: res?.data || [],
    meta: res?.meta,
  };
}

export async function getAssignableOwners(): Promise<AssignableOwner[]> {
  try {
    const res = await apiClient<{ success?: boolean; data: AssignableOwner[] }>(
      "/leads/assignable-owners"
    );
    return res?.data || [];
  } catch {
    return [];
  }
}

export async function createLead(input: CreateLeadInput): Promise<Lead> {
  const res = await apiClient<ApiItemResponse<Lead> | Lead>("/leads", {
    method: "POST",
    body: JSON.stringify(buildLeadPayload(input)),
  });
  return unwrapData(res);
}

export async function updateLead(
  id: string,
  input: Partial<CreateLeadInput>
): Promise<Lead> {
  const res = await apiClient<ApiItemResponse<Lead> | Lead>(`/leads/${id}`, {
    method: "PATCH",
    body: JSON.stringify(buildLeadPayload(input)),
  });
  return unwrapData(res);
}

export async function updateLeadStatus(id: string, status: LeadStatus): Promise<Lead> {
  const res = await apiClient<ApiItemResponse<Lead> | Lead>(`/leads/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
  return unwrapData(res);
}

export async function assignLeadOwner(id: string, ownerId: string): Promise<Lead> {
  const res = await apiClient<ApiItemResponse<Lead> | Lead>(`/leads/${id}/assign`, {
    method: "POST",
    body: JSON.stringify({ ownerId }),
  });
  return unwrapData(res);
}

export async function transferLeadOwner(
  id: string,
  newOwnerId: string,
  reason?: string
): Promise<Lead> {
  const res = await apiClient<ApiItemResponse<Lead> | Lead>(`/leads/${id}/transfer`, {
    method: "POST",
    body: JSON.stringify({ newOwnerId, ...(reason ? { reason } : {}) }),
  });
  return unwrapData(res);
}

export async function exportLeadsDataset(params?: LeadQueryParams): Promise<Lead[]> {
  const res = await apiClient<ApiItemResponse<Lead[]>>("/leads/export", { params });
  return res?.data || [];
}

export async function restoreLead(id: string): Promise<Lead> {
  const res = await apiClient<ApiItemResponse<Lead> | Lead>(`/leads/${id}/restore`, {
    method: "POST",
  });
  return unwrapData(res);
}

export async function deleteLead(id: string): Promise<void> {
  await apiClient(`/leads/${id}`, {
    method: "DELETE",
  });
}

export interface ConvertLeadPayload {
  companyMode?: "CREATE" | "LINK" | "NONE";
  existingCompanyId?: string;
  companyName?: string;
  companyDomain?: string;
  createContact?: boolean;
  existingContactId?: string;
  createDeal?: boolean;
  dealTitle?: string;
  dealAmount?: number;
  currency?: string;
  stage?: string;
  expectedCloseDate?: string;
  priority?: string;
  nextStep?: string;
}

export interface ConvertLeadResult {
  lead: Lead;
  company: { id: string; name: string; created: boolean } | null;
  contact: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    created: boolean;
  } | null;
  deal: {
    id: string;
    title: string;
    stage: string;
    amount: number;
    currency: string;
    created: boolean;
  } | null;
}

export async function convertLead(
  id: string,
  payload: ConvertLeadPayload
): Promise<ConvertLeadResult> {
  const res = await apiClient<{ success?: boolean; data?: ConvertLeadResult }>(
    `/leads/${id}/convert`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  return (res?.data || res) as ConvertLeadResult;
}
