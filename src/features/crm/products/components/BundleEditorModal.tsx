"use client";

import * as React from "react";
import { Layers, Plus, Trash2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { updateProductBundleItems } from "@/features/crm/products/productsService";
import { formatCurrencyAmount } from "@/features/crm/utils/formatters";
import type { BundleItemInput, Product } from "../types";

interface BundleEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  bundleProduct: Product | null;
  catalogProducts: Product[];
  onUpdated: (product: Product) => Promise<void> | void;
}

export function BundleEditorModal({
  isOpen,
  onClose,
  bundleProduct,
  catalogProducts,
  onUpdated,
}: BundleEditorModalProps) {
  const [items, setItems] = React.useState<BundleItemInput[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const eligibleChildren = React.useMemo(
    () =>
      catalogProducts.filter(
        (p) =>
          p.isActive &&
          p.type !== "BUNDLE" &&
          (!bundleProduct || p.id !== bundleProduct.id)
      ),
    [catalogProducts, bundleProduct]
  );

  React.useEffect(() => {
    if (!isOpen || !bundleProduct) return;
    setError(null);
    setItems(
      (bundleProduct.bundleItems || []).map((b) => ({
        productId:
          typeof b.productId === "string"
            ? b.productId
            : b.productId?.id || b.productId?._id || "",
        quantity: b.quantity || 1,
        discountPercent: b.discountPercent ?? 0,
      }))
    );
  }, [isOpen, bundleProduct]);

  if (!bundleProduct) return null;

  const calculatedTotal = items.reduce((acc, bi) => {
    const child = eligibleChildren.find((c) => c.id === bi.productId);
    if (!child) return acc;
    return (
      acc +
      child.unitPrice * bi.quantity * (1 - (bi.discountPercent ?? 0) / 100)
    );
  }, 0);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (items.length === 0) {
      setError("Bundle must contain at least one child component.");
      return;
    }
    if (items.some((i) => !i.productId)) {
      setError("Every row must select a valid child product or service.");
      return;
    }

    setSaving(true);
    try {
      const updated = await updateProductBundleItems(bundleProduct.id, items);
      toast.success("Bundle components updated");
      await onUpdated(updated);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save bundle items"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Configure Bundle — ${bundleProduct.name}`}
      description="Enforces Max Depth = 1 (nested bundles and self-references are rejected)."
      className="max-w-2xl"
    >
      <form onSubmit={handleSave} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-600">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-between text-xs bg-muted/30 p-3 rounded-lg border border-border">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary" />
            <span>
              Bundle List Price:{" "}
              <strong>
                {formatCurrencyAmount(bundleProduct.unitPrice, bundleProduct.currency)}
              </strong>
            </span>
          </div>
          <div>
            Component Sum:{" "}
            <strong className="text-emerald-600">
              {formatCurrencyAmount(calculatedTotal, bundleProduct.currency)}
            </strong>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                setItems([
                  ...items,
                  {
                    productId: eligibleChildren[0]?.id || "",
                    quantity: 1,
                    discountPercent: 0,
                  },
                ])
              }
              disabled={eligibleChildren.length === 0}
            >
              <Plus className="h-3.5 w-3.5 mr-1" /> Add Component
            </Button>
          </div>

          {items.map((item, idx) => (
            <div
              key={idx}
              className="grid grid-cols-12 gap-2 items-end p-2.5 rounded-lg border border-border"
            >
              <div className="col-span-6">
                <Select
                  label="Product / Service"
                  value={item.productId}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...next[idx], productId: e.target.value };
                    setItems(next);
                  }}
                >
                  <option value="">Select active item...</option>
                  {eligibleChildren.map((child) => (
                    <option key={child.id} value={child.id}>
                      {child.name} ({child.sku}) —{" "}
                      {formatCurrencyAmount(child.unitPrice, child.currency)}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="col-span-2">
                <Input
                  label="Qty"
                  type="number"
                  min={1}
                  value={item.quantity}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = {
                      ...next[idx],
                      quantity: Math.max(1, Number(e.target.value) || 1),
                    };
                    setItems(next);
                  }}
                />
              </div>
              <div className="col-span-3">
                <Input
                  label="Disc %"
                  type="number"
                  min={0}
                  max={100}
                  value={item.discountPercent ?? 0}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = {
                      ...next[idx],
                      discountPercent: Math.max(
                        0,
                        Math.min(100, Number(e.target.value) || 0)
                      ),
                    };
                    setItems(next);
                  }}
                />
              </div>
              <div className="col-span-1 pb-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8 w-8 p-0 text-rose-600"
                  onClick={() => setItems(items.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-border">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? "Saving..." : "Save Bundle Composition"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
