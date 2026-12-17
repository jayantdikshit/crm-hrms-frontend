"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  BarChart3,
  Briefcase,
  CheckCircle2,
  Clock,
  DollarSign,
  Filter,
  Flame,
  GitBranch,
  Layers,
  RefreshCw,
  ShieldAlert,
  Target,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { useWorkspace } from "@/hooks/useWorkspace";
import { isCrmWorkspaceActive } from "@/lib/workspace/workspaceState";
import {
  getBranchesList,
  getDepartmentsList,
  getDesignationsList,
  getSalesDashboard,
  getSalesHierarchy,
  getTeamsList,
  setDashboardQuota,
} from "@/features/dashboard/dashboardService";
import { getDealAssignableOwners } from "@/features/crm/deals/dealsService";
import type {
  BranchItem,
  DepartmentItem,
  DesignationItem,
  SalesDashboardData,
  SalesDashboardPeriodPreset,
  TeamItem,
} from "@/features/dashboard/types";
import type { AssignableOwner } from "@/features/crm/companies/types";
import type { Employee, EmploymentStatus } from "@/features/hr/employees/types";
import { TransferEmployeeModal } from "@/features/hr/employees/components/TransferEmployeeModal";
import { ReassignDirectReportsModal } from "@/features/hr/employees/components/ReassignDirectReportsModal";
import { CrmStatusBadge } from "../components/CrmStatusBadges";
import {
  formatCurrencyAmount,
  formatEnumLabel,
  formatMultiCurrencyTotal,
} from "../utils/formatters";
import { SalesHierarchyTree } from "./SalesHierarchyTree";
import { SalesHierarchyDrilldownView } from "./SalesHierarchyDrilldownView";
import { RoleWiseSalesOverview } from "./RoleWiseSalesOverview";
import { QuotaTargetComparisonPanel } from "./QuotaTargetComparisonPanel";

