export type RecruitmentClientStatus = "DRAFT" | "ACTIVE" | "ON_HOLD" | "INACTIVE";
export type RecruitmentJobStatus =
  | "DRAFT"
  | "ACTIVE"
  | "OPEN"
  | "ON_HOLD"
  | "CLOSED"
  | "CANCELLED";
export type CandidateNoteType =
  | "GENERAL"
  | "SCREENING"
  | "SALARY"
  | "AVAILABILITY"
  | "INTERVIEW"
  | "DOCUMENTS"
  | "OTHER";
export type RecruitmentPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type WorkModePreference = "ONSITE" | "HYBRID" | "REMOTE";
export type CandidateSource = "MANAGER_UPLOAD" | "EXECUTIVE_SOURCED";

export type RecruitmentTaskStatus =
  | "DRAFT"
  | "ASSIGNED"
  | "ACCEPTED"
  | "IN_PROGRESS"
  | "ON_HOLD"
  | "COMPLETED"
  | "CANCELLED"
  | "REASSIGNED";

export type ApplicationStage =
  | "NEW"
  | "ASSIGNED"
  | "NOT_CONTACTED"
  | "CONTACTED"
  | "INTERESTED"
  | "NOT_INTERESTED"
  | "SCREENING"
  | "SHORTLIST_RECOMMENDED"
  | "SHORTLISTED"
  | "REJECTED"
  | "INTERVIEW_SCHEDULED"
  | "INTERVIEW_COMPLETED"
  | "SELECTED"
  | "NOT_SELECTED"
  | "OFFER_RELEASED"
  | "OFFER_ACCEPTED"
  | "OFFER_DECLINED"
  | "JOINED"
  | "NOT_JOINED"
  | "CLOSED";

export type CallOutcomeStatus =
  | "CONNECTED"
  | "NO_ANSWER"
  | "BUSY"
  | "SWITCHED_OFF"
  | "INVALID_NUMBER"
  | "CALL_DISCONNECTED"
  | "CALL_BACK_REQUESTED"
  | "NOT_INTERESTED";

export type CandidateInterest =
  | "INTERESTED"
  | "NOT_INTERESTED"
  | "MAYBE"
  | "NOT_APPLICABLE";

export type NoticePeriodType = "IMMEDIATE" | "DAYS" | "MONTHS" | "SERVING";
export type ScreeningResult = "PENDING" | "SUITABLE" | "NOT_SUITABLE" | "HOLD";
export type ShortlistDecision =
  | "PENDING"
  | "RECOMMENDED"
  | "NOT_RECOMMENDED"
  | "FURTHER_DISCUSSION"
  | "SHORTLISTED"
  | "REJECTED";

export type InterviewRound =
  | "HR_SCREENING"
  | "TECHNICAL"
  | "MANAGER"
  | "CLIENT_FINAL"
  | "FINAL_HR";

export type InterviewMode = "IN_PERSON" | "VIDEO" | "PHONE" | "CLIENT_PANEL";
export type InterviewStatus =
  | "SCHEDULED"
  | "RESCHEDULED"
  | "COMPLETED"
  | "CANCELLED"
  | "NO_SHOW";
export type InterviewResult = "PENDING" | "CLEARED" | "REJECTED" | "ON_HOLD";
export type CandidateFollowupStatus = "PENDING" | "COMPLETED" | "CANCELLED";

export type InternalFollowupCategory =
  | "REQUEST_SELECTION_STATUS"
  | "INTERVIEW_FEEDBACK_PENDING"
  | "CLIENT_FEEDBACK_PENDING"
  | "SELECTION_CONFIRMATION_REQUIRED"
  | "REJECTION_REASON_REQUIRED"
  | "FURTHER_INTERVIEW_CONFIRMATION"
  | "OFFER_STATUS_PENDING"
  | "OFFER_ACCEPTANCE_CONFIRMATION"
  | "JOINING_CONFIRMATION_PENDING"
  | "OTHER";

