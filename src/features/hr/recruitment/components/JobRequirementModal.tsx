"use client";

import * as React from "react";
import { Briefcase, Download, FileText, History, Upload } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  createRecruitmentJob,
  getJobJdSignedDownloadUrl,
  updateRecruitmentJob,
  uploadJobJdDocument,
} from "../recruitmentService";
import type {
  RecruitmentClient,
  RecruitmentJob,
  RecruitmentJobStatus,
  RecruitmentPriority,
  WorkModePreference,
} from "../types";

type JobModalSection = "basic" | "requirements" | "jd" | "timeline";

interface JobRequirementModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingJob: RecruitmentJob | null;
  defaultClientId?: string;
  clients: RecruitmentClient[];
  onSaved: (job: RecruitmentJob) => void;
}

export function JobRequirementModal({
  open,
  onOpenChange,
  editingJob,
  defaultClientId,
  clients,
  onSaved,
}: JobRequirementModalProps) {
  const [section, setSection] = React.useState<JobModalSection>("basic");
  const [clientId, setClientId] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [department, setDepartment] = React.useState("");
  const [jobType, setJobType] = React.useState("");
  const [employmentType, setEmploymentType] = React.useState("");
  const [workMode, setWorkMode] = React.useState<string>("");
  const [location, setLocation] = React.useState("");
  const [summary, setSummary] = React.useState("");
  const [description, setDescription] = React.useState("");

  // Hiring requirements
  const [openingsCount, setOpeningsCount] = React.useState("");
  const [openingsChangeReason, setOpeningsChangeReason] = React.useState("");
  const [experienceMin, setExperienceMin] = React.useState("");
  const [experienceMax, setExperienceMax] = React.useState("");
  const [ctcMin, setCtcMin] = React.useState("");
  const [ctcMax, setCtcMax] = React.useState("");
  const [currency, setCurrency] = React.useState("INR");
  const [salaryPeriod, setSalaryPeriod] = React.useState("ANNUAL");
  const [requiredQualification, setRequiredQualification] = React.useState("");
  const [skillsText, setSkillsText] = React.useState("");
  const [preferredSkillsText, setPreferredSkillsText] = React.useState("");
  const [noticePeriodPreference, setNoticePeriodPreference] = React.useState("");
  const [preferredCandidateLocation, setPreferredCandidateLocation] =
    React.useState("");
  const [otherRequirements, setOtherRequirements] = React.useState("");

  // JD details
  const [keyResponsibilities, setKeyResponsibilities] = React.useState("");
  const [technicalSkillsDetails, setTechnicalSkillsDetails] = React.useState("");
  const [requiredExperienceDetails, setRequiredExperienceDetails] =
    React.useState("");
  const [interviewProcess, setInterviewProcess] = React.useState("");
  const [interviewRoundsText, setInterviewRoundsText] = React.useState("");
  const [workSchedule, setWorkSchedule] = React.useState("");
  const [benefits, setBenefits] = React.useState("");
  const [instructions, setInstructions] = React.useState("");
  const [questionPrompt, setQuestionPrompt] = React.useState("");

  // Timeline
  const [hiringStartDate, setHiringStartDate] = React.useState("");
  const [expectedCompletionDate, setExpectedCompletionDate] = React.useState("");
  const [priority, setPriority] = React.useState<RecruitmentPriority>("MEDIUM");
  const [status, setStatus] = React.useState<RecruitmentJobStatus>("DRAFT");

  const [pendingJdFile, setPendingJdFile] = React.useState<File | null>(null);
  const [currentJob, setCurrentJob] = React.useState<RecruitmentJob | null>(
    editingJob,
  );
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setSection("basic");
    setPendingJdFile(null);
    setOpeningsChangeReason("");
    setCurrentJob(editingJob);

    if (editingJob) {
      setClientId(editingJob.clientId);
      setTitle(editingJob.title ?? "");
      setDepartment(editingJob.department ?? "");
      setJobType(editingJob.jobType ?? "");
      setEmploymentType(editingJob.employmentType ?? "");
      setWorkMode(editingJob.workMode ?? "");
      setLocation(editingJob.location ?? "");
      setSummary(editingJob.summary ?? "");
      setDescription(editingJob.description ?? "");
      setOpeningsCount(
        editingJob.openingsCount !== null && editingJob.openingsCount !== undefined
          ? String(editingJob.openingsCount)
          : "",
      );
      setExperienceMin(
        editingJob.experienceMin !== null && editingJob.experienceMin !== undefined
          ? String(editingJob.experienceMin)
          : "",
      );
      setExperienceMax(
        editingJob.experienceMax !== null && editingJob.experienceMax !== undefined
          ? String(editingJob.experienceMax)
          : "",
      );
      setCtcMin(
        editingJob.ctcMin !== null && editingJob.ctcMin !== undefined
          ? String(editingJob.ctcMin)
          : "",
      );
      setCtcMax(
        editingJob.ctcMax !== null && editingJob.ctcMax !== undefined
          ? String(editingJob.ctcMax)
          : "",
      );
      setCurrency(editingJob.currency || "INR");
      setSalaryPeriod(editingJob.salaryPeriod || "ANNUAL");
      setRequiredQualification(editingJob.requiredQualification ?? "");
      setSkillsText((editingJob.skills ?? []).join(", "));
      setPreferredSkillsText((editingJob.preferredSkills ?? []).join(", "));
      setNoticePeriodPreference(editingJob.noticePeriodPreference ?? "");
      setPreferredCandidateLocation(
        editingJob.preferredCandidateLocation ?? "",
      );
      setOtherRequirements(editingJob.otherRequirements ?? "");
      setKeyResponsibilities(editingJob.keyResponsibilities ?? "");
      setTechnicalSkillsDetails(editingJob.technicalSkillsDetails ?? "");
      setRequiredExperienceDetails(editingJob.requiredExperienceDetails ?? "");
      setInterviewProcess(editingJob.interviewProcess ?? "");
      setInterviewRoundsText((editingJob.interviewRounds ?? []).join(", "));
      setWorkSchedule(editingJob.workSchedule ?? "");
      setBenefits(editingJob.benefits ?? "");
      setInstructions(editingJob.instructions ?? "");
      setQuestionPrompt(editingJob.screeningQuestions?.[0]?.prompt ?? "");
      setHiringStartDate(
        editingJob.hiringStartDate
          ? new Date(editingJob.hiringStartDate).toISOString().slice(0, 10)
          : "",
      );
      setExpectedCompletionDate(
        editingJob.expectedCompletionDate
          ? new Date(editingJob.expectedCompletionDate)
              .toISOString()
              .slice(0, 10)
          : "",
      );
      setPriority(editingJob.priority);
      setStatus(editingJob.status);
    } else {
      setClientId(defaultClientId || "");
      setTitle("");
      setDepartment("");
      setJobType("");
      setEmploymentType("");
      setWorkMode("");
      setLocation("");
      setSummary("");
      setDescription("");
      setOpeningsCount("");
      setExperienceMin("");
      setExperienceMax("");
      setCtcMin("");
      setCtcMax("");
      setCurrency("INR");
      setSalaryPeriod("ANNUAL");
      setRequiredQualification("");
      setSkillsText("");
      setPreferredSkillsText("");
      setNoticePeriodPreference("");
      setPreferredCandidateLocation("");
      setOtherRequirements("");
      setKeyResponsibilities("");
      setTechnicalSkillsDetails("");
      setRequiredExperienceDetails("");
      setInterviewProcess("");
      setInterviewRoundsText("");
      setWorkSchedule("");
      setBenefits("");
      setInstructions("");
      setQuestionPrompt("");
      setHiringStartDate("");
      setExpectedCompletionDate("");
      setPriority("MEDIUM");
      setStatus("DRAFT");
    }
  }, [open, editingJob, defaultClientId]);

  const handleSave = async (targetStatus?: RecruitmentJobStatus) => {
    const existingTarget = editingJob ?? currentJob;
    if (!existingTarget && !clientId) {
      toast.error("Please link this job requirement to an existing Client.");
      return;
    }
    const trimmedOpenings = openingsCount.trim();
    let parsedOpenings: number | null = null;
    if (trimmedOpenings !== "") {
      const n = Number(trimmedOpenings);
      if (!Number.isInteger(n) || n < 0 || n > 10000) {
        toast.error("Number of Openings must be a whole number between 0 and 10000.");
        return;
      }
      parsedOpenings = n;
    }
    setSubmitting(true);
    try {
      const resolvedStatus = targetStatus ?? status;
      const commonPayload = {
        title: title.trim() || null,
        department: department.trim() || null,
        jobType: jobType.trim() || null,
        employmentType: employmentType.trim() || null,
        workMode: (workMode || null) as WorkModePreference | null,
        location: location.trim() || null,
        summary: summary.trim() || null,
        description: description.trim() || null,
        openingsCount: parsedOpenings,
        experienceMin: experienceMin ? Number(experienceMin) : null,
        experienceMax: experienceMax ? Number(experienceMax) : null,
        ctcMin: ctcMin ? Number(ctcMin) : null,
        ctcMax: ctcMax ? Number(ctcMax) : null,
        currency: currency.trim() || "INR",
        salaryPeriod: salaryPeriod.trim() || null,
        requiredQualification: requiredQualification.trim() || null,
        skills: skillsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        preferredSkills: preferredSkillsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        noticePeriodPreference: noticePeriodPreference.trim() || null,
        preferredCandidateLocation: preferredCandidateLocation.trim() || null,
        otherRequirements: otherRequirements.trim() || null,
        keyResponsibilities: keyResponsibilities.trim() || null,
        technicalSkillsDetails: technicalSkillsDetails.trim() || null,
        requiredExperienceDetails: requiredExperienceDetails.trim() || null,
        interviewProcess: interviewProcess.trim() || null,
        interviewRounds: interviewRoundsText
          .split(",")
          .map((r) => r.trim())
          .filter(Boolean),
        workSchedule: workSchedule.trim() || null,
        benefits: benefits.trim() || null,
        instructions: instructions.trim() || null,
        hiringStartDate: hiringStartDate
          ? new Date(hiringStartDate).toISOString()
          : null,
        expectedCompletionDate: expectedCompletionDate
          ? new Date(expectedCompletionDate).toISOString()
          : null,
        priority,
        status: resolvedStatus,
        screeningQuestions: questionPrompt.trim()
          ? [{ questionId: "q1", prompt: questionPrompt.trim(), required: false }]
          : [],
      };

      let saved = existingTarget
        ? await updateRecruitmentJob(existingTarget._id, {
            ...commonPayload,
            openingsChangeReason: openingsChangeReason.trim() || null,
          })
        : await createRecruitmentJob({
            clientId,
            ...commonPayload,
          });

      setCurrentJob(saved);
      onSaved(saved);

      if (pendingJdFile) {
        try {
          saved = await uploadJobJdDocument(saved.id || saved._id, pendingJdFile);
          setCurrentJob(saved);
          setPendingJdFile(null);
          onSaved(saved);
        } catch (uploadErr) {
          toast.error(
            `Job ${saved.jobCode} was saved, but JD upload failed: ${
              uploadErr instanceof Error ? uploadErr.message : "Upload failed"
            }. Retry uploading the JD or click Save again without creating a duplicate.`,
          );
          return;
        }
      }

      toast.success(
        existingTarget
          ? "Job requirement updated."
          : `Job profile ${saved.jobCode} saved (${saved.status}).`,
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save job requirement",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleJdUploadImmediate = async (file: File | null) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error("JD file exceeds the 10 MB size limit.");
      return;
    }
    const lowerName = file.name.toLowerCase();
    if (
      !lowerName.endsWith(".pdf") &&
      !lowerName.endsWith(".doc") &&
      !lowerName.endsWith(".docx")
    ) {
      toast.error("Only PDF, DOC, or DOCX JD files are allowed.");
      return;
    }
    if (!currentJob) {
      setPendingJdFile(file);
      toast.info(`Selected JD "${file.name}". It will upload when saving the requirement.`);
      return;
    }
    setSubmitting(true);
    try {
      const updated = await uploadJobJdDocument(
        currentJob.id || currentJob._id,
        file,
      );
      setCurrentJob(updated);
      setPendingJdFile(null);
      onSaved(updated);
      toast.success(`Uploaded JD "${file.name}" to private S3 vault.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "JD upload failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleJdDownload = async (version?: number) => {
    if (!currentJob) return;
    try {
      const res = await getJobJdSignedDownloadUrl(
        currentJob.id || currentJob._id,
        version,
      );
      window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "JD download failed");
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={() => onOpenChange(false)}
      title={
        currentJob
          ? `Edit Job Profile (${currentJob.jobCode})`
          : "Add Job Requirement / Profile"
      }
      description="One Client supports multiple independent profiles. All business fields are optional and incomplete requirements can be saved as Draft."
      className="max-w-4xl"
    >
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
          {(
            [
              { id: "basic", label: "1. Job Details & JD File" },
              { id: "requirements", label: "2. Hiring Requirements" },
              { id: "jd", label: "3. JD & Interview Process" },
              { id: "timeline", label: "4. Timeline, Status & History" },
            ] as const
          ).map((t) => (
            <Button
              key={t.id}
              type="button"
              size="sm"
              variant={section === t.id ? "default" : "ghost"}
              onClick={() => setSection(t.id)}
              className="text-xs"
            >
              {t.label}
            </Button>
          ))}
        </div>

        {section === "basic" && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <Select
                label="Client"
                value={clientId}
                disabled={Boolean(editingJob)}
                options={[
                  {
                    value: "",
                    label:
                      clients.length === 0
                        ? "No clients created yet — add a Client first"
                        : "Select Client",
                  },
                  ...clients.map((c) => ({
                    value: c._id,
                    label: `${c.name || c.clientCode} (${c.clientCode})${
                      c.status !== "ACTIVE" ? ` [${c.status}]` : ""
                    }`,
                  })),
                ]}
                onChange={(e) => setClientId(e.target.value)}
              />
              <Input
                label="Job Title / Profile"
                optional
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Java Developer"
              />
              <Input
                label="Department"
                optional
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Engineering, Product, Sales"
              />
              <Select
                label="Job Type"
                optional
                value={jobType}
                options={[
                  { value: "", label: "Unspecified" },
                  { value: "FULL_TIME", label: "Full-Time" },
                  { value: "PART_TIME", label: "Part-Time" },
                  { value: "CONTRACT", label: "Contract" },
                  { value: "INTERNSHIP", label: "Internship" },
                ]}
                onChange={(e) => setJobType(e.target.value)}
              />
              <Select
                label="Employment Type"
                optional
                value={employmentType}
                options={[
                  { value: "", label: "Unspecified" },
                  { value: "PERMANENT", label: "Permanent" },
                  { value: "C2H", label: "Contract-to-Hire" },
                  { value: "FIXED_TERM", label: "Fixed Term" },
                ]}
                onChange={(e) => setEmploymentType(e.target.value)}
              />
              <Select
                label="Work Mode"
                optional
                value={workMode}
                options={[
                  { value: "", label: "Unspecified" },
                  { value: "ONSITE", label: "Office / Onsite" },
                  { value: "HYBRID", label: "Hybrid" },
                  { value: "REMOTE", label: "Remote" },
                ]}
                onChange={(e) => setWorkMode(e.target.value)}
              />
              <Input
                label="Job Location"
                optional
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Noida, Bengaluru, Remote"
              />
              <Input
                label="Number of Openings"
                optional
                type="number"
                step={1}
                min={0}
                max={10000}
                value={openingsCount}
                onChange={(e) => setOpeningsCount(e.target.value)}
                placeholder="e.g., 5"
              />
              {editingJob && (
                <Input
                  label="Opening Change Reason"
                  optional
                  value={openingsChangeReason}
                  onChange={(e) => setOpeningsChangeReason(e.target.value)}
                  placeholder="Reason if updating openings"
                />
              )}
            </div>

            <Textarea
              label="Job Summary"
              optional
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
            <Textarea
              label="Job Description"
              optional
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />

            {/* Private S3 JD Document Upload */}
            <div className="rounded-lg border border-border p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-primary" />
                  JD Document Vault (PDF / DOC / DOCX, Private S3)
                </span>
                <label className="cursor-pointer">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 hover:bg-muted">
                    <Upload className="h-3 w-3" />
                    {currentJob ? "Upload / Replace JD" : "Attach JD"}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    disabled={submitting}
                    className="hidden"
                    onChange={(e) => {
                      const picked = e.target.files?.[0] ?? null;
                      e.target.value = "";
                      void handleJdUploadImmediate(picked);
                    }}
                  />
                </label>
              </div>

              {pendingJdFile && (
                <div className="flex items-center justify-between gap-2 text-emerald-600">
                  <span>
                    Attached pending upload: {pendingJdFile.name} (
                    {Math.max(1, Math.round(pendingJdFile.size / 1024))} KB)
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-[11px] text-rose-500"
                    onClick={() => setPendingJdFile(null)}
                  >
                    Remove
                  </Button>
                </div>
              )}

              {(currentJob?.jdDocuments?.length ?? 0) > 0 && (
                <div className="space-y-1">
                  {currentJob!.jdDocuments!.map((doc) => (
                    <div
                      key={doc.versionNumber}
                      className="flex items-center justify-between rounded border border-border/60 p-1.5"
                    >
                      <span>
                        v{doc.versionNumber}: {doc.originalFileName} (
                        {Math.round(doc.sizeBytes / 1024)} KB)
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleJdDownload(doc.versionNumber)}
                      >
                        <Download className="h-3 w-3 mr-1" />
                        Download
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {section === "requirements" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <Input
              label="Total Openings"
              optional
              type="number"
              min={0}
              value={openingsCount}
              onChange={(e) => setOpeningsCount(e.target.value)}
            />
            {editingJob && (
              <Input
                label="Opening Change Reason"
                optional
                value={openingsChangeReason}
                onChange={(e) => setOpeningsChangeReason(e.target.value)}
                placeholder="Reason if increasing/decreasing openings"
              />
            )}
            <Input
              label="Minimum Experience (yrs)"
              optional
              type="number"
              step="0.5"
              min={0}
              value={experienceMin}
              onChange={(e) => setExperienceMin(e.target.value)}
            />
            <Input
              label="Maximum Experience (yrs)"
              optional
              type="number"
              step="0.5"
              min={0}
              value={experienceMax}
              onChange={(e) => setExperienceMax(e.target.value)}
            />
            <Input
              label="Minimum Salary"
              optional
              type="number"
              min={0}
              value={ctcMin}
              onChange={(e) => setCtcMin(e.target.value)}
            />
            <Input
              label="Maximum Salary"
              optional
              type="number"
              min={0}
              value={ctcMax}
              onChange={(e) => setCtcMax(e.target.value)}
            />
            <Input
              label="Currency"
              optional
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            />
            <Select
              label="Salary Period"
              optional
              value={salaryPeriod}
              options={[
                { value: "ANNUAL", label: "Annual (LPA)" },
                { value: "MONTHLY", label: "Monthly" },
                { value: "HOURLY", label: "Hourly" },
              ]}
              onChange={(e) => setSalaryPeriod(e.target.value)}
            />
            <Input
              label="Required Qualification"
              optional
              value={requiredQualification}
              onChange={(e) => setRequiredQualification(e.target.value)}
            />
            <Input
              label="Required Skills (comma separated)"
              optional
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder="Java, Spring Boot, Microservices, SQL"
            />
            <Input
              label="Preferred Skills (comma separated)"
              optional
              value={preferredSkillsText}
              onChange={(e) => setPreferredSkillsText(e.target.value)}
              placeholder="Docker, Kubernetes"
            />
            <Input
              label="Notice Period Preference"
              optional
              value={noticePeriodPreference}
              onChange={(e) => setNoticePeriodPreference(e.target.value)}
              placeholder="Immediate / 30 days max"
            />
            <Input
              label="Preferred Candidate Location"
              optional
              value={preferredCandidateLocation}
              onChange={(e) => setPreferredCandidateLocation(e.target.value)}
            />
            <div className="sm:col-span-2 lg:col-span-3">
              <Textarea
                label="Other Relevant Requirements"
                optional
                rows={2}
                value={otherRequirements}
                onChange={(e) => setOtherRequirements(e.target.value)}
              />
            </div>
          </div>
        )}

        {section === "jd" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Textarea
              label="Key Responsibilities"
              optional
              rows={3}
              value={keyResponsibilities}
              onChange={(e) => setKeyResponsibilities(e.target.value)}
            />
            <Textarea
              label="Technical Skills Details"
              optional
              rows={3}
              value={technicalSkillsDetails}
              onChange={(e) => setTechnicalSkillsDetails(e.target.value)}
            />
            <Textarea
              label="Required Experience Details"
              optional
              rows={2}
              value={requiredExperienceDetails}
              onChange={(e) => setRequiredExperienceDetails(e.target.value)}
            />
            <Textarea
              label="Interview Process"
              optional
              rows={2}
              value={interviewProcess}
              onChange={(e) => setInterviewProcess(e.target.value)}
            />
            <Input
              label="Interview Rounds (comma separated)"
              optional
              value={interviewRoundsText}
              onChange={(e) => setInterviewRoundsText(e.target.value)}
              placeholder="HR Screening, L1 Technical, Client Final"
            />
            <Input
              label="Work Schedule"
              optional
              value={workSchedule}
              onChange={(e) => setWorkSchedule(e.target.value)}
              placeholder="Mon–Fri, 9:30 AM – 6:30 PM"
            />
            <Input
              label="Benefits"
              optional
              value={benefits}
              onChange={(e) => setBenefits(e.target.value)}
            />
            <Input
              label="Additional Screening Question"
              optional
              value={questionPrompt}
              onChange={(e) => setQuestionPrompt(e.target.value)}
            />
            <div className="sm:col-span-2">
              <Textarea
                label="Internal Instructions for Recruiters"
                optional
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
              />
            </div>
          </div>
        )}

        {section === "timeline" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Input
                label="Hiring Start Date"
                optional
                type="date"
                value={hiringStartDate}
                onChange={(e) => setHiringStartDate(e.target.value)}
              />
              <Input
                label="Expected Completion Date"
                optional
                type="date"
                value={expectedCompletionDate}
                onChange={(e) => setExpectedCompletionDate(e.target.value)}
              />
              <Select
                label="Priority"
                optional
                value={priority}
                options={[
                  { value: "LOW", label: "Low" },
                  { value: "MEDIUM", label: "Medium" },
                  { value: "HIGH", label: "High" },
                  { value: "URGENT", label: "Urgent" },
                ]}
                onChange={(e) => setPriority(e.target.value as RecruitmentPriority)}
              />
              <Select
                label="Requirement Status"
                optional
                value={status}
                options={[
                  { value: "DRAFT", label: "Draft" },
                  { value: "ACTIVE", label: "Active (Accepting Applications)" },
                  { value: "OPEN", label: "Open (Legacy Active)" },
                  { value: "ON_HOLD", label: "On Hold" },
                  { value: "CLOSED", label: "Closed" },
                  { value: "CANCELLED", label: "Cancelled" },
                ]}
                onChange={(e) =>
                  setStatus(e.target.value as RecruitmentJobStatus)
                }
              />
            </div>

            {editingJob && (
              <div className="rounded-lg border border-border p-3 space-y-2">
                <div className="text-[11px] text-muted-foreground">
                  Created Date:{" "}
                  {editingJob.createdAt
                    ? new Date(editingJob.createdAt).toLocaleString()
                    : "—"}
                </div>
                {(editingJob.openingHistory?.length ?? 0) > 0 && (
                  <div className="space-y-1">
                    <div className="font-semibold flex items-center gap-1.5">
                      <History className="h-3.5 w-3.5" />
                      Opening Changes History
                    </div>
                    {editingJob.openingHistory!.map((oh, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between text-[11px] border-b border-border/50 pb-1"
                      >
                        <span>
                          {oh.previousCount ?? "—"} →{" "}
                          <Badge variant="outline">{oh.nextCount ?? "—"}</Badge>{" "}
                          {oh.reason ? `(${oh.reason})` : ""}
                        </span>
                        <span className="text-muted-foreground">
                          {new Date(oh.changedAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-border">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={() => void handleSave("DRAFT")}
          >
            Save as Draft
          </Button>
          <Button
            type="button"
            disabled={submitting}
            className="gap-1.5"
            onClick={() =>
              void handleSave(status === "DRAFT" ? "ACTIVE" : status)
            }
          >
            <Briefcase className="h-3.5 w-3.5" />
            {submitting
              ? "Saving..."
              : currentJob
                ? "Save Requirement"
                : "Publish Requirement"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
