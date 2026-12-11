"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatEnumLabel } from "@/features/crm/utils/formatters";
import { getCompanies } from "@/features/crm/companies/companiesService";
import { getContacts } from "@/features/crm/contacts/contactsService";
import { getDeals } from "@/features/crm/deals/dealsService";
import { getLeads } from "@/features/crm/leads/leadsService";
import { getTasks } from "@/features/crm/tasks/tasksService";
import {
  checkMeetingConflicts,
  createActivity,
  updateActivity,
} from "../activitiesService";
import type {
  ActivityEntityType,
  ActivityOutcome,
  ActivityType,
  CallDirection,
  CallStatus,
  CrmActivityItem,
  LogActivityPayload,
  MeetingStatus,
  MeetingType,
} from "../types";

const ACTIVITY_TYPES: ActivityType[] = [
  "CALL",
  "MEETING",
  "EMAIL",
  "SMS",
  "NOTE",
  "TASK",
];

const OUTCOME_OPTIONS: ActivityOutcome[] = [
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
];

interface EntityOption {
  id: string;
  label: string;
}

interface LogEnterpriseActivityModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingActivity?: CrmActivityItem | null;
  defaultType?: ActivityType;
  defaultEntityType?: ActivityEntityType;
  defaultEntityId?: string;
  onSaved: () => Promise<void>;
}

