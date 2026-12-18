"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  XCircle,
  ArrowUpCircle,
  RefreshCw,
  Plus,
  Ban,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Modal } from "@/components/ui/modal";
import {
  cancelDiscountApprovalRequest,
  createDiscountApprovalRequest,
  escalateDiscountApprovalRequest,
  listDiscountApprovals,
  listDiscountEscalationTargets,
  revalidateDiscountApprovalRequest,
  reviewDiscountApprovalRequest,
} from "../productsService";
import { usePermissions } from "@/hooks/usePermissions";
import { useWorkspace } from "@/hooks/useWorkspace";
import { isCrmWorkspaceActive } from "@/lib/workspace/workspaceState";
import { crmKeys } from "@/features/crm/crmQueryKeys";
import { formatCurrencyAmount, formatEnumLabel } from "../../utils/formatters";
import type {
  DiscountApprovalRequest,
  DiscountApprovalRequestStatus,
  Product,
} from "../types";

interface DiscountApprovalsPanelProps {
  currentUserId?: string;
  isSuperAdmin: boolean;
  canApproveDiscount: boolean;
  canViewFloorPrice: boolean;
  activeCatalog: Product[];
  enabled?: boolean;
}

const STATUS_BADGES: Record<
  DiscountApprovalRequestStatus,
  "warning" | "success" | "destructive" | "secondary" | "info"
> = {
  PENDING: "warning",
  ESCALATED: "info",
  APPROVED: "success",
  REJECTED: "destructive",
  CANCELLED: "secondary",
  EXPIRED: "secondary",
};