export type InternalFollowupStatus =
  | "NEW"
  | "ACKNOWLEDGED"
  | "IN_PROGRESS"
  | "WAITING_FOR_CLIENT"
  | "MORE_INFORMATION_REQUIRED"
  | "RESPONSE_SUBMITTED"
  | "REASSIGNED"
  | "REOPENED"
  | "RESOLVED"
  | "CLOSED"
  | "CANCELLED";

export type ManagerResponseStatus =
  | "SELECTED"
  | "REJECTED"
  | "ON_HOLD"
  | "FURTHER_INTERVIEW_REQUIRED"
  | "INTERVIEW_FEEDBACK_PENDING"
  | "CLIENT_DECISION_PENDING"
  | "OFFER_IN_PROGRESS"
  | "OFFER_RELEASED"
  | "OFFER_ACCEPTED"
  | "OFFER_DECLINED"
  | "JOINING_PENDING"
  | "JOINED"
  | "NOT_JOINED"
  | "OTHER";

export type ManagerFollowupCategory =
  | "CONFIRM_INTERVIEW_AVAILABILITY"
  | "CONFIRM_OFFER_ACCEPTANCE"
  | "VERIFY_JOINING_DATE"
  | "COLLECT_PENDING_DOCUMENTS"
  | "CONFIRM_NOTICE_PERIOD_LWD"
  | "ASK_INTERVIEW_FEEDBACK"
  | "REMIND_UPCOMING_INTERVIEW"
  | "CONFIRM_RELOCATION_WORK_MODE"
  | "VERIFY_CANDIDATE_INTEREST"
  | "OTHER";

export type ManagerFollowupStatus =
  | "ASSIGNED"
  | "ACCEPTED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "ON_HOLD"
  | "REASSIGNED"
  | "REOPENED"
  | "CANCELLED";

export interface RecruitmentPaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface RecruitmentSettings {
  _id?: string;
  singletonKey?: string;
  callRateLimitMaxCalls: number;
  callRateLimitWindowSeconds: number;
  callRateLimitCooldownSeconds: number;
  internalFollowupSlaHours: number;
  followupReminderMinutesBefore: number;
  escalationEnabled: boolean;
  displayTimezone: string;
}

export interface RecruiterOption {
  id: string;
  name: string;
  email: string;
  roleKeys: string[];
  reportingManagerUserId: string | null;
}

export interface CrmCompanyLinkOption {
  id: string;
  name: string;
  industry?: string | null;
  website?: string | null;
}

export interface RecruitmentClient {
  _id: string;
  id?: string;
  clientCode: string;
  name: string | null;
  industry: string | null;
  website?: string | null;
  companyId: string | null;
  spocName: string | null;
  spocEmail: string | null;
  spocPhone: string | null;
  alternatePhone?: string | null;
  location: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  description?: string | null;
  status: RecruitmentClientStatus;
  notes: string | null;
  internalNotes?: string | null;
  ownerHrManagerId: string;
  teamUserIds: string[];
  createdBy: string;
  createdAt: string;
  timestamp: string;
  submittedAt: string;
  totalProfiles?: number;
  activeProfiles?: number;
  totalOpenings?: number;
  candidatesSubmitted?: number;
  interviewedCount?: number;
  selectedCount?: number;
  positionsFilled?: number;
  remainingOpenings?: number;
}

export interface JobScreeningQuestion {
  questionId: string;
  prompt: string;
  required: boolean;
  expectedAnswerHint?: string | null;
}

export interface JobJdDocumentInfo {
  versionNumber: number;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  uploadedAt: string;
  isCurrent: boolean;
}

export interface JobOpeningHistoryEntry {
  previousCount: number | null;
  nextCount: number | null;
  changedBy: string;
  changedAt: string;
  reason?: string | null;
}

