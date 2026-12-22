"use client";

import * as React from "react";
import { AlertTriangle, Clock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  CALL_STATUS_OPTIONS,
  extractCooldownSecondsFromError,
  formatMmSs,
  INTEREST_OPTIONS,
  validateCallOutcomeDraft,
} from "../callingHelpers";
import { submitCallAttempt } from "../recruitmentService";
import type {
  CallOutcomeStatus,
  CallRateLimitStatus,
  CandidateApplication,
  CandidateInterest,
} from "../types";

export { formatMmSs, validateCallOutcomeDraft, extractCooldownSecondsFromError };

interface CallingOutcomeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  application: CandidateApplication | null;
  rateLimitStatus: CallRateLimitStatus | null;
  onSubmitted: (updatedRateLimit: CallRateLimitStatus) => void;
}

/**
 * Manual phone-call outcome logger.
 * Intentionally contains NO integrated dialer, Start Call trigger,
 * timer, or call-start timestamp; executives place calls on their own phone
 * externally and submit only the verified call outcome here.
 */
export function CallingOutcomeModal({
  open,
  onOpenChange,
  application,
  rateLimitStatus,
  onSubmitted,
}: CallingOutcomeModalProps) {
  const [callStatus, setCallStatus] = React.useState<CallOutcomeStatus>("CONNECTED");
  const [candidateInterest, setCandidateInterest] =
    React.useState<CandidateInterest>("INTERESTED");
  const [remarks, setRemarks] = React.useState("");
  const [rejectionReason, setRejectionReason] = React.useState("");
  const [nextAction, setNextAction] = React.useState("");
  const [followUpDateTime, setFollowUpDateTime] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = React.useState<number>(0);

  const [idempotencyKey, setIdempotencyKey] = React.useState<string>(() =>
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `call-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  React.useEffect(() => {
    if (rateLimitStatus?.isInCooldown && rateLimitStatus.remainingCooldownSeconds > 0) {
      setCooldownSeconds(rateLimitStatus.remainingCooldownSeconds);
    } else if (rateLimitStatus && !rateLimitStatus.isInCooldown) {
      setCooldownSeconds(0);
    }
  }, [rateLimitStatus]);

  React.useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const id = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldownSeconds > 0]);

  const regenerateKey = () => {
    setIdempotencyKey(
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `call-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!application) return;

    const validationMsg = validateCallOutcomeDraft({
      callStatus,
      remarks,
      rejectionReason,
      followUpDateTime,
    });
    if (validationMsg) {
      setFormError(validationMsg);
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      const result = await submitCallAttempt(application.id, {
        callStatus,
        candidateInterest,
        remarks: remarks.trim() || undefined,
        rejectionReason: rejectionReason.trim() || undefined,
        nextAction: nextAction.trim() || undefined,
        followUpDateTime: followUpDateTime
          ? new Date(followUpDateTime).toISOString()
          : undefined,
        idempotencyKey,
      });

      toast.success(
        result.deduplicated
          ? "Call outcome already recorded (idempotent submission)."
          : "Call outcome saved. Submitted At and Last Contacted updated.",
      );
      setRemarks("");
      setRejectionReason("");
      setNextAction("");
      setFollowUpDateTime("");
      regenerateKey();
      onSubmitted(result.rateLimitStatus);
      onOpenChange(false);
    } catch (err) {
      const cooldown = extractCooldownSecondsFromError(err);
      if (cooldown !== null) {
        setCooldownSeconds(cooldown);
        setFormError(
          `Rolling call limit reached. Submission paused for ${formatMmSs(cooldown)} — your form draft is preserved.`,
        );
        toast.warning(
          `Rate limit reached. Cooldown active (${formatMmSs(cooldown)}). Form draft kept intact.`,
        );
      } else {
        const msg = err instanceof Error ? err.message : "Failed to save call outcome";
        setFormError(msg);
        toast.error(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isCooldownBlocked = cooldownSeconds > 0;

  return (
    <Modal
      isOpen={open}
      onClose={() => onOpenChange(false)}
      title="Record Manual Call Outcome"
      description={`Call ${application?.candidate?.name ?? "candidate"} (${
        application?.candidate?.mobile ?? "—"
      }) using your external phone, then submit the verified outcome below. Submitted At & Last Contacted are stamped automatically by the server on save.`}
      className="max-w-lg"
    >
      <div className="space-y-3.5">
        {rateLimitStatus && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
            <span className="text-muted-foreground">
              Rolling Window Quota: {rateLimitStatus.activeCount}/
              {rateLimitStatus.maxCalls} calls used in{" "}
              {Math.round(rateLimitStatus.windowSeconds / 60)} min
            </span>
            <Badge variant={isCooldownBlocked ? "destructive" : "secondary"}>
              {isCooldownBlocked
                ? `Cooldown ${formatMmSs(cooldownSeconds)}`
                : `${rateLimitStatus.remainingCalls} remaining`}
            </Badge>
          </div>
        )}

        {isCooldownBlocked && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <Clock className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
            <div className="space-y-0.5">
              <div className="font-semibold">
                Call Submission Cooldown Active: {formatMmSs(cooldownSeconds)}
              </div>
              <p className="opacity-90">
                Maximum {rateLimitStatus?.maxCalls ?? 3} successful call submissions reached
                within the rolling window. Your form notes are preserved — only submission is
                disabled until cooldown ends.
              </p>
            </div>
          </div>
        )}

        {formError && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Call Status"
              required
              value={callStatus}
              options={CALL_STATUS_OPTIONS}
              onChange={(e) => setCallStatus(e.target.value as CallOutcomeStatus)}
            />
            <Select
              label="Candidate Interest"
              value={candidateInterest}
              options={INTEREST_OPTIONS}
              onChange={(e) => setCandidateInterest(e.target.value as CandidateInterest)}
            />
          </div>

          <Textarea
            label="Call Remarks"
            required={callStatus === "NO_ANSWER"}
            optional={callStatus !== "NO_ANSWER"}
            rows={3}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Summary of phone conversation, availability, salary discussion..."
          />

          {(callStatus === "NOT_INTERESTED" ||
            candidateInterest === "NOT_INTERESTED") && (
            <Input
              label="Rejection / Non-Interest Reason"
              required
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="e.g., Salary mismatch, location not feasible, accepted another offer"
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Next Action"
              optional
              value={nextAction}
              onChange={(e) => setNextAction(e.target.value)}
              placeholder="e.g., Send JD on email"
            />
            <Input
              label="Follow-up Date/Time"
              required={callStatus === "CALL_BACK_REQUESTED"}
              optional={callStatus !== "CALL_BACK_REQUESTED"}
              type="datetime-local"
              value={followUpDateTime}
              onChange={(e) => setFollowUpDateTime(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Close
            </Button>
            <Button
              type="submit"
              disabled={submitting || isCooldownBlocked}
              data-testid="submit-call-outcome-btn"
            >
              {submitting
                ? "Submitting..."
                : isCooldownBlocked
                  ? `Wait ${formatMmSs(cooldownSeconds)}`
                  : "Submit Call Outcome"}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
