"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2, Package, Calculator, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  DEAL_STAGES_META,
  type CreateDealInput,
  type Deal,
  type DealPriority,
  type DealProductInput,
  type DealSource,
  type DealStage,
  type ForecastCategory,
} from "./types";
import { createDeal, updateDeal } from "./dealsService";
import { getCompaniesPaginated } from "../companies/companiesService";
import { getContactsPaginated } from "../contacts/contactsService";
import { calculateCpqPrice, getProductsPaginated } from "../products/productsService";
import { AsyncCrmLookupSelect } from "../components/AsyncCrmLookupSelect";
import { formatCurrencyAmount, formatEnumLabel } from "../utils/formatters";
import type { AssignableOwner, Company } from "../companies/types";
import type { Contact } from "../contacts/types";
import type { Product, QuoteCalculationSummary } from "../products/types";

interface DealFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialData?: Deal | null;
  companies?: Company[];
  contacts?: Contact[];
  owners: AssignableOwner[];
  productsCatalog?: Product[];
  canAssign: boolean;
  onSaved: (deal: Deal) => Promise<void> | void;
}

const CURRENCY_PRECISION: Record<string, number> = {
  USD: 2,
  EUR: 2,
  GBP: 2,
  INR: 2,
  AED: 2,
  SAR: 2,
  JPY: 0,
  KRW: 0,
  KWD: 3,
  BHD: 3,
  OMR: 3,
};

function calcProductLineTotal(
  quantity: number,
  unitPrice: number,
  discount: number,
  currency: string
): number {
  const precision = CURRENCY_PRECISION[currency.toUpperCase()] ?? 2;
  const factor = Math.pow(10, precision);
  const unitMinor = Math.round(unitPrice * factor);
  const lineMinor = Math.round(unitMinor * quantity * (1 - discount / 100));
  return Number((lineMinor / factor).toFixed(precision));
}

function calcProductsTotal(items: DealProductInput[], currency: string): number {
  const precision = CURRENCY_PRECISION[currency.toUpperCase()] ?? 2;
  const factor = Math.pow(10, precision);
  let totalMinor = 0;
  for (const item of items) {
    const unitMinor = Math.round((Number(item.unitPrice) || 0) * factor);
    const disc = Number(item.discount) || 0;
    const qty = Number(item.quantity) || 0;
    totalMinor += Math.round(unitMinor * qty * (1 - disc / 100));
  }
  return Number((totalMinor / factor).toFixed(precision));
}

