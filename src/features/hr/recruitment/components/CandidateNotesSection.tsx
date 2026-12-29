"use client";

import * as React from "react";
import { Edit2, MessageSquarePlus, ShieldAlert, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  createApplicationNote,
  deleteApplicationNote,
  updateApplicationNote,
} from "../recruitmentService";
import type { CandidateNote, CandidateNoteType } from "../types";

export const CANDIDATE_NOTE_TYPES: Array<{
  value: CandidateNoteType;
  label: string;
}> = [
  { value: "GENERAL", label: "General" },
  { value: "SCREENING", label: "Screening" },
  { value: "SALARY", label: "Salary" },
  { value: "AVAILABILITY", label: "Availability" },
  { value: "INTERVIEW", label: "Interview" },
  { value: "DOCUMENTS", label: "Documents" },
  { value: "OTHER", label: "Other" },
];

interface CandidateNotesSectionProps {
  applicationId: string;
  notes: CandidateNote[];
  currentUserId: string;
  isSuperAdmin: boolean;
  isManagerActor: boolean;
  canCreate: boolean;
  canEditAny: boolean;
  onChanged: () => void;
}

export function CandidateNotesSection({
  applicationId,
  notes,
  currentUserId,
  isSuperAdmin,
  isManagerActor,
  canCreate,
  canEditAny,
  onChanged,
}: CandidateNotesSectionProps) {
  const [noteText, setNoteText] = React.useState("");
  const [noteType, setNoteType] = React.useState<CandidateNoteType>("GENERAL");
  const [editingNoteId, setEditingNoteId] = React.useState<string | null>(null);
  const [editText, setEditText] = React.useState("");
  const [editType, setEditType] = React.useState<CandidateNoteType>("GENERAL");
  const [busy, setBusy] = React.useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await createApplicationNote(applicationId, {
        note: noteText.trim() || null,
        noteType,
      });
      toast.success("Candidate note saved (no call quota consumed).");
      setNoteText("");
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add note");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (noteId: string) => {
    setBusy(true);
    try {
      await updateApplicationNote(noteId, {
        note: editText.trim() || null,
        noteType: editType,
      });
      toast.success("Note updated.");
      setEditingNoteId(null);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update note");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (noteId: string) => {
    setBusy(true);
    try {
      await deleteApplicationNote(noteId);
      toast.success("Note deleted.");
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete note");
    } finally {
      setBusy(false);
    }
  };

  const canModifyNote = (n: CandidateNote) =>
    isSuperAdmin ||
    n.createdBy === currentUserId ||
    (isManagerActor && canEditAny);

  return (
    <Card className="p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold flex items-center gap-1.5">
          <MessageSquarePlus className="h-4 w-4 text-primary" />
          Candidate Notes &amp; Comments ({notes.length})
        </h2>
        <span className="text-[11px] text-muted-foreground flex items-center gap-1">
          <ShieldAlert className="h-3 w-3" />
          Notes never create Call Attempts, consume call quota, or alter Last Contacted
        </span>
      </div>

      {canCreate && (
        <form onSubmit={(e) => void handleAdd(e)} className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Select
              label="Note Type"
              optional
              value={noteType}
              options={CANDIDATE_NOTE_TYPES}
              onChange={(e) => setNoteType(e.target.value as CandidateNoteType)}
            />
            <div className="sm:col-span-2">
              <Textarea
                label="Add Note / Comment"
                optional
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Record remarks from screening, salary expectation, notice period..."
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={busy}>
              {busy ? "Saving..." : "Save Note"}
            </Button>
          </div>
        </form>
      )}

      <div className="space-y-2 max-h-64 overflow-y-auto">
        {notes.map((n) => (
          <div
            key={n.id}
            className="rounded-md border border-border p-2.5 space-y-1.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold">{n.noteCode}</span>
                <Badge variant="secondary">{n.noteType}</Badge>
                <span className="text-muted-foreground">
                  by {n.createdByName || n.createdBy}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-muted-foreground">
                  {new Date(n.createdAt).toLocaleString()}
                </span>
                {canModifyNote(n) && editingNoteId !== n.id && (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1.5"
                      onClick={() => {
                        setEditingNoteId(n.id);
                        setEditText(n.note ?? "");
                        setEditType(n.noteType);
                      }}
                    >
                      <Edit2 className="h-3 w-3" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1.5 text-rose-600"
                      onClick={() => void handleDelete(n.id)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </>
                )}
              </div>
            </div>

            {editingNoteId === n.id ? (
              <div className="space-y-2 pt-1">
                <Select
                  value={editType}
                  options={CANDIDATE_NOTE_TYPES}
                  onChange={(e) => setEditType(e.target.value as CandidateNoteType)}
                />
                <Textarea
                  rows={2}
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                />
                <div className="flex justify-end gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setEditingNoteId(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleSaveEdit(n.id)}
                  >
                    Save
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-foreground whitespace-pre-wrap">
                {n.note || "—"}
              </p>
            )}
          </div>
        ))}
        {notes.length === 0 && (
          <p className="text-muted-foreground">
            No candidate notes added yet.
          </p>
        )}
      </div>
    </Card>
  );
}