export interface RecruitmentJob {
  _id: string;
  id?: string;
  jobCode: string;
  clientId: string;
  clientName?: string | null;
  clientCode?: string | null;
  title: string | null;
  department: string | null;
  jobType?: string | null;
  employmentType?: string | null;
  location: string | null;
  summary?: string | null;
  description?: string | null;
  experienceMin: number | null;
  experienceMax: number | null;
  skills: string[];
  preferredSkills?: string[];
  requiredQualification?: string | null;
  ctcMin: number | null;
  ctcMax: number | null;
  currency: string;
  salaryPeriod?: string | null;
  openingsCount: number | null;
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
  priority: RecruitmentPriority;
  workMode: WorkModePreference | null;
  status: RecruitmentJobStatus;
  instructions: string | null;
  screeningQuestions: JobScreeningQuestion[];
  jdDocuments?: JobJdDocumentInfo[];
  openingHistory?: JobOpeningHistoryEntry[];
  assignedHrManagerId: string;
  candidatesSubmitted?: number;
  candidatesJoined?: number;
  candidatesInterviewed?: number;
  remainingOpenings?: number;
  assignedTasksCount?: number;
  isEligibleForApplication?: boolean;
  createdBy: string;
  createdAt: string;
  timestamp: string;
  submittedAt: string;
}

export interface RecruitmentClientDetailBundle {
  client: RecruitmentClient;
  metrics: {
    totalProfiles: number;
    totalOpenings: number;
    candidatesSubmitted: number;
    inScreening: number;
    shortlisted: number;
    interviewed: number;
    selected: number;
    offersReleased: number;
    positionsFilled: number;
    remainingOpenings: number;
  };
  jobs: RecruitmentJob[];
  recentApplications: Array<{
    id: string;
    applicationCode: string;
    candidateId: string;
    jobId: string;
    stage: ApplicationStage;
    source: CandidateSource;
    assignedExecutiveId: string | null;
    lastContactedAt: string | null;
    createdAt: string;
    submittedAt: string;
  }>;
}

export interface RecruitmentTaskAttachment {
  attachmentId: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  description?: string | null;
  uploadedBy: string;
  uploadedByName?: string | null;
  uploadedAt: string;
}

export interface RecruitmentTask {
  _id: string;
  id: string;
  taskCode: string;
  title?: string | null;
  description?: string | null;
  clientId: string;
  jobId: string;
  hrManagerId: string;
  hrManagerName?: string | null;
  createdByName?: string | null;
  assignedExecutiveIds: string[];
  assignedExecutives?: Array<{ id: string; name: string | null }>;
  assignedAt?: string | null;
  candidateTarget: number;
  achievedCount?: number;
  achievedUniqueCandidates?: number;
  totalApplicationsCount?: number;
  remainingCount?: number;
  progressPercent?: number;
  progressBreakdown?: {
    totalSubmitted: number;
    uniqueCandidates: number;
    pendingReview: number;
    shortlisted: number;
    rejected: number;
    joined: number;
    jobOpenings: number;
    remainingOpenings: number;
  };
  deadline: string;
  priority: RecruitmentPriority;
  instructions: string | null;
  attachments?: RecruitmentTaskAttachment[];
  status: RecruitmentTaskStatus;
  client?: Partial<RecruitmentClient> & {
    id?: string;
    name: string | null;
    clientCode: string;
  } | null;
  job?: Partial<RecruitmentJob> & {
    id?: string;
    title: string | null;
    jobCode: string;
  } | null;
  createdBy: string;
  createdAt: string;
  timestamp: string;
  submittedAt: string;
}

export interface RecruitmentTaskDetailBundle {
  task: RecruitmentTask;
  candidates: CandidateApplication[];
}

export interface CandidateMaster {
  _id: string;
  id?: string;
  candidateCode: string;
  name: string | null;
  mobile: string | null;
  alternateMobile: string | null;
  email: string | null;
  location: string | null;
  preferredLocation: string | null;
  qualification: string | null;
  totalExperience: number | null;
  relevantExperience: number | null;
  currentCompany: string | null;
  currentDesignation: string | null;
  skills: string[];
  createdBy: string;
  createdAt: string;
  timestamp: string;
  submittedAt: string;
  lastContactedAt: string | null;
  applicationsCount?: number;
}

export interface ResumeVersionInfo {
  versionNumber: number;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  uploadedAt: string;
  isCurrent: boolean;
}

