"use client";

import * as React from "react";
import Link from "next/link";
import {
  CheckSquare,
  Plus,
  Trash2,
  MessageSquare,
  GitBranch,
  Clock,
  CheckCircle2,
  PauseCircle,
  XCircle,
  UserPlus,
  AlertTriangle,
  History,
  Repeat,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatEnumLabel } from "@/features/crm/utils/formatters";
import {
  addTaskChecklistItem,
  addTaskComment,
  removeTaskChecklistItem,
  removeTaskComment,
  toggleTaskChecklistItem,
} from "../tasksService";
import type { CrmTask } from "../types";

interface TaskDetailDrawerProps {
  task: CrmTask | null;
  onClose: () => void;
  onTaskUpdated: (updated: CrmTask) => void;
  canEdit: boolean;
  canAssign: boolean;
  canDelete: boolean;
  currentUserId?: string;
  onOpenEdit: (task: CrmTask) => void;
  onOpenAssign: (task: CrmTask) => void;
  onOpenCancel: (task: CrmTask) => void;
  onOpenReopen: (task: CrmTask) => void;
  onOpenSnooze: (task: CrmTask) => void;
  onQuickStatus: (task: CrmTask, status: "IN_PROGRESS" | "DEFERRED" | "COMPLETED") => void;
  onDelete: (task: CrmTask) => void;
}

function getEntityHref(type?: string | null, id?: string | null): string | null {
  if (!type || !id) return null;
  switch (type) {
    case "Deal":
      return `/crm/deals/${id}`;
    case "Company":
      return `/crm/companies/${id}`;
    case "Contact":
      return `/crm/contacts/${id}`;
    case "Lead":
      return `/crm/leads`;
    default:
      return null;
  }
}

