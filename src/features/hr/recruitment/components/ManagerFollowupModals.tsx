"use client";

import * as React from "react";
import { CheckCircle2, Clock, History, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  completeManagerFollowup,
  createManagerFollowup,
  reassignManagerFollowup,
  reopenManagerFollowup,
  updateManagerFollowupStatus,
} from "../recruitmentService";
import type {
  ManagerFollowupAssignment,
  ManagerFollowupCategory,
  ManagerFollowupStatus,
  RecruiterOption,
  RecruitmentPriority,
} from "../types";

export const MANAGER_FOLLOWUP_CATEGORIES: Array<{
  value: ManagerFollowupCategory;
  label: string;
}> = [
  { value: "CONFIRM_INTERVIEW_AVAILABILITY", label: "Confirm Interview Availability" },
  { value: "CONFIRM_OFFER_ACCEPTANCE", label: "Confirm Offer Acceptance" },
  { value: "VERIFY_JOINING_DATE", label: "Verify Expected Joining Date" },
  { value: "COLLECT_PENDING_DOCUMENTS", label: "Collect Pending Documents" },
  { value: "CONFIRM_NOTICE_PERIOD_LWD", label: "Confirm Notice Period & LWD" },
  { value: "ASK_INTERVIEW_FEEDBACK", label: "Ask for Interview Feedback" },
  { value: "REMIND_UPCOMING_INTERVIEW", label: "Remind Upcoming Interview" },
  { value: "CONFIRM_RELOCATION_WORK_MODE", label: "Confirm Relocation / Work Mode" },
  { value: "VERIFY_CANDIDATE_INTEREST", label: "Verify Candidate Interest" },
  { value: "OTHER", label: "Other" },
];

interface AssignManagerFollowupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  applicationId: string;
  taskId?: string | null;
  candidateName?: string;
  defaultExecutiveId?: string | null;
  executives: RecruiterOption[];
  onCreated: (created: ManagerFollowupAssignment) => void;
}

