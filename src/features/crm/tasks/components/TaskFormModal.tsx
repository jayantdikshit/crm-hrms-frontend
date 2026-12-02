"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getCompanies } from "@/features/crm/companies/companiesService";
import { getContacts } from "@/features/crm/contacts/contactsService";
import { getDeals } from "@/features/crm/deals/dealsService";
import { getLeads } from "@/features/crm/leads/leadsService";
import { createTask, updateTask } from "../tasksService";
import type {
  AssignableTaskUser,
  CreateTaskPayload,
  CrmTask,
  RecurrenceEndType,
  RecurrenceFrequency,
  TaskPriority,
  TaskRelatedEntityType,
  TaskTemplateItem,
  TaskType,
} from "../types";

interface TaskFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingTask?: CrmTask | null;
  assignableUsers: AssignableTaskUser[];
  templates: TaskTemplateItem[];
  currentUserId?: string;
  canAssign: boolean;
  onSaved: () => Promise<void>;
}

interface EntityOption {
  id: string;
  label: string;
}

export function TaskFormModal({
  isOpen,
  onClose,
  editingTask,
  assignableUsers,
  templates,
  currentUserId,
  canAssign,
  onSaved,
}: TaskFormModalProps) {
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [taskType, setTaskType] = React.useState<TaskType>("GENERAL");
  const [priority, setPriority] = React.useState<TaskPriority>("MEDIUM");
  const [assignedTo, setAssignedTo] = React.useState("");
  const [dueDate, setDueDate] = React.useState("");
  const [dueTime, setDueTime] = React.useState("17:00");
  const [estimatedDuration, setEstimatedDuration] = React.useState("30");
  const [relatedToType, setRelatedToType] = React.useState<TaskRelatedEntityType | "">("");
  const [relatedToId, setRelatedToId] = React.useState("");
  const [reminderPreset, setReminderPreset] = React.useState("15");
  const [customReminderAt, setCustomReminderAt] = React.useState("");
  const [tagsRaw, setTagsRaw] = React.useState("");
  const [checklistTitles, setChecklistTitles] = React.useState<string[]>([]);
  const [newChecklistStep, setNewChecklistStep] = React.useState("");
  const [recurEnabled, setRecurEnabled] = React.useState(false);
  const [recurFrequency, setRecurFrequency] = React.useState<RecurrenceFrequency>("WEEKLY");
  const [recurInterval, setRecurInterval] = React.useState("1");
  const [recurEndType, setRecurEndType] = React.useState<RecurrenceEndType>("AFTER_OCCURRENCES");
  const [recurMaxOcc, setRecurMaxOcc] = React.useState("4");
  const [recurEndDate, setRecurEndDate] = React.useState("");
  const [selectedTemplateId, setSelectedTemplateId] = React.useState("");
  const [entityOptions, setEntityOptions] = React.useState<EntityOption[]>([]);
  const [loadingEntities, setLoadingEntities] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!isOpen) return;
    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description ?? "");
      setTaskType(editingTask.taskType ?? "GENERAL");
      setPriority(editingTask.priority ?? "MEDIUM");
      setAssignedTo(editingTask.assignedTo);
      setDueDate(editingTask.dueDate ? editingTask.dueDate.slice(0, 10) : "");
      setDueTime(editingTask.dueTime ?? "17:00");
      setEstimatedDuration(
        editingTask.estimatedDurationMinutes !== null &&
          editingTask.estimatedDurationMinutes !== undefined
          ? String(editingTask.estimatedDurationMinutes)
          : "30"
      );
      setRelatedToType(editingTask.relatedToType ?? "");
      setRelatedToId(editingTask.relatedToId ?? "");
      setReminderPreset(
        editingTask.reminderOffsetMinutes !== null &&
          editingTask.reminderOffsetMinutes !== undefined
          ? String(editingTask.reminderOffsetMinutes)
          : editingTask.reminderAt
          ? "CUSTOM"
          : "NONE"
      );
      setCustomReminderAt(
        editingTask.reminderAt ? editingTask.reminderAt.slice(0, 16) : ""
      );
      setTagsRaw((editingTask.tags ?? []).join(", "));
      setChecklistTitles((editingTask.checklist ?? []).map((c) => c.title));
      setRecurEnabled(Boolean(editingTask.recurrence?.enabled));
      setRecurFrequency(editingTask.recurrence?.frequency ?? "WEEKLY");
      setRecurInterval(String(editingTask.recurrence?.interval ?? 1));
      setRecurEndType(editingTask.recurrence?.endType ?? "AFTER_OCCURRENCES");
      setRecurMaxOcc(String(editingTask.recurrence?.maxOccurrences ?? 4));
      setRecurEndDate(
        editingTask.recurrence?.endDate
          ? editingTask.recurrence.endDate.slice(0, 10)
          : ""
      );
      setSelectedTemplateId(editingTask.templateId ?? "");
    } else {
      const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      setTitle("");
      setDescription("");
      setTaskType("GENERAL");
      setPriority("MEDIUM");
      setAssignedTo(currentUserId || assignableUsers[0]?.id || "");
      setDueDate(tomorrow);
      setDueTime("17:00");
      setEstimatedDuration("30");
      setRelatedToType("");
      setRelatedToId("");
      setReminderPreset("15");
      setCustomReminderAt("");
      setTagsRaw("");
      setChecklistTitles([]);
      setNewChecklistStep("");
      setRecurEnabled(false);
      setRecurFrequency("WEEKLY");
      setRecurInterval("1");
      setRecurEndType("AFTER_OCCURRENCES");
      setRecurMaxOcc("4");
      setRecurEndDate("");
      setSelectedTemplateId("");
    }
  }, [isOpen, editingTask, currentUserId, assignableUsers]);

  React.useEffect(() => {
    if (!isOpen || !relatedToType) {
      setEntityOptions([]);
      return;
    }

    let cancelled = false;
    setLoadingEntities(true);
    (async () => {
      try {
        let opts: EntityOption[] = [];
        if (relatedToType === "Lead") {
          const res = await getLeads({ limit: 50 });
          opts = (res.data || []).map((l) => ({
            id: l.id || l._id || "",
            label: `${l.firstName} ${l.lastName}${l.companyName ? ` (${l.companyName})` : ""}`.trim(),
          }));
        } else if (relatedToType === "Contact") {
          const list = await getContacts({ limit: 50 });
          opts = list.map((c) => ({
            id: c.id,
            label: `${c.firstName} ${c.lastName}${c.email ? ` • ${c.email}` : ""}`.trim(),
          }));
        } else if (relatedToType === "Company") {
          const list = await getCompanies({ limit: 50 });
          opts = list.map((c) => ({
            id: c.id,
            label: c.domain ? `${c.name} (${c.domain})` : c.name,
          }));
        } else if (relatedToType === "Deal") {
          const list = await getDeals({ limit: 50 });
          opts = list.map((d) => ({
            id: d.id,
            label: `${d.title} [${d.stage}]`,
          }));
        }
        if (!cancelled) {
          setEntityOptions(opts.filter((o) => o.id));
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
  }, [isOpen, relatedToType]);

  const handleApplyTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId);
    const tpl = templates.find((t) => t.id === tplId);
    if (!tpl) return;
    setTitle(tpl.name);
    if (tpl.description) setDescription(tpl.description);
    setTaskType(tpl.taskType);
    setPriority(tpl.defaultPriority);
    const targetDate = new Date(Date.now() + (tpl.dueInDays ?? 1) * 86400000)
      .toISOString()
      .slice(0, 10);
    setDueDate(targetDate);
    if (tpl.defaultDueTime) setDueTime(tpl.defaultDueTime);
    if (tpl.estimatedDurationMinutes !== null) {
      setEstimatedDuration(String(tpl.estimatedDurationMinutes));
    }
    if (tpl.reminderOffsetMinutes !== null) {
      setReminderPreset(String(tpl.reminderOffsetMinutes));
    }
    setTagsRaw((tpl.defaultTags ?? []).join(", "));
    setChecklistTitles((tpl.checklistItems ?? []).map((i) => i.title));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Task title is required");
      return;
    }
    if (!dueDate) {
      toast.error("Due date is required");
      return;
    }
    if (!editingTask && !assignedTo) {
      toast.error("Assignee is required");
      return;
    }
    if ((relatedToType && !relatedToId) || (!relatedToType && relatedToId)) {
      toast.error("Select both a CRM entity type and record, or leave both empty");
      return;
    }

    const dueIso = new Date(`${dueDate}T${dueTime || "17:00"}:00`).toISOString();
    const tags = tagsRaw
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const commonPayload: Omit<CreateTaskPayload, "assignedTo"> = {
      title: title.trim(),
      ...(description.trim() ? { description: description.trim() } : {}),
      priority,
      taskType,
      dueDate: dueIso,
      dueTime,
      ...(estimatedDuration ? { estimatedDurationMinutes: Number(estimatedDuration) } : {}),
      ...(relatedToType && relatedToId
        ? { relatedToType, relatedToId }
        : {}),
      ...(tags.length > 0 ? { tags } : {}),
      ...(selectedTemplateId ? { templateId: selectedTemplateId } : {}),
    };

    if (reminderPreset === "CUSTOM" && customReminderAt) {
      commonPayload.reminderAt = new Date(customReminderAt).toISOString();
    } else if (reminderPreset !== "NONE" && reminderPreset !== "CUSTOM") {
      commonPayload.reminderOffsetMinutes = Number(reminderPreset);
    }

    if (checklistTitles.length > 0 && !editingTask) {
      commonPayload.checklist = checklistTitles.map((c) => ({ title: c }));
    }

    if (recurEnabled) {
      commonPayload.recurrence = {
        enabled: true,
        frequency: recurFrequency,
        interval: Math.max(1, Number(recurInterval) || 1),
        endType: recurEndType,
        ...(recurEndType === "AFTER_OCCURRENCES"
          ? { maxOccurrences: Math.max(1, Math.min(52, Number(recurMaxOcc) || 4)) }
          : {}),
        ...(recurEndType === "ON_DATE" && recurEndDate
          ? { endDate: new Date(`${recurEndDate}T23:59:59`).toISOString() }
          : {}),
      };
    }

    setSubmitting(true);
    try {
      if (editingTask) {
        await updateTask(editingTask.id, commonPayload);
        toast.success("Task updated successfully");
      } else {
        await createTask({
          ...commonPayload,
          assignedTo,
        });
        toast.success("Task created successfully");
      }
      await onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save task");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingTask ? `Edit Task — ${editingTask.title}` : "Create CRM Task"}
      description="Create actionable sales follow-ups with reminders, templates, recurrence, and linked CRM context."
      className="max-w-2xl max-h-[90vh] overflow-y-auto"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 text-xs">
        {!editingTask && templates.length > 0 && (
          <Select
            label="Quick Apply Template (Optional)"
            value={selectedTemplateId}
            onChange={(e) => handleApplyTemplate(e.target.value)}
          >
            <option value="">Start from blank task...</option>
            {templates.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name} ({tpl.taskType} • {tpl.defaultPriority})
              </option>
            ))}
          </Select>
        )}

        <Input
          label="Task Title *"
          required
          placeholder="e.g., Follow up on enterprise pricing proposal"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Select
            label="Task Type"
            value={taskType}
            onChange={(e) => setTaskType(e.target.value as TaskType)}
          >
            <option value="GENERAL">General</option>
            <option value="FOLLOW_UP">Follow-Up</option>
            <option value="CALL">Call</option>
            <option value="MEETING">Meeting</option>
            <option value="EMAIL">Email</option>
            <option value="DEMO">Product Demo</option>
            <option value="PROPOSAL">Proposal</option>
          </Select>

          <Select
            label="Priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
          >
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="URGENT">Urgent</option>
          </Select>

          {!editingTask && (
            canAssign ? (
              <Select
                label="Assign To *"
                required
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
              >
                <option value="">Select active owner...</option>
                {assignableUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </Select>
            ) : (
              <Input
                label="Assignee (Self Scoped)"
                disabled
                value={
                  assignableUsers.find((u) => u.id === assignedTo)?.name ||
                  "Assigned to yourself"
                }
              />
            )
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            label="Due Date *"
            type="date"
            required
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
          <Input
            label="Due Time"
            type="time"
            value={dueTime}
            onChange={(e) => setDueTime(e.target.value)}
          />
          <Input
            label="Est. Duration (Min)"
            type="number"
            min={0}
            value={estimatedDuration}
            onChange={(e) => setEstimatedDuration(e.target.value)}
          />
        </div>

        {/* CRM Record Link */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-border/70 bg-muted/20 p-3">
          <Select
            label="Link to CRM Module"
            value={relatedToType}
            onChange={(e) => {
              setRelatedToType(e.target.value as TaskRelatedEntityType | "");
              setRelatedToId("");
            }}
          >
            <option value="">Standalone Task (No Link)</option>
            <option value="Deal">Deal / Opportunity</option>
            <option value="Lead">Lead</option>
            <option value="Contact">Contact</option>
            <option value="Company">Company</option>
          </Select>

          <Select
            label={
              loadingEntities
                ? `Loading ${relatedToType}s...`
                : `Target ${relatedToType || "Record"}`
            }
            disabled={!relatedToType || loadingEntities}
            value={relatedToId}
            onChange={(e) => setRelatedToId(e.target.value)}
          >
            <option value="">
              {relatedToType
                ? `Select ${relatedToType}...`
                : "Select entity type first"}
            </option>
            {entityOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>

        {/* Reminder & Tags */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Reminder Alert"
            value={reminderPreset}
            onChange={(e) => setReminderPreset(e.target.value)}
          >
            <option value="NONE">No Reminder</option>
            <option value="0">At Due Time</option>
            <option value="5">5 Minutes Before</option>
            <option value="15">15 Minutes Before</option>
            <option value="30">30 Minutes Before</option>
            <option value="60">1 Hour Before</option>
            <option value="1440">1 Day Before</option>
            <option value="CUSTOM">Custom Timestamp</option>
          </Select>

          <Input
            label="Tags (Comma separated)"
            placeholder="e.g., proposal, q4, executive-sponsor"
            value={tagsRaw}
            onChange={(e) => setTagsRaw(e.target.value)}
          />
        </div>

        {reminderPreset === "CUSTOM" && (
          <Input
            label="Custom Reminder Date & Time"
            type="datetime-local"
            value={customReminderAt}
            onChange={(e) => setCustomReminderAt(e.target.value)}
          />
        )}

        <Textarea
          label="Description / Instructions"
          rows={2}
          placeholder="Context, talking points, or next milestones..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        {!editingTask && (
          <div className="rounded-lg border border-border/70 p-3 space-y-2">
            <span className="font-semibold block">Initial Checklist Items (Optional)</span>
            <div className="flex gap-2">
              <Input
                placeholder="Add step (e.g., Prepare revised quote)"
                value={newChecklistStep}
                onChange={(e) => setNewChecklistStep(e.target.value)}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  if (!newChecklistStep.trim()) return;
                  setChecklistTitles((prev) => [...prev, newChecklistStep.trim()]);
                  setNewChecklistStep("");
                }}
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
            {checklistTitles.length > 0 && (
              <div className="space-y-1">
                {checklistTitles.map((c, idx) => (
                  <div key={idx} className="flex items-center justify-between text-[11px] px-2 py-1 bg-muted/40 rounded">
                    <span>{c}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setChecklistTitles((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Recurrence */}
        <div className="rounded-lg border border-border/70 p-3 space-y-3">
          <label className="flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={recurEnabled}
              onChange={(e) => setRecurEnabled(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            Repeat Task When Completed (Bounded Recurrence)
          </label>
          {recurEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              <Select
                label="Frequency"
                value={recurFrequency}
                onChange={(e) => setRecurFrequency(e.target.value as RecurrenceFrequency)}
              >
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
              </Select>
              <Input
                label="Every (Interval)"
                type="number"
                min={1}
                max={90}
                value={recurInterval}
                onChange={(e) => setRecurInterval(e.target.value)}
              />
              <Select
                label="End Policy"
                value={recurEndType}
                onChange={(e) => setRecurEndType(e.target.value as RecurrenceEndType)}
              >
                <option value="AFTER_OCCURRENCES">After N Occurrences</option>
                <option value="ON_DATE">On End Date</option>
                <option value="NEVER">Auto Cap (52 max)</option>
              </Select>
              {recurEndType === "AFTER_OCCURRENCES" && (
                <Input
                  label="Max Occurrences"
                  type="number"
                  min={1}
                  max={52}
                  value={recurMaxOcc}
                  onChange={(e) => setRecurMaxOcc(e.target.value)}
                />
              )}
              {recurEndType === "ON_DATE" && (
                <Input
                  label="End Date"
                  type="date"
                  value={recurEndDate}
                  onChange={(e) => setRecurEndDate(e.target.value)}
                />
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Saving..." : editingTask ? "Save Changes" : "Create Task"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
