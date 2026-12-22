"use client";

import * as React from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import {
  downloadRecruitmentImportTemplate,
  executeRecruitmentImport,
  previewRecruitmentImportFile,
} from "../recruitmentService";
import type {
  ImportBatchResult,
  ParsedImportPreview,
  RecruiterOption,
  RecruitmentClient,
  RecruitmentJob,
  RecruitmentTask,
} from "../types";

const TARGET_FIELDS: Array<{ key: string; label: string; required?: boolean }> = [
  { key: "name", label: "Candidate Name *", required: true },
  { key: "mobile", label: "Mobile *", required: true },
  { key: "email", label: "Email" },
  { key: "location", label: "Location" },
  { key: "qualification", label: "Qualification" },
  { key: "totalExperience", label: "Total Experience" },
  { key: "relevantExperience", label: "Relevant Experience" },
  { key: "currentCompany", label: "Current Company" },
  { key: "currentDesignation", label: "Designation" },
  { key: "skills", label: "Skills" },
  { key: "currentCtc", label: "Current CTC" },
  { key: "expectedCtc", label: "Expected CTC" },
  { key: "noticePeriodDays", label: "Notice Period" },
  { key: "preferredLocation", label: "Preferred Location" },
];

const DEFAULT_HEADER_ALIASES: Record<string, string[]> = {
  name: ["candidate name", "name", "full name"],
  mobile: ["mobile", "phone", "phone number", "mobile number"],
  email: ["email", "email address"],
  location: ["location", "city", "current location"],
  qualification: ["qualification", "education"],
  totalExperience: ["total experience", "experience", "total exp"],
  relevantExperience: ["relevant experience", "relevant exp"],
  currentCompany: ["current company", "company", "organization"],
  currentDesignation: ["designation", "current designation", "role"],
  skills: ["skills", "key skills"],
  currentCtc: ["current ctc", "ctc"],
  expectedCtc: ["expected ctc", "ectc"],
  noticePeriodDays: ["notice period", "notice period days"],
  preferredLocation: ["preferred location"],
};

function toNumberOrNull(v: string | undefined): number | null {
  if (!v || !v.trim()) return null;
  const n = Number(v.replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : null;
}

interface ImportCandidatesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clients: RecruitmentClient[];
  jobs: RecruitmentJob[];
  tasks: RecruitmentTask[];
  executives: RecruiterOption[];
  onImported: (batch: ImportBatchResult) => void;
}

