"use client";

import React, { useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  ACTIVITY_OUTCOMES,
  ACTIVITY_TYPES,
  type ActivityOutcome,
  type ActivityType,
  type AssignableOwner,
  type Company,
  type LogActivityInput,
} from "../companies/types";
import { getCompaniesPaginated } from "../companies/companiesService";
import type { LinkCompanyInput } from "../contacts/types";
import { AsyncCrmLookupSelect } from "./AsyncCrmLookupSelect";
import { formatEnumLabel } from "./CrmStatusBadges";

interface AssignOwnerModalProps {
  isOpen: boolean;
  onClose: () => void;
  entityLabel: string;
  currentOwnerId?: string | null;
  owners: AssignableOwner[];
  mode?: "assign" | "transfer";
  onSubmit: (ownerId: string, reason?: string) => Promise<void>;
}

export function AssignOwnerModal({
  isOpen,
  onClose,
  entityLabel,
  currentOwnerId,
  owners,
  mode = "assign",
  onSubmit,
}: AssignOwnerModalProps) {
  const [ownerId, setOwnerId] = useState(currentOwnerId || "");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setOwnerId(currentOwnerId || "");
      setReason("");
    }
  }, [isOpen, currentOwnerId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerId) {
      toast.error("Please select an owner within your authorized scope.");
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(ownerId, reason.trim() || undefined);
      toast.success("Ownership reassigned successfully.");
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reassign owner.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        mode === "transfer"
          ? `Transfer Ownership — ${entityLabel}`
          : `Assign Owner — ${entityLabel}`
      }
      description="Reassign record ownership to an active team or department representative within your DataScope."
      className="max-w-md"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <Select
          label="New Account / Record Owner"
          required
          value={ownerId}
          onChange={(e) => setOwnerId(e.target.value)}
        >
          <option value="">Select authorized representative...</option>
          {owners.map((owner) => {
            const value = owner.userId || owner.id || "";
            const roleBadge = owner.roles?.[0]?.name ? ` (${owner.roles[0].name})` : "";
            return (
              <option key={value} value={value}>
                {owner.name || owner.email}
                {roleBadge} — {owner.email}
              </option>
            );
          })}
        </Select>

        <Textarea
          label="Transfer Reason (Optional)"
          placeholder="e.g., Territory rebalance, account escalation, team coverage..."
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || !ownerId}>
            {submitting
              ? mode === "transfer"
                ? "Transferring..."
                : "Reassigning..."
              : mode === "transfer"
              ? "Confirm Transfer"
              : "Confirm Assignment"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

interface AddNoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  entityLabel: string;
  activeNotesCount?: number;
  onSubmit: (content: string) => Promise<void>;
}

export function AddNoteModal({
  isOpen,
  onClose,
  entityLabel,
  activeNotesCount = 0,
  onSubmit,
}: AddNoteModalProps) {
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) setContent("");
  }, [isOpen]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) {
      toast.error("Note content cannot be empty.");
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(content.trim());
      toast.success("Note added.");
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save note.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Add Note — ${entityLabel}`}
      description={`Active notes: ${activeNotesCount} / 100 limit.`}
      className="max-w-lg"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <Textarea
          label="Note"
          required
          placeholder="Capture call notes, stakeholder context, or next steps..."
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={4}
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || !content.trim()}>
            {submitting ? "Saving..." : "Save Note"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

interface LogActivityModalProps {
  isOpen: boolean;
  onClose: () => void;
  entityLabel: string;
  onSubmit: (payload: LogActivityInput) => Promise<void>;
}

export function LogActivityModal({
  isOpen,
  onClose,
  entityLabel,
  onSubmit,
}: LogActivityModalProps) {
  const [type, setType] = useState<ActivityType>("CALL");
  const [subject, setSubject] = useState("");
  const [activityDate, setActivityDate] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("");
  const [outcome, setOutcome] = useState<ActivityOutcome | "">("CONNECTED");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setType("CALL");
      setSubject("");
      setActivityDate(new Date().toISOString().slice(0, 16));
      setDurationMinutes("");
      setOutcome("CONNECTED");
      setDescription("");
    }
  }, [isOpen]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) {
      toast.error("Activity subject is required.");
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        type,
        subject: subject.trim(),
        ...(activityDate ? { activityDate: new Date(activityDate).toISOString() } : {}),
        ...(durationMinutes ? { durationMinutes: Number(durationMinutes) } : {}),
        ...(outcome ? { outcome } : {}),
        ...(description.trim() ? { description: description.trim() } : {}),
      });
      toast.success("Activity logged.");
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to log activity.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Log Activity — ${entityLabel}`}
      description="Record a CRM call, email, meeting, SMS, or follow-up activity."
      className="max-w-lg"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Activity Type"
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
            <option value="">None / Unspecified</option>
            {ACTIVITY_OUTCOMES.map((o) => (
              <option key={o} value={o}>
                {formatEnumLabel(o)}
              </option>
            ))}
          </Select>
        </div>

        <Input
          label="Subject"
          required
          placeholder="e.g., Q4 Renewal Discovery Call"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Date & Time"
            type="datetime-local"
            value={activityDate}
            onChange={(e) => setActivityDate(e.target.value)}
          />
          <Input
            label="Duration (Minutes)"
            type="number"
            min={0}
            placeholder="30"
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(e.target.value)}
          />
        </div>

        <Textarea
          label="Summary / Notes"
          placeholder="Key takeaways, stakeholder feedback, and next follow-up plan..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Logging..." : "Log Activity"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

