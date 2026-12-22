"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarClock, CheckCircle2, ExternalLink, History } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { updateCandidateFollowup } from "../recruitmentService";
import type {
  CandidateFollowupStatus,
  RecruiterOption,
  RecruitmentCandidateFollowup,
} from "../types";

interface CandidateFollowupActionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  followup: RecruitmentCandidateFollowup | null;
  canUpdate: boolean;
  canReassign: boolean;
  executives: RecruiterOption[];
  onUpdated: (updated: RecruitmentCandidateFollowup) => void;
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

export function CandidateFollowupActionModal({
  open,
  onOpenChange,
  followup,
  canUpdate,
  canReassign,
  executives,
  onUpdated,
}: CandidateFollowupActionModalProps) {
  const [status, setStatus] = React.useState<CandidateFollowupStatus>("PENDING");
  const [scheduledAtLocal, setScheduledAtLocal] = React.useState("");
  const [rescheduleReason, setRescheduleReason] = React.useState("");
  const [nextAction, setNextAction] = React.useState("");
  const [completionRemarks, setCompletionRemarks] = React.useState("");
  const [ownerId, setOwnerId] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open || !followup) return;
    setStatus(followup.status);
    setScheduledAtLocal(toDatetimeLocalValue(followup.scheduledAt));
    setRescheduleReason(followup.rescheduleReason ?? "");
    setNextAction(followup.nextAction ?? "");
    setCompletionRemarks(followup.completionRemarks ?? "");
    setOwnerId(followup.ownerId ?? followup.ownerUserId ?? "");
  }, [open, followup]);

  if (!followup) return null;

  const bucket = followup.bucket ?? followup.computedBucket ?? followup.status;
  const originalLocal = toDatetimeLocalValue(followup.scheduledAt);
  const originalOwner = followup.ownerId ?? followup.ownerUserId ?? "";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status === "COMPLETED" && !completionRemarks.trim()) {
      toast.error("Outcome / completion remarks are required when marking Completed.");
      return;
    }

    const payload: Partial<{
      status: CandidateFollowupStatus;
      completionRemarks: string;
      scheduledAt: string;
      rescheduleReason: string;
      nextAction: string;
      ownerId: string;
    }> = {
      status,
      nextAction: nextAction.trim(),
    };

    if (completionRemarks.trim()) {
      payload.completionRemarks = completionRemarks.trim();
    }
    if (scheduledAtLocal && scheduledAtLocal !== originalLocal) {
      payload.scheduledAt = new Date(scheduledAtLocal).toISOString();
      if (rescheduleReason.trim()) {
        payload.rescheduleReason = rescheduleReason.trim();
      }
      if (followup.status !== "COMPLETED" && status !== "COMPLETED" && status !== "CANCELLED") {
        payload.status = "PENDING";
      }
    }
    if (canReassign && ownerId && ownerId !== originalOwner) {
      payload.ownerId = ownerId;
    }

    setSaving(true);
    try {
      const updated = await updateCandidateFollowup(followup.id, payload);
      toast.success(`Follow-up ${followup.followupCode} updated.`);
      onUpdated(updated);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update follow-up");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={() => onOpenChange(false)}
      title={`Candidate Follow-up (${followup.followupCode})`}
      description="Update outcome, reschedule, reassign owner, or inspect chronological follow-up history."
      className="max-w-2xl max-h-[90vh] overflow-y-auto"
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-lg border border-border p-3 space-y-1.5 bg-muted/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={
                  bucket === "OVERDUE"
                    ? "destructive"
                    : bucket === "DUE_TODAY"
                      ? "default"
                      : "outline"
                }
              >
                {bucket.replace(/_/g, " ")}
              </Badge>
              <span className="font-semibold">
                {followup.candidate?.name || followup.candidate?.candidateCode || "Candidate"}
              </span>
              {followup.candidate?.mobile && (
                <span className="text-muted-foreground">({followup.candidate.mobile})</span>
              )}
            </div>
            <Link
              href={`/hr/recruitment/applications/${followup.applicationId}`}
              className="text-primary hover:underline inline-flex items-center gap-1 text-[11px]"
            >
              <span>{followup.application?.applicationCode || "Open 360"}</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>

          <div className="text-[11px] text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
            {followup.client?.name && <span>Client: {followup.client.name}</span>}
            {followup.job?.title && <span>Job: {followup.job.title}</span>}
            <span>
              Assigned To:{" "}
              <strong className="text-foreground">{followup.ownerName || "Executive"}</strong>
            </span>
            <span>Due: {new Date(followup.scheduledAt).toLocaleString()}</span>
          </div>
          <div>
            <span className="text-muted-foreground">Reason: </span>
            <span>{followup.reason}</span>
          </div>
        </div>

        {(canUpdate || canReassign) && (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {canUpdate && (
                <Select
                  label="Follow-up Status"
                  value={status}
                  options={[
                    { value: "PENDING", label: "Pending / Scheduled" },
                    { value: "COMPLETED", label: "Completed" },
                    { value: "CANCELLED", label: "Cancelled" },
                  ]}
                  onChange={(e) => setStatus(e.target.value as CandidateFollowupStatus)}
                />
              )}
              {canReassign && (
                <Select
                  label="Assigned Executive Owner"
                  optional
                  value={ownerId}
                  options={[
                    { value: "", label: "Keep Current Owner" },
                    ...executives.map((exec) => ({ value: exec.id, label: exec.name })),
                  ]}
                  onChange={(e) => setOwnerId(e.target.value)}
                />
              )}
              {canUpdate && (
                <Input
                  label="Schedule / Reschedule Date & Time"
                  type="datetime-local"
                  value={scheduledAtLocal}
                  onChange={(e) => setScheduledAtLocal(e.target.value)}
                />
              )}
              {canUpdate && (
                <Input
                  label="Next Action"
                  optional
                  value={nextAction}
                  onChange={(e) => setNextAction(e.target.value)}
                  placeholder="e.g. Confirm interview slot or call back"
                />
              )}
            </div>

            {canUpdate && scheduledAtLocal !== originalLocal && (
              <Input
                label="Reschedule Reason"
                optional
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
                placeholder="Reason for changing follow-up time..."
              />
            )}

            {canUpdate && (
              <Textarea
                label={
                  status === "COMPLETED"
                    ? "Completion Outcome / Remarks (Required for Complete)"
                    : "Outcome / Notes"
                }
                optional={status !== "COMPLETED"}
                rows={2}
                value={completionRemarks}
                onChange={(e) => setCompletionRemarks(e.target.value)}
                placeholder="Summary of candidate conversation outcome or follow-up result..."
              />
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => onOpenChange(false)}
              >
                Close
              </Button>
              <Button type="submit" disabled={saving} className="gap-1.5">
                {status === "COMPLETED" ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <CalendarClock className="h-3.5 w-3.5" />
                )}
                {saving ? "Saving..." : "Save Follow-up"}
              </Button>
            </div>
          </form>
        )}

        {/* Chronological History */}
        <div className="rounded-lg border border-border p-3 space-y-2">
          <div className="font-semibold flex items-center gap-1.5">
            <History className="h-3.5 w-3.5 text-primary" />
            Follow-up History ({followup.history?.length ?? 0})
          </div>
          {(followup.history?.length ?? 0) > 0 ? (
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {[...followup.history!]
                .sort(
                  (a, b) =>
                    new Date(b.changedAt).getTime() - new Date(a.changedAt).getTime(),
                )
                .map((h, idx) => (
                  <div
                    key={idx}
                    className="border-b border-border/50 pb-1.5 last:border-b-0 space-y-0.5 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">
                        {h.action}
                        {h.fromStatus && h.toStatus && h.fromStatus !== h.toStatus
                          ? ` (${h.fromStatus} → ${h.toStatus})`
                          : ""}
                      </span>
                      <span className="text-muted-foreground">
                        {h.changedByName || "User"} •{" "}
                        {new Date(h.changedAt).toLocaleString()}
                      </span>
                    </div>
                    {h.previousScheduledAt && h.newScheduledAt && (
                      <div className="text-muted-foreground">
                        Rescheduled: {new Date(h.previousScheduledAt).toLocaleString()} →{" "}
                        {new Date(h.newScheduledAt).toLocaleString()}
                      </div>
                    )}
                    {h.fromOwnerId && h.toOwnerId && (
                      <div className="text-muted-foreground">
                        Reassigned: {h.fromOwnerName || h.fromOwnerId} →{" "}
                        {h.toOwnerName || h.toOwnerId}
                      </div>
                    )}
                    {h.remarks && <div>{h.remarks}</div>}
                    {h.nextAction && (
                      <div className="text-muted-foreground">Next Action: {h.nextAction}</div>
                    )}
                  </div>
                ))}
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              Scheduled by {followup.createdByName || "Recruiter"} on{" "}
              {new Date(followup.submittedAt).toLocaleString()}.
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
