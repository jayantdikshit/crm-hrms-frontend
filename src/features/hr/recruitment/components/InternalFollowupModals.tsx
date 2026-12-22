"use client";

import * as React from "react";
import {
  CheckCircle2,
  Clock,
  Lock,
  MessageSquare,
  RotateCcw,
  Send,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  acknowledgeInternalFollowup,
  addInternalFollowupMessage,
  closeInternalFollowup,
  createInternalFollowupRequest,
  reassignInternalFollowup,
  reopenInternalFollowup,
  requestMoreInfoInternalFollowup,
  respondToInternalFollowup,
} from "../recruitmentService";
import type {
  InternalFollowupCategory,
  InternalFollowupRequest,
  ManagerResponseStatus,
  RecruiterOption,
  RecruitmentPriority,
} from "../types";

export const INTERNAL_CATEGORY_OPTIONS: Array<{
  value: InternalFollowupCategory;
  label: string;
}> = [
  { value: "REQUEST_SELECTION_STATUS", label: "Request Selection Status" },
  { value: "INTERVIEW_FEEDBACK_PENDING", label: "Interview Feedback Pending" },
  { value: "CLIENT_FEEDBACK_PENDING", label: "Client Feedback Pending" },
  { value: "SELECTION_CONFIRMATION_REQUIRED", label: "Selection Confirmation Required" },
  { value: "REJECTION_REASON_REQUIRED", label: "Rejection Reason Required" },
  { value: "FURTHER_INTERVIEW_CONFIRMATION", label: "Further Interview Confirmation" },
  { value: "OFFER_STATUS_PENDING", label: "Offer Status Pending" },
  { value: "OFFER_ACCEPTANCE_CONFIRMATION", label: "Offer Acceptance Confirmation" },
  { value: "JOINING_CONFIRMATION_PENDING", label: "Joining Confirmation Pending" },
  { value: "OTHER", label: "Other" },
];

export const MANAGER_RESPONSE_STATUS_OPTIONS: Array<{
  value: ManagerResponseStatus;
  label: string;
}> = [
  { value: "SELECTED", label: "Selected (Verified Client Decision)" },
  { value: "REJECTED", label: "Rejected (Verified Client Decision)" },
  { value: "ON_HOLD", label: "On Hold" },
  { value: "FURTHER_INTERVIEW_REQUIRED", label: "Further Interview Required" },
  { value: "INTERVIEW_FEEDBACK_PENDING", label: "Interview Feedback Pending" },
  { value: "CLIENT_DECISION_PENDING", label: "Client Decision Pending" },
  { value: "OFFER_IN_PROGRESS", label: "Offer in Progress" },
  { value: "OFFER_RELEASED", label: "Offer Released" },
  { value: "OFFER_ACCEPTED", label: "Offer Accepted" },
  { value: "OFFER_DECLINED", label: "Offer Declined" },
  { value: "JOINING_PENDING", label: "Joining Pending" },
  { value: "JOINED", label: "Joined" },
  { value: "NOT_JOINED", label: "Not Joined" },
  { value: "OTHER", label: "Other" },
];

const VERIFIED_REQUIRED_RESPONSES = new Set<ManagerResponseStatus>([
  "SELECTED",
  "REJECTED",
  "OFFER_RELEASED",
  "OFFER_ACCEPTED",
  "OFFER_DECLINED",
  "JOINED",
  "NOT_JOINED",
]);

interface RequestManagerUpdateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  applicationId: string;
  candidateName?: string;
  defaultManagerId?: string;
  managers: RecruiterOption[];
  canSelectManager: boolean;
  onCreated: (created: InternalFollowupRequest) => void;
}

