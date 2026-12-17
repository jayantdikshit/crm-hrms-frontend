"use client";

import React from "react";
import {
  Activity as ActivityIcon,
  Download,
  FileText,
  History,
  Plus,
  StickyNote,
  Trash2,
  Upload,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type {
  AuditHistoryEntry,
  CrmActivity,
  EntityDocument,
  EntityNote,
} from "../companies/types";
import { ActivityTypeBadge, formatEnumLabel } from "./CrmStatusBadges";

function formatDateTime(value?: string): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function NotesPanel({
  notes = [],
  canEdit,
  canDelete,
  onAddNote,
  onDeleteNote,
}: {
  notes?: EntityNote[];
  canEdit: boolean;
  canDelete: boolean;
  onAddNote: () => void;
  onDeleteNote: (noteId: string) => void;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <StickyNote className="w-4 h-4 text-primary" />
          Notes ({notes.length})
        </CardTitle>
        {canEdit && (
          <Button size="sm" variant="outline" onClick={onAddNote}>
            <Plus className="w-3.5 h-3.5 mr-1" /> Add Note
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {notes.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            No active notes recorded yet.
          </p>
        ) : (
          <div className="space-y-3">
            {notes.map((note) => (
              <div
                key={note.id}
                className="rounded-lg border border-border bg-muted/20 p-3 flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <p className="text-sm text-foreground whitespace-pre-wrap">
                    {note.content}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Added {formatDateTime(note.createdAt)}
                  </p>
                </div>
                {canDelete && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                    onClick={() => onDeleteNote(note.id)}
                    title="Delete Note"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function DocumentsPanel({
  documents = [],
  canEdit,
  canDelete,
  onUpload,
  onDownload,
  onDelete,
}: {
  documents?: EntityDocument[];
  canEdit: boolean;
  canDelete: boolean;
  onUpload: () => void;
  onDownload: (docId: string, fileName: string) => void;
  onDelete: (docId: string) => void;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <FileText className="w-4 h-4 text-primary" />
          Documents ({documents.length})
        </CardTitle>
        {canEdit && (
          <Button size="sm" variant="outline" onClick={onUpload}>
            <Upload className="w-3.5 h-3.5 mr-1" /> Upload
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {documents.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            No documents attached yet.
          </p>
        ) : (
          <div className="divide-y divide-border">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">
                    {doc.fileName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatFileSize(doc.fileSize)} • {formatDateTime(doc.uploadedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onDownload(doc.id, doc.fileName)}
                    title="Download Document"
                  >
                    <Download className="w-3.5 h-3.5 mr-1" /> Download
                  </Button>
                  {canDelete && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => onDelete(doc.id)}
                      title="Delete Document"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function ActivitiesTimelinePanel({
  activities,
  canEdit,
  canDeleteActivity,
  currentUserId,
  isAdminUser,
  allowScopedDelete = false,
  onLogActivity,
  onDeleteActivity,
}: {
  activities: CrmActivity[];
  canEdit: boolean;
  canDeleteActivity: boolean;
  currentUserId?: string;
  isAdminUser?: boolean;
  allowScopedDelete?: boolean;
  onLogActivity: () => void;
  onDeleteActivity: (activityId: string) => void;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <ActivityIcon className="w-4 h-4 text-primary" />
          Activity Timeline ({activities.length})
        </CardTitle>
        {canEdit && (
          <Button size="sm" variant="outline" onClick={onLogActivity}>
            <Plus className="w-3.5 h-3.5 mr-1" /> Log Activity
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {activities.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            No activities logged yet.
          </p>
        ) : (
          <div className="space-y-3">
            {activities.map((act) => {
              const id = act.id || act._id || "";
              const isAuthor =
                Boolean(currentUserId) && act.performedBy === currentUserId;
              const canRemove =
                Boolean(canDeleteActivity) &&
                (Boolean(isAdminUser) || isAuthor || Boolean(allowScopedDelete));
              return (
                <div
                  key={id}
                  className="rounded-lg border border-border p-3 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <ActivityTypeBadge type={act.type} />
                      <span className="text-sm font-medium text-foreground">
                        {act.subject}
                      </span>
                      {act.outcome && (
                        <Badge variant="outline">{formatEnumLabel(act.outcome)}</Badge>
                      )}
                      {typeof act.durationMinutes === "number" && act.durationMinutes > 0 && (
                        <span className="text-xs text-muted-foreground">
                          {act.durationMinutes} min
                        </span>
                      )}
                    </div>
                    {act.description && (
                      <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                        {act.description}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(act.activityDate)}
                    </p>
                  </div>
                  {canRemove && id && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                      onClick={() => onDeleteActivity(id)}
                      title="Delete Activity"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function AuditHistoryPanel({ entries }: { entries: AuditHistoryEntry[] }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <History className="w-4 h-4 text-primary" />
          Audit History ({entries.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            No audit records found.
          </p>
        ) : (
          <div className="divide-y divide-border">
            {entries.map((entry) => (
              <div key={entry.id} className="py-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="secondary">{formatEnumLabel(entry.action)}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(entry.createdAt)}
                  </span>
                </div>
                {entry.details && Object.keys(entry.details).length > 0 && (
                  <p className="text-xs text-muted-foreground font-mono break-all">
                    {JSON.stringify(entry.details)}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
