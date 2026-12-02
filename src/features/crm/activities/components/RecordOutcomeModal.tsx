"use client";

import * as React from "react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatEnumLabel } from "@/features/crm/utils/formatters";
import { recordActivityOutcome } from "../activitiesService";
import type {
  ActivityOutcome,
  CallStatus,
  CrmActivityItem,
  FollowUpStatus,
  MeetingStatus,
  RecordOutcomePayload,
} from "../types";
import type { AssignableTaskUser, TaskPriority, TaskType } from "../../tasks/types";

const ACTIVITY_OUTCOMES: ActivityOutcome[] = [
  "CONNECTED",
  "INTERESTED",
  "SCHEDULED_MEETING",
  "FOLLOW_UP",
  "COMPLETED",
  "ATTENDED",
  "BUSY",
  "LEFT_VOICEMAIL",
  "NO_ANSWER",
  "RESCHEDULED",
  "NO_SHOW",
  "NOT_INTERESTED",
  "WRONG_NUMBER",
  "QUALIFIED",
  "DISQUALIFIED",
  "WON",
  "LOST",
  "RESOLVED",
  "CLOSED",
];

interface RecordOutcomeModalProps {
  activity: CrmActivityItem | null;
  onClose: () => void;
  assignableUsers: AssignableTaskUser[];
  currentUserId?: string;
  onCompleted: () => Promise<void>;
}

