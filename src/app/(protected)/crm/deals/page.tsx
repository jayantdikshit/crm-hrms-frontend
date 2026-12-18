"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCrmSearchParamsSync } from "@/features/crm/hooks/useCrmUrlSync";
import {
  ORG_SEARCH_DEBOUNCE_MS,
  normalizeSearchTerm,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import {
  Plus,
  RefreshCw,
  Kanban,
  List,
  BarChart3,
  Download,
  Search,
  Pencil,
  Trash2,
  UserPlus,
  CheckCircle2,
  XCircle,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
  ExternalLink,
  Calendar,
} from "lucide-react";
import { toast } from "sonner";
import { usePermissions } from "@/hooks/usePermissions";
import { useWorkspace } from "@/hooks/useWorkspace";
import { canApproveDealRecord } from "@/lib/permissions/permissions";
import { isCrmWorkspaceActive } from "@/lib/workspace/workspaceState";
import { crmKeys } from "@/features/crm/crmQueryKeys";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import {
  assignDealOwner,
  deleteDeal,
  exportDealsCsv,
  getDealAssignableOwners,
  getDealForecast,
  getDealsPaginated,
  updateDealStage,
} from "@/features/crm/deals/dealsService";
import {
  DEAL_STAGES_META,
  type Deal,
  type DealApprovalStatus,
  type DealPriority,
  type DealStage,
  type DealStatus,
  type ForecastCategory,
} from "@/features/crm/deals/types";
import { DealFormModal } from "@/features/crm/deals/DealFormModal";
import {
  ApproveDealModal,
  BulkAssignDealsModal,
  CloseDealModal,
  ReopenDealModal,
} from "@/features/crm/deals/DealActionModals";
import { AssignOwnerModal } from "@/features/crm/components/CrmActionModals";
import { CrmStatusBadge } from "@/features/crm/components/CrmStatusBadges";
import { formatCurrencyAmount, formatEnumLabel } from "@/features/crm/utils/formatters";

type ViewMode = "KANBAN" | "LIST" | "FORECAST";

function DealsPageContent() {
  const urlSearchParams = useSearchParams();
  const queryClient = useQueryClient();
  const {
    user,
    crmScopeKey,
    deals: dealPerms,
    isSuperAdmin,
  } = usePermissions();
  const { effectiveWorkspace, canAccessCrmWorkspace, isResolvingWorkspace } =
    useWorkspace();
  const crmWorkspaceActive = isCrmWorkspaceActive({
    isSuperAdmin,
    canAccessCrmWorkspace,
    effectiveWorkspace,
  });
  const canQueryDeals = crmWorkspaceActive && dealPerms.canView;
  const userRoleKeys = React.useMemo(
    () =>
      (user?.roles ?? [])
        .map((role) => role?.key?.toLowerCase?.() ?? "")
        .filter(Boolean),
    [user?.roles],
  );

  const [viewMode, setViewMode] = React.useState<ViewMode>(
    () => (urlSearchParams.get("view") as ViewMode) || "KANBAN",
  );
  const [search, setSearch] = React.useState(
    () => urlSearchParams.get("search") ?? "",
  );
  const [stageFilter, setStageFilter] = React.useState<DealStage | "">(
    () => (urlSearchParams.get("stage") as DealStage) ?? "",
  );
  const [statusFilter, setStatusFilter] = React.useState<DealStatus | "">(
    () => (urlSearchParams.get("status") as DealStatus) ?? "",
  );
  const [priorityFilter, setPriorityFilter] = React.useState<DealPriority | "">(
    () => (urlSearchParams.get("priority") as DealPriority) ?? "",
  );
  const [forecastFilter, setForecastFilter] = React.useState<ForecastCategory | "">(
    () => (urlSearchParams.get("forecast") as ForecastCategory) ?? "",
  );
  const [approvalFilter, setApprovalFilter] = React.useState<DealApprovalStatus | "">(
    () => (urlSearchParams.get("approval") as DealApprovalStatus) ?? "",
  );
  const [ownerFilter, setOwnerFilter] = React.useState(
    () => urlSearchParams.get("owner") ?? "",
  );
  const [overdueOnly, setOverdueOnly] = React.useState(
    () => urlSearchParams.get("overdue") === "true",
  );
  const [strategicOnly, setStrategicOnly] = React.useState(
    () => urlSearchParams.get("strategic") === "true",
  );
  const [page, setPage] = React.useState(
    () => Math.max(1, Number(urlSearchParams.get("page")) || 1),
  );
  const [debouncedSearch] = useDebouncedValue(search, ORG_SEARCH_DEBOUNCE_MS, {
    normalize: normalizeSearchTerm,
    onSettledChange: () => setPage(1),
  });

  useCrmSearchParamsSync({
    view: viewMode !== "KANBAN" ? viewMode : undefined,
    search: debouncedSearch || undefined,
    stage: stageFilter || undefined,
    status: statusFilter || undefined,
    priority: priorityFilter || undefined,
    forecast: forecastFilter || undefined,
    approval: approvalFilter || undefined,
    owner: ownerFilter || undefined,
    overdue: overdueOnly || undefined,
    strategic: strategicOnly || undefined,
    page: page > 1 ? page : undefined,
  });

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingDeal, setEditingDeal] = React.useState<Deal | null>(null);
  const [assignDealTarget, setAssignDealTarget] = React.useState<Deal | null>(null);
  const [closeTarget, setCloseTarget] = React.useState<{
    deal: Deal;
    outcome: "CLOSED_WON" | "CLOSED_LOST";
  } | null>(null);
  const [reopenTarget, setReopenTarget] = React.useState<Deal | null>(null);
  const [approveTarget, setApproveTarget] = React.useState<Deal | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Deal | null>(null);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [bulkAssignOpen, setBulkAssignOpen] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const queryParams = React.useMemo(
    () => ({
      page: viewMode === "LIST" ? page : 1,
      limit: viewMode === "LIST" ? 20 : 100,
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      ...(stageFilter ? { stage: stageFilter } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(priorityFilter ? { priority: priorityFilter } : {}),
      ...(forecastFilter ? { forecastCategory: forecastFilter } : {}),
      ...(approvalFilter ? { approvalStatus: approvalFilter } : {}),
      ...(ownerFilter ? { ownerId: ownerFilter } : {}),
      ...(overdueOnly ? { overdueOnly: true } : {}),
      ...(strategicOnly ? { strategicAccount: true } : {}),
    }),
    [
      viewMode,
      page,
      debouncedSearch,
      stageFilter,
      statusFilter,
      priorityFilter,
      forecastFilter,
      approvalFilter,
      ownerFilter,
      overdueOnly,
      strategicOnly,
    ]
  );

  const {
    data: dealsResult,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: crmKeys.deals(user?.id, crmScopeKey, queryParams),
    queryFn: () => getDealsPaginated(queryParams),
    enabled: canQueryDeals,
  });

  const {
    data: forecastData,
    isError: isForecastError,
    error: forecastError,
    refetch: refetchForecast,
  } = useQuery({
    queryKey: crmKeys.dealsForecast(user?.id, crmScopeKey),
    queryFn: () => getDealForecast(),
    enabled: canQueryDeals && viewMode === "FORECAST",
  });

  const { data: owners = [] } = useQuery({
    queryKey: crmKeys.dealsOwners(user?.id, crmScopeKey),
    queryFn: () => getDealAssignableOwners(),
    enabled: canQueryDeals,
  });

  const deals = React.useMemo(() => dealsResult?.data ?? [], [dealsResult?.data]);
  const meta = dealsResult?.meta;

  const refreshAll = React.useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["deals"] });
    await queryClient.invalidateQueries({ queryKey: ["deals-forecast"] });
  }, [queryClient]);

  const ownerMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const o of owners) {
      const id = o.userId || o.id;
      if (id) map.set(id, o.name || o.email);
    }
    return map;
  }, [owners]);

  const metrics = React.useMemo(() => {
    const pipelineByCurrency: Record<string, number> = {};
    const weightedByCurrency: Record<string, number> = {};
    const wonByCurrency: Record<string, number> = {};
    let openCnt = 0;
    let riskCnt = 0;
    let pendingCnt = 0;
    for (const d of deals) {
      const curr = (d.currency || "USD").toUpperCase();
      if (d.status === "OPEN") {
        openCnt++;
        pipelineByCurrency[curr] =
          (pipelineByCurrency[curr] ?? 0) + (Number(d.amount) || 0);
        const w =
          d.weightedAmount !== undefined && d.weightedAmount !== null
            ? Number(d.weightedAmount)
            : ((Number(d.amount) || 0) * (d.probability || 0)) / 100;
        weightedByCurrency[curr] = (weightedByCurrency[curr] ?? 0) + w;
        if (d.riskLevel === "HIGH") riskCnt++;
        if (d.approvalStatus === "PENDING_APPROVAL") pendingCnt++;
      } else if (d.status === "WON") {
        wonByCurrency[curr] =
          (wonByCurrency[curr] ?? 0) + (Number(d.amount) || 0);
      }
    }
    return {
      pipelineByCurrency,
      weightedByCurrency,
      wonByCurrency,
      openCnt,
      riskCnt,
      pendingCnt,
    };
  }, [deals]);

  const formatCurrencySummary = React.useCallback(
    (byCurrency: Record<string, number>, fallbackCurrency = "USD") => {
      const entries = Object.entries(byCurrency).filter(([, v]) => v !== 0);
      if (entries.length === 0) return formatCurrencyAmount(0, fallbackCurrency);
      return entries
        .map(([curr, amt]) => formatCurrencyAmount(amt, curr))
        .join(" + ");
    },
    [],
  );

  const handleStageSelect = async (deal: Deal, targetStage: DealStage) => {
    const id = deal.id || deal._id || "";
    if (!id || deal.stage === targetStage) return;

    // Terminal transitions MUST go through /close workflow cleanly
    if (targetStage === "CLOSED_WON" || targetStage === "CLOSED_LOST") {
      setCloseTarget({ deal, outcome: targetStage });
      return;
    }

    // Reopening from terminal stage MUST go through /reopen workflow cleanly
    if (deal.status === "WON" || deal.status === "LOST") {
      setReopenTarget(deal);
      return;
    }

    try {
      await updateDealStage(id, targetStage);
      toast.success(`Stage moved to ${formatEnumLabel(targetStage)}`);
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update stage");
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      await exportDealsCsv(queryParams);
      toast.success("Deals exported to CSV");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "CSV export failed");
    } finally {
      setExporting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteDeal(deleteTarget.id || deleteTarget._id || "");
      toast.success("Deal soft-deleted");
      setDeleteTarget(null);
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  if (!crmWorkspaceActive && (isResolvingWorkspace || canAccessCrmWorkspace)) {
    return (
      <Card className="p-6 text-xs text-muted-foreground">
        Preparing CRM Deals workspace…
      </Card>
    );
  }

  if (!crmWorkspaceActive || !dealPerms.canView) {
    return (
      <Card className="p-6">
        <h2 className="text-base font-bold">Access Denied</h2>
        <p className="text-xs text-muted-foreground mt-1">
          You require active CRM workspace access and (<code>deals.view</code>) permission to view the commercial Deals pipeline.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Deals &amp; Opportunities Pipeline
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {deals.length} scoped deal(s) loaded • Open Pipeline:{" "}
            <strong className="text-foreground">
              {formatCurrencySummary(metrics.pipelineByCurrency)}
            </strong>{" "}
            • Weighted:{" "}
            <strong className="text-primary">
              {formatCurrencySummary(metrics.weightedByCurrency)}
            </strong>{" "}
            • Won:{" "}
            <strong className="text-emerald-600">
              {formatCurrencySummary(metrics.wonByCurrency)}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border p-0.5 bg-muted/40">
            <Button
              size="sm"
              variant={viewMode === "KANBAN" ? "default" : "ghost"}
              onClick={() => setViewMode("KANBAN")}
              className="h-7 px-2.5 text-xs gap-1"
            >
              <Kanban className="h-3.5 w-3.5" /> Kanban
            </Button>
            <Button
              size="sm"
              variant={viewMode === "LIST" ? "default" : "ghost"}
              onClick={() => setViewMode("LIST")}
              className="h-7 px-2.5 text-xs gap-1"
            >
              <List className="h-3.5 w-3.5" /> List
            </Button>
            <Button
              size="sm"
              variant={viewMode === "FORECAST" ? "default" : "ghost"}
              onClick={() => setViewMode("FORECAST")}
              className="h-7 px-2.5 text-xs gap-1"
            >
              <BarChart3 className="h-3.5 w-3.5" /> Forecast
            </Button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>

          {dealPerms.canExport && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleExportCsv()}
              disabled={exporting}
              className="gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting ? "Exporting..." : "Export CSV"}
            </Button>
          )}

          {dealPerms.canCreate && (
            <Button
              size="sm"
              onClick={() => {
                setEditingDeal(null);
                setFormOpen(true);
              }}
              className="gap-1.5 font-medium shadow-sm"
            >
              <Plus className="h-4 w-4" />
              New Deal
            </Button>
          )}
        </div>
      </div>

      {/* Live Metrics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card className="p-3">
          <div className="text-[11px] uppercase text-muted-foreground font-semibold">Open Deals</div>
          <div className="text-xl font-bold mt-1">{metrics.openCnt}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] uppercase text-muted-foreground font-semibold">Open Pipeline</div>
          <div className="text-base sm:text-lg font-bold mt-1 leading-tight">{formatCurrencySummary(metrics.pipelineByCurrency)}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] uppercase text-muted-foreground font-semibold">Weighted Forecast</div>
          <div className="text-base sm:text-lg font-bold text-primary mt-1 leading-tight">{formatCurrencySummary(metrics.weightedByCurrency)}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] uppercase text-muted-foreground font-semibold">Closed Won</div>
          <div className="text-base sm:text-lg font-bold text-emerald-600 mt-1 leading-tight">{formatCurrencySummary(metrics.wonByCurrency)}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] uppercase text-muted-foreground font-semibold">High Risk</div>
          <div className="text-xl font-bold text-rose-600 mt-1">{metrics.riskCnt}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] uppercase text-muted-foreground font-semibold">Pending Approval</div>
          <div className="text-xl font-bold text-amber-600 mt-1">{metrics.pendingCnt}</div>
        </Card>
      </div>

      {/* Filters Toolbar */}
      <Card className="p-3.5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="lg:col-span-2 relative">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-3" />
            <Input
              className="pl-8"
              placeholder="Search title, competitor, next step..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <Select
            value={stageFilter}
            onChange={(e) => {
              setStageFilter(e.target.value as DealStage | "");
              setPage(1);
            }}
          >
            <option value="">All Stages (7)</option>
            {DEAL_STAGES_META.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </Select>

          <Select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as DealStatus | "");
              setPage(1);
            }}
          >
            <option value="">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="WON">Won</option>
            <option value="LOST">Lost</option>
          </Select>

          <Select
            value={forecastFilter}
            onChange={(e) => {
              setForecastFilter(e.target.value as ForecastCategory | "");
              setPage(1);
            }}
          >
            <option value="">All Forecast</option>
            <option value="PIPELINE">Pipeline</option>
            <option value="BEST_CASE">Best Case</option>
            <option value="COMMIT">Commit</option>
            <option value="CLOSED_WON">Closed Won</option>
            <option value="CLOSED_LOST">Closed Lost</option>
          </Select>

          {owners.length > 0 ? (
            <Select
              value={ownerFilter}
              onChange={(e) => {
                setOwnerFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Owners</option>
              {owners.map((o) => {
                const val = o.userId || o.id || "";
                return (
                  <option key={val} value={val}>
                    {o.name || o.email}
                  </option>
                );
              })}
            </Select>
          ) : (
            <Select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as DealPriority | "")}
            >
              <option value="">All Priorities</option>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </Select>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <Select
              value={approvalFilter}
              onChange={(e) => setApprovalFilter(e.target.value as DealApprovalStatus | "")}
            >
              <option value="">All Approval States</option>
              <option value="PENDING_APPROVAL">Pending Approval</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
            </Select>

            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={overdueOnly}
                onChange={(e) => setOverdueOnly(e.target.checked)}
              />
              Overdue Only
            </label>

            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={strategicOnly}
                onChange={(e) => setStrategicOnly(e.target.checked)}
              />
              Strategic Only
            </label>
          </div>

          {dealPerms.canAssign && selectedIds.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="font-semibold text-primary">
                {selectedIds.length} selected
              </span>
              <Button size="sm" onClick={() => setBulkAssignOpen(true)}>
                <UserPlus className="h-3.5 w-3.5 mr-1" /> Bulk Assign
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setSelectedIds([])}
              >
                Clear
              </Button>
            </div>
          )}
        </div>
      </Card>

      {/* KANBAN VIEW (7 Canonical Stages) */}
      {isError && (
        <Card className="p-4 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-3 text-xs">
          <span className="text-destructive font-medium">
            {error instanceof Error ? error.message : "Failed to load deals pipeline."}
          </span>
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            Retry
          </Button>
        </Card>
      )}
      {viewMode === "FORECAST" && isForecastError && (
        <Card className="p-4 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-3 text-xs">
          <span className="text-destructive font-medium">
            {forecastError instanceof Error
              ? forecastError.message
              : "Failed to load deal forecast analytics."}
          </span>
          <Button size="sm" variant="outline" onClick={() => void refetchForecast()}>
            Retry
          </Button>
        </Card>
      )}
      {viewMode === "KANBAN" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3 min-h-[520px] pb-4">
          {DEAL_STAGES_META.map((col) => {
            const colDeals = deals.filter((d) => d.stage === col.key);
            const colByCurrency: Record<string, number> = {};
            for (const d of colDeals) {
              const curr = (d.currency || "USD").toUpperCase();
              colByCurrency[curr] = (colByCurrency[curr] ?? 0) + (Number(d.amount) || 0);
            }

            return (
              <div
                key={col.key}
                className={`flex flex-col rounded-xl border-t-4 border bg-card p-2.5 shadow-sm ${col.borderClass} ${col.bgClass}`}
              >
                <div className="pb-2 border-b border-border/60 mb-2">
                  <div className="flex items-center justify-between gap-1">
                    <h3 className="font-semibold text-xs text-foreground truncate">
                      {col.label}
                    </h3>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground shrink-0">
                      {colDeals.length}
                    </span>
                  </div>
                  <div className="text-[11px] font-semibold text-muted-foreground mt-0.5">
                    {formatCurrencySummary(colByCurrency)}
                  </div>
                </div>

                <div className="flex-1 space-y-2 max-h-[600px] overflow-y-auto pr-0.5">
                  {isLoading ? (
                    <div className="p-3 text-[11px] text-muted-foreground text-center">
                      Loading...
                    </div>
                  ) : colDeals.length === 0 ? (
                    <div className="h-20 flex items-center justify-center text-[11px] text-muted-foreground/70 border border-dashed rounded-lg">
                      Empty
                    </div>
                  ) : (
                    colDeals.map((deal) => {
                      const id = deal.id || deal._id || "";
                      return (
                        <div
                          key={id}
                          className="p-2.5 rounded-lg border border-border bg-background shadow-xs hover:border-primary/40 transition-all space-y-2"
                        >
                          <div className="flex items-start justify-between gap-1">
                            <Link
                              href={`/crm/deals/${id}`}
                              className="font-semibold text-xs text-foreground hover:text-primary hover:underline leading-snug line-clamp-2"
                            >
                              {deal.title}
                            </Link>
                            {deal.riskLevel === "HIGH" && (
                              <AlertTriangle className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                            )}
                          </div>

                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-primary">
                              {formatCurrencyAmount(deal.amount, deal.currency)}
                            </span>
                            <span className="text-[10px] text-muted-foreground">
                              {deal.probability}%
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-1">
                            {deal.company?.name && (
                              <Badge variant="outline" className="text-[10px] max-w-full truncate">
                                {deal.company.name}
                              </Badge>
                            )}
                            {deal.approvalStatus === "PENDING_APPROVAL" && (
                              <Badge variant="warning" className="text-[10px]">
                                Needs Approval
                              </Badge>
                            )}
                          </div>

                          {deal.expectedCloseDate && (
                            <div
                              className={`text-[10px] flex items-center gap-1 ${deal.isOverdue ? "text-rose-600 font-semibold" : "text-muted-foreground"
                                }`}
                            >
                              <Calendar className="h-3 w-3 shrink-0" />
                              {String(deal.expectedCloseDate).slice(0, 10)}
                            </div>
                          )}

                          {/* Stage transition selector */}
                          {dealPerms.canEdit && (
                            <select
                              value={deal.stage}
                              onChange={(e) =>
                                void handleStageSelect(deal, e.target.value as DealStage)
                              }
                              aria-label={`Change stage for ${deal.title}`}
                              className="w-full text-[10px] h-6 rounded border border-input bg-muted/40 px-1 text-foreground"
                            >
                              {DEAL_STAGES_META.map((s) => (
                                <option key={s.key} value={s.key}>
                                  Move: {s.label}
                                </option>
                              ))}
                            </select>
                          )}

                          {/* Card quick action icons */}
                          <div className="pt-1 border-t border-border/40 flex items-center justify-between gap-1">
                            <Link
                              href={`/crm/deals/${id}`}
                              className="text-[10px] font-semibold text-primary hover:underline flex items-center gap-0.5"
                            >
                              360 View <ExternalLink className="h-2.5 w-2.5" />
                            </Link>
                            <div className="flex items-center gap-0.5">
                              {dealPerms.canEdit && deal.status === "OPEN" && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-6 w-6 p-0"
                                  title="Edit Deal"
                                  onClick={() => {
                                    setEditingDeal(deal);
                                    setFormOpen(true);
                                  }}
                                >
                                  <Pencil className="h-3 w-3" />
                                </Button>
                              )}
                              {canApproveDealRecord({
                                canApprove: dealPerms.canApprove,
                                isSuperAdmin,
                                userId: user?.id,
                                dealOwnerId: deal.ownerId,
                                dealAmount: deal.amount,
                                approvalStatus: deal.approvalStatus,
                                roleKeys: userRoleKeys,
                              }) && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 w-6 p-0 text-amber-600"
                                    title="Approve / Reject Deal"
                                    onClick={() => setApproveTarget(deal)}
                                  >
                                    <ShieldCheck className="h-3 w-3" />
                                  </Button>
                                )}
                              {dealPerms.canEdit &&
                                (deal.status === "WON" || deal.status === "LOST") && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 w-6 p-0 text-blue-600"
                                    title="Reopen Deal"
                                    onClick={() => setReopenTarget(deal)}
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                  </Button>
                                )}
                              {dealPerms.canDelete && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-6 w-6 p-0 text-rose-600"
                                  title="Delete Deal"
                                  onClick={() => setDeleteTarget(deal)}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* LIST TABLE VIEW */}
      {viewMode === "LIST" && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/40 text-[11px] uppercase text-muted-foreground border-b border-border">
                <tr>
                  {dealPerms.canAssign && (
                    <th className="py-2.5 px-3 w-8">
                      <input
                        type="checkbox"
                        checked={deals.length > 0 && selectedIds.length === deals.length}
                        onChange={(e) =>
                          setSelectedIds(
                            e.target.checked
                              ? deals.map((d) => d.id || d._id || "").filter(Boolean)
                              : []
                          )
                        }
                      />
                    </th>
                  )}
                  <th className="py-2.5 px-3">Deal Title</th>
                  <th className="py-2.5 px-3">Account &amp; Contact</th>
                  <th className="py-2.5 px-3">Stage &amp; Forecast</th>
                  <th className="py-2.5 px-3">Amount / Weighted</th>
                  <th className="py-2.5 px-3">Owner</th>
                  <th className="py-2.5 px-3">Risk &amp; Close Date</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {deals.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-muted-foreground">
                      No matching deals found within your data scope.
                    </td>
                  </tr>
                ) : (
                  deals.map((deal) => {
                    const id = deal.id || deal._id || "";
                    const ownerDisplay =
                      deal.ownerId && ownerMap.has(deal.ownerId)
                        ? ownerMap.get(deal.ownerId)
                        : deal.owner?.email || "Self";
                    return (
                      <tr key={id} className="hover:bg-muted/20">
                        {dealPerms.canAssign && (
                          <td className="py-2.5 px-3">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(id)}
                              onChange={() => toggleSelect(id)}
                            />
                          </td>
                        )}
                        <td className="py-2.5 px-3">
                          <Link
                            href={`/crm/deals/${id}`}
                            className="font-semibold text-primary hover:underline"
                          >
                            {deal.title}
                          </Link>
                          <div className="flex items-center gap-1 mt-0.5">
                            <CrmStatusBadge status={deal.status} />
                            {deal.approvalStatus === "PENDING_APPROVAL" && (
                              <Badge variant="warning" className="text-[10px]">
                                Pending Approval
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div>{deal.company?.name || "—"}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {deal.contact
                              ? `${deal.contact.firstName} ${deal.contact.lastName}`
                              : "No contact"}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium">{formatEnumLabel(deal.stage)}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {formatEnumLabel(deal.forecastCategory)} ({deal.probability}%)
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold">
                            {formatCurrencyAmount(deal.amount, deal.currency)}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            Wtd: {formatCurrencyAmount(deal.weightedAmount, deal.currency)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">{ownerDisplay}</td>
                        <td className="py-2.5 px-3">
                          <Badge
                            variant={
                              deal.riskLevel === "HIGH"
                                ? "destructive"
                                : deal.riskLevel === "MEDIUM"
                                  ? "warning"
                                  : "secondary"
                            }
                          >
                            {deal.riskLevel} Risk
                          </Badge>
                          <div className="text-[11px] text-muted-foreground mt-0.5">
                            {deal.expectedCloseDate
                              ? String(deal.expectedCloseDate).slice(0, 10)
                              : "No close date"}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center justify-end gap-1">
                            {dealPerms.canEdit && deal.status === "OPEN" && (
                              <>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-1.5"
                                  title="Edit Deal"
                                  onClick={() => {
                                    setEditingDeal(deal);
                                    setFormOpen(true);
                                  }}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-1.5 text-emerald-600"
                                  title="Close Won"
                                  onClick={() =>
                                    setCloseTarget({ deal, outcome: "CLOSED_WON" })
                                  }
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-1.5 text-rose-600"
                                  title="Close Lost"
                                  onClick={() =>
                                    setCloseTarget({ deal, outcome: "CLOSED_LOST" })
                                  }
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            )}
                            {dealPerms.canEdit &&
                              (deal.status === "WON" || deal.status === "LOST") && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-1.5 text-blue-600"
                                  title="Reopen Deal"
                                  onClick={() => setReopenTarget(deal)}
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            {dealPerms.canAssign && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-1.5 text-indigo-600"
                                title="Assign Owner"
                                onClick={() => setAssignDealTarget(deal)}
                              >
                                <UserPlus className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {canApproveDealRecord({
                              canApprove: dealPerms.canApprove,
                              isSuperAdmin,
                              userId: user?.id,
                              dealOwnerId: deal.ownerId,
                              dealAmount: deal.amount,
                              approvalStatus: deal.approvalStatus,
                              roleKeys: userRoleKeys,
                            }) && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-1.5 text-amber-600"
                                  title="Approve / Reject"
                                  onClick={() => setApproveTarget(deal)}
                                >
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            {dealPerms.canDelete && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-1.5 text-rose-600"
                                title="Delete Deal"
                                onClick={() => setDeleteTarget(deal)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {meta && meta.totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-border text-xs">
              <span>
                Page {meta.page} of {meta.totalPages} ({meta.total} total deals)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!meta.hasPreviousPage}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!meta.hasNextPage}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* FORECAST VIEW */}
      {viewMode === "FORECAST" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="p-4">
              <div className="text-xs text-muted-foreground uppercase font-semibold">
                Forecast Open Count
              </div>
              <div className="text-2xl font-bold mt-1">{forecastData?.count ?? 0}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-muted-foreground uppercase font-semibold">
                Total Pipeline ({forecastData?.currency || "USD"})
              </div>
              <div className="text-2xl font-bold mt-1">
                {formatCurrencyAmount(
                  forecastData?.totalPipeline ?? 0,
                  forecastData?.currency || "USD"
                )}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-muted-foreground uppercase font-semibold">
                Weighted Forecast
              </div>
              <div className="text-2xl font-bold text-primary mt-1">
                {formatCurrencyAmount(
                  forecastData?.weightedPipeline ?? 0,
                  forecastData?.currency || "USD"
                )}
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="p-4 space-y-2.5">
              <h3 className="text-sm font-bold">Weighted Breakdown by Stage</h3>
              {(forecastData?.byStage ?? []).map((row) => (
                <div
                  key={row.stage}
                  className="flex items-center justify-between text-xs p-2 rounded border border-border/60"
                >
                  <span className="font-medium">
                    {formatEnumLabel(row.stage)} ({row.count})
                  </span>
                  <span>
                    Raw: {formatCurrencyAmount(row.totalAmount, forecastData?.currency || "USD")} •{" "}
                    <strong className="text-primary">
                      Wtd: {formatCurrencyAmount(row.weightedAmount, forecastData?.currency || "USD")}
                    </strong>
                  </span>
                </div>
              ))}
            </Card>

            <Card className="p-4 space-y-2.5">
              <h3 className="text-sm font-bold">Breakdown by Forecast Category</h3>
              {(forecastData?.byForecastCategory ?? []).map((row) => (
                <div
                  key={row.forecastCategory}
                  className="flex items-center justify-between text-xs p-2 rounded border border-border/60"
                >
                  <span className="font-medium">
                    {formatEnumLabel(row.forecastCategory)} ({row.count})
                  </span>
                  <span>
                    Raw: {formatCurrencyAmount(row.totalAmount, forecastData?.currency || "USD")} •{" "}
                    <strong className="text-primary">
                      Wtd: {formatCurrencyAmount(row.weightedAmount, forecastData?.currency || "USD")}
                    </strong>
                  </span>
                </div>
              ))}
            </Card>
          </div>
        </div>
      )}

      {/* Modals */}
      <DealFormModal
        isOpen={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingDeal(null);
        }}
        initialData={editingDeal}
        owners={owners}
        canAssign={dealPerms.canAssign}
        onSaved={async () => {
          await refreshAll();
        }}
      />

      {assignDealTarget && (
        <AssignOwnerModal
          isOpen={Boolean(assignDealTarget)}
          onClose={() => setAssignDealTarget(null)}
          entityLabel={assignDealTarget.title}
          currentOwnerId={assignDealTarget.ownerId}
          owners={owners}
          onSubmit={async (newOwnerId, reason) => {
            await assignDealOwner(
              assignDealTarget.id || assignDealTarget._id || "",
              newOwnerId,
              reason
            );
            await refreshAll();
          }}
        />
      )}

      <CloseDealModal
        isOpen={Boolean(closeTarget)}
        onClose={() => setCloseTarget(null)}
        deal={closeTarget?.deal ?? null}
        defaultOutcome={closeTarget?.outcome ?? "CLOSED_WON"}
        onCompleted={refreshAll}
      />

      <ReopenDealModal
        isOpen={Boolean(reopenTarget)}
        onClose={() => setReopenTarget(null)}
        deal={reopenTarget}
        onCompleted={refreshAll}
      />

      <ApproveDealModal
        isOpen={Boolean(approveTarget)}
        onClose={() => setApproveTarget(null)}
        deal={approveTarget}
        onCompleted={refreshAll}
      />

      <BulkAssignDealsModal
        isOpen={bulkAssignOpen}
        onClose={() => setBulkAssignOpen(false)}
        dealIds={selectedIds}
        owners={owners}
        onCompleted={async () => {
          setSelectedIds([]);
          await refreshAll();
        }}
      />

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Confirm Deal Deletion"
        description="Soft-deleting hides the deal from active pipelines while preserving full audit logs."
      >
        <div className="space-y-4 text-xs">
          <p>
            Are you sure you want to delete{" "}
            <strong className="text-foreground">{deleteTarget?.title}</strong>?
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
            >
              {deleting ? "Deleting..." : "Delete Deal"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function DealsPage() {
  return (
    <React.Suspense fallback={null}>
      <DealsPageContent />
    </React.Suspense>
  );
}