export interface ApplicationScreeningInfo {
  technicalSkills: string | null;
  relevantExperience: number | null;
  projectExperience: string | null;
  communicationAssessment: string | null;
  jobMatch: string | null;
  candidateInterest: CandidateInterest | null;
  screeningNotes: string | null;
  screeningResult: ScreeningResult;
  notSuitableReason: string | null;
  questionAnswers: Array<{ questionId: string; prompt: string; answer: string }>;
  screenedBy: string | null;
  screenedAt: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewRemarks: string | null;
}

export interface ApplicationShortlistInfo {
  decision: ShortlistDecision;
  notes: string | null;
  matchingSkills: string[];
  relevantExperience: number | null;
  expectedInterviewRound: InterviewRound | null;
  recommendedBy: string | null;
  recommendedAt: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewRemarks: string | null;
}

export interface CandidateApplication {
  id: string;
  _id?: string;
  applicationCode: string;
  candidateId: string;
  clientId: string;
  jobId: string;
  taskId: string | null;
  assignedHrManagerId: string;
  assignedExecutiveId: string | null;
  source: CandidateSource;
  stage: ApplicationStage;
  currentCtc: number | null;
  expectedCtc: number | null;
  negotiable: boolean;
  noticePeriodDays: number | null;
  noticePeriodType: NoticePeriodType | null;
  lastWorkingDate: string | null;
  relocation: boolean;
  preferredWorkMode: WorkModePreference | null;
  reasonForJobChange: string | null;
  remarks?: string | null;
  createdByName?: string | null;
  assignedExecutiveName?: string | null;
  latestCallStatus: CallOutcomeStatus | null;
  candidateInterest: CandidateInterest | null;
  callAttemptsCount: number;
  lastContactedAt: string | null;
  createdBy: string;
  createdAt: string;
  timestamp: string;
  submittedAt: string;
  rejectionReason: string | null;
  screening?: ApplicationScreeningInfo;
  shortlist?: ApplicationShortlistInfo;
  resumeVersions: ResumeVersionInfo[];
  candidate?: CandidateMaster | null;
  client?: { id: string; name: string; clientCode: string } | null;
  job?: {
    id: string;
    title: string;
    jobCode: string;
    location?: string | null;
    screeningQuestions?: JobScreeningQuestion[];
  } | null;
  task?: {
    id: string;
    taskCode: string;
    title?: string | null;
    candidateTarget: number;
    status: RecruitmentTaskStatus;
  } | null;
  stageHistory?: Array<{
    fromStage: ApplicationStage | null;
    toStage: ApplicationStage;
    changedBy: string;
    changedAt: string;
    remarks?: string | null;
  }>;
  assignmentHistory?: Array<{
    fromExecutiveId: string | null;
    toExecutiveId: string;
    assignedBy: string;
    assignedAt: string;
    reason?: string | null;
  }>;
}

export interface CallRateLimitStatus {
  maxCalls: number;
  windowSeconds: number;
  cooldownSeconds: number;
  activeCount: number;
  remainingCalls: number;
  isInCooldown: boolean;
  remainingCooldownSeconds: number;
  nextSlotAvailableInSeconds?: number;
}

export interface RecruitmentCallAttempt {
  id: string;
  callAttemptCode: string;
  candidateId: string;
  applicationId: string;
  executiveId: string;
  callStatus: CallOutcomeStatus;
  candidateInterest: CandidateInterest;
  remarks: string | null;
  rejectionReason: string | null;
  nextAction: string | null;
  followUpDateTime: string | null;
  followupId: string | null;
  createdBy: string;
  createdAt: string;
  timestamp: string;
  submittedAt: string;
}

export interface RecruitmentInterview {
  id: string;
  interviewCode: string;
  candidateId: string;
  applicationId: string;
  clientId: string;
  jobId: string;
  round: InterviewRound;
  scheduledAt: string;
  mode: InterviewMode;
  interviewerName: string | null;
  interviewerEmail: string | null;
  status: InterviewStatus;
  result: InterviewResult;
  feedback: string | null;
  nextRoundSuggested: InterviewRound | null;
  rescheduleHistory: Array<{
    previousScheduledAt: string;
    newScheduledAt: string;
    reason?: string | null;
    changedBy: string;
    changedAt: string;
  }>;
  createdBy: string;
  createdAt: string;
  timestamp: string;
  submittedAt: string;
}

