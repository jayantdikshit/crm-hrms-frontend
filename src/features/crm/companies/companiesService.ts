import { apiClient, triggerApiDownload } from "@/lib/api/apiClient";
import type { Contact } from "../contacts/types";
import type {
  AssignableOwner,
  AuditHistoryEntry,
  Company,
  CompanyRelatedSummary,
  CreateCompanyInput,
  CrmActivity,
  DuplicateCheckCompanyResult,
  ExportCompaniesParams,
  ListCompaniesParams,
  LogActivityInput,
  PaginatedMeta,
  UpdateActivityInput,
  UpdateCompanyInput,
} from "./types";

interface ApiEnvelope<T> {
  success?: boolean;
  data?: T;
  meta?: PaginatedMeta;
}

function toQueryRecord(
  params?: object,
): Record<string, string | number | boolean | undefined> | undefined {
  if (!params) return undefined;
  const out: Record<string, string | number | boolean | undefined> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      out[k] = v as string | number | boolean;
    }
  }
  return out;
}

function unwrapData<T>(res: ApiEnvelope<T> | T): T {
  if (res && typeof res === "object" && "data" in res && (res as ApiEnvelope<T>).data !== undefined) {
    return (res as ApiEnvelope<T>).data as T;
  }
  return res as T;
}

