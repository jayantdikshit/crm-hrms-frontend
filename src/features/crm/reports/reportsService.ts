import { apiClient } from "@/lib/api/apiClient";
import type { DashboardKpis } from "./types";

interface KpisApiResponse {
  success?: boolean;
  data?: {
    financialDataHidden?: boolean;
    leadMetrics?: {
      totalLeads?: number;
      conversionRate?: number;
    };
    dealMetrics?: {
      openDeals?: number;
    };
    financialMetrics?: {
      totalRevenue?: Record<string, number>;
      avgDealSize?: Record<string, number>;
      pipelineValue?: Record<string, number>;
    } | null;
  };
}

function sumCurrencyMap(map?: Record<string, number>): number {
  if (!map) return 0;
  return Object.values(map).reduce((acc, v) => acc + Number(v || 0), 0);
}

export async function getDashboardKpis(): Promise<DashboardKpis> {
  const res = await apiClient<KpisApiResponse>("/analytics/kpis");
  const d = res?.data;
  if (!d) {
    return {
      totalRevenue: 0,
      activeLeads: 0,
      conversionRate: 0,
      activeDealsCount: 0,
      pipelineValue: 0,
      averageDealSize: 0,
    };
  }
  const hidden = Boolean(d.financialDataHidden);
  return {
    totalRevenue: hidden ? 0 : sumCurrencyMap(d.financialMetrics?.totalRevenue),
    activeLeads: d.leadMetrics?.totalLeads ?? 0,
    conversionRate: d.leadMetrics?.conversionRate ?? 0,
    activeDealsCount: d.dealMetrics?.openDeals ?? 0,
    pipelineValue: hidden ? 0 : sumCurrencyMap(d.financialMetrics?.pipelineValue),
    averageDealSize: hidden ? 0 : sumCurrencyMap(d.financialMetrics?.avgDealSize),
  };
}