export function RequestManagerUpdateModal({
  open,
  onOpenChange,
  applicationId,
  candidateName,
  defaultManagerId,
  managers,
  canSelectManager,
  onCreated,
}: RequestManagerUpdateModalProps) {
  const [category, setCategory] = React.useState<InternalFollowupCategory>(
    "REQUEST_SELECTION_STATUS",
  );
  const [priority, setPriority] = React.useState<RecruitmentPriority>("HIGH");
  const [message, setMessage] = React.useState("");
  const [dueDate, setDueDate] = React.useState("");
  const [assignedHrManagerId, setAssignedHrManagerId] = React.useState(
    defaultManagerId || "",
  );
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (defaultManagerId) {
      setAssignedHrManagerId(defaultManagerId);
    }
  }, [defaultManagerId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim().length < 5) {
      toast.error("Please enter a meaningful request message (at least 5 characters).");
      return;
    }
    setSubmitting(true);
    try {
      const created = await createInternalFollowupRequest({
        applicationId,
        requestCategory: category,
        priority,
        requestMessage: message.trim(),
        requestedDueDate: dueDate ? new Date(dueDate).toISOString() : undefined,
        assignedHrManagerId:
          canSelectManager && assignedHrManagerId ? assignedHrManagerId : undefined,
      });
      toast.success(
        `Internal follow-up request ${created.requestCode} sent to HR Manager.`,
      );
      setMessage("");
      setDueDate("");
      onCreated(created);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit request");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={() => onOpenChange(false)}
      title="Request Status Update from HR Manager"
      description={`Internal communication for ${
        candidateName ?? "candidate"
      }. This creates a tracked request without generating a fake candidate call or modifying Last Contacted.`}
      className="max-w-lg"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Request Category"
            required
            value={category}
            options={INTERNAL_CATEGORY_OPTIONS}
            onChange={(e) => setCategory(e.target.value as InternalFollowupCategory)}
          />
          <Select
            label="Priority"
            value={priority}
            options={[
              { value: "LOW", label: "Low" },
              { value: "MEDIUM", label: "Medium" },
              { value: "HIGH", label: "High" },
              { value: "URGENT", label: "Urgent" },
            ]}
            onChange={(e) => setPriority(e.target.value as RecruitmentPriority)}
          />
        </div>

        {canSelectManager && managers.length > 0 && (
          <Select
            label="Assigned HR Manager"
            value={assignedHrManagerId}
            options={[
              { value: "", label: "Auto-assigned from application" },
              ...managers.map((m) => ({
                value: m.id,
                label: `${m.name} (${m.email})`,
              })),
            ]}
            onChange={(e) => setAssignedHrManagerId(e.target.value)}
          />
        )}

        <Input
          label="Requested Due Date"
          optional
          type="datetime-local"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
        />

        <Textarea
          label="Request Message"
          required
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="e.g., Candidate cleared L2 interview on Tuesday. Please confirm client selection status or feedback."
        />

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting} className="gap-1.5">
            <Send className="h-3.5 w-3.5" />
            {submitting ? "Sending..." : "Send Request to Manager"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

interface InternalFollowupDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  request: InternalFollowupRequest | null;
  canRespond: boolean;
  canReassign: boolean;
  canReopen: boolean;
  canClose: boolean;
  managers: RecruiterOption[];
  onUpdated: (updated: InternalFollowupRequest) => void;
}

