"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { type ColumnDef } from "@tanstack/react-table";
import {
  Plus,
  Search,
  RefreshCw,
  Send,
  CheckCircle2,
  Trash2,
  Calculator,
  FileDown,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DataTable } from "@/components/tables/DataTable";
import { usePermissions } from "@/hooks/usePermissions";
import { useWorkspace } from "@/hooks/useWorkspace";
import { isCrmWorkspaceActive } from "@/lib/workspace/workspaceState";
import { crmKeys } from "@/features/crm/crmQueryKeys";
import {
  createQuotation,
  downloadQuotationPdf,
  getQuotations,
  reviewQuotationApproval,
  submitQuotationApproval,
  updateQuotationStatus,
} from "@/features/crm/quotations/quotationsService";
import {
  calculateCpqPrice,
  getActiveCatalogProducts,
} from "@/features/crm/products/productsService";
import { getContacts } from "@/features/crm/contacts/contactsService";
import { getDeals } from "@/features/crm/deals/dealsService";
import { formatCurrencyAmount, formatEnumLabel } from "@/features/crm/utils/formatters";
import type {
  CreateQuotationInput,
  CreateQuotationItemInput,
  Quotation,
  QuotationStatus,
} from "@/features/crm/quotations/types";
import type { QuoteCalculationSummary } from "@/features/crm/products/types";

const statusVariants: Record<
  QuotationStatus,
  "default" | "secondary" | "success" | "warning" | "destructive" | "info" | "purple"
> = {
  DRAFT: "secondary",
  PENDING_APPROVAL: "warning",
  APPROVED: "info",
  REJECTED: "destructive",
  SENT: "purple",
  VIEWED: "info",
  ACCEPTED: "success",
  DECLINED: "destructive",
  EXPIRED: "destructive",
  SUPERSEDED: "secondary",
  CANCELLED: "secondary",
};

const STATES = ["DL", "MH", "KA", "TN", "GJ", "UP", "HR", "TS", "WB"] as const;