export function DealFormModal({
  isOpen,
  onClose,
  initialData,
  companies = [],
  contacts = [],
  owners,
  productsCatalog = [],
  canAssign,
  onSaved,
}: DealFormModalProps) {
  const isEdit = Boolean(initialData);
  const isClosed =
    initialData?.status === "WON" || initialData?.status === "LOST";

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [stage, setStage] = useState<DealStage>("NEW");
  const [forecastCategory, setForecastCategory] =
    useState<ForecastCategory>("PIPELINE");
  const [amount, setAmount] = useState("10000");
  const [currency, setCurrency] = useState("USD");
  const [probability, setProbability] = useState("10");
  const [expectedCloseDate, setExpectedCloseDate] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [contactId, setContactId] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [priority, setPriority] = useState<DealPriority>("MEDIUM");
  const [source, setSource] = useState<DealSource>("INBOUND");
  const [nextStep, setNextStep] = useState("");
  const [strategicAccount, setStrategicAccount] = useState(false);
  const [tagsText, setTagsText] = useState("");
  const [products, setProducts] = useState<DealProductInput[]>([]);
  const [selectedCatalogId, setSelectedCatalogId] = useState("");
  const [selectedCatalogProduct, setSelectedCatalogProduct] =
    useState<Product | null>(null);
  const [cpqPreview, setCpqPreview] = useState<QuoteCalculationSummary | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialData) {
      setTitle(initialData.title || "");
      setDescription(initialData.description || "");
      setStage(initialData.stage || "NEW");
      setForecastCategory(initialData.forecastCategory || "PIPELINE");
      setAmount(String(initialData.amount ?? 0));
      setCurrency(initialData.currency || "USD");
      setProbability(String(initialData.probability ?? 10));
      setExpectedCloseDate(
        initialData.expectedCloseDate
          ? String(initialData.expectedCloseDate).slice(0, 10)
          : ""
      );
      setCompanyId(initialData.companyId || "");
      setContactId(initialData.contactId || "");
      setOwnerId(initialData.ownerId || "");
      setPriority(initialData.priority || "MEDIUM");
      setSource((initialData.source as DealSource) || "INBOUND");
      setNextStep(initialData.nextStep || "");
      setStrategicAccount(Boolean(initialData.strategicAccount));
      setTagsText((initialData.tags || []).join(", "));
      setProducts(
        (initialData.products || []).map((p) => ({
          ...(p.productId ? { productId: p.productId } : {}),
          name: p.name,
          ...(p.sku ? { sku: p.sku } : {}),
          quantity: p.quantity,
          unitPrice: p.unitPrice,
          discount: p.discount ?? 0,
          ...(p.description ? { description: p.description } : {}),
        }))
      );
    } else {
      setTitle("");
      setDescription("");
      setStage("NEW");
      setForecastCategory("PIPELINE");
      setAmount("10000");
      setCurrency("USD");
      setProbability("10");
      setExpectedCloseDate("");
      setCompanyId("");
      setContactId("");
      setOwnerId("");
      setPriority("MEDIUM");
      setSource("INBOUND");
      setNextStep("");
      setStrategicAccount(false);
      setTagsText("");
      setProducts([]);
    }
    setSelectedCatalogId("");
    setSelectedCatalogProduct(null);
    setCpqPreview(null);
  }, [isOpen, initialData]);

  const handleRunCpqPreview = async () => {
    const catalogLines = products.filter((p) => Boolean(p.productId));
    if (catalogLines.length === 0) {
      toast.info("Attach at least one catalog product to run CPQ GST & guardrail preview.");
      return;
    }
    setPreviewLoading(true);
    try {
      const calc = await calculateCpqPrice({
        lineItems: catalogLines.map((p) => ({
          productId: p.productId as string,
          quantity: Math.max(1, Number(p.quantity) || 1),
          requestedDiscountPercent: Number(p.discount ?? 0),
        })),
      });
      setCpqPreview(calc);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to preview CPQ pricing");
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleStageChange = (newStage: DealStage) => {
    setStage(newStage);
    const meta = DEAL_STAGES_META.find((m) => m.key === newStage);
    if (meta && !isEdit) {
      setProbability(String(meta.defaultProbability));
    }
  };

  const addProductFromCatalog = () => {
    const prod =
      selectedCatalogProduct ||
      productsCatalog.find((p) => (p.id || p._id) === selectedCatalogId);
    if (!prod) return;
    const nextList: DealProductInput[] = [
      ...products,
      {
        productId: prod.id || prod._id,
        name: prod.name,
        sku: prod.sku,
        quantity: 1,
        unitPrice: Number(prod.unitPrice) || 0,
        discount: 0,
        description: prod.description || undefined,
      },
    ];
    setProducts(nextList);
    setAmount(String(calcProductsTotal(nextList, currency)));
    setSelectedCatalogId("");
    setSelectedCatalogProduct(null);
  };

  const addCustomLineItem = () => {
    const nextList: DealProductInput[] = [
      ...products,
      { name: "Implementation / Service", quantity: 1, unitPrice: 1000, discount: 0 },
    ];
    setProducts(nextList);
    setAmount(String(calcProductsTotal(nextList, currency)));
  };

  const updateProductRow = (idx: number, patch: Partial<DealProductInput>) => {
    const nextList = products.map((item, i) =>
      i === idx ? { ...item, ...patch } : item
    );
    setProducts(nextList);
    if (nextList.length > 0) {
      setAmount(String(calcProductsTotal(nextList, currency)));
    }
  };

  const removeProductRow = (idx: number) => {
    const nextList = products.filter((_, i) => i !== idx);
    setProducts(nextList);
    if (nextList.length > 0) {
      setAmount(String(calcProductsTotal(nextList, currency)));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Deal title is required.");
      return;
    }

    const numericAmount =
      products.length > 0
        ? calcProductsTotal(products, currency)
        : Number(amount) || 0;

    const tags = Array.from(
      new Set(
        tagsText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
      )
    );

    const isEdit = Boolean(initialData);
    const payload: CreateDealInput = {
      title: title.trim(),
      ...(description.trim() ? { description: description.trim() } : {}),
      amount: numericAmount,
      currency: currency.toUpperCase(),
      probability: Math.max(0, Math.min(99, Number(probability) || 0)),
      ...(!isEdit ? { stage } : {}),
      forecastCategory,
      ...(expectedCloseDate
        ? { expectedCloseDate: new Date(expectedCloseDate).toISOString() }
        : {}),
      ...(companyId ? { companyId } : {}),
      ...(contactId ? { contactId } : {}),
      ...(!isEdit && canAssign && ownerId ? { ownerId } : {}),
      priority,
      source,
      ...(nextStep.trim() ? { nextStep: nextStep.trim() } : {}),
      strategicAccount,
      ...(tags.length > 0 ? { tags } : {}),
      ...(products.length > 0 ? { products } : {}),
    };

    setSubmitting(true);
    try {
      const saved =
        isEdit && initialData
          ? await updateDeal(initialData.id || initialData._id || "", payload)
          : await createDeal(payload);
      toast.success(isEdit ? "Deal updated successfully" : "Deal created successfully");
      await onSaved(saved);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save deal");
    } finally {
      setSubmitting(false);
    }
  };

  const openStages = DEAL_STAGES_META.filter((s) => !s.isTerminal);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? `Edit Deal — ${initialData?.title}` : "Create Opportunity / Deal"}
      description="Configure pipeline stage, company & contact links, forecast category, and line items."
      className="max-w-3xl max-h-[90vh] overflow-y-auto"
    >
      <form onSubmit={handleSubmit} className="space-y-5 pr-1">
        <div className="space-y-3">
          <Input
            label="Deal Title"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Acme Global Enterprise License"
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Stage"
              value={stage}
              disabled={isEdit || isClosed}
              onChange={(e) => handleStageChange(e.target.value as DealStage)}
            >
              {openStages.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label} ({s.defaultProbability}%)
                </option>
              ))}
              {isClosed && initialData && (
                <option value={initialData.stage}>{initialData.stage}</option>
              )}
            </Select>

            <Select
              label="Forecast Category"
              value={forecastCategory}
              onChange={(e) =>
                setForecastCategory(e.target.value as ForecastCategory)
              }
            >
              <option value="PIPELINE">Pipeline</option>
              <option value="BEST_CASE">Best Case</option>
              <option value="COMMIT">Commit</option>
            </Select>

            <Input
              label="Win Probability (%)"
              type="number"
              min={0}
              max={100}
              value={probability}
              onChange={(e) => setProbability(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label={
                products.length > 0
                  ? "Amount (Auto-Calculated from Products)"
                  : "Deal Amount"
              }
              type="number"
              min={0}
              step="0.01"
              required
              disabled={products.length > 0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <Select
              label="Currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              <option value="USD">USD</option>
              <option value="INR">INR</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
              <option value="AED">AED</option>
              <option value="SAR">SAR</option>
              <option value="JPY">JPY</option>
              <option value="KWD">KWD</option>
              <option value="BHD">BHD</option>
              <option value="OMR">OMR</option>
            </Select>
            <Input
              label="Expected Close Date"
              type="date"
              value={expectedCloseDate}
              onChange={(e) => setExpectedCloseDate(e.target.value)}
            />
          </div>
        </div>

        {/* Account & Contact Linkage */}
        <div className="space-y-3 pt-3 border-t border-border/60">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Account, Contact &amp; Ownership
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <AsyncCrmLookupSelect
              queryKeyPrefix="deal-form-companies"
              label="Company"
              placeholder="No company linked"
              searchPlaceholder="Search company..."
              value={companyId}
              selectedLabel={
                initialData?.company?.name ||
                companies.find((c) => (c.id || c._id) === companyId)?.name
              }
              fetchPage={async ({ page: p, limit: l, search: s }) => {
                const res = await getCompaniesPaginated({
                  page: p,
                  limit: l,
                  ...(s ? { search: s } : {}),
                });
                return {
                  items: res.data,
                  hasMore: Boolean(res.meta?.hasNextPage),
                };
              }}
              getOptionValue={(c) => c.id || c._id || ""}
              getOptionLabel={(c) => c.name}
              onChange={(nextId) => {
                setCompanyId(nextId);
                setContactId("");
              }}
            />

            <AsyncCrmLookupSelect
              queryKeyPrefix={`deal-form-contacts-${companyId || "all"}`}
              label="Primary Contact"
              placeholder="No contact linked"
              searchPlaceholder="Search contact..."
              value={contactId}
              selectedLabel={
                initialData?.contact
                  ? `${initialData.contact.firstName || ""} ${initialData.contact.lastName || ""}`.trim() ||
                  initialData.contact.email
                  : contacts.find((c) => (c.id || c._id) === contactId)?.email
              }
              fetchPage={async ({ page: p, limit: l, search: s }) => {
                const res = await getContactsPaginated({
                  page: p,
                  limit: l,
                  ...(companyId ? { companyId } : {}),
                  ...(s ? { search: s } : {}),
                });
                return {
                  items: res.data,
                  hasMore: Boolean(res.meta?.hasNextPage),
                };
              }}
              getOptionValue={(ct) => ct.id || ct._id || ""}
              getOptionLabel={(ct) =>
                `${ct.firstName} ${ct.lastName}`.trim() || ct.email
              }
              getOptionSubLabel={(ct) => ct.email}
              onChange={(nextId) => setContactId(nextId)}
            />

            {canAssign ? (
              <Select
                label="Deal Owner"
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
              >
                <option value="">Self (Current User)</option>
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
              <Input
                label="Deal Owner"
                disabled
                value="Self (Assigned automatically)"
              />
            )}
          </div>
        </div>

        {/* Commercial Attributes & Next Step */}
        <div className="space-y-3 pt-3 border-t border-border/60">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as DealPriority)}
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </Select>

            <Select
              label="Source"
              value={source}
              onChange={(e) => setSource(e.target.value as DealSource)}
            >
              <option value="INBOUND">Inbound</option>
              <option value="OUTBOUND">Outbound</option>
              <option value="REFERRAL">Referral</option>
              <option value="PARTNER">Partner</option>
              <option value="LEAD_CONVERSION">Lead Conversion</option>
              <option value="EXISTING_CUSTOMER">Existing Customer</option>
              <option value="EVENT">Event</option>
              <option value="OTHER">Other</option>
            </Select>

            <Input
              label="Tags (comma-separated)"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="enterprise, q4, cloud"
            />
          </div>

          <Input
            label="Concrete Next Step"
            value={nextStep}
            onChange={(e) => setNextStep(e.target.value)}
            placeholder="e.g. Send security compliance questionnaire before Friday"
          />

          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
            <input
              type="checkbox"
              checked={strategicAccount}
              onChange={(e) => setStrategicAccount(e.target.checked)}
              className="rounded border-input"
            />
            Mark as Strategic Account Deal (Executive Attention)
          </label>

          <Textarea
            label="Description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Commercial scope, deliverables, and stakeholder summary..."
          />
        </div>

        {/* Products & Line Items */}
        <div className="space-y-3 pt-3 border-t border-border/60">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Package className="h-3.5 w-3.5" />
              Products &amp; Services Line Items ({products.length})
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-64">
                <AsyncCrmLookupSelect
                  queryKeyPrefix="deal-form-products"
                  ariaLabel="Add product from catalog"
                  placeholder="Pick catalog product..."
                  searchPlaceholder="Search SKU or name..."
                  value={selectedCatalogId}
                  selectedLabel={selectedCatalogProduct?.name}
                  fetchPage={async ({ page: p, limit: l, search: s }) => {
                    const res = await getProductsPaginated({
                      page: p,
                      limit: l,
                      isActive: true,
                      ...(s ? { search: s } : {}),
                    });
                    return {
                      items: res.data,
                      hasMore: Boolean(res.meta?.hasNextPage),
                    };
                  }}
                  getOptionValue={(p) => p.id || p._id || ""}
                  getOptionLabel={(p) =>
                    `${p.name} [${p.sku}] — ${formatCurrencyAmount(p.unitPrice, p.currency || currency)} (${formatEnumLabel(p.billingCycle)})`
                  }
                  onChange={(pid, item) => {
                    setSelectedCatalogId(pid);
                    setSelectedCatalogProduct(item ?? null);
                  }}
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!selectedCatalogId}
                onClick={addProductFromCatalog}
              >
                Add Product
              </Button>
              {products.some((p) => Boolean(p.productId)) && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleRunCpqPreview()}
                  disabled={previewLoading}
                >
                  <Calculator className="h-3.5 w-3.5 mr-1" />
                  {previewLoading ? "Checking..." : "CPQ Preview"}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={addCustomLineItem}
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Custom Item
              </Button>
            </div>
          </div>

          {products.length > 0 && (
            <div className="space-y-2">
              {products.map((item, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 items-end p-2.5 rounded-lg border border-border bg-muted/20"
                >
                  <div className="col-span-4">
                    <Input
                      label="Name"
                      required
                      value={item.name}
                      onChange={(e) =>
                        updateProductRow(idx, { name: e.target.value })
                      }
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      label="Qty"
                      type="number"
                      min={0.001}
                      step="0.001"
                      required
                      value={item.quantity}
                      onChange={(e) =>
                        updateProductRow(idx, {
                          quantity: Math.max(0.001, Number(e.target.value) || 0.001),
                        })
                      }
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      label="Unit Price"
                      type="number"
                      min={0}
                      step="0.01"
                      required
                      value={item.unitPrice}
                      onChange={(e) =>
                        updateProductRow(idx, {
                          unitPrice: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      label="Disc %"
                      type="number"
                      min={0}
                      max={100}
                      value={item.discount ?? 0}
                      onChange={(e) =>
                        updateProductRow(idx, {
                          discount: Math.max(
                            0,
                            Math.min(100, Number(e.target.value) || 0)
                          ),
                        })
                      }
                    />
                  </div>
                  <div className="col-span-2 flex items-center justify-between gap-1 pb-1">
                    <span className="text-xs font-bold truncate">
                      {formatCurrencyAmount(
                        calcProductLineTotal(
                          item.quantity,
                          item.unitPrice,
                          item.discount ?? 0,
                          currency
                        ),
                        currency
                      )}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-rose-600 h-7 w-7 p-0"
                      onClick={() => removeProductRow(idx)}
                      aria-label="Remove product item"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {cpqPreview && (
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold">Authoritative CPQ &amp; Guardrail Preview</span>
                {cpqPreview.hasRejections ? (
                  <Badge variant="destructive" className="gap-1">
                    <AlertTriangle className="h-3 w-3" /> Floor Breach Rejected
                  </Badge>
                ) : cpqPreview.requiresManagerApproval ? (
                  <Badge variant="warning" className="gap-1">
                    <AlertTriangle className="h-3 w-3" /> Manager Discount Approval Needed
                  </Badge>
                ) : (
                  <Badge variant="success" className="gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Approved Guardrail
                  </Badge>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div>
                  Taxable:{" "}
                  <strong>
                    {formatCurrencyAmount(cpqPreview.totalTaxableAmount, currency)}
                  </strong>
                </div>
                <div>
                  Est. GST:{" "}
                  <strong>
                    {formatCurrencyAmount(cpqPreview.totalTaxAmount, currency)}
                  </strong>
                </div>
                <div>
                  With GST:{" "}
                  <strong>
                    {formatCurrencyAmount(cpqPreview.grandTotal, currency)}
                  </strong>
                </div>
                <div>
                  MRR / ARR:{" "}
                  <strong>
                    {formatCurrencyAmount(cpqPreview.totalMrr, currency)} /{" "}
                    {formatCurrencyAmount(cpqPreview.totalArr, currency)}
                  </strong>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-border sticky bottom-0 bg-card">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={submitting}>
            {submitting ? "Saving..." : isEdit ? "Save Changes" : "Create Deal"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
