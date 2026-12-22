import { apiClient, triggerApiDownload } from "@/lib/api/apiClient";
import type {
  ApplicationDetailBundle,
  ApplicationStage,
  CallOutcomeStatus,
  CallRateLimitStatus,
  CandidateFollowupStatus,
  CandidateInterest,
  CandidateMaster,
  CandidateNote,
  CandidateNoteType,
  CandidateApplication,
  CandidateSubmissionRateLimitStatus,
  ClientHiringProgressRow,
  CrmCompanyLinkOption,
  ImportBatchResult,
  InternalFollowupCategory,
  InternalFollowupRequest,
  InternalFollowupStatus,
  InterviewMode,
  InterviewResult,
  InterviewRound,
  InterviewStatus,
  JobScreeningQuestion,
  ManagerFollowupAssignment,
  ManagerFollowupCategory,
  ManagerFollowupStatus,
  ManagerResponseStatus,
  NoticePeriodType,
  ParsedImportPreview,
  RecruiterOption,
  RecruitmentAuditTimelineEntry,
  RecruitmentCandidateFollowup,
  RecruitmentClient,
  RecruitmentClientDetailBundle,
  RecruitmentClientStatus,
  RecruitmentDashboardReport,
  RecruitmentInterview,
  RecruitmentJob,
  RecruitmentJobStatus,
  RecruitmentPaginationMeta,
  RecruitmentPriority,
  RecruitmentSettings,
  RecruitmentTask,
  RecruitmentTaskDetailBundle,
  RecruitmentTaskStatus,
  ScreeningResult,
  ShortlistDecision,
  WorkModePreference,
} from "./types";

interface ItemEnvelope<T> {
  success: boolean;
  data: T;
}

interface ListEnvelope<T> {
  success: boolean;
  data: T[];
  meta: RecruitmentPaginationMeta;
}

type QueryParams = Record<string, string | number | boolean | undefined>;

// Settings & Lookups
export async function getRecruitmentSettings(): Promise<RecruitmentSettings> {
  const res = await apiClient<ItemEnvelope<RecruitmentSettings>>("/recruitment/settings");
  return res.data;
}

