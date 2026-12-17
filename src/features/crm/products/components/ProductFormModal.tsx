"use client";

import * as React from "react";
import { Plus, Trash2, AlertCircle, Layers, Info } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/error/apiError";
import {
  createProduct,
  updateProductMetadata,
} from "@/features/crm/products/productsService";
import { formatCurrencyAmount } from "@/features/crm/utils/formatters";
import type {
  BillingCycle,
  BundleItemInput,
  CreateProductInput,
  PricingTier,
  PricingType,
  Product,
  ProductCategory,
  ProductType,
} from "../types";

interface ProductFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialData?: Product | null;
  defaultType?: ProductType;
  categories: ProductCategory[];
  catalogProducts: Product[];
  canViewCost: boolean;
  canViewFloorPrice: boolean;
  canManagePricing: boolean;
  onSaved: (product: Product) => Promise<void> | void;
  onQuickCreateCategory?: () => void;
}

const CURRENCIES = [
  "INR",
  "USD",
  "EUR",
  "GBP",
  "AED",
  "SAR",
  "JPY",
  "KWD",
  "BHD",
  "OMR",
] as const;

export function ProductFormModal({
  isOpen,
  onClose,
  initialData,
  defaultType = "PRODUCT",
  categories,
  catalogProducts,
  canViewCost,
  canViewFloorPrice,
  canManagePricing,
  onSaved,
  onQuickCreateCategory,
}: ProductFormModalProps) {
  const isEdit = Boolean(initialData);

  const [name, setName] = React.useState("");
  const [sku, setSku] = React.useState("");
  const [type, setType] = React.useState<ProductType>(defaultType);
  const [categoryId, setCategoryId] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [pricingType, setPricingType] = React.useState<PricingType>("ONE_TIME");
  const [billingCycle, setBillingCycle] = React.useState<BillingCycle>("ONE_OFF");
  const [currency, setCurrency] = React.useState("INR");
  const [unit, setUnit] = React.useState("UNIT");
  const [unitPrice, setUnitPrice] = React.useState("0");
  const [costPrice, setCostPrice] = React.useState("");
  const [floorPrice, setFloorPrice] = React.useState("");
  const [repMaxDiscountPercent, setRepMaxDiscountPercent] = React.useState("10");
  const [managerMaxDiscountPercent, setManagerMaxDiscountPercent] =
    React.useState("25");
  const [hsnSacCode, setHsnSacCode] = React.useState("");
  const [taxRate, setTaxRate] = React.useState("18");
  const [isTaxInclusive, setIsTaxInclusive] = React.useState(false);
  const [estimatedDeliveryHours, setEstimatedDeliveryHours] = React.useState("");
  const [requiredSkillRole, setRequiredSkillRole] = React.useState("");
  const [tagsText, setTagsText] = React.useState("");
  const [pricingTiers, setPricingTiers] = React.useState<PricingTier[]>([]);
  const [bundleItems, setBundleItems] = React.useState<BundleItemInput[]>([]);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const activeCategories = React.useMemo(
    () => categories.filter((c) => c.isActive !== false),
    [categories]
  );

  // Max depth = 1: only non-BUNDLE active items can be bundle children
  const eligibleBundleChildren = React.useMemo(
    () =>
      catalogProducts.filter(
        (p) =>
          p.isActive &&
          p.type !== "BUNDLE" &&
          (!initialData || p.id !== initialData.id)
      ),
    [catalogProducts, initialData]
  );

  React.useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    if (initialData) {
      setName(initialData.name);
      setSku(initialData.sku);
      setType(initialData.type);
      setCategoryId(initialData.categoryId || initialData.category?.id || "");
      setDescription(initialData.description || "");
      setPricingType(initialData.pricingType || "ONE_TIME");
      setBillingCycle(initialData.billingCycle || "ONE_OFF");
      setCurrency(initialData.currency || "INR");
      setUnit(initialData.unit || "UNIT");
      setUnitPrice(String(initialData.unitPrice ?? 0));
      setCostPrice(
        initialData.costPrice !== undefined ? String(initialData.costPrice) : ""
      );
      setFloorPrice(
        initialData.floorPrice !== undefined ? String(initialData.floorPrice) : ""
      );
      setRepMaxDiscountPercent(String(initialData.repMaxDiscountPercent ?? 10));
      setManagerMaxDiscountPercent(
        String(initialData.managerMaxDiscountPercent ?? 25)
      );
      setHsnSacCode(initialData.hsnSacCode || "");
      setTaxRate(String(initialData.taxRate ?? 18));
      setIsTaxInclusive(Boolean(initialData.isTaxInclusive));
      setEstimatedDeliveryHours(
        initialData.estimatedDeliveryHours !== null &&
          initialData.estimatedDeliveryHours !== undefined
          ? String(initialData.estimatedDeliveryHours)
          : ""
      );
      setRequiredSkillRole(initialData.requiredSkillRole || "");
      setTagsText((initialData.tags || []).join(", "));
      setPricingTiers(initialData.pricingTiers || []);
      setBundleItems(
        (initialData.bundleItems || []).map((b) => ({
          productId:
            typeof b.productId === "string"
              ? b.productId
              : b.productId?.id || b.productId?._id || "",
          quantity: b.quantity,
          discountPercent: b.discountPercent,
        }))
      );
    } else {
      setName("");
      setSku("");
      setType(defaultType);
      setCategoryId(activeCategories[0]?.id || "");
      setDescription("");
      setPricingType(defaultType === "SERVICE" ? "RECURRING" : "ONE_TIME");
      setBillingCycle(defaultType === "SERVICE" ? "MONTHLY" : "ONE_OFF");
      setCurrency("INR");
      setUnit(defaultType === "SERVICE" ? "HOUR" : "UNIT");
      setUnitPrice("1000");
      setCostPrice("");
      setFloorPrice("");
      setRepMaxDiscountPercent("10");
      setManagerMaxDiscountPercent("25");
      setHsnSacCode("");
      setTaxRate("18");
      setIsTaxInclusive(false);
      setEstimatedDeliveryHours("");
      setRequiredSkillRole("");
      setTagsText("");
      setPricingTiers([]);
      setBundleItems([]);
    }
  }, [isOpen, initialData, defaultType, activeCategories]);

  const tierValidationError = React.useMemo(() => {
    if (pricingTiers.length === 0) return null;
    const sorted = [...pricingTiers].sort((a, b) => a.minQuantity - b.minQuantity);
    for (let i = 0; i < sorted.length; i += 1) {
      const t = sorted[i];
      if (t.minQuantity < 1) return "Tier minimum quantity must be at least 1.";
      if (t.unitPrice < 0) return "Tier unit price cannot be negative.";
      if (
        t.maxQuantity !== null &&
        t.maxQuantity !== undefined &&
        t.minQuantity > t.maxQuantity
      ) {
        return `Tier (${t.minQuantity}-${t.maxQuantity}) min cannot exceed max.`;
      }
      if (i > 0) {
        const prev = sorted[i - 1];
        if (prev.maxQuantity === null || prev.maxQuantity === undefined) {
          return "Only the final tier slab can have an unbounded (blank) max quantity.";
        }
        if (t.minQuantity <= prev.maxQuantity) {
          return `Tier starting at ${t.minQuantity} overlaps previous tier ending at ${prev.maxQuantity}.`;
        }
      }
    }
    return null;
  }, [pricingTiers]);

  const bundleEstimatedTotal = React.useMemo(() => {
    if (type !== "BUNDLE") return 0;
    let total = 0;
    for (const item of bundleItems) {
      const prod = eligibleBundleChildren.find((c) => c.id === item.productId);
      if (!prod) continue;
      const net =
        prod.unitPrice *
        item.quantity *
        (1 - (item.discountPercent ?? 0) / 100);
      total += net;
    }
    return Math.round((total + Number.EPSILON) * 100) / 100;
  }, [type, bundleItems, eligibleBundleChildren]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim()) {
      setFormError("Product/service name is required.");
      return;
    }
    if (!categoryId) {
      setFormError("Please select an active product category.");
      return;
    }

    const tags = Array.from(
      new Set(
        tagsText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
      )
    );

    if (isEdit && initialData) {
      setSubmitting(true);
      try {
        const updated = await updateProductMetadata(initialData.id, {
          name: name.trim(),
          description: description.trim() || undefined,
          categoryId,
          unit: unit.trim().toUpperCase(),
          pricingType,
          billingCycle,
          hsnSacCode: hsnSacCode.trim().toUpperCase() || undefined,
          ...(type === "SERVICE" && estimatedDeliveryHours !== ""
            ? { estimatedDeliveryHours: Number(estimatedDeliveryHours) }
            : {}),
          ...(type === "SERVICE" && requiredSkillRole.trim()
            ? { requiredSkillRole: requiredSkillRole.trim() }
            : {}),
          tags,
        });
        toast.success("Product metadata updated");
        await onSaved(updated);
        onClose();
      } catch (err) {
        const msg =
          err instanceof ApiError || err instanceof Error
            ? err.message
            : "Failed to update product";
        setFormError(msg);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const numUnit = Number(unitPrice);
    if (Number.isNaN(numUnit) || numUnit < 0) {
      setFormError("Unit price must be a non-negative number.");
      return;
    }
    const numFloor = floorPrice !== "" ? Number(floorPrice) : undefined;
    if (numFloor !== undefined && numFloor > numUnit) {
      setFormError("Floor price cannot exceed list unit price.");
      return;
    }
    const repDisc = Number(repMaxDiscountPercent) || 0;
    const mgrDisc = Number(managerMaxDiscountPercent) || 0;
    if (repDisc > mgrDisc) {
      setFormError("Representative discount limit cannot exceed manager limit.");
      return;
    }
    if (tierValidationError) {
      setFormError(tierValidationError);
      return;
    }
    if (type === "BUNDLE" && bundleItems.some((b) => !b.productId)) {
      setFormError("Each bundle component must select a valid child item.");
      return;
    }

    const payload: CreateProductInput = {
      name: name.trim(),
      ...(sku.trim() ? { sku: sku.trim().toUpperCase() } : {}),
      type,
      categoryId,
      ...(description.trim() ? { description: description.trim() } : {}),
      unitPrice: numUnit,
      ...(canViewCost && costPrice !== "" ? { costPrice: Number(costPrice) } : {}),
      ...((canViewFloorPrice || canManagePricing) && floorPrice !== ""
        ? { floorPrice: Number(floorPrice) }
        : {}),
      currency,
      pricingType,
      billingCycle,
      unit: unit.trim().toUpperCase() || "UNIT",
      ...(pricingTiers.length > 0 ? { pricingTiers } : {}),
      repMaxDiscountPercent: repDisc,
      managerMaxDiscountPercent: mgrDisc,
      ...(hsnSacCode.trim()
        ? { hsnSacCode: hsnSacCode.trim().toUpperCase() }
        : {}),
      taxRate: Number(taxRate) || 0,
      isTaxInclusive,
      ...(type === "SERVICE" && estimatedDeliveryHours !== ""
        ? { estimatedDeliveryHours: Number(estimatedDeliveryHours) }
        : {}),
      ...(type === "SERVICE" && requiredSkillRole.trim()
        ? { requiredSkillRole: requiredSkillRole.trim() }
        : {}),
      ...(type === "BUNDLE" && bundleItems.length > 0 ? { bundleItems } : {}),
      tags,
    };

    setSubmitting(true);
    try {
      const created = await createProduct(payload);
      toast.success(`${type} created (${created.sku})`);
      await onSaved(created);
      onClose();
    } catch (err) {
      let msg =
        err instanceof Error ? err.message : "Failed to create catalog item";
      if (err instanceof ApiError && Array.isArray(err.details)) {
        const detailStr = err.details
          .map((d) =>
            typeof d === "object" && d && "message" in d
              ? String((d as { message?: unknown }).message)
              : String(d)
          )
          .join("; ");
        if (detailStr) msg = `${msg}: ${detailStr}`;
      }
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        isEdit
          ? `Edit Metadata — ${initialData?.name}`
          : `Create ${type === "SERVICE" ? "Service" : type === "BUNDLE" ? "Combo Bundle" : "Product"}`
      }
      description={
        isEdit
          ? "Commercial pricing and bundle items are protected by dedicated revision workflows."
          : "Configure catalog item, billing cycle, GST compliance, and discount guardrails."
      }
      className="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-400">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        {isEdit && (
          <div className="flex items-start gap-2 rounded-lg border border-blue-500/30 bg-blue-500/10 p-2.5 text-[11px] text-blue-700 dark:text-blue-300">
            <Info className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              List price, cost, floor price, tax rate, discount limits, and SKU are locked during metadata updates. Use <strong>Revise Pricing</strong> for commercial changes.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <Input
              label="Catalog Item Name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Enterprise CRM Cloud Seat"
            />
          </div>
          <Select
            label="Item Type"
            disabled={isEdit}
            value={type}
            onChange={(e) => setType(e.target.value as ProductType)}
          >
            <option value="PRODUCT">Product (PRD)</option>
            <option value="SERVICE">Service (SRV)</option>
            <option value="BUNDLE">Combo Bundle (BDL)</option>
          </Select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Select
                  label="Category"
                  required
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  <option value="">Select category...</option>
                  {activeCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name} ({cat.code})
                    </option>
                  ))}
                </Select>
              </div>
              {!isEdit && onQuickCreateCategory && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mb-0.5 shrink-0"
                  onClick={onQuickCreateCategory}
                >
                  + Category
                </Button>
              )}
            </div>
          </div>
          <Input
            label="SKU (Optional Auto-Gen)"
            disabled={isEdit}
            value={sku}
            onChange={(e) => setSku(e.target.value.toUpperCase())}
            placeholder="Auto e.g. PRD-SAAS-8F2A"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Select
            label="Pricing Type"
            value={pricingType}
            onChange={(e) => {
              const next = e.target.value as PricingType;
              setPricingType(next);
              if (next === "RECURRING" && billingCycle === "ONE_OFF") {
                setBillingCycle("MONTHLY");
              }
            }}
          >
            <option value="ONE_TIME">One-Time</option>
            <option value="RECURRING">Recurring</option>
            <option value="USAGE_BASED">Usage-Based</option>
          </Select>

          <Select
            label="Billing Cycle"
            value={billingCycle}
            onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
          >
            <option value="ONE_OFF">One-Off</option>
            <option value="MONTHLY">Monthly</option>
            <option value="QUARTERLY">Quarterly</option>
            <option value="ANNUALLY">Annually</option>
          </Select>

          <Select
            label="Currency"
            disabled={isEdit}
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          >
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>

          <Input
            label="Unit of Measure"
            value={unit}
            onChange={(e) => setUnit(e.target.value.toUpperCase())}
            placeholder="USER / HOUR / UNIT"
          />
        </div>

        {!isEdit && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-lg border border-border bg-muted/20">
              <Input
                label={`List Unit Price (${currency})`}
                type="number"
                min={0}
                step="0.01"
                required
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
              />
              {canViewCost && (
                <Input
                  label={`Cost Price (${currency})`}
                  type="number"
                  min={0}
                  step="0.01"
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  placeholder="Optional internal cost"
                />
              )}
              {(canViewFloorPrice || canManagePricing) && (
                <Input
                  label={`Floor Price (${currency})`}
                  type="number"
                  min={0}
                  step="0.01"
                  value={floorPrice}
                  onChange={(e) => setFloorPrice(e.target.value)}
                  placeholder="Min protected price"
                />
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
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
                label="GST Rate %"
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
              />
              <Input
                label="HSN / SAC Code"
                value={hsnSacCode}
                onChange={(e) => setHsnSacCode(e.target.value.toUpperCase())}
                placeholder="e.g. 998314"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={isTaxInclusive}
                onChange={(e) => setIsTaxInclusive(e.target.checked)}
                className="rounded border-input"
              />
              Price is GST-inclusive (reverse tax extraction during CPQ)
            </label>
          </>
        )}

        {isEdit && (
          <Input
            label="HSN / SAC Code"
            value={hsnSacCode}
            onChange={(e) => setHsnSacCode(e.target.value.toUpperCase())}
            placeholder="e.g. 998314"
          />
        )}

        {type === "SERVICE" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg border border-indigo-500/20 bg-indigo-500/5">
            <Input
              label="Estimated Delivery Hours"
              type="number"
              min={0}
              value={estimatedDeliveryHours}
              onChange={(e) => setEstimatedDeliveryHours(e.target.value)}
              placeholder="e.g. 40"
            />
            <Input
              label="Required Skill Role"
              value={requiredSkillRole}
              onChange={(e) => setRequiredSkillRole(e.target.value)}
              placeholder="e.g. Senior Cloud Architect"
            />
          </div>
        )}

        {!isEdit && (
          <div className="space-y-2 p-3 rounded-lg border border-border bg-card">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-foreground">
                  Tiered Volume Pricing Slabs (Optional)
                </h4>
                <p className="text-[11px] text-muted-foreground">
                  Non-overlapping quantity ranges; leave final slab Max blank for unbounded (e.g. 51+).
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const lastMax =
                    pricingTiers.length > 0
                      ? pricingTiers[pricingTiers.length - 1]?.maxQuantity || 10
                      : 0;
                  setPricingTiers([
                    ...pricingTiers,
                    {
                      minQuantity: lastMax + 1,
                      maxQuantity: null,
                      unitPrice: Number(unitPrice) || 0,
                    },
                  ]);
                }}
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Add Slab
              </Button>
            </div>

            {tierValidationError && (
              <p className="text-[11px] text-rose-600">{tierValidationError}</p>
            )}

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
                    label="Max Qty (Blank=∞)"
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
                    label={`Slab Price (${currency})`}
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
        )}

        {!isEdit && type === "BUNDLE" && (
          <div className="space-y-2 p-3 rounded-lg border border-amber-500/30 bg-amber-500/5">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-amber-600" />
                  Bundle Components (Max Depth = 1)
                </h4>
                <p className="text-[11px] text-muted-foreground">
                  Only active non-bundle products/services are eligible. Estimated component value:{" "}
                  <strong>{formatCurrencyAmount(bundleEstimatedTotal, currency)}</strong>
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setBundleItems([
                    ...bundleItems,
                    {
                      productId: eligibleBundleChildren[0]?.id || "",
                      quantity: 1,
                      discountPercent: 0,
                    },
                  ])
                }
                disabled={eligibleBundleChildren.length === 0}
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Component
              </Button>
            </div>

            {bundleItems.map((bi, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-6">
                  <Select
                    label="Child Product/Service"
                    value={bi.productId}
                    onChange={(e) => {
                      const next = [...bundleItems];
                      next[idx] = { ...next[idx], productId: e.target.value };
                      setBundleItems(next);
                    }}
                  >
                    <option value="">Select component...</option>
                    {eligibleBundleChildren.map((child) => (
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
                    value={bi.quantity}
                    onChange={(e) => {
                      const next = [...bundleItems];
                      next[idx] = {
                        ...next[idx],
                        quantity: Math.max(1, Number(e.target.value) || 1),
                      };
                      setBundleItems(next);
                    }}
                  />
                </div>
                <div className="col-span-3">
                  <Input
                    label="Comp Disc %"
                    type="number"
                    min={0}
                    max={100}
                    value={bi.discountPercent ?? 0}
                    onChange={(e) => {
                      const next = [...bundleItems];
                      next[idx] = {
                        ...next[idx],
                        discountPercent: Math.max(
                          0,
                          Math.min(100, Number(e.target.value) || 0)
                        ),
                      };
                      setBundleItems(next);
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
                      setBundleItems(bundleItems.filter((_, i) => i !== idx))
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        <Input
          label="Tags (Comma Separated)"
          value={tagsText}
          onChange={(e) => setTagsText(e.target.value)}
          placeholder="enterprise, saas, gst-18"
        />

        <Textarea
          label="Commercial Description / Scope"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Specifications, SLAs, deliverables..."
        />

        <div className="flex justify-end gap-2 pt-3 border-t border-border">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={submitting}>
            {submitting
              ? "Saving..."
              : isEdit
                ? "Save Metadata"
                : "Create Catalog Item"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