const CURRENCIES = ["", "USD", "INR", "EUR", "GBP"] as const;
const QUOTA_MONTHS = [
  { value: "", label: "Annual Target (Full Year)" },
  { value: "1", label: "January" },
  { value: "2", label: "February" },
  { value: "3", label: "March" },
  { value: "4", label: "April" },
  { value: "5", label: "May" },
  { value: "6", label: "June" },
  { value: "7", label: "July" },
  { value: "8", label: "August" },
  { value: "9", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
] as const;

export function SalesDealsDashboard() {
  const { user: authUser, roleTitle } = useAuth();
  const {
    user,
    persona,
    canAccessSalesDealsAnalytics,
    isSuperAdmin,
    hasPermission,
    salesTargets,
    deals: dealPerms,
  } = usePermissions();
  const canTransferSalesHierarchy =
    isSuperAdmin || hasPermission("employees.transfer");
  const { effectiveWorkspace, canAccessCrmWorkspace } = useWorkspace();
  const crmWorkspaceActive = isCrmWorkspaceActive({
    isSuperAdmin,
    canAccessCrmWorkspace,
    effectiveWorkspace,
  });
  const canRenderDashboard =
    Boolean(user?.id) && crmWorkspaceActive && canAccessSalesDealsAnalytics;

  const [period, setPeriod] = useState<SalesDashboardPeriodPreset>("month");
  const [currency, setCurrency] = useState<string>("");
  const [ownerFilter, setOwnerFilter] = useState<string>("");
  const [scopeMode, setScopeMode] = useState<"SELF" | "SUBTREE">("SUBTREE");
  const [showTree, setShowTree] = useState<boolean>(false);
  const [data, setData] = useState<SalesDashboardData | null>(null);
  const [owners, setOwners] = useState<AssignableOwner[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = React.useRef(0);

  const [quotaModalOpen, setQuotaModalOpen] = useState(false);
  const [quotaUserId, setQuotaUserId] = useState("");
  const [quotaAmount, setQuotaAmount] = useState("100000");
  const [quotaCurrency, setQuotaCurrency] = useState("INR");
  const [quotaYear, setQuotaYear] = useState<number>(new Date().getUTCFullYear());
  const [quotaMonth, setQuotaMonth] = useState<string>("");
  const [quotaRefreshCounter, setQuotaRefreshCounter] = useState<number>(0);
  const [savingQuota, setSavingQuota] = useState(false);

  const [hierarchyTransferTarget, setHierarchyTransferTarget] =
    useState<Employee | null>(null);
  const [hierarchyReassignTarget, setHierarchyReassignTarget] =
    useState<Employee | null>(null);
  const [transferOrgMeta, setTransferOrgMeta] = useState<{
    departments: DepartmentItem[];
    designations: DesignationItem[];
    branches: BranchItem[];
    teams: TeamItem[];
    loaded: boolean;
  }>({
    departments: [],
    designations: [],
    branches: [],
    teams: [],
    loaded: false,
  });

  const scopedSalesEmployees = useMemo<Employee[]>(() => {
    return owners
      .filter((o): o is AssignableOwner & { employeeId: string } =>
        Boolean(o.employeeId),
      )
      .map((o) => {
        const parts = (o.name || o.email || "").trim().split(/\s+/);
        const firstName = o.firstName || parts[0] || o.email || "Sales";
        const lastName = o.lastName || parts.slice(1).join(" ") || "";
        return {
          id: o.employeeId,
          userId: o.userId || o.id || null,
          employeeCode: o.employeeCode || "",
          firstName,
          lastName,
          workEmail: o.email || "",
          dateOfJoining: "",
          departmentId: o.departmentId || "",
          designationId: o.designationId || "",
          branchId: o.branchId || "",
          teamId: o.teamId || null,
          reportingManagerId: o.reportingManagerEmployeeId || null,
          employmentType: "full_time",
          employmentStatus: (o.employmentStatus || "active") as EmploymentStatus,
          skills: [],
          certifications: [],
        };
      });
  }, [owners]);

  const managerSummaryMap = useMemo(() => {
    const map: Record<
      string,
      {
        id: string;
        employeeCode: string;
        firstName: string;
        lastName: string;
        employmentStatus?: EmploymentStatus;
      }
    > = {};
    for (const emp of scopedSalesEmployees) {
      map[emp.id] = {
        id: emp.id,
        employeeCode: emp.employeeCode,
        firstName: emp.firstName,
        lastName: emp.lastName,
        employmentStatus: emp.employmentStatus,
      };
    }
    return map;
  }, [scopedSalesEmployees]);

  const ensureTransferOrgMeta = useCallback(async () => {
    if (transferOrgMeta.loaded) return;
    const [departments, designations, branches, teams] = await Promise.all([
      hasPermission("departments.view")
        ? getDepartmentsList().catch(() => [] as DepartmentItem[])
        : Promise.resolve([] as DepartmentItem[]),
      hasPermission("designations.view")
        ? getDesignationsList().catch(() => [] as DesignationItem[])
        : Promise.resolve([] as DesignationItem[]),
      hasPermission("branches.view")
        ? getBranchesList().catch(() => [] as BranchItem[])
        : Promise.resolve([] as BranchItem[]),
      hasPermission("teams.view")
        ? getTeamsList().catch(() => [] as TeamItem[])
        : Promise.resolve([] as TeamItem[]),
    ]);
    setTransferOrgMeta({
      departments,
      designations,
      branches,
      teams,
      loaded: true,
    });
  }, [hasPermission, transferOrgMeta.loaded]);

  const ownerToEmployee = useCallback(
    (owner: AssignableOwner): Employee | null => {
      if (!owner.employeeId) return null;
      return (
        scopedSalesEmployees.find((e) => e.id === owner.employeeId) ?? null
      );
    },
    [scopedSalesEmployees],
  );

  const handleOpenHierarchyTransfer = useCallback(
    async (owner: AssignableOwner) => {
      const emp = ownerToEmployee(owner);
      if (!emp) {
        toast.error("No employee profile linked to this sales member.");
        return;
      }
      await ensureTransferOrgMeta();
      setHierarchyTransferTarget(emp);
    },
    [ensureTransferOrgMeta, ownerToEmployee],
  );

  const handleOpenHierarchyReassign = useCallback(
    (owner: AssignableOwner) => {
      const emp = ownerToEmployee(owner);
      if (!emp) return;
      setHierarchyReassignTarget(emp);
    },
    [ownerToEmployee],
  );

  const handleDrillDown = useCallback(
    (userId: string, mode: "SELF" | "SUBTREE") => {
      setOwnerFilter(userId);
      setScopeMode(mode);
    },
    [],
  );

  const loadDashboard = useCallback(async () => {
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
        getSalesDashboard({
          period,
          ...(currency ? { currency } : {}),
          ...(ownerFilter ? { ownerId: ownerFilter, scopeMode } : {}),
        }),
        persona !== "SALES_EXECUTIVE"
          ? getSalesHierarchy().catch(() => getDealAssignableOwners())
          : Promise.resolve<AssignableOwner[]>([]),
      ]);
      if (requestSeqRef.current !== reqId) return;

      if (dashRes.status === "fulfilled") {
        setData(dashRes.value);
      } else {
        setError(
          dashRes.reason instanceof Error
            ? dashRes.reason.message
            : "Unable to load sales dashboard analytics.",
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
  }, [canRenderDashboard, user?.id, period, currency, ownerFilter, scopeMode, persona]);

  useEffect(() => {
    setData(null);
    setOwners([]);
    setOwnerFilter("");
    setError(null);
  }, [user?.id, crmWorkspaceActive]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const roleHeaderMeta = useMemo(() => {
    if (!data) {
      return {
        title: "Sales & Opportunities Intelligence",
        subtitle: "Role-scoped pipeline velocity, forecasting, and action cockpit",
        badge: formatEnumLabel(persona),
      };
    }
    switch (data.roleView) {
      case "PERSONAL":
        return {
          title: "My Sales Deals & Pipeline",
          subtitle: "Personal opportunities, monthly quota progress, and daily action queue",
          badge: "Sales Executive • Personal View",
        };
      case "TEAM":
        return {
          title: "Team Pipeline & Execution Command",
          subtitle: "Direct reporting executives, quota attainment, approvals, and stalled deals",
          badge: "Sales Manager • Team View",
        };
      case "DEPARTMENT":
        return {
          title: "Sales Department Revenue & Manager Intelligence",
          subtitle: "Authorized reporting subtree: manager comparisons, forecast categories, loss analytics, and pipeline aging",
          badge: "Sales Head • Subtree View",
        };
      case "BUSINESS_HEAD":
        return {
          title: "Sales Organization Command Center",
          subtitle: "Complete Sales Head branches, reporting managers, pipeline velocity, and consolidated quota attainment",
          badge: "Business Head • Sales Organization View",
        };
      case "ORGANIZATION":
        return {
          title: "Organization-Wide Commercial Command Center",
          subtitle: "Global deal governance, cross-department hierarchy, multi-currency revenue, and approvals",
          badge: "Super Admin • Organization View",
        };
      default:
        return {
          title: "Restricted Commercial Summary",
          subtitle: "Financial figures are masked for your organizational role",
          badge: "Restricted Access",
        };
    }
  }, [data, persona]);

  const handleSaveQuota = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quotaUserId || !quotaAmount) return;
    setSavingQuota(true);
    try {
      await setDashboardQuota({
        userId: quotaUserId,
        year: quotaYear,
        ...(quotaMonth ? { month: Number(quotaMonth) } : {}),
        currency: quotaCurrency,
        quotaAmount: Number(quotaAmount),
      });
      toast.success(
        quotaMonth ? "Monthly sales quota saved" : "Annual sales quota saved",
      );
      setQuotaModalOpen(false);
      setQuotaRefreshCounter((c) => c + 1);
      await loadDashboard();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update quota");
    } finally {
      setSavingQuota(false);
    }
  };

  if (!canRenderDashboard) {
    return null;
  }

  const hidden = data?.financialDataHidden ?? false;
  const currencyBreakdown = data?.currencyBreakdown ?? [];
  const isMixedAll = !currency && currencyBreakdown.length > 1;
  const activeCurr =
    currency ||
    (data?.period.currency && data.period.currency !== "ALL"
      ? data.period.currency
      : currencyBreakdown.length === 1
        ? currencyBreakdown[0].currency
        : "");
  const formatMoney = (val?: number | null, curr?: string) =>
    hidden || val === null || val === undefined
      ? "Restricted"
      : formatMultiCurrencyTotal(val, curr !== undefined ? curr : activeCurr);

  return (
    <section className="space-y-5">
      {/* Header & Role Controls */}
      <Card className="border-border bg-card shadow-xs">
        <CardHeader className="pb-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-lg font-bold tracking-tight flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-primary" />
                  {roleHeaderMeta.title}
                </CardTitle>
                <Badge variant="outline" className="text-[11px] font-semibold">
                  {roleHeaderMeta.badge}
                </Badge>
                {hidden && (
                  <Badge variant="warning" className="text-[11px]">
                    Financial Fields Masked
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">{roleHeaderMeta.subtitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="w-32">
                <Select
                  value={period}
                  onChange={(e) => setPeriod(e.target.value as SalesDashboardPeriodPreset)}
                  aria-label="Period Filter"
                >
                  <option value="today">Today</option>
                  <option value="week">Last 7 Days</option>
                  <option value="month">This Month</option>
                  <option value="quarter">This Quarter</option>
                  <option value="year">This Year</option>
                </Select>
              </div>
              <div className="w-28">
                <Select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  aria-label="Currency Filter"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c || "ALL"} value={c}>
                      {c || "All Currencies"}
                    </option>
                  ))}
                </Select>
              </div>
              {owners.length > 0 && (
                <div className="w-44">
                  <Select
                    value={ownerFilter}
                    onChange={(e) => setOwnerFilter(e.target.value)}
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
              {owners.length > 0 && persona !== "SALES_EXECUTIVE" && (
                <Button
                  size="sm"
                  variant={showTree ? "default" : "outline"}
                  onClick={() => setShowTree((prev) => !prev)}
                >
                  <GitBranch className="h-3.5 w-3.5 mr-1.5" /> Hierarchy
                </Button>
              )}
              {salesTargets.canManage && owners.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setQuotaUserId(owners[0]?.userId || owners[0]?.id || "");
                    setQuotaModalOpen(true);
                  }}
                >
                  <Target className="h-3.5 w-3.5 mr-1.5" /> Set Quota
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => void loadDashboard()}
                disabled={loading}
              >
                <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
                Sync
              </Button>
              {dealPerms.canView && (
                <Link href="/crm/deals">
                  <Button size="sm" className="gap-1">
                    Open Deals <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </CardHeader>
      </Card>

      {error && data && (
        <Card className="p-3 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-3 text-xs">
          <span className="text-destructive">{error}</span>
          <Button size="sm" variant="outline" onClick={() => void loadDashboard()}>
            Retry
          </Button>
        </Card>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((idx) => (
            <Card key={idx} className="p-5 animate-pulse">
              <div className="h-4 w-28 bg-muted rounded mb-3" />
              <div className="h-7 w-24 bg-muted rounded" />
            </Card>
          ))}
        </div>
      ) : error && !data ? (
        <Card className="p-5 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-4 text-xs">
          <span className="text-destructive font-medium">{error}</span>
          <Button size="sm" variant="outline" onClick={() => void loadDashboard()}>
            Retry
          </Button>
        </Card>
      ) : !data ? (
        <Card className="p-6 text-center text-xs text-muted-foreground">
          No sales dashboard analytics available for this period.
        </Card>
      ) : (
        <>
          {/* Org-wide Governance Strip for Super Admin */}
          {data.orgOverview && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <Card className="p-3.5">
                <div className="text-[11px] text-muted-foreground uppercase font-semibold">
                  Sales Heads
                </div>
                <div className="text-xl font-bold mt-1">
                  {data.orgOverview.activeSalesHeadsCount}
                </div>
              </Card>
              <Card className="p-3.5">
                <div className="text-[11px] text-muted-foreground uppercase font-semibold">
                  Sales Managers
                </div>
                <div className="text-xl font-bold mt-1">
                  {data.orgOverview.activeSalesManagersCount}
                </div>
              </Card>
              <Card className="p-3.5">
                <div className="text-[11px] text-muted-foreground uppercase font-semibold">
                  Sales Executives
                </div>
                <div className="text-xl font-bold mt-1">
                  {data.orgOverview.activeSalesExecutivesCount}
                </div>
              </Card>
              <Card className="p-3.5">
                <div className="text-[11px] text-muted-foreground uppercase font-semibold">
                  Unassigned Deals
                </div>
                <div className="text-xl font-bold text-amber-600 mt-1">
                  {data.orgOverview.unassignedDealsCount}
                </div>
              </Card>
              <Card className="p-3.5">
                <div className="text-[11px] text-muted-foreground uppercase font-semibold">
                  Quota Coverage
                </div>
                <div className="text-xl font-bold text-primary mt-1">
                  {data.orgOverview.quotaConfiguredUsersCount} Reps
                </div>
              </Card>
            </div>
          )}

          {/* Non-Impersonation Management Drill-Down Context */}
          {data.drillDownContext && (
            <SalesHierarchyDrilldownView
              actorEmail={authUser?.email}
              actorRoleTitle={roleTitle}
              drillDownContext={data.drillDownContext}
              scopeMode={scopeMode}
              onChangeScopeMode={setScopeMode}
              onSelectAncestor={(uid) => handleDrillDown(uid, "SUBTREE")}
              onReset={() => {
                setOwnerFilter("");
                setScopeMode("SUBTREE");
              }}
            />
          )}

          {/* Expandable Authorized Sales Reporting Tree */}
          {showTree && owners.length > 0 && (
            <SalesHierarchyTree
              owners={owners}
              selectedUserId={ownerFilter}
              scopeMode={scopeMode}
              onSelectUser={handleDrillDown}
              canTransfer={canTransferSalesHierarchy}
              onTransferUser={(owner) => void handleOpenHierarchyTransfer(owner)}
              onReassignReportsUser={handleOpenHierarchyReassign}
            />
          )}

          {isMixedAll && !hidden && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-50/60 dark:bg-amber-950/20 px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-amber-900 dark:text-amber-200">
                Mixed currencies detected ({currencyBreakdown.map((c) => c.currency).join(", ")}). Headline KPIs reflect{" "}
                <strong>{activeCurr || "Mixed Currencies"}</strong>; multi-currency totals are broken out per currency below.
              </span>
              <span className="text-[11px] text-amber-800 dark:text-amber-300 font-semibold">
                {currencyBreakdown
                  .map((cb) => `${cb.currency}: ${formatCurrencyAmount(cb.openAmount, cb.currency)} open`)
                  .join(" • ")}
              </span>
            </div>
          )}

          {/* Role-Specific Commercial Command Strip & Sales Head Comparisons */}
          <RoleWiseSalesOverview
            persona={persona}
            data={data}
            formatMoney={formatMoney}
            onDrillDown={handleDrillDown}
            activeCurrency={activeCurr || undefined}
            isMixedCurrency={isMixedAll}
          />

          {/* Core Sales KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-4 border-border">
              <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground uppercase">
                <span>Open Pipeline</span>
                <Briefcase className="h-4 w-4 text-primary" />
              </div>
              <div className="text-2xl font-black mt-2">
                {formatMoney(data.kpis.totalPipelineValue)}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                Weighted: <strong className="text-foreground">{formatMoney(data.kpis.weightedPipelineValue)}</strong> • {data.kpis.openDeals} open
              </div>
            </Card>

            <Card className="p-4 border-border">
              <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground uppercase">
                <span>Closed Won Revenue</span>
                <DollarSign className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-black text-emerald-600 mt-2">
                {formatMoney(data.kpis.closedWonRevenue)}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {data.kpis.wonDeals} won ({data.kpis.periodWonDeals} in period) • Win Rate {data.kpis.winRate}%
              </div>
            </Card>

            <Card className="p-4 border-border">
              <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground uppercase">
                <span>Quota Attainment</span>
                <Target className="h-4 w-4 text-indigo-600" />
              </div>
              <div className="text-2xl font-black mt-2">
                {data.kpis.quotaAttainmentPercent !== null
                  ? `${data.kpis.quotaAttainmentPercent}%`
                  : "No Quota"}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                Target: {formatMoney(data.kpis.quotaTarget)} • Avg Cycle {data.kpis.avgSalesCycleDays}d
              </div>
            </Card>

            <Card className="p-4 border-border">
              <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground uppercase">
                <span>Pipeline Risk &amp; Action</span>
                <AlertTriangle className="h-4 w-4 text-rose-600" />
              </div>
              <div className="text-2xl font-black text-rose-600 mt-2">
                {data.kpis.highRiskDealsCount} At Risk
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {data.kpis.overdueDealsCount} overdue • {data.kpis.pendingApprovalsCount} pending approval • {data.kpis.closingThisWeekCount} closing 7d
              </div>
            </Card>
          </div>

          {/* 7-Stage Pipeline + Forecast Categories */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <Card className="lg:col-span-2">
              <CardHeader className="pb-3 border-b border-border/50">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Filter className="h-4 w-4 text-primary" />
                  7-Stage Sales Pipeline &amp; Weighted Contribution
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4 space-y-3">
                {(() => {
                  const maxCount = Math.max(
                    1,
                    ...data.pipelineStages.map((s) => s.count),
                  );
                  return data.pipelineStages.map((s) => (
                    <div key={s.stage} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground">
                          {s.order}. {s.label} ({s.avgProbability}%)
                        </span>
                        <span className="text-muted-foreground">
                          <strong className="text-foreground">{s.count}</strong> deals • {formatMoney(s.amount)}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${s.stage === "CLOSED_WON"
                            ? "bg-emerald-500"
                            : s.stage === "CLOSED_LOST"
                              ? "bg-rose-500"
                              : "bg-primary"
                            }`}
                          style={{ width: `${Math.max((s.count / maxCount) * 100, s.count > 0 ? 5 : 0)}%` }}
                        />
                      </div>
                    </div>
                  ));
                })()}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3 border-b border-border/50">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Layers className="h-4 w-4 text-primary" />
                  Forecast &amp; Currency Breakdown
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4 space-y-4">
                <div className="space-y-2">
                  {data.forecastCategories.map((fc) => (
                    <div
                      key={fc.category}
                      className="flex items-center justify-between text-xs p-2 rounded-lg border border-border/60 bg-muted/20"
                    >
                      <div>
                        <div className="font-semibold">{formatEnumLabel(fc.category)}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {fc.count} deals
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold">{formatMoney(fc.amount)}</div>
                        <div className="text-[11px] text-muted-foreground">
                          Wtd: {formatMoney(fc.weightedAmount)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {data.currencyBreakdown.length > 0 && (
                  <div className="pt-2 border-t border-border/50 space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase text-muted-foreground">
                      Multi-Currency Split
                    </div>
                    {data.currencyBreakdown.map((cb) => (
                      <div key={cb.currency} className="flex justify-between text-xs">
                        <span className="font-medium">
                          {cb.currency} ({cb.openCount} open / {cb.wonCount} won)
                        </span>
                        <span className="font-semibold">
                          {formatMoney(cb.openAmount, cb.currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Manager Comparison (Sales Head & Super Admin) */}
          {data.managerComparison && data.managerComparison.length > 0 && (
            <Card>
              <CardHeader className="pb-3 border-b border-border/50">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Award className="h-4 w-4 text-primary" />
                  Sales Manager Team Comparison
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-[11px] uppercase text-muted-foreground border-b border-border">
                    <tr>
                      <th className="py-2 px-3">Manager</th>
                      <th className="py-2 px-3">Team</th>
                      <th className="py-2 px-3">Open</th>
                      <th className="py-2 px-3">Won</th>
                      <th className="py-2 px-3">Win Rate</th>
                      <th className="py-2 px-3">Open Pipeline</th>
                      <th className="py-2 px-3">Closed Won</th>
                      <th className="py-2 px-3">Quota Attainment</th>
                      <th className="py-2 px-3">Overdue</th>
                      {persona !== "SALES_EXECUTIVE" && (
                        <th className="py-2 px-3 text-right">Inspect</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.managerComparison.map((mgr) => (
                      <tr key={mgr.managerId} className="hover:bg-muted/20">
                        <td className="py-2.5 px-3 font-semibold">{mgr.managerName}</td>
                        <td className="py-2.5 px-3">{mgr.teamSize}</td>
                        <td className="py-2.5 px-3">{mgr.openDeals}</td>
                        <td className="py-2.5 px-3 font-semibold text-emerald-600">{mgr.wonDeals}</td>
                        <td className="py-2.5 px-3">{mgr.winRate}%</td>
                        <td className="py-2.5 px-3">{formatMoney(mgr.openPipelineValue)}</td>
                        <td className="py-2.5 px-3 font-semibold">{formatMoney(mgr.closedWonRevenue)}</td>
                        <td className="py-2.5 px-3">
                          {mgr.quotaAttainmentPercent !== null ? `${mgr.quotaAttainmentPercent}%` : "—"}
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge variant={mgr.overdueDealsCount > 0 ? "destructive" : "secondary"}>
                            {mgr.overdueDealsCount}
                          </Badge>
                        </td>
                        {persona !== "SALES_EXECUTIVE" && (
                          <td className="py-2.5 px-3 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => handleDrillDown(mgr.managerId, "SUBTREE")}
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

          {/* Team Executive Leaderboard & Comparison (Manager / Head / Super Admin) */}
          {data.teamPerformance && data.teamPerformance.length > 0 && (
            <Card>
              <CardHeader className="pb-3 border-b border-border/50">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-amber-500" />
                  Executive Pipeline &amp; Quota Leaderboard
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-[11px] uppercase text-muted-foreground border-b border-border">
                    <tr>
                      <th className="py-2 px-3">Representative</th>
                      <th className="py-2 px-3">Open Deals</th>
                      <th className="py-2 px-3">Won</th>
                      <th className="py-2 px-3">Win Rate</th>
                      <th className="py-2 px-3">Pipeline</th>
                      <th className="py-2 px-3">Won Revenue</th>
                      <th className="py-2 px-3">Quota</th>
                      <th className="py-2 px-3">Activities</th>
                      <th className="py-2 px-3">Risk</th>
                      {persona !== "SALES_EXECUTIVE" && (
                        <th className="py-2 px-3 text-right">Inspect</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.teamPerformance.map((rep) => (
                      <tr key={rep.userId} className="hover:bg-muted/20">
                        <td className="py-2.5 px-3">
                          <div className="font-semibold">{rep.name}</div>
                          <div className="text-[10px] text-muted-foreground">{rep.email}</div>
                        </td>
                        <td className="py-2.5 px-3">{rep.openDeals}</td>
                        <td className="py-2.5 px-3 font-semibold text-emerald-600">{rep.wonDeals}</td>
                        <td className="py-2.5 px-3">{rep.winRate}%</td>
                        <td className="py-2.5 px-3">{formatMoney(rep.openPipelineValue)}</td>
                        <td className="py-2.5 px-3 font-semibold">{formatMoney(rep.closedWonRevenue)}</td>
                        <td className="py-2.5 px-3">
                          {rep.quotaAttainmentPercent !== null
                            ? `${rep.quotaAttainmentPercent}%`
                            : "Not set"}
                        </td>
                        <td className="py-2.5 px-3">{rep.activitiesCount}</td>
                        <td className="py-2.5 px-3">
                          <Badge variant={rep.highRiskDealsCount > 0 ? "warning" : "secondary"}>
                            {rep.highRiskDealsCount}
                          </Badge>
                        </td>
                        {persona !== "SALES_EXECUTIVE" && (
                          <td className="py-2.5 px-3 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => handleDrillDown(rep.userId, "SELF")}
                            >
                              View Rep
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

          {/* Monthly Trend, Aging & Loss Intelligence */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <Card>
              <CardHeader className="pb-3 border-b border-border/50">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-primary" />
                  6-Month Deal Velocity
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4 space-y-2.5">
                {data.monthlyTrends.map((m) => (
                  <div
                    key={m.month}
                    className="flex items-center justify-between text-xs border-b border-border/40 pb-1.5 last:border-0"
                  >
                    <span className="font-medium">{m.month}</span>
                    <span className="text-muted-foreground">
                      {m.dealsCreated} created / <strong className="text-emerald-600">{m.dealsWon}</strong> won
                    </span>
                    <span className="font-semibold">{formatMoney(m.revenueWon)}</span>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3 border-b border-border/50">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Clock className="h-4 w-4 text-amber-500" />
                  Pipeline Aging (Avg Open {data.agingAnalysis.avgOpenAgeDays}d)
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4 space-y-2.5">
                {data.agingAnalysis.buckets.map((b) => (
                  <div
                    key={b.label}
                    className="flex items-center justify-between text-xs p-2 rounded border border-border/60"
                  >
                    <span className="font-semibold">{b.label}</span>
                    <span>{b.count} open deals</span>
                    <span className="font-medium">{formatMoney(b.amount)}</span>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3 border-b border-border/50">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-rose-500" />
                  Loss Reasons &amp; Competitors
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4 space-y-3 text-xs">
                {data.lossAnalysis.byReason.length === 0 &&
                  data.lossAnalysis.byCompetitor.length === 0 ? (
                  <p className="text-muted-foreground text-center py-6">
                    No closed-lost deals recorded in scope.
                  </p>
                ) : (
                  <>
                    {data.lossAnalysis.byReason.slice(0, 4).map((r) => (
                      <div key={r.reason} className="flex justify-between">
                        <span>{formatEnumLabel(r.reason)}</span>
                        <span className="font-semibold">
                          {r.count} ({formatMoney(r.lostValue)})
                        </span>
                      </div>
                    ))}
                    {data.lossAnalysis.byCompetitor.length > 0 && (
                      <div className="pt-2 border-t border-border/50 space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase text-muted-foreground">
                          Top Competitors
                        </div>
                        {data.lossAnalysis.byCompetitor.slice(0, 4).map((c) => (
                          <div key={c.competitor} className="flex justify-between">
                            <span>{c.competitor}</span>
                            <span className="font-semibold text-rose-600">{c.count} losses</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          {/* At-Risk Deals & Action Center */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card>
              <CardHeader className="pb-3 border-b border-border/50">
                <CardTitle className="text-sm font-bold flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Flame className="h-4 w-4 text-rose-500" />
                    At-Risk Open Deals ({data.atRiskDeals.length})
                  </span>
                  <Link href="/crm/deals" className="text-xs text-primary hover:underline">
                    View All
                  </Link>
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-3 space-y-2.5 max-h-96 overflow-y-auto">
                {data.atRiskDeals.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6">
                    No at-risk deals detected in your scope.
                  </p>
                ) : (
                  data.atRiskDeals.map((deal) => (
                    <Link
                      key={deal.dealId}
                      href={`/crm/deals/${deal.dealId}`}
                      className="block p-3 rounded-lg border border-border/80 hover:border-primary/40 transition-colors text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground truncate">
                          {deal.title}
                        </span>
                        <Badge
                          variant={deal.riskLevel === "HIGH" ? "destructive" : "warning"}
                        >
                          {deal.riskLevel}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span>
                          {formatEnumLabel(deal.stage)} • {deal.ownerName}
                        </span>
                        <span className="font-semibold text-foreground">
                          {formatMoney(deal.amount, deal.currency)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {deal.riskReasons.map((reason) => (
                          <Badge key={reason} variant="outline" className="text-[10px]">
                            {reason}
                          </Badge>
                        ))}
                      </div>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3 border-b border-border/50">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  Sales Action Center &amp; Pending Quotes
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-3 space-y-4 max-h-96 overflow-y-auto text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <div className="p-2.5 rounded-lg border border-border/60 bg-muted/20">
                    <div className="text-muted-foreground">Closing Soon (7d)</div>
                    <div className="text-lg font-bold">{data.actionCenter.dealsClosingSoon.length}</div>
                  </div>
                  <div className="p-2.5 rounded-lg border border-border/60 bg-muted/20">
                    <div className="text-muted-foreground">Overdue Deals</div>
                    <div className="text-lg font-bold text-rose-600">{data.actionCenter.overdueDeals.length}</div>
                  </div>
                  <div className="p-2.5 rounded-lg border border-border/60 bg-muted/20">
                    <div className="text-muted-foreground">No Next Step</div>
                    <div className="text-lg font-bold text-amber-600">{data.actionCenter.dealsMissingNextStep.length}</div>
                  </div>
                </div>

                {data.actionCenter.pendingApprovals.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="font-semibold text-amber-600 uppercase text-[11px]">
                      Deals Pending Approval ({data.actionCenter.pendingApprovals.length})
                    </div>
                    {data.actionCenter.pendingApprovals.map((d) => (
                      <Link
                        key={d.dealId}
                        href={`/crm/deals/${d.dealId}`}
                        className="flex items-center justify-between p-2 rounded border border-amber-400/40 bg-amber-50/40 dark:bg-amber-950/20 hover:bg-amber-50"
                      >
                        <span className="font-medium truncate">{d.title}</span>
                        <span className="font-semibold">{formatMoney(d.amount, d.currency)}</span>
                      </Link>
                    ))}
                  </div>
                )}

                {data.actionCenter.pendingQuotations.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="font-semibold uppercase text-[11px] text-muted-foreground">
                      Open Deal Quotations ({data.actionCenter.pendingQuotations.length})
                    </div>
                    {data.actionCenter.pendingQuotations.slice(0, 5).map((q) => (
                      <div
                        key={q.id}
                        className="flex items-center justify-between p-2 rounded border border-border/60"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold">{q.quoteNumber}</span>
                          <span className="text-muted-foreground ml-1.5 truncate">
                            {q.title || ""}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span>{formatMoney(q.grandTotal, q.currency)}</span>
                          <CrmStatusBadge status={q.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <QuotaTargetComparisonPanel
            defaultCurrency={currency || "INR"}
            owners={owners}
            canManageTargets={salesTargets.canManage && owners.length > 0}
            onAssignQuotaClick={() => {
              setQuotaUserId(owners[0]?.userId || owners[0]?.id || "");
              setQuotaModalOpen(true);
            }}
            refreshSignal={quotaRefreshCounter}
          />
        </>
      )}

      {/* Set Sales Quota Modal */}
      <Modal
        isOpen={quotaModalOpen}
        onClose={() => setQuotaModalOpen(false)}
        title="Assign Sales Quota (Annual or Monthly)"
        description="Configure separate annual or monthly revenue targets for an executive, manager, or head within your authorized scope."
      >
        <form onSubmit={handleSaveQuota} className="space-y-4">
          <Select
            label="Representative"
            required
            value={quotaUserId}
            onChange={(e) => setQuotaUserId(e.target.value)}
          >
            <option value="">Select sales user...</option>
            {owners.map((o) => {
              const val = o.userId || o.id || "";
              return (
                <option key={val} value={val}>
                  {o.name || o.email} ({o.email})
                </option>
              );
            })}
          </Select>

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Target Period Type"
              value={quotaMonth}
              onChange={(e) => setQuotaMonth(e.target.value)}
            >
              {QUOTA_MONTHS.map((m) => (
                <option key={m.value || "ANNUAL"} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
            <Select
              label="Target Year"
              value={String(quotaYear)}
              onChange={(e) => setQuotaYear(Number(e.target.value))}
            >
              {[quotaYear - 1, quotaYear, quotaYear + 1].map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Quota Amount"
              type="number"
              min={0}
              required
              value={quotaAmount}
              onChange={(e) => setQuotaAmount(e.target.value)}
            />
            <Select
              label="Currency"
              value={quotaCurrency}
              onChange={(e) => setQuotaCurrency(e.target.value)}
            >
              <option value="USD">USD</option>
              <option value="INR">INR</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
            </Select>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setQuotaModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={savingQuota}>
              {savingQuota ? "Saving..." : "Save Quota"}
            </Button>
          </div>
        </form>
      </Modal>

      <TransferEmployeeModal
        isOpen={Boolean(hierarchyTransferTarget)}
        onClose={() => setHierarchyTransferTarget(null)}
        employee={hierarchyTransferTarget}
        departments={transferOrgMeta.departments}
        designations={transferOrgMeta.designations}
        branches={transferOrgMeta.branches}
        teams={transferOrgMeta.teams}
        deptMap={Object.fromEntries(
          transferOrgMeta.departments.map((d) => [d.id, d.name]),
        )}
        desigMap={Object.fromEntries(
          transferOrgMeta.designations.map((d) => [d.id, d.name]),
        )}
        branchMap={Object.fromEntries(
          transferOrgMeta.branches.map((b) => [b.id, b.name]),
        )}
        crmHierarchyOnly
        managerSummaryMap={managerSummaryMap}
        onTransferred={() => {
          void loadDashboard();
        }}
        onOpenReassignReports={(emp) => {
          setHierarchyTransferTarget(null);
          setHierarchyReassignTarget(emp);
        }}
      />

      <ReassignDirectReportsModal
        isOpen={Boolean(hierarchyReassignTarget)}
        onClose={() => setHierarchyReassignTarget(null)}
        managerEmployee={hierarchyReassignTarget}
        crmHierarchyOnly
        scopedDirectReports={scopedSalesEmployees}
        onReassigned={() => {
          void loadDashboard();
        }}
      />
    </section>
  );
}
