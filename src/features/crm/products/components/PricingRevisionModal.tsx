"use client";

import * as React from "react";
import { AlertCircle, Plus, Trash2, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { updateProductPricing } from "@/features/crm/products/productsService";
import { formatCurrencyAmount } from "@/features/crm/utils/formatters";
import type { PricingTier, Product } from "../types";

interface PricingRevisionModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
  canViewCost: boolean;
  canViewFloorPrice: boolean;
  canManagePricing: boolean;
  onUpdated: (product: Product) => Promise<void> | void;
}

export function PricingRevisionModal({
  isOpen,
  onClose,
  product,
  canViewCost,
  canViewFloorPrice,
  canManagePricing,
  onUpdated,
}: PricingRevisionModalProps) {
  const [unitPrice, setUnitPrice] = React.useState("0");
  const [costPrice, setCostPrice] = React.useState("");
  const [floorPrice, setFloorPrice] = React.useState("");
  const [repMaxDiscountPercent, setRepMaxDiscountPercent] = React.useState("10");
  const [managerMaxDiscountPercent, setManagerMaxDiscountPercent] =
    React.useState("25");
  const [taxRate, setTaxRate] = React.useState("18");
  const [isTaxInclusive, setIsTaxInclusive] = React.useState(false);
  const [pricingTiers, setPricingTiers] = React.useState<PricingTier[]>([]);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!isOpen || !product) return;
    setError(null);
    setUnitPrice(String(product.unitPrice));
    setCostPrice(
      product.costPrice !== undefined ? String(product.costPrice) : ""
    );
    setFloorPrice(
      product.floorPrice !== undefined ? String(product.floorPrice) : ""
    );
    setRepMaxDiscountPercent(String(product.repMaxDiscountPercent ?? 10));
    setManagerMaxDiscountPercent(String(product.managerMaxDiscountPercent ?? 25));
    setTaxRate(String(product.taxRate ?? 18));
    setIsTaxInclusive(Boolean(product.isTaxInclusive));
    setPricingTiers(product.pricingTiers || []);
    setReason("");
  }, [isOpen, product]);

  if (!product) return null;

  const canEditFloor = canViewFloorPrice || canManagePricing;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!reason.trim()) {
      setError("A mandatory commercial reason is required for the price ledger.");
      return;
    }

    const numUnit = Number(unitPrice);
    if (Number.isNaN(numUnit) || numUnit < 0) {
      setError("Unit price must be 0 or greater.");
      return;
    }
    const numFloor =
      canEditFloor && floorPrice !== "" ? Number(floorPrice) : undefined;
    if (numFloor !== undefined && numFloor > numUnit) {
      setError("Floor price cannot exceed unit price.");
      return;
    }

    const repDisc = Number(repMaxDiscountPercent) || 0;
    const mgrDisc = Number(managerMaxDiscountPercent) || 0;
    if (repDisc > mgrDisc) {
      setError("Rep discount limit cannot exceed manager discount limit.");
      return;
    }

    setSubmitting(true);
    try {
      const updated = await updateProductPricing(product.id, {
        unitPrice: numUnit,
        ...(canViewCost && costPrice !== ""
          ? { costPrice: Number(costPrice) }
          : {}),
        ...(numFloor !== undefined ? { floorPrice: numFloor } : {}),
        repMaxDiscountPercent: repDisc,
        managerMaxDiscountPercent: mgrDisc,
        taxRate: Number(taxRate) || 0,
        isTaxInclusive,
        pricingTiers,
        reason: reason.trim(),
      });
      toast.success("Price revision recorded in ledger & audit log");
      await onUpdated(updated);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update pricing"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Revise Pricing — ${product.name}`}
      description={`SKU: ${product.sku} • Appends an immutable entry to the product's price ledger.`}
      className="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-600">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border border-border bg-muted/20 p-3 text-xs">
          <div>
            <span className="text-muted-foreground">Current Unit Price</span>
            <p className="font-bold text-foreground mt-0.5">
              {formatCurrencyAmount(product.unitPrice, product.currency)}
            </p>
          </div>
          {canViewCost && (
            <div>
              <span className="text-muted-foreground">Current Cost Price</span>
              <p className="font-bold text-foreground mt-0.5">
                {formatCurrencyAmount(product.costPrice, product.currency)}
              </p>
            </div>
          )}
          {canEditFloor && (
            <div>
              <span className="text-muted-foreground">Current Floor Price</span>
              <p className="font-bold text-foreground mt-0.5">
                {formatCurrencyAmount(product.floorPrice, product.currency)}
              </p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            label={`New Unit Price (${product.currency})`}
            type="number"
            min={0}
            step="0.01"
            required
            value={unitPrice}
            onChange={(e) => setUnitPrice(e.target.value)}
          />
          {canViewCost && (
            <Input
              label={`New Cost Price (${product.currency})`}
              type="number"
              min={0}
              step="0.01"
              value={costPrice}
              onChange={(e) => setCostPrice(e.target.value)}
            />
          )}
          {canEditFloor && (
            <Input
              label={`New Floor Price (${product.currency})`}
              type="number"
              min={0}
              step="0.01"
              value={floorPrice}
              onChange={(e) => setFloorPrice(e.target.value)}
            />
          )}
        </div>

        <div className="grid grid-cols-3 gap-3">
          <Input
            label="Rep Max Disc %"
            type="number"
            min={0}
            max={100}
            step="0.1"
            value={repMaxDiscountPercent}
            onChange={(e) => setRepMaxDiscountPercent(e.target.value)}
          />
          <Input
            label="Manager Max Disc %"
            type="number"
            min={0}
            max={100}
            step="0.1"
            value={managerMaxDiscountPercent}
            onChange={(e) => setManagerMaxDiscountPercent(e.target.value)}
          />
          <Input
            label="GST Tax Rate %"
            type="number"
            min={0}
            max={100}
            step="0.5"
            value={taxRate}
            onChange={(e) => setTaxRate(e.target.value)}
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={isTaxInclusive}
            onChange={(e) => setIsTaxInclusive(e.target.checked)}
            className="rounded border-input"
          />
          GST-inclusive unit pricing
        </label>

        <div className="space-y-2 p-3 rounded-lg border border-border">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold">Tiered Volume Pricing Slabs</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                setPricingTiers([
                  ...pricingTiers,
                  {
                    minQuantity:
                      pricingTiers.length > 0
                        ? (pricingTiers[pricingTiers.length - 1]?.maxQuantity || 10) +
                          1
                        : 1,
                    maxQuantity: null,
                    unitPrice: Number(unitPrice) || 0,
                  },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5 mr-1" /> Slab
            </Button>
          </div>
          {pricingTiers.map((tier, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-end">
              <div className="col-span-3">
                <Input
                  label="Min Qty"
                  type="number"
                  min={1}
                  value={tier.minQuantity}
                  onChange={(e) => {
                    const next = [...pricingTiers];
                    next[idx] = {
                      ...next[idx],
                      minQuantity: Math.max(1, Number(e.target.value) || 1),
                    };
                    setPricingTiers(next);
                  }}
                />
              </div>
              <div className="col-span-4">
                <Input
                  label="Max Qty"
                  type="number"
                  min={1}
                  value={tier.maxQuantity ?? ""}
                  onChange={(e) => {
                    const next = [...pricingTiers];
                    next[idx] = {
                      ...next[idx],
                      maxQuantity:
                        e.target.value === "" ? null : Number(e.target.value),
                    };
                    setPricingTiers(next);
                  }}
                />
              </div>
              <div className="col-span-4">
                <Input
                  label={`Unit Price (${product.currency})`}
                  type="number"
                  min={0}
                  step="0.01"
                  value={tier.unitPrice}
                  onChange={(e) => {
                    const next = [...pricingTiers];
                    next[idx] = {
                      ...next[idx],
                      unitPrice: Math.max(0, Number(e.target.value) || 0),
                    };
                    setPricingTiers(next);
                  }}
                />
              </div>
              <div className="col-span-1 pb-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8 w-8 p-0 text-rose-600"
                  onClick={() =>
                    setPricingTiers(pricingTiers.filter((_, i) => i !== idx))
                  }
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        <Textarea
          label="Revision Reason (Mandatory)"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Annual FY27 SaaS tier revision & vendor infrastructure indexation"
        />

        <div className="flex justify-end gap-2 pt-3 border-t border-border">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={submitting} className="gap-1.5">
            <TrendingUp className="h-3.5 w-3.5" />
            {submitting ? "Revising..." : "Commit Price Revision"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
