"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Briefcase,
  Clock,
  FileText,
  RefreshCw,
  Trash2,
  Upload,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  extractSubmissionCooldownFromError,
  formatMmSs,
} from "../callingHelpers";
import {
  createCandidateApplication,
  getCandidateSubmissionRateLimitStatus,
  listClientJobs,
  uploadApplicationResume,
} from "../recruitmentService";
import type {
  ApplicationDetailBundle,
  CandidateMaster,
  NoticePeriodType,
  RecruiterOption,
  RecruitmentClient,
  RecruitmentJob,
  RecruitmentTask,
  WorkModePreference,
} from "../types";

interface AddCandidateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clients: RecruitmentClient[];
  jobs?: RecruitmentJob[];
  tasks: RecruitmentTask[];
  candidatesMaster: CandidateMaster[];
  executives: RecruiterOption[];
  canAssignExecutive: boolean;
  canUploadResume?: boolean;
  prefilledTask?: RecruitmentTask | null;
  onCreated: (bundle: ApplicationDetailBundle) => void;
}

function formatJobProfileOption(job: RecruitmentJob): string {
  const title = job.title || job.jobCode;
  const openings =
    job.openingsCount !== null && job.openingsCount !== undefined
      ? `${job.openingsCount} open`
      : "Openings TBD";
  const exp =
    job.experienceMin !== null && job.experienceMin !== undefined
      ? `${job.experienceMin}-${job.experienceMax ?? "+"}y`
      : job.experienceMax !== null && job.experienceMax !== undefined
        ? `0-${job.experienceMax}y`
        : "Exp TBD";
  const salary =
    job.ctcMin !== null && job.ctcMin !== undefined
      ? `${job.currency ?? "INR"} ${job.ctcMin}-${job.ctcMax ?? "+"}`
      : job.ctcMax !== null && job.ctcMax !== undefined
        ? `${job.currency ?? "INR"} <=${job.ctcMax}`
        : "Salary TBD";
  const loc = job.location || job.workMode || "Location TBD";
  return `${title} (${job.jobCode}) • ${openings} • ${exp} • ${salary} • ${loc} • ${job.status}`;
}

