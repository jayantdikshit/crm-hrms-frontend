import { apiClient } from "@/lib/api/apiClient";
import type {
  Lead,
  CreateLeadInput,
  LeadSource,
  LeadStatus,
  AssignableOwner,
  LeadAuditTimelineItem,
  ImportLeadsResult,
  BulkAssignLeadsResult,
} from "./types";

export const LEAD_SOURCE_OPTIONS: Array<{ value: LeadSource; label: string }> = [
  { value: "website", label: "Website" },
  { value: "referral", label: "Referral" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "naukri", label: "Naukri" },
  { value: "cold_call", label: "Cold Call" },
  { value: "advertisement", label: "Advertisement" },
  { value: "email_campaign", label: "Email Campaign" },
  { value: "event", label: "Event" },
  { value: "other", label: "Other" },
];

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function getLeadDisplayName(lead: {
  firstName?: string | null;
  lastName?: string | null;
  companyName?: string | null;
  email?: string | null;
  phone?: string | null;
}): string {
  const fullName = [lead.firstName, lead.lastName]
    .filter((part): part is string => Boolean(part && part.trim()))
    .map((part) => part.trim())
    .join(" ");
  if (fullName) return fullName;
  if (lead.companyName?.trim()) return lead.companyName.trim();
  if (lead.email?.trim()) return lead.email.trim();
  if (lead.phone?.trim()) return lead.phone.trim();
  return "Untitled Lead";
}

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

export function buildLeadPayload(
  input: Partial<CreateLeadInput>,
  mode: "create" | "update" = "create",
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};

  const assignNullableText = (
    key:
      | "firstName"
      | "lastName"
      | "email"
      | "phone"
      | "alternatePhone"
      | "companyName"
      | "jobTitle"
      | "websiteUrl"
      | "linkedinUrl"
      | "description",
  ) => {
    const raw = input[key];
    if (raw === undefined) return;
    if (raw === null) {
      if (mode === "update") payload[key] = null;
      return;
    }
    const trimmed = String(raw).trim();
    if (trimmed) {
      payload[key] = trimmed;
    } else if (mode === "update") {
      payload[key] = null;
    }
  };

  assignNullableText("firstName");
  assignNullableText("lastName");
  assignNullableText("email");
  assignNullableText("phone");
  assignNullableText("alternatePhone");
  assignNullableText("companyName");
  assignNullableText("jobTitle");
  assignNullableText("websiteUrl");
  assignNullableText("linkedinUrl");

  if (input.industry !== undefined) {
    const trimmedIndustry = String(input.industry ?? "").trim();
    if (trimmedIndustry) {
      payload.industry = trimmedIndustry;
    } else if (mode === "update") {
      payload.industry = null;
    }
  }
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
  if (input.tags && (input.tags.length > 0 || mode === "update")) {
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
  assignNullableText("description");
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
    body: JSON.stringify(buildLeadPayload(input, "create")),
  });
  return unwrapData(res);
}

export async function updateLead(
  id: string,
  input: Partial<CreateLeadInput>
): Promise<Lead> {
  const res = await apiClient<ApiItemResponse<Lead> | Lead>(`/leads/${id}`, {
    method: "PATCH",
    body: JSON.stringify(buildLeadPayload(input, "update")),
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

export async function getLeadById(id: string): Promise<Lead> {
  const res = await apiClient<ApiItemResponse<Lead> | Lead>(`/leads/${id}`);
  return unwrapData(res);
}

export async function updateLeadScore(id: string, score: number): Promise<Lead> {
  const res = await apiClient<ApiItemResponse<Lead> | Lead>(
    `/leads/${id}/score`,
    {
      method: "PATCH",
      body: JSON.stringify({ score }),
    },
  );
  return unwrapData(res);
}

export async function importLeads(
  leads: CreateLeadInput[],
): Promise<ImportLeadsResult> {
  const res = await apiClient<ApiItemResponse<ImportLeadsResult>>(
    "/leads/import",
    {
      method: "POST",
      body: JSON.stringify({ leads: leads.map((item) => buildLeadPayload(item)) }),
    },
  );
  return unwrapData(res);
}

export async function bulkAssignLeads(
  leadIds: string[],
  ownerId: string,
): Promise<BulkAssignLeadsResult> {
  const res = await apiClient<ApiItemResponse<BulkAssignLeadsResult>>(
    "/leads/bulk-assign",
    {
      method: "POST",
      body: JSON.stringify({ leadIds, ownerId }),
    },
  );
  return unwrapData(res);
}

export async function addLeadNote(id: string, content: string): Promise<Lead> {
  const res = await apiClient<ApiItemResponse<Lead> | Lead>(`/leads/${id}/notes`, {
    method: "POST",
    body: JSON.stringify({ content }),
  });
  return unwrapData(res);
}

export async function deleteLeadNote(id: string, noteId: string): Promise<Lead> {
  const res = await apiClient<ApiItemResponse<Lead> | Lead>(
    `/leads/${id}/notes/${noteId}`,
    {
      method: "DELETE",
    },
  );
  return unwrapData(res);
}

export async function addLeadFollowUp(
  id: string,
  input: {
    scheduledAt: string;
    assignedTo: string;
    status?: string;
    notes?: string;
  },
): Promise<Lead> {
  const res = await apiClient<ApiItemResponse<Lead> | Lead>(
    `/leads/${id}/follow-ups`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
  return unwrapData(res);
}

export async function updateLeadFollowUp(
  id: string,
  followUpId: string,
  input: {
    scheduledAt?: string;
    assignedTo?: string;
    status?: string;
    notes?: string;
  },
): Promise<Lead> {
  const res = await apiClient<ApiItemResponse<Lead> | Lead>(
    `/leads/${id}/follow-ups/${followUpId}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
  );
  return unwrapData(res);
}

export async function attachLeadDocument(
  id: string,
  input: {
    fileName: string;
    fileUrl: string;
    fileType?: string;
    fileSize?: number;
  },
): Promise<Lead> {
  const res = await apiClient<ApiItemResponse<Lead> | Lead>(
    `/leads/${id}/documents`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
  return unwrapData(res);
}

export async function deleteLeadDocument(
  id: string,
  documentId: string,
): Promise<Lead> {
  const res = await apiClient<ApiItemResponse<Lead> | Lead>(
    `/leads/${id}/documents/${documentId}`,
    {
      method: "DELETE",
    },
  );
  return unwrapData(res);
}

export async function getLeadTimeline(id: string): Promise<LeadAuditTimelineItem[]> {
  try {
    const res = await apiClient<ApiItemResponse<LeadAuditTimelineItem[]> | LeadAuditTimelineItem[]>(
      `/leads/${id}/timeline`,
    );
    return Array.isArray(res) ? res : res?.data || [];
  } catch {
    return [];
  }
}
