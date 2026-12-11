import { apiClient } from "@/lib/api/apiClient";
import type { ContactsCompaniesDashboardData } from "./types";

interface DashboardEnvelope {
  success?: boolean;
  data?: ContactsCompaniesDashboardData;
}

export async function getContactsCompaniesDashboard(): Promise<ContactsCompaniesDashboardData | null> {
  const res = await apiClient<DashboardEnvelope | ContactsCompaniesDashboardData>(
    "/analytics/contacts-companies",
  );
  if (res && typeof res === "object" && "data" in res) {
    return res.data ?? null;
  }
  return (res as ContactsCompaniesDashboardData) || null;
}
