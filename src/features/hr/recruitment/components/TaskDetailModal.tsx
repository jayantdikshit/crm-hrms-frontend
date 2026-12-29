"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Briefcase,
  Building2,
  CalendarClock,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Mail,
  MapPin,
  Paperclip,
  Phone,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  deleteRecruitmentTaskAttachment,
  getJobJdSignedDownloadUrl,
  getRecruitmentTaskAttachmentDownloadUrl,
  getRecruitmentTaskDetail,
  getResumeSignedDownloadUrl,
  uploadApplicationResume,
  uploadRecruitmentTaskAttachment,
} from "../recruitmentService";
import type { CandidateApplication, RecruitmentTask } from "../types";

const ELIGIBLE_TASK_SUBMISSION_STATUSES = new Set([
  "ASSIGNED",
  "ACCEPTED",
  "IN_PROGRESS",
  "REASSIGNED",
]);

interface TaskDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taskId: string | null;
  canAddCandidate: boolean;
  canManageAttachments: boolean;
  canUploadResume: boolean;
  onAddCandidateForTask: (task: RecruitmentTask) => void;
  onTaskUpdated?: () => void;
}

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function TaskDetailModal({
  open,
  onOpenChange,
  taskId,
  canAddCandidate,
  canManageAttachments,
  canUploadResume,
  onAddCandidateForTask,
  onTaskUpdated,
}: TaskDetailModalProps) {
  const [attachmentFile, setAttachmentFile] = React.useState<File | null>(null);
  const [attachmentDescription, setAttachmentDescription] = React.useState("");
  const [uploadingAttachment, setUploadingAttachment] = React.useState(false);
  const [deletingAttachmentId, setDeletingAttachmentId] = React.useState<
    string | null
  >(null);
  const [uploadingResumeAppId, setUploadingResumeAppId] = React.useState<
    string | null
  >(null);
  const [expandedResumeAppId, setExpandedResumeAppId] = React.useState<
    string | null
  >(null);
  const attachmentInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!open) {
      setAttachmentFile(null);
      setAttachmentDescription("");
      setUploadingAttachment(false);
      setDeletingAttachmentId(null);
      setUploadingResumeAppId(null);
      setExpandedResumeAppId(null);
    }
  }, [open, taskId]);

  const detailQuery = useQuery({
    queryKey: ["recruitment", "task-detail", taskId],
    queryFn: () => getRecruitmentTaskDetail(taskId!),
    enabled: Boolean(open && taskId),
  });

  const task = detailQuery.data?.task ?? null;
  const candidates = detailQuery.data?.candidates ?? [];
  const client = task?.client ?? null;
  const job = task?.job ?? null;
  const breakdown = task?.progressBreakdown;

  const canSubmitForTask = Boolean(
    canAddCandidate && task && ELIGIBLE_TASK_SUBMISSION_STATUSES.has(task.status),
  );

  const handleDownloadJd = async (version?: number) => {
    if (!job?.id && !task?.jobId) return;
    const jid = job?.id || task!.jobId;
    try {
      const res = await getJobJdSignedDownloadUrl(jid, version);
      window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to download JD document",
      );
    }
  };

  const handleDownloadAttachment = async (attachmentId: string) => {
    if (!task) return;
    try {
      const res = await getRecruitmentTaskAttachmentDownloadUrl(
        task.id,
        attachmentId,
      );
      window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to download attachment",
      );
    }
  };

  const handleUploadAttachment = async () => {
    if (!task || !attachmentFile) return;
    setUploadingAttachment(true);
    try {
      await uploadRecruitmentTaskAttachment(
        task.id,
        attachmentFile,
        attachmentDescription,
      );
      toast.success(`Attachment "${attachmentFile.name}" uploaded.`);
      setAttachmentFile(null);
      setAttachmentDescription("");
      if (attachmentInputRef.current) {
        attachmentInputRef.current.value = "";
      }
      await detailQuery.refetch();
      onTaskUpdated?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to upload attachment",
      );
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    if (!task) return;
    setDeletingAttachmentId(attachmentId);
    try {
      await deleteRecruitmentTaskAttachment(task.id, attachmentId);
      toast.success("Task attachment removed.");
      await detailQuery.refetch();
      onTaskUpdated?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to remove attachment",
      );
    } finally {
      setDeletingAttachmentId(null);
    }
  };

  const handleDownloadCandidateResume = async (
    applicationId: string,
    version?: number,
  ) => {
    try {
      const res = await getResumeSignedDownloadUrl(applicationId, version);
      window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to get resume link",
      );
    }
  };

  const handleUploadCandidateResume = async (
    app: CandidateApplication,
    file: File,
  ) => {
    setUploadingResumeAppId(app.id);
    try {
      await uploadApplicationResume(app.id, file);
      toast.success(`Resume "${file.name}" uploaded & versioned.`);
      await detailQuery.refetch();
      onTaskUpdated?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to upload resume",
      );
    } finally {
      setUploadingResumeAppId(null);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={() => onOpenChange(false)}
      title={
        task
          ? `${task.title || job?.title || "Recruitment Task"} (${task.taskCode})`
          : "Recruitment Task Details"
      }
      description="Complete client brief, job requirement, JD & task attachments, submission progress, and candidate resumes."
      className="max-w-5xl max-h-[90vh] overflow-y-auto"
    >
      {detailQuery.isLoading ? (
        <p className="text-xs text-muted-foreground py-8 text-center">
          Loading recruitment task details...
        </p>
      ) : detailQuery.isError ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive space-y-2">
          <p>
            {detailQuery.error instanceof Error
              ? detailQuery.error.message
              : "Failed to load task details."}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void detailQuery.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : !task ? (
        <p className="text-xs text-muted-foreground py-6 text-center">
          Recruitment task not found or access denied.
        </p>
      ) : (
        <div className="space-y-4">
          {/* Task Header & Meta */}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{task.status.replace(/_/g, " ")}</Badge>
                <Badge variant="secondary">{task.priority}</Badge>
                <span className="text-xs font-mono text-muted-foreground">
                  {task.taskCode}
                </span>
              </div>
              <div className="text-xs text-muted-foreground flex flex-wrap gap-3 pt-1">
                <span>
                  Manager: <strong className="text-foreground">{task.hrManagerName || "—"}</strong>
                </span>
                <span>
                  Created By:{" "}
                  <strong className="text-foreground">{task.createdByName || "—"}</strong>
                </span>
                {task.assignedAt && (
                  <span>
                    Assigned: {new Date(task.assignedAt).toLocaleDateString()}
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <CalendarClock className="h-3 w-3" />
                  Deadline: {new Date(task.deadline).toLocaleDateString()}
                </span>
              </div>
              {task.assignedExecutives && task.assignedExecutives.length > 0 && (
                <div className="text-[11px] text-muted-foreground">
                  Assigned Executives:{" "}
                  {task.assignedExecutives
                    .map((e) => e.name || e.id)
                    .join(", ")}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {canAddCandidate && (
                <Button
                  size="sm"
                  disabled={!canSubmitForTask}
                  className="gap-1.5"
                  onClick={() => onAddCandidateForTask(task)}
                  title={
                    canSubmitForTask
                      ? "Submit a candidate against this recruitment task"
                      : "Task must be Assigned / Accepted / In Progress to submit candidates"
                  }
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Add Candidate
                </Button>
              )}
            </div>
          </div>

          {(task.description || task.instructions) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {task.description && (
                <Card className="p-3 space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Task Description
                  </div>
                  <p className="text-xs whitespace-pre-wrap">{task.description}</p>
                </Card>
              )}
              {task.instructions && (
                <Card className="p-3 space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Manager Instructions
                  </div>
                  <p className="text-xs whitespace-pre-wrap">{task.instructions}</p>
                </Card>
              )}
            </div>
          )}

          {/* Task Submission Progress */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
            <Card className="p-2.5">
              <div className="text-[10px] text-muted-foreground">Task Target</div>
              <div className="text-base font-bold">
                {breakdown?.uniqueCandidates ?? task.achievedUniqueCandidates ?? 0} /{" "}
                {task.candidateTarget}
              </div>
              <div className="text-[10px] text-muted-foreground">
                Unique candidates
              </div>
            </Card>
            <Card className="p-2.5">
              <div className="text-[10px] text-muted-foreground">Total Submitted</div>
              <div className="text-base font-bold">
                {breakdown?.totalSubmitted ?? task.totalApplicationsCount ?? 0}
              </div>
            </Card>
            <Card className="p-2.5">
              <div className="text-[10px] text-muted-foreground">Pending Review</div>
              <div className="text-base font-bold">
                {breakdown?.pendingReview ?? 0}
              </div>
            </Card>
            <Card className="p-2.5">
              <div className="text-[10px] text-muted-foreground">Shortlisted</div>
              <div className="text-base font-bold text-blue-400">
                {breakdown?.shortlisted ?? 0}
              </div>
            </Card>
            <Card className="p-2.5">
              <div className="text-[10px] text-muted-foreground">Rejected</div>
              <div className="text-base font-bold text-rose-400">
                {breakdown?.rejected ?? 0}
              </div>
            </Card>
            <Card className="p-2.5">
              <div className="text-[10px] text-muted-foreground">
                Joined / Remaining Openings
              </div>
              <div className="text-base font-bold text-emerald-400">
                {breakdown?.joined ?? 0} / {breakdown?.remainingOpenings ?? 0}
              </div>
              <div className="text-[10px] text-muted-foreground">
                of {breakdown?.jobOpenings ?? job?.openingsCount ?? 0} openings
              </div>
            </Card>
          </div>

          {/* Client & Job Profile Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Client Card */}
            <Card className="p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-semibold flex items-center gap-1.5">
                  <Building2 className="h-4 w-4 text-primary" />
                  Client Details
                </h4>
                {client?.status && (
                  <Badge variant="outline" className="text-[10px]">
                    {client.status}
                  </Badge>
                )}
              </div>
              {client ? (
                <div className="space-y-1.5">
                  <div className="font-medium">
                    {client.name || "Unnamed Client"}{" "}
                    <span className="text-muted-foreground font-mono text-[11px]">
                      ({client.clientCode})
                    </span>
                  </div>
                  {client.industry && (
                    <div className="text-muted-foreground">
                      Industry: <span className="text-foreground">{client.industry}</span>
                    </div>
                  )}
                  {(client.location || client.city || client.state || client.country) && (
                    <div className="flex items-start gap-1 text-muted-foreground">
                      <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                      <span>
                        {[
                          client.address,
                          client.location,
                          client.city,
                          client.state,
                          client.country,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </span>
                    </div>
                  )}
                  {client.website && (
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <Globe className="h-3.5 w-3.5 shrink-0" />
                      <span>{client.website}</span>
                    </div>
                  )}
                  {(client.spocName || client.spocEmail || client.spocPhone) && (
                    <div className="rounded border border-border/60 p-2 space-y-0.5 bg-muted/20">
                      <div className="font-medium text-[11px]">
                        Contact Person (SPOC): {client.spocName || "—"}
                      </div>
                      {client.spocEmail && (
                        <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Mail className="h-3 w-3" />
                          <span>{client.spocEmail}</span>
                        </div>
                      )}
                      {(client.spocPhone || client.alternatePhone) && (
                        <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Phone className="h-3 w-3" />
                          <span>
                            {[client.spocPhone, client.alternatePhone]
                              .filter(Boolean)
                              .join(" / ")}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                  {client.description && (
                    <p className="text-[11px] text-muted-foreground whitespace-pre-wrap">
                      {client.description}
                    </p>
                  )}
                  {client.notes && (
                    <div className="text-[11px] border-t border-border/50 pt-1.5">
                      <span className="text-muted-foreground">Recruitment Notes: </span>
                      <span className="whitespace-pre-wrap">{client.notes}</span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-muted-foreground">Client information unavailable.</p>
              )}
            </Card>

            {/* Job Profile Card */}
            <Card className="p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-semibold flex items-center gap-1.5">
                  <Briefcase className="h-4 w-4 text-primary" />
                  Job Requirement / Profile
                </h4>
                {job?.status && (
                  <Badge variant="outline" className="text-[10px]">
                    {job.status}
                  </Badge>
                )}
              </div>
              {job ? (
                <div className="space-y-1.5">
                  <div className="font-medium">
                    {job.title || "Untitled Job"}{" "}
                    <span className="text-muted-foreground font-mono text-[11px]">
                      ({job.jobCode})
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                    <span>
                      Openings:{" "}
                      <strong className="text-foreground">
                        {job.openingsCount ?? "—"}
                      </strong>{" "}
                      ({job.remainingOpenings ?? 0} remaining)
                    </span>
                    {job.department && <span>Dept: {job.department}</span>}
                    {job.jobType && <span>Type: {job.jobType}</span>}
                    {job.employmentType && <span>Emp: {job.employmentType}</span>}
                    {job.workMode && <span>Mode: {job.workMode}</span>}
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                    {job.location && <span>Location: {job.location}</span>}
                    {job.preferredCandidateLocation && (
                      <span>Preferred Loc: {job.preferredCandidateLocation}</span>
                    )}
                    {(job.experienceMin !== null && job.experienceMin !== undefined) ||
                    (job.experienceMax !== null && job.experienceMax !== undefined) ? (
                      <span>
                        Experience: {job.experienceMin ?? 0}–{job.experienceMax ?? "+"} yrs
                      </span>
                    ) : null}
                    {(job.ctcMin !== null && job.ctcMin !== undefined) ||
                    (job.ctcMax !== null && job.ctcMax !== undefined) ? (
                      <span>
                        CTC: {job.ctcMin ?? "?"}–{job.ctcMax ?? "?"}{" "}
                        {job.currency || "INR"} ({job.salaryPeriod || "ANNUAL"})
                      </span>
                    ) : null}
                    {job.noticePeriodPreference && (
                      <span>Notice: {job.noticePeriodPreference}</span>
                    )}
                  </div>
                  {job.requiredQualification && (
                    <div className="text-[11px] text-muted-foreground">
                      Qualification:{" "}
                      <span className="text-foreground">
                        {job.requiredQualification}
                      </span>
                    </div>
                  )}
                  {(job.skills?.length ?? 0) > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {job.skills!.map((s) => (
                        <Badge key={s} variant="secondary" className="text-[10px]">
                          {s}
                        </Badge>
                      ))}
                    </div>
                  )}
                  {(job.preferredSkills?.length ?? 0) > 0 && (
                    <div className="text-[11px] text-muted-foreground">
                      Preferred Skills: {job.preferredSkills!.join(", ")}
                    </div>
                  )}
                  {(job.summary || job.description) && (
                    <div className="rounded border border-border/60 p-2 bg-muted/20 max-h-36 overflow-y-auto space-y-1 text-[11px]">
                      {job.summary && <p className="font-medium">{job.summary}</p>}
                      {job.description && (
                        <p className="whitespace-pre-wrap text-muted-foreground">
                          {job.description}
                        </p>
                      )}
                    </div>
                  )}
                  {(job.keyResponsibilities ||
                    job.interviewProcess ||
                    (job.interviewRounds?.length ?? 0) > 0 ||
                    job.workSchedule ||
                    job.benefits ||
                    job.otherRequirements ||
                    job.instructions) && (
                    <div className="space-y-1 text-[11px] text-muted-foreground border-t border-border/50 pt-1.5">
                      {job.keyResponsibilities && (
                        <div>
                          <strong className="text-foreground">Responsibilities:</strong>{" "}
                          <span className="whitespace-pre-wrap">{job.keyResponsibilities}</span>
                        </div>
                      )}
                      {(job.interviewProcess || (job.interviewRounds?.length ?? 0) > 0) && (
                        <div>
                          <strong className="text-foreground">Interview Process:</strong>{" "}
                          {job.interviewProcess || ""}
                          {(job.interviewRounds?.length ?? 0) > 0
                            ? `${job.interviewProcess ? " — " : ""}Rounds: ${job.interviewRounds!.join(" → ")}`
                            : ""}
                        </div>
                      )}
                      {job.workSchedule && (
                        <div>
                          <strong className="text-foreground">Work Schedule:</strong>{" "}
                          {job.workSchedule}
                        </div>
                      )}
                      {job.benefits && (
                        <div>
                          <strong className="text-foreground">Benefits:</strong>{" "}
                          {job.benefits}
                        </div>
                      )}
                      {job.otherRequirements && (
                        <div>
                          <strong className="text-foreground">Other Requirements:</strong>{" "}
                          {job.otherRequirements}
                        </div>
                      )}
                      {job.instructions && (
                        <div>
                          <strong className="text-foreground">Screening Instructions:</strong>{" "}
                          <span className="whitespace-pre-wrap">{job.instructions}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-muted-foreground">Job profile unavailable.</p>
              )}
            </Card>
          </div>

          {/* Documents: JD + Manager Task Attachments */}
          <Card className="p-3.5 space-y-3 text-xs">
            <h4 className="font-semibold flex items-center gap-1.5">
              <Paperclip className="h-4 w-4 text-primary" />
              Job Description &amp; Task Documents
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* JD Documents */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-muted-foreground">
                  Job Description Files ({job?.jdDocuments?.length ?? 0})
                </div>
                {(job?.jdDocuments?.length ?? 0) > 0 ? (
                  <div className="space-y-1.5">
                    {job!.jdDocuments!.map((doc) => (
                      <div
                        key={doc.versionNumber}
                        className="flex items-center justify-between gap-2 rounded border border-border px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <div className="font-medium truncate flex items-center gap-1.5">
                            <FileText className="h-3.5 w-3.5 text-primary shrink-0" />
                            <span className="truncate">{doc.originalFileName}</span>
                            {doc.isCurrent && (
                              <Badge variant="secondary" className="text-[9px]">
                                Current v{doc.versionNumber}
                              </Badge>
                            )}
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            {formatFileSize(doc.sizeBytes)} •{" "}
                            {new Date(doc.uploadedAt).toLocaleDateString()}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px] gap-1 shrink-0"
                          onClick={() => void handleDownloadJd(doc.versionNumber)}
                        >
                          <Download className="h-3 w-3" />
                          Download
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground italic">
                    No JD file uploaded for this job profile.
                  </p>
                )}
              </div>

              {/* Task Attachments */}
              <div className="space-y-2">
                <div className="text-[11px] font-medium text-muted-foreground">
                  Manager Task Attachments ({task.attachments?.length ?? 0})
                </div>
                {(task.attachments?.length ?? 0) > 0 ? (
                  <div className="space-y-1.5">
                    {task.attachments!.map((att) => (
                      <div
                        key={att.attachmentId}
                        className="flex items-center justify-between gap-2 rounded border border-border px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <div className="font-medium truncate">
                            {att.originalFileName}
                          </div>
                          {att.description && (
                            <div className="text-[11px] text-muted-foreground truncate">
                              {att.description}
                            </div>
                          )}
                          <div className="text-[10px] text-muted-foreground">
                            {formatFileSize(att.sizeBytes)} •{" "}
                            {att.uploadedByName || "Manager"} •{" "}
                            {new Date(att.uploadedAt).toLocaleDateString()}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px] gap-1"
                            onClick={() =>
                              void handleDownloadAttachment(att.attachmentId)
                            }
                          >
                            <Download className="h-3 w-3" />
                            Download
                          </Button>
                          {canManageAttachments && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-1.5 text-rose-400"
                              disabled={deletingAttachmentId === att.attachmentId}
                              onClick={() =>
                                void handleDeleteAttachment(att.attachmentId)
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground italic">
                    No task attachments uploaded.
                  </p>
                )}

                {canManageAttachments && (
                  <div className="rounded border border-dashed border-border p-2 space-y-1.5 bg-muted/10">
                    <div className="text-[11px] font-medium">
                      Add Optional Task Document (PDF, DOC, DOCX, PNG, JPEG)
                    </div>
                    <input
                      ref={attachmentInputRef}
                      type="file"
                      accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                      onChange={(e) =>
                        setAttachmentFile(e.target.files?.[0] ?? null)
                      }
                      className="block w-full text-[11px] text-muted-foreground"
                    />
                    {attachmentFile && (
                      <div className="flex items-center gap-1.5">
                        <Input
                          value={attachmentDescription}
                          onChange={(e) =>
                            setAttachmentDescription(e.target.value)
                          }
                          placeholder="Optional document description..."
                          className="h-7 text-xs flex-1"
                        />
                        <Button
                          size="sm"
                          className="h-7 text-xs gap-1"
                          disabled={uploadingAttachment}
                          onClick={() => void handleUploadAttachment()}
                        >
                          <Upload className="h-3 w-3" />
                          {uploadingAttachment ? "Uploading..." : "Upload"}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </Card>

          {/* Submitted Candidates List */}
          <Card className="p-3.5 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold flex items-center gap-1.5">
                <Users className="h-4 w-4 text-primary" />
                Submitted Candidates ({candidates.length})
              </h4>
              {canSubmitForTask && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1"
                  onClick={() => onAddCandidateForTask(task)}
                >
                  <UserPlus className="h-3 w-3" />
                  Submit Candidate
                </Button>
              )}
            </div>

            {candidates.length === 0 ? (
              <p className="text-muted-foreground py-4 text-center">
                No candidates submitted against this task yet.
              </p>
            ) : (
              <div className="space-y-2">
                {candidates.map((app) => {
                  const currentResume =
                    app.resumeVersions?.find((r) => r.isCurrent) ??
                    app.resumeVersions?.[app.resumeVersions.length - 1];
                  const isUploadingThis = uploadingResumeAppId === app.id;
                  const showVersions = expandedResumeAppId === app.id;

                  return (
                    <div
                      key={app.id}
                      className="rounded-lg border border-border p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/hr/recruitment/applications/${app.id}`}
                              className="font-semibold text-primary hover:underline flex items-center gap-1"
                            >
                              <span>
                                {app.candidate?.name ||
                                  app.candidate?.candidateCode ||
                                  "Candidate"}
                              </span>
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                            <Badge variant="secondary" className="text-[10px]">
                              {app.stage.replace(/_/g, " ")}
                            </Badge>
                            <Badge variant="outline" className="text-[10px]">
                              {app.applicationCode}
                            </Badge>
                          </div>
                          <div className="text-[11px] text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5">
                            <span>
                              Mobile: {app.candidate?.mobile || "—"}
                              {app.candidate?.alternateMobile
                                ? ` / ${app.candidate.alternateMobile}`
                                : ""}
                            </span>
                            {app.candidate?.email && (
                              <span>Email: {app.candidate.email}</span>
                            )}
                            {app.candidate?.location && (
                              <span>Location: {app.candidate.location}</span>
                            )}
                            {app.candidate?.currentCompany && (
                              <span>
                                Current: {app.candidate.currentCompany}
                                {app.candidate.currentDesignation
                                  ? ` (${app.candidate.currentDesignation})`
                                  : ""}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-right text-[11px] text-muted-foreground">
                          <div>
                            Submitted by:{" "}
                            <strong className="text-foreground">
                              {app.assignedExecutiveName ||
                                app.createdByName ||
                                "Executive"}
                            </strong>
                          </div>
                          <div>
                            {new Date(app.submittedAt).toLocaleString()}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                        {app.candidate?.totalExperience !== null &&
                          app.candidate?.totalExperience !== undefined && (
                            <span>Exp: {app.candidate.totalExperience} yrs</span>
                          )}
                        {(app.currentCtc !== null || app.expectedCtc !== null) && (
                          <span>
                            CTC: {app.currentCtc ?? "—"} → {app.expectedCtc ?? "—"} LPA
                          </span>
                        )}
                        {app.noticePeriodDays !== null &&
                          app.noticePeriodDays !== undefined && (
                            <span>Notice: {app.noticePeriodDays} days</span>
                          )}
                        {app.remarks && (
                          <span className="text-foreground">
                            Remarks: {app.remarks}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/50">
                        <div className="flex flex-wrap items-center gap-2">
                          {currentResume ? (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-[11px] gap-1"
                                onClick={() =>
                                  void handleDownloadCandidateResume(
                                    app.id,
                                    currentResume.versionNumber,
                                  )
                                }
                              >
                                <Download className="h-3 w-3" />
                                {currentResume.originalFileName} (v
                                {currentResume.versionNumber})
                              </Button>
                              {(app.resumeVersions?.length ?? 0) > 1 && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2 text-[11px]"
                                  onClick={() =>
                                    setExpandedResumeAppId(
                                      showVersions ? null : app.id,
                                    )
                                  }
                                >
                                  {showVersions
                                    ? "Hide History"
                                    : `Versions (${app.resumeVersions.length})`}
                                </Button>
                              )}
                            </>
                          ) : (
                            <span className="text-[11px] text-muted-foreground italic">
                              No resume uploaded yet
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {canUploadResume && (
                            <label className="inline-flex items-center gap-1 cursor-pointer rounded border border-border px-2 py-1 text-[11px] hover:bg-muted/40">
                              <Upload className="h-3 w-3" />
                              <span>
                                {isUploadingThis
                                  ? "Uploading..."
                                  : currentResume
                                    ? "Update Resume"
                                    : "Upload Resume"}
                              </span>
                              <input
                                type="file"
                                accept=".pdf,.doc,.docx"
                                disabled={isUploadingThis}
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = "";
                                  if (file) {
                                    void handleUploadCandidateResume(app, file);
                                  }
                                }}
                              />
                            </label>
                          )}
                          <Link
                            href={`/hr/recruitment/applications/${app.id}`}
                            className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] hover:bg-muted/40"
                          >
                            Open 360
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>

                      {showVersions && (app.resumeVersions?.length ?? 0) > 0 && (
                        <div className="rounded bg-muted/20 p-2 space-y-1 text-[11px]">
                          {[...app.resumeVersions]
                            .sort((a, b) => b.versionNumber - a.versionNumber)
                            .map((rv) => (
                              <div
                                key={rv.versionNumber}
                                className="flex items-center justify-between gap-2"
                              >
                                <span>
                                  v{rv.versionNumber}: {rv.originalFileName} (
                                  {formatFileSize(rv.sizeBytes)}) •{" "}
                                  {new Date(rv.uploadedAt).toLocaleString()}
                                </span>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-6 px-2 text-[10px]"
                                  onClick={() =>
                                    void handleDownloadCandidateResume(
                                      app.id,
                                      rv.versionNumber,
                                    )
                                  }
                                >
                                  Download
                                </Button>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}
    </Modal>
  );
}
