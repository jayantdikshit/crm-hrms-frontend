"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { History, Layers, Shield, TrendingUp, BarChart3, Lock } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/usePermissions";
import { crmKeys } from "@/features/crm/crmQueryKeys";
import {
  getProductAuditHistory,
  getProductPriceHistory,
  getProductUsage,
} from "@/features/crm/products/productsService";
import { formatCurrencyAmount, formatEnumLabel } from "@/features/crm/utils/formatters";
import type { Product } from "../types";

interface ProductDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
  canViewCost: boolean;
  canViewFloorPrice: boolean;
  canViewMargin: boolean;
  canRevisePrice: boolean;
  canEditBundle: boolean;
  onOpenPriceRevision: (p: Product) => void;
  onOpenBundleEditor: (p: Product) => void;
}

type DetailTab = "overview" | "pricing" | "usage" | "audit";

export function ProductDetailModal({
  isOpen,
  onClose,
  product,
  canViewCost,
  canViewFloorPrice,
  canViewMargin,
  canRevisePrice,
  canEditBundle,
  onOpenPriceRevision,
  onOpenBundleEditor,
}: ProductDetailModalProps) {
  const { user, crmScopeKey, productPricingScopeKey, canViewAuditHistory } =
    usePermissions();
  const [tab, setTab] = React.useState<DetailTab>("overview");

  React.useEffect(() => {
    if (isOpen) setTab("overview");
  }, [isOpen, product?.id]);

  React.useEffect(() => {
    if (!canViewAuditHistory && tab === "audit") {
      setTab("overview");
    }
  }, [canViewAuditHistory, tab]);

  const pid = product?.id || "";

  const { data: priceHistory = [], isLoading: loadingHistory } = useQuery({
    queryKey: crmKeys.productPriceHistory(
      user?.id,
      productPricingScopeKey,
      pid,
    ),
    queryFn: () => getProductPriceHistory(pid),
    enabled: Boolean(isOpen && pid && tab === "pricing"),
  });

  const { data: usage, isLoading: loadingUsage } = useQuery({
    queryKey: crmKeys.productUsage(user?.id, crmScopeKey, pid),
    queryFn: () => getProductUsage(pid),
    enabled: Boolean(isOpen && pid && tab === "usage"),
  });

  const { data: auditLogs = [], isLoading: loadingAudit } = useQuery({
    queryKey: crmKeys.productAudit(user?.id, crmScopeKey, pid),
    queryFn: () => getProductAuditHistory(pid),
    enabled: Boolean(isOpen && pid && tab === "audit" && canViewAuditHistory),
  });

  if (!product) return null;

  const detailTabs: Array<[DetailTab, string]> = [
    ["overview", "Overview"],
    ["pricing", "Price History & Tiers"],
    ["usage", "Scoped Deals & Quotes Usage"],
    ...(canViewAuditHistory ? ([["audit", "Audit Log"]] as Array<[DetailTab, string]>) : []),
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${product.name} (${product.sku})`}
      description={`${formatEnumLabel(product.type)} • ${product.category?.name || "Catalog Item"}`}
      className="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex flex-wrap gap-1.5">
            {detailTabs.map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  tab === k
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted/50 text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            {canRevisePrice && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onOpenPriceRevision(product)}
              >
                <TrendingUp className="h-3.5 w-3.5 mr-1" /> Revise Price
              </Button>
            )}
            {canEditBundle && product.type === "BUNDLE" && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onOpenBundleEditor(product)}
              >
                <Layers className="h-3.5 w-3.5 mr-1" /> Edit Bundle
              </Button>
            )}
          </div>
        </div>

        {tab === "overview" && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg border border-border bg-muted/20">
                <span className="text-muted-foreground">Unit Price</span>
                <p className="text-sm font-bold mt-1">
                  {formatCurrencyAmount(product.unitPrice, product.currency)}
                </p>
                <span className="text-[10px] text-muted-foreground">
                  {formatEnumLabel(product.billingCycle)} / {product.unit}
                </span>
              </div>

              <div className="p-3 rounded-lg border border-border bg-muted/20">
                <span className="text-muted-foreground flex items-center gap-1">
                  Cost Price {!canViewCost && <Lock className="h-3 w-3" />}
                </span>
                <p className="text-sm font-bold mt-1">
                  {canViewCost && product.costPrice !== undefined
                    ? formatCurrencyAmount(product.costPrice, product.currency)
                    : "Restricted"}
                </p>
              </div>

              <div className="p-3 rounded-lg border border-border bg-muted/20">
                <span className="text-muted-foreground flex items-center gap-1">
                  Floor Price {!canViewFloorPrice && <Lock className="h-3 w-3" />}
                </span>
                <p className="text-sm font-bold mt-1">
                  {canViewFloorPrice && product.floorPrice !== undefined
                    ? formatCurrencyAmount(product.floorPrice, product.currency)
                    : "Restricted"}
                </p>
              </div>

              <div className="p-3 rounded-lg border border-border bg-muted/20">
                <span className="text-muted-foreground flex items-center gap-1">
                  Gross Margin {!canViewMargin && <Lock className="h-3 w-3" />}
                </span>
                <p className="text-sm font-bold mt-1">
                  {canViewMargin && product.grossMarginPercent !== undefined
                    ? `${product.grossMarginPercent}%`
                    : "Restricted"}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 rounded-lg border border-border">
              <div>
                <span className="text-muted-foreground">GST Configuration</span>
                <p className="font-semibold">
                  {product.taxRate}% ({product.isTaxInclusive ? "Tax Inclusive" : "Tax Exclusive"})
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">HSN / SAC Code</span>
                <p className="font-semibold font-mono">{product.hsnSacCode || "—"}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Discount Guardrails</span>
                <p className="font-semibold">
                  Rep ≤ {product.repMaxDiscountPercent}% • Mgr ≤ {product.managerMaxDiscountPercent}%
                </p>
              </div>
            </div>

            {product.type === "SERVICE" && (
              <div className="p-3 rounded-lg border border-indigo-500/20 bg-indigo-500/5 grid grid-cols-2 gap-3">
                <div>
                  <span className="text-muted-foreground">Est. Delivery Effort</span>
                  <p className="font-semibold">
                    {product.estimatedDeliveryHours ?? 0} hours
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Required Skill Role</span>
                  <p className="font-semibold">{product.requiredSkillRole || "—"}</p>
                </div>
              </div>
            )}

            {product.type === "BUNDLE" && (
              <div className="p-3 rounded-lg border border-border space-y-2">
                <h4 className="font-bold">Bundle Composition ({product.bundleItems.length})</h4>
                {product.bundleItems.length === 0 ? (
                  <p className="text-muted-foreground">No child components linked yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {product.bundleItems.map((bi, i) => {
                      const populated =
                        typeof bi.productId === "object" ? bi.productId : null;
                      return (
                        <div
                          key={i}
                          className="flex justify-between p-2 rounded bg-muted/30"
                        >
                          <span>
                            {populated?.name || String(bi.productId)}{" "}
                            {populated?.sku ? `(${populated.sku})` : ""}
                          </span>
                          <span className="font-semibold">
                            Qty {bi.quantity} • Disc {bi.discountPercent}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {product.pricingTiers.length > 0 && (
              <div className="p-3 rounded-lg border border-border space-y-2">
                <h4 className="font-bold">Volume Tiered Pricing Slabs</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {product.pricingTiers.map((t, i) => (
                    <div key={i} className="p-2 rounded bg-muted/30 flex justify-between">
                      <span>
                        {t.minQuantity} – {t.maxQuantity ?? "∞"}
                      </span>
                      <span className="font-bold">
                        {formatCurrencyAmount(t.unitPrice, product.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {product.description && (
              <div className="p-3 rounded-lg border border-border">
                <span className="text-muted-foreground font-semibold">Description</span>
                <p className="mt-1 whitespace-pre-wrap">{product.description}</p>
              </div>
            )}
          </div>
        )}

        {tab === "pricing" && (
          <div className="space-y-3 text-xs">
            <h4 className="font-bold flex items-center gap-1.5">
              <History className="h-4 w-4 text-primary" />
              Chronological Price Ledger (Last 100 Revisions)
            </h4>
            {loadingHistory ? (
              <p className="text-muted-foreground">Loading price ledger...</p>
            ) : priceHistory.length === 0 ? (
              <p className="text-muted-foreground">No price revisions logged.</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {[...priceHistory].reverse().map((h, idx) => (
                  <div key={idx} className="p-3 rounded-lg border border-border space-y-1">
                    <div className="flex justify-between font-semibold">
                      <span>
                        {formatCurrencyAmount(h.oldUnitPrice, product.currency)} →{" "}
                        {formatCurrencyAmount(h.newUnitPrice, product.currency)}
                      </span>
                      <span className="text-muted-foreground">
                        {new Date(h.changedAt).toLocaleString()}
                      </span>
                    </div>
                    {canViewCost && h.newCostPrice !== undefined && (
                      <p className="text-muted-foreground">
                        Cost: {formatCurrencyAmount(h.oldCostPrice, product.currency)} →{" "}
                        {formatCurrencyAmount(h.newCostPrice, product.currency)}
                      </p>
                    )}
                    {canViewFloorPrice && h.newFloorPrice !== undefined && (
                      <p className="text-muted-foreground">
                        Floor: {formatCurrencyAmount(h.oldFloorPrice, product.currency)} →{" "}
                        {formatCurrencyAmount(h.newFloorPrice, product.currency)}
                      </p>
                    )}
                    <p className="text-muted-foreground">Reason: {h.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "usage" && (
          <div className="space-y-3 text-xs">
            {loadingUsage ? (
              <p className="text-muted-foreground">Loading scoped usage telemetry...</p>
            ) : usage ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="font-bold flex items-center gap-1.5">
                    <BarChart3 className="h-4 w-4 text-primary" />
                    Commercial Usage
                  </span>
                  <Badge variant="outline">{formatEnumLabel(usage.scopeLevel)} Scope</Badge>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-lg border border-border">
                    <span className="text-muted-foreground">Scoped Deals</span>
                    <p className="text-base font-bold">{usage.totalScopedDeals}</p>
                  </div>
                  <div className="p-3 rounded-lg border border-border">
                    <span className="text-muted-foreground">Won Deals</span>
                    <p className="text-base font-bold text-emerald-600">
                      {usage.wonScopedDeals}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg border border-border">
                    <span className="text-muted-foreground">Scoped Quotations</span>
                    <p className="text-base font-bold">{usage.totalScopedQuotations}</p>
                  </div>
                </div>
                {usage.recentDeals.length > 0 && (
                  <div className="space-y-1.5">
                    <h5 className="font-semibold">Recent Scoped Deals</h5>
                    {usage.recentDeals.map((d) => (
                      <Link
                        key={d.id}
                        href={`/crm/deals/${d.id}`}
                        className="flex justify-between p-2 rounded border border-border hover:border-primary/40"
                      >
                        <span className="font-medium text-primary">{d.title}</span>
                        <span>
                          {formatEnumLabel(d.stage)} •{" "}
                          {d.amount === null
                            ? "Restricted"
                            : formatCurrencyAmount(d.amount, d.currency)}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="text-muted-foreground">Usage telemetry unavailable.</p>
            )}
          </div>
        )}

        {tab === "audit" && (
          <div className="space-y-2 text-xs">
            <h4 className="font-bold flex items-center gap-1.5">
              <Shield className="h-4 w-4 text-primary" />
              Security & Mutation Audit Log
            </h4>
            {loadingAudit ? (
              <p className="text-muted-foreground">Loading audit logs...</p>
            ) : auditLogs.length === 0 ? (
              <p className="text-muted-foreground">No audit entries found.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {auditLogs.map((log) => (
                  <div key={log.id} className="p-2.5 rounded border border-border">
                    <div className="flex justify-between font-semibold">
                      <Badge variant="outline">{log.action}</Badge>
                      <span className="text-muted-foreground">
                        {log.createdAt
                          ? new Date(log.createdAt).toLocaleString()
                          : "—"}
                      </span>
                    </div>
                    <pre className="mt-1.5 text-[10px] text-muted-foreground whitespace-pre-wrap break-all">
                      {JSON.stringify(log.details)}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