export interface CandidateFollowupHistoryEntry {
  action: "CREATED" | "RESCHEDULED" | "UPDATED" | "COMPLETED" | "CANCELLED" | "REASSIGNED";
  fromStatus?: CandidateFollowupStatus | null;
  toStatus?: CandidateFollowupStatus | null;
  previousScheduledAt?: string | null;
  newScheduledAt?: string | null;
  fromOwnerId?: string | null;
  toOwnerId?: string | null;
  fromOwnerName?: string | null;
  toOwnerName?: string | null;
  remarks?: string | null;
  nextAction?: string | null;
  changedBy: string;
  changedByName?: string | null;
  changedAt: string;
}

export interface RecruitmentCandidateFollowup {
  id: string;
  followupCode: string;
  candidateId: string;
  applicationId: string;
  ownerId?: string;
  ownerUserId?: string;
  ownerName?: string | null;
  scheduledAt: string;
  reason: string;
  nextAction: string | null;
  rescheduleReason?: string | null;
  status: CandidateFollowupStatus;
  completionRemarks: string | null;
  completedAt: string | null;
  bucket?: "PENDING" | "DUE_TODAY" | "UPCOMING" | "OVERDUE" | "COMPLETED" | "CANCELLED";
  computedBucket?: "PENDING" | "DUE_TODAY" | "UPCOMING" | "OVERDUE" | "COMPLETED" | "CANCELLED";
  application?: {
    id: string;
    applicationCode: string;
    stage: ApplicationStage;
    taskId: string | null;
  } | null;
  candidate?: {
    id: string;
    candidateCode: string;
    name: string | null;
    mobile: string | null;
    email?: string | null;
  } | null;
  client?: { id: string; name: string | null; clientCode: string } | null;
  job?: { id: string; title: string | null; jobCode: string } | null;
  history?: CandidateFollowupHistoryEntry[];
  createdBy: string;
  createdByName?: string | null;
  createdAt: string;
  timestamp: string;
  submittedAt: string;
}

export interface InternalFollowupConversationEntry {
  entryId: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  message: string;
  isInternalNote: boolean;
  responseStatus: ManagerResponseStatus | null;
  statusFrom: InternalFollowupStatus | null;
  statusTo: InternalFollowupStatus | null;
  timestamp: string;
}

export interface InternalFollowupRequest {
  id: string;
  _id?: string;
  requestCode: string;
  candidateId: string;
  applicationId: string;
  clientId: string;
  jobId: string;
  interviewId: string | null;
  requestedByExecutiveId: string;
  assignedHrManagerId: string;
  requestedByName?: string | null;
  assignedHrManagerName?: string | null;
  reopenedReason?: string | null;
  requestCategory: InternalFollowupCategory;
  priority: RecruitmentPriority;
  requestMessage: string;
  requestedDueDate: string | null;
  slaDueAt: string | null;
  slaBreached: boolean;
  escalatedAt: string | null;
  status: InternalFollowupStatus;
  latestResponse: {
    responseStatus: ManagerResponseStatus;
    clientFeedback: string | null;
    rejectionReason: string | null;
    interviewFeedback: string | null;
    offerDetails: string | null;
    expectedNextUpdateDate: string | null;
    managerRemarks: string | null;
    isVerifiedClientUpdate: boolean;
    respondedBy: string;
    respondedByName: string;
    submittedAt: string;
  } | null;
  history: InternalFollowupConversationEntry[];
  createdBy: string;
  createdAt: string;
  timestamp: string;
  submittedAt: string;
  application?: { id: string; applicationCode: string; stage: ApplicationStage } | null;
  candidate?: { id: string; candidateCode: string; name: string; mobile: string } | null;
  client?: { id: string; name: string; clientCode?: string } | null;
  job?: { id: string; title: string; jobCode?: string } | null;
  isOverdue?: boolean;
  isDueToday?: boolean;
}