export function ImportCandidatesModal({
  open,
  onOpenChange,
  clients,
  jobs,
  tasks,
  executives,
  onImported,
}: ImportCandidatesModalProps) {
  const [clientId, setClientId] = React.useState("");
  const [jobId, setJobId] = React.useState("");
  const [taskId, setTaskId] = React.useState("");
  const [assignToExecutiveId, setAssignToExecutiveId] = React.useState("");
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [preview, setPreview] = React.useState<ParsedImportPreview | null>(null);
  const [mapping, setMapping] = React.useState<Record<string, string>>({});
  const [resultBatch, setResultBatch] = React.useState<ImportBatchResult | null>(null);
  const [busy, setBusy] = React.useState(false);

  const filteredJobs = jobs.filter(
    (j) =>
      (!clientId || j.clientId === clientId) &&
      ["ACTIVE", "OPEN"].includes(j.status),
  );
  const filteredTasks = tasks.filter(
    (t) => (!clientId || t.clientId === clientId) && (!jobId || t.jobId === jobId),
  );

  const handleFileChange = async (file: File | null) => {
    setSelectedFile(file);
    setResultBatch(null);
    if (!file) {
      setPreview(null);
      return;
    }
    setBusy(true);
    try {
      const parsed = await previewRecruitmentImportFile(file);
      setPreview(parsed);
      const autoMap: Record<string, string> = {};
      for (const field of TARGET_FIELDS) {
        const aliases = DEFAULT_HEADER_ALIASES[field.key] ?? [field.label.toLowerCase()];
        const matched = parsed.headers.find((h) =>
          aliases.includes(h.trim().toLowerCase()),
        );
        if (matched) autoMap[field.key] = matched;
      }
      setMapping(autoMap);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to parse uploaded file");
      setPreview(null);
    } finally {
      setBusy(false);
    }
  };

  const handleExecuteImport = async () => {
    if (!clientId || !jobId || !preview || !selectedFile) {
      toast.error("Select Client, Job Requirement, and a valid Excel/CSV file.");
      return;
    }
    if (!mapping.name || !mapping.mobile) {
      toast.error("Map both Candidate Name and Mobile columns before importing.");
      return;
    }

    const mappedRows = preview.rows.map((r) => ({
      name: (r[mapping.name] ?? "").trim(),
      mobile: (r[mapping.mobile] ?? "").trim(),
      email: mapping.email ? r[mapping.email]?.trim() || null : null,
      location: mapping.location ? r[mapping.location]?.trim() || null : null,
      qualification: mapping.qualification
        ? r[mapping.qualification]?.trim() || null
        : null,
      totalExperience: mapping.totalExperience
        ? toNumberOrNull(r[mapping.totalExperience])
        : null,
      relevantExperience: mapping.relevantExperience
        ? toNumberOrNull(r[mapping.relevantExperience])
        : null,
      currentCompany: mapping.currentCompany
        ? r[mapping.currentCompany]?.trim() || null
        : null,
      currentDesignation: mapping.currentDesignation
        ? r[mapping.currentDesignation]?.trim() || null
        : null,
      skills: mapping.skills ? r[mapping.skills]?.trim() || null : null,
      currentCtc: mapping.currentCtc ? toNumberOrNull(r[mapping.currentCtc]) : null,
      expectedCtc: mapping.expectedCtc
        ? toNumberOrNull(r[mapping.expectedCtc])
        : null,
      noticePeriodDays: mapping.noticePeriodDays
        ? toNumberOrNull(r[mapping.noticePeriodDays])
        : null,
      preferredLocation: mapping.preferredLocation
        ? r[mapping.preferredLocation]?.trim() || null
        : null,
    }));

    setBusy(true);
    try {
      const fileType = selectedFile.name.toLowerCase().endsWith(".csv") ? "CSV" : "XLSX";
      const batch = await executeRecruitmentImport({
        clientId,
        jobId,
        taskId: taskId || undefined,
        assignToExecutiveId: assignToExecutiveId || undefined,
        fileName: selectedFile.name,
        fileType,
        idempotencyKey: `imp-${selectedFile.name}-${preview.totalRows}-${Date.now()}`,
        rows: mappedRows,
      });
      setResultBatch(batch);
      toast.success(
        `Import complete: ${batch.importedCount} imported, ${batch.duplicateCount} duplicates, ${batch.failedCount} failed.`,
      );
      onImported(batch);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Candidate import failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={() => onOpenChange(false)}
      title="Import Candidates (Excel / CSV)"
      description="Method A: HR Manager bulk upload. Audit fields (Created By, Created Date, Submitted At, Last Contacted) are system-generated and cannot be overwritten from spreadsheets."
      className="max-w-3xl"
    >
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 p-3">
          <span className="text-muted-foreground">
            Need the standard 14-column recruitment template?
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() => void downloadRecruitmentImportTemplate("xlsx")}
            >
              <Download className="h-3.5 w-3.5" />
              XLSX Template
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() => void downloadRecruitmentImportTemplate("csv")}
            >
              <Download className="h-3.5 w-3.5" />
              CSV Template
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Client"
            required
            value={clientId}
            options={[
              {
                value: "",
                label:
                  clients.length === 0
                    ? "No clients created yet"
                    : "Select Client",
              },
              ...clients.map((c) => ({
                value: c._id,
                label: `${c.name || c.clientCode} (${c.clientCode})${
                  c.status !== "ACTIVE" ? ` [${c.status}]` : ""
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
            required
            value={jobId}
            options={[
              { value: "", label: "Select Job Requirement" },
              ...filteredJobs.map((j) => ({
                value: j._id,
                label: `${j.title} (${j.jobCode})`,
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
            value={taskId}
            options={[
              { value: "", label: "Link to Recruitment Task" },
              ...filteredTasks.map((t) => ({
                value: t.id,
                label: `${t.taskCode} (Target: ${t.candidateTarget})`,
              })),
            ]}
            onChange={(e) => setTaskId(e.target.value)}
          />

          <Select
            label="Assign Imported Applications To Executive"
            optional
            value={assignToExecutiveId}
            options={[
              { value: "", label: "Leave unassigned or pick Executive" },
              ...executives.map((exec) => ({ value: exec.id, label: exec.name })),
            ]}
            onChange={(e) => setAssignToExecutiveId(e.target.value)}
          />
        </div>

        <Input
          label="Upload .xlsx or .csv File"
          required
          type="file"
          accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
        />

        {preview && (
          <div className="space-y-3 rounded-lg border border-border p-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold">
                Column Mapping ({preview.totalRows} rows parsed)
              </span>
              <Badge variant="secondary">{preview.headers.length} columns</Badge>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {TARGET_FIELDS.map((field) => (
                <Select
                  key={field.key}
                  label={field.label}
                  value={mapping[field.key] || "__skip__"}
                  options={[
                    { value: "__skip__", label: "— Skip —" },
                    ...preview.headers.map((h) => ({ value: h, label: h })),
                  ]}
                  onChange={(e) => {
                    const v = e.target.value;
                    setMapping((prev) => ({
                      ...prev,
                      [field.key]: v === "__skip__" ? "" : v,
                    }));
                  }}
                  className="h-8 text-xs"
                />
              ))}
            </div>

            {preview.rows.length > 0 && (
              <div className="overflow-x-auto max-h-36 border border-border/60 rounded-md">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="bg-muted/60 sticky top-0">
                    <tr>
                      <th className="p-1.5 border-b">#</th>
                      <th className="p-1.5 border-b">Name</th>
                      <th className="p-1.5 border-b">Mobile</th>
                      <th className="p-1.5 border-b">Email</th>
                      <th className="p-1.5 border-b">Location</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.slice(0, 5).map((r, i) => (
                      <tr key={i} className="border-b border-border/40">
                        <td className="p-1.5 text-muted-foreground">{i + 1}</td>
                        <td className="p-1.5">{mapping.name ? r[mapping.name] : "—"}</td>
                        <td className="p-1.5">
                          {mapping.mobile ? r[mapping.mobile] : "—"}
                        </td>
                        <td className="p-1.5">{mapping.email ? r[mapping.email] : "—"}</td>
                        <td className="p-1.5">
                          {mapping.location ? r[mapping.location] : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {resultBatch && (
          <div className="rounded-lg border border-border p-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2 font-semibold">
              <span>Batch {resultBatch.batchCode} Result:</span>
              <Badge variant="default">{resultBatch.importedCount} Imported</Badge>
              <Badge variant="secondary">{resultBatch.duplicateCount} Duplicates</Badge>
              <Badge variant="destructive">{resultBatch.failedCount} Failed</Badge>
            </div>
            <div className="max-h-36 overflow-y-auto space-y-1">
              {(resultBatch.rowResults ?? [])
                .filter((row) => row.status !== "IMPORTED")
                .map((row) => (
                  <div
                    key={`${row.rowNumber}-${row.mobile}`}
                    className="flex items-center justify-between gap-2 text-[11px] border-b border-border/40 pb-1"
                  >
                    <span>
                      Row {row.rowNumber}: {row.candidateName || "—"} ({row.mobile || "—"})
                    </span>
                    <span className="text-rose-600 dark:text-rose-400">
                      [{row.status}] {row.errorReason || "Skipped"}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button
            type="button"
            disabled={busy || !preview || !clientId || !jobId}
            onClick={() => void handleExecuteImport()}
          >
            {busy ? "Processing..." : "Validate & Import Valid Rows"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
