"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
  Pencil,
  Mail,
  GitBranch,
  Copy,
  CalendarClock,
  ShoppingCart,
  Eye,
  Ban,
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
  convertQuotationToOrder,
  createQuotation,
  deleteQuotation,
  downloadQuotationPdf,
  duplicateQuotation,
  extendQuotationValidity,
  getQuotationActivities,
  getQuotationById,
  getQuotationEmails,
  getQuotationRevisions,
  getQuotationsPaginated,
  resendQuotationEmail,
  reviewQuotationApproval,
  sendQuotationEmail,
  spawnQuotationRevision,
  submitQuotationApproval,
  updateQuotation,
  updateQuotationStatus,
} from "@/features/crm/quotations/quotationsService";
import {
  calculateCpqPrice,
  getProductsPaginated,
} from "@/features/crm/products/productsService";
import { getContactsPaginated } from "@/features/crm/contacts/contactsService";
import { getDealsPaginated } from "@/features/crm/deals/dealsService";
import { AsyncCrmLookupSelect } from "@/features/crm/components/AsyncCrmLookupSelect";
import { useCrmSearchParamsSync } from "@/features/crm/hooks/useCrmUrlSync";
import {
  ORG_SEARCH_DEBOUNCE_MS,
  normalizeSearchTerm,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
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
  EXPIRED: "destructive",
  SUPERSEDED: "secondary",
  CANCELLED: "secondary",
};

const STATES = ["DL", "MH", "KA", "TN", "GJ", "UP", "HR", "TS", "WB"] as const;