export function InternalFollowupDetailDialog({
  open,
  onOpenChange,
  request,
  canRespond,
  canReassign,
  canReopen,
  canClose,
  managers,
  onUpdated,
}: InternalFollowupDetailDialogProps) {
  const [replyText, setReplyText] = React.useState("");
  const [isInternalNote, setIsInternalNote] = React.useState(false);
  const [responseStatus, setResponseStatus] =
    React.useState<ManagerResponseStatus>("CLIENT_DECISION_PENDING");
  const [clientFeedback, setClientFeedback] = React.useState("");
  const [rejectionReason, setRejectionReason] = React.useState("");
  const [offerDetails, setOfferDetails] = React.useState("");
  const [nextUpdateDate, setNextUpdateDate] = React.useState("");
  const [managerRemarks, setManagerRemarks] = React.useState("");
  const [isVerifiedClientUpdate, setIsVerifiedClientUpdate] = React.useState(false);
  const [resolveImmediately, setResolveImmediately] = React.useState(false);
  const [missingInfoNote, setMissingInfoNote] = React.useState("");
  const [reopenReason, setReopenReason] = React.useState("");
  const [reassignTargetId, setReassignTargetId] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!open || !request) return;
    setReplyText("");
    setIsInternalNote(false);
    setResponseStatus(request.latestResponse?.responseStatus ?? "CLIENT_DECISION_PENDING");
    setClientFeedback("");
    setRejectionReason("");
    setOfferDetails("");
    setNextUpdateDate("");
    setManagerRemarks("");
    setIsVerifiedClientUpdate(false);
    setResolveImmediately(false);
    setMissingInfoNote("");
    setReopenReason("");
    setReassignTargetId("");
  }, [open, request?.id]);

  if (!request) return null;

  const requiresVerify = VERIFIED_REQUIRED_RESPONSES.has(responseStatus);
  const requiresRejectReason = responseStatus === "REJECTED";

  const runAction = async (fn: () => Promise<InternalFollowupRequest>, msg: string) => {
    setBusy(true);
    try {
      const updated = await fn();
      onUpdated(updated);
      toast.success(msg);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={() => onOpenChange(false)}
      title={`${request.requestCode} — ${request.status.replace(/_/g, " ")}`}
      description={`${request.candidate?.name ?? "Candidate"} • ${
        request.application?.applicationCode ?? request.applicationId
      }${request.client?.name ? ` • ${request.client.name}` : ""}${
        request.job?.title ? ` (${request.job.title})` : ""
      }`}
      className="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{request.status.replace(/_/g, " ")}</Badge>
          <Badge
            variant={request.isOverdue || request.slaBreached ? "destructive" : "secondary"}
          >
            {request.priority}
          </Badge>
          {request.isOverdue && <Badge variant="destructive">Overdue</Badge>}
          {!request.isOverdue && request.isDueToday && (
            <Badge variant="secondary">Due Today</Badge>
          )}
          {request.slaBreached && <Badge variant="destructive">SLA Breached</Badge>}
        </div>

        {/* Request Context */}
        <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">
              Category: {request.requestCategory.replace(/_/g, " ")}
            </span>
            {request.slaDueAt && (
              <span className="text-muted-foreground flex items-center gap-1">
                <Clock className="h-3 w-3" />
                Due: {new Date(request.slaDueAt).toLocaleString()}
              </span>
            )}
          </div>
          <p className="text-foreground">{request.requestMessage}</p>
          <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
            <span>Requested By: {request.requestedByName ?? "HR Executive"}</span>
            <span>• Assigned Manager: {request.assignedHrManagerName ?? "HR Manager"}</span>
            {request.client?.name && <span>• Client: {request.client.name}</span>}
            {request.job?.title && <span>• Job: {request.job.title}</span>}
          </div>
          {request.reopenedReason && (
            <div className="pt-1 text-amber-700 dark:text-amber-300">
              <span className="font-medium">Reopen Reason: </span>
              {request.reopenedReason}
            </div>
          )}
        </div>

        {/* Latest Verified / Manager Response */}
        {request.latestResponse && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Latest Manager Status:{" "}
                {request.latestResponse.responseStatus.replace(/_/g, " ")}
              </div>
              <Badge
                variant={request.latestResponse.isVerifiedClientUpdate ? "default" : "outline"}
              >
                {request.latestResponse.isVerifiedClientUpdate
                  ? "Verified Client Update"
                  : "Unconfirmed / Pending"}
              </Badge>
            </div>
            {request.latestResponse.clientFeedback && (
              <div>
                <span className="font-medium">Client Feedback: </span>
                {request.latestResponse.clientFeedback}
              </div>
            )}
            {request.latestResponse.rejectionReason && (
              <div className="text-rose-600 dark:text-rose-400">
                <span className="font-medium">Rejection Reason: </span>
                {request.latestResponse.rejectionReason}
              </div>
            )}
            {request.latestResponse.managerRemarks && (
              <div>
                <span className="font-medium">Manager Remarks: </span>
                {request.latestResponse.managerRemarks}
              </div>
            )}
            <div className="text-muted-foreground">
              Responded by {request.latestResponse.respondedByName} at{" "}
              {new Date(request.latestResponse.submittedAt).toLocaleString()}
              {request.latestResponse.expectedNextUpdateDate
                ? ` • Next update expected: ${new Date(
                    request.latestResponse.expectedNextUpdateDate,
                  ).toLocaleDateString()}`
                : ""}
            </div>
          </div>
        )}

        {/* Chronological Conversation History */}
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Chronological Internal History ({request.history?.length ?? 0})
          </h4>
          <div className="max-h-52 overflow-y-auto space-y-2 rounded-lg border border-border p-2.5 bg-background">
            {(request.history ?? []).map((entry) => (
              <div
                key={entry.entryId}
                className="rounded-md border border-border/60 p-2 text-xs space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-medium">
                    <span>{entry.actorName}</span>
                    <Badge variant="outline" className="text-[10px]">
                      {entry.action.replace(/_/g, " ")}
                    </Badge>
                    {entry.isInternalNote && (
                      <Badge variant="secondary" className="text-[10px] gap-1">
                        <Lock className="h-2.5 w-2.5" />
                        Private Internal Note
                      </Badge>
                    )}
                  </div>
                  <span className="text-[10px] text-muted-foreground">
                    {new Date(entry.timestamp).toLocaleString()}
                  </span>
                </div>
                <p className="text-muted-foreground">{entry.message}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Add Reply / Private Note */}
        <div className="rounded-lg border border-border p-3 space-y-2">
          <div className="text-xs font-semibold flex items-center gap-1.5">
            <MessageSquare className="h-3.5 w-3.5" />
            Add Follow-up Reply / Note
          </div>
          <Textarea
            rows={2}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Write a reply or internal team note..."
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            {canRespond ? (
              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={isInternalNote}
                  onChange={(e) => setIsInternalNote(e.target.checked)}
                />
                Mark as private Manager note (never visible to candidates)
              </label>
            ) : (
              <span className="text-[11px] text-muted-foreground">
                Reply goes to assigned HR Manager
              </span>
            )}
            <Button
              type="button"
              size="sm"
              disabled={busy || replyText.trim().length < 2}
              onClick={() =>
                void runAction(async () => {
                  const updated = await addInternalFollowupMessage(request.id, {
                    message: replyText.trim(),
                    isInternalNote: canRespond ? isInternalNote : false,
                  });
                  setReplyText("");
                  return updated;
                }, "Message recorded")
              }
            >
              Post Reply
            </Button>
          </div>
        </div>

        {/* HR Manager Controls */}
        {canRespond && (
          <div className="rounded-lg border border-primary/25 bg-primary/5 p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5" />
                HR Manager Response &amp; Controls
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {request.status === "NEW" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void runAction(
                        () =>
                          acknowledgeInternalFollowup(request.id, {
                            status: "ACKNOWLEDGED",
                            comment: "Acknowledged by HR Manager",
                          }),
                        "Request acknowledged",
                      )
                    }
                  >
                    Acknowledge
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void runAction(
                      () =>
                        acknowledgeInternalFollowup(request.id, {
                          status: "WAITING_FOR_CLIENT",
                          comment: "Following up with client SPOC for verified status",
                        }),
                      "Marked Waiting for Client",
                    )
                  }
                >
                  Mark Waiting for Client
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <Select
                label="Structured Candidate Status"
                required
                value={responseStatus}
                options={MANAGER_RESPONSE_STATUS_OPTIONS}
                onChange={(e) => setResponseStatus(e.target.value as ManagerResponseStatus)}
              />
              <Input
                label="Expected Next Update Date"
                type="date"
                value={nextUpdateDate}
                onChange={(e) => setNextUpdateDate(e.target.value)}
              />
              <div className="sm:col-span-2">
                <Input
                  label="Client Feedback / Summary"
                  value={clientFeedback}
                  onChange={(e) => setClientFeedback(e.target.value)}
                  placeholder="Verified update received from client hiring manager..."
                />
              </div>
              {requiresRejectReason && (
                <div className="sm:col-span-2">
                  <Input
                    label="Rejection Reason"
                    required
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Required when reporting Rejected status"
                  />
                </div>
              )}
              <Input
                label="Offer Details (if applicable)"
                value={offerDetails}
                onChange={(e) => setOfferDetails(e.target.value)}
                placeholder="CTC, joining date window..."
              />
              <Input
                label="Manager Remarks"
                value={managerRemarks}
                onChange={(e) => setManagerRemarks(e.target.value)}
                placeholder="Guidance or next steps for Executive"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isVerifiedClientUpdate}
                    onChange={(e) => setIsVerifiedClientUpdate(e.target.checked)}
                  />
                  <span>
                    Confirmed as verified update from client/hiring team
                    {requiresVerify ? " (Required for Selected/Rejected/Offer/Joined)" : ""}
                  </span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resolveImmediately}
                    onChange={(e) => setResolveImmediately(e.target.checked)}
                  />
                  <span>Mark request Resolved after submitting response</span>
                </label>
              </div>

              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => {
                  if (requiresVerify && !isVerifiedClientUpdate) {
                    toast.error(
                      "Verified client confirmation checkbox is required before reporting Selected, Rejected, Offer, or Joined.",
                    );
                    return;
                  }
                  if (requiresRejectReason && !rejectionReason.trim()) {
                    toast.error("Rejection reason is required for Rejected response.");
                    return;
                  }
                  void runAction(
                    () =>
                      respondToInternalFollowup(request.id, {
                        responseStatus,
                        clientFeedback: clientFeedback.trim() || undefined,
                        rejectionReason: rejectionReason.trim() || undefined,
                        offerDetails: offerDetails.trim() || undefined,
                        expectedNextUpdateDate: nextUpdateDate
                          ? new Date(nextUpdateDate).toISOString()
                          : undefined,
                        managerRemarks: managerRemarks.trim() || undefined,
                        isVerifiedClientUpdate,
                        resolveImmediately,
                      }),
                    "Structured Manager response saved",
                  );
                }}
              >
                Submit Manager Response
              </Button>
            </div>

            {/* Request More Info */}
            <div className="pt-2 border-t border-border/60 flex flex-col sm:flex-row gap-2">
              <Input
                value={missingInfoNote}
                onChange={(e) => setMissingInfoNote(e.target.value)}
                placeholder="Specify missing info required from Executive..."
                className="text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy || missingInfoNote.trim().length < 5}
                onClick={() =>
                  void runAction(async () => {
                    const updated = await requestMoreInfoInternalFollowup(request.id, {
                      missingInfoNote: missingInfoNote.trim(),
                    });
                    setMissingInfoNote("");
                    return updated;
                  }, "Requested additional information from Executive")
                }
              >
                Ask More Info
              </Button>
            </div>
          </div>
        )}

        {/* Reassign / Reopen / Close row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border text-xs">
          {canReassign && managers.length > 0 && (
            <div className="flex items-center gap-1.5">
              <Select
                value={reassignTargetId}
                options={[
                  { value: "", label: "Reassign Manager..." },
                  ...managers.map((m) => ({ value: m.id, label: m.name })),
                ]}
                onChange={(e) => setReassignTargetId(e.target.value)}
                className="w-44 h-8 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy || !reassignTargetId}
                onClick={() =>
                  void runAction(
                    () =>
                      reassignInternalFollowup(request.id, {
                        assignedHrManagerId: reassignTargetId,
                      }),
                    "Internal request reassigned",
                  )
                }
              >
                Reassign
              </Button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {canReopen &&
              (request.status === "RESOLVED" ||
                request.status === "CLOSED" ||
                request.status === "RESPONSE_SUBMITTED") && (
                <div className="flex items-center gap-1.5">
                  <Input
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    placeholder="Reopen reason..."
                    className="h-8 w-44 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy || reopenReason.trim().length < 5}
                    onClick={() =>
                      void runAction(async () => {
                        const updated = await reopenInternalFollowup(request.id, {
                          reason: reopenReason.trim(),
                        });
                        setReopenReason("");
                        return updated;
                      }, "Request reopened with preserved history")
                    }
                  >
                    <RotateCcw className="h-3 w-3 mr-1" />
                    Reopen
                  </Button>
                </div>
              )}

            {canClose && request.status !== "CLOSED" && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() =>
                  void runAction(
                    () =>
                      closeInternalFollowup(request.id, {
                        resolutionNote: "Closed after completion",
                      }),
                    "Request closed",
                  )
                }
              >
                Close Request
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