export function DiscountApprovalsPanel({
  currentUserId,
  isSuperAdmin,
  canApproveDiscount,
  canViewFloorPrice,
  activeCatalog,
  enabled = true,
}: DiscountApprovalsPanelProps) {
  const { crmScopeKey, products: productPerms } = usePermissions();
  const { effectiveWorkspace, canAccessCrmWorkspace } = useWorkspace();
  const crmWorkspaceActive = isCrmWorkspaceActive({
    isSuperAdmin,
    canAccessCrmWorkspace,
    effectiveWorkspace,
  });
  const canQueryApprovals =
    enabled &&
    Boolean(currentUserId) &&
    crmWorkspaceActive &&
    (isSuperAdmin || productPerms.canView || canApproveDiscount);
  const [statusFilter, setStatusFilter] = React.useState<string>("");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [productId, setProductId] = React.useState("");
  const [quantity, setQuantity] = React.useState("5");
  const [discountPercent, setDiscountPercent] = React.useState("15");
  const [reason, setReason] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const [reviewTarget, setReviewTarget] = React.useState<{
    req: DiscountApprovalRequest;
    action: "APPROVE" | "REJECT";
  } | null>(null);
  const [reviewComment, setReviewComment] = React.useState("");

  const [escalateTarget, setEscalateTarget] =
    React.useState<DiscountApprovalRequest | null>(null);
  const [escalateReason, setEscalateReason] = React.useState("");
  const [escalateToUserId, setEscalateToUserId] = React.useState("");

  const { data: escalationTargets = [] } = useQuery({
    queryKey: ["discount-escalation-targets", currentUserId, crmScopeKey],
    queryFn: listDiscountEscalationTargets,
    enabled: Boolean(escalateTarget) && canQueryApprovals,
  });

  const { data, isLoading, refetch } = useQuery({
    queryKey: crmKeys.discountApprovals(
      currentUserId,
      crmScopeKey,
      statusFilter,
    ),
    queryFn: () =>
      listDiscountApprovals({
        ...(statusFilter
          ? { status: statusFilter as DiscountApprovalRequestStatus }
          : {}),
        limit: 50,
      }),
    enabled: canQueryApprovals,
  });

  const requests = data?.data ?? [];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId || !reason.trim()) return;
    setSubmitting(true);
    try {
      const created = await createDiscountApprovalRequest({
        productId,
        quantity: Math.max(0.001, Number(quantity) || 1),
        requestedDiscountPercent: Number(discountPercent) || 0,
        requestReason: reason.trim(),
      });
      toast.success(`Discount request ${created.requestNumber} created`);
      setCreateOpen(false);
      setReason("");
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setSubmitting(true);
    try {
      await reviewDiscountApprovalRequest(
        reviewTarget.req.id,
        reviewTarget.action,
        reviewComment.trim() || undefined
      );
      toast.success(
        reviewTarget.action === "APPROVE"
          ? "Discount approved"
          : "Discount rejected"
      );
      setReviewTarget(null);
      setReviewComment("");
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Review failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEscalate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!escalateTarget || !escalateReason.trim()) return;
    setSubmitting(true);
    try {
      await escalateDiscountApprovalRequest(
        escalateTarget.id,
        escalateReason.trim(),
        escalateToUserId || undefined,
      );
      toast.success("Request escalated to Sales Head / Leadership");
      setEscalateTarget(null);
      setEscalateReason("");
      setEscalateToUserId("");
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Escalation failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (req: DiscountApprovalRequest) => {
    try {
      await cancelDiscountApprovalRequest(req.id);
      toast.success("Discount request cancelled");
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Cannot cancel");
    }
  };

  const handleRevalidate = async (req: DiscountApprovalRequest) => {
    try {
      const res = await revalidateDiscountApprovalRequest(req.id);
      if (res.valid) {
        toast.success(`Revalidated OK (${res.liveGuardrailStatus})`);
      } else {
        toast.warning(`Revalidation Warning: ${res.message || res.liveGuardrailStatus}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Revalidation failed");
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Discount Guardrail Approval Queue ({requests.length})
          </CardTitle>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Strict DataScope filtering, separation-of-duties enforcement, and live floor-price revalidation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-40">
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="ESCALATED">Escalated</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="EXPIRED">Expired</option>
            </Select>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void refetch()}
            title="Refresh queue"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setProductId(activeCatalog[0]?.id || "");
              setCreateOpen(true);
            }}
            disabled={activeCatalog.length === 0}
          >
            <Plus className="h-3.5 w-3.5 mr-1" /> New Request
          </Button>
        </div>
      </CardHeader>

      <CardContent className="pt-4 space-y-3">
        {isLoading ? (
          <p className="text-xs text-muted-foreground">Loading discount requests...</p>
        ) : requests.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No scoped discount approval requests matching filter.
          </p>
        ) : (
          requests.map((req) => {
            const isOpenReq =
              req.status === "PENDING" || req.status === "ESCALATED";
            const isOwnRequest =
              Boolean(currentUserId) && req.requestedBy === currentUserId;
            const canActReview =
              canApproveDiscount &&
              isOpenReq &&
              (!isOwnRequest || isSuperAdmin);

            return (
              <div
                key={req.id}
                className="p-3.5 rounded-lg border border-border bg-card/70 space-y-2 text-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold">{req.requestNumber}</span>
                    <span className="font-semibold">{req.productName}</span>
                    <Badge variant="outline" className="text-[10px]">
                      {formatEnumLabel(req.requiredTier)}
                    </Badge>
                    <Badge variant={STATUS_BADGES[req.status] || "secondary"}>
                      {req.status}
                    </Badge>
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Expires: {new Date(req.expiresAt).toLocaleDateString()}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
                  <div>
                    <span className="text-muted-foreground">Qty:</span>{" "}
                    <strong>{req.quantity}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Requested Disc:</span>{" "}
                    <strong className="text-amber-600">
                      {req.requestedDiscountPercent}%
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Requested Unit Price:</span>{" "}
                    <strong>
                      {formatCurrencyAmount(req.requestedUnitPrice, req.currency)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Commercial Impact:</span>{" "}
                    <strong className="text-rose-600">
                      -{formatCurrencyAmount(req.commercialImpact, req.currency)}
                    </strong>
                  </div>
                  {canViewFloorPrice && req.floorPriceSnapshot !== undefined && (
                    <div>
                      <span className="text-muted-foreground">Floor Snapshot:</span>{" "}
                      <strong>
                        {formatCurrencyAmount(req.floorPriceSnapshot, req.currency)}
                      </strong>
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-muted-foreground">
                  Reason: {req.requestReason}
                  {req.reviewComment ? ` • Review Note: ${req.reviewComment}` : ""}
                </p>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={() => void handleRevalidate(req)}
                  >
                    Revalidate Catalog
                  </Button>

                  {canActReview && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px] text-emerald-600 border-emerald-500/40"
                        onClick={() => {
                          setReviewTarget({ req, action: "APPROVE" });
                          setReviewComment("");
                        }}
                      >
                        <CheckCircle2 className="h-3 w-3 mr-1" /> Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px] text-rose-600 border-rose-500/40"
                        onClick={() => {
                          setReviewTarget({ req, action: "REJECT" });
                          setReviewComment("");
                        }}
                      >
                        <XCircle className="h-3 w-3 mr-1" /> Reject
                      </Button>
                    </>
                  )}

                  {canApproveDiscount && isOpenReq && isOwnRequest && !isSuperAdmin && (
                    <Badge variant="outline" className="text-[10px]">
                      Self-approval blocked
                    </Badge>
                  )}

                  {isOpenReq &&
                    (req.status === "PENDING" || req.status === "ESCALATED") && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() => {
                        setEscalateTarget(req);
                        setEscalateReason("");
                        setEscalateToUserId("");
                      }}
                    >
                      <ArrowUpCircle className="h-3 w-3 mr-1" />{" "}
                      {req.status === "ESCALATED" ? "Re-escalate" : "Escalate"}
                    </Button>
                  )}

                  {isOpenReq && (isOwnRequest || isSuperAdmin) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-[11px] text-muted-foreground"
                      onClick={() => void handleCancel(req)}
                    >
                      <Ban className="h-3 w-3 mr-1" /> Cancel
                    </Button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </CardContent>

      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Request Product Discount Approval"
        description="Server validates active tier pricing, floor price, and guardrail thresholds."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Select
            label="Catalog Product / Service"
            required
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
          >
            <option value="">Select item...</option>
            {activeCatalog.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku}) — Rep ≤ {p.repMaxDiscountPercent}% / Mgr ≤{" "}
                {p.managerMaxDiscountPercent}%
              </option>
            ))}
          </Select>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Quantity"
              type="number"
              min={0.001}
              step="0.001"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
            <Input
              label="Requested Discount %"
              type="number"
              min={0.1}
              max={100}
              step="0.5"
              required
              value={discountPercent}
              onChange={(e) => setDiscountPercent(e.target.value)}
            />
          </div>

          <Textarea
            label="Business Justification"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Describe deal size, competitive match, or strategic contract length..."
          />

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={submitting}>
              {submitting ? "Submitting..." : "Submit Request"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={
          reviewTarget?.action === "APPROVE"
            ? `Approve ${reviewTarget.req.requestNumber}`
            : `Reject ${reviewTarget?.req.requestNumber}`
        }
      >
        <form onSubmit={handleReview} className="space-y-4">
          <Textarea
            label="Decision Comment"
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
            placeholder="Optional approval or rejection remarks..."
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setReviewTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={submitting}>
              {submitting ? "Saving..." : "Confirm Decision"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(escalateTarget)}
        onClose={() => setEscalateTarget(null)}
        title={`Escalate ${escalateTarget?.requestNumber || ""}`}
      >
        <form onSubmit={handleEscalate} className="space-y-4">
          <Select
            label="Escalate To Approver (Optional)"
            value={escalateToUserId}
            onChange={(e) => setEscalateToUserId(e.target.value)}
          >
            <option value="">Auto-route to next leadership tier</option>
            {escalationTargets.map((target) => (
              <option key={target.id} value={target.id}>
                {target.name} ({target.roleKeys.join(", ") || target.email})
              </option>
            ))}
          </Select>
          <Textarea
            label="Escalation Reason"
            required
            value={escalateReason}
            onChange={(e) => setEscalateReason(e.target.value)}
            placeholder="Explain why Sales Head / Business Head review is needed..."
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setEscalateTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={submitting}>
              {submitting ? "Escalating..." : "Escalate Request"}
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