function QuotationsPageContent() {
  const router = useRouter();
  const urlSearchParams = useSearchParams();
  const queryClient = useQueryClient();
  const {
    user,
    isSuperAdmin,
    crmScopeKey,
    quotationApprovalTierCeiling,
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

  const [searchTerm, setSearchTerm] = React.useState(
    () => urlSearchParams.get("search") ?? "",
  );
  const [statusFilter, setStatusFilter] = React.useState<string>(
    () => urlSearchParams.get("status") ?? "ALL",
  );
  const [page, setPage] = React.useState(
    () => Math.max(1, Number(urlSearchParams.get("page")) || 1),
  );
  const [debouncedSearch] = useDebouncedValue(
    searchTerm,
    ORG_SEARCH_DEBOUNCE_MS,
    {
      normalize: normalizeSearchTerm,
      onSettledChange: () => setPage(1),
    },
  );

  useCrmSearchParamsSync({
    search: debouncedSearch || undefined,
    status: statusFilter !== "ALL" ? statusFilter : undefined,
    page: page > 1 ? page : undefined,
  });

  const [isFormModalOpen, setIsFormModalOpen] = React.useState(false);
  const [editingQuote, setEditingQuote] = React.useState<Quotation | null>(null);

  const [title, setTitle] = React.useState("");
  const [contactId, setContactId] = React.useState("");
  const [contactLabel, setContactLabel] = React.useState("");
  const [dealId, setDealId] = React.useState("");
  const [dealLabel, setDealLabel] = React.useState("");
  const [dealCompanyId, setDealCompanyId] = React.useState("");
  const [currency, setCurrency] = React.useState("INR");
  const [sellerState, setSellerState] = React.useState("DL");
  const [buyerState, setBuyerState] = React.useState("MH");
  const [expiryDate, setExpiryDate] = React.useState(() =>
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  );
  const [notes, setNotes] = React.useState("");
  const [termsAndConditions, setTermsAndConditions] = React.useState("");
  const [items, setItems] = React.useState<CreateQuotationItemInput[]>([]);
  const [cpqPreview, setCpqPreview] =
    React.useState<QuoteCalculationSummary | null>(null);
  const [previewBusy, setPreviewBusy] = React.useState(false);

  const [detailQuoteId, setDetailQuoteId] = React.useState<string | null>(null);
  const [sendTargetQuote, setSendTargetQuote] = React.useState<Quotation | null>(null);
  const [sendRecipientEmail, setSendRecipientEmail] = React.useState("");
  const [sendSubject, setSendSubject] = React.useState("");
  const [sendCustomMessage, setSendCustomMessage] = React.useState("");

  const [revisionTargetQuote, setRevisionTargetQuote] = React.useState<Quotation | null>(null);
  const [revisionReason, setRevisionReason] = React.useState("");
  const [revisionNotes, setRevisionNotes] = React.useState("");

  const [validityTargetQuote, setValidityTargetQuote] = React.useState<Quotation | null>(null);
  const [newExpiryDate, setNewExpiryDate] = React.useState("");
  const [validityReason, setValidityReason] = React.useState("");

  const [convertTargetQuote, setConvertTargetQuote] = React.useState<Quotation | null>(null);
  const [expectedDeliveryDate, setExpectedDeliveryDate] = React.useState("");
  const [orderNotes, setOrderNotes] = React.useState("");
  const [billingAddress, setBillingAddress] = React.useState("");
  const [shippingAddress, setShippingAddress] = React.useState("");

  const [deleteTargetQuote, setDeleteTargetQuote] = React.useState<Quotation | null>(null);
  const [cancelTargetQuote, setCancelTargetQuote] = React.useState<Quotation | null>(null);
  const [rejectTargetQuote, setRejectTargetQuote] = React.useState<Quotation | null>(null);
  const [rejectReason, setRejectReason] = React.useState("");

  const {
    data: pagedResult,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: [
      ...crmKeys.quotations(user?.id, crmScopeKey),
      page,
      statusFilter,
      debouncedSearch,
    ],
    queryFn: () =>
      getQuotationsPaginated({
        page,
        limit: 20,
        ...(statusFilter !== "ALL" ? { status: statusFilter } : {}),
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
      }),
    enabled: canQueryQuotations,
  });

  const quotes = pagedResult?.data ?? [];
  const meta = pagedResult?.meta;

  const { data: detailQuote, isLoading: loadingDetail } = useQuery({
    queryKey: ["quotation-detail", user?.id ?? null, crmScopeKey, detailQuoteId],
    enabled: canQueryQuotations && Boolean(detailQuoteId),
    queryFn: () => getQuotationById(detailQuoteId!),
  });

  const { data: detailRevisions = [] } = useQuery({
    queryKey: ["quotation-revisions", user?.id ?? null, crmScopeKey, detailQuoteId],
    enabled: canQueryQuotations && Boolean(detailQuoteId),
    queryFn: () => getQuotationRevisions(detailQuoteId!).catch(() => []),
  });

  const { data: detailEmails = [] } = useQuery({
    queryKey: ["quotation-emails", user?.id ?? null, crmScopeKey, detailQuoteId],
    enabled: canQueryQuotations && Boolean(detailQuoteId),
    queryFn: () => getQuotationEmails(detailQuoteId!).catch(() => []),
  });

  const { data: detailActivities = [] } = useQuery({
    queryKey: ["quotation-activities", user?.id ?? null, crmScopeKey, detailQuoteId],
    enabled: canQueryQuotations && Boolean(detailQuoteId),
    queryFn: () => getQuotationActivities(detailQuoteId!).catch(() => []),
  });

  const openCreateModal = React.useCallback(() => {
    setEditingQuote(null);
    setTitle("");
    setContactId("");
    setContactLabel("");
    setDealId("");
    setDealLabel("");
    setDealCompanyId("");
    setCurrency("INR");
    setSellerState("DL");
    setBuyerState("MH");
    setExpiryDate(new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
    setNotes("");
    setTermsAndConditions("");
    setItems([{ productId: "", quantity: 1, discountPercent: 0 }]);
    setCpqPreview(null);
    setIsFormModalOpen(true);
  }, []);

  const openEditDraftModal = React.useCallback((q: Quotation) => {
    setEditingQuote(q);
    setTitle(q.title || "");
    setContactId(q.contactId || q.contact?.id || "");
    setContactLabel(
      q.contact
        ? `${q.contact.firstName || ""} ${q.contact.lastName || ""}`.trim() ||
            q.contact.email ||
            ""
        : "",
    );
    setDealId(q.dealId || q.deal?.id || "");
    setDealLabel(q.deal?.title || "");
    setDealCompanyId(q.companyId || "");
    setCurrency(q.currency || "INR");
    setSellerState(q.sellerState || "DL");
    setBuyerState(q.buyerState || "MH");
    const rawExpiry = q.expiryDate || q.validUntil;
    setExpiryDate(
      rawExpiry
        ? String(rawExpiry).slice(0, 10)
        : new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    );
    setNotes(q.notes || "");
    setTermsAndConditions(q.termsAndConditions || "");
    setItems(
      (q.items || []).map((it) => ({
        productId: it.productId || "",
        quantity: it.quantity || 1,
        discountPercent: it.discountPercent ?? 0,
      })),
    );
    setCpqPreview(null);
    setIsFormModalOpen(true);
  }, []);

  const invalidateAllQuoteQueries = React.useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["quotations"] });
    await queryClient.invalidateQueries({ queryKey: ["quotation-detail"] });
    await queryClient.invalidateQueries({ queryKey: ["quotation-activities"] });
    await queryClient.invalidateQueries({ queryKey: ["quotation-revisions"] });
    await queryClient.invalidateQueries({ queryKey: ["quotation-emails"] });
  }, [queryClient]);

  const saveQuoteMutation = useMutation({
    mutationFn: (payload: { id?: string; body: CreateQuotationInput }) =>
      payload.id
        ? updateQuotation(payload.id, payload.body)
        : createQuotation(payload.body),
    onSuccess: async (_res, vars) => {
      toast.success(
        vars.id
          ? "Draft quotation updated cleanly"
          : "Quotation generated with authoritative catalog pricing & GST",
      );
      setIsFormModalOpen(false);
      setEditingQuote(null);
      setCpqPreview(null);
      await invalidateAllQuoteQueries();
    },
    onError: (err: Error) => {
      toast.error("Failed to save quotation", { description: err.message });
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: QuotationStatus }) =>
      updateQuotationStatus(id, status),
    onSuccess: async () => {
      toast.success("Quotation status updated");
      await invalidateAllQuoteQueries();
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
      rejectionReason,
    }: {
      id: string;
      type: "SUBMIT" | "REVIEW";
      action?: "APPROVE" | "REJECT";
      rejectionReason?: string;
    }) =>
      type === "SUBMIT"
        ? submitQuotationApproval(id)
        : reviewQuotationApproval(id, action || "APPROVE", rejectionReason),
    onSuccess: async () => {
      toast.success("Approval workflow updated");
      setRejectTargetQuote(null);
      setRejectReason("");
      await invalidateAllQuoteQueries();
    },
    onError: (err: Error) => {
      toast.error("Approval action failed", { description: err.message });
    },
  });

  const sendEmailMutation = useMutation({
    mutationFn: () =>
      sendQuotationEmail(sendTargetQuote!.id || sendTargetQuote!._id || "", {
        ...(sendRecipientEmail.trim()
          ? { recipientEmail: sendRecipientEmail.trim() }
          : {}),
        ...(sendSubject.trim() ? { subject: sendSubject.trim() } : {}),
        ...(sendCustomMessage.trim()
          ? { customMessage: sendCustomMessage.trim() }
          : {}),
      }),
    onSuccess: async (res) => {
      toast.success(res?.message || "Quotation queued for email delivery");
      setSendTargetQuote(null);
      await invalidateAllQuoteQueries();
    },
    onError: (err: Error) => {
      toast.error("Failed to queue quotation email", { description: err.message });
    },
  });

  const resendMutation = useMutation({
    mutationFn: (id: string) => resendQuotationEmail(id),
    onSuccess: async (res) => {
      toast.success(res?.message || "Quotation resent to customer");
      await invalidateAllQuoteQueries();
    },
    onError: (err: Error) => {
      toast.error("Failed to resend email", { description: err.message });
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => duplicateQuotation(id),
    onSuccess: async (q) => {
      toast.success(`Cloned as Draft ${q.quoteNumber}`);
      await invalidateAllQuoteQueries();
    },
    onError: (err: Error) => {
      toast.error("Duplicate failed", { description: err.message });
    },
  });

  const revisionMutation = useMutation({
    mutationFn: () =>
      spawnQuotationRevision(revisionTargetQuote!.id || revisionTargetQuote!._id || "", {
        ...(revisionReason.trim() ? { revisionReason: revisionReason.trim() } : {}),
        ...(revisionNotes.trim() ? { notes: revisionNotes.trim() } : {}),
      }),
    onSuccess: async (rev) => {
      toast.success(`Revision v${rev.revisionNumber || rev.revision || ""} created`);
      setRevisionTargetQuote(null);
      setRevisionReason("");
      setRevisionNotes("");
      await invalidateAllQuoteQueries();
    },
    onError: (err: Error) => {
      toast.error("Failed to spawn revision", { description: err.message });
    },
  });

  const extendValidityMutation = useMutation({
    mutationFn: () =>
      extendQuotationValidity(validityTargetQuote!.id || validityTargetQuote!._id || "", {
        newExpiryDate: new Date(`${newExpiryDate}T23:59:59.000Z`).toISOString(),
        reason: validityReason.trim(),
      }),
    onSuccess: async () => {
      toast.success("Quotation validity extended");
      setValidityTargetQuote(null);
      setNewExpiryDate("");
      setValidityReason("");
      await invalidateAllQuoteQueries();
    },
    onError: (err: Error) => {
      toast.error("Failed to extend validity", { description: err.message });
    },
  });

  const convertToOrderMutation = useMutation({
    mutationFn: () =>
      convertQuotationToOrder(convertTargetQuote!.id || convertTargetQuote!._id || "", {
        ...(expectedDeliveryDate
          ? { expectedDeliveryDate: new Date(expectedDeliveryDate).toISOString() }
          : {}),
        ...(orderNotes.trim() ? { orderNotes: orderNotes.trim() } : {}),
        ...(billingAddress.trim()
          ? { billingAddress: billingAddress.trim() }
          : {}),
        ...(shippingAddress.trim()
          ? { shippingAddress: shippingAddress.trim() }
          : {}),
      }),
    onSuccess: async (res) => {
      toast.success(`Converted cleanly to Sales Order ${res.salesOrder.orderNumber}`);
      setConvertTargetQuote(null);
      setExpectedDeliveryDate("");
      setOrderNotes("");
      setBillingAddress("");
      setShippingAddress("");
      await invalidateAllQuoteQueries();
      await queryClient.invalidateQueries({ queryKey: ["sales-orders"] });
      await queryClient.invalidateQueries({ queryKey: ["deals"] });
      router.push("/crm/sales-orders");
    },
    onError: (err: Error) => {
      toast.error("Failed to convert to Sales Order", { description: err.message });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteQuotation(id),
    onSuccess: async () => {
      toast.success("Quotation deleted");
      setDeleteTargetQuote(null);
      await invalidateAllQuoteQueries();
    },
    onError: (err: Error) => {
      toast.error("Delete blocked", { description: err.message });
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

  const canCreate = isSuperAdmin || quotePerms.canCreate;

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
              {row.original.isLatestRevision === false ? " (Older)" : ""}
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
          if (q.grandTotal === undefined || q.grandTotal === null) {
            return <span className="text-xs text-muted-foreground italic">Restricted</span>;
          }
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
          const tiers = [...(row.original.requiredApprovalTiers ?? [])].sort(
            (a, b) => a - b,
          );
          const activeTier = row.original.currentApprovalTier || tiers[0] || 0;
          return (
            <div className="space-y-1">
              <Badge variant={statusVariants[s] || "secondary"}>
                {formatEnumLabel(s)}
              </Badge>
              {row.original.approvalStatus &&
                row.original.approvalStatus !== "NOT_REQUIRED" && (
                  <div className="text-[10px] text-muted-foreground">
                    Approval: {formatEnumLabel(row.original.approvalStatus)}
                    {tiers.length > 0 && activeTier > 0
                      ? ` • Tier ${activeTier} of ${tiers.map((t) => `T${t}`).join("→")}`
                      : ""}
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
          const canDelete = isSuperAdmin || quotePerms.canDelete;
          const canExport = isSuperAdmin || quotePerms.canExport;
          const sortedTiers = [...(q.requiredApprovalTiers ?? [])].sort(
            (a, b) => a - b,
          );
          const activeTier = q.currentApprovalTier || sortedTiers[0] || 1;
          const isOwnQuote = Boolean(user?.id && q.ownerId && q.ownerId === user.id);
          const canReviewCurrentTier =
            canApprove &&
            q.approvalStatus === "PENDING_APPROVAL" &&
            !isOwnQuote &&
            (isSuperAdmin || quotationApprovalTierCeiling >= activeTier);
          const isSendBlockedByApproval =
            ((q.requiredApprovalTiers?.length ?? 0) > 0 &&
              q.approvalStatus !== "APPROVED") ||
            q.approvalStatus === "PENDING_APPROVAL" ||
            q.approvalStatus === "NOT_SUBMITTED" ||
            q.approvalStatus === "REJECTED";
          const canCancelQuote =
            canEdit &&
            (q.status === "DRAFT" ||
              q.status === "PENDING_APPROVAL" ||
              q.status === "APPROVED" ||
              q.status === "SENT" ||
              q.status === "VIEWED" ||
              q.status === "ACCEPTED") &&
            !q.convertedToOrder;

          return (
            <div className="flex flex-wrap items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-1.5"
                title="View Details, Revisions & Email History"
                onClick={() => setDetailQuoteId(id)}
              >
                <Eye className="h-3.5 w-3.5" />
              </Button>
              {canEdit &&
                (q.status === "DRAFT" || q.status === "PENDING_APPROVAL") && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1.5"
                    title="Edit Draft Quotation"
                    onClick={() => openEditDraftModal(q)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                )}
              {canEdit &&
                q.status === "DRAFT" &&
                q.approvalStatus === "NOT_SUBMITTED" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => approvalMutation.mutate({ id, type: "SUBMIT" })}
                  >
                    <ShieldCheck className="h-3 w-3 mr-1" /> Submit Approval
                  </Button>
                )}
              {canReviewCurrentTier ? (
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
                    <CheckCircle2 className="h-3 w-3 mr-1" /> Approve T{activeTier}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs text-rose-600"
                    onClick={() => {
                      setRejectTargetQuote(q);
                      setRejectReason("");
                    }}
                  >
                    <XCircle className="h-3 w-3 mr-1" /> Reject
                  </Button>
                </>
              ) : (
                canApprove &&
                q.approvalStatus === "PENDING_APPROVAL" && (
                  <Badge variant="outline" className="text-[10px]">
                    {isOwnQuote ? "Self-Approval Blocked" : `Awaiting Tier ${activeTier}`}
                  </Badge>
                )
              )}
              {canEdit &&
                !isSendBlockedByApproval &&
                (q.status === "DRAFT" ||
                  q.status === "APPROVED" ||
                  q.status === "SENT" ||
                  q.status === "VIEWED") && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    title="Send Proposal Email via Outbox"
                    onClick={() => {
                      setSendTargetQuote(q);
                      setSendRecipientEmail(q.contact?.email || q.customerEmail || "");
                      setSendSubject(`Quotation #${q.quoteNumber}`);
                      setSendCustomMessage("");
                    }}
                  >
                    <Mail className="h-3 w-3 mr-1" /> Send Email
                  </Button>
                )}
              {canEdit && (q.status === "SENT" || q.status === "VIEWED") && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  title="Resend Proposal Email"
                  disabled={resendMutation.isPending}
                  onClick={() => resendMutation.mutate(id)}
                >
                  <Send className="h-3 w-3 mr-1" /> Resend
                </Button>
              )}
              {canCreate &&
                (q.status === "SENT" ||
                  q.status === "VIEWED" ||
                  q.status === "REJECTED" ||
                  q.status === "EXPIRED" ||
                  q.status === "APPROVED") && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    title="Create Revision v(n+1)"
                    onClick={() => {
                      setRevisionTargetQuote(q);
                      setRevisionReason("");
                      setRevisionNotes(q.notes || "");
                    }}
                  >
                    <GitBranch className="h-3 w-3 mr-1" /> Revise
                  </Button>
                )}
              {canCreate && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1.5"
                  title="Duplicate as Fresh Draft"
                  disabled={duplicateMutation.isPending}
                  onClick={() => duplicateMutation.mutate(id)}
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              )}
              {canEdit &&
                q.status !== "SUPERSEDED" &&
                q.status !== "CANCELLED" &&
                q.status !== "ACCEPTED" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1.5"
                    title="Extend Validity Expiry Date"
                    onClick={() => {
                      setValidityTargetQuote(q);
                      setNewExpiryDate(
                        new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
                      );
                      setValidityReason("");
                    }}
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                  </Button>
                )}
              {canEdit && q.status === "ACCEPTED" && !q.convertedToOrder && (
                <Button
                  size="sm"
                  variant="default"
                  className="h-7 text-xs"
                  onClick={() => {
                    setConvertTargetQuote(q);
                    setExpectedDeliveryDate("");
                    setOrderNotes("");
                    setBillingAddress("");
                    setShippingAddress("");
                  }}
                >
                  <ShoppingCart className="h-3 w-3 mr-1" /> Convert to Order
                </Button>
              )}
              {canEdit &&
                !isSendBlockedByApproval &&
                (q.status === "DRAFT" || q.status === "APPROVED") && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs"
                    onClick={() => statusMutation.mutate({ id, status: "SENT" })}
                    title="Mark Sent Manually"
                  >
                    Mark Sent
                  </Button>
                )}
              {canCancelQuote && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1.5 text-amber-600"
                  title="Cancel Quotation"
                  onClick={() => setCancelTargetQuote(q)}
                >
                  <Ban className="h-3.5 w-3.5" />
                </Button>
              )}
              {canExport && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1.5"
                  onClick={() =>
                    void downloadQuotationPdf(id, q.quoteNumber).catch((err) =>
                      toast.error(err instanceof Error ? err.message : "PDF failed"),
                    )
                  }
                  title="Generate & Download PDF"
                >
                  <FileDown className="h-3.5 w-3.5" />
                </Button>
              )}
              {canDelete &&
                q.status !== "ACCEPTED" &&
                !q.convertedToOrder && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1.5 text-rose-600"
                    title="Delete Quotation"
                    onClick={() => setDeleteTargetQuote(q)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
            </div>
          );
        },
      },
    ],
    [
      approvalMutation,
      canCreate,
      duplicateMutation,
      isSuperAdmin,
      openEditDraftModal,
      quotationApprovalTierCeiling,
      quotePerms,
      resendMutation,
      statusMutation,
      user?.id,
    ],
  );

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
            Catalog-linked proposals, multi-tier approvals, revisions, outbox email tracking, customer portal acceptance, and Sales Order conversion.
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
              onClick={openCreateModal}
              className="gap-1.5 font-medium shadow-sm"
            >
              <Plus className="h-4 w-4" />
              Create Quote
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 bg-card p-3 rounded-lg border border-border">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="search"
            placeholder="Search quotes by number, title, contact..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            className="h-9 w-full rounded-md border border-input bg-background pl-8 pr-3 text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-md border border-input bg-background px-3 text-xs"
        >
          <option value="ALL">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="PENDING_APPROVAL">Pending Approval</option>
          <option value="APPROVED">Approved</option>
          <option value="SENT">Sent</option>
          <option value="VIEWED">Viewed</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="REJECTED">Rejected</option>
          <option value="EXPIRED">Expired</option>
          <option value="SUPERSEDED">Superseded</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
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
        data={quotes}
        isLoading={isLoading}
        emptyMessage={
          isError
            ? "Unable to display quotations until the request succeeds."
            : "No quotations found matching current criteria."
        }
      />

      {meta && meta.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Page {meta.page} of {meta.totalPages} ({meta.total} total)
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

      {/* Create / Edit Draft Quotation Modal */}
      <Modal
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        title={
          editingQuote
            ? `Edit Draft Quotation — ${editingQuote.quoteNumber}`
            : "Create Catalog-Backed CPQ Quotation"
        }
        description="Server computes unit prices, GST split, discount guardrails, and recurring revenue."
        className="max-w-3xl max-h-[90vh] overflow-y-auto"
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
            saveQuoteMutation.mutate({
              id: editingQuote?.id || editingQuote?._id,
              body: {
                ...(title.trim() ? { title: title.trim() } : {}),
                contactId,
                ...(dealId ? { dealId } : {}),
                ...(dealCompanyId ? { companyId: dealCompanyId } : {}),
                expiryDate: new Date(`${expiryDate}T23:59:59.000Z`).toISOString(),
                currency,
                sellerState,
                buyerState,
                items,
                ...(termsAndConditions.trim()
                  ? { termsAndConditions: termsAndConditions.trim() }
                  : {}),
                ...(notes.trim() ? { notes: notes.trim() } : {}),
              },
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
            <AsyncCrmLookupSelect
              queryKeyPrefix="quotations-contacts"
              label="Receiving Contact"
              required
              value={contactId}
              selectedLabel={contactLabel || undefined}
              enabled={canQueryQuotations && (contactPerms.canView || isSuperAdmin)}
              placeholder="Select contact..."
              searchPlaceholder="Search contacts by name or email..."
              fetchPage={async ({ page: p, limit: l, search: s }) => {
                const res = await getContactsPaginated({
                  page: p,
                  limit: l,
                  ...(s ? { search: s } : {}),
                });
                return {
                  items: res.data,
                  hasMore: Boolean(res.meta?.hasNextPage),
                };
              }}
              getOptionValue={(c) => c.id}
              getOptionLabel={(c) => `${c.firstName} ${c.lastName}`.trim() || c.email}
              getOptionSubLabel={(c) => c.email}
              onChange={(id, c) => {
                setContactId(id);
                setContactLabel(
                  c ? `${c.firstName} ${c.lastName}`.trim() || c.email : "",
                );
              }}
            />

            <AsyncCrmLookupSelect
              queryKeyPrefix="quotations-deals"
              label="Linked Deal (Optional)"
              value={dealId}
              selectedLabel={dealLabel || undefined}
              enabled={canQueryQuotations && (dealPerms.canView || isSuperAdmin)}
              placeholder="No linked deal"
              searchPlaceholder="Search deals by title..."
              fetchPage={async ({ page: p, limit: l, search: s }) => {
                const res = await getDealsPaginated({
                  page: p,
                  limit: l,
                  ...(s ? { search: s } : {}),
                });
                return {
                  items: res.data,
                  hasMore: Boolean(res.meta?.hasNextPage),
                };
              }}
              getOptionValue={(d) => d.id}
              getOptionLabel={(d) =>
                `${d.title} (${formatCurrencyAmount(d.amount, d.currency)})`
              }
              onChange={(id, d) => {
                setDealId(id);
                setDealLabel(d ? d.title : "");
                setDealCompanyId(d?.companyId || "");
              }}
            />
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
              <option value="AED">AED</option>
              <option value="SAR">SAR</option>
              <option value="JPY">JPY</option>
              <option value="KWD">KWD</option>
              <option value="BHD">BHD</option>
              <option value="OMR">OMR</option>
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
                  disabled={previewBusy || !items.some((i) => i.productId)}
                >
                  <Calculator className="h-3.5 w-3.5 mr-1" />
                  {previewBusy ? "Calculating..." : "CPQ Preview"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setItems([
                      ...items,
                      {
                        productId: "",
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
                  <AsyncCrmLookupSelect
                    queryKeyPrefix="quotations-active-products"
                    label="Catalog Product / Service"
                    required
                    allowClear={false}
                    value={item.productId}
                    selectedLabel={
                      editingQuote?.items?.find((qi) => qi.productId === item.productId)
                        ?.name
                    }
                    enabled={canQueryQuotations && (productPerms.canView || isSuperAdmin)}
                    placeholder="Select catalog item..."
                    searchPlaceholder="Search product or SKU..."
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
                    getOptionValue={(p) => p.id}
                    getOptionLabel={(p) =>
                      `${p.name} [${p.sku}] — ${formatCurrencyAmount(p.unitPrice, p.currency)} (${p.taxRate}% GST)`
                    }
                    onChange={(pid) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], productId: pid };
                      setItems(next);
                    }}
                  />
                </div>
                <div className="col-span-2">
                  <Input
                    label="Qty"
                    type="number"
                    min={0.001}
                    step="0.001"
                    value={item.quantity}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = {
                        ...next[idx],
                        quantity: Math.max(0.001, Number(e.target.value) || 0.001),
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
                          Math.min(100, Number(e.target.value) || 0),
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
            label="Terms & Conditions"
            value={termsAndConditions}
            onChange={(e) => setTermsAndConditions(e.target.value)}
            placeholder="Validity, payment terms, governing law..."
          />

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
              onClick={() => setIsFormModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saveQuoteMutation.isPending}>
              {saveQuoteMutation.isPending
                ? "Saving..."
                : editingQuote
                  ? "Update Draft"
                  : "Generate Quote"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Send Email Modal */}
      <Modal
        isOpen={Boolean(sendTargetQuote)}
        onClose={() => setSendTargetQuote(null)}
        title={`Send Quotation — ${sendTargetQuote?.quoteNumber || ""}`}
        description="Queues transactional proposal email and generates a single-use customer portal link."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendEmailMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Recipient Email"
            type="email"
            value={sendRecipientEmail}
            onChange={(e) => setSendRecipientEmail(e.target.value)}
            placeholder="client@company.com"
          />
          <Input
            label="Email Subject"
            value={sendSubject}
            onChange={(e) => setSendSubject(e.target.value)}
          />
          <Textarea
            label="Personal Note (Optional)"
            value={sendCustomMessage}
            onChange={(e) => setSendCustomMessage(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setSendTargetQuote(null)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={sendEmailMutation.isPending}>
              {sendEmailMutation.isPending ? "Sending..." : "Queue Email"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Spawn Revision Modal */}
      <Modal
        isOpen={Boolean(revisionTargetQuote)}
        onClose={() => setRevisionTargetQuote(null)}
        title={`Create Revision — ${revisionTargetQuote?.quoteNumber || ""}`}
        description="Marks the current quote superseded and generates the next Draft revision."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            revisionMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Revision Reason"
            value={revisionReason}
            onChange={(e) => setRevisionReason(e.target.value)}
            placeholder="e.g. Updated volume discount after commercial review"
          />
          <Textarea
            label="Updated Commercial Notes"
            value={revisionNotes}
            onChange={(e) => setRevisionNotes(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setRevisionTargetQuote(null)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={revisionMutation.isPending}>
              {revisionMutation.isPending ? "Creating..." : "Spawn Revision"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Extend Validity Modal */}
      <Modal
        isOpen={Boolean(validityTargetQuote)}
        onClose={() => setValidityTargetQuote(null)}
        title={`Extend Validity — ${validityTargetQuote?.quoteNumber || ""}`}
        description="Updates expiration date and re-activates expired customer portal link if applicable."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (validityReason.trim().length < 3) {
              toast.error("Provide a reason (minimum 3 characters).");
              return;
            }
            extendValidityMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="New Expiry Date"
            type="date"
            required
            value={newExpiryDate}
            onChange={(e) => setNewExpiryDate(e.target.value)}
          />
          <Textarea
            label="Reason"
            required
            value={validityReason}
            onChange={(e) => setValidityReason(e.target.value)}
            placeholder="Client procurement board rescheduled..."
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setValidityTargetQuote(null)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={extendValidityMutation.isPending}>
              {extendValidityMutation.isPending ? "Updating..." : "Extend Validity"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Convert to Sales Order Modal */}
      <Modal
        isOpen={Boolean(convertTargetQuote)}
        onClose={() => setConvertTargetQuote(null)}
        title={`Convert to Sales Order — ${convertTargetQuote?.quoteNumber || ""}`}
        description="Atomically generates a Sales Order record from this accepted quotation."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            convertToOrderMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Expected Delivery / Fulfillment Date (Optional)"
            type="date"
            value={expectedDeliveryDate}
            onChange={(e) => setExpectedDeliveryDate(e.target.value)}
          />
          <Textarea
            label="Billing Address (Optional)"
            value={billingAddress}
            onChange={(e) => setBillingAddress(e.target.value)}
            placeholder="Legal billing entity, GSTIN, street address..."
          />
          <Textarea
            label="Shipping Address (Optional)"
            value={shippingAddress}
            onChange={(e) => setShippingAddress(e.target.value)}
            placeholder="Delivery destination or deployment location..."
          />
          <Textarea
            label="Order Fulfillment Notes (Optional)"
            value={orderNotes}
            onChange={(e) => setOrderNotes(e.target.value)}
            placeholder="Deployment instructions, billing reference..."
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setConvertTargetQuote(null)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={convertToOrderMutation.isPending}>
              {convertToOrderMutation.isPending ? "Converting..." : "Create Sales Order"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Cancel Quotation Confirmation Modal */}
      <Modal
        isOpen={Boolean(cancelTargetQuote)}
        onClose={() => setCancelTargetQuote(null)}
        title={`Cancel Quotation — ${cancelTargetQuote?.quoteNumber || ""}`}
        description="Cancels this quotation and revokes its customer portal link (blocked if already converted to a Sales Order)."
      >
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Are you sure you want to cancel <strong>{cancelTargetQuote?.quoteNumber}</strong>?
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setCancelTargetQuote(null)}>
              Keep Quote
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={statusMutation.isPending}
              onClick={() => {
                const targetId = cancelTargetQuote?.id || cancelTargetQuote?._id || "";
                if (!targetId) return;
                statusMutation.mutate(
                  { id: targetId, status: "CANCELLED" },
                  { onSuccess: () => setCancelTargetQuote(null) },
                );
              }}
            >
              {statusMutation.isPending ? "Cancelling..." : "Confirm Cancel"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTargetQuote)}
        onClose={() => setDeleteTargetQuote(null)}
        title={`Delete Quotation — ${deleteTargetQuote?.quoteNumber || ""}`}
        description="Soft-deletes this quotation (blocked if accepted or converted to a Sales Order)."
      >
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Are you sure you want to delete <strong>{deleteTargetQuote?.quoteNumber}</strong>?
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setDeleteTargetQuote(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={deleteMutation.isPending}
              onClick={() =>
                deleteMutation.mutate(deleteTargetQuote!.id || deleteTargetQuote!._id || "")
              }
            >
              {deleteMutation.isPending ? "Deleting..." : "Confirm Delete"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Reject Quotation Reason Modal */}
      <Modal
        isOpen={Boolean(rejectTargetQuote)}
        onClose={() => setRejectTargetQuote(null)}
        title={`Reject Quotation — ${rejectTargetQuote?.quoteNumber || ""}`}
        description="Provide an explicit rejection reason recorded in quotation activity and audit logs."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!rejectTargetQuote) return;
            approvalMutation.mutate({
              id: rejectTargetQuote.id || rejectTargetQuote._id || "",
              type: "REVIEW",
              action: "REJECT",
              rejectionReason: rejectReason.trim() || undefined,
            });
          }}
          className="space-y-4"
        >
          <Textarea
            label="Rejection Reason"
            required
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Margin below threshold, discount requires adjustment..."
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRejectTargetQuote(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="destructive"
              size="sm"
              disabled={approvalMutation.isPending || !rejectReason.trim()}
            >
              {approvalMutation.isPending ? "Rejecting..." : "Confirm Reject"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Quotation Detail, Revisions & Email History Modal */}
      <Modal
        isOpen={Boolean(detailQuoteId)}
        onClose={() => setDetailQuoteId(null)}
        title={
          detailQuote
            ? `${detailQuote.quoteNumber} (v${detailQuote.revisionNumber || 1}) — ${detailQuote.title || ""}`
            : "Quotation Overview"
        }
        description="Line items, GST summary, revision lineage, and customer email delivery events."
        className="max-w-3xl max-h-[85vh] overflow-y-auto"
      >
        {loadingDetail ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            Loading quotation details...
          </div>
        ) : detailQuote ? (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-lg border bg-muted/20">
              <div>
                <span className="text-muted-foreground block">Status</span>
                <strong>{formatEnumLabel(detailQuote.status)}</strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Grand Total</span>
                <strong>
                  {detailQuote.grandTotal === undefined || detailQuote.grandTotal === null
                    ? "Restricted"
                    : formatCurrencyAmount(detailQuote.grandTotal, detailQuote.currency)}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Valid Until</span>
                <strong>
                  {detailQuote.expiryDate
                    ? new Date(detailQuote.expiryDate).toLocaleDateString()
                    : "—"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Order Status</span>
                <strong>
                  {detailQuote.convertedToOrder ? "Converted to Sales Order" : "Not Converted"}
                </strong>
              </div>
            </div>

            {detailQuote.approvalStatus &&
              detailQuote.approvalStatus !== "NOT_REQUIRED" && (
                <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/5 space-y-1">
                  <div className="font-semibold text-foreground">
                    Sequential Approval Progress:{" "}
                    {formatEnumLabel(detailQuote.approvalStatus)}
                    {detailQuote.requiredApprovalTiers?.length
                      ? ` (Current Tier: T${detailQuote.currentApprovalTier || detailQuote.requiredApprovalTiers[0]} of ${[...detailQuote.requiredApprovalTiers].sort((a, b) => a - b).map((t) => `T${t}`).join(" → ")})`
                      : ""}
                  </div>
                  {detailQuote.rejectionReason && (
                    <div className="text-rose-600">
                      Rejection Reason: {detailQuote.rejectionReason}
                    </div>
                  )}
                </div>
              )}

            <div>
              <h4 className="font-semibold mb-1.5">Line Items ({detailQuote.items.length})</h4>
              <div className="border rounded-md divide-y">
                {detailQuote.items.map((it, idx) => (
                  <div key={idx} className="p-2 flex justify-between items-center gap-2">
                    <div>
                      <span className="font-semibold">{it.name}</span>{" "}
                      <span className="text-muted-foreground">x{it.quantity}</span>
                    </div>
                    <div className="font-mono">
                      {it.lineGrandTotal === undefined || it.lineGrandTotal === null
                        ? "Restricted"
                        : formatCurrencyAmount(it.lineGrandTotal, detailQuote.currency)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="font-semibold mb-1.5">Revision History ({detailRevisions.length})</h4>
              {detailRevisions.length === 0 ? (
                <p className="text-muted-foreground">Single revision only.</p>
              ) : (
                <div className="space-y-1">
                  {detailRevisions.map((rev) => (
                    <div
                      key={rev.id}
                      className="flex justify-between items-center p-2 border rounded-md"
                    >
                      <span>
                        {rev.quoteNumber} v{rev.revisionNumber || rev.revision || 1} —{" "}
                        {formatEnumLabel(rev.status)}
                      </span>
                      <span className="text-muted-foreground">
                        {new Date(rev.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {detailQuote.termsAndConditions && (
              <div className="p-3 rounded-lg border bg-muted/10">
                <span className="text-muted-foreground block mb-1 font-medium">
                  Terms &amp; Conditions
                </span>
                <p className="whitespace-pre-line">{detailQuote.termsAndConditions}</p>
              </div>
            )}

            <div>
              <h4 className="font-semibold mb-1.5">Email Outbox Log ({detailEmails.length})</h4>
              {detailEmails.length === 0 ? (
                <p className="text-muted-foreground">No proposal emails queued yet.</p>
              ) : (
                <div className="space-y-1">
                  {detailEmails.map((em, i) => (
                    <div
                      key={em.id || em._id || i}
                      className="flex justify-between items-center p-2 border rounded-md"
                    >
                      <div>
                        <div className="font-medium">{em.recipientEmail}</div>
                        <div className="text-[11px] text-muted-foreground">{em.subject}</div>
                      </div>
                      <Badge variant="outline">{formatEnumLabel(em.status)}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="font-semibold mb-1.5">
                Activity Timeline ({detailActivities.length})
              </h4>
              {detailActivities.length === 0 ? (
                <p className="text-muted-foreground">No quotation activities logged yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {detailActivities.map((act, idx) => (
                    <div
                      key={act.id || act._id || idx}
                      className="flex justify-between items-start gap-2 p-2 border rounded-md"
                    >
                      <div>
                        <div className="font-medium">{formatEnumLabel(act.action)}</div>
                        {act.description && (
                          <div className="text-[11px] text-muted-foreground">
                            {act.description}
                          </div>
                        )}
                      </div>
                      <span className="text-[11px] text-muted-foreground shrink-0">
                        {act.createdAt
                          ? new Date(act.createdAt).toLocaleString()
                          : "—"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export default function QuotationsPage() {
  return (
    <React.Suspense fallback={null}>
      <QuotationsPageContent />
    </React.Suspense>
  );
}
