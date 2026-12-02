import { apiClient } from "@/lib/api/apiClient";
import type { ContactsCompaniesDashboardData } from "./types";

interface DashboardEnvelope {
  success?: boolean;
  data?: ContactsCompaniesDashboardData;
}

export async function getContactsCompaniesDashboard(): Promise<ContactsCompaniesDashboardData | null> {
  try {
    const res = await apiClient<DashboardEnvelope | ContactsCompaniesDashboardData>(
      "/analytics/contacts-companies",
    );
    if (res && typeof res === "object" && "data" in res && res.data) {
      return res.data;
    }
    return (res as ContactsCompaniesDashboardData) || null;
  } catch {
    return null;
  }
}