export function RecordOutcomeModal({
  activity,
  onClose,
  assignableUsers,
  currentUserId,
  onCompleted,
}: RecordOutcomeModalProps) {
  const [outcome, setOutcome] = React.useState<ActivityOutcome>("CONNECTED");
  const [notes, setNotes] = React.useState("");
  const [callStatus, setCallStatus] = React.useState<CallStatus | "">("");
  const [meetingStatus, setMeetingStatus] = React.useState<MeetingStatus | "">("");
  const [meetingNotes, setMeetingNotes] = React.useState("");
  const [followUpStatus, setFollowUpStatus] = React.useState<FollowUpStatus | "">("");
  const [spawnTask, setSpawnTask] = React.useState(false);
  const [followUpTitle, setFollowUpTitle] = React.useState("");
  const [followUpDueDate, setFollowUpDueDate] = React.useState("");
  const [followUpDueTime, setFollowUpDueTime] = React.useState("10:00");
  const [followUpPriority, setFollowUpPriority] = React.useState<TaskPriority>("HIGH");
  const [followUpTaskType, setFollowUpTaskType] = React.useState<TaskType>("FOLLOW_UP");
  const [followUpAssignedTo, setFollowUpAssignedTo] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (activity) {
      setOutcome(activity.outcome || "CONNECTED");
      setNotes("");
      setCallStatus(activity.callStatus || (activity.type === "CALL" ? "COMPLETED" : ""));
      setMeetingStatus(
        activity.meetingStatus || (activity.type === "MEETING" ? "COMPLETED" : "")
      );
      setMeetingNotes(activity.meetingNotes || "");
      setFollowUpStatus(activity.followUpStatus || "");
      setSpawnTask(false);
      setFollowUpTitle(`Follow-up: ${activity.subject}`);
      const twoDays = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
      setFollowUpDueDate(twoDays);
      setFollowUpDueTime("10:00");
      setFollowUpPriority("HIGH");
      setFollowUpTaskType("FOLLOW_UP");
      setFollowUpAssignedTo(activity.performedBy || currentUserId || "");
    }
  }, [activity, currentUserId]);

  if (!activity) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (spawnTask && !followUpDueDate) {
      toast.error("Follow-up task due date is required");
      return;
    }

    setSubmitting(true);
    try {
      const payload: RecordOutcomePayload = {
        outcome,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        ...(callStatus ? { callStatus } : {}),
        ...(meetingStatus ? { meetingStatus } : {}),
        ...(meetingNotes.trim() ? { meetingNotes: meetingNotes.trim() } : {}),
        ...(followUpStatus ? { followUpStatus } : {}),
      };

      if (spawnTask) {
        const dueIso = new Date(`${followUpDueDate}T${followUpDueTime || "10:00"}:00`).toISOString();
        payload.spawnFollowUpTask = true;
        payload.followUpTitle = followUpTitle.trim() || `Follow-up: ${activity.subject}`;
        payload.followUpDueDate = dueIso;
        payload.followUpDueTime = followUpDueTime;
        payload.followUpPriority = followUpPriority;
        payload.followUpTaskType = followUpTaskType;
        if (followUpAssignedTo) {
          payload.followUpAssignedTo = followUpAssignedTo;
        }
      }

      const res = await recordActivityOutcome(activity.id, payload);
      toast.success(
        res.followUpTask
          ? "Activity outcome saved and follow-up task spawned atomically"
          : "Activity outcome recorded"
      );
      await onCompleted();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save outcome");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(activity)}
      onClose={onClose}
      title={`Record Outcome — ${activity.subject}`}
      description="Capture call/meeting outcome and optionally create a linked follow-up task in one transaction."
      className="max-w-lg max-h-[90vh] overflow-y-auto"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Outcome *"
            required
            value={outcome}
            onChange={(e) => setOutcome(e.target.value as ActivityOutcome)}
          >
            {ACTIVITY_OUTCOMES.map((o) => (
              <option key={o} value={o}>
                {formatEnumLabel(o)}
              </option>
            ))}
          </Select>

          {activity.type === "CALL" && (
            <Select
              label="Call Status"
              value={callStatus}
              onChange={(e) => setCallStatus(e.target.value as CallStatus | "")}
            >
              <option value="">Keep current</option>
              <option value="COMPLETED">Completed</option>
              <option value="MISSED">Missed</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="SCHEDULED">Scheduled</option>
            </Select>
          )}

          {activity.type === "MEETING" && (
            <Select
              label="Meeting Status"
              value={meetingStatus}
              onChange={(e) => setMeetingStatus(e.target.value as MeetingStatus | "")}
            >
              <option value="">Keep current</option>
              <option value="COMPLETED">Completed</option>
              <option value="NO_SHOW">No Show</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="SCHEDULED">Scheduled</option>
            </Select>
          )}

          {activity.followUpDate && (
            <Select
              label="Follow-up Status"
              value={followUpStatus}
              onChange={(e) => setFollowUpStatus(e.target.value as FollowUpStatus | "")}
            >
              <option value="">Unchanged</option>
              <option value="COMPLETED">Completed</option>
              <option value="PENDING">Pending</option>
              <option value="MISSED">Missed</option>
            </Select>
          )}
        </div>

        <Textarea
          label="Outcome Summary / Takeaways"
          rows={3}
          placeholder="Document client decisions, objections, or next commitments..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        {activity.type === "MEETING" && (
          <Textarea
            label="Meeting Minutes"
            rows={2}
            placeholder="Attendees, action owners, and commercial notes..."
            value={meetingNotes}
            onChange={(e) => setMeetingNotes(e.target.value)}
          />
        )}

        <div className="rounded-lg border border-border p-3 bg-muted/20 space-y-3">
          <label className="flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={spawnTask}
              onChange={(e) => setSpawnTask(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            Spawn Linked Follow-Up Task in Same Transaction
          </label>

          {spawnTask && (
            <div className="space-y-3 pt-2 border-t border-border/60">
              <Input
                label="Follow-Up Task Title"
                required
                value={followUpTitle}
                onChange={(e) => setFollowUpTitle(e.target.value)}
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Due Date *"
                  type="date"
                  required
                  value={followUpDueDate}
                  onChange={(e) => setFollowUpDueDate(e.target.value)}
                />
                <Input
                  label="Due Time"
                  type="time"
                  value={followUpDueTime}
                  onChange={(e) => setFollowUpDueTime(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Select
                  label="Type"
                  value={followUpTaskType}
                  onChange={(e) => setFollowUpTaskType(e.target.value as TaskType)}
                >
                  <option value="FOLLOW_UP">Follow-up</option>
                  <option value="CALL">Call</option>
                  <option value="MEETING">Meeting</option>
                  <option value="EMAIL">Email</option>
                  <option value="PROPOSAL">Proposal</option>
                </Select>
                <Select
                  label="Priority"
                  value={followUpPriority}
                  onChange={(e) => setFollowUpPriority(e.target.value as TaskPriority)}
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </Select>
                <Select
                  label="Assignee"
                  value={followUpAssignedTo}
                  onChange={(e) => setFollowUpAssignedTo(e.target.value)}
                >
                  {assignableUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Saving..." : "Save Outcome"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