export interface ManagerFollowupHistoryEntry {
  entryId: string;
  actionType: string;
  actorId: string;
  actorName?: string | null;
  remarks?: string | null;
  fromExecutiveId?: string | null;
  toExecutiveId?: string | null;
  fromExecutiveName?: string | null;
  toExecutiveName?: string | null;
  statusFrom?: ManagerFollowupStatus | null;
  statusTo?: ManagerFollowupStatus | null;
  timestamp: string;
}

export interface ManagerFollowupAssignment {
  id: string;
  _id?: string;
  followupCode: string;
  candidateId: string;
  applicationId: string;
  taskId: string | null;
  assignedExecutiveId: string;
  assignedByHrManagerId: string;
  assignedByManagerId?: string;
  assignedExecutiveName?: string | null;
  assignedByManagerName?: string | null;
  category: ManagerFollowupCategory;
  instructions: string;
  priority: RecruitmentPriority;
  dueAt: string;
  status: ManagerFollowupStatus;
  completionRemarks: string | null;
  nextAction: string | null;
  completedAt: string | null;
  reopenedReason?: string | null;
  submittedAt: string;
  createdAt: string;
  timestamp: string;
  history?: ManagerFollowupHistoryEntry[];
  bucket?: string;
  computedBucket?: string;
  application?: { id: string; applicationCode: string; stage: ApplicationStage } | null;
  candidate?: { id: string; candidateCode: string; name: string; mobile: string } | null;
  client?: { id: string; name: string; clientCode?: string } | null;
  job?: { id: string; title: string; jobCode?: string } | null;
  isOverdue?: boolean;
  isDueToday?: boolean;
}

export interface ParsedImportPreview {
  headers: string[];
  rows: Array<Record<string, string>>;
  totalRows: number;
}

export interface ImportBatchResult {
  _id?: string;
  id?: string;
  batchCode: string;
  fileName: string;
  fileType: "CSV" | "XLSX";
  totalRows: number;
  validRows?: number;
  importedCount: number;
  duplicateCount: number;
  failedCount: number;
  createdAt: string;
  submittedAt: string;
  deduplicated?: boolean;
  rowResults: Array<{
    rowNumber: number;
    candidateName: string;
    mobile: string;
    email?: string | null;
    status: "IMPORTED" | "DUPLICATE" | "FAILED";
    errorReason?: string | null;
    candidateId?: string | null;
    applicationId?: string | null;
  }>;
}