interface UploadDocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  entityLabel: string;
  activeDocsCount?: number;
  onSubmit: (file: File, fileName?: string) => Promise<void>;
}

const ACCEPTED_DOC_TYPES =
  "application/pdf,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function UploadDocumentModal({
  isOpen,
  onClose,
  entityLabel,
  activeDocsCount = 0,
  onSubmit,
}: UploadDocumentModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setFile(null);
      setFileName("");
    }
  }, [isOpen]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      toast.error("Please select a file to upload (PDF, PNG, JPG, or DOCX up to 10MB).");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("File size exceeds 10MB limit.");
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(file, fileName.trim() || undefined);
      toast.success("Document uploaded.");
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload document.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Upload Document — ${entityLabel}`}
      description={`Active documents: ${activeDocsCount} / 50 limit. Supported: PDF, JPG, PNG, DOCX (max 10MB).`}
      className="max-w-md"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">File *</label>
          <input
            type="file"
            accept={ACCEPTED_DOC_TYPES}
            onChange={(e) => {
              const selected = e.target.files?.[0] ?? null;
              setFile(selected);
              if (selected && !fileName) {
                setFileName(selected.name);
              }
            }}
            className="block w-full text-sm text-foreground file:mr-3 file:rounded-md file:border file:border-input file:bg-secondary file:px-3 file:py-1.5 file:text-xs file:font-medium hover:file:bg-secondary/80"
          />
        </div>

        <Input
          label="Display File Name (Optional)"
          placeholder="e.g., MSA Contract 2026.pdf"
          value={fileName}
          onChange={(e) => setFileName(e.target.value)}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || !file}>
            {submitting ? "Uploading..." : "Upload Document"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

interface LinkCompanyModalProps {
  isOpen: boolean;
  onClose: () => void;
  contactName: string;
  currentCompanyId?: string | null;
  currentIsPrimary?: boolean;
  currentJobTitle?: string | null;
  currentDepartment?: string | null;
  companies?: Company[];
  onSubmit: (payload: LinkCompanyInput) => Promise<void>;
}

export function LinkCompanyModal({
  isOpen,
  onClose,
  contactName,
  currentCompanyId,
  currentIsPrimary,
  currentJobTitle,
  currentDepartment,
  companies = [],
  onSubmit,
}: LinkCompanyModalProps) {
  const [companyId, setCompanyId] = useState(currentCompanyId || "");
  const [isPrimaryContact, setIsPrimaryContact] = useState(Boolean(currentIsPrimary));
  const [jobTitle, setJobTitle] = useState(currentJobTitle || "");
  const [department, setDepartment] = useState(currentDepartment || "");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setCompanyId(currentCompanyId || "");
      setIsPrimaryContact(Boolean(currentIsPrimary));
      setJobTitle(currentJobTitle || "");
      setDepartment(currentDepartment || "");
    }
  }, [isOpen, currentCompanyId, currentIsPrimary, currentJobTitle, currentDepartment]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId) {
      toast.error("Please select a company.");
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        companyId,
        isPrimaryContact,
        ...(jobTitle.trim() ? { jobTitle: jobTitle.trim() } : {}),
        ...(department.trim() ? { department: department.trim() } : {}),
      });
      toast.success("Contact linked to company successfully.");
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to link company.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Link Company — ${contactName}`}
      description="Link or transfer this contact to an active company within your scope."
      className="max-w-md"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <AsyncCrmLookupSelect
          queryKeyPrefix="link-company-options"
          label="Target Company"
          required
          placeholder="Select active company..."
          searchPlaceholder="Search company name or domain..."
          value={companyId}
          selectedLabel={companies.find((c) => c.id === companyId)?.name}
          fetchPage={async ({ page: p, limit: l, search: s }) => {
            const res = await getCompaniesPaginated({
              page: p,
              limit: l,
              ...(s ? { search: s } : {}),
            });
            return {
              items: res.data,
              hasMore: Boolean(res.meta?.hasNextPage),
            };
          }}
          getOptionValue={(c) => c.id}
          getOptionLabel={(c) => (c.domain ? `${c.name} (${c.domain})` : c.name)}
          onChange={(id) => setCompanyId(id)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Job Title"
            placeholder="e.g., VP Engineering"
            value={jobTitle}
            onChange={(e) => setJobTitle(e.target.value)}
          />
          <Input
            label="Department"
            placeholder="e.g., IT / Procurement"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
          />
        </div>

        <label className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/30 p-3 cursor-pointer">
          <input
            type="checkbox"
            checked={isPrimaryContact}
            onChange={(e) => setIsPrimaryContact(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
          />
          <div>
            <span className="text-sm font-medium text-foreground block">
              Set as Primary Contact
            </span>
            <span className="text-xs text-muted-foreground">
              If this company already has another primary contact, promoting this contact
              atomically transfers primary designation.
            </span>
          </div>
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || !companyId}>
            {submitting ? "Linking..." : "Save Link"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
