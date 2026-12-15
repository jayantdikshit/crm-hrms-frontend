import { apiClient } from "@/lib/api/apiClient";
import type { ContactsCompaniesDashboardData } from "./types";

interface DashboardEnvelope {
  success?: boolean;
  data?: ContactsCompaniesDashboardData;
}

export async function getContactsCompaniesDashboard(params?: {
  ownerId?: string;
  scopeMode?: "SELF" | "SUBTREE";
}): Promise<ContactsCompaniesDashboardData | null> {
  try {
    const cleanParams: Record<string, string> = {};
    if (params?.ownerId) cleanParams.ownerId = params.ownerId;
    if (params?.scopeMode) cleanParams.scopeMode = params.scopeMode;
    const res = await apiClient<DashboardEnvelope | ContactsCompaniesDashboardData>(
      "/analytics/contacts-companies",
      { params: cleanParams },
    );
    if (res && typeof res === "object" && "data" in res && res.data) {
      return res.data;
    }
    return (res as ContactsCompaniesDashboardData) || null;
  } catch {
    return null;
  }
}
