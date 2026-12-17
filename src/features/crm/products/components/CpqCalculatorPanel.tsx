"use client";

import * as React from "react";
import { Calculator, Plus, Trash2, AlertTriangle, CheckCircle2, XCircle, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/textarea";
import {
  calculateCpqPrice,
  createDiscountApprovalRequest,
} from "../productsService";
import { formatCurrencyAmount, formatEnumLabel } from "../../utils/formatters";
import type {
  CalculatedQuoteLineItem,
  Product,
  QuoteCalculationSummary,
  QuoteLineItemInput,
} from "../types";

interface CpqCalculatorPanelProps {
  activeCatalog: Product[];
  onApprovalRequested?: () => Promise<void> | void;
}

const INDIAN_STATES = [
  "MH",
  "DL",
  "KA",
  "TN",
  "GJ",
  "UP",
  "HR",
  "TS",
  "WB",
  "RJ",
  "PB",
  "KL",
] as const;

export function CpqCalculatorPanel({
  activeCatalog,
  onApprovalRequested,
}: CpqCalculatorPanelProps) {
  const [lineItems, setLineItems] = React.useState<QuoteLineItemInput[]>([]);
  const [sellerState, setSellerState] = React.useState("DL");
  const [buyerState, setBuyerState] = React.useState("MH");
  const [calculating, setCalculating] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<QuoteCalculationSummary | null>(null);

  const [approvalTarget, setApprovalTarget] =
    React.useState<CalculatedQuoteLineItem | null>(null);
  const [requestReason, setRequestReason] = React.useState("");
  const [submittingApproval, setSubmittingApproval] = React.useState(false);

  React.useEffect(() => {
    if (lineItems.length === 0 && activeCatalog.length > 0) {
      setLineItems([
        {
          productId: activeCatalog[0].id,
          quantity: 1,
          requestedDiscountPercent: 0,
        },
      ]);
    }
  }, [activeCatalog, lineItems.length]);

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (lineItems.length === 0 || lineItems.some((l) => !l.productId)) {
      setError("Please add at least one active catalog product or service.");
      return;
    }

    setCalculating(true);
    try {
      const calc = await calculateCpqPrice({
        lineItems: lineItems.map((l) => ({
          productId: l.productId,
          quantity: Math.max(0.001, Number(l.quantity) || 1),
          requestedDiscountPercent: Math.max(
            0,
            Math.min(100, Number(l.requestedDiscountPercent) || 0)
          ),
        })),
        sellerState,
        buyerState,
      });
      setResult(calc);
    } catch (err) {
      setResult(null);
      setError(
        err instanceof Error ? err.message : "CPQ calculation failed"
      );
    } finally {
      setCalculating(false);
    }
  };

  const handleSubmitDiscountRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvalTarget || !requestReason.trim()) return;
    setSubmittingApproval(true);
    try {
      const created = await createDiscountApprovalRequest({
        productId: approvalTarget.productId,
        quantity: approvalTarget.quantity,
        requestedDiscountPercent: approvalTarget.requestedDiscountPercent,
        requestReason: requestReason.trim(),
      });
      toast.success(`Discount approval request ${created.requestNumber} submitted`);
      setApprovalTarget(null);
      setRequestReason("");
      await onApprovalRequested?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to submit discount request"
      );
    } finally {
      setSubmittingApproval(false);
    }
  };

  const displayCurrency =
    activeCatalog.find((p) => p.id === lineItems[0]?.productId)?.currency || "INR";

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-3 border-b border-border">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <Calculator className="h-4 w-4 text-primary" />
            Authoritative CPQ Quote Price, Tier, Guardrail &amp; GST Engine
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <form onSubmit={handleCalculate} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Select
                label="Seller State (GST Origin)"
                value={sellerState}
                onChange={(e) => setSellerState(e.target.value)}
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </Select>
              <Select
                label="Buyer State (GST Destination)"
                value={buyerState}
                onChange={(e) => setBuyerState(e.target.value)}
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st} ({st === sellerState ? "Intra-State CGST+SGST" : "Inter-State IGST"})
                  </option>
                ))}
              </Select>
              <div className="flex items-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  disabled={activeCatalog.length === 0}
                  onClick={() =>
                    setLineItems([
                      ...lineItems,
                      {
                        productId: activeCatalog[0]?.id || "",
                        quantity: 1,
                        requestedDiscountPercent: 0,
                      },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Line Item
                </Button>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-600">
                {error}
              </div>
            )}

            <div className="space-y-2">
              {lineItems.map((line, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 items-end p-2.5 rounded-lg border border-border bg-muted/20"
                >
                  <div className="col-span-12 sm:col-span-6">
                    <Select
                      label="Catalog Item"
                      value={line.productId}
                      onChange={(e) => {
                        const next = [...lineItems];
                        next[idx] = { ...next[idx], productId: e.target.value };
                        setLineItems(next);
                      }}
                    >
                      <option value="">Select active product/service...</option>
                      {activeCatalog.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.sku}) —{" "}
                          {formatCurrencyAmount(p.unitPrice, p.currency)} [{p.type}]
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="col-span-5 sm:col-span-2">
                    <Input
                      label="Qty"
                      type="number"
                      min={0.001}
                      step="0.001"
                      value={line.quantity}
                      onChange={(e) => {
                        const next = [...lineItems];
                        next[idx] = {
                          ...next[idx],
                          quantity: Math.max(0.001, Number(e.target.value) || 0.001),
                        };
                        setLineItems(next);
                      }}
                    />
                  </div>
                  <div className="col-span-5 sm:col-span-3">
                    <Input
                      label="Discount %"
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={line.requestedDiscountPercent ?? 0}
                      onChange={(e) => {
                        const next = [...lineItems];
                        next[idx] = {
                          ...next[idx],
                          requestedDiscountPercent: Math.max(
                            0,
                            Math.min(100, Number(e.target.value) || 0)
                          ),
                        };
                        setLineItems(next);
                      }}
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1 pb-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-8 w-8 p-0 text-rose-600"
                      onClick={() =>
                        setLineItems(lineItems.filter((_, i) => i !== idx))
                      }
                      disabled={lineItems.length <= 1}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={calculating} className="gap-1.5">
                <Calculator className="h-3.5 w-3.5" />
                {calculating ? "Calculating..." : "Calculate Authoritative CPQ Total"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {result && (
        <Card className="border-primary/20">
          <CardHeader className="pb-3 border-b border-border flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm font-bold">CPQ Calculation Breakdown</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              {result.hasRejections ? (
                <Badge variant="destructive" className="gap-1">
                  <XCircle className="h-3 w-3" /> Floor / Max Discount Breach
                </Badge>
              ) : result.requiresManagerApproval ? (
                <Badge variant="warning" className="gap-1">
                  <AlertTriangle className="h-3 w-3" /> Manager Approval Required
                </Badge>
              ) : (
                <Badge variant="success" className="gap-1">
                  <CheckCircle2 className="h-3 w-3" /> Guardrail Approved
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="pt-4 space-y-4 text-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="border-b border-border text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2 px-2">Item</th>
                    <th className="py-2 px-2">Qty</th>
                    <th className="py-2 px-2">Tier Unit Price</th>
                    <th className="py-2 px-2">After Disc</th>
                    <th className="py-2 px-2">Taxable</th>
                    <th className="py-2 px-2">GST</th>
                    <th className="py-2 px-2">MRR / ARR</th>
                    <th className="py-2 px-2">Guardrail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {result.lineItems.map((li) => (
                    <tr key={li.productId}>
                      <td className="py-2.5 px-2">
                        <div className="font-semibold">{li.name}</div>
                        <div className="text-[10px] text-muted-foreground font-mono">
                          {li.sku} • {li.type}
                        </div>
                      </td>
                      <td className="py-2.5 px-2">{li.quantity}</td>
                      <td className="py-2.5 px-2">
                        {formatCurrencyAmount(li.effectiveUnitPrice, displayCurrency)}
                        {li.effectiveUnitPrice !== li.baseUnitPrice && (
                          <div className="text-[10px] text-emerald-600">
                            Tier slab (base{" "}
                            {formatCurrencyAmount(li.baseUnitPrice, displayCurrency)})
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2">
                        {formatCurrencyAmount(
                          li.guardrail.unitPriceAfterDiscount,
                          displayCurrency
                        )}{" "}
                        ({li.requestedDiscountPercent}%)
                      </td>
                      <td className="py-2.5 px-2">
                        {formatCurrencyAmount(li.gst.taxableAmount, displayCurrency)}
                      </td>
                      <td className="py-2.5 px-2">
                        {formatCurrencyAmount(li.gst.totalTax, displayCurrency)}{" "}
                        <span className="text-[10px] text-muted-foreground">
                          ({li.gst.isInterState ? `IGST ${li.gst.igstRate}%` : `CGST ${li.gst.cgstRate}%+SGST ${li.gst.sgstRate}%`})
                        </span>
                      </td>
                      <td className="py-2.5 px-2">
                        {li.mrr > 0
                          ? `${formatCurrencyAmount(li.mrr, displayCurrency)} / ${formatCurrencyAmount(li.arr, displayCurrency)}`
                          : "One-Time"}
                      </td>
                      <td className="py-2.5 px-2 space-y-1">
                        <Badge
                          variant={
                            li.guardrail.status === "APPROVED"
                              ? "success"
                              : li.guardrail.status === "MANAGER_APPROVAL_REQUIRED"
                                ? "warning"
                                : "destructive"
                          }
                        >
                          {formatEnumLabel(li.guardrail.status)}
                        </Badge>
                        {li.guardrail.reason && (
                          <p className="text-[10px] text-muted-foreground max-w-[200px]">
                            {li.guardrail.reason}
                          </p>
                        )}
                        {li.guardrail.status === "MANAGER_APPROVAL_REQUIRED" && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 text-[10px]"
                            onClick={() => {
                              setApprovalTarget(li);
                              setRequestReason("");
                            }}
                          >
                            <Send className="h-3 w-3 mr-1" /> Request Approval
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 p-3 rounded-lg bg-muted/30 border border-border">
              <div>
                <span className="text-muted-foreground">Base Total</span>
                <p className="font-bold">
                  {formatCurrencyAmount(result.totalBaseAmount, displayCurrency)}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">Discount</span>
                <p className="font-bold text-amber-600">
                  -{formatCurrencyAmount(result.totalDiscountAmount, displayCurrency)}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">CGST + SGST / IGST</span>
                <p className="font-bold">
                  {formatCurrencyAmount(result.totalTaxAmount, displayCurrency)}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">Grand Total</span>
                <p className="font-extrabold text-primary text-sm">
                  {formatCurrencyAmount(result.grandTotal, displayCurrency)}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">Monthly Recurring (MRR)</span>
                <p className="font-bold text-emerald-600">
                  {formatCurrencyAmount(result.totalMrr, displayCurrency)}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">Annual Recurring (ARR)</span>
                <p className="font-bold text-emerald-600">
                  {formatCurrencyAmount(result.totalArr, displayCurrency)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Modal
        isOpen={Boolean(approvalTarget)}
        onClose={() => setApprovalTarget(null)}
        title="Submit Discount Approval Request"
        description={
          approvalTarget
            ? `${approvalTarget.name} • ${approvalTarget.requestedDiscountPercent}% discount on ${approvalTarget.quantity} unit(s)`
            : undefined
        }
      >
        <form onSubmit={handleSubmitDiscountRequest} className="space-y-4">
          <Textarea
            label="Commercial Justification Reason"
            required
            value={requestReason}
            onChange={(e) => setRequestReason(e.target.value)}
            placeholder="Explain customer commitment, multi-year volume, or competitive rationale..."
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setApprovalTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={submittingApproval}>
              {submittingApproval ? "Submitting..." : "Submit Request"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