export async function updateRecruitmentSettings(
  payload: Partial<Omit<RecruitmentSettings, "_id" | "singletonKey">>,
): Promise<RecruitmentSettings> {
  const res = await apiClient<ItemEnvelope<RecruitmentSettings>>("/recruitment/settings", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function listRecruiters(): Promise<RecruiterOption[]> {
  const res = await apiClient<ItemEnvelope<RecruiterOption[]>>("/recruitment/recruiters");
  return res.data;
}

export async function listCrmCompaniesForLink(
  search?: string,
): Promise<CrmCompanyLinkOption[]> {
  const res = await apiClient<ItemEnvelope<CrmCompanyLinkOption[]>>(
    "/recruitment/crm-companies",
    { params: search ? { search } : undefined },
  );
  return res.data;
}

// Clients
export async function listRecruitmentClients(
  params?: QueryParams,
): Promise<{ data: RecruitmentClient[]; meta: RecruitmentPaginationMeta }> {
  const res = await apiClient<ListEnvelope<RecruitmentClient>>("/recruitment/clients", {
    params,
  });
  return { data: res.data, meta: res.meta };
}

export async function createRecruitmentClient(payload: {
  name?: string | null;
  industry?: string | null;
  website?: string | null;
  companyId?: string | null;
  spocName?: string | null;
  spocEmail?: string | null;
  spocPhone?: string | null;
  alternatePhone?: string | null;
  location?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  description?: string | null;
  status?: RecruitmentClientStatus;
  notes?: string | null;
  internalNotes?: string | null;
  ownerHrManagerId?: string | null;
  teamUserIds?: string[];
}): Promise<RecruitmentClient> {
  const res = await apiClient<ItemEnvelope<RecruitmentClient>>("/recruitment/clients", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function getRecruitmentClientDetail(
  clientId: string,
): Promise<RecruitmentClientDetailBundle> {
  const res = await apiClient<ItemEnvelope<RecruitmentClientDetailBundle>>(
    `/recruitment/clients/${clientId}`,
  );
  return res.data;
}

export async function listClientJobs(
  clientId: string,
  params?: QueryParams,
): Promise<{ data: RecruitmentJob[]; meta: RecruitmentPaginationMeta }> {
  const res = await apiClient<ListEnvelope<RecruitmentJob>>(
    `/recruitment/clients/${clientId}/jobs`,
    { params },
  );
  return { data: res.data, meta: res.meta };
}

export async function updateRecruitmentClient(
  clientId: string,
  payload: Partial<{
    name: string | null;
    industry: string | null;
    website: string | null;
    companyId: string | null;
    spocName: string | null;
    spocEmail: string | null;
    spocPhone: string | null;
    alternatePhone: string | null;
    location: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
    description: string | null;
    status: RecruitmentClientStatus;
    notes: string | null;
    internalNotes: string | null;
    ownerHrManagerId: string | null;
    teamUserIds: string[];
  }>,
): Promise<RecruitmentClient> {
  const res = await apiClient<ItemEnvelope<RecruitmentClient>>(
    `/recruitment/clients/${clientId}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function deleteRecruitmentClient(
  clientId: string,
): Promise<{ deleted: true; clientId: string; archivedJobsCount: number }> {
  const res = await apiClient<
    ItemEnvelope<{ deleted: true; clientId: string; archivedJobsCount: number }>
  >(`/recruitment/clients/${clientId}`, {
    method: "DELETE",
  });
  return res.data;
}

// Job Requirements
export async function listRecruitmentJobs(
  params?: QueryParams,
): Promise<{ data: RecruitmentJob[]; meta: RecruitmentPaginationMeta }> {
  const res = await apiClient<ListEnvelope<RecruitmentJob>>("/recruitment/jobs", {
    params,
  });
  return { data: res.data, meta: res.meta };
}

export async function getRecruitmentJobDetail(
  jobId: string,
): Promise<RecruitmentJob> {
  const res = await apiClient<ItemEnvelope<RecruitmentJob>>(
    `/recruitment/jobs/${jobId}`,
  );
  return res.data;
}

export async function createRecruitmentJob(payload: {
  clientId: string;
  title?: string | null;
  department?: string | null;
  jobType?: string | null;
  employmentType?: string | null;
  location?: string | null;
  summary?: string | null;
  description?: string | null;
  experienceMin?: number | null;
  experienceMax?: number | null;
  skills?: string[];
  preferredSkills?: string[];
  requiredQualification?: string | null;
  ctcMin?: number | null;
  ctcMax?: number | null;
  currency?: string | null;
  salaryPeriod?: string | null;
  openingsCount?: number | null;
  noticePeriodPreference?: string | null;
  preferredCandidateLocation?: string | null;
  otherRequirements?: string | null;
  keyResponsibilities?: string | null;
  technicalSkillsDetails?: string | null;
  requiredExperienceDetails?: string | null;
  interviewProcess?: string | null;
  interviewRounds?: string[];
  workSchedule?: string | null;
  benefits?: string | null;
  hiringStartDate?: string | null;
  expectedCompletionDate?: string | null;
  priority?: RecruitmentPriority;
  workMode?: WorkModePreference | null;
  status?: RecruitmentJobStatus;
  instructions?: string | null;
  screeningQuestions?: JobScreeningQuestion[];
  assignedHrManagerId?: string | null;
}): Promise<RecruitmentJob> {
  const res = await apiClient<ItemEnvelope<RecruitmentJob>>("/recruitment/jobs", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function updateRecruitmentJob(
  jobId: string,
  payload: Partial<{
    title: string | null;
    department: string | null;
    jobType: string | null;
    employmentType: string | null;
    location: string | null;
    summary: string | null;
    description: string | null;
    experienceMin: number | null;
    experienceMax: number | null;
    skills: string[];
    preferredSkills: string[];
    requiredQualification: string | null;
    ctcMin: number | null;
    ctcMax: number | null;
    currency: string | null;
    salaryPeriod: string | null;
    openingsCount: number | null;
    noticePeriodPreference: string | null;
    preferredCandidateLocation: string | null;
    otherRequirements: string | null;
    keyResponsibilities: string | null;
    technicalSkillsDetails: string | null;
    requiredExperienceDetails: string | null;
    interviewProcess: string | null;
    interviewRounds: string[];
    workSchedule: string | null;
    benefits: string | null;
    hiringStartDate: string | null;
    expectedCompletionDate: string | null;
    priority: RecruitmentPriority;
    workMode: WorkModePreference | null;
    status: RecruitmentJobStatus;
    instructions: string | null;
    openingsChangeReason: string | null;
    screeningQuestions: JobScreeningQuestion[];
    assignedHrManagerId: string | null;
  }>,
): Promise<RecruitmentJob> {
  const res = await apiClient<ItemEnvelope<RecruitmentJob>>(`/recruitment/jobs/${jobId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function deleteRecruitmentJob(
  jobId: string,
): Promise<{ deleted: true; jobId: string }> {
  const res = await apiClient<ItemEnvelope<{ deleted: true; jobId: string }>>(
    `/recruitment/jobs/${jobId}`,
    {
      method: "DELETE",
    },
  );
  return res.data;
}

export async function uploadJobJdDocument(
  jobId: string,
  file: File,
): Promise<RecruitmentJob> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await apiClient<ItemEnvelope<RecruitmentJob>>(
    `/recruitment/jobs/${jobId}/jd`,
    {
      method: "POST",
      body: formData,
      timeoutMs: 30000,
    },
  );
  return res.data;
}

export async function getJobJdSignedDownloadUrl(
  jobId: string,
  version?: number,
): Promise<{
  downloadUrl: string;
  expiresInSeconds: number;
  versionNumber: number;
  originalFileName: string;
}> {
  const res = await apiClient<
    ItemEnvelope<{
      downloadUrl: string;
      expiresInSeconds: number;
      versionNumber: number;
      originalFileName: string;
    }>
  >(`/recruitment/jobs/${jobId}/jd/download`, {
    params: version !== undefined ? { version } : undefined,
  });
  return res.data;
}

// Recruitment Tasks
export async function listRecruitmentTasks(
  params?: QueryParams,
): Promise<{ data: RecruitmentTask[]; meta: RecruitmentPaginationMeta }> {
  const res = await apiClient<ListEnvelope<RecruitmentTask>>("/recruitment/tasks", {
    params,
  });
  return { data: res.data, meta: res.meta };
}

export async function createRecruitmentTask(payload: {
  clientId: string;
  jobId: string;
  hrManagerId?: string;
  assignedExecutiveIds?: string[];
  title?: string | null;
  description?: string | null;
  candidateTarget: number;
  deadline: string;
  priority?: RecruitmentPriority;
  instructions?: string | null;
  status?: RecruitmentTaskStatus;
}): Promise<RecruitmentTask> {
  const res = await apiClient<ItemEnvelope<RecruitmentTask>>("/recruitment/tasks", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function getRecruitmentTaskDetail(
  taskId: string,
): Promise<RecruitmentTaskDetailBundle> {
  const res = await apiClient<ItemEnvelope<RecruitmentTaskDetailBundle>>(
    `/recruitment/tasks/${taskId}`,
  );
  return res.data;
}

export async function uploadRecruitmentTaskAttachment(
  taskId: string,
  file: File,
  description?: string | null,
): Promise<RecruitmentTask> {
  const formData = new FormData();
  formData.append("file", file);
  if (description && description.trim().length > 0) {
    formData.append("description", description.trim());
  }
  const res = await apiClient<ItemEnvelope<RecruitmentTask>>(
    `/recruitment/tasks/${taskId}/attachments`,
    {
      method: "POST",
      body: formData,
      timeoutMs: 30000,
    },
  );
  return res.data;
}

export async function getRecruitmentTaskAttachmentDownloadUrl(
  taskId: string,
  attachmentId: string,
): Promise<{
  downloadUrl: string;
  expiresInSeconds: number;
  attachmentId: string;
  originalFileName: string;
}> {
  const res = await apiClient<
    ItemEnvelope<{
      downloadUrl: string;
      expiresInSeconds: number;
      attachmentId: string;
      originalFileName: string;
    }>
  >(`/recruitment/tasks/${taskId}/attachments/${attachmentId}/download`);
  return res.data;
}

export async function deleteRecruitmentTaskAttachment(
  taskId: string,
  attachmentId: string,
): Promise<RecruitmentTask> {
  const res = await apiClient<ItemEnvelope<RecruitmentTask>>(
    `/recruitment/tasks/${taskId}/attachments/${attachmentId}`,
    {
      method: "DELETE",
    },
  );
  return res.data;
}

export async function assignRecruitmentTaskExecutives(
  taskId: string,
  payload: { assignedExecutiveIds: string[]; reason?: string },
  isReassign = false,
): Promise<RecruitmentTask> {
  const suffix = isReassign ? "reassign" : "assign";
  const res = await apiClient<ItemEnvelope<RecruitmentTask>>(
    `/recruitment/tasks/${taskId}/${suffix}`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function changeRecruitmentTaskStatus(
  taskId: string,
  payload: { status: RecruitmentTaskStatus; reason?: string },
): Promise<RecruitmentTask> {
  const res = await apiClient<ItemEnvelope<RecruitmentTask>>(
    `/recruitment/tasks/${taskId}/status`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

// Excel / CSV Import
export async function downloadRecruitmentImportTemplate(
  format: "xlsx" | "csv",
): Promise<void> {
  await triggerApiDownload(
    `/recruitment/imports/template`,
    `recruitment-candidates-template.${format}`,
    { params: { format } },
  );
}

export async function previewRecruitmentImportFile(
  file: File,
): Promise<ParsedImportPreview> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await apiClient<ItemEnvelope<ParsedImportPreview>>(
    "/recruitment/imports/preview",
    {
      method: "POST",
      body: formData,
      timeoutMs: 30000,
    },
  );
  return res.data;
}

export async function executeRecruitmentImport(payload: {
  clientId: string;
  jobId: string;
  taskId?: string;
  assignToExecutiveId?: string;
  fileName: string;
  fileType: "CSV" | "XLSX";
  idempotencyKey?: string;
  rows: Array<{
    name: string;
    mobile: string;
    email?: string | null;
    location?: string | null;
    qualification?: string | null;
    totalExperience?: number | null;
    relevantExperience?: number | null;
    currentCompany?: string | null;
    currentDesignation?: string | null;
    skills?: string | null;
    currentCtc?: number | null;
    expectedCtc?: number | null;
    noticePeriodDays?: number | null;
    preferredLocation?: string | null;
  }>;
}): Promise<ImportBatchResult> {
  const res = await apiClient<ItemEnvelope<ImportBatchResult>>(
    "/recruitment/imports/execute",
    {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 45000,
    },
  );
  return res.data;
}

export async function listRecruitmentImportHistory(): Promise<ImportBatchResult[]> {
  const res = await apiClient<ItemEnvelope<ImportBatchResult[]>>(
    "/recruitment/imports/history",
  );
  return res.data;
}

// Candidates & Applications
export async function listCandidatesMaster(
  params?: QueryParams,
): Promise<{ data: CandidateMaster[]; meta: RecruitmentPaginationMeta }> {
  const res = await apiClient<ListEnvelope<CandidateMaster>>("/recruitment/candidates", {
    params,
  });
  return { data: res.data, meta: res.meta };
}

export async function listApplications(
  params?: QueryParams,
): Promise<{ data: CandidateApplication[]; meta: RecruitmentPaginationMeta }> {
  const res = await apiClient<ListEnvelope<CandidateApplication>>(
    "/recruitment/applications",
    { params },
  );
  return { data: res.data, meta: res.meta };
}

export async function exportApplicationsCsv(params?: QueryParams): Promise<void> {
  await triggerApiDownload(
    "/recruitment/applications/export/csv",
    `recruitment-applications-${new Date().toISOString().slice(0, 10)}.csv`,
    { params },
  );
}

export async function createCandidateApplication(payload: {
  existingCandidateId?: string;
  name?: string | null;
  mobile?: string | null;
  alternateMobile?: string | null;
  email?: string | null;
  location?: string | null;
  preferredLocation?: string | null;
  qualification?: string | null;
  totalExperience?: number | null;
  relevantExperience?: number | null;
  currentCompany?: string | null;
  currentDesignation?: string | null;
  skills?: string[];
  clientId: string;
  jobId: string;
  taskId?: string;
  assignedExecutiveId?: string;
  currentCtc?: number | null;
  expectedCtc?: number | null;
  negotiable?: boolean;
  noticePeriodDays?: number | null;
  noticePeriodType?: NoticePeriodType | null;
  lastWorkingDate?: string | null;
  relocation?: boolean;
  preferredWorkMode?: WorkModePreference | null;
  reasonForJobChange?: string | null;
  remarks?: string | null;
}): Promise<ApplicationDetailBundle> {
  const res = await apiClient<ItemEnvelope<ApplicationDetailBundle>>(
    "/recruitment/applications",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function getApplicationDetail(
  applicationId: string,
): Promise<ApplicationDetailBundle> {
  const res = await apiClient<ItemEnvelope<ApplicationDetailBundle>>(
    `/recruitment/applications/${applicationId}`,
  );
  return res.data;
}

export async function getCandidateSubmissionRateLimitStatus(): Promise<CandidateSubmissionRateLimitStatus> {
  const res = await apiClient<ItemEnvelope<CandidateSubmissionRateLimitStatus>>(
    "/recruitment/candidates/submission-rate-limit",
  );
  return res.data;
}

export async function updateApplicationDetails(
  applicationId: string,
  payload: Partial<{
    currentCtc: number | null;
    expectedCtc: number | null;
    negotiable: boolean;
    noticePeriodDays: number | null;
    noticePeriodType: NoticePeriodType | null;
    lastWorkingDate: string | null;
    relocation: boolean;
    preferredWorkMode: WorkModePreference | null;
    reasonForJobChange: string | null;
    remarks: string | null;
  }>,
): Promise<ApplicationDetailBundle> {
  const res = await apiClient<ItemEnvelope<ApplicationDetailBundle>>(
    `/recruitment/applications/${applicationId}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function assignApplication(
  applicationId: string,
  payload: { assignedExecutiveId: string; reason?: string },
): Promise<ApplicationDetailBundle> {
  const res = await apiClient<ItemEnvelope<ApplicationDetailBundle>>(
    `/recruitment/applications/${applicationId}/assign`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function bulkAssignApplications(payload: {
  applicationIds: string[];
  assignedExecutiveId: string;
  reason?: string;
}): Promise<{ updatedCount: number }> {
  const res = await apiClient<ItemEnvelope<{ updatedCount: number }>>(
    "/recruitment/applications/bulk-assign",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function transitionApplicationStage(
  applicationId: string,
  payload: {
    stage: ApplicationStage;
    remarks?: string;
    rejectionReason?: string;
    clientFeedback?: string;
    offerDetails?: string;
    isVerifiedClientUpdate?: boolean;
  },
): Promise<ApplicationDetailBundle> {
  const res = await apiClient<ItemEnvelope<ApplicationDetailBundle>>(
    `/recruitment/applications/${applicationId}/stage`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

// Calling (NO Start Call APIs)
export async function getCallRateLimitStatus(): Promise<CallRateLimitStatus> {
  const res = await apiClient<ItemEnvelope<CallRateLimitStatus>>(
    "/recruitment/calling/rate-limit-status",
  );
  return res.data;
}

export async function submitCallAttempt(
  applicationId: string,
  payload: {
    callStatus: CallOutcomeStatus;
    candidateInterest?: CandidateInterest;
    remarks?: string;
    rejectionReason?: string;
    nextAction?: string;
    followUpDateTime?: string;
    idempotencyKey?: string;
  },
): Promise<{
  callAttempt: Record<string, unknown>;
  deduplicated: boolean;
  rateLimitStatus: CallRateLimitStatus;
}> {
  const res = await apiClient<
    ItemEnvelope<{
      callAttempt: Record<string, unknown>;
      deduplicated: boolean;
      rateLimitStatus: CallRateLimitStatus;
    }>
  >(`/recruitment/applications/${applicationId}/calls`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.data;
}

// Screening & Shortlisting
export async function submitScreening(
  applicationId: string,
  payload: {
    technicalSkills?: string;
    relevantExperience?: number;
    projectExperience?: string;
    communicationAssessment?: string;
    jobMatch?: string;
    candidateInterest?: CandidateInterest;
    screeningNotes?: string;
    screeningResult: ScreeningResult;
    notSuitableReason?: string;
    questionAnswers?: Array<{ questionId: string; prompt: string; answer: string }>;
  },
): Promise<ApplicationDetailBundle> {
  const res = await apiClient<ItemEnvelope<ApplicationDetailBundle>>(
    `/recruitment/applications/${applicationId}/screening`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function reviewScreening(
  applicationId: string,
  payload: {
    screeningResult: ScreeningResult;
    reviewRemarks?: string;
    notSuitableReason?: string;
  },
): Promise<ApplicationDetailBundle> {
  const res = await apiClient<ItemEnvelope<ApplicationDetailBundle>>(
    `/recruitment/applications/${applicationId}/screening/review`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function recommendShortlist(
  applicationId: string,
  payload: {
    decision: ShortlistDecision;
    notes?: string;
    matchingSkills?: string[];
    relevantExperience?: number;
    expectedInterviewRound?: InterviewRound;
  },
): Promise<ApplicationDetailBundle> {
  const res = await apiClient<ItemEnvelope<ApplicationDetailBundle>>(
    `/recruitment/applications/${applicationId}/shortlist/recommend`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function decideShortlist(
  applicationId: string,
  payload: {
    decision: ShortlistDecision;
    reviewRemarks?: string;
    notes?: string;
  },
): Promise<ApplicationDetailBundle> {
  const res = await apiClient<ItemEnvelope<ApplicationDetailBundle>>(
    `/recruitment/applications/${applicationId}/shortlist/decide`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

// Private S3 Resumes
export async function uploadApplicationResume(
  applicationId: string,
  file: File,
): Promise<ApplicationDetailBundle> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await apiClient<ItemEnvelope<ApplicationDetailBundle>>(
    `/recruitment/applications/${applicationId}/resumes`,
    {
      method: "POST",
      body: formData,
      timeoutMs: 30000,
    },
  );
  return res.data;
}

export async function getResumeSignedDownloadUrl(
  applicationId: string,
  version?: number,
): Promise<{
  downloadUrl: string;
  expiresInSeconds: number;
  versionNumber: number;
  originalFileName: string;
}> {
  const res = await apiClient<
    ItemEnvelope<{
      downloadUrl: string;
      expiresInSeconds: number;
      versionNumber: number;
      originalFileName: string;
    }>
  >(`/recruitment/applications/${applicationId}/resumes/download`, {
    params: version !== undefined ? { version } : undefined,
  });
  return res.data;
}

// Interviews
export async function listInterviews(
  params?: QueryParams,
): Promise<{ data: RecruitmentInterview[]; meta: RecruitmentPaginationMeta }> {
  const res = await apiClient<ListEnvelope<RecruitmentInterview>>(
    "/recruitment/interviews",
    { params },
  );
  return { data: res.data, meta: res.meta };
}

export async function scheduleInterview(
  applicationId: string,
  payload: {
    round: InterviewRound;
    scheduledAt: string;
    mode: InterviewMode;
    interviewerName?: string;
    interviewerEmail?: string | null;
  },
): Promise<RecruitmentInterview> {
  const res = await apiClient<ItemEnvelope<RecruitmentInterview>>(
    `/recruitment/applications/${applicationId}/interviews`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function updateInterview(
  interviewId: string,
  payload: Partial<{
    round: InterviewRound;
    scheduledAt: string;
    mode: InterviewMode;
    interviewerName: string;
    status: InterviewStatus;
    result: InterviewResult;
    feedback: string;
    nextRoundSuggested: InterviewRound | null;
    rescheduleReason: string;
  }>,
): Promise<RecruitmentInterview> {
  const res = await apiClient<ItemEnvelope<RecruitmentInterview>>(
    `/recruitment/interviews/${interviewId}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

// Candidate Follow-ups
export async function listCandidateFollowups(
  params?: QueryParams,
): Promise<{
  data: RecruitmentCandidateFollowup[];
  meta: RecruitmentPaginationMeta;
}> {
  const res = await apiClient<ListEnvelope<RecruitmentCandidateFollowup>>(
    "/recruitment/candidate-followups",
    { params },
  );
  return { data: res.data, meta: res.meta };
}

export async function createCandidateFollowup(
  applicationId: string,
  payload: { scheduledAt: string; reason: string; nextAction?: string },
): Promise<RecruitmentCandidateFollowup> {
  const res = await apiClient<ItemEnvelope<RecruitmentCandidateFollowup>>(
    `/recruitment/applications/${applicationId}/followups`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function updateCandidateFollowup(
  followupId: string,
  payload: Partial<{
    status: CandidateFollowupStatus;
    completionRemarks: string;
    scheduledAt: string;
    reason: string;
    rescheduleReason: string;
    nextAction: string;
    ownerId: string;
  }>,
): Promise<RecruitmentCandidateFollowup> {
  const res = await apiClient<ItemEnvelope<RecruitmentCandidateFollowup>>(
    `/recruitment/candidate-followups/${followupId}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

// Executive-to-Manager Internal Follow-up Requests
export async function listInternalFollowupRequests(
  params?: QueryParams,
): Promise<{
  data: InternalFollowupRequest[];
  meta: RecruitmentPaginationMeta;
}> {
  const res = await apiClient<ListEnvelope<InternalFollowupRequest>>(
    "/recruitment/internal-followups",
    { params },
  );
  return { data: res.data, meta: res.meta };
}

export async function createInternalFollowupRequest(payload: {
  applicationId: string;
  interviewId?: string;
  requestCategory: InternalFollowupCategory;
  priority?: RecruitmentPriority;
  requestMessage: string;
  requestedDueDate?: string;
  assignedHrManagerId?: string;
}): Promise<InternalFollowupRequest> {
  const res = await apiClient<ItemEnvelope<InternalFollowupRequest>>(
    "/recruitment/internal-followups",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function acknowledgeInternalFollowup(
  requestId: string,
  payload: { comment?: string; revisedDueDate?: string; status?: InternalFollowupStatus },
): Promise<InternalFollowupRequest> {
  const res = await apiClient<ItemEnvelope<InternalFollowupRequest>>(
    `/recruitment/internal-followups/${requestId}/acknowledge`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function requestMoreInfoInternalFollowup(
  requestId: string,
  payload: { missingInfoNote: string },
): Promise<InternalFollowupRequest> {
  const res = await apiClient<ItemEnvelope<InternalFollowupRequest>>(
    `/recruitment/internal-followups/${requestId}/more-info`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function addInternalFollowupMessage(
  requestId: string,
  payload: { message: string; isInternalNote?: boolean },
): Promise<InternalFollowupRequest> {
  const res = await apiClient<ItemEnvelope<InternalFollowupRequest>>(
    `/recruitment/internal-followups/${requestId}/messages`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function respondToInternalFollowup(
  requestId: string,
  payload: {
    responseStatus: ManagerResponseStatus;
    clientFeedback?: string;
    rejectionReason?: string;
    interviewFeedback?: string;
    offerDetails?: string;
    expectedNextUpdateDate?: string;
    managerRemarks?: string;
    isVerifiedClientUpdate?: boolean;
    resolveImmediately?: boolean;
  },
): Promise<InternalFollowupRequest> {
  const res = await apiClient<ItemEnvelope<InternalFollowupRequest>>(
    `/recruitment/internal-followups/${requestId}/respond`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function reassignInternalFollowup(
  requestId: string,
  payload: { assignedHrManagerId: string; reason?: string },
): Promise<InternalFollowupRequest> {
  const res = await apiClient<ItemEnvelope<InternalFollowupRequest>>(
    `/recruitment/internal-followups/${requestId}/reassign`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function reopenInternalFollowup(
  requestId: string,
  payload: { reason: string; requestedDueDate?: string },
): Promise<InternalFollowupRequest> {
  const res = await apiClient<ItemEnvelope<InternalFollowupRequest>>(
    `/recruitment/internal-followups/${requestId}/reopen`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function closeInternalFollowup(
  requestId: string,
  payload: { resolutionNote?: string },
): Promise<InternalFollowupRequest> {
  const res = await apiClient<ItemEnvelope<InternalFollowupRequest>>(
    `/recruitment/internal-followups/${requestId}/close`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

// Manager-to-Executive Follow-up Assignments
export async function listManagerFollowups(
  params?: QueryParams,
): Promise<{
  data: ManagerFollowupAssignment[];
  meta: RecruitmentPaginationMeta;
}> {
  const res = await apiClient<ListEnvelope<ManagerFollowupAssignment>>(
    "/recruitment/manager-followups",
    { params },
  );
  return { data: res.data, meta: res.meta };
}

export async function createManagerFollowup(payload: {
  applicationId: string;
  taskId?: string;
  assignedExecutiveId: string;
  category: ManagerFollowupCategory;
  instructions: string;
  priority?: RecruitmentPriority;
  dueAt: string;
}): Promise<ManagerFollowupAssignment> {
  const res = await apiClient<ItemEnvelope<ManagerFollowupAssignment>>(
    "/recruitment/manager-followups",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function updateManagerFollowupStatus(
  assignmentId: string,
  payload: { status: ManagerFollowupStatus; remarks?: string },
): Promise<ManagerFollowupAssignment> {
  const res = await apiClient<ItemEnvelope<ManagerFollowupAssignment>>(
    `/recruitment/manager-followups/${assignmentId}/status`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function completeManagerFollowup(
  assignmentId: string,
  payload: { completionRemarks: string; nextAction?: string },
): Promise<ManagerFollowupAssignment> {
  const res = await apiClient<ItemEnvelope<ManagerFollowupAssignment>>(
    `/recruitment/manager-followups/${assignmentId}/complete`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function reopenManagerFollowup(
  assignmentId: string,
  payload: { reason: string; dueAt?: string },
): Promise<ManagerFollowupAssignment> {
  const res = await apiClient<ItemEnvelope<ManagerFollowupAssignment>>(
    `/recruitment/manager-followups/${assignmentId}/reopen`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function reassignManagerFollowup(
  assignmentId: string,
  payload: { assignedExecutiveId: string; reason?: string },
): Promise<ManagerFollowupAssignment> {
  const res = await apiClient<ItemEnvelope<ManagerFollowupAssignment>>(
    `/recruitment/manager-followups/${assignmentId}/reassign`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

// Reporting & Audit Timeline
export async function getRecruitmentDashboardReport(): Promise<RecruitmentDashboardReport> {
  const res = await apiClient<ItemEnvelope<RecruitmentDashboardReport>>(
    "/recruitment/reports/dashboard",
  );
  return res.data;
}

export async function listClientHiringProgress(
  params?: QueryParams,
): Promise<{ data: ClientHiringProgressRow[]; meta: RecruitmentPaginationMeta }> {
  const res = await apiClient<ListEnvelope<ClientHiringProgressRow>>(
    "/recruitment/reports/client-progress",
    { params },
  );
  return { data: res.data, meta: res.meta };
}

// Candidate Notes (Strictly Separate from Calling)
export async function listApplicationNotes(
  applicationId: string,
): Promise<CandidateNote[]> {
  const res = await apiClient<ItemEnvelope<CandidateNote[]>>(
    `/recruitment/applications/${applicationId}/notes`,
  );
  return res.data;
}

export async function createApplicationNote(
  applicationId: string,
  payload: { note?: string | null; noteType?: CandidateNoteType | null },
): Promise<CandidateNote> {
  const res = await apiClient<ItemEnvelope<CandidateNote>>(
    `/recruitment/applications/${applicationId}/notes`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function updateApplicationNote(
  noteId: string,
  payload: { note?: string | null; noteType?: CandidateNoteType | null },
): Promise<CandidateNote> {
  const res = await apiClient<ItemEnvelope<CandidateNote>>(
    `/recruitment/notes/${noteId}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function deleteApplicationNote(
  noteId: string,
): Promise<{ deleted: boolean; id: string }> {
  const res = await apiClient<ItemEnvelope<{ deleted: boolean; id: string }>>(
    `/recruitment/notes/${noteId}`,
    { method: "DELETE" },
  );
  return res.data;
}

export async function getRecruitmentAuditTimeline(
  limit = 50,
): Promise<RecruitmentAuditTimelineEntry[]> {
  const res = await apiClient<ItemEnvelope<RecruitmentAuditTimelineEntry[]>>(
    "/recruitment/audit-timeline",
    { params: { limit } },
  );
  return res.data;
}