export interface CandidateNote {
  id: string;
  _id?: string;
  noteCode: string;
  candidateId: string;
  applicationId: string;
  clientId: string;
  jobId: string;
  note: string | null;
  noteType: CandidateNoteType;
  createdBy: string;
  createdByName: string;
  updatedBy?: string | null;
  updatedByName?: string | null;
  submittedAt: string;
  timestamp: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CandidateSubmissionRateLimitStatus {
  maxSubmissions: number;
  windowSeconds: number;
  cooldownSeconds: number;
  activeCount: number;
  remainingSubmissions: number;
  blocked: boolean;
  retryAfterSeconds: number;
  cooldownExpiresAt: string | null;
  nextSlotAvailableInSeconds: number;
}

export interface ApplicationDetailBundle {
  application: CandidateApplication;
  otherApplicationsForCandidate: Array<{
    id: string;
    applicationCode: string;
    jobId: string;
    jobTitle?: string | null;
    clientId: string;
    clientName?: string | null;
    stage: ApplicationStage;
    lastContactedAt: string | null;
    createdAt: string;
  }>;
  callAttempts: RecruitmentCallAttempt[];
  notes: CandidateNote[];
  interviews: RecruitmentInterview[];
  candidateFollowups: RecruitmentCandidateFollowup[];
  internalFollowupRequests: InternalFollowupRequest[];
  managerFollowupAssignments: ManagerFollowupAssignment[];
  callRateLimitStatus: CallRateLimitStatus;
  submissionRateLimitStatus?: CandidateSubmissionRateLimitStatus;
}

export interface ClientHiringProgressRow {
  clientId: string;
  clientCode: string;
  clientName: string | null;
  industry: string | null;
  contactPerson: string | null;
  status: RecruitmentClientStatus;
  profilesCount: number;
  totalOpenings: number;
  candidatesSubmitted: number;
  interviewedCount: number;
  selectedCount: number;
  joinedCount: number;
  remainingOpenings: number;
}

export interface JobHiringProgressRow {
  jobId: string;
  jobCode: string;
  title: string | null;
  clientId: string;
  clientName: string | null;
  status: RecruitmentJobStatus;
  priority: RecruitmentPriority;
  location: string | null;
  openingsCount: number | null;
  candidatesSubmitted: number;
  inScreening: number;
  shortlisted: number;
  interviewed: number;
  selected: number;
  offered: number;
  joined: number;
  remainingOpenings: number;
  expectedCompletionDate: string | null;
  isOverdue: boolean;
  hasAssignedTask: boolean;
}

export interface RecruitmentDashboardReport {
  overview: {
    totalClients: number;
    activeClients: number;
    activeJobs: number;
    totalJobProfiles: number;
    totalOpenings: number;
    totalUniqueCandidates: number;
    totalApplications: number;
    candidatesSubmitted: number;
    managerUploadCount: number;
    executiveSourcedCount: number;
    successfulCallSubmissions: number;
    callsConnected: number;
    callsNoAnswer: number;
    callsNotInterested: number;
    interestedCandidates: number;
    candidatesInScreening: number;
    screeningCompleted: number;
    shortlisted: number;
    candidatesShortlisted: number;
    interviewsTotal: number;
    interviewsScheduled: number;
    selected: number;
    selectedCandidates: number;
    offersReleased: number;
    joined: number;
    candidatesJoined: number;
    remainingOpenings: number;
    overdueRequirements: number;
    pendingCandidateFollowups: number;
    overdueCandidateFollowups: number;
    pendingInternalRequests: number;
    overdueManagerResponses: number;
    managerFollowupAssignmentsOpen: number;
    managerFollowupAssignmentsCompleted: number;
    avgInternalResponseHours: number;
    slaCompliancePercent: number;
  };
  clientHiringProgress: ClientHiringProgressRow[];
  jobHiringProgress: JobHiringProgressRow[];
  upcomingDeadlines: JobHiringProgressRow[];
  overdueJobRequirements: JobHiringProgressRow[];
  unassignedJobProfiles: JobHiringProgressRow[];
  profilesWithoutSubmissions: JobHiringProgressRow[];
  upcomingInterviews: Array<{
    id: string;
    interviewCode: string;
    applicationId: string;
    clientId: string;
    jobId: string;
    round: InterviewRound;
    mode: InterviewMode;
    scheduledAt: string;
    interviewerName: string | null;
    status: InterviewStatus;
  }>;
  offersPendingJoining: Array<{
    id: string;
    applicationCode: string;
    candidateId: string;
    clientId: string;
    jobId: string;
    stage: ApplicationStage;
    offerDetails: string | null;
  }>;
  executivePerformance: Array<{
    executiveId: string;
    uniqueCandidates: number;
    totalApplications: number;
    callsSubmitted: number;
    interviewed: number;
    selected: number;
    joined: number;
  }>;
  tasksByStatus: Array<{ status: RecruitmentTaskStatus; count: number }>;
  executiveActivity: Array<{
    executiveId: string;
    callStatus: CallOutcomeStatus;
    count: number;
  }>;
  jobWiseProgress: Array<{ jobId: string; stage: ApplicationStage; count: number }>;
  clientWiseSelection: Array<{
    clientId: string;
    stage: ApplicationStage;
    count: number;
  }>;
}

export interface RecruitmentAuditTimelineEntry {
  id: string;
  actorId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  action: string;
  targetId: string | null;
  targetModel: string | null;
  details: Record<string, unknown>;
  createdAt: string | null;
}