const DEFAULT_META: PaginatedMeta = {
  total: 0,
  page: 1,
  limit: 20,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

export async function getCompanies(params?: ListCompaniesParams): Promise<Company[]> {
  const res = await apiClient<ApiEnvelope<Company[]> | Company[]>("/companies", {
    params: toQueryRecord(params),
  });
  return Array.isArray(res) ? res : res?.data || [];
}

export async function getCompaniesPaginated(
  params?: ListCompaniesParams,
): Promise<{ data: Company[]; meta: PaginatedMeta }> {
  const res = await apiClient<ApiEnvelope<Company[]> | Company[]>("/companies", {
    params: toQueryRecord(params),
  });
  if (Array.isArray(res)) {
    return {
      data: res,
      meta: { ...DEFAULT_META, total: res.length, totalPages: 1 },
    };
  }
  const rows = res?.data || [];
  return {
    data: rows,
    meta: res?.meta || { ...DEFAULT_META, total: rows.length },
  };
}

export async function getCompanyById(id: string): Promise<Company> {
  const res = await apiClient<ApiEnvelope<Company> | Company>(`/companies/${id}`);
  return unwrapData(res);
}

export async function createCompany(data: CreateCompanyInput): Promise<Company> {
  const res = await apiClient<ApiEnvelope<Company> | Company>("/companies", {
    method: "POST",
    body: JSON.stringify(data),
  });
  return unwrapData(res);
}

export async function updateCompany(
  id: string,
  data: UpdateCompanyInput,
): Promise<Company> {
  const res = await apiClient<ApiEnvelope<Company> | Company>(`/companies/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
  return unwrapData(res);
}

export async function deleteCompany(id: string): Promise<void> {
  await apiClient(`/companies/${id}`, {
    method: "DELETE",
  });
}

export async function assignCompanyOwner(
  id: string,
  ownerId: string,
  reason?: string,
): Promise<Company> {
  const res = await apiClient<ApiEnvelope<Company> | Company>(
    `/companies/${id}/owner`,
    {
      method: "PATCH",
      body: JSON.stringify({ ownerId, ...(reason ? { reason } : {}) }),
    },
  );
  return unwrapData(res);
}

export async function getCompanyAssignableOwners(): Promise<AssignableOwner[]> {
  try {
    const res = await apiClient<ApiEnvelope<AssignableOwner[]> | AssignableOwner[]>(
      "/companies/assignable-owners",
    );
    return unwrapData(res) || [];
  } catch {
    return [];
  }
}

export async function checkCompanyDuplicate(payload: {
  registrationNumber?: string;
  taxId?: string;
  domain?: string;
  email?: string;
}): Promise<DuplicateCheckCompanyResult> {
  const res = await apiClient<
    ApiEnvelope<DuplicateCheckCompanyResult> | DuplicateCheckCompanyResult
  >("/companies/check-duplicate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return unwrapData(res);
}

export async function getCompanyContacts(id: string): Promise<Contact[]> {
  const res = await apiClient<ApiEnvelope<Contact[]> | Contact[]>(
    `/companies/${id}/contacts`,
  );
  return unwrapData(res) || [];
}

export async function getCompanyRelated(id: string): Promise<CompanyRelatedSummary> {
  const res = await apiClient<ApiEnvelope<CompanyRelatedSummary> | CompanyRelatedSummary>(
    `/companies/${id}/related`,
  );
  return unwrapData(res);
}

export async function getCompanyAuditHistory(
  id: string,
): Promise<AuditHistoryEntry[]> {
  const res = await apiClient<ApiEnvelope<AuditHistoryEntry[]> | AuditHistoryEntry[]>(
    `/companies/${id}/audit-history`,
  );
  return unwrapData(res) || [];
}

export async function addCompanyNote(id: string, content: string): Promise<Company> {
  const res = await apiClient<ApiEnvelope<Company> | Company>(
    `/companies/${id}/notes`,
    {
      method: "POST",
      body: JSON.stringify({ content }),
    },
  );
  return unwrapData(res);
}

export async function deleteCompanyNote(id: string, noteId: string): Promise<void> {
  await apiClient<ApiEnvelope<{ success?: boolean; message?: string }> | void>(
    `/companies/${id}/notes/${noteId}`,
    {
      method: "DELETE",
    },
  );
}

export async function uploadCompanyDocument(
  id: string,
  file: File,
  fileName?: string,
): Promise<Company> {
  const formData = new FormData();
  formData.append("file", file);
  if (fileName && fileName.trim()) {
    formData.append("fileName", fileName.trim());
  }
  const res = await apiClient<ApiEnvelope<Company> | Company>(
    `/companies/${id}/documents`,
    {
      method: "POST",
      body: formData,
    },
  );
  return unwrapData(res);
}

export async function getCompanyDocumentDownloadUrl(
  id: string,
  docId: string,
): Promise<string> {
  const res = await apiClient<
    ApiEnvelope<{ url?: string; downloadUrl?: string }> | { url?: string; downloadUrl?: string }
  >(`/companies/${id}/documents/${docId}/download`);
  const unwrapped = unwrapData(res);
  return unwrapped.downloadUrl ?? unwrapped.url ?? "";
}

export async function deleteCompanyDocument(
  id: string,
  docId: string,
): Promise<void> {
  await apiClient<ApiEnvelope<{ success?: boolean; message?: string }> | void>(
    `/companies/${id}/documents/${docId}`,
    {
      method: "DELETE",
    },
  );
}

export async function getCompanyActivities(
  id: string,
  page = 1,
  limit = 25,
): Promise<{ data: CrmActivity[]; meta: PaginatedMeta }> {
  const res = await apiClient<ApiEnvelope<CrmActivity[]> | CrmActivity[]>(
    `/companies/${id}/activities`,
    { params: { page, limit } },
  );
  if (Array.isArray(res)) {
    return { data: res, meta: { ...DEFAULT_META, total: res.length } };
  }
  return {
    data: res?.data || [],
    meta: res?.meta || DEFAULT_META,
  };
}

export async function logCompanyActivity(
  id: string,
  data: LogActivityInput,
): Promise<CrmActivity> {
  const res = await apiClient<ApiEnvelope<CrmActivity> | CrmActivity>(
    `/companies/${id}/activities`,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );
  return unwrapData(res);
}

export async function updateCompanyActivity(
  id: string,
  activityId: string,
  data: UpdateActivityInput,
): Promise<CrmActivity> {
  const res = await apiClient<ApiEnvelope<CrmActivity> | CrmActivity>(
    `/companies/${id}/activities/${activityId}`,
    {
      method: "PATCH",
      body: JSON.stringify(data),
    },
  );
  return unwrapData(res);
}

export async function deleteCompanyActivity(
  id: string,
  activityId: string,
): Promise<void> {
  await apiClient(`/companies/${id}/activities/${activityId}`, {
    method: "DELETE",
  });
}

export async function exportCompaniesJson(
  params?: Omit<ExportCompaniesParams, "format">,
): Promise<Company[]> {
  const res = await apiClient<ApiEnvelope<Company[]> | Company[]>(
    "/companies/export",
    {
      params: toQueryRecord({ ...params, format: "json" }),
    },
  );
  return unwrapData(res) || [];
}

export async function exportCompaniesCsv(
  params?: Omit<ExportCompaniesParams, "format">,
): Promise<void> {
  await triggerApiDownload(
    "/companies/export",
    `companies-export-${new Date().toISOString().slice(0, 10)}.csv`,
    {
      params: {
        format: "csv",
        ...(toQueryRecord(params) || {}),
      },
    },
  );
}
