"use client";

import * as React from "react";
import {
  AlertTriangle,
  BarChart3,
  Clock,
  DollarSign,
  Download,
  Layers,
  Lock,
  Package,
  Percent,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LineChart,
  Line,
} from "recharts";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { usePermissions } from "@/hooks/usePermissions";
import { useWorkspace } from "@/hooks/useWorkspace";
import { isCrmWorkspaceActive } from "@/lib/workspace/workspaceState";
import {
  exportProductsAnalyticsCsv,
  getProductCategories,
  getProductsAnalyticsDashboard,
} from "@/features/crm/products/productsService";
import { AsyncCrmLookupSelect } from "@/features/crm/components/AsyncCrmLookupSelect";
import { getDealAssignableOwners } from "@/features/crm/deals/dealsService";
import { formatCurrencyAmount, formatEnumLabel } from "@/features/crm/utils/formatters";
import type { AssignableOwner } from "@/features/crm/companies/types";
import type { ProductsDashboardData } from "@/features/crm/products/types";
import type { SalesDashboardPeriodPreset } from "@/features/dashboard/types";
import Link from "next/link";

export function ProductsAnalyticsDashboard() {
  const {
    user,
    persona,
    isSuperAdmin,
    canAccessProductsAnalytics,
    products: productPerms,
  } = usePermissions();
  const { effectiveWorkspace, canAccessCrmWorkspace } = useWorkspace();
  const crmWorkspaceActive = isCrmWorkspaceActive({
    isSuperAdmin,
    canAccessCrmWorkspace,
    effectiveWorkspace,
  });
  const canRenderDashboard =
    Boolean(user?.id) && crmWorkspaceActive && canAccessProductsAnalytics;

  const [period, setPeriod] = React.useState<SalesDashboardPeriodPreset>("month");
  const [categoryId, setCategoryId] = React.useState("");
  const [ownerId, setOwnerId] = React.useState("");
  const [scopeMode, setScopeMode] = React.useState<"SELF" | "SUBTREE">("SUBTREE");
  const [data, setData] = React.useState<ProductsDashboardData | null>(null);
  const [owners, setOwners] = React.useState<AssignableOwner[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const requestSeqRef = React.useRef(0);
  const [exporting, setExporting] = React.useState(false);

  const loadData = React.useCallback(async () => {
    const reqId = ++requestSeqRef.current;
    if (!user?.id || !canRenderDashboard) {
      setData(null);
      setOwners([]);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [dashRes, ownersRes] = await Promise.allSettled([
        getProductsAnalyticsDashboard({
          period,
          ...(categoryId ? { categoryId } : {}),
          ...(ownerId ? { ownerId, scopeMode } : {}),
        }),
        persona !== "SALES_EXECUTIVE"
          ? getDealAssignableOwners()
          : Promise.resolve<AssignableOwner[]>([]),
      ]);
      if (requestSeqRef.current !== reqId) return;

      if (dashRes.status === "fulfilled") {
        setData(dashRes.value);
      } else {
        setError(
          dashRes.reason instanceof Error
            ? dashRes.reason.message
            : "Failed to load product analytics.",
        );
      }

      if (ownersRes.status === "fulfilled") {
        setOwners(ownersRes.value);
      }
    } finally {
      if (requestSeqRef.current === reqId) {
        setLoading(false);
      }
    }
  }, [canRenderDashboard, user?.id, period, categoryId, ownerId, scopeMode, persona]);

  React.useEffect(() => {
    setData(null);
    setOwners([]);
    setCategoryId("");
    setOwnerId("");
    setScopeMode("SUBTREE");
    setError(null);
  }, [user?.id, crmWorkspaceActive]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const scopeHeader = React.useMemo(() => {
    switch (data?.roleView) {
      case "PERSONAL":
        return {
          title: "My Product Performance & Adoption",
          subtitle:
            "SELF-scoped product selections, won deal product value, service sales, and discount approval rate.",
          badge: "Sales Executive • SELF Scope",
        };
      case "TEAM":
        return {
          title: "Team Product Performance Command",
          subtitle:
            "TEAM-scoped adoption by team member, won deal contribution, category performance, and discount approvals.",
          badge: "Sales Manager • TEAM Scope",
        };
      case "DEPARTMENT":
        return {
          title: "Department Product Intelligence",
          subtitle:
            "SALES_DEPARTMENT product revenue, manager comparisons, underperforming SKU tracking, and recurring MRR/ARR.",
          badge: "Sales Head • Subtree Scope",
        };
      case "BUSINESS_HEAD":
        return {
          title: "Sales Organization Product & CPQ Command",
          subtitle:
            "SALES_ORGANIZATION cross-branch product revenue, manager rollups, discount governance, and recurring ARR.",
          badge: "Business Head • Sales Organization",
        };
      case "ORGANIZATION":
        return {
          title: "Organization-Wide Product & CPQ Governance",
          subtitle:
            "Global catalog adoption, permission-guarded margin telemetry, and company-wide commercial pipeline.",
          badge: "Super Admin • ORGANIZATION",
        };
      default:
        return {
          title: "Products & CPQ Intelligence",
          subtitle: "Role-scoped product analytics.",
          badge: formatEnumLabel(persona),
        };
    }
  }, [data?.roleView, persona]);

  if (!canRenderDashboard) {
    return null;
  }

  const hidden = data?.financialDataHidden ?? false;
  const activeCurrency =
    data?.period?.currency && data.period.currency !== "ALL"
      ? data.period.currency
      : "INR";
  const formatVal = (val: number | null | undefined, curr = activeCurrency) =>
    hidden || val === null || val === undefined
      ? "Restricted"
      : formatCurrencyAmount(val, curr === "ALL" ? "INR" : curr);

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportProductsAnalyticsCsv({
        period,
        ...(categoryId ? { categoryId } : {}),
        ...(ownerId ? { ownerId, scopeMode } : {}),
      });
      toast.success("Products analytics CSV exported");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting(false);
    }
  };

  return (
    <section className="space-y-5">
      <Card className="border-border bg-card shadow-xs">
        <CardHeader className="pb-4 border-b border-border/50">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-lg font-bold flex items-center gap-2">
                  <Package className="h-5 w-5 text-primary" />
                  {scopeHeader.title}
                </CardTitle>
                <Badge variant="outline" className="text-[11px] font-semibold">
                  {scopeHeader.badge}
                </Badge>
                {data && !data.fieldPermissions.canViewMargin && (
                  <Badge variant="secondary" className="text-[10px] gap-1">
                    <Lock className="h-3 w-3" /> Margin Masked
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">{scopeHeader.subtitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="w-32">
                <Select
                  value={period}
                  onChange={(e) => setPeriod(e.target.value as SalesDashboardPeriodPreset)}
                  aria-label="Analytics Period"
                >
                  <option value="today">Today</option>
                  <option value="week">Last 7 Days</option>
                  <option value="month">This Month</option>
                  <option value="quarter">This Quarter</option>
                  <option value="year">This Year</option>
                </Select>
              </div>
              <div className="w-48">
                <AsyncCrmLookupSelect
                  queryKeyPrefix="products-analytics-categories"
                  ariaLabel="Category Filter"
                  placeholder="All Categories"
                  searchPlaceholder="Search category..."
                  value={categoryId}
                  onChange={(id) => setCategoryId(id)}
                  fetchPage={async ({ page: p, limit: l, search: s }) => {
                    const res = await getProductCategories({
                      page: p,
                      limit: l,
                      ...(s ? { search: s } : {}),
                    });
                    return {
                      items: res.data,
                      hasMore: Boolean(res.meta?.hasNextPage),
                    };
                  }}
                  getOptionValue={(c) => c.id}
                  getOptionLabel={(c) => c.name}
                />
              </div>
              {owners.length > 0 && (
                <div className="w-44">
                  <Select
                    value={ownerId}
                    onChange={(e) => setOwnerId(e.target.value)}
                    aria-label="Owner Scope Filter"
                  >
                    <option value="">All Scoped Reps</option>
                    {owners.map((o) => {
                      const val = o.userId || o.id || "";
                      return (
                        <option key={val} value={val}>
                          {o.name || o.email}
                        </option>
                      );
                    })}
                  </Select>
                </div>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => void loadData()}
                disabled={loading}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              </Button>
              {(productPerms.canExport || isSuperAdmin) && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleExport()}
                  disabled={exporting}
                >
                  <Download className="h-3.5 w-3.5 mr-1" /> CSV
                </Button>
              )}
              <Link href="/crm/products">
                <Button size="sm">Open Catalog &amp; CPQ</Button>
              </Link>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-4 space-y-5">
          {data?.drillDownContext && (
            <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/5 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="bg-indigo-600 text-white hover:bg-indigo-600">
                  Drill-Down ({data.drillDownContext.effectiveOwnerIdsCount} reps)
                </Badge>
                <span>
                  Inspecting <strong>{data.drillDownContext.targetName}</strong> ({data.drillDownContext.targetEmail})
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={scopeMode === "SUBTREE" ? "default" : "outline"}
                  className="h-7 px-2 text-xs"
                  onClick={() => setScopeMode("SUBTREE")}
                >
                  Subtree
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={scopeMode === "SELF" ? "default" : "outline"}
                  className="h-7 px-2 text-xs"
                  onClick={() => setScopeMode("SELF")}
                >
                  User Only
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-destructive"
                  onClick={() => {
                    setOwnerId("");
                    setScopeMode("SUBTREE");
                  }}
                >
                  Reset
                </Button>
              </div>
            </div>
          )}
          {error && data && (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center justify-between gap-3 text-xs">
              <span className="text-destructive">{error}</span>
              <Button size="sm" variant="outline" onClick={() => void loadData()}>
                Retry
              </Button>
            </div>
          )}
          {loading && !data ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 rounded-lg bg-muted/40 animate-pulse" />
              ))}
            </div>
          ) : error && !data ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-3 flex items-center justify-between gap-3 text-xs">
              <span className="text-destructive font-medium">{error}</span>
              <Button size="sm" variant="outline" onClick={() => void loadData()}>
                Retry
              </Button>
            </div>
          ) : !data ? (
            <p className="text-xs text-muted-foreground">
              No product analytics data available for this selection.
            </p>
          ) : (
            <>
              {/* KPI Grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-lg border border-border bg-card">
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <Package className="h-3.5 w-3.5 text-primary" /> Active Products / Services
                  </div>
                  <p className="text-xl font-extrabold mt-1">
                    {data.kpis.availableActiveProducts} / {data.kpis.availableServices}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    +{data.kpis.availableBundles} Bundles • {data.kpis.totalCategories} Categories
                  </p>
                </div>

                <div className="p-3.5 rounded-lg border border-border bg-card">
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <TrendingUp className="h-3.5 w-3.5 text-emerald-600" /> Won Deal Product Value
                    {data.period?.isMixedCurrency && (
                      <Badge variant="outline" className="text-[9px] ml-1">
                        {activeCurrency} Headline
                      </Badge>
                    )}
                  </div>
                  <p className="text-xl font-extrabold mt-1 text-emerald-600">
                    {formatVal(data.kpis.wonDealProductValue)}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    Pipeline (Open): {formatVal(data.kpis.openPipelineProductValue)}
                  </p>
                  {data.period?.isMixedCurrency &&
                    !hidden &&
                    (data.kpis.currencyBreakdown?.length ?? 0) > 1 && (
                      <p className="text-[10px] text-amber-600 mt-1">
                        Multi-currency:{" "}
                        {data.kpis.currencyBreakdown!
                          .map((cb) => `${cb.currency}: ${formatVal(cb.wonDealValue, cb.currency)}`)
                          .join(" • ")}
                      </p>
                    )}
                </div>

                <div className="p-3.5 rounded-lg border border-border bg-card">
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <DollarSign className="h-3.5 w-3.5 text-blue-600" /> Quoted Value &amp; Adoption
                  </div>
                  <p className="text-xl font-extrabold mt-1">
                    {formatVal(data.kpis.quotationProductValue)}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {data.kpis.dealsUsingProductsCount} Deals • {data.kpis.quotationsUsingProductsCount} Quotes ({data.kpis.productSelectionCount} lines)
                  </p>
                </div>

                <div className="p-3.5 rounded-lg border border-border bg-card">
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <Percent className="h-3.5 w-3.5 text-amber-600" /> Discount &amp; Recurring ARR
                  </div>
                  <p className="text-xl font-extrabold mt-1">
                    {data.kpis.averageDiscountPercent}% avg
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    Pending Approvals: {data.kpis.pendingDiscountRequestsCount} • Approval Rate: {data.kpis.discountApprovalRate}%
                  </p>
                </div>
              </div>

              {/* Extra Row: Recurring + Optional Permission-Gated Margin / Floor Alerts */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-lg border border-border bg-muted/20">
                  <span className="text-muted-foreground">Recurring Quote MRR / ARR</span>
                  <p className="font-bold mt-0.5">
                    {formatVal(data.kpis.recurringMrrTotal)} / {formatVal(data.kpis.recurringArrTotal)}
                  </p>
                </div>
                <div className="p-3 rounded-lg border border-border bg-muted/20">
                  <span className="text-muted-foreground">Service Delivery Hours</span>
                  <p className="font-bold mt-0.5 flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-indigo-600" />
                    {data.charts.serviceSales.estimatedDeliveryHoursTotal} hrs
                  </p>
                </div>
                {data.fieldPermissions.canViewMargin && (
                  <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5">
                    <span className="text-muted-foreground">Avg Catalog Gross Margin</span>
                    <p className="font-bold text-emerald-600 mt-0.5">
                      {data.kpis.averageCatalogGrossMarginPercent ?? 0}%
                    </p>
                  </div>
                )}
                {data.fieldPermissions.canViewFloorPrice && (
                  <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/5">
                    <span className="text-muted-foreground">Below-Floor Alerts</span>
                    <p className="font-bold text-rose-600 mt-0.5 flex items-center gap-1">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {data.kpis.belowFloorAlertsCount ?? 0}
                    </p>
                  </div>
                )}
              </div>

              {/* Charts Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-bold flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-primary" />
                      Product Selections &amp; Won Value by Category
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="h-60">
                    {data.charts.selectionByCategory.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                        No categorized deal product selections in this scope.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.charts.selectionByCategory}>
                          <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                          <XAxis dataKey="categoryName" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Bar dataKey="selections" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-bold flex items-center gap-1.5">
                      <BarChart3 className="h-3.5 w-3.5 text-emerald-600" />
                      Monthly Product Usage &amp; Won Trend
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="h-60">
                    {data.charts.usageTrends.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                        No monthly product activity recorded yet.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={data.charts.usageTrends}>
                          <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                          <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Line type="monotone" dataKey="dealSelections" stroke="#2563eb" strokeWidth={2} />
                          <Line type="monotone" dataKey="quoteSelections" stroke="#10b981" strokeWidth={2} />
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Team Member Comparison (TEAM / SALES_DEPARTMENT / ORG ONLY) */}
              {data.charts.teamMemberPerformance &&
                data.charts.teamMemberPerformance.length > 0 && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-xs font-bold">
                        Team Member Product Adoption &amp; Won Value
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="border-b border-border text-[11px] uppercase text-muted-foreground">
                          <tr>
                            <th className="py-2 px-2">Representative</th>
                            <th className="py-2 px-2">Product Lines</th>
                            <th className="py-2 px-2">Deals Using Products</th>
                            <th className="py-2 px-2">Won Product Value</th>
                            <th className="py-2 px-2">Avg Discount</th>
                            <th className="py-2 px-2">Pending Approvals</th>
                            {persona !== "SALES_EXECUTIVE" && <th className="py-2 px-2 text-right">Inspect</th>}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {data.charts.teamMemberPerformance.map((rep) => (
                            <tr key={rep.userId}>
                              <td className="py-2 px-2 font-semibold">{rep.name}</td>
                              <td className="py-2 px-2">{rep.selectionsCount}</td>
                              <td className="py-2 px-2">{rep.dealsUsingProducts}</td>
                              <td className="py-2 px-2 font-bold">
                                {formatVal(rep.wonProductValue)}
                              </td>
                              <td className="py-2 px-2">{rep.avgDiscountPercent}%</td>
                              <td className="py-2 px-2">{rep.pendingDiscounts}</td>
                              {persona !== "SALES_EXECUTIVE" && (
                                <td className="py-2 px-2 text-right">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 px-2 text-[11px]"
                                    onClick={() => {
                                      setOwnerId(rep.userId);
                                      setScopeMode("SELF");
                                    }}
                                  >
                                    Inspect
                                  </Button>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </CardContent>
                  </Card>
                )}

              {/* Sales Manager Comparison (SALES_DEPARTMENT / ORGANIZATION ONLY) */}
              {data.charts.managerComparison &&
                data.charts.managerComparison.length > 0 && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-xs font-bold">
                        Sales Manager Comparison (Department Product Rollup)
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="border-b border-border text-[11px] uppercase text-muted-foreground">
                          <tr>
                            <th className="py-2 px-2">Manager</th>
                            <th className="py-2 px-2">Team Size</th>
                            <th className="py-2 px-2">Selections</th>
                            <th className="py-2 px-2">Won Product Value</th>
                            <th className="py-2 px-2">Quoted Value</th>
                            <th className="py-2 px-2">Avg Discount</th>
                            {persona !== "SALES_EXECUTIVE" && <th className="py-2 px-2 text-right">Inspect</th>}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {data.charts.managerComparison.map((mgr) => (
                            <tr key={mgr.managerId}>
                              <td className="py-2 px-2 font-semibold">
                                {mgr.managerName}
                              </td>
                              <td className="py-2 px-2">{mgr.teamSize}</td>
                              <td className="py-2 px-2">{mgr.selectionsCount}</td>
                              <td className="py-2 px-2 font-bold text-emerald-600">
                                {formatVal(mgr.wonProductValue)}
                              </td>
                              <td className="py-2 px-2">
                                {formatVal(mgr.quotationValue)}
                              </td>
                              <td className="py-2 px-2">{mgr.avgDiscountPercent}%</td>
                              {persona !== "SALES_EXECUTIVE" && (
                                <td className="py-2 px-2 text-right">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-6 px-2 text-[11px]"
                                    onClick={() => {
                                      setOwnerId(mgr.managerId);
                                      setScopeMode("SUBTREE");
                                    }}
                                  >
                                    Drill Team
                                  </Button>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </CardContent>
                  </Card>
                )}

              {/* Most Used Products & Recent Discount Pipeline */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-bold">
                      Most Used Products &amp; Win Rate
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    {data.tables.mostUsedProducts.length === 0 ? (
                      <p className="text-muted-foreground">No product usage data yet.</p>
                    ) : (
                      data.tables.mostUsedProducts.slice(0, 6).map((p) => (
                        <div
                          key={p.productId}
                          className="flex items-center justify-between p-2 rounded border border-border"
                        >
                          <div>
                            <div className="font-semibold">{p.name}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {p.sku} • {p.selectionCount} lines • Win Rate {p.conversionRate}%
                            </div>
                          </div>
                          <div className="text-right font-bold">
                            {formatVal(p.wonDealValue, p.currency)}
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-bold flex items-center gap-1.5">
                      <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                      Scoped Discount Approval Pipeline ({data.tables.pendingDiscountApprovals.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    {data.tables.pendingDiscountApprovals.length === 0 ? (
                      <p className="text-muted-foreground">
                        No discount approval requests in this period.
                      </p>
                    ) : (
                      data.tables.pendingDiscountApprovals.slice(0, 6).map((d) => (
                        <div
                          key={d.id}
                          className="flex items-center justify-between p-2 rounded border border-border"
                        >
                          <div>
                            <div className="font-semibold">
                              {d.requestNumber} — {d.productName}
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              {d.requestedDiscountPercent}% disc • {d.requestedBy} •{" "}
                              {formatEnumLabel(d.requiredTier)}
                            </div>
                          </div>
                          <Badge variant={d.status === "APPROVED" ? "success" : "warning"}>
                            {d.status}
                          </Badge>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