export default function QuotationsPage() {
  const queryClient = useQueryClient();
  const {
    user,
    isSuperAdmin,
    crmScopeKey,
    productPricingScopeKey,
    quotations: quotePerms,
    contacts: contactPerms,
    deals: dealPerms,
    products: productPerms,
  } = usePermissions();
  const { effectiveWorkspace, canAccessCrmWorkspace, isResolvingWorkspace } =
    useWorkspace();
  const crmWorkspaceActive = isCrmWorkspaceActive({
    isSuperAdmin,
    canAccessCrmWorkspace,
    effectiveWorkspace,
  });
  const canQueryQuotations =
    Boolean(user?.id) && crmWorkspaceActive && (quotePerms.canView || isSuperAdmin);

  const [searchTerm, setSearchTerm] = React.useState("");
  const [isCreateModalOpen, setIsCreateModalOpen] = React.useState(false);

  const [title, setTitle] = React.useState("");
  const [contactId, setContactId] = React.useState("");
  const [dealId, setDealId] = React.useState("");
  const [currency, setCurrency] = React.useState("INR");
  const [sellerState, setSellerState] = React.useState("DL");
  const [buyerState, setBuyerState] = React.useState("MH");
  const [expiryDate, setExpiryDate] = React.useState(() =>
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );
  const [notes, setNotes] = React.useState("");
  const [items, setItems] = React.useState<CreateQuotationItemInput[]>([]);
  const [cpqPreview, setCpqPreview] =
    React.useState<QuoteCalculationSummary | null>(null);
  const [previewBusy, setPreviewBusy] = React.useState(false);

  const {
    data: quotes = [],
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: crmKeys.quotations(user?.id, crmScopeKey),
    queryFn: () => getQuotations(),
    enabled: canQueryQuotations,
  });

  const { data: activeProducts = [] } = useQuery({
    queryKey: crmKeys.quotationsProducts(user?.id, productPricingScopeKey),
    queryFn: () => getActiveCatalogProducts({ limit: 100 }).catch(() => []),
    enabled: canQueryQuotations && (productPerms.canView || isSuperAdmin),
  });

  const { data: contacts = [] } = useQuery({
    queryKey: crmKeys.quotationsContacts(user?.id, crmScopeKey),
    queryFn: () => getContacts({ limit: 100 }).catch(() => []),
    enabled: canQueryQuotations && (contactPerms.canView || isSuperAdmin),
  });

  const { data: deals = [] } = useQuery({
    queryKey: crmKeys.quotationsDeals(user?.id, crmScopeKey),
    queryFn: () => getDeals({ limit: 100 }).catch(() => []),
    enabled: canQueryQuotations && (dealPerms.canView || isSuperAdmin),
  });

  React.useEffect(() => {
    if (!isCreateModalOpen) return;
    if (items.length === 0 && activeProducts.length > 0) {
      setItems([
        { productId: activeProducts[0].id, quantity: 1, discountPercent: 0 },
      ]);
    }
    if (!contactId && contacts.length > 0) {
      setContactId(contacts[0].id);
    }
    setCpqPreview(null);
  }, [isCreateModalOpen, activeProducts, contacts, items.length, contactId]);

  const createMutation = useMutation({
    mutationFn: (payload: CreateQuotationInput) => createQuotation(payload),
    onSuccess: () => {
      toast.success("Quotation generated with authoritative catalog pricing & GST");
      setIsCreateModalOpen(false);
      setTitle("");
      setDealId("");
      setNotes("");
      setItems([]);
      setCpqPreview(null);
      queryClient.invalidateQueries({ queryKey: ["quotations"] });
    },
    onError: (err: Error) => {
      toast.error("Failed to create quotation", { description: err.message });
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: QuotationStatus }) =>
      updateQuotationStatus(id, status),
    onSuccess: () => {
      toast.success("Quotation status updated");
      queryClient.invalidateQueries({ queryKey: ["quotations"] });
    },
    onError: (err: Error) => {
      toast.error("Failed to update status", { description: err.message });
    },
  });

  const approvalMutation = useMutation({
    mutationFn: ({
      id,
      type,
      action,
    }: {
      id: string;
      type: "SUBMIT" | "REVIEW";
      action?: "APPROVE" | "REJECT";
    }) =>
      type === "SUBMIT"
        ? submitQuotationApproval(id)
        : reviewQuotationApproval(id, action || "APPROVE"),
    onSuccess: () => {
      toast.success("Approval workflow updated");
      queryClient.invalidateQueries({ queryKey: ["quotations"] });
    },
    onError: (err: Error) => {
      toast.error("Approval action failed", { description: err.message });
    },
  });

  const runPreview = async () => {
    if (items.length === 0 || items.some((i) => !i.productId)) {
      toast.error("Select valid catalog items first.");
      return;
    }
    setPreviewBusy(true);
    try {
      const calc = await calculateCpqPrice({
        lineItems: items.map((i) => ({
          productId: i.productId,
          quantity: Math.max(0.001, Number(i.quantity) || 1),
          requestedDiscountPercent: Number(i.discountPercent) || 0,
        })),
        sellerState,
        buyerState,
      });
      setCpqPreview(calc);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "CPQ preview failed");
    } finally {
      setPreviewBusy(false);
    }
  };

  const filtered = React.useMemo(() => {
    if (!searchTerm) return quotes;
    const term = searchTerm.toLowerCase();
    return quotes.filter(
      (q) =>
        q.title?.toLowerCase().includes(term) ||
        q.quoteNumber?.toLowerCase().includes(term) ||
        q.customerName?.toLowerCase().includes(term) ||
        `${q.contact?.firstName || ""} ${q.contact?.lastName || ""}`
          .toLowerCase()
          .includes(term)
    );
  }, [quotes, searchTerm]);

  const columns = React.useMemo<ColumnDef<Quotation>[]>(
    () => [
      {
        accessorKey: "quoteNumber",
        header: "Quote #",
        cell: ({ row }) => (
          <div>
            <div className="font-mono font-bold text-foreground">
              {row.original.quoteNumber || "Q-DRAFT"}
            </div>
            <div className="text-[10px] text-muted-foreground">
              Rev v{row.original.revisionNumber || row.original.revision || 1}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "title",
        header: "Proposal & Client",
        cell: ({ row }) => {
          const q = row.original;
          const contactLabel = q.contact
            ? `${q.contact.firstName} ${q.contact.lastName}`
            : q.customerName || "Contact";
          return (
            <div>
              <div className="font-semibold text-foreground">{q.title}</div>
              <div className="text-xs text-muted-foreground">
                {contactLabel}
                {q.deal ? ` • Deal: ${q.deal.title}` : ""} • {(q.items || []).length}{" "}
                item(s)
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "grandTotal",
        header: "Commercial Totals",
        cell: ({ row }) => {
          const q = row.original;
          const curr = q.currency || "INR";
          return (
            <div className="text-xs">
              <div className="font-bold text-foreground">
                {formatCurrencyAmount(q.grandTotal, curr)}
              </div>
              <div className="text-[10px] text-muted-foreground">
                GST: {formatCurrencyAmount(q.totalTaxAmount ?? q.taxAmount ?? 0, curr)}
                {(q.totalMrr ?? 0) > 0
                  ? ` • MRR: ${formatCurrencyAmount(q.totalMrr, curr)}`
                  : ""}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Lifecycle & Approval",
        cell: ({ row }) => {
          const s = row.original.status || "DRAFT";
          return (
            <div className="space-y-1">
              <Badge variant={statusVariants[s] || "secondary"}>
                {formatEnumLabel(s)}
              </Badge>
              {row.original.approvalStatus &&
                row.original.approvalStatus !== "NOT_REQUIRED" && (
                  <div className="text-[10px] text-muted-foreground">
                    Approval: {formatEnumLabel(row.original.approvalStatus)}
                  </div>
                )}
            </div>
          );
        },
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const q = row.original;
          const id = q.id || q._id || "";
          const canEdit = isSuperAdmin || quotePerms.canEdit;
          const canApprove = isSuperAdmin || quotePerms.canApprove;
          const canExport = isSuperAdmin || quotePerms.canExport;

          return (
            <div className="flex flex-wrap items-center gap-1">
              {canEdit &&
                q.status === "DRAFT" &&
                q.approvalStatus === "NOT_SUBMITTED" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() =>
                      approvalMutation.mutate({ id, type: "SUBMIT" })
                    }
                  >
                    <ShieldCheck className="h-3 w-3 mr-1" /> Submit Approval
                  </Button>
                )}
              {canApprove && q.approvalStatus === "PENDING_APPROVAL" && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs text-emerald-600"
                    onClick={() =>
                      approvalMutation.mutate({
                        id,
                        type: "REVIEW",
                        action: "APPROVE",
                      })
                    }
                  >
                    <CheckCircle2 className="h-3 w-3 mr-1" /> Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs text-rose-600"
                    onClick={() =>
                      approvalMutation.mutate({
                        id,
                        type: "REVIEW",
                        action: "REJECT",
                      })
                    }
                  >
                    <XCircle className="h-3 w-3 mr-1" /> Reject
                  </Button>
                </>
              )}
              {canEdit && (q.status === "DRAFT" || q.status === "APPROVED") && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => statusMutation.mutate({ id, status: "SENT" })}
                >
                  <Send className="h-3 w-3 mr-1" /> Mark Sent
                </Button>
              )}
              {canExport && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() =>
                    void downloadQuotationPdf(id, q.quoteNumber).catch((err) =>
                      toast.error(err instanceof Error ? err.message : "PDF failed")
                    )
                  }
                  title="Generate & Download PDF"
                >
                  <FileDown className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [statusMutation, approvalMutation, isSuperAdmin, quotePerms]
  );

  const canCreate = isSuperAdmin || quotePerms.canCreate;

  if (!crmWorkspaceActive && (isResolvingWorkspace || canAccessCrmWorkspace)) {
    return (
      <Card className="p-6 text-xs text-muted-foreground">
        Preparing CRM Quotations workspace…
      </Card>
    );
  }

  if (!crmWorkspaceActive || (!quotePerms.canView && !isSuperAdmin)) {
    return (
      <Card className="p-6">
        <CardTitle className="text-base">Access Restricted</CardTitle>
        <p className="text-xs text-muted-foreground mt-1">
          You require active CRM workspace access and <code>quotations.view</code> permission to view quotations.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Quotations &amp; CPQ Proposals Engine
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Authoritative catalog-linked proposals with backend tier pricing, Indian GST split, MRR/ARR, and multi-tier approvals.
          </p>
        </div>
        <div className="flex items-center gap-2">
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
          {canCreate && (
            <Button
              size="sm"
              onClick={() => setIsCreateModalOpen(true)}
              className="gap-1.5 font-medium shadow-sm"
            >
              <Plus className="h-4 w-4" />
              Create Quote
            </Button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 bg-card p-3 rounded-lg border border-border">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="search"
            placeholder="Search quotes by number, title, contact..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-9 w-full rounded-md border border-input bg-background pl-8 pr-3 text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
      </div>

      {isError && (
        <Card className="p-4 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-3 text-xs">
          <span className="text-destructive font-medium">
            {error instanceof Error ? error.message : "Failed to load quotations."}
          </span>
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            Retry
          </Button>
        </Card>
      )}

      <DataTable
        columns={columns}
        data={filtered}
        isLoading={isLoading}
        emptyMessage={
          isError
            ? "Unable to display quotations until the request succeeds."
            : "No quotations generated yet. Click 'Create Quote' to assemble a catalog-backed CPQ proposal."
        }
      />

      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Create Catalog-Backed CPQ Quotation"
        description="Server fetches authoritative unit price, tax rate, HSN/SAC, and MRR/ARR from the active Products Catalog."
        className="max-w-3xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!contactId) {
              toast.error("Please select a receiving contact.");
              return;
            }
            if (items.length === 0 || items.some((i) => !i.productId)) {
              toast.error("Each line item must select a valid catalog product.");
              return;
            }
            const selectedDeal = deals.find((d) => d.id === dealId);
            createMutation.mutate({
              ...(title.trim() ? { title: title.trim() } : {}),
              contactId,
              ...(dealId ? { dealId } : {}),
              ...(selectedDeal?.companyId ? { companyId: selectedDeal.companyId } : {}),
              expiryDate: new Date(`${expiryDate}T23:59:59.000Z`).toISOString(),
              currency,
              sellerState,
              buyerState,
              items,
              ...(notes.trim() ? { notes: notes.trim() } : {}),
            });
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Proposal Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Annual Enterprise CRM Subscription"
            />
            <Input
              label="Expiry Date"
              type="date"
              required
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Receiving Contact"
              required
              value={contactId}
              onChange={(e) => setContactId(e.target.value)}
            >
              <option value="">Select contact...</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.firstName} {c.lastName} ({c.email})
                </option>
              ))}
            </Select>

            <Select
              label="Linked Deal (Optional)"
              value={dealId}
              onChange={(e) => setDealId(e.target.value)}
            >
              <option value="">No linked deal</option>
              {deals.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({formatCurrencyAmount(d.amount, d.currency)})
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Select
              label="Currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              <option value="INR">INR</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
            </Select>
            <Select
              label="Seller State"
              value={sellerState}
              onChange={(e) => setSellerState(e.target.value)}
            >
              {STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
            <Select
              label="Buyer State"
              required
              value={buyerState}
              onChange={(e) => setBuyerState(e.target.value)}
            >
              {STATES.map((s) => (
                <option key={s} value={s}>
                  {s} ({s === sellerState ? "CGST+SGST" : "IGST"})
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-2 border-t border-b border-border py-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">Catalog Line Items</span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void runPreview()}
                  disabled={previewBusy || activeProducts.length === 0}
                >
                  <Calculator className="h-3.5 w-3.5 mr-1" />
                  {previewBusy ? "Calculating..." : "CPQ Preview"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={activeProducts.length === 0}
                  onClick={() =>
                    setItems([
                      ...items,
                      {
                        productId: activeProducts[0]?.id || "",
                        quantity: 1,
                        discountPercent: 0,
                      },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Item
                </Button>
              </div>
            </div>

            {items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-6">
                  <Select
                    label="Catalog Product / Service"
                    required
                    value={item.productId}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], productId: e.target.value };
                      setItems(next);
                    }}
                  >
                    <option value="">Select catalog item...</option>
                    {activeProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} [{p.sku}] — {formatCurrencyAmount(p.unitPrice, p.currency)} ({p.taxRate}% GST)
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
                    step="0.5"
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
                    disabled={items.length <= 1}
                    onClick={() => setItems(items.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}

            {cpqPreview && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-2.5 rounded-lg bg-primary/5 border border-primary/20 text-[11px]">
                <div>
                  Taxable:{" "}
                  <strong>{formatCurrencyAmount(cpqPreview.totalTaxableAmount, currency)}</strong>
                </div>
                <div>
                  GST: <strong>{formatCurrencyAmount(cpqPreview.totalTaxAmount, currency)}</strong>
                </div>
                <div>
                  Grand Total:{" "}
                  <strong>{formatCurrencyAmount(cpqPreview.grandTotal, currency)}</strong>
                </div>
                <div>
                  MRR: <strong>{formatCurrencyAmount(cpqPreview.totalMrr, currency)}</strong>
                </div>
                <div>
                  ARR: <strong>{formatCurrencyAmount(cpqPreview.totalArr, currency)}</strong>
                </div>
              </div>
            )}
          </div>

          <Textarea
            label="Commercial Notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Delivery SLAs, payment milestones..."
          />

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsCreateModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Generating..." : "Generate Quote"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
