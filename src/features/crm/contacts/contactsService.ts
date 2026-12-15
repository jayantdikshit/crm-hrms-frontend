import { apiClient, triggerApiDownload } from "@/lib/api/apiClient";
import type {
  AssignableOwner,
  AuditHistoryEntry,
  Contact,
  ContactRelatedSummary,
  CreateContactInput,
  CrmActivity,
  DuplicateCheckContactResult,
  ExportContactsParams,
  LinkCompanyInput,
  ListContactsParams,
  LogActivityInput,
  PaginatedMeta,
  UpdateActivityInput,
  UpdateContactInput,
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

const DEFAULT_META: PaginatedMeta = {
  total: 0,
  page: 1,
  limit: 20,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

export async function getContacts(params?: ListContactsParams): Promise<Contact[]> {
  const res = await apiClient<ApiEnvelope<Contact[]> | Contact[]>("/contacts", {
    params: toQueryRecord(params),
  });
  return Array.isArray(res) ? res : res?.data || [];
}

export async function getContactsPaginated(
  params?: ListContactsParams,
): Promise<{ data: Contact[]; meta: PaginatedMeta }> {
  const res = await apiClient<ApiEnvelope<Contact[]> | Contact[]>("/contacts", {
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

export async function getContactById(id: string): Promise<Contact> {
  const res = await apiClient<ApiEnvelope<Contact> | Contact>(`/contacts/${id}`);
  return unwrapData(res);
}

export async function createContact(data: CreateContactInput): Promise<Contact> {
  const res = await apiClient<ApiEnvelope<Contact> | Contact>("/contacts", {
    method: "POST",
    body: JSON.stringify(data),
  });
  return unwrapData(res);
}

export async function updateContact(
  id: string,
  data: UpdateContactInput,
): Promise<Contact> {
  const res = await apiClient<ApiEnvelope<Contact> | Contact>(`/contacts/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
  return unwrapData(res);
}

export async function deleteContact(id: string): Promise<void> {
  await apiClient(`/contacts/${id}`, {
    method: "DELETE",
  });
}

export async function linkContactCompany(
  id: string,
  data: LinkCompanyInput,
): Promise<Contact> {
  const res = await apiClient<ApiEnvelope<Contact> | Contact>(
    `/contacts/${id}/link-company`,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );
  return unwrapData(res);
}

export async function unlinkContactCompany(id: string): Promise<Contact> {
  const res = await apiClient<ApiEnvelope<Contact> | Contact>(
    `/contacts/${id}/unlink-company`,
    {
      method: "DELETE",
    },
  );
  return unwrapData(res);
}

export async function assignContactOwner(
  id: string,
  ownerId: string,
  reason?: string,
): Promise<Contact> {
  const res = await apiClient<ApiEnvelope<Contact> | Contact>(
    `/contacts/${id}/owner`,
    {
      method: "PATCH",
      body: JSON.stringify({ ownerId, ...(reason ? { reason } : {}) }),
    },
  );
  return unwrapData(res);
}

export async function getContactAssignableOwners(): Promise<AssignableOwner[]> {
  try {
    const res = await apiClient<ApiEnvelope<AssignableOwner[]> | AssignableOwner[]>(
      "/contacts/assignable-owners",
    );
    return unwrapData(res) || [];
  } catch {
    return [];
  }
}

export async function checkContactDuplicate(payload: {
  email?: string;
  phone?: string;
}): Promise<DuplicateCheckContactResult> {
  const res = await apiClient<
    ApiEnvelope<DuplicateCheckContactResult> | DuplicateCheckContactResult
  >("/contacts/check-duplicate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return unwrapData(res);
}

export async function getContactRelated(id: string): Promise<ContactRelatedSummary> {
  const res = await apiClient<ApiEnvelope<ContactRelatedSummary> | ContactRelatedSummary>(
    `/contacts/${id}/related`,
  );
  return unwrapData(res);
}

export async function getContactAuditHistory(
  id: string,
): Promise<AuditHistoryEntry[]> {
  const res = await apiClient<ApiEnvelope<AuditHistoryEntry[]> | AuditHistoryEntry[]>(
    `/contacts/${id}/audit-history`,
  );
  return unwrapData(res) || [];
}

export async function addContactNote(id: string, content: string): Promise<Contact> {
  const res = await apiClient<ApiEnvelope<Contact> | Contact>(
    `/contacts/${id}/notes`,
    {
      method: "POST",
      body: JSON.stringify({ content }),
    },
  );
  return unwrapData(res);
}

export async function deleteContactNote(id: string, noteId: string): Promise<void> {
  await apiClient<ApiEnvelope<{ success?: boolean; message?: string }> | void>(
    `/contacts/${id}/notes/${noteId}`,
    {
      method: "DELETE",
    },
  );
}

export async function uploadContactDocument(
  id: string,
  file: File,
  fileName?: string,
): Promise<Contact> {
  const formData = new FormData();
  formData.append("file", file);
  if (fileName && fileName.trim()) {
    formData.append("fileName", fileName.trim());
  }
  const res = await apiClient<ApiEnvelope<Contact> | Contact>(
    `/contacts/${id}/documents`,
    {
      method: "POST",
      body: formData,
    },
  );
  return unwrapData(res);
}

export async function getContactDocumentDownloadUrl(
  id: string,
  docId: string,
): Promise<string> {
  const res = await apiClient<
    ApiEnvelope<{ url?: string; downloadUrl?: string }> | { url?: string; downloadUrl?: string }
  >(`/contacts/${id}/documents/${docId}/download`);
  const unwrapped = unwrapData(res);
  return unwrapped.downloadUrl ?? unwrapped.url ?? "";
}

export async function deleteContactDocument(
  id: string,
  docId: string,
): Promise<void> {
  await apiClient<ApiEnvelope<{ success?: boolean; message?: string }> | void>(
    `/contacts/${id}/documents/${docId}`,
    {
      method: "DELETE",
    },
  );
}

export async function getContactActivities(
  id: string,
  page = 1,
  limit = 25,
): Promise<{ data: CrmActivity[]; meta: PaginatedMeta }> {
  const res = await apiClient<ApiEnvelope<CrmActivity[]> | CrmActivity[]>(
    `/contacts/${id}/activities`,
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

export async function logContactActivity(
  id: string,
  data: LogActivityInput,
): Promise<CrmActivity> {
  const res = await apiClient<ApiEnvelope<CrmActivity> | CrmActivity>(
    `/contacts/${id}/activities`,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );
  return unwrapData(res);
}

export async function updateContactActivity(
  id: string,
  activityId: string,
  data: UpdateActivityInput,
): Promise<CrmActivity> {
  const res = await apiClient<ApiEnvelope<CrmActivity> | CrmActivity>(
    `/contacts/${id}/activities/${activityId}`,
    {
      method: "PATCH",
      body: JSON.stringify(data),
    },
  );
  return unwrapData(res);
}

export async function deleteContactActivity(
  id: string,
  activityId: string,
): Promise<void> {
  await apiClient(`/contacts/${id}/activities/${activityId}`, {
    method: "DELETE",
  });
}

export async function exportContactsJson(
  params?: Omit<ExportContactsParams, "format">,
): Promise<Contact[]> {
  const res = await apiClient<ApiEnvelope<Contact[]> | Contact[]>(
    "/contacts/export",
    {
      params: toQueryRecord({ ...params, format: "json" }),
    },
  );
  return unwrapData(res) || [];
}

export async function exportContactsCsv(
  params?: Omit<ExportContactsParams, "format">,
): Promise<void> {
  await triggerApiDownload(
    "/contacts/export",
    `contacts-export-${new Date().toISOString().slice(0, 10)}.csv`,
    {
      params: {
        format: "csv",
        ...(toQueryRecord(params) || {}),
      },
    },
  );
}
