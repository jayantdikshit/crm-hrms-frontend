"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, XCircle, FileText, AlertTriangle, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { formatCurrencyAmount, formatEnumLabel } from "@/features/crm/utils/formatters";
import type { PublicPortalQuotation } from "@/features/crm/quotations/types";

const DEFAULT_TENANT_ID = process.env.NEXT_PUBLIC_TENANT_ID || "demo";

export default function CustomerQuotationPortalPage() {
  const params = useParams<{ token: string }>();
  const token = Array.isArray(params?.token) ? params.token[0] : params?.token || "";

  const [quote, setQuote] = React.useState<PublicPortalQuotation | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [customerName, setCustomerName] = React.useState("");
  const [customerEmail, setCustomerEmail] = React.useState("");
  const [signature, setSignature] = React.useState("");
  const [rejectionReason, setRejectionReason] = React.useState("");
  const [submittingAction, setSubmittingAction] = React.useState<"ACCEPT" | "REJECT" | null>(null);
  const [submittedNotice, setSubmittedNotice] = React.useState<string | null>(null);

  const loadPortalQuote = React.useCallback(async () => {
    if (!token) {
      setErrorMessage("Missing portal proposal token.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/quotes/portal/${encodeURIComponent(token)}`, {
        method: "GET",
        headers: {
          "X-Tenant-Id": DEFAULT_TENANT_ID,
        },
        cache: "no-store",
      });
      const json = (await res.json()) as {
        message?: string;
        error?: { message?: string | string[] };
        data?: PublicPortalQuotation;
      } & Partial<PublicPortalQuotation>;

      if (!res.ok) {
        const errMsg = Array.isArray(json?.error?.message)
          ? json.error.message.join(", ")
          : json?.error?.message ?? json?.message;
        setErrorMessage(
          errMsg || "This quotation proposal link is invalid, revoked, or expired.",
        );
        setQuote(null);
        return;
      }

      const payload = (json?.data ?? json) as PublicPortalQuotation;
      setQuote(payload);
    } catch {
      setErrorMessage("Unable to connect to quotation portal service.");
      setQuote(null);
    } finally {
      setLoading(false);
    }
  }, [token]);

  React.useEffect(() => {
    void loadPortalQuote();
  }, [loadPortalQuote]);

  const submitResponse = async (action: "ACCEPT" | "REJECT") => {
    if (action === "ACCEPT" && (!customerName.trim() || !signature.trim())) {
      setErrorMessage("Please enter your full name and digital signature to accept.");
      return;
    }
    if (action === "REJECT" && rejectionReason.trim().length < 3) {
      setErrorMessage("Please provide a brief reason for declining this proposal.");
      return;
    }

    setErrorMessage(null);
    setSubmittingAction(action);
    try {
      const res = await fetch(
        `/api/quotes/portal/${encodeURIComponent(token)}/respond`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Tenant-Id": DEFAULT_TENANT_ID,
          },
          body: JSON.stringify({
            action,
            ...(customerName.trim()
              ? { customerName: customerName.trim() }
              : {}),
            ...(customerEmail.trim()
              ? { customerEmail: customerEmail.trim() }
              : {}),
            ...(action === "ACCEPT"
              ? { digitalSignatureName: signature.trim() || customerName.trim() }
              : { rejectionReason: rejectionReason.trim() }),
          }),
        },
      );
      const data = (await res.json()) as {
        success?: boolean;
        message?: string;
        error?: { message?: string | string[] };
        status?: string;
      };
      if (!res.ok) {
        const errMsg = Array.isArray(data?.error?.message)
          ? data.error.message.join(", ")
          : data?.error?.message ?? data?.message;
        setErrorMessage(
          errMsg || "Unable to submit quotation response. Please contact sales.",
        );
        return;
      }
      setSubmittedNotice(
        data?.message ||
          (action === "ACCEPT"
            ? "Quotation accepted successfully."
            : "Quotation declined."),
      );
      await loadPortalQuote();
    } catch {
      setErrorMessage("Network error while submitting quotation response.");
    } finally {
      setSubmittingAction(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-muted/20 flex items-center justify-center p-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Loading commercial quotation...
        </div>
      </div>
    );
  }

  if (!quote) {
    return (
      <div className="min-h-screen bg-muted/20 flex items-center justify-center p-6">
        <Card className="max-w-lg w-full border-amber-500/30">
          <CardContent className="p-6 text-center space-y-3">
            <AlertTriangle className="h-10 w-10 text-amber-500 mx-auto" />
            <h1 className="text-lg font-bold">Proposal Link Unavailable</h1>
            <p className="text-xs text-muted-foreground">
              {errorMessage || "This quotation link may have expired or been superseded."}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const canRespond = quote.status === "SENT" || quote.status === "VIEWED";

  return (
    <div className="min-h-screen bg-muted/20 py-10 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <Card>
          <CardHeader className="border-b border-border/60">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <FileText className="h-6 w-6 text-primary" />
                <div>
                  <CardTitle className="text-xl">
                    {quote.quoteNumber} (Rev v{quote.revisionNumber})
                  </CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {quote.title || "Commercial Proposal"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  variant={
                    quote.status === "ACCEPTED"
                      ? "success"
                      : quote.status === "REJECTED" || quote.status === "EXPIRED"
                        ? "destructive"
                        : "info"
                  }
                >
                  {formatEnumLabel(quote.status)}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  Valid until {new Date(quote.expiryDate).toLocaleDateString()}
                </span>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-6 space-y-6">
            {submittedNotice && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 font-medium">
                {submittedNotice}
              </div>
            )}
            {errorMessage && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 font-medium">
                {errorMessage}
              </div>
            )}

            <div className="overflow-x-auto border rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 border-b">
                  <tr className="text-left">
                    <th className="p-2.5 font-semibold">Item</th>
                    <th className="p-2.5 text-right font-semibold">Qty</th>
                    <th className="p-2.5 text-right font-semibold">Unit Price</th>
                    <th className="p-2.5 text-right font-semibold">Discount</th>
                    <th className="p-2.5 text-right font-semibold">GST</th>
                    <th className="p-2.5 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {quote.items.map((item, idx) => (
                    <tr key={`${item.sku}-${idx}`} className="border-b last:border-b-0">
                      <td className="p-2.5">
                        <div className="font-semibold">{item.name}</div>
                        <div className="text-[11px] text-muted-foreground">SKU: {item.sku}</div>
                      </td>
                      <td className="p-2.5 text-right">{item.quantity}</td>
                      <td className="p-2.5 text-right">
                        {formatCurrencyAmount(item.unitPrice, quote.currency)}
                      </td>
                      <td className="p-2.5 text-right">
                        {item.discountPercent}% ({formatCurrencyAmount(item.discountAmount, quote.currency)})
                      </td>
                      <td className="p-2.5 text-right">
                        <div>
                          {item.taxRate}% ({formatCurrencyAmount(item.totalTaxAmount, quote.currency)})
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {quote.isInterState
                            ? `IGST ${formatCurrencyAmount(item.igstAmount, quote.currency)}`
                            : `CGST ${formatCurrencyAmount(item.cgstAmount, quote.currency)} + SGST ${formatCurrencyAmount(item.sgstAmount, quote.currency)}`}
                        </div>
                      </td>
                      <td className="p-2.5 text-right font-semibold">
                        {formatCurrencyAmount(item.lineGrandTotal, quote.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-3 text-xs">
                {quote.termsAndConditions && (
                  <div>
                    <h3 className="font-semibold text-foreground mb-1">Terms &amp; Conditions</h3>
                    <p className="text-muted-foreground whitespace-pre-line">
                      {quote.termsAndConditions}
                    </p>
                  </div>
                )}
                {quote.notes && (
                  <div>
                    <h3 className="font-semibold text-foreground mb-1">Commercial Notes</h3>
                    <p className="text-muted-foreground whitespace-pre-line">{quote.notes}</p>
                  </div>
                )}
              </div>

              <div className="rounded-lg border p-4 space-y-1.5 text-xs bg-muted/20">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span>{formatCurrencyAmount(quote.subtotalAmount, quote.currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total Discount</span>
                  <span className="text-emerald-600">
                    - {formatCurrencyAmount(quote.totalDiscountAmount, quote.currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Taxable Amount</span>
                  <span>{formatCurrencyAmount(quote.taxableAmount, quote.currency)}</span>
                </div>
                {quote.isInterState ? (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">IGST</span>
                    <span>{formatCurrencyAmount(quote.igstAmount, quote.currency)}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">CGST</span>
                      <span>{formatCurrencyAmount(quote.cgstAmount, quote.currency)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">SGST</span>
                      <span>{formatCurrencyAmount(quote.sgstAmount, quote.currency)}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between border-t pt-2 font-bold text-sm">
                  <span>Grand Total</span>
                  <span>{formatCurrencyAmount(quote.grandTotal, quote.currency)}</span>
                </div>
              </div>
            </div>

            {canRespond && (
              <div className="border-t pt-5 space-y-4">
                <h2 className="text-sm font-bold">Customer Acceptance / Response</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Authorized Signatory Name"
                    placeholder="Full name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />
                  <Input
                    label="Corporate Email (optional)"
                    type="email"
                    placeholder="signatory@company.com"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Digital Signature (required to accept)"
                    placeholder="Type full name as electronic signature"
                    value={signature}
                    onChange={(e) => setSignature(e.target.value)}
                  />
                  <Textarea
                    label="Decline Reason (required to reject)"
                    placeholder="Optional notes or reason if declining..."
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                  />
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="text-rose-600"
                    disabled={submittingAction !== null}
                    onClick={() => void submitResponse("REJECT")}
                  >
                    <XCircle className="h-4 w-4 mr-1.5" />
                    {submittingAction === "REJECT" ? "Submitting..." : "Decline Proposal"}
                  </Button>
                  <Button
                    type="button"
                    disabled={submittingAction !== null}
                    onClick={() => void submitResponse("ACCEPT")}
                  >
                    <CheckCircle2 className="h-4 w-4 mr-1.5" />
                    {submittingAction === "ACCEPT" ? "Confirming..." : "Accept & Sign"}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