export function AssignManagerFollowupModal({
  open,
  onOpenChange,
  applicationId,
  taskId,
  candidateName,
  defaultExecutiveId,
  executives,
  onCreated,
}: AssignManagerFollowupModalProps) {
  const [assignedExecutiveId, setAssignedExecutiveId] = React.useState(
    defaultExecutiveId || "",
  );
  const [category, setCategory] = React.useState<ManagerFollowupCategory>(
    "CONFIRM_INTERVIEW_AVAILABILITY",
  );
  const [priority, setPriority] = React.useState<RecruitmentPriority>("HIGH");
  const [dueAt, setDueAt] = React.useState("");
  const [instructions, setInstructions] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (defaultExecutiveId) {
      setAssignedExecutiveId(defaultExecutiveId);
    }
  }, [defaultExecutiveId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignedExecutiveId) {
      toast.error("Assigned HR Executive is required.");
      return;
    }
    if (!dueAt) {
      toast.error("Due Date/Time is required.");
      return;
    }
    if (instructions.trim().length < 5) {
      toast.error("Instructions must be at least 5 characters.");
      return;
    }
    setSubmitting(true);
    try {
      const created = await createManagerFollowup({
        applicationId,
        taskId: taskId || undefined,
        assignedExecutiveId,
        category,
        priority,
        dueAt: new Date(dueAt).toISOString(),
        instructions: instructions.trim(),
      });
      toast.success(`Follow-up ${created.followupCode} assigned to Executive.`);
      setInstructions("");
      setDueAt("");
      onCreated(created);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to assign follow-up");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={() => onOpenChange(false)}
      title="Assign Follow-up to HR Executive"
      description={`Assign action item for ${
        candidateName ?? "candidate"
      }. Internal follow-up assignments never create a candidate call or alter Last Contacted.`}
      className="max-w-lg"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
        <Select
          label="Assigned HR Executive"
          required
          value={assignedExecutiveId}
          options={[
            { value: "", label: "Select HR Executive" },
            ...executives.map((exec) => ({
              value: exec.id,
              label: `${exec.name} (${exec.email})`,
            })),
          ]}
          onChange={(e) => setAssignedExecutiveId(e.target.value)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Category"
            required
            value={category}
            options={MANAGER_FOLLOWUP_CATEGORIES}
            onChange={(e) => setCategory(e.target.value as ManagerFollowupCategory)}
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

        <Input
          label="Due Date / Time"
          required
          type="datetime-local"
          value={dueAt}
          onChange={(e) => setDueAt(e.target.value)}
        />

        <Textarea
          label="Instructions for Executive"
          required
          rows={3}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder="e.g., Confirm whether candidate has formally resigned and verify exact LWD."
        />

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Assigning..." : "Assign Follow-up"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

interface ManagerFollowupActionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assignment: ManagerFollowupAssignment | null;
  canComplete: boolean;
  canReopen: boolean;
  canReassign: boolean;
  executives: RecruiterOption[];
  onUpdated: (updated: ManagerFollowupAssignment) => void;
}

export function ManagerFollowupActionDialog({
  open,
  onOpenChange,
  assignment,
  canComplete,
  canReopen,
  canReassign,
  executives,
  onUpdated,
}: ManagerFollowupActionDialogProps) {
  const [completionRemarks, setCompletionRemarks] = React.useState("");
  const [nextAction, setNextAction] = React.useState("");
  const [reopenReason, setReopenReason] = React.useState("");
  const [reassignExecId, setReassignExecId] = React.useState("");
  const [progressNote, setProgressNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!open || !assignment) return;
    setCompletionRemarks("");
    setNextAction("");
    setReopenReason("");
    setReassignExecId("");
    setProgressNote("");
  }, [open, assignment?.id]);

  if (!assignment) return null;

  const execCall = async (
    fn: () => Promise<ManagerFollowupAssignment>,
    okMsg: string,
  ) => {
    setBusy(true);
    try {
      const updated = await fn();
      onUpdated(updated);
      toast.success(okMsg);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update follow-up");
    } finally {
      setBusy(false);
    }
  };

  const canMarkStatus = (next: ManagerFollowupStatus) =>
    assignment.status !== "COMPLETED" &&
    assignment.status !== "CANCELLED" &&
    assignment.status !== next;

  return (
    <Modal
      isOpen={open}
      onClose={() => onOpenChange(false)}
      title={`${assignment.followupCode} — ${assignment.status.replace(/_/g, " ")}`}
      description={`${assignment.candidate?.name ?? "Candidate"}${
        assignment.application?.applicationCode
          ? ` • ${assignment.application.applicationCode}`
          : ""
      }${assignment.client?.name ? ` • ${assignment.client.name}` : ""}${
        assignment.job?.title ? ` (${assignment.job.title})` : ""
      }`}
      className="max-w-2xl"
    >
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{assignment.status.replace(/_/g, " ")}</Badge>
          <Badge variant={assignment.isOverdue ? "destructive" : "secondary"}>
            {assignment.priority}
          </Badge>
          {assignment.isOverdue && <Badge variant="destructive">Overdue</Badge>}
          {!assignment.isOverdue && assignment.isDueToday && (
            <Badge variant="secondary">Due Today</Badge>
          )}
          <span className="text-muted-foreground flex items-center gap-1 ml-auto">
            <Clock className="h-3 w-3" />
            Due: {new Date(assignment.dueAt).toLocaleString()}
          </span>
        </div>

        <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-1.5">
          <div className="font-semibold">
            {assignment.category.replace(/_/g, " ")}
          </div>
          <p className="text-foreground">{assignment.instructions}</p>
          <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
            <span>
              Assigned By: {assignment.assignedByManagerName ?? "HR Manager"}
            </span>
            <span>
              • Assigned To: {assignment.assignedExecutiveName ?? "HR Executive"}
            </span>
            {assignment.client?.name && <span>• Client: {assignment.client.name}</span>}
            {assignment.job?.title && <span>• Job: {assignment.job.title}</span>}
          </div>
          {assignment.reopenedReason && (
            <div className="pt-1 text-amber-700 dark:text-amber-300">
              <span className="font-semibold">Reopened Reason: </span>
              {assignment.reopenedReason}
            </div>
          )}
          {assignment.completionRemarks && (
            <div className="pt-2 border-t border-border/60 text-emerald-700 dark:text-emerald-300 space-y-0.5">
              <div>
                <span className="font-semibold">Completion Remarks: </span>
                {assignment.completionRemarks}
              </div>
              {assignment.nextAction && (
                <div>
                  <span className="font-semibold">Next Action: </span>
                  {assignment.nextAction}
                </div>
              )}
              {assignment.completedAt && (
                <div className="text-[11px] text-muted-foreground">
                  Completed at {new Date(assignment.completedAt).toLocaleString()}
                </div>
              )}
            </div>
          )}
        </div>

        {canComplete &&
          assignment.status !== "COMPLETED" &&
          assignment.status !== "CANCELLED" && (
            <div className="rounded-lg border border-border p-3 space-y-3">
              <Input
                label="Progress Remark"
                optional
                value={progressNote}
                onChange={(e) => setProgressNote(e.target.value)}
                placeholder="Optional note when accepting, starting work, or putting on hold..."
              />
              <div className="flex flex-wrap gap-1.5">
                {canMarkStatus("ACCEPTED") && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void execCall(async () => {
                        const updated = await updateManagerFollowupStatus(assignment.id, {
                          status: "ACCEPTED",
                          remarks: progressNote.trim() || "Accepted by Executive",
                        });
                        setProgressNote("");
                        return updated;
                      }, "Assignment accepted")
                    }
                  >
                    Accept Assignment
                  </Button>
                )}
                {canMarkStatus("IN_PROGRESS") && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void execCall(async () => {
                        const updated = await updateManagerFollowupStatus(assignment.id, {
                          status: "IN_PROGRESS",
                          remarks:
                            progressNote.trim() || "Started working on assignment",
                        });
                        setProgressNote("");
                        return updated;
                      }, "Marked In Progress")
                    }
                  >
                    Start Work
                  </Button>
                )}
                {canMarkStatus("ON_HOLD") && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void execCall(async () => {
                        const updated = await updateManagerFollowupStatus(assignment.id, {
                          status: "ON_HOLD",
                          remarks: progressNote.trim() || "Placed on hold",
                        });
                        setProgressNote("");
                        return updated;
                      }, "Marked On Hold")
                    }
                  >
                    Put On Hold
                  </Button>
                )}
              </div>

              <Textarea
                label="Completion Remarks"
                required
                rows={2}
                value={completionRemarks}
                onChange={(e) => setCompletionRemarks(e.target.value)}
                placeholder="Describe outcome of your follow-up action..."
              />

              <Input
                label="Next Action"
                optional
                value={nextAction}
                onChange={(e) => setNextAction(e.target.value)}
                placeholder="e.g., Candidate confirmed slot for Friday 3 PM"
              />

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground">
                  Completing this assignment does NOT auto-create a call attempt. Log actual
                  phone calls separately on the application.
                </span>
                <Button
                  type="button"
                  size="sm"
                  disabled={busy || completionRemarks.trim().length < 3}
                  className="gap-1.5 shrink-0"
                  onClick={() =>
                    void execCall(async () => {
                      const updated = await completeManagerFollowup(assignment.id, {
                        completionRemarks: completionRemarks.trim(),
                        nextAction: nextAction.trim() || undefined,
                      });
                      setCompletionRemarks("");
                      setNextAction("");
                      return updated;
                    }, "Follow-up assignment completed")
                  }
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Mark Completed
                </Button>
              </div>
            </div>
          )}

        {canReopen &&
          (assignment.status === "COMPLETED" || assignment.status === "CANCELLED") && (
            <div className="flex items-center gap-2">
              <Input
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="Reason to reopen incomplete follow-up..."
                className="text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy || reopenReason.trim().length < 5}
                onClick={() =>
                  void execCall(async () => {
                    const updated = await reopenManagerFollowup(assignment.id, {
                      reason: reopenReason.trim(),
                    });
                    setReopenReason("");
                    return updated;
                  }, "Assignment reopened")
                }
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                Reopen
              </Button>
            </div>
          )}

        {canReassign &&
          executives.length > 0 &&
          assignment.status !== "COMPLETED" &&
          assignment.status !== "CANCELLED" && (
            <div className="flex items-center gap-2 pt-2 border-t border-border">
              <Select
                value={reassignExecId}
                options={[
                  { value: "", label: "Reassign to another Executive..." },
                  ...executives.map((exec) => ({ value: exec.id, label: exec.name })),
                ]}
                onChange={(e) => setReassignExecId(e.target.value)}
                className="text-xs h-8"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy || !reassignExecId}
                onClick={() =>
                  void execCall(async () => {
                    const updated = await reassignManagerFollowup(assignment.id, {
                      assignedExecutiveId: reassignExecId,
                    });
                    setReassignExecId("");
                    return updated;
                  }, "Follow-up reassigned")
                }
              >
                Reassign
              </Button>
            </div>
          )}

        {/* Chronological Assignment History */}
        {Array.isArray(assignment.history) && assignment.history.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-border">
            <div className="flex items-center gap-1.5 font-semibold text-foreground">
              <History className="h-3.5 w-3.5 text-primary" />
              Chronological History ({assignment.history.length})
            </div>
            <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
              {assignment.history.map((entry) => (
                <div
                  key={entry.entryId}
                  className="rounded-md border border-border bg-background p-2 space-y-0.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-medium">
                    <span>
                      {entry.actorName || "User"} •{" "}
                      {entry.actionType.replace(/_/g, " ")}
                      {entry.statusFrom && entry.statusTo
                        ? ` (${entry.statusFrom.replace(/_/g, " ")} → ${entry.statusTo.replace(/_/g, " ")})`
                        : ""}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(entry.timestamp).toLocaleString()}
                    </span>
                  </div>
                  {(entry.fromExecutiveName || entry.toExecutiveName) && (
                    <div className="text-[11px] text-muted-foreground">
                      Owner: {entry.fromExecutiveName ?? "—"} →{" "}
                      {entry.toExecutiveName ?? "—"}
                    </div>
                  )}
                  {entry.remarks && (
                    <p className="text-foreground whitespace-pre-wrap">{entry.remarks}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