export function LogEnterpriseActivityModal({
  isOpen,
  onClose,
  editingActivity,
  defaultType = "CALL",
  defaultEntityType = "Lead",
  defaultEntityId = "",
  onSaved,
}: LogEnterpriseActivityModalProps) {
  const [entityType, setEntityType] = React.useState<ActivityEntityType>(defaultEntityType);
  const [entityId, setEntityId] = React.useState(defaultEntityId);
  const [type, setType] = React.useState<ActivityType>(defaultType);
  const [subject, setSubject] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [activityDate, setActivityDate] = React.useState("");
  const [durationMinutes, setDurationMinutes] = React.useState("30");
  const [outcome, setOutcome] = React.useState<ActivityOutcome | "">("");

  // Call specific
  const [callDirection, setCallDirection] = React.useState<CallDirection>("OUTBOUND");
  const [callStatus, setCallStatus] = React.useState<CallStatus>("COMPLETED");
  const [phoneNumber, setPhoneNumber] = React.useState("");

  // Meeting specific
  const [meetingType, setMeetingType] = React.useState<MeetingType>("ONLINE");
  const [meetingStatus, setMeetingStatus] = React.useState<MeetingStatus>("SCHEDULED");
  const [scheduledStartAt, setScheduledStartAt] = React.useState("");
  const [scheduledEndAt, setScheduledEndAt] = React.useState("");
  const [timezone, setTimezone] = React.useState("Asia/Kolkata");
  const [location, setLocation] = React.useState("");
  const [meetingLink, setMeetingLink] = React.useState("");
  const [agenda, setAgenda] = React.useState("");
  const [conflicts, setConflicts] = React.useState<CrmActivityItem[]>([]);

  // Follow-up
  const [followUpDate, setFollowUpDate] = React.useState("");
  const [followUpReason, setFollowUpReason] = React.useState("");

  const [entityOptions, setEntityOptions] = React.useState<EntityOption[]>([]);
  const [loadingEntities, setLoadingEntities] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!isOpen) return;
    if (editingActivity) {
      setEntityType(editingActivity.entityType);
      setEntityId(editingActivity.entityId);
      setType(editingActivity.type);
      setSubject(editingActivity.subject);
      setDescription(editingActivity.description ?? "");
      setActivityDate(editingActivity.activityDate.slice(0, 16));
      setDurationMinutes(String(editingActivity.durationMinutes ?? 30));
      setOutcome(editingActivity.outcome ?? "");
      setCallDirection(editingActivity.callDirection ?? "OUTBOUND");
      setCallStatus(editingActivity.callStatus ?? "COMPLETED");
      setPhoneNumber(editingActivity.phoneNumber ?? "");
      setMeetingType(editingActivity.meetingType ?? "ONLINE");
      setMeetingStatus(editingActivity.meetingStatus ?? "SCHEDULED");
      setScheduledStartAt(
        editingActivity.scheduledStartAt
          ? editingActivity.scheduledStartAt.slice(0, 16)
          : ""
      );
      setScheduledEndAt(
        editingActivity.scheduledEndAt
          ? editingActivity.scheduledEndAt.slice(0, 16)
          : ""
      );
      setTimezone(editingActivity.timezone ?? "Asia/Kolkata");
      setLocation(editingActivity.location ?? "");
      setMeetingLink(editingActivity.meetingLink ?? "");
      setAgenda(editingActivity.agenda ?? "");
      setFollowUpDate(
        editingActivity.followUpDate ? editingActivity.followUpDate.slice(0, 10) : ""
      );
      setFollowUpReason(editingActivity.followUpReason ?? "");
      setConflicts([]);
    } else {
      const nowIso = new Date().toISOString().slice(0, 16);
      const endIso = new Date(Date.now() + 30 * 60000).toISOString().slice(0, 16);
      setEntityType(defaultEntityType);
      setEntityId(defaultEntityId);
      setType(defaultType);
      setSubject("");
      setDescription("");
      setActivityDate(nowIso);
      setDurationMinutes("30");
      setOutcome("");
      setCallDirection("OUTBOUND");
      setCallStatus("COMPLETED");
      setPhoneNumber("");
      setMeetingType("ONLINE");
      setMeetingStatus("SCHEDULED");
      setScheduledStartAt(nowIso);
      setScheduledEndAt(endIso);
      setTimezone("Asia/Kolkata");
      setLocation("");
      setMeetingLink("");
      setAgenda("");
      setFollowUpDate("");
      setFollowUpReason("");
      setConflicts([]);
    }
  }, [isOpen, editingActivity, defaultType, defaultEntityType, defaultEntityId]);

  React.useEffect(() => {
    if (!isOpen || editingActivity) return;
    let cancelled = false;
    setLoadingEntities(true);
    (async () => {
      try {
        let opts: EntityOption[] = [];
        if (entityType === "Lead") {
          const res = await getLeads({ limit: 50 });
          opts = (res.data || []).map((l) => ({
            id: l.id || l._id || "",
            label: `${l.firstName} ${l.lastName}${l.companyName ? ` (${l.companyName})` : ""}`.trim(),
          }));
        } else if (entityType === "Contact") {
          const list = await getContacts({ limit: 50 });
          opts = list.map((c) => ({
            id: c.id,
            label: `${c.firstName} ${c.lastName}`.trim(),
          }));
        } else if (entityType === "Company") {
          const list = await getCompanies({ limit: 50 });
          opts = list.map((c) => ({ id: c.id, label: c.name }));
        } else if (entityType === "Deal") {
          const list = await getDeals({ limit: 50 });
          opts = list.map((d) => ({
            id: d.id,
            label: `${d.title} [${d.stage}]`,
          }));
        } else if (entityType === "Task") {
          const list = await getTasks({ limit: 50 });
          opts = list.map((t) => ({ id: t.id, label: t.title }));
        }
        if (!cancelled) {
          const valid = opts.filter((o) => o.id);
          setEntityOptions(valid);
          if (valid.length > 0 && !defaultEntityId) {
            setEntityId((prev) => prev || valid[0].id);
          }
        }
      } catch {
        if (!cancelled) setEntityOptions([]);
      } finally {
        if (!cancelled) setLoadingEntities(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen, entityType, editingActivity, defaultEntityId]);

  React.useEffect(() => {
    if (
      !isOpen ||
      type !== "MEETING" ||
      !scheduledStartAt ||
      !scheduledEndAt
    ) {
      setConflicts([]);
      return;
    }
    const sDate = new Date(scheduledStartAt);
    const eDate = new Date(scheduledEndAt);
    if (Number.isNaN(sDate.getTime()) || Number.isNaN(eDate.getTime()) || sDate >= eDate) {
      return;
    }

    let cancelled = false;
    checkMeetingConflicts({
      startAt: sDate.toISOString(),
      endAt: eDate.toISOString(),
      excludeActivityId: editingActivity?.id,
    })
      .then((res) => {
        if (!cancelled) setConflicts(res.conflicts || []);
      })
      .catch(() => {
        if (!cancelled) setConflicts([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, type, scheduledStartAt, scheduledEndAt, editingActivity?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) {
      toast.error("Activity subject is required");
      return;
    }
    if (!editingActivity && !entityId) {
      toast.error("Select a CRM entity record to attach this activity");
      return;
    }

    const basePayload: Omit<LogActivityPayload, "entityType" | "entityId"> = {
      type,
      subject: subject.trim(),
      ...(description.trim() ? { description: description.trim() } : {}),
      ...(activityDate ? { activityDate: new Date(activityDate).toISOString() } : {}),
      ...(durationMinutes ? { durationMinutes: Math.max(0, Number(durationMinutes)) } : {}),
      ...(outcome ? { outcome } : {}),
      ...(followUpDate ? { followUpDate: new Date(`${followUpDate}T10:00:00`).toISOString(), followUpStatus: "PENDING" } : {}),
      ...(followUpReason.trim() ? { followUpReason: followUpReason.trim() } : {}),
    };

    if (type === "CALL") {
      basePayload.callDirection = callDirection;
      basePayload.callStatus = callStatus;
      if (phoneNumber.trim()) basePayload.phoneNumber = phoneNumber.trim();
    }

    if (type === "MEETING") {
      basePayload.meetingType = meetingType;
      basePayload.meetingStatus = meetingStatus;
      if (scheduledStartAt) {
        basePayload.scheduledStartAt = new Date(scheduledStartAt).toISOString();
        if (!activityDate) {
          basePayload.activityDate = basePayload.scheduledStartAt;
        }
      }
      if (scheduledEndAt) {
        basePayload.scheduledEndAt = new Date(scheduledEndAt).toISOString();
      }
      if (timezone.trim()) basePayload.timezone = timezone.trim();
      if (location.trim()) basePayload.location = location.trim();
      if (meetingLink.trim()) basePayload.meetingLink = meetingLink.trim();
      if (agenda.trim()) basePayload.agenda = agenda.trim();
    }

    setSubmitting(true);
    try {
      if (editingActivity) {
        await updateActivity(editingActivity.id, basePayload);
        toast.success("Activity updated");
      } else {
        await createActivity({
          ...basePayload,
          entityType,
          entityId,
        });
        toast.success("Activity logged successfully");
      }
      await onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save activity");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingActivity ? `Edit Activity — ${editingActivity.subject}` : "Log / Schedule CRM Activity"}
      description="Log Calls, schedule Meetings with conflict warnings, track Emails/Notes, and set next follow-ups."
      className="max-w-2xl max-h-[90vh] overflow-y-auto"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 text-xs">
        {!editingActivity && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-border bg-muted/20 p-3">
            <Select
              label="Target CRM Module *"
              required
              value={entityType}
              onChange={(e) => {
                setEntityType(e.target.value as ActivityEntityType);
                setEntityId("");
              }}
            >
              <option value="Lead">Lead</option>
              <option value="Deal">Deal / Opportunity</option>
              <option value="Contact">Contact</option>
              <option value="Company">Company</option>
              <option value="Task">Task</option>
            </Select>

            <Select
              label={loadingEntities ? `Loading ${entityType}s...` : `Target ${entityType} Record *`}
              required
              disabled={loadingEntities}
              value={entityId}
              onChange={(e) => setEntityId(e.target.value)}
            >
              <option value="">Select {entityType}...</option>
              {entityOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Activity Type *"
            required
            value={type}
            onChange={(e) => setType(e.target.value as ActivityType)}
          >
            {ACTIVITY_TYPES.map((t) => (
              <option key={t} value={t}>
                {formatEnumLabel(t)}
              </option>
            ))}
          </Select>

          <Select
            label="Outcome"
            value={outcome}
            onChange={(e) => setOutcome(e.target.value as ActivityOutcome | "")}
          >
            <option value="">Pending / Unspecified</option>
            {OUTCOME_OPTIONS.map((o) => (
              <option key={o} value={o}>
                {formatEnumLabel(o)}
              </option>
            ))}
          </Select>
        </div>

        <Input
          label="Subject *"
          required
          placeholder="e.g., Enterprise Security Review Call"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Activity Date & Time"
            type="datetime-local"
            value={activityDate}
            onChange={(e) => setActivityDate(e.target.value)}
          />
          <Input
            label="Duration (Minutes)"
            type="number"
            min={0}
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(e.target.value)}
          />
        </div>

        {/* Call Fields */}
        {type === "CALL" && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border border-blue-500/30 bg-blue-500/5 p-3">
            <Select
              label="Call Direction"
              value={callDirection}
              onChange={(e) => setCallDirection(e.target.value as CallDirection)}
            >
              <option value="OUTBOUND">Outbound</option>
              <option value="INBOUND">Inbound</option>
            </Select>
            <Select
              label="Call Status"
              value={callStatus}
              onChange={(e) => setCallStatus(e.target.value as CallStatus)}
            >
              <option value="COMPLETED">Completed</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="MISSED">Missed</option>
              <option value="CANCELLED">Cancelled</option>
            </Select>
            <Input
              label="Phone Number"
              placeholder="+91 98765 43210"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
            />
          </div>
        )}

        {/* Meeting Fields */}
        {type === "MEETING" && (
          <div className="space-y-3 rounded-lg border border-purple-500/30 bg-purple-500/5 p-3">
            {conflicts.length > 0 && (
              <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/15 p-2.5 text-amber-700 dark:text-amber-300">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">
                    Scheduling Conflict Warning ({conflicts.length} overlapping meeting
                    {conflicts.length > 1 ? "s" : ""})
                  </span>
                  <span>
                    Overlaps with:{" "}
                    {conflicts.map((c) => `"${c.subject}"`).join(", ")}
                  </span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Select
                label="Meeting Type"
                value={meetingType}
                onChange={(e) => setMeetingType(e.target.value as MeetingType)}
              >
                <option value="ONLINE">Online</option>
                <option value="OFFLINE">In-Person / Offline</option>
                <option value="PRODUCT_DEMO">Product Demo</option>
                <option value="TECHNICAL">Technical Review</option>
                <option value="NEGOTIATION">Negotiation</option>
                <option value="CUSTOMER">Customer Check-in</option>
                <option value="INTERNAL">Internal Sync</option>
              </Select>
              <Select
                label="Meeting Status"
                value={meetingStatus}
                onChange={(e) => setMeetingStatus(e.target.value as MeetingStatus)}
              >
                <option value="SCHEDULED">Scheduled</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
                <option value="NO_SHOW">No Show</option>
              </Select>
              <Input
                label="Timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Scheduled Start"
                type="datetime-local"
                value={scheduledStartAt}
                onChange={(e) => setScheduledStartAt(e.target.value)}
              />
              <Input
                label="Scheduled End"
                type="datetime-local"
                value={scheduledEndAt}
                onChange={(e) => setScheduledEndAt(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Location / Room"
                placeholder="Client HQ / Boardroom"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
              <Input
                label="Meeting Link (Manual URL)"
                placeholder="https://meet.company.com/..."
                value={meetingLink}
                onChange={(e) => setMeetingLink(e.target.value)}
              />
            </div>

            <Input
              label="Meeting Agenda"
              placeholder="Pricing walkthrough, SLA commitments, go-live plan"
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
            />
          </div>
        )}

        {/* Follow-up Section */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-border/70 p-3">
          <Input
            label="Next Follow-Up Date (Optional)"
            type="date"
            value={followUpDate}
            onChange={(e) => setFollowUpDate(e.target.value)}
          />
          <Input
            label="Follow-Up Reason"
            placeholder="e.g., Confirm signed NDA"
            value={followUpReason}
            onChange={(e) => setFollowUpReason(e.target.value)}
          />
        </div>

        <Textarea
          label="Detailed Notes"
          rows={3}
          placeholder="Summary, key pain points, and commitments..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting
              ? "Saving..."
              : editingActivity
              ? "Save Changes"
              : "Save Activity"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