export function AddCandidateModal({
  open,
  onOpenChange,
  clients,
  tasks,
  candidatesMaster,
  executives,
  canAssignExecutive,
  canUploadResume = true,
  prefilledTask = null,
  onCreated,
}: AddCandidateModalProps) {
  const [existingCandidateId, setExistingCandidateId] = React.useState("");
  const [clientId, setClientId] = React.useState("");
  const [jobId, setJobId] = React.useState("");
  const [taskId, setTaskId] = React.useState("");
  const [assignedExecutiveId, setAssignedExecutiveId] = React.useState("");
  const [name, setName] = React.useState("");
  const [mobile, setMobile] = React.useState("");
  const [alternateMobile, setAlternateMobile] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [location, setLocation] = React.useState("");
  const [preferredLocation, setPreferredLocation] = React.useState("");
  const [qualification, setQualification] = React.useState("");
  const [totalExperience, setTotalExperience] = React.useState("");
  const [relevantExperience, setRelevantExperience] = React.useState("");
  const [currentCompany, setCurrentCompany] = React.useState("");
  const [currentDesignation, setCurrentDesignation] = React.useState("");
  const [skillsText, setSkillsText] = React.useState("");
  const [currentCtc, setCurrentCtc] = React.useState("");
  const [expectedCtc, setExpectedCtc] = React.useState("");
  const [negotiable, setNegotiable] = React.useState(false);
  const [noticePeriodDays, setNoticePeriodDays] = React.useState("");
  const [noticePeriodType, setNoticePeriodType] =
    React.useState<NoticePeriodType>("DAYS");
  const [lastWorkingDate, setLastWorkingDate] = React.useState("");
  const [relocation, setRelocation] = React.useState(false);
  const [preferredWorkMode, setPreferredWorkMode] =
    React.useState<WorkModePreference>("HYBRID");
  const [reasonForJobChange, setReasonForJobChange] = React.useState("");
  const [remarks, setRemarks] = React.useState("");
  const [resumeFile, setResumeFile] = React.useState<File | null>(null);
  const resumeInputRef = React.useRef<HTMLInputElement | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [cooldownExpiresAtMs, setCooldownExpiresAtMs] = React.useState<number | null>(
    null,
  );
  const [cooldownSeconds, setCooldownSeconds] = React.useState<number>(0);
  const [revalidatingCooldown, setRevalidatingCooldown] = React.useState(false);

  const isTaskLocked = Boolean(prefilledTask);

  const submissionRateQuery = useQuery({
    queryKey: ["recruitment", "candidate-submission-rate-limit"],
    queryFn: getCandidateSubmissionRateLimitStatus,
    enabled: open,
    refetchInterval: open ? 15000 : false,
  });

  React.useEffect(() => {
    const status = submissionRateQuery.data;
    if (!status) return;
    if (status.blocked && status.retryAfterSeconds > 0) {
      const targetMs = status.cooldownExpiresAt
        ? new Date(status.cooldownExpiresAt).getTime()
        : Date.now() + status.retryAfterSeconds * 1000;
      setCooldownExpiresAtMs(targetMs);
      setCooldownSeconds(
        Math.max(1, Math.ceil((targetMs - Date.now()) / 1000)),
      );
      setRevalidatingCooldown(false);
    } else if (!status.blocked) {
      setCooldownExpiresAtMs(null);
      setCooldownSeconds(0);
      setRevalidatingCooldown(false);
    }
  }, [submissionRateQuery.data]);

  React.useEffect(() => {
    if (!cooldownExpiresAtMs) return;
    const tick = () => {
      const rem = Math.ceil((cooldownExpiresAtMs - Date.now()) / 1000);
      if (rem > 0) {
        setCooldownSeconds(rem);
      } else {
        setCooldownSeconds(0);
        setCooldownExpiresAtMs(null);
        setRevalidatingCooldown(true);
        void submissionRateQuery.refetch().finally(() => {
          setRevalidatingCooldown(false);
        });
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cooldownExpiresAtMs]);

  React.useEffect(() => {
    if (open && prefilledTask) {
      setClientId(prefilledTask.clientId);
      setJobId(prefilledTask.jobId);
      setTaskId(prefilledTask.id);
    } else if (!open) {
      setResumeFile(null);
      if (resumeInputRef.current) {
        resumeInputRef.current.value = "";
      }
    }
  }, [open, prefilledTask]);

  const clientJobsQuery = useQuery({
    queryKey: ["recruitment", "client-jobs", clientId, "eligible"],
    queryFn: () => listClientJobs(clientId, { eligibleOnly: "true", limit: 100 }),
    enabled: open && Boolean(clientId) && !isTaskLocked,
  });

  const availableClients = React.useMemo(() => {
    const map = new Map<
      string,
      { _id: string; name: string | null; clientCode: string; status?: string }
    >();
    for (const c of clients) {
      map.set(c._id, c);
    }
    for (const t of tasks) {
      if (t.client && !map.has(t.clientId)) {
        map.set(t.clientId, {
          _id: t.clientId,
          name: t.client.name ?? null,
          clientCode: t.client.clientCode ?? t.taskCode,
          status: t.client.status,
        });
      }
    }
    if (prefilledTask?.client && !map.has(prefilledTask.clientId)) {
      map.set(prefilledTask.clientId, {
        _id: prefilledTask.clientId,
        name: prefilledTask.client.name ?? null,
        clientCode: prefilledTask.client.clientCode ?? prefilledTask.taskCode,
        status: prefilledTask.client.status,
      });
    }
    return Array.from(map.values());
  }, [clients, tasks, prefilledTask]);

  const eligibleJobs = React.useMemo(() => {
    const fromQuery = clientId ? (clientJobsQuery.data?.data ?? []) : [];
    if (fromQuery.length > 0) return fromQuery;
    const jobMap = new Map<string, RecruitmentJob>();
    for (const t of tasks) {
      if ((!clientId || t.clientId === clientId) && t.job) {
        const jid = t.job.id || (t.job as { _id?: string })._id || t.jobId;
        if (!jobMap.has(jid)) {
          jobMap.set(jid, {
            ...(t.job as RecruitmentJob),
            _id: jid,
            id: jid,
            status: (t.job as RecruitmentJob).status ?? "OPEN",
          });
        }
      }
    }
    if (prefilledTask?.job && prefilledTask.clientId === clientId) {
      const pJid = prefilledTask.job.id || prefilledTask.jobId;
      if (!jobMap.has(pJid)) {
        jobMap.set(pJid, {
          ...(prefilledTask.job as RecruitmentJob),
          _id: pJid,
          id: pJid,
          status: (prefilledTask.job as RecruitmentJob).status ?? "OPEN",
        });
      }
    }
    return Array.from(jobMap.values());
  }, [clientId, clientJobsQuery.data, tasks, prefilledTask]);

  const selectedClient = availableClients.find((c) => c._id === clientId) ?? null;
  const selectedJob =
    eligibleJobs.find((j) => (j._id || j.id) === jobId) ?? null;

  const filteredTasks = tasks.filter(
    (t) => (!clientId || t.clientId === clientId) && (!jobId || t.jobId === jobId),
  );

  const handleSelectExisting = (candId: string) => {
    setExistingCandidateId(candId);
    const match = candidatesMaster.find((c) => c._id === candId);
    if (!match) return;
    setName(match.name ?? "");
    setMobile(match.mobile ?? "");
    setAlternateMobile(match.alternateMobile ?? "");
    setEmail(match.email ?? "");
    setLocation(match.location ?? "");
    setPreferredLocation(match.preferredLocation ?? "");
    setQualification(match.qualification ?? "");
    setTotalExperience(
      match.totalExperience !== null && match.totalExperience !== undefined
        ? String(match.totalExperience)
        : "",
    );
    setRelevantExperience(
      match.relevantExperience !== null && match.relevantExperience !== undefined
        ? String(match.relevantExperience)
        : "",
    );
    setCurrentCompany(match.currentCompany ?? "");
    setCurrentDesignation(match.currentDesignation ?? "");
    setSkillsText((match.skills ?? []).join(", "));
  };

  const resetForm = () => {
    setExistingCandidateId("");
    setClientId("");
    setJobId("");
    setTaskId("");
    setAssignedExecutiveId("");
    setName("");
    setMobile("");
    setAlternateMobile("");
    setEmail("");
    setLocation("");
    setPreferredLocation("");
    setQualification("");
    setTotalExperience("");
    setRelevantExperience("");
    setCurrentCompany("");
    setCurrentDesignation("");
    setSkillsText("");
    setCurrentCtc("");
    setExpectedCtc("");
    setNoticePeriodDays("");
    setLastWorkingDate("");
    setReasonForJobChange("");
    setRemarks("");
    setResumeFile(null);
    if (resumeInputRef.current) {
      resumeInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId || !jobId) {
      toast.error(
        "Please select a Client and an eligible Job Requirement to link this application.",
      );
      return;
    }

    setSubmitting(true);
    try {
      let bundle = await createCandidateApplication({
        existingCandidateId: existingCandidateId || undefined,
        clientId,
        jobId,
        taskId: taskId || undefined,
        assignedExecutiveId:
          canAssignExecutive && assignedExecutiveId ? assignedExecutiveId : undefined,
        name: name.trim() || null,
        mobile: mobile.trim() || null,
        alternateMobile: alternateMobile.trim() || null,
        email: email.trim() || null,
        location: location.trim() || null,
        preferredLocation: preferredLocation.trim() || null,
        qualification: qualification.trim() || null,
        totalExperience: totalExperience ? Number(totalExperience) : null,
        relevantExperience: relevantExperience ? Number(relevantExperience) : null,
        currentCompany: currentCompany.trim() || null,
        currentDesignation: currentDesignation.trim() || null,
        skills: skillsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        currentCtc: currentCtc ? Number(currentCtc) : null,
        expectedCtc: expectedCtc ? Number(expectedCtc) : null,
        negotiable,
        noticePeriodDays: noticePeriodDays ? Number(noticePeriodDays) : null,
        noticePeriodType,
        lastWorkingDate: lastWorkingDate
          ? new Date(lastWorkingDate).toISOString()
          : null,
        relocation,
        preferredWorkMode,
        reasonForJobChange: reasonForJobChange.trim() || null,
        remarks: remarks.trim() || null,
      });

      if (resumeFile && bundle.application?.id) {
        try {
          bundle = await uploadApplicationResume(bundle.application.id, resumeFile);
          toast.success(
            `Application ${bundle.application.applicationCode} created & resume "${resumeFile.name}" uploaded.`,
          );
        } catch (resumeErr) {
          toast.warning(
            `Application ${bundle.application.applicationCode} created, but resume upload failed: ${
              resumeErr instanceof Error ? resumeErr.message : "Upload error"
            }`,
          );
        }
      } else {
        toast.success(
          `Application ${bundle.application.applicationCode} created (${bundle.application.source.replace(/_/g, " ")}).`,
        );
      }

      resetForm();
      void submissionRateQuery.refetch();
      onCreated(bundle);
      onOpenChange(false);
    } catch (err) {
      const cd = extractSubmissionCooldownFromError(err);
      if (cd) {
        const expiresMs = cd.cooldownExpiresAt
          ? new Date(cd.cooldownExpiresAt).getTime()
          : Date.now() + cd.retryAfterSeconds * 1000;
        setCooldownExpiresAtMs(expiresMs);
        setCooldownSeconds(cd.retryAfterSeconds);
        void submissionRateQuery.refetch();
        toast.warning(
          `Candidate submission limit reached. Cooldown active (${formatMmSs(cd.retryAfterSeconds)}) — your form draft is preserved.`,
        );
      } else {
        toast.error(err instanceof Error ? err.message : "Failed to create candidate");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isCooldownBlocked = cooldownSeconds > 0 || revalidatingCooldown;

  return (
    <Modal
      isOpen={open}
      onClose={() => onOpenChange(false)}
      title="Add Candidate & Job Application"
      description="Select an authorized Client & Job Profile. All candidate details are optional and can be completed later."
      className="max-w-3xl"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 text-xs">
        {isCooldownBlocked && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <Clock className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
            <div className="space-y-0.5">
              <div className="font-semibold">
                {revalidatingCooldown
                  ? "Verifying submission cooldown with server..."
                  : `Candidate Submission Cooldown Active: ${formatMmSs(cooldownSeconds)}`}
              </div>
              <p className="opacity-90">
                Maximum {submissionRateQuery.data?.maxSubmissions ?? 3} submissions allowed
                in a rolling 5-minute window. Your entered candidate details are preserved.
              </p>
            </div>
          </div>
        )}
        {candidatesMaster.length > 0 && (
          <Select
            label="Reuse Existing Candidate Master"
            optional
            value={existingCandidateId}
            options={[
              { value: "", label: "Create new person or match by mobile/email" },
              ...candidatesMaster.map((c) => ({
                value: c._id,
                label: `${c.name || c.candidateCode} (${c.mobile || "No mobile"}) — ${c.candidateCode}`,
              })),
            ]}
            onChange={(e) => handleSelectExisting(e.target.value)}
          />
        )}

        {isTaskLocked && prefilledTask && (
          <div className="rounded-md border border-primary/40 bg-primary/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-semibold text-primary">
                Task Submission: {prefilledTask.taskCode}
              </span>
              {prefilledTask.title ? ` — ${prefilledTask.title}` : ""}
              <div className="text-[11px] text-muted-foreground">
                Client: {prefilledTask.client?.name || prefilledTask.clientId} • Job:{" "}
                {prefilledTask.job?.title || prefilledTask.jobId}
              </div>
            </div>
            <Badge variant="outline">{prefilledTask.status.replace(/_/g, " ")}</Badge>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Select
            label="Client"
            disabled={isTaskLocked}
            value={clientId}
            options={[
              {
                value: "",
                label:
                  availableClients.length === 0
                    ? "No clients available"
                    : "Select Client",
              },
              ...availableClients.map((c) => ({
                value: c._id,
                label: `${c.name || c.clientCode} (${c.clientCode})${
                  c.status && c.status !== "ACTIVE" ? ` [${c.status}]` : ""
                }`,
              })),
            ]}
            onChange={(e) => {
              setClientId(e.target.value);
              setJobId("");
              setTaskId("");
            }}
          />
          <Select
            label="Job Requirement"
            disabled={isTaskLocked || !clientId || clientJobsQuery.isLoading}
            value={jobId}
            options={[
              {
                value: "",
                label: !clientId
                  ? "Select Client first"
                  : clientJobsQuery.isLoading
                    ? "Loading job profiles..."
                    : eligibleJobs.length === 0
                      ? "No eligible profiles"
                      : "Select Job Profile",
              },
              ...eligibleJobs.map((j) => ({
                value: j._id,
                label: formatJobProfileOption(j),
              })),
            ]}
            onChange={(e) => {
              setJobId(e.target.value);
              setTaskId("");
            }}
          />
          <Select
            label="Recruitment Task"
            optional
            disabled={isTaskLocked}
            value={taskId}
            options={[
              { value: "", label: "Select Task (optional)" },
              ...filteredTasks.map((t) => ({
                value: t.id,
                label: `${t.taskCode}${t.title ? ` • ${t.title}` : ""} (Target ${t.candidateTarget})`,
              })),
            ]}
            onChange={(e) => setTaskId(e.target.value)}
          />
          {canAssignExecutive && (
            <Select
              label="Assigned Executive"
              optional
              value={assignedExecutiveId}
              options={[
                { value: "", label: "Default / Unassigned" },
                ...executives.map((exec) => ({ value: exec.id, label: exec.name })),
              ]}
              onChange={(e) => setAssignedExecutiveId(e.target.value)}
            />
          )}
        </div>

        {clientId && clientJobsQuery.isError && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive">
            <span className="flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {clientJobsQuery.error instanceof Error
                ? clientJobsQuery.error.message
                : "Failed to fetch job profiles for selected client."}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 text-[11px] gap-1"
              onClick={() => void clientJobsQuery.refetch()}
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </Button>
          </div>
        )}

        {clients.length === 0 && (
          <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-amber-300">
            No recruitment clients exist yet. Create and activate a Client and Job
            Requirement in <strong>Clients &amp; Jobs</strong> first.
          </div>
        )}

        {clientId &&
          !clientJobsQuery.isLoading &&
          !clientJobsQuery.isError &&
          eligibleJobs.length === 0 && (
            <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-amber-300">
              {selectedClient && selectedClient.status !== "ACTIVE"
                ? `Selected client is currently ${selectedClient.status}. Activate this client in Clients & Jobs before linking candidates.`
                : "No eligible Active/Open job requirements are currently available for this client. Create or publish an Active Job Profile first."}
            </div>
          )}

        {selectedJob && (
          <div className="rounded-md border border-primary/25 bg-primary/5 px-3 py-2 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold flex items-center gap-1.5 text-foreground">
                <Briefcase className="h-3.5 w-3.5 text-primary" />
                {selectedJob.title || selectedJob.jobCode} ({selectedJob.jobCode})
              </span>
              <Badge variant="outline" className="text-[10px]">
                {selectedJob.status}
              </Badge>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-muted-foreground">
              <span>
                Openings:{" "}
                <strong className="text-foreground">
                  {selectedJob.openingsCount ?? "—"}
                </strong>
              </span>
              <span>
                Exp:{" "}
                <strong className="text-foreground">
                  {selectedJob.experienceMin ?? 0}-{selectedJob.experienceMax ?? "+"} yrs
                </strong>
              </span>
              <span>
                Salary:{" "}
                <strong className="text-foreground">
                  {selectedJob.ctcMin !== null && selectedJob.ctcMin !== undefined
                    ? `${selectedJob.currency ?? "INR"} ${selectedJob.ctcMin}-${selectedJob.ctcMax ?? "+"}`
                    : "Not specified"}
                </strong>
              </span>
              <span>
                Location:{" "}
                <strong className="text-foreground">
                  {selectedJob.location || selectedJob.workMode || "—"}
                </strong>
              </span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-border/60">
          <Input
            label="Candidate Name"
            optional
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name (optional)"
          />
          <Input
            label="Mobile"
            optional
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            placeholder="+91... (optional)"
          />
          <Input
            label="Alternate Mobile"
            optional
            value={alternateMobile}
            onChange={(e) => setAlternateMobile(e.target.value)}
          />
          <Input
            label="Email"
            optional
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Input
            label="Current Location"
            optional
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
          <Input
            label="Preferred Location"
            optional
            value={preferredLocation}
            onChange={(e) => setPreferredLocation(e.target.value)}
          />
          <Input
            label="Qualification"
            optional
            value={qualification}
            onChange={(e) => setQualification(e.target.value)}
          />
          <Input
            label="Total Exp (yrs)"
            optional
            type="number"
            step="0.5"
            min="0"
            value={totalExperience}
            onChange={(e) => setTotalExperience(e.target.value)}
          />
          <Input
            label="Relevant Exp (yrs)"
            optional
            type="number"
            step="0.5"
            min="0"
            value={relevantExperience}
            onChange={(e) => setRelevantExperience(e.target.value)}
          />
          <Input
            label="Current Company"
            optional
            value={currentCompany}
            onChange={(e) => setCurrentCompany(e.target.value)}
          />
          <Input
            label="Current Designation"
            optional
            value={currentDesignation}
            onChange={(e) => setCurrentDesignation(e.target.value)}
          />
          <Input
            label="Skills (comma separated)"
            optional
            value={skillsText}
            onChange={(e) => setSkillsText(e.target.value)}
            placeholder="Java, Spring Boot, SQL"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-border/60">
          <Input
            label="Current CTC (LPA)"
            optional
            type="number"
            step="0.1"
            min="0"
            value={currentCtc}
            onChange={(e) => setCurrentCtc(e.target.value)}
          />
          <Input
            label="Expected CTC (LPA)"
            optional
            type="number"
            step="0.1"
            min="0"
            value={expectedCtc}
            onChange={(e) => setExpectedCtc(e.target.value)}
          />
          <Input
            label="Notice Period (Days)"
            optional
            type="number"
            min="0"
            value={noticePeriodDays}
            onChange={(e) => setNoticePeriodDays(e.target.value)}
          />
          <Select
            label="Notice Period Type"
            value={noticePeriodType}
            options={[
              { value: "IMMEDIATE", label: "Immediate" },
              { value: "DAYS", label: "Days" },
              { value: "MONTHS", label: "Months" },
              { value: "SERVING", label: "Currently Serving" },
            ]}
            onChange={(e) => setNoticePeriodType(e.target.value as NoticePeriodType)}
          />
          <Input
            label="Last Working Date"
            optional
            type="date"
            value={lastWorkingDate}
            onChange={(e) => setLastWorkingDate(e.target.value)}
          />
          <Select
            label="Preferred Work Mode"
            value={preferredWorkMode}
            options={[
              { value: "ONSITE", label: "Onsite" },
              { value: "HYBRID", label: "Hybrid" },
              { value: "REMOTE", label: "Remote" },
            ]}
            onChange={(e) => setPreferredWorkMode(e.target.value as WorkModePreference)}
          />
        </div>

        <div className="flex flex-wrap gap-6 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={negotiable}
              onChange={(e) => setNegotiable(e.target.checked)}
            />
            Expected CTC Negotiable
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={relocation}
              onChange={(e) => setRelocation(e.target.checked)}
            />
            Open to Relocation
          </label>
        </div>

        <Textarea
          label="Reason for Job Change"
          optional
          rows={2}
          value={reasonForJobChange}
          onChange={(e) => setReasonForJobChange(e.target.value)}
        />

        <Textarea
          label="Candidate Remarks / Sourcing Notes"
          optional
          rows={2}
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          placeholder="Initial screening remarks, availability notes, or manager context..."
        />

        {canUploadResume && (
          <div className="rounded-md border border-dashed border-border p-3 space-y-2 bg-muted/10">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium flex items-center gap-1.5">
                <Upload className="h-3.5 w-3.5 text-primary" />
                Candidate Resume (PDF, DOC, DOCX — Optional, Max 10 MB)
              </span>
              {resumeFile && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-[11px] text-rose-400 gap-1"
                  onClick={() => {
                    setResumeFile(null);
                    if (resumeInputRef.current) resumeInputRef.current.value = "";
                  }}
                >
                  <Trash2 className="h-3 w-3" />
                  Remove
                </Button>
              )}
            </div>
            <input
              ref={resumeInputRef}
              type="file"
              accept=".pdf,.doc,.docx"
              onChange={(e) => setResumeFile(e.target.files?.[0] ?? null)}
              className="block w-full text-[11px] text-muted-foreground"
            />
            {resumeFile && (
              <div className="flex items-center gap-2 text-[11px] text-emerald-400">
                <FileText className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate font-medium">{resumeFile.name}</span>
                <span className="text-muted-foreground shrink-0">
                  ({Math.max(1, Math.round(resumeFile.size / 1024))} KB) — Ready to upload
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={submitting || isCooldownBlocked}
            className="gap-1.5"
          >
            <UserPlus className="h-3.5 w-3.5" />
            {revalidatingCooldown
              ? "Verifying Cooldown..."
              : cooldownSeconds > 0
                ? `Cooldown (${formatMmSs(cooldownSeconds)})`
                : submitting
                  ? "Saving..."
                  : "Create Candidate Application"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
