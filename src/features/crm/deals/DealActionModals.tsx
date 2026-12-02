"use client";

import React, { useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  approveDeal,
  bulkAssignDeals,
  closeDeal,
  reopenDeal,
} from "./dealsService";
import type {
  Deal,
  DealApprovalDecision,
  DealLossReasonCategory,
  ForecastCategory,
} from "./types";
import type { AssignableOwner } from "../companies/types";

// ── Close Deal Modal (WON or LOST) ───────────────────────────────────────────
export function CloseDealModal({
  isOpen,
  onClose,
  deal,
  defaultOutcome = "CLOSED_WON",
  onCompleted,
}: {
  isOpen: boolean;
  onClose: () => void;
  deal: Deal | null;
  defaultOutcome?: "CLOSED_WON" | "CLOSED_LOST";
  onCompleted: () => Promise<void> | void;
}) {
  const [stage, setStage] = useState<"CLOSED_WON" | "CLOSED_LOST">(defaultOutcome);
  const [lossReasonCategory, setLossReasonCategory] =
    useState<DealLossReasonCategory>("PRICE_BUDGET");
  const [lostReason, setLostReason] = useState("");
  const [competitor, setCompetitor] = useState("");
  const [actualCloseDate, setActualCloseDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setStage(defaultOutcome);
      setLostReason("");
      setCompetitor("");
      setActualCloseDate(new Date().toISOString().slice(0, 10));
    }
  }, [isOpen, defaultOutcome]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deal) return;
    if (stage === "CLOSED_LOST" && lostReason.trim().length < 3) {
      toast.error("Please provide a descriptive lost reason (minimum 3 characters).");
      return;
    }
    setSubmitting(true);
    try {
      await closeDeal(deal.id || deal._id || "", {
        stage,
        ...(actualCloseDate ? { actualCloseDate: new Date(actualCloseDate).toISOString() } : {}),
        ...(stage === "CLOSED_LOST"
          ? {
              lostReason: lostReason.trim(),
              lossReasonCategory,
              ...(competitor.trim()
                ? { competitor: competitor.trim(), lostCompetitor: competitor.trim() }
                : {}),
            }
          : {}),
      });
      toast.success(
        stage === "CLOSED_WON"
          ? "Deal marked as Closed Won!"
          : "Deal marked as Closed Lost"
      );
      await onCompleted();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to close deal");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={deal ? `Close Deal — ${deal.title}` : "Close Deal"}
      description="Terminal closure updates status, win probability, and forecast analytics."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Select
          label="Closure Outcome"
          value={stage}
          onChange={(e) =>
            setStage(e.target.value as "CLOSED_WON" | "CLOSED_LOST")
          }
        >
          <option value="CLOSED_WON">Closed Won (100%)</option>
          <option value="CLOSED_LOST">Closed Lost (0%)</option>
        </Select>

        <Input
          label="Actual Close Date"
          type="date"
          value={actualCloseDate}
          onChange={(e) => setActualCloseDate(e.target.value)}
        />

        {stage === "CLOSED_LOST" && (
          <>
            <Select
              label="Loss Reason Category"
              value={lossReasonCategory}
              onChange={(e) =>
                setLossReasonCategory(e.target.value as DealLossReasonCategory)
              }
            >
              <option value="PRICE_BUDGET">Price / Budget</option>
              <option value="COMPETITOR">Lost to Competitor</option>
              <option value="TIMING">Timing / Deferred</option>
              <option value="PRODUCT_FIT">Product Fit / Gap</option>
              <option value="NO_DECISION">No Decision</option>
              <option value="CHAMPION_LEFT">Champion Left</option>
              <option value="OTHER">Other</option>
            </Select>

            <Textarea
              label="Loss Reason Details"
              required
              rows={3}
              value={lostReason}
              onChange={(e) => setLostReason(e.target.value)}
              placeholder="Explain why the deal was lost..."
            />

            <Input
              label="Competitor (Optional)"
              value={competitor}
              onChange={(e) => setCompetitor(e.target.value)}
              placeholder="e.g. Competitor CRM"
            />
          </>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            variant={stage === "CLOSED_LOST" ? "destructive" : "default"}
            disabled={submitting}
          >
            {submitting
              ? "Saving..."
              : stage === "CLOSED_WON"
              ? "Confirm Closed Won"
              : "Confirm Closed Lost"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ── Reopen Deal Modal ────────────────────────────────────────────────────────
export function ReopenDealModal({
  isOpen,
  onClose,
  deal,
  onCompleted,
}: {
  isOpen: boolean;
  onClose: () => void;
  deal: Deal | null;
  onCompleted: () => Promise<void> | void;
}) {
  const [targetStage, setTargetStage] = useState<
    "NEW" | "QUALIFIED" | "DEMO_MEETING" | "PROPOSAL_SENT" | "NEGOTIATION"
  >("NEGOTIATION");
  const [reopenReason, setReopenReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTargetStage("NEGOTIATION");
      setReopenReason("");
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deal || reopenReason.trim().length < 3) {
      toast.error("Provide a reason for reopening (minimum 3 characters).");
      return;
    }
    setSubmitting(true);
    try {
      await reopenDeal(deal.id || deal._id || "", {
        targetStage,
        reopenReason: reopenReason.trim(),
      });
      toast.success("Deal reopened cleanly");
      await onCompleted();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reopen deal");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={deal ? `Reopen Deal — ${deal.title}` : "Reopen Deal"}
      description="Restores the opportunity to an open pipeline stage and logs closure history."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Select
          label="Return to Stage"
          value={targetStage}
          onChange={(e) =>
            setTargetStage(
              e.target.value as
                | "NEW"
                | "QUALIFIED"
                | "DEMO_MEETING"
                | "PROPOSAL_SENT"
                | "NEGOTIATION"
            )
          }
        >
          <option value="NEW">New Opportunity</option>
          <option value="QUALIFIED">Qualified</option>
          <option value="DEMO_MEETING">Demo / Meeting</option>
          <option value="PROPOSAL_SENT">Proposal Sent</option>
          <option value="NEGOTIATION">In Negotiation</option>
        </Select>

        <Textarea
          label="Reopen Justification"
          required
          rows={3}
          value={reopenReason}
          onChange={(e) => setReopenReason(e.target.value)}
          placeholder="e.g. Budget approved for Q1 renewal expansion..."
        />

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={submitting}>
            {submitting ? "Reopening..." : "Reopen Deal"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ── Approve / Reject High-Value Deal Modal ───────────────────────────────────
export function ApproveDealModal({
  isOpen,
  onClose,
  deal,
  onCompleted,
}: {
  isOpen: boolean;
  onClose: () => void;
  deal: Deal | null;
  onCompleted: () => Promise<void> | void;
}) {
  const [decision, setDecision] = useState<DealApprovalDecision>("APPROVE");
  const [note, setNote] = useState("");
  const [forecastCategoryOverride, setForecastCategoryOverride] =
    useState<ForecastCategory | "">("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDecision("APPROVE");
      setNote("");
      setForecastCategoryOverride("");
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deal) return;
    setSubmitting(true);
    try {
      await approveDeal(deal.id || deal._id || "", {
        decision,
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(forecastCategoryOverride
          ? { forecastCategoryOverride }
          : {}),
      });
      toast.success(
        decision === "APPROVE"
          ? "Deal approved"
          : "Deal approval rejected"
      );
      await onCompleted();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit decision");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={deal ? `Deal Approval — ${deal.title}` : "Deal Approval"}
      description="Commercial sign-off for high-value deals (self-approval restricted below organization scope)."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Select
          label="Decision"
          value={decision}
          onChange={(e) => setDecision(e.target.value as DealApprovalDecision)}
        >
          <option value="APPROVE">Approve Deal</option>
          <option value="REJECT">Reject Approval Request</option>
        </Select>

        <Select
          label="Forecast Category Override (Optional)"
          value={forecastCategoryOverride}
          onChange={(e) =>
            setForecastCategoryOverride(e.target.value as ForecastCategory | "")
          }
        >
          <option value="">Keep current ({deal?.forecastCategory})</option>
          <option value="PIPELINE">Pipeline</option>
          <option value="BEST_CASE">Best Case</option>
          <option value="COMMIT">Commit</option>
        </Select>

        <Textarea
          label="Governance Review Note"
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Discount review, commercial terms, or approval rationale..."
        />

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            variant={decision === "REJECT" ? "destructive" : "default"}
            disabled={submitting}
          >
            {submitting
              ? "Submitting..."
              : decision === "APPROVE"
              ? "Approve Deal"
              : "Reject Deal"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ── Bulk Assign Deals Modal ──────────────────────────────────────────────────
export function BulkAssignDealsModal({
  isOpen,
  onClose,
  dealIds,
  owners,
  onCompleted,
}: {
  isOpen: boolean;
  onClose: () => void;
  dealIds: string[];
  owners: AssignableOwner[];
  onCompleted: () => Promise<void> | void;
}) {
  const [ownerId, setOwnerId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setOwnerId(owners[0]?.userId || owners[0]?.id || "");
    }
  }, [isOpen, owners]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerId || dealIds.length === 0) return;
    setSubmitting(true);
    try {
      const res = await bulkAssignDeals(dealIds, ownerId);
      toast.success(`Reassigned ${res.assignedCount} deal(s)`);
      await onCompleted();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk assignment failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Bulk Assign ${dealIds.length} Selected Deal(s)`}
      description="All selected opportunities will be reassigned within your authorized team scope."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Select
          label="New Owner"
          required
          value={ownerId}
          onChange={(e) => setOwnerId(e.target.value)}
        >
          <option value="">Select target owner...</option>
          {owners.map((o) => {
            const val = o.userId || o.id || "";
            return (
              <option key={val} value={val}>
                {o.name || o.email} ({o.email})
              </option>
            );
          })}
        </Select>

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={!ownerId || submitting}>
            {submitting ? "Assigning..." : "Bulk Assign"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