export function TaskDetailDrawer({
  task,
  onClose,
  onTaskUpdated,
  canEdit,
  canAssign,
  canDelete,
  currentUserId,
  onOpenEdit,
  onOpenAssign,
  onOpenCancel,
  onOpenReopen,
  onOpenSnooze,
  onQuickStatus,
  onDelete,
}: TaskDetailDrawerProps) {
  const [newChecklistTitle, setNewChecklistTitle] = React.useState("");
  const [newCommentBody, setNewCommentBody] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  if (!task) return null;

  const isTerminal = task.status === "COMPLETED" || task.status === "CANCELLED";
  const checklist = task.checklist ?? [];
  const completedItems = checklist.filter((c) => c.isCompleted).length;
  const entityHref = getEntityHref(task.relatedToType, task.relatedToId);

  const handleAddChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChecklistTitle.trim()) return;
    setBusy(true);
    try {
      const updated = await addTaskChecklistItem(task.id, newChecklistTitle.trim());
      setNewChecklistTitle("");
      onTaskUpdated(updated);
      toast.success("Checklist item added");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add checklist item");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleChecklist = async (itemId: string, nextVal: boolean) => {
    setBusy(true);
    try {
      const updated = await toggleTaskChecklistItem(task.id, itemId, nextVal);
      onTaskUpdated(updated);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update checklist");
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveChecklist = async (itemId: string) => {
    setBusy(true);
    try {
      const updated = await removeTaskChecklistItem(task.id, itemId);
      onTaskUpdated(updated);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove item");
    } finally {
      setBusy(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentBody.trim()) return;
    setBusy(true);
    try {
      const updated = await addTaskComment(task.id, newCommentBody.trim());
      setNewCommentBody("");
      onTaskUpdated(updated);
      toast.success("Comment posted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to post comment");
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveComment = async (commentId: string) => {
    setBusy(true);
    try {
      const updated = await removeTaskComment(task.id, commentId);
      onTaskUpdated(updated);
      toast.success("Comment removed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete comment");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(task)}
      onClose={onClose}
      title={task.title}
      description={`Task #${task.id.slice(-6)} • Due ${new Date(task.dueDate).toLocaleDateString()}${task.dueTime ? ` at ${task.dueTime}` : ""}`}
      className="max-w-3xl max-h-[90vh] overflow-y-auto"
    >
      <div className="space-y-5 text-xs">
        {/* Status / Priority / Type Badges & Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">{formatEnumLabel(task.status)}</Badge>
            <Badge
              variant={
                task.priority === "URGENT"
                  ? "destructive"
                  : task.priority === "HIGH"
                  ? "warning"
                  : "secondary"
              }
            >
              {task.priority}
            </Badge>
            {task.taskType && (
              <Badge variant="purple">{formatEnumLabel(task.taskType)}</Badge>
            )}
            {(task.escalationLevel ?? 0) > 0 && (
              <Badge variant="destructive" className="gap-1">
                <AlertTriangle className="h-3 w-3" /> Escalated L{task.escalationLevel}
              </Badge>
            )}
            {task.recurrence?.enabled && (
              <Badge variant="info" className="gap-1">
                <Repeat className="h-3 w-3" />
                {formatEnumLabel(task.recurrence.frequency)} (#{task.recurrence.occurrenceNumber ?? 1})
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {canEdit && !isTerminal && (
              <>
                <Button size="sm" variant="outline" onClick={() => onOpenEdit(task)}>
                  Edit
                </Button>
                {task.status !== "IN_PROGRESS" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onQuickStatus(task, "IN_PROGRESS")}
                  >
                    Start
                  </Button>
                )}
                {task.status !== "DEFERRED" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onQuickStatus(task, "DEFERRED")}
                  >
                    <PauseCircle className="h-3.5 w-3.5 mr-1" /> Defer
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onOpenSnooze(task)}
                >
                  <Clock className="h-3.5 w-3.5 mr-1" /> Snooze
                </Button>
                <Button
                  size="sm"
                  onClick={() => onQuickStatus(task, "COMPLETED")}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Complete
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => onOpenCancel(task)}
                >
                  <XCircle className="h-3.5 w-3.5 mr-1" /> Cancel
                </Button>
              </>
            )}

            {canEdit && task.status === "COMPLETED" && (
              <Button size="sm" variant="outline" onClick={() => onOpenReopen(task)}>
                <RotateCcw className="h-3.5 w-3.5 mr-1" /> Reopen
              </Button>
            )}

            {canAssign && !isTerminal && (
              <Button size="sm" variant="outline" onClick={() => onOpenAssign(task)}>
                <UserPlus className="h-3.5 w-3.5 mr-1" /> Assign
              </Button>
            )}

            {canDelete && (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => onDelete(task)}
              >
                <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
              </Button>
            )}
          </div>
        </div>

        {/* Core Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-border/70 bg-muted/20 p-3">
          <div>
            <span className="text-muted-foreground block">Assignee</span>
            <span className="font-medium text-foreground">
              {task.assignee?.name || task.assignee?.email || task.assignedTo}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground block">Creator</span>
            <span className="font-medium text-foreground">
              {task.creator?.name || task.creator?.email || task.createdBy}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground block">Reminder</span>
            <span className="font-medium text-foreground">
              {task.reminderAt
                ? new Date(task.reminderAt).toLocaleString()
                : "None configured"}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground block">Linked CRM Record</span>
            {task.relatedToType && task.relatedToId ? (
              entityHref ? (
                <Link
                  href={entityHref}
                  onClick={onClose}
                  className="font-semibold text-primary hover:underline"
                >
                  {task.relatedToType} ({task.relatedToId.slice(-6)})
                </Link>
              ) : (
                <span className="font-medium">
                  {task.relatedToType} ({task.relatedToId.slice(-6)})
                </span>
              )
            ) : (
              <span className="text-muted-foreground">Unlinked</span>
            )}
          </div>
          {task.description && (
            <div className="sm:col-span-2 pt-2 border-t border-border/50">
              <span className="text-muted-foreground block mb-1">Description</span>
              <p className="text-foreground whitespace-pre-wrap">{task.description}</p>
            </div>
          )}
          {task.completionNotes && (
            <div className="sm:col-span-2 pt-2 border-t border-border/50">
              <span className="text-emerald-600 font-semibold block mb-1">Completion Notes</span>
              <p className="text-foreground">{task.completionNotes}</p>
            </div>
          )}
          {task.cancelReason && (
            <div className="sm:col-span-2 pt-2 border-t border-border/50">
              <span className="text-rose-600 font-semibold block mb-1">Cancellation Reason</span>
              <p className="text-foreground">{task.cancelReason}</p>
            </div>
          )}
        </div>

        {/* Checklist Section */}
        <div className="space-y-2 rounded-lg border border-border p-3">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold flex items-center gap-1.5">
              <CheckSquare className="h-3.5 w-3.5 text-primary" />
              Checklist ({completedItems}/{checklist.length})
            </h4>
          </div>
          {checklist.length === 0 ? (
            <p className="text-muted-foreground">No checklist items yet.</p>
          ) : (
            <div className="space-y-1.5">
              {checklist.map((item) => (
                <div
                  key={item.itemId}
                  className="flex items-center justify-between gap-2 rounded border border-border/60 px-2.5 py-1.5"
                >
                  <label className="flex items-center gap-2 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={item.isCompleted}
                      disabled={!canEdit || busy}
                      onChange={(e) =>
                        void handleToggleChecklist(item.itemId, e.target.checked)
                      }
                      className="h-3.5 w-3.5 accent-primary"
                    />
                    <span className={item.isCompleted ? "line-through text-muted-foreground" : ""}>
                      {item.title}
                    </span>
                  </label>
                  {canEdit && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRemoveChecklist(item.itemId)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {canEdit && !isTerminal && (
            <form onSubmit={(e) => void handleAddChecklist(e)} className="flex gap-2 pt-1">
              <Input
                placeholder="Add checklist step..."
                value={newChecklistTitle}
                onChange={(e) => setNewChecklistTitle(e.target.value)}
                disabled={busy}
              />
              <Button type="submit" size="sm" variant="outline" disabled={busy || !newChecklistTitle.trim()}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Add
              </Button>
            </form>
          )}
        </div>

        {/* Comments Section */}
        <div className="space-y-2 rounded-lg border border-border p-3">
          <h4 className="font-semibold flex items-center gap-1.5">
            <MessageSquare className="h-3.5 w-3.5 text-primary" />
            Comments ({(task.comments ?? []).length})
          </h4>
          {(task.comments ?? []).length === 0 ? (
            <p className="text-muted-foreground">No comments posted on this task.</p>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {(task.comments ?? []).map((c) => (
                <div key={c.commentId} className="rounded border border-border/60 bg-muted/20 p-2.5 flex justify-between gap-2">
                  <div>
                    <p className="text-foreground whitespace-pre-wrap">{c.body}</p>
                    <span className="text-[10px] text-muted-foreground">
                      {new Date(c.createdAt).toLocaleString()}
                    </span>
                  </div>
                  {canEdit && (c.authorId === currentUserId || canAssign) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRemoveComment(c.commentId)}
                      className="text-muted-foreground hover:text-destructive shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {canEdit && (
            <form onSubmit={(e) => void handleAddComment(e)} className="space-y-2 pt-1">
              <Textarea
                rows={2}
                placeholder="Add progress update or handoff comment..."
                value={newCommentBody}
                onChange={(e) => setNewCommentBody(e.target.value)}
                disabled={busy}
              />
              <div className="flex justify-end">
                <Button type="submit" size="sm" variant="outline" disabled={busy || !newCommentBody.trim()}>
                  Post Comment
                </Button>
              </div>
            </form>
          )}
        </div>

        {/* Dependencies & Audit Timeline */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-lg border border-border p-3 space-y-1.5">
            <h4 className="font-semibold flex items-center gap-1.5">
              <GitBranch className="h-3.5 w-3.5 text-primary" />
              Dependencies ({(task.dependsOnTaskIds ?? []).length})
            </h4>
            {(task.dependsOnTaskIds ?? []).length === 0 ? (
              <p className="text-muted-foreground">No prerequisite dependencies.</p>
            ) : (
              <ul className="space-y-1 text-[11px]">
                {(task.dependsOnTaskIds ?? []).map((depId) => (
                  <li key={depId} className="font-mono text-foreground">
                    Depends on Task #{depId.slice(-6)}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-lg border border-border p-3 space-y-1.5">
            <h4 className="font-semibold flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 text-primary" />
              Status History ({(task.statusHistory ?? []).length})
            </h4>
            {(task.statusHistory ?? []).length === 0 ? (
              <p className="text-muted-foreground">No state changes logged yet.</p>
            ) : (
              <div className="space-y-1 max-h-28 overflow-y-auto text-[11px]">
                {(task.statusHistory ?? []).map((entry, idx) => (
                  <div key={idx} className="text-muted-foreground">
                    <span className="font-medium text-foreground">
                      {entry.fromStatus ?? "CREATED"} &rarr; {entry.toStatus}
                    </span>
                    {entry.reason ? ` — "${entry.reason}"` : ""}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
