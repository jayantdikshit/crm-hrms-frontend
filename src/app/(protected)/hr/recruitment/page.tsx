"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Briefcase,
  Building2,
  CalendarClock,
  CheckSquare,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  MessageSquare,
  Paperclip,
  Pencil,
  PhoneCall,
  Plus,
  Power,
  RefreshCw,
  Search,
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
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import {
  assignApplication,
  assignRecruitmentTaskExecutives,
  bulkAssignApplications,
  changeRecruitmentTaskStatus,
  createRecruitmentTask,
  createCandidateFollowup,
  deleteRecruitmentClient,
  deleteRecruitmentJob,
  exportApplicationsCsv,
  listApplications,
  listCandidateFollowups,
  listCandidatesMaster,
  listCrmCompaniesForLink,
  listInternalFollowupRequests,
  listInterviews,
  listManagerFollowups,
  listRecruiters,
  listRecruitmentClients,
  listRecruitmentImportHistory,
  listRecruitmentJobs,
  listRecruitmentTasks,
  getCallRateLimitStatus,
  getCandidateSubmissionRateLimitStatus,
  getJobJdSignedDownloadUrl,
  getRecruitmentAuditTimeline,
  getRecruitmentDashboardReport,
  getRecruitmentSettings,
  getResumeSignedDownloadUrl,
  updateRecruitmentClient,
  uploadRecruitmentTaskAttachment,
} from "@/features/hr/recruitment/recruitmentService";
import { CallingOutcomeModal, formatMmSs } from "@/features/hr/recruitment/components/CallingOutcomeModal";
import {
  InternalFollowupDetailDialog,
  RequestManagerUpdateModal,
} from "@/features/hr/recruitment/components/InternalFollowupModals";
import {
  AssignManagerFollowupModal,
  ManagerFollowupActionDialog,
} from "@/features/hr/recruitment/components/ManagerFollowupModals";
import { ImportCandidatesModal } from "@/features/hr/recruitment/components/ImportCandidatesModal";
import { RecruitmentReportsTab } from "@/features/hr/recruitment/components/RecruitmentReportsTab";
import { AddCandidateModal } from "@/features/hr/recruitment/components/AddCandidateModal";
import { CandidateFollowupActionModal } from "@/features/hr/recruitment/components/CandidateFollowupModal";
import { ClientFormModal } from "@/features/hr/recruitment/components/ClientFormModal";
import { ClientDetailModal } from "@/features/hr/recruitment/components/ClientDetailModal";
import { JobRequirementModal } from "@/features/hr/recruitment/components/JobRequirementModal";
import { TaskDetailModal } from "@/features/hr/recruitment/components/TaskDetailModal";
import type {
  CandidateApplication,
  InternalFollowupRequest,
  ManagerFollowupAssignment,
  RecruitmentCandidateFollowup,
  RecruitmentClient,
  RecruitmentJob,
  RecruitmentPriority,
  RecruitmentTask,
  RecruitmentTaskStatus,
} from "@/features/hr/recruitment/types";

type WorkspaceTab =
  | "overview"
  | "clients-jobs"
  | "tasks"
  | "candidates"
  | "interviews"
  | "internal-requests"
  | "assigned-followups"
  | "reports";

const VALID_WORKSPACE_TABS: ReadonlySet<string> = new Set([
  "overview",
  "clients-jobs",
  "tasks",
  "candidates",
  "interviews",
  "internal-requests",
  "assigned-followups",
  "reports",
]);

export default function RecruitmentWorkspacePage() {
  return (
    <React.Suspense fallback={null}>
      <RecruitmentWorkspaceContent />
    </React.Suspense>
  );
}

function RecruitmentWorkspaceContent() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const { user, isSuperAdmin, hasPermission, hasAnyPermission } = useAuth();
  const [activeTab, setActiveTab] = React.useState<WorkspaceTab>("overview");
  const [searchTerm, setSearchTerm] = React.useState("");
  const [sourceFilter, setSourceFilter] = React.useState("");
  const [stageFilter, setStageFilter] = React.useState("");
  const [internalBucket, setInternalBucket] = React.useState("ALL");
  const [mfaBucket, setMfaBucket] = React.useState("ALL");
  const [candFollowupBucket, setCandFollowupBucket] = React.useState("ALL");
  const [selectedCandFollowup, setSelectedCandFollowup] =
    React.useState<RecruitmentCandidateFollowup | null>(null);
  const [showScheduleCandFollowup, setShowScheduleCandFollowup] =
    React.useState(false);
  const [newCfAppId, setNewCfAppId] = React.useState("");
  const [newCfAt, setNewCfAt] = React.useState("");
  const [newCfReason, setNewCfReason] = React.useState("");
  const [newCfNextAction, setNewCfNextAction] = React.useState("");
  const [creatingCf, setCreatingCf] = React.useState(false);

  // Clients & Jobs filter/pagination state
  const [clientSearchFilter, setClientSearchFilter] = React.useState("");
  const [clientStatusFilter, setClientStatusFilter] = React.useState("");
  const [clientIndustryFilter, setClientIndustryFilter] = React.useState("");
  const [clientSortBy, setClientSortBy] = React.useState("createdAt");
  const [clientSortOrder, setClientSortOrder] = React.useState<"asc" | "desc">("desc");
  const [clientPage, setClientPage] = React.useState(1);
  const [jobClientFilter, setJobClientFilter] = React.useState("");

  // Modals state
  const [showAddCandidate, setShowAddCandidate] = React.useState(false);
  const [prefilledCandidateTask, setPrefilledCandidateTask] =
    React.useState<RecruitmentTask | null>(null);
  const [viewTaskId, setViewTaskId] = React.useState<string | null>(null);
  const [showImportModal, setShowImportModal] = React.useState(false);
  const [callApp, setCallApp] = React.useState<CandidateApplication | null>(null);
  const [selectedInternalReq, setSelectedInternalReq] =
    React.useState<InternalFollowupRequest | null>(null);
  const [selectedManagerFollowup, setSelectedManagerFollowup] =
    React.useState<ManagerFollowupAssignment | null>(null);
  const [showPickInternalApp, setShowPickInternalApp] = React.useState(false);
  const [showRequestManagerModal, setShowRequestManagerModal] =
    React.useState(false);
  const [quickInternalAppId, setQuickInternalAppId] = React.useState("");
  const [showPickMfaApp, setShowPickMfaApp] = React.useState(false);
  const [showAssignMfaModal, setShowAssignMfaModal] = React.useState(false);
  const [quickMfaAppId, setQuickMfaAppId] = React.useState("");

  const [clientModalOpen, setClientModalOpen] = React.useState(false);
  const [editingClient, setEditingClient] = React.useState<RecruitmentClient | null>(null);
  const [viewClientId, setViewClientId] = React.useState<string | null>(null);
  const [jobModalOpen, setJobModalOpen] = React.useState(false);
  const [editingJob, setEditingJob] = React.useState<RecruitmentJob | null>(null);
  const [defaultJobClientId, setDefaultJobClientId] = React.useState("");
  const [deleteTarget, setDeleteTarget] = React.useState<{
    type: "client" | "job";
    id: string;
    label: string;
  } | null>(null);
  const [deletingTarget, setDeletingTarget] = React.useState(false);

  // Bulk assign selection
  const [selectedAppIds, setSelectedAppIds] = React.useState<string[]>([]);
  const [bulkExecId, setBulkExecId] = React.useState("");

  const [showCreateTask, setShowCreateTask] = React.useState(false);
  const [taskTitle, setTaskTitle] = React.useState("");
  const [taskDescription, setTaskDescription] = React.useState("");
  const [taskClientId, setTaskClientId] = React.useState("");
  const [taskJobId, setTaskJobId] = React.useState("");
  const [taskTarget, setTaskTarget] = React.useState("20");
  const [taskDeadline, setTaskDeadline] = React.useState("");
  const [taskPriority, setTaskPriority] = React.useState<RecruitmentPriority>("HIGH");
  const [taskExecId, setTaskExecId] = React.useState("");
  const [taskInstructions, setTaskInstructions] = React.useState("");
  const [pendingTaskFiles, setPendingTaskFiles] = React.useState<
    Array<{ file: File; description: string }>
  >([]);
  const [creatingTask, setCreatingTask] = React.useState(false);

  // Permissions
  const canCreateClient = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_CLIENTS_CREATE);
  const canEditClient = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_CLIENTS_UPDATE);
  const canManageClient = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_CLIENTS_MANAGE);
  const canDeleteClient = canManageClient || canEditClient;
  const canCreateJob = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_JOBS_CREATE);
  const canEditJob = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_JOBS_UPDATE);
  const canDeleteJob =
    isSuperAdmin ||
    hasAnyPermission(
      PERMISSIONS.RECRUITMENT_JOBS_CLOSE,
      PERMISSIONS.RECRUITMENT_JOBS_UPDATE,
    );
  const canCreateTask = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_TASKS_CREATE);
  const canAssignTask = isSuperAdmin || hasAnyPermission(PERMISSIONS.RECRUITMENT_TASKS_ASSIGN, PERMISSIONS.RECRUITMENT_TASKS_REASSIGN);
  const canCreateCandidate = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_CANDIDATES_CREATE);
  const canImportCandidates = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_CANDIDATES_IMPORT);
  const canExportCandidates = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_CANDIDATES_EXPORT);
  const canAssignCandidate = isSuperAdmin || hasAnyPermission(PERMISSIONS.RECRUITMENT_ASSIGNMENTS_CREATE, PERMISSIONS.RECRUITMENT_ASSIGNMENTS_REASSIGN);
  const canBulkAssign = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_ASSIGNMENTS_BULK);
  const canSubmitCall = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_CALLING_SUBMIT);
  const canCreateInternalReq =
    isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_INTERNAL_FOLLOWUPS_CREATE);
  const canRespondInternal = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_INTERNAL_FOLLOWUPS_RESPOND);
  const canReassignInternal = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_INTERNAL_FOLLOWUPS_REASSIGN);
  const canReopenInternal = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_INTERNAL_FOLLOWUPS_REOPEN);
  const canCloseInternal = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_INTERNAL_FOLLOWUPS_CLOSE);
  const canAssignMfa =
    isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_FOLLOWUPS_ASSIGN);
  const canCompleteMfa = isSuperAdmin || hasAnyPermission(PERMISSIONS.RECRUITMENT_FOLLOWUPS_COMPLETE, PERMISSIONS.RECRUITMENT_FOLLOWUPS_UPDATE);
  const canCreateFollowup = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_FOLLOWUPS_CREATE);
  const canReopenMfa = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_FOLLOWUPS_ASSIGN);
  const canReassignMfa = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_FOLLOWUPS_REASSIGN);
  const canViewAudit = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_AUDIT_VIEW);
  const canManageSettings = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_SETTINGS_MANAGE);
  const canAccessClientsJobs =
    isSuperAdmin ||
    hasAnyPermission(
      PERMISSIONS.RECRUITMENT_CLIENTS_VIEW,
      PERMISSIONS.RECRUITMENT_CLIENTS_CREATE,
      PERMISSIONS.RECRUITMENT_CLIENTS_UPDATE,
      PERMISSIONS.RECRUITMENT_CLIENTS_MANAGE,
      PERMISSIONS.RECRUITMENT_JOBS_VIEW,
      PERMISSIONS.RECRUITMENT_JOBS_CREATE,
      PERMISSIONS.RECRUITMENT_JOBS_UPDATE,
    );
  const canManageTaskAttachments = isSuperAdmin || canCreateTask || canAssignTask;
  const canUploadResume =
    isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_RESUME_UPLOAD);
  const canDownloadResume =
    isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_RESUME_DOWNLOAD);

  // Queries
  const reportQuery = useQuery({
    queryKey: ["recruitment", "report", user?.id],
    queryFn: getRecruitmentDashboardReport,
  });
  const recruitersQuery = useQuery({
    queryKey: ["recruitment", "recruiters", user?.id],
    queryFn: listRecruiters,
  });
  const clientsQuery = useQuery({
    queryKey: ["recruitment", "clients", user?.id],
    queryFn: () => listRecruitmentClients({ limit: 100 }),
    enabled: canAccessClientsJobs,
  });
  const clientsTableQuery = useQuery({
    queryKey: [
      "recruitment",
      "clients-table",
      clientPage,
      clientSearchFilter,
      clientStatusFilter,
      clientIndustryFilter,
      clientSortBy,
      clientSortOrder,
      user?.id,
    ],
    queryFn: () =>
      listRecruitmentClients({
        page: clientPage,
        limit: 15,
        search: clientSearchFilter.trim() || undefined,
        status: clientStatusFilter || undefined,
        industry: clientIndustryFilter.trim() || undefined,
        sortBy: clientSortBy,
        sortOrder: clientSortOrder,
      }),
    enabled: canAccessClientsJobs && activeTab === "clients-jobs",
  });
  const jobsQuery = useQuery({
    queryKey: ["recruitment", "jobs", user?.id],
    queryFn: () => listRecruitmentJobs({ limit: 100 }),
    enabled: canAccessClientsJobs,
  });
  const tasksQuery = useQuery({
    queryKey: ["recruitment", "tasks", user?.id],
    queryFn: () => listRecruitmentTasks({ limit: 100 }),
  });
  const appsQuery = useQuery({
    queryKey: ["recruitment", "applications", searchTerm, sourceFilter, stageFilter, user?.id],
    queryFn: () =>
      listApplications({
        limit: 50,
        search: searchTerm.trim() || undefined,
        source: sourceFilter || undefined,
        stage: stageFilter || undefined,
      }),
  });
  const candidatesQuery = useQuery({
    queryKey: ["recruitment", "candidates", user?.id],
    queryFn: () => listCandidatesMaster({ limit: 100 }),
  });
  const rateLimitQuery = useQuery({
    queryKey: ["recruitment", "call-rate-limit", user?.id],
    queryFn: getCallRateLimitStatus,
    enabled:
      isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_CALLING_VIEW),
    refetchInterval: 15000,
  });
  const submissionRateQuery = useQuery({
    queryKey: ["recruitment", "candidate-submission-rate-limit", user?.id],
    queryFn: getCandidateSubmissionRateLimitStatus,
    enabled: canCreateCandidate,
    refetchInterval: 15000,
  });
  const [headerSubmissionCooldownSec, setHeaderSubmissionCooldownSec] =
    React.useState(0);
  const subCooldownUntilRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    const s = submissionRateQuery.data;
    if (!s) return;
    if (s.blocked && s.retryAfterSeconds > 0) {
      const targetMs = s.cooldownExpiresAt
        ? new Date(s.cooldownExpiresAt).getTime()
        : Date.now() + s.retryAfterSeconds * 1000;
      subCooldownUntilRef.current = targetMs;
      setHeaderSubmissionCooldownSec(
        Math.max(1, Math.ceil((targetMs - Date.now()) / 1000)),
      );
    } else {
      subCooldownUntilRef.current = null;
      setHeaderSubmissionCooldownSec(0);
    }
  }, [submissionRateQuery.data]);

  React.useEffect(() => {
    if (!submissionRateQuery.data?.blocked) return;
    const id = window.setInterval(() => {
      const target = subCooldownUntilRef.current;
      if (!target) return;
      const rem = Math.ceil((target - Date.now()) / 1000);
      if (rem > 0) {
        setHeaderSubmissionCooldownSec(rem);
      } else {
        setHeaderSubmissionCooldownSec(0);
        subCooldownUntilRef.current = null;
        void submissionRateQuery.refetch();
      }
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submissionRateQuery.data?.blocked]);
  const interviewsQuery = useQuery({
    queryKey: ["recruitment", "interviews", user?.id],
    queryFn: () => listInterviews({ limit: 50 }),
    enabled:
      activeTab === "interviews" &&
      (isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_INTERVIEWS_VIEW)),
  });
  const candFollowupsQuery = useQuery({
    queryKey: ["recruitment", "candidate-followups", candFollowupBucket, user?.id],
    queryFn: () =>
      listCandidateFollowups({
        limit: 50,
        bucket: candFollowupBucket === "ALL" ? undefined : candFollowupBucket,
      }),
    enabled:
      activeTab === "interviews" &&
      (isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_FOLLOWUPS_VIEW)),
  });
  const internalReqQuery = useQuery({
    queryKey: ["recruitment", "internal-followups", internalBucket, user?.id],
    queryFn: () =>
      listInternalFollowupRequests({
        limit: 50,
        bucket: internalBucket === "ALL" ? undefined : internalBucket,
      }),
    enabled:
      isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_INTERNAL_FOLLOWUPS_VIEW),
  });
  const managerFollowupsQuery = useQuery({
    queryKey: ["recruitment", "manager-followups", mfaBucket, user?.id],
    queryFn: () =>
      listManagerFollowups({
        limit: 50,
        bucket: mfaBucket === "ALL" ? undefined : mfaBucket,
      }),
    enabled: isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_FOLLOWUPS_VIEW),
  });
  const importHistoryQuery = useQuery({
    queryKey: ["recruitment", "import-history", user?.id],
    queryFn: listRecruitmentImportHistory,
    enabled: canImportCandidates && activeTab === "candidates",
  });
  const crmCompaniesQuery = useQuery({
    queryKey: ["recruitment", "crm-companies", user?.id],
    queryFn: () => listCrmCompaniesForLink(),
    enabled: canCreateClient && clientModalOpen,
  });
  const timelineQuery = useQuery({
    queryKey: ["recruitment", "audit-timeline", user?.id],
    queryFn: () => getRecruitmentAuditTimeline(50),
    enabled: canViewAudit && activeTab === "reports",
  });
  const settingsQuery = useQuery({
    queryKey: ["recruitment", "settings", user?.id],
    queryFn: getRecruitmentSettings,
    enabled: canManageSettings && activeTab === "reports",
  });

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["recruitment"] });
    void queryClient.invalidateQueries({ queryKey: ["crm-activity-notifications"] });
  };

  const recruiters = React.useMemo(
    () => recruitersQuery.data ?? [],
    [recruitersQuery.data],
  );
  const managersList = recruiters.filter((r) =>
    r.roleKeys.some((k) =>
      ["hr-manager", "hr_manager", "hr", "super-admin", "admin"].includes(
        k.trim().toLowerCase(),
      ),
    ),
  );
  const rawExecutivesList = recruiters.filter(
    (r) =>
      r.roleKeys.some((k) =>
        ["hr-executive", "hr_executive"].includes(k.trim().toLowerCase()),
      ) ||
      r.roleKeys.length === 0 ||
      isSuperAdmin,
  );
  const executivesList =
    rawExecutivesList.length > 0 ? rawExecutivesList : recruiters;
  const clients = React.useMemo(
    () => clientsQuery.data?.data ?? [],
    [clientsQuery.data?.data],
  );
  const jobs = jobsQuery.data?.data ?? [];
  const tasks = tasksQuery.data?.data ?? [];
  const apps = appsQuery.data?.data ?? [];
  const candidatesMaster = candidatesQuery.data?.data ?? [];
  const internalReqs = React.useMemo(
    () => internalReqQuery.data?.data ?? [],
    [internalReqQuery.data?.data],
  );
  const managerFollowups = React.useMemo(
    () => managerFollowupsQuery.data?.data ?? [],
    [managerFollowupsQuery.data?.data],
  );
  const ov = reportQuery.data?.overview;
  const rateLimit = rateLimitQuery.data ?? null;

  React.useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam && VALID_WORKSPACE_TABS.has(tabParam)) {
      setActiveTab(tabParam as WorkspaceTab);
    }
    const taskParam = searchParams.get("taskId");
    if (taskParam) {
      setViewTaskId(taskParam);
    }
    const internalReqParam = searchParams.get("internalReqId");
    if (internalReqParam) {
      const matchedReq = internalReqs.find((r) => r.id === internalReqParam);
      if (matchedReq) {
        setSelectedInternalReq(matchedReq);
      }
    }
    const mfaParam = searchParams.get("mfaId");
    if (mfaParam) {
      const matchedMfa = managerFollowups.find((m) => m.id === mfaParam);
      if (matchedMfa) {
        setSelectedManagerFollowup(matchedMfa);
      }
    }
  }, [searchParams, internalReqs, managerFollowups]);

  const clientNameMap = React.useMemo(
    () => new Map(clients.map((c) => [c._id, c.name || c.clientCode])),
    [clients],
  );
  const recruiterNameMap = React.useMemo(
    () => new Map(recruiters.map((r) => [r.id, r.name])),
    [recruiters],
  );

  const handleToggleClientStatus = async (client: RecruitmentClient) => {
    const nextStatus = client.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    try {
      await updateRecruitmentClient(client._id, { status: nextStatus });
      toast.success(
        `Client ${client.name || client.clientCode} set to ${nextStatus}.`,
      );
      refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeletingTarget(true);
    try {
      if (deleteTarget.type === "client") {
        const res = await deleteRecruitmentClient(deleteTarget.id);
        toast.success(
          res.archivedJobsCount > 0
            ? `Client "${deleteTarget.label}" deleted (${res.archivedJobsCount} unused job profile(s) archived).`
            : `Client "${deleteTarget.label}" deleted.`,
        );
      } else {
        await deleteRecruitmentJob(deleteTarget.id);
        toast.success(`Job profile "${deleteTarget.label}" deleted.`);
      }
      setDeleteTarget(null);
      refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeletingTarget(false);
    }
  };

  const handleDownloadJobJd = async (jobId: string) => {
    try {
      const res = await getJobJdSignedDownloadUrl(jobId);
      window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to get JD download link");
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskClientId) {
      toast.error("Please select a Client before creating a recruitment task.");
      return;
    }
    if (!taskJobId) {
      toast.error("Please select an Active/Open Job Requirement for this client.");
      return;
    }
    if (!taskDeadline) {
      toast.error("Please select a target Deadline for the recruitment task.");
      return;
    }
    setCreatingTask(true);
    try {
      const created = await createRecruitmentTask({
        clientId: taskClientId,
        jobId: taskJobId,
        title: taskTitle.trim() || null,
        description: taskDescription.trim() || null,
        candidateTarget: Number(taskTarget) || 10,
        deadline: new Date(taskDeadline).toISOString(),
        priority: taskPriority,
        assignedExecutiveIds: taskExecId ? [taskExecId] : [],
        instructions: taskInstructions.trim() || null,
        status: taskExecId ? "ASSIGNED" : "DRAFT",
      });
      let failedAttachments = 0;
      for (const item of pendingTaskFiles) {
        try {
          await uploadRecruitmentTaskAttachment(created.id, item.file, item.description);
        } catch {
          failedAttachments += 1;
        }
      }
      if (failedAttachments > 0) {
        toast.warning(
          `Recruitment task ${created.taskCode} created, but ${failedAttachments} attachment(s) failed to upload.`,
        );
      } else {
        toast.success(
          pendingTaskFiles.length > 0
            ? `Recruitment task ${created.taskCode} created with ${pendingTaskFiles.length} attachment(s).`
            : "Recruitment task created.",
        );
      }
      setTaskTitle("");
      setTaskDescription("");
      setTaskInstructions("");
      setTaskDeadline("");
      setPendingTaskFiles([]);
      setShowCreateTask(false);
      refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create task");
    } finally {
      setCreatingTask(false);
    }
  };

  const handleBulkAssign = async () => {
    if (selectedAppIds.length === 0 || !bulkExecId) {
      toast.error("Select at least one application and target HR Executive.");
      return;
    }
    try {
      const res = await bulkAssignApplications({
        applicationIds: selectedAppIds,
        assignedExecutiveId: bulkExecId,
        reason: "Manager bulk assignment",
      });
      toast.success(`Assigned ${res.updatedCount} applications.`);
      setSelectedAppIds([]);
      refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk assign failed");
    }
  };

  const tabs: Array<{ id: WorkspaceTab; label: string; badge?: number }> = [
    { id: "overview", label: "Overview" },
    ...(canAccessClientsJobs
      ? [{ id: "clients-jobs" as const, label: `Clients & Jobs (${clients.length}/${jobs.length})` }]
      : []),
    { id: "tasks", label: `Tasks (${tasks.length})` },
    { id: "candidates", label: `Candidates & Calls (${apps.length})` },
    { id: "interviews", label: `Interviews & Follow-ups` },
    {
      id: "internal-requests",
      label: "Internal Requests (Exec→Mgr)",
      badge: ov?.pendingInternalRequests ?? 0,
    },
    {
      id: "assigned-followups",
      label: "Assigned Follow-ups (Mgr→Exec)",
      badge: ov?.managerFollowupAssignmentsOpen ?? 0,
    },
    { id: "reports", label: "Reports & Settings" },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Briefcase className="h-6 w-6 text-primary" />
            Recruitment Management System
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Client requisitions, candidate master &amp; multi-job applications, manual phone
            call outcomes, screening, private S3 resumes, interviews, and two-way internal
            follow-ups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {submissionRateQuery.data && (
            <Badge
              variant={
                submissionRateQuery.data.blocked || headerSubmissionCooldownSec > 0
                  ? "destructive"
                  : "outline"
              }
              className="text-xs py-1 px-2.5"
            >
              Submissions:{" "}
              {submissionRateQuery.data.blocked || headerSubmissionCooldownSec > 0
                ? `Cooldown ${formatMmSs(
                  headerSubmissionCooldownSec > 0
                    ? headerSubmissionCooldownSec
                    : submissionRateQuery.data.retryAfterSeconds,
                )}`
                : `${submissionRateQuery.data.remainingSubmissions}/${submissionRateQuery.data.maxSubmissions} left (${Math.round(
                  submissionRateQuery.data.windowSeconds / 60,
                )}m)`}
            </Badge>
          )}
          {rateLimit && (
            <Badge
              variant={rateLimit.isInCooldown ? "destructive" : "outline"}
              className="text-xs py-1 px-2.5"
            >
              Call Quota:{" "}
              {rateLimit.isInCooldown
                ? `Cooldown ${formatMmSs(rateLimit.remainingCooldownSeconds)}`
                : `${rateLimit.remainingCalls}/${rateLimit.maxCalls} left (${Math.round(
                  rateLimit.windowSeconds / 60,
                )}m)`}
            </Badge>
          )}
          {canImportCandidates && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() => setShowImportModal(true)}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Upload Excel/CSV
            </Button>
          )}
          {canCreateCandidate && (
            <Button
              size="sm"
              className="gap-1.5"
              onClick={() => setShowAddCandidate(true)}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Add Candidate
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={refreshAll}>
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
        {tabs.map((tab) => (
          <Button
            key={tab.id}
            size="sm"
            variant={activeTab === tab.id ? "default" : "ghost"}
            onClick={() => setActiveTab(tab.id)}
            className="gap-1.5 text-xs"
          >
            <span>{tab.label}</span>
            {tab.badge !== undefined && tab.badge > 0 && (
              <Badge
                variant={activeTab === tab.id ? "secondary" : "destructive"}
                className="text-[10px] px-1.5 py-0"
              >
                {tab.badge}
              </Badge>
            )}
          </Button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "overview" && (
        <div className="space-y-4">
          {(canCreateClient || canCreateJob || canCreateTask || canCreateCandidate) && (
            <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3 border-primary/20 bg-primary/5">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-foreground">
                  Recruitment Workflow Quick Actions
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Client → Job Requirement → Recruitment Task → Candidate Application → Hiring Reports
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canCreateClient && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs gap-1"
                    onClick={() => {
                      setEditingClient(null);
                      setClientModalOpen(true);
                    }}
                  >
                    <Building2 className="h-3.5 w-3.5" />
                    Add Client
                  </Button>
                )}
                {canCreateJob && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs gap-1"
                    onClick={() => {
                      setEditingJob(null);
                      setDefaultJobClientId(clients[0]?._id ?? "");
                      setJobModalOpen(true);
                    }}
                  >
                    <Briefcase className="h-3.5 w-3.5" />
                    Add Job Requirement
                  </Button>
                )}
                {canCreateTask && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs gap-1"
                    onClick={() => setShowCreateTask(true)}
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                    Create Task
                  </Button>
                )}
                {canCreateCandidate && (
                  <Button
                    size="sm"
                    className="h-8 text-xs gap-1"
                    onClick={() => setShowAddCandidate(true)}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Add Candidate
                  </Button>
                )}
              </div>
            </Card>
          )}

          {ov && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                <Card className="p-3">
                  <div className="text-[11px] text-muted-foreground">Active Clients / Profiles</div>
                  <div className="text-xl font-bold mt-0.5">
                    {ov.activeClients} / {ov.totalJobProfiles}
                  </div>
                </Card>
                <Card className="p-3">
                  <div className="text-[11px] text-muted-foreground">Total / Remaining Openings</div>
                  <div className="text-xl font-bold mt-0.5">
                    {ov.totalOpenings}{" "}
                    <span className="text-xs font-normal text-sky-400">
                      ({ov.remainingOpenings} left)
                    </span>
                  </div>
                </Card>
                <Card className="p-3">
                  <div className="text-[11px] text-muted-foreground">
                    Unique People / Submitted
                  </div>
                  <div className="text-xl font-bold mt-0.5">
                    {ov.totalUniqueCandidates} / {ov.candidatesSubmitted}
                  </div>
                </Card>
                <Card className="p-3">
                  <div className="text-[11px] text-muted-foreground">Screening / Shortlisted</div>
                  <div className="text-xl font-bold mt-0.5">
                    {ov.candidatesInScreening} / {ov.candidatesShortlisted}
                  </div>
                </Card>
                <Card className="p-3">
                  <div className="text-[11px] text-muted-foreground">
                    Interviews / Selected
                  </div>
                  <div className="text-xl font-bold mt-0.5">
                    {ov.interviewsScheduled} / {ov.selectedCandidates}
                  </div>
                </Card>
                <Card className="p-3">
                  <div className="text-[11px] text-muted-foreground">
                    Offers / Joined
                  </div>
                  <div className="text-xl font-bold mt-0.5 text-emerald-400">
                    {ov.offersReleased} / {ov.candidatesJoined}
                  </div>
                </Card>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Card className="p-3">
                  <div className="text-[11px] text-muted-foreground">Call Outcomes Saved</div>
                  <div className="text-base font-bold mt-0.5">{ov.successfulCallSubmissions}</div>
                </Card>
                <Card className="p-3">
                  <div className="text-[11px] text-muted-foreground">Overdue Requirements</div>
                  <div
                    className={`text-base font-bold mt-0.5 ${ov.overdueRequirements > 0 ? "text-amber-400" : ""
                      }`}
                  >
                    {ov.overdueRequirements}
                  </div>
                </Card>
                <Card className="p-3">
                  <div className="text-[11px] text-muted-foreground">
                    Exec→Mgr Requests (Overdue)
                  </div>
                  <div className="text-base font-bold mt-0.5">
                    {ov.pendingInternalRequests}{" "}
                    <span className="text-xs text-rose-500">
                      ({ov.overdueManagerResponses} overdue)
                    </span>
                  </div>
                </Card>
                <Card className="p-3">
                  <div className="text-[11px] text-muted-foreground">
                    Mgr→Exec Follow-ups Open
                  </div>
                  <div className="text-base font-bold mt-0.5">
                    {ov.managerFollowupAssignmentsOpen}
                  </div>
                </Card>
              </div>
            </>
          )}

          <Card className="p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <Building2 className="h-4 w-4 text-primary" />
                Client-wise Hiring Progress
              </h3>
              <div className="flex items-center gap-1.5">
                {canAccessClientsJobs && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setActiveTab("clients-jobs")}
                  >
                    Manage Clients &amp; Jobs
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => setActiveTab("reports")}>
                  Full Analytics
                </Button>
              </div>
            </div>
            {(reportQuery.data?.clientHiringProgress ?? []).length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border text-left text-muted-foreground">
                      <th className="py-1.5 pr-2">Client</th>
                      <th className="py-1.5 pr-2 text-right">Profiles</th>
                      <th className="py-1.5 pr-2 text-right">Openings</th>
                      <th className="py-1.5 pr-2 text-right">Submitted</th>
                      <th className="py-1.5 pr-2 text-right">Interviewed</th>
                      <th className="py-1.5 pr-2 text-right">Selected</th>
                      <th className="py-1.5 pr-2 text-right">Joined</th>
                      <th className="py-1.5 text-right">Remaining</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(reportQuery.data?.clientHiringProgress ?? []).slice(0, 5).map((row) => (
                      <tr key={row.clientId} className="border-b border-border/50">
                        <td className="py-1.5 pr-2 font-medium">
                          {row.clientName || row.clientCode}
                        </td>
                        <td className="py-1.5 pr-2 text-right font-mono">{row.profilesCount}</td>
                        <td className="py-1.5 pr-2 text-right font-mono">{row.totalOpenings}</td>
                        <td className="py-1.5 pr-2 text-right font-mono">
                          {row.candidatesSubmitted}
                        </td>
                        <td className="py-1.5 pr-2 text-right font-mono">
                          {row.interviewedCount}
                        </td>
                        <td className="py-1.5 pr-2 text-right font-mono">{row.selectedCount}</td>
                        <td className="py-1.5 pr-2 text-right font-mono text-emerald-400">
                          {row.joinedCount}
                        </td>
                        <td className="py-1.5 text-right font-mono font-semibold">
                          {row.remainingOpenings}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
                <span>
                  No recruitment clients added yet. Create a Client and Job Requirement to start
                  tracking hiring progress.
                </span>
                {canCreateClient && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs gap-1"
                    onClick={() => {
                      setEditingClient(null);
                      setClientModalOpen(true);
                    }}
                  >
                    <Plus className="h-3 w-3" />
                    Add First Client
                  </Button>
                )}
              </div>
            )}
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold flex items-center gap-1.5">
                  <CheckSquare className="h-4 w-4 text-primary" />
                  Active Recruitment Tasks
                </h3>
                <Button size="sm" variant="ghost" onClick={() => setActiveTab("tasks")}>
                  View All
                </Button>
              </div>
              {tasks.slice(0, 5).map((t) => (
                <div
                  key={t.id}
                  onClick={() => setViewTaskId(t.id)}
                  className="flex items-center justify-between gap-2 text-xs border-b border-border/50 pb-2 cursor-pointer hover:bg-muted/30 rounded px-1 -mx-1"
                >
                  <div>
                    <div className="font-medium">
                      {t.taskCode} — {t.title || t.job?.title || "Job"} ({t.client?.name ?? "Client"})
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Progress: {t.achievedUniqueCandidates ?? 0} / {t.candidateTarget} unique
                      candidates • Due {new Date(t.deadline).toLocaleDateString()}
                    </div>
                  </div>
                  <Badge variant="outline">{t.status}</Badge>
                </div>
              ))}
              {tasks.length === 0 && (
                <p className="text-xs text-muted-foreground">No recruitment tasks assigned yet.</p>
              )}
            </Card>

            <Card className="p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold flex items-center gap-1.5">
                  <MessageSquare className="h-4 w-4 text-primary" />
                  Recent Internal Requests (Exec ↔ Manager)
                </h3>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setActiveTab("internal-requests")}
                >
                  View Queue
                </Button>
              </div>
              {internalReqs.slice(0, 5).map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between gap-2 text-xs border-b border-border/50 pb-2"
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">
                      {req.requestCode} • {req.candidate?.name ?? "Candidate"} (
                      {req.requestCategory.replace(/_/g, " ")})
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {req.requestMessage}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedInternalReq(req)}
                  >
                    Open
                  </Button>
                </div>
              ))}
              {internalReqs.length === 0 && (
                <p className="text-xs text-muted-foreground">No internal requests yet.</p>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: CLIENTS & JOBS */}
      {activeTab === "clients-jobs" && canAccessClientsJobs && (
        <div className="space-y-5">
          {/* Client Management */}
          <Card className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold flex items-center gap-1.5">
                  <Building2 className="h-4 w-4 text-primary" />
                  Client Management ({clientsTableQuery.data?.meta.total ?? clients.length})
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  Manage hiring clients, Draft or Active accounts, job profiles, and client-wise progress.
                </p>
              </div>
              {canCreateClient && (
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingClient(null);
                    setClientModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Add Client
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-56">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
                <Input
                  value={clientSearchFilter}
                  onChange={(e) => {
                    setClientSearchFilter(e.target.value);
                    setClientPage(1);
                  }}
                  placeholder="Search client, code, contact..."
                  className="pl-8 h-8 text-xs"
                />
              </div>
              <Input
                value={clientIndustryFilter}
                onChange={(e) => {
                  setClientIndustryFilter(e.target.value);
                  setClientPage(1);
                }}
                placeholder="Filter industry..."
                className="h-8 text-xs w-40"
              />
              <Select
                value={clientStatusFilter}
                options={[
                  { value: "", label: "All Statuses" },
                  { value: "DRAFT", label: "Draft" },
                  { value: "ACTIVE", label: "Active" },
                  { value: "INACTIVE", label: "Inactive" },
                ]}
                onChange={(e) => {
                  setClientStatusFilter(e.target.value);
                  setClientPage(1);
                }}
                className="h-8 text-xs w-36"
              />
              <Select
                value={`${clientSortBy}:${clientSortOrder}`}
                options={[
                  { value: "createdAt:desc", label: "Sort: Newest" },
                  { value: "name:asc", label: "Sort: Name (A-Z)" },
                  { value: "name:desc", label: "Sort: Name (Z-A)" },
                  { value: "status:asc", label: "Sort: Status" },
                ]}
                onChange={(e) => {
                  const [sb, so] = e.target.value.split(":");
                  setClientSortBy(sb || "createdAt");
                  setClientSortOrder(so === "asc" ? "asc" : "desc");
                  setClientPage(1);
                }}
                className="h-8 text-xs w-40"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Client Name</th>
                    <th className="py-2 pr-3 font-medium">Industry</th>
                    <th className="py-2 pr-3 font-medium">Contact Person</th>
                    <th className="py-2 pr-3 font-medium text-right">Total Profiles</th>
                    <th className="py-2 pr-3 font-medium text-right">Total Openings</th>
                    <th className="py-2 pr-3 font-medium text-right">Candidates Submitted</th>
                    <th className="py-2 pr-3 font-medium text-right">Positions Filled</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {clientsTableQuery.isLoading ? (
                    <tr>
                      <td colSpan={9} className="py-6 text-center text-muted-foreground">
                        Loading clients...
                      </td>
                    </tr>
                  ) : clientsTableQuery.isError ? (
                    <tr>
                      <td colSpan={9} className="py-6 text-center text-destructive">
                        Failed to load clients.{" "}
                        <button
                          type="button"
                          onClick={() => void clientsTableQuery.refetch()}
                          className="underline ml-1"
                        >
                          Retry
                        </button>
                      </td>
                    </tr>
                  ) : (clientsTableQuery.data?.data ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-6 text-center text-muted-foreground">
                        No clients found. Create a Draft or Active client to get started.
                      </td>
                    </tr>
                  ) : (
                    (clientsTableQuery.data?.data ?? []).map((c) => (
                      <tr key={c._id} className="border-b border-border/50 hover:bg-muted/20">
                        <td className="py-2.5 pr-3">
                          <button
                            type="button"
                            onClick={() => setViewClientId(c._id)}
                            className="font-semibold text-left hover:underline text-primary"
                          >
                            {c.name || "Untitled Draft Client"}
                          </button>
                          <div className="text-[11px] text-muted-foreground">{c.clientCode}</div>
                        </td>
                        <td className="py-2.5 pr-3 text-muted-foreground">
                          {c.industry || "—"}
                        </td>
                        <td className="py-2.5 pr-3">
                          <div>{c.spocName || "—"}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {c.spocEmail || c.spocPhone || "—"}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono">
                          {c.totalProfiles ?? 0}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono">
                          {c.totalOpenings ?? 0}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono">
                          {c.candidatesSubmitted ?? 0}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-emerald-400">
                          {c.positionsFilled ?? 0}
                        </td>
                        <td className="py-2.5 pr-3">
                          <Badge
                            variant={
                              c.status === "ACTIVE"
                                ? "default"
                                : c.status === "DRAFT"
                                  ? "secondary"
                                  : "outline"
                            }
                            className="text-[10px]"
                          >
                            {c.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs gap-1"
                              onClick={() => setViewClientId(c._id)}
                            >
                              <Eye className="h-3 w-3" />
                              View
                            </Button>
                            {canEditClient && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs gap-1"
                                onClick={() => {
                                  setEditingClient(c);
                                  setClientModalOpen(true);
                                }}
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </Button>
                            )}
                            {canCreateJob && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs gap-1"
                                onClick={() => {
                                  setEditingJob(null);
                                  setDefaultJobClientId(c._id);
                                  setJobModalOpen(true);
                                }}
                              >
                                <Plus className="h-3 w-3" />
                                Profile
                              </Button>
                            )}
                            {(canManageClient || canEditClient) && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs gap-1"
                                title={
                                  c.status === "ACTIVE" ? "Deactivate Client" : "Activate Client"
                                }
                                onClick={() => void handleToggleClientStatus(c)}
                              >
                                <Power className="h-3 w-3" />
                                {c.status === "ACTIVE" ? "Deactivate" : "Activate"}
                              </Button>
                            )}
                            {canDeleteClient && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs gap-1 text-destructive hover:text-destructive"
                                title="Delete Client"
                                onClick={() =>
                                  setDeleteTarget({
                                    type: "client",
                                    id: c._id,
                                    label: c.name || c.clientCode,
                                  })
                                }
                              >
                                <Trash2 className="h-3 w-3" />
                                Delete
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {clientsTableQuery.data?.meta && clientsTableQuery.data.meta.totalPages > 1 && (
              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-muted-foreground">
                  Page {clientsTableQuery.data.meta.page} of{" "}
                  {clientsTableQuery.data.meta.totalPages} (
                  {clientsTableQuery.data.meta.total} clients)
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={clientPage <= 1}
                    onClick={() => setClientPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={clientPage >= clientsTableQuery.data.meta.totalPages}
                    onClick={() => setClientPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </Card>

          {/* Job Requirements / Profiles */}
          <Card className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold flex items-center gap-1.5">
                  <Briefcase className="h-4 w-4 text-primary" />
                  Job Requirements / Profiles ({jobs.length})
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  Multiple independent profiles per client with Draft/Active states, JD documents, and opening tracking.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Select
                  value={jobClientFilter}
                  options={[
                    { value: "", label: "All Clients" },
                    ...clients.map((c) => ({
                      value: c._id,
                      label: c.name || c.clientCode,
                    })),
                  ]}
                  onChange={(e) => setJobClientFilter(e.target.value)}
                  className="h-8 text-xs w-48"
                />
                {canCreateJob && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingJob(null);
                      setDefaultJobClientId(jobClientFilter || "");
                      setJobModalOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    Add Job Requirement
                  </Button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {jobs
                .filter((j) => !jobClientFilter || j.clientId === jobClientFilter)
                .map((j) => {
                  const hasJd = (j.jdDocuments?.length ?? 0) > 0;
                  return (
                    <div
                      key={j._id}
                      className="rounded-lg border border-border p-3.5 space-y-2 flex flex-col justify-between"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold">
                              {j.title || "Untitled Draft Profile"}{" "}
                              <span className="text-muted-foreground font-normal">
                                ({j.jobCode})
                              </span>
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {clientNameMap.get(j.clientId) ?? "Client"} •{" "}
                              {j.department || "General"} •{" "}
                              {j.workMode || "Work Mode TBD"} •{" "}
                              {j.location || "Location TBD"}
                            </div>
                          </div>
                          <div className="flex gap-1 shrink-0">
                            <Badge variant="secondary" className="text-[10px]">
                              {j.priority}
                            </Badge>
                            <Badge variant="outline" className="text-[10px]">
                              {j.status}
                            </Badge>
                          </div>
                        </div>

                        <div className="text-[11px] text-muted-foreground flex flex-wrap gap-3">
                          <span>Openings: {j.openingsCount ?? "—"}</span>
                          <span>
                            Exp:{" "}
                            {j.experienceMin !== null && j.experienceMin !== undefined
                              ? `${j.experienceMin}–${j.experienceMax ?? "+"} yrs`
                              : "Any"}
                          </span>
                          <span>
                            Salary:{" "}
                            {j.ctcMin !== null || j.ctcMax !== null
                              ? `${j.currency ?? "INR"} ${j.ctcMin ?? 0}–${j.ctcMax ?? "+"}`
                              : "Open"}
                          </span>
                          {j.expectedCompletionDate && (
                            <span>
                              Target:{" "}
                              {new Date(j.expectedCompletionDate).toLocaleDateString()}
                            </span>
                          )}
                        </div>

                        {(j.skills?.length ?? 0) > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {j.skills.slice(0, 6).map((s) => (
                              <Badge key={s} variant="secondary" className="text-[10px]">
                                {s}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-border/50">
                        {hasJd && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs gap-1"
                            onClick={() => void handleDownloadJobJd(j._id)}
                          >
                            <FileText className="h-3 w-3" />
                            JD ({j.jdDocuments?.length})
                          </Button>
                        )}
                        {canCreateTask &&
                          ["ACTIVE", "OPEN", "ON_HOLD"].includes(j.status) && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs gap-1"
                              onClick={() => {
                                setTaskClientId(j.clientId);
                                setTaskJobId(j._id);
                                setShowCreateTask(true);
                              }}
                            >
                              <CheckSquare className="h-3 w-3" />
                              + Task
                            </Button>
                          )}
                        {canEditJob && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs gap-1"
                            onClick={() => {
                              setEditingJob(j);
                              setDefaultJobClientId(j.clientId);
                              setJobModalOpen(true);
                            }}
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </Button>
                        )}
                        {canDeleteJob && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs gap-1 text-destructive hover:text-destructive"
                            title="Delete Job Profile"
                            onClick={() =>
                              setDeleteTarget({
                                type: "job",
                                id: j._id,
                                label: j.title || j.jobCode,
                              })
                            }
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
            {jobs.filter((j) => !jobClientFilter || j.clientId === jobClientFilter).length ===
              0 && (
                <p className="text-xs text-muted-foreground py-4 text-center">
                  No job requirements found for this selection.
                </p>
              )}
          </Card>
        </div>
      )}

      {/* TAB 3: RECRUITMENT TASKS */}
      {activeTab === "tasks" && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Recruitment Tasks</h2>
              <p className="text-xs text-muted-foreground">
                Target achievement counts distinct Candidate Master IDs per task to prevent
                double counting across shared Executives.
              </p>
            </div>
            {canCreateTask && (
              <Button size="sm" onClick={() => setShowCreateTask(true)}>
                <Plus className="h-3.5 w-3.5 mr-1" />
                Create Recruitment Task
              </Button>
            )}
          </div>

          <div className="space-y-2.5 text-xs">
            {tasks.map((t) => (
              <div
                key={t.id}
                className="rounded-lg border border-border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 font-semibold">
                    <button
                      type="button"
                      onClick={() => setViewTaskId(t.id)}
                      className="text-primary hover:underline text-left"
                    >
                      {t.taskCode} • {t.title || t.job?.title || "Job"}
                    </button>
                    {t.title && t.job?.title && (
                      <span className="text-muted-foreground font-normal">
                        ({t.job.title})
                      </span>
                    )}
                    <Badge variant="outline">{t.status}</Badge>
                    <Badge variant="secondary">{t.priority}</Badge>
                  </div>
                  <div className="text-muted-foreground">
                    Client: {t.client?.name ?? "—"} • Target:{" "}
                    <strong>
                      {t.achievedUniqueCandidates ?? 0} / {t.candidateTarget}
                    </strong>{" "}
                    unique candidates ({t.totalApplicationsCount ?? 0} applications) • Deadline:{" "}
                    {new Date(t.deadline).toLocaleDateString()}
                    {(t.attachments?.length ?? 0) > 0 &&
                      ` • ${t.attachments!.length} attachment(s)`}
                  </div>
                  <div className="text-muted-foreground">
                    Assigned Executives:{" "}
                    {(t.assignedExecutives && t.assignedExecutives.length > 0
                      ? t.assignedExecutives.map((e) => e.name || e.id)
                      : (t.assignedExecutiveIds ?? []).map(
                        (id) => recruiterNameMap.get(id) ?? id,
                      )
                    ).join(", ") || "Unassigned"}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1"
                    onClick={() => setViewTaskId(t.id)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    View Details
                  </Button>
                  {canCreateCandidate &&
                    ["ASSIGNED", "ACCEPTED", "IN_PROGRESS", "REASSIGNED"].includes(
                      t.status,
                    ) && (
                      <Button
                        size="sm"
                        className="gap-1"
                        onClick={() => {
                          setPrefilledCandidateTask(t);
                          setShowAddCandidate(true);
                        }}
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Add Candidate
                      </Button>
                    )}
                  {t.status === "ASSIGNED" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void changeRecruitmentTaskStatus(t.id, {
                          status: "ACCEPTED",
                        }).then(refreshAll)
                      }
                    >
                      Accept Task
                    </Button>
                  )}
                  {(t.status === "ACCEPTED" || t.status === "REASSIGNED") && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void changeRecruitmentTaskStatus(t.id, {
                          status: "IN_PROGRESS",
                        }).then(refreshAll)
                      }
                    >
                      Mark In Progress
                    </Button>
                  )}
                  {canAssignTask && (
                    <Select
                      value=""
                      options={[
                        { value: "", label: "Assign / Reassign Exec..." },
                        ...executivesList.map((e) => ({ value: e.id, label: e.name })),
                      ]}
                      onChange={(e) => {
                        if (!e.target.value) return;
                        const nextIds = Array.from(
                          new Set([...(t.assignedExecutiveIds ?? []), e.target.value]),
                        );
                        void assignRecruitmentTaskExecutives(
                          t.id,
                          { assignedExecutiveIds: nextIds },
                          (t.assignedExecutiveIds ?? []).length > 0,
                        ).then(() => {
                          toast.success("Task executives updated.");
                          refreshAll();
                        });
                      }}
                      className="h-8 text-xs w-44"
                    />
                  )}
                  {t.status !== "COMPLETED" && t.status !== "CANCELLED" && (
                    <Select
                      value={t.status}
                      options={[
                        "DRAFT",
                        "ASSIGNED",
                        "ACCEPTED",
                        "IN_PROGRESS",
                        "ON_HOLD",
                        "COMPLETED",
                        "CANCELLED",
                      ].map((s) => ({
                        value: s,
                        label: s.replace(/_/g, " "),
                      }))}
                      onChange={(e) => {
                        const next = e.target.value as RecruitmentTaskStatus;
                        if (next === t.status) return;
                        void changeRecruitmentTaskStatus(t.id, { status: next })
                          .then(() => {
                            toast.success(`Task moved to ${next}.`);
                            refreshAll();
                          })
                          .catch((err: unknown) =>
                            toast.error(
                              err instanceof Error ? err.message : "Invalid transition",
                            ),
                          );
                      }}
                      className="h-8 text-xs w-36"
                    />
                  )}
                </div>
              </div>
            ))}
            {tasks.length === 0 && (
              <div className="rounded-lg border border-dashed border-border p-6 text-center space-y-2">
                <p className="text-xs text-muted-foreground">
                  No recruitment tasks created yet. Assign a hiring target to an HR Executive once
                  you have an Active/Open Job Requirement.
                </p>
                {canCreateTask && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setShowCreateTask(true)}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    Create First Recruitment Task
                  </Button>
                )}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* TAB 4: CANDIDATES & APPLICATIONS + CALLING */}
      {activeTab === "candidates" && (
        <div className="space-y-4">
          <Card className="p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative w-64">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search application / name / mobile..."
                  className="pl-8 h-8 text-xs"
                />
              </div>
              <Select
                value={sourceFilter}
                options={[
                  { value: "", label: "All Sources" },
                  { value: "MANAGER_UPLOAD", label: "Manager Upload" },
                  { value: "EXECUTIVE_SOURCED", label: "Executive Sourced" },
                ]}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="h-8 text-xs w-44"
              />
              <Select
                value={stageFilter}
                options={[
                  { value: "", label: "All Stages" },
                  ...[
                    "NEW",
                    "ASSIGNED",
                    "CONTACTED",
                    "INTERESTED",
                    "NOT_INTERESTED",
                    "SCREENING",
                    "SHORTLIST_RECOMMENDED",
                    "SHORTLISTED",
                    "INTERVIEW_SCHEDULED",
                    "INTERVIEW_COMPLETED",
                    "SELECTED",
                    "OFFER_RELEASED",
                    "JOINED",
                    "REJECTED",
                  ].map((s) => ({ value: s, label: s.replace(/_/g, " ") })),
                ]}
                onChange={(e) => setStageFilter(e.target.value)}
                className="h-8 text-xs w-48"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canBulkAssign && selectedAppIds.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <Select
                    value={bulkExecId}
                    options={[
                      { value: "", label: `Assign ${selectedAppIds.length} to Exec...` },
                      ...executivesList.map((e) => ({ value: e.id, label: e.name })),
                    ]}
                    onChange={(e) => setBulkExecId(e.target.value)}
                    className="h-8 text-xs w-44"
                  />
                  <Button size="sm" onClick={() => void handleBulkAssign()}>
                    Apply Bulk Assign
                  </Button>
                </div>
              )}
              {canExportCandidates && (
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => void exportApplicationsCsv()}
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </Button>
              )}
            </div>
          </Card>

          <Card className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-muted/50 border-b border-border">
                <tr>
                  {canBulkAssign && <th className="p-2.5 w-8" />}
                  <th className="p-2.5">Application / Candidate</th>
                  <th className="p-2.5">Client / Job</th>
                  <th className="p-2.5">Source / Executive</th>
                  <th className="p-2.5">Stage / Last Call</th>
                  <th className="p-2.5">Auto Audit (Last Contacted / Submitted)</th>
                  <th className="p-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {apps.map((app) => (
                  <tr key={app.id} className="border-b border-border/60 hover:bg-muted/20">
                    {canBulkAssign && (
                      <td className="p-2.5">
                        <input
                          type="checkbox"
                          checked={selectedAppIds.includes(app.id)}
                          onChange={(e) =>
                            setSelectedAppIds((prev) =>
                              e.target.checked
                                ? [...prev, app.id]
                                : prev.filter((id) => id !== app.id),
                            )
                          }
                        />
                      </td>
                    )}
                    <td className="p-2.5">
                      <Link
                        href={`/hr/recruitment/applications/${app.id}`}
                        className="font-semibold text-primary hover:underline flex items-center gap-1"
                      >
                        <span>
                          {app.candidate?.name || app.candidate?.candidateCode || "Draft Candidate"}
                        </span>
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                      <div className="text-[11px] text-muted-foreground">
                        {app.applicationCode} • {app.candidate?.mobile || "No mobile"}
                        {app.candidate?.email ? ` • ${app.candidate.email}` : ""}
                      </div>
                      {(app.candidate?.totalExperience !== null &&
                        app.candidate?.totalExperience !== undefined) ||
                        app.currentCtc !== null ||
                        app.expectedCtc !== null ||
                        app.noticePeriodDays !== null ? (
                        <div className="text-[10px] text-muted-foreground mt-0.5">
                          {app.candidate?.totalExperience !== null &&
                            app.candidate?.totalExperience !== undefined
                            ? `Exp: ${app.candidate.totalExperience}y • `
                            : ""}
                          CTC: {app.currentCtc ?? "—"}→{app.expectedCtc ?? "—"} LPA
                          {app.noticePeriodDays !== null && app.noticePeriodDays !== undefined
                            ? ` • NP: ${app.noticePeriodDays}d`
                            : ""}
                        </div>
                      ) : null}
                      {app.remarks && (
                        <div className="text-[10px] text-muted-foreground italic truncate max-w-xs">
                          {app.remarks}
                        </div>
                      )}
                    </td>
                    <td className="p-2.5">
                      <div className="font-medium">
                        {app.job?.title || app.job?.jobCode || "Job"}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {app.client?.name || app.client?.clientCode || "Client"}
                      </div>
                      {app.task && (
                        <div className="text-[10px] text-primary mt-0.5">
                          Task: {app.task.taskCode}
                          {app.task.title ? ` (${app.task.title})` : ""}
                        </div>
                      )}
                    </td>
                    <td className="p-2.5">
                      <Badge variant="outline" className="text-[10px]">
                        {app.source.replace(/_/g, " ")}
                      </Badge>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {app.assignedExecutiveName ||
                          app.createdByName ||
                          (app.assignedExecutiveId
                            ? recruiterNameMap.get(app.assignedExecutiveId) ?? "Executive"
                            : "Unassigned")}
                      </div>
                    </td>
                    <td className="p-2.5">
                      <Badge variant="secondary" className="text-[10px]">
                        {app.stage.replace(/_/g, " ")}
                      </Badge>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {app.latestCallStatus
                          ? `${app.latestCallStatus} (${app.callAttemptsCount} calls)`
                          : "Not called yet"}
                      </div>
                    </td>
                    <td className="p-2.5 text-[11px] text-muted-foreground">
                      <div>
                        Last Contact:{" "}
                        {app.lastContactedAt
                          ? new Date(app.lastContactedAt).toLocaleString()
                          : "Never"}
                      </div>
                      <div>
                        Submitted:{" "}
                        {app.submittedAt
                          ? new Date(app.submittedAt).toLocaleString()
                          : "—"}
                      </div>
                    </td>
                    <td className="p-2.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {(app.resumeVersions?.length ?? 0) > 0 && canDownloadResume && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs gap-1"
                            title="Download Latest Resume"
                            onClick={() => {
                              void getResumeSignedDownloadUrl(app.id)
                                .then((res) =>
                                  window.open(res.downloadUrl, "_blank", "noopener,noreferrer"),
                                )
                                .catch((err) =>
                                  toast.error(
                                    err instanceof Error
                                      ? err.message
                                      : "Failed to get resume link",
                                  ),
                                );
                            }}
                          >
                            <Download className="h-3 w-3" />
                            Resume
                          </Button>
                        )}
                        {canSubmitCall && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs gap-1"
                            onClick={() => setCallApp(app)}
                          >
                            <PhoneCall className="h-3 w-3" />
                            Log Call Outcome
                          </Button>
                        )}
                        {canAssignCandidate && (
                          <Select
                            value=""
                            options={[
                              { value: "", label: "Assign..." },
                              ...executivesList.map((e) => ({ value: e.id, label: e.name })),
                            ]}
                            onChange={(e) => {
                              if (!e.target.value) return;
                              void assignApplication(app.id, {
                                assignedExecutiveId: e.target.value,
                              }).then(() => {
                                toast.success("Application assigned.");
                                refreshAll();
                              });
                            }}
                            className="h-7 text-[11px] w-28"
                          />
                        )}
                        <Button asChild size="sm" variant="default" className="h-7 px-2 text-xs">
                          <Link href={`/hr/recruitment/applications/${app.id}`}>
                            Open 360
                          </Link>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {apps.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="p-6 text-center text-muted-foreground text-xs"
                    >
                      No candidate applications found in your authorized scope.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </Card>

          {canImportCandidates && (importHistoryQuery.data?.length ?? 0) > 0 && (
            <Card className="p-4 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Recent Excel/CSV Import Batches
              </h3>
              <div className="space-y-1.5 text-xs">
                {(importHistoryQuery.data ?? []).slice(0, 5).map((b) => (
                  <div
                    key={b.batchCode}
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-1.5"
                  >
                    <span>
                      <strong>{b.batchCode}</strong> — {b.fileName} ({b.fileType})
                    </span>
                    <div className="flex gap-1.5">
                      <Badge variant="default">{b.importedCount} imported</Badge>
                      <Badge variant="secondary">{b.duplicateCount} dup</Badge>
                      <Badge variant="destructive">{b.failedCount} err</Badge>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* TAB 5: INTERVIEWS & CANDIDATE FOLLOW-UPS */}
      {activeTab === "interviews" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-4 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Users className="h-4 w-4 text-primary" />
              Interviews ({interviewsQuery.data?.data?.length ?? 0})
            </h3>
            <div className="space-y-2 text-xs">
              {(interviewsQuery.data?.data ?? []).map((iv) => (
                <div
                  key={iv.id}
                  className="rounded-lg border border-border p-2.5 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold">
                      {iv.interviewCode} • {iv.round.replace(/_/g, " ")} ({iv.mode})
                    </div>
                    <div className="text-muted-foreground">
                      {new Date(iv.scheduledAt).toLocaleString()} •{" "}
                      {iv.interviewerName || "Panel"}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="outline">{iv.status}</Badge>
                    <Badge variant="secondary">{iv.result}</Badge>
                    <Button asChild size="sm" variant="ghost">
                      <Link href={`/hr/recruitment/applications/${iv.applicationId}`}>
                        Open
                      </Link>
                    </Button>
                  </div>
                </div>
              ))}
              {(interviewsQuery.data?.data?.length ?? 0) === 0 && (
                <p className="text-xs text-muted-foreground">No interviews scheduled yet.</p>
              )}
            </div>
          </Card>

          <Card className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <CalendarClock className="h-4 w-4 text-primary" />
                Candidate Follow-ups ({candFollowupsQuery.data?.data?.length ?? 0})
              </h3>
              {canCreateFollowup && apps.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1"
                  onClick={() => {
                    setNewCfAppId((prev) => prev || apps[0]?.id || "");
                    setShowScheduleCandFollowup(true);
                  }}
                >
                  <Plus className="h-3 w-3" />
                  Schedule Follow-up
                </Button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { key: "ALL", label: "All" },
                { key: "DUE_TODAY", label: "Due Today" },
                { key: "UPCOMING", label: "Upcoming" },
                { key: "OVERDUE", label: "Overdue" },
                { key: "COMPLETED", label: "Completed" },
                { key: "CANCELLED", label: "Cancelled" },
              ].map((b) => (
                <Button
                  key={b.key}
                  size="sm"
                  variant={candFollowupBucket === b.key ? "default" : "outline"}
                  className="h-7 px-2.5 text-[11px]"
                  onClick={() => setCandFollowupBucket(b.key)}
                >
                  {b.label}
                </Button>
              ))}
            </div>

            <div className="space-y-2 text-xs">
              {(candFollowupsQuery.data?.data ?? []).map((fu) => {
                const resolvedBucket =
                  fu.bucket ?? fu.computedBucket ?? fu.status;
                return (
                  <div
                    key={fu.id}
                    className="rounded-lg border border-border p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-semibold flex flex-wrap items-center gap-1.5">
                        <span>{fu.followupCode}</span>
                        <span>•</span>
                        <span>
                          {fu.candidate?.name ||
                            fu.candidate?.candidateCode ||
                            "Candidate"}
                        </span>
                        {fu.candidate?.mobile && (
                          <span className="font-normal text-muted-foreground">
                            ({fu.candidate.mobile})
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {[
                          fu.client?.name || fu.client?.clientCode,
                          fu.job?.title || fu.job?.jobCode,
                          fu.application?.applicationCode,
                        ]
                          .filter(Boolean)
                          .join(" • ") || "Application"}{" "}
                        • Exec:{" "}
                        <strong className="text-foreground">
                          {fu.ownerName ||
                            recruiterNameMap.get(fu.ownerId ?? fu.ownerUserId ?? "") ||
                            "Executive"}
                        </strong>
                      </div>
                      <div className="text-foreground">{fu.reason}</div>
                      {fu.nextAction && (
                        <div className="text-[11px] text-muted-foreground">
                          Next Action: {fu.nextAction}
                        </div>
                      )}
                      {fu.completionRemarks && (
                        <div className="text-[11px] text-emerald-500">
                          Outcome: {fu.completionRemarks}
                        </div>
                      )}
                      <div className="text-[11px] text-muted-foreground">
                        Due: {new Date(fu.scheduledAt).toLocaleString()}
                        {fu.completedAt
                          ? ` • Completed: ${new Date(fu.completedAt).toLocaleString()}`
                          : ""}
                        {(fu.history?.length ?? 0) > 1
                          ? ` • ${fu.history!.length} history events`
                          : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge
                        variant={
                          resolvedBucket === "OVERDUE"
                            ? "destructive"
                            : resolvedBucket === "DUE_TODAY"
                              ? "default"
                              : resolvedBucket === "COMPLETED"
                                ? "secondary"
                                : "outline"
                        }
                      >
                        {resolvedBucket.replace(/_/g, " ")}
                      </Badge>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs"
                        onClick={() => setSelectedCandFollowup(fu)}
                      >
                        {canCompleteMfa ? "Manage" : "History"}
                      </Button>
                      <Button asChild size="sm" variant="ghost" className="h-7 px-2 text-xs">
                        <Link href={`/hr/recruitment/applications/${fu.applicationId}`}>
                          Open 360
                        </Link>
                      </Button>
                    </div>
                  </div>
                );
              })}
              {(candFollowupsQuery.data?.data?.length ?? 0) === 0 && (
                <p className="text-xs text-muted-foreground py-4 text-center">
                  No candidate follow-ups match this filter.
                </p>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 6: EXECUTIVE-TO-MANAGER INTERNAL FOLLOW-UP REQUESTS */}
      {activeTab === "internal-requests" && (
        <Card className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">
                Executive → HR Manager Internal Follow-up Requests
              </h2>
              <p className="text-xs text-muted-foreground">
                Verified client/interview/offer status requests &amp; SLA queue. Never
                creates fake call attempts or touches Last Contacted.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: "ALL", label: "All" },
                { key: "NEW", label: "New" },
                { key: "PENDING", label: "Pending" },
                { key: "DUE_TODAY", label: "Due Today" },
                { key: "UPCOMING", label: "Upcoming" },
                { key: "OVERDUE", label: "Overdue" },
                { key: "RESPONDED", label: "Responded" },
                { key: "CLOSED", label: "Closed" },
              ].map((b) => (
                <Button
                  key={b.key}
                  size="sm"
                  variant={internalBucket === b.key ? "default" : "outline"}
                  onClick={() => setInternalBucket(b.key)}
                  className="text-xs h-7"
                >
                  {b.label}
                </Button>
              ))}
              {canCreateInternalReq && apps.length > 0 && (
                <Button
                  size="sm"
                  className="h-7 text-xs gap-1"
                  onClick={() => {
                    if (!quickInternalAppId && apps[0]) {
                      setQuickInternalAppId(apps[0].id);
                    }
                    setShowPickInternalApp(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Request Update
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-2 text-xs">
            {internalReqQuery.isLoading && (
              <p className="text-xs text-muted-foreground py-4 text-center">
                Loading internal follow-up requests...
              </p>
            )}
            {internalReqQuery.isError && (
              <p className="text-xs text-destructive py-4 text-center">
                Failed to load internal follow-up requests.
              </p>
            )}
            {!internalReqQuery.isLoading &&
              internalReqs.map((req) => (
                <div
                  key={req.id}
                  className="rounded-lg border border-border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 font-semibold">
                      <span>{req.requestCode}</span>
                      <span>• {req.candidate?.name ?? "Candidate"}</span>
                      {req.application?.applicationCode && (
                        <span className="text-muted-foreground font-normal">
                          ({req.application.applicationCode})
                        </span>
                      )}
                      <Badge variant="outline">{req.status.replace(/_/g, " ")}</Badge>
                      <Badge variant={req.isOverdue || req.slaBreached ? "destructive" : "secondary"}>
                        {req.priority}
                      </Badge>
                      {req.isOverdue && <Badge variant="destructive">Overdue</Badge>}
                      {!req.isOverdue && req.isDueToday && (
                        <Badge variant="secondary">Due Today</Badge>
                      )}
                      {req.slaBreached && <Badge variant="destructive">SLA Breached</Badge>}
                    </div>
                    <div className="text-muted-foreground">
                      {req.requestCategory.replace(/_/g, " ")} • {req.requestMessage}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {req.client?.name ? `Client: ${req.client.name}` : ""}
                      {req.job?.title ? `${req.client?.name ? " • " : ""}Job: ${req.job.title}` : ""}
                      {(req.client?.name || req.job?.title) ? " • " : ""}
                      Requested By:{" "}
                      {req.requestedByName ??
                        recruiterNameMap.get(req.requestedByExecutiveId) ??
                        "Executive"}{" "}
                      • Manager:{" "}
                      {req.assignedHrManagerName ??
                        recruiterNameMap.get(req.assignedHrManagerId) ??
                        "HR Manager"}
                      {req.slaDueAt
                        ? ` • Due: ${new Date(req.slaDueAt).toLocaleString()}`
                        : ""}
                    </div>
                    {req.latestResponse && (
                      <div className="text-emerald-700 dark:text-emerald-300 font-medium">
                        Latest Response: {req.latestResponse.responseStatus.replace(/_/g, " ")} by{" "}
                        {req.latestResponse.respondedByName}
                        {req.latestResponse.managerRemarks
                          ? ` — ${req.latestResponse.managerRemarks}`
                          : ""}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button asChild size="sm" variant="ghost">
                      <Link href={`/hr/recruitment/applications/${req.applicationId}`}>
                        App 360
                      </Link>
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => setSelectedInternalReq(req)}
                    >
                      Open Conversation
                    </Button>
                  </div>
                </div>
              ))}
            {!internalReqQuery.isLoading && internalReqs.length === 0 && (
              <p className="text-xs text-muted-foreground py-4 text-center">
                No internal follow-up requests match this bucket.
              </p>
            )}
          </div>
        </Card>
      )}

      {/* TAB 7: MANAGER-TO-EXECUTIVE FOLLOW-UP ASSIGNMENTS */}
      {activeTab === "assigned-followups" && (
        <Card className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">
                HR Manager → HR Executive Follow-up Assignments
              </h2>
              <p className="text-xs text-muted-foreground">
                Follow-up tasks assigned by HR Managers. Completing these does not log a
                phone call automatically; log calls separately when calling a candidate.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: "ALL", label: "All" },
                { key: "PENDING", label: "Pending" },
                { key: "DUE_TODAY", label: "Due Today" },
                { key: "UPCOMING", label: "Upcoming" },
                { key: "OVERDUE", label: "Overdue" },
                { key: "COMPLETED", label: "Completed" },
              ].map((b) => (
                <Button
                  key={b.key}
                  size="sm"
                  variant={mfaBucket === b.key ? "default" : "outline"}
                  onClick={() => setMfaBucket(b.key)}
                  className="text-xs h-7"
                >
                  {b.label}
                </Button>
              ))}
              {canAssignMfa && apps.length > 0 && (
                <Button
                  size="sm"
                  className="h-7 text-xs gap-1"
                  onClick={() => {
                    if (!quickMfaAppId && apps[0]) {
                      setQuickMfaAppId(apps[0].id);
                    }
                    setShowPickMfaApp(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Assign Follow-up
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-2 text-xs">
            {managerFollowupsQuery.isLoading && (
              <p className="text-xs text-muted-foreground py-4 text-center">
                Loading Manager-assigned follow-ups...
              </p>
            )}
            {managerFollowupsQuery.isError && (
              <p className="text-xs text-destructive py-4 text-center">
                Failed to load Manager-assigned follow-ups.
              </p>
            )}
            {!managerFollowupsQuery.isLoading &&
              managerFollowups.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 font-semibold">
                      <span>{item.followupCode}</span>
                      <span>• {item.candidate?.name ?? "Candidate"}</span>
                      {item.application?.applicationCode && (
                        <span className="text-muted-foreground font-normal">
                          ({item.application.applicationCode})
                        </span>
                      )}
                      <Badge variant="outline">{item.status.replace(/_/g, " ")}</Badge>
                      <Badge variant={item.isOverdue ? "destructive" : "secondary"}>
                        {item.priority}
                      </Badge>
                      {item.isOverdue && <Badge variant="destructive">Overdue</Badge>}
                      {!item.isOverdue && item.isDueToday && (
                        <Badge variant="secondary">Due Today</Badge>
                      )}
                    </div>
                    <div className="text-muted-foreground">
                      {item.category.replace(/_/g, " ")} — {item.instructions}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {item.client?.name ? `Client: ${item.client.name}` : ""}
                      {item.job?.title ? `${item.client?.name ? " • " : ""}Job: ${item.job.title}` : ""}
                      {(item.client?.name || item.job?.title) ? " • " : ""}
                      Assigned By:{" "}
                      {item.assignedByManagerName ??
                        recruiterNameMap.get(
                          item.assignedByManagerId ?? item.assignedByHrManagerId,
                        ) ??
                        "HR Manager"}{" "}
                      • Assigned To:{" "}
                      {item.assignedExecutiveName ??
                        recruiterNameMap.get(item.assignedExecutiveId) ??
                        "Executive"}{" "}
                      • Due: {new Date(item.dueAt).toLocaleString()}
                    </div>
                    {item.completionRemarks && (
                      <div className="text-emerald-700 dark:text-emerald-300 font-medium">
                        Outcome: {item.completionRemarks}
                        {item.nextAction ? ` • Next: ${item.nextAction}` : ""}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button asChild size="sm" variant="ghost">
                      <Link href={`/hr/recruitment/applications/${item.applicationId}`}>
                        App 360
                      </Link>
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => setSelectedManagerFollowup(item)}
                    >
                      Manage / Complete
                    </Button>
                  </div>
                </div>
              ))}
            {!managerFollowupsQuery.isLoading && managerFollowups.length === 0 && (
              <p className="text-xs text-muted-foreground py-4 text-center">
                No Manager-assigned follow-ups in this bucket.
              </p>
            )}
          </div>
        </Card>
      )}

      {/* TAB 8: REPORTS & SETTINGS */}
      {activeTab === "reports" && (
        <RecruitmentReportsTab
          report={reportQuery.data ?? null}
          timeline={timelineQuery.data ?? []}
          settings={settingsQuery.data ?? null}
          recruiters={recruiters}
          clients={clients}
          jobs={jobs}
          canManageSettings={canManageSettings}
          canViewAudit={canViewAudit}
          onSettingsUpdated={() => refreshAll()}
        />
      )}

      {/* Modals */}
      <AddCandidateModal
        open={showAddCandidate}
        onOpenChange={(open) => {
          setShowAddCandidate(open);
          if (!open) setPrefilledCandidateTask(null);
        }}
        clients={clients}
        jobs={jobs}
        tasks={tasks}
        candidatesMaster={candidatesMaster}
        executives={executivesList}
        canAssignExecutive={canAssignCandidate}
        canUploadResume={canUploadResume || canCreateCandidate}
        prefilledTask={prefilledCandidateTask}
        onCreated={() => refreshAll()}
      />

      <TaskDetailModal
        open={Boolean(viewTaskId)}
        onOpenChange={(open) => {
          if (!open) setViewTaskId(null);
        }}
        taskId={viewTaskId}
        canAddCandidate={canCreateCandidate}
        canManageAttachments={canManageTaskAttachments}
        canUploadResume={canUploadResume || canCreateCandidate}
        onAddCandidateForTask={(task) => {
          setViewTaskId(null);
          setPrefilledCandidateTask(task);
          setShowAddCandidate(true);
        }}
        onTaskUpdated={() => refreshAll()}
      />

      <ImportCandidatesModal
        open={showImportModal}
        onOpenChange={setShowImportModal}
        clients={clients}
        jobs={jobs}
        tasks={tasks}
        executives={executivesList}
        onImported={() => refreshAll()}
      />

      <CallingOutcomeModal
        open={Boolean(callApp)}
        onOpenChange={(open) => {
          if (!open) setCallApp(null);
        }}
        application={callApp}
        rateLimitStatus={rateLimit}
        onSubmitted={() => refreshAll()}
      />

      <InternalFollowupDetailDialog
        open={Boolean(selectedInternalReq)}
        onOpenChange={(open) => {
          if (!open) setSelectedInternalReq(null);
        }}
        request={selectedInternalReq}
        canRespond={canRespondInternal}
        canReassign={canReassignInternal}
        canReopen={canReopenInternal}
        canClose={canCloseInternal}
        managers={managersList}
        onUpdated={(updated) => {
          setSelectedInternalReq(updated);
          refreshAll();
        }}
      />

      <ManagerFollowupActionDialog
        open={Boolean(selectedManagerFollowup)}
        onOpenChange={(open) => {
          if (!open) setSelectedManagerFollowup(null);
        }}
        assignment={selectedManagerFollowup}
        canComplete={canCompleteMfa}
        canReopen={canReopenMfa}
        canReassign={canReassignMfa}
        executives={executivesList}
        onUpdated={(updated) => {
          setSelectedManagerFollowup(updated);
          refreshAll();
        }}
      />

      <Modal
        isOpen={showPickInternalApp}
        onClose={() => setShowPickInternalApp(false)}
        title="Select Candidate Application"
        description="Choose an authorized candidate application to request a status update from your HR Manager."
        className="max-w-md"
      >
        <div className="space-y-3 text-xs">
          <Select
            label="Candidate Application"
            value={quickInternalAppId}
            options={[
              { value: "", label: "Select Application..." },
              ...apps.map((a) => ({
                value: a.id,
                label: `${a.candidate?.name || a.candidate?.candidateCode || "Candidate"} — ${a.job?.title || a.applicationCode
                  }`,
              })),
            ]}
            onChange={(e) => setQuickInternalAppId(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowPickInternalApp(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!quickInternalAppId}
              onClick={() => {
                setShowPickInternalApp(false);
                setShowRequestManagerModal(true);
              }}
            >
              Continue
            </Button>
          </div>
        </div>
      </Modal>

      {(() => {
        const chosen = apps.find((a) => a.id === quickInternalAppId);
        if (!chosen) return null;
        return (
          <RequestManagerUpdateModal
            open={showRequestManagerModal}
            onOpenChange={setShowRequestManagerModal}
            applicationId={chosen.id}
            candidateName={chosen.candidate?.name ?? undefined}
            defaultManagerId={chosen.assignedHrManagerId}
            managers={managersList}
            canSelectManager={isSuperAdmin || canRespondInternal}
            onCreated={() => refreshAll()}
          />
        );
      })()}

      <Modal
        isOpen={showPickMfaApp}
        onClose={() => setShowPickMfaApp(false)}
        title="Select Candidate Application"
        description="Choose an authorized candidate application to assign a follow-up to an HR Executive."
        className="max-w-md"
      >
        <div className="space-y-3 text-xs">
          <Select
            label="Candidate Application"
            value={quickMfaAppId}
            options={[
              { value: "", label: "Select Application..." },
              ...apps.map((a) => ({
                value: a.id,
                label: `${a.candidate?.name || a.candidate?.candidateCode || "Candidate"} — ${a.job?.title || a.applicationCode
                  }`,
              })),
            ]}
            onChange={(e) => setQuickMfaAppId(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowPickMfaApp(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!quickMfaAppId}
              onClick={() => {
                setShowPickMfaApp(false);
                setShowAssignMfaModal(true);
              }}
            >
              Continue
            </Button>
          </div>
        </div>
      </Modal>

      {(() => {
        const chosen = apps.find((a) => a.id === quickMfaAppId);
        if (!chosen) return null;
        return (
          <AssignManagerFollowupModal
            open={showAssignMfaModal}
            onOpenChange={setShowAssignMfaModal}
            applicationId={chosen.id}
            taskId={chosen.taskId}
            candidateName={chosen.candidate?.name ?? undefined}
            defaultExecutiveId={chosen.assignedExecutiveId}
            executives={executivesList}
            onCreated={() => refreshAll()}
          />
        );
      })()}

      <CandidateFollowupActionModal
        open={Boolean(selectedCandFollowup)}
        onOpenChange={(open) => {
          if (!open) setSelectedCandFollowup(null);
        }}
        followup={selectedCandFollowup}
        canUpdate={canCompleteMfa}
        canReassign={isSuperAdmin || canReassignMfa || canReopenMfa}
        executives={executivesList}
        onUpdated={() => refreshAll()}
      />

      <Modal
        isOpen={showScheduleCandFollowup}
        onClose={() => {
          if (!creatingCf) setShowScheduleCandFollowup(false);
        }}
        title="Schedule Candidate Follow-up"
        className="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newCfAppId || !newCfAt || newCfReason.trim().length < 3) {
              toast.error("Application, follow-up date/time, and reason (>=3 chars) are required.");
              return;
            }
            setCreatingCf(true);
            void createCandidateFollowup(newCfAppId, {
              scheduledAt: new Date(newCfAt).toISOString(),
              reason: newCfReason.trim(),
              nextAction: newCfNextAction.trim() || undefined,
            })
              .then(() => {
                toast.success("Candidate follow-up scheduled.");
                setNewCfAt("");
                setNewCfReason("");
                setNewCfNextAction("");
                setShowScheduleCandFollowup(false);
                refreshAll();
              })
              .catch((err) =>
                toast.error(err instanceof Error ? err.message : "Failed to schedule follow-up"),
              )
              .finally(() => setCreatingCf(false));
          }}
          className="space-y-3 text-xs"
        >
          <Select
            label="Candidate Application"
            value={newCfAppId}
            options={[
              { value: "", label: "Select Application..." },
              ...apps.map((a) => ({
                value: a.id,
                label: `${a.candidate?.name || a.candidate?.candidateCode || "Candidate"} — ${a.job?.title || a.applicationCode
                  }`,
              })),
            ]}
            onChange={(e) => setNewCfAppId(e.target.value)}
          />
          <Input
            label="Follow-up Date & Time"
            type="datetime-local"
            value={newCfAt}
            onChange={(e) => setNewCfAt(e.target.value)}
          />
          <Input
            label="Follow-up Reason / Remarks"
            value={newCfReason}
            onChange={(e) => setNewCfReason(e.target.value)}
            placeholder="e.g. Confirm interview availability"
          />
          <Input
            label="Next Action"
            optional
            value={newCfNextAction}
            onChange={(e) => setNewCfNextAction(e.target.value)}
            placeholder="e.g. Call candidate back"
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              disabled={creatingCf}
              onClick={() => setShowScheduleCandFollowup(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={creatingCf}>
              {creatingCf ? "Scheduling..." : "Schedule Follow-up"}
            </Button>
          </div>
        </form>
      </Modal>

      <ClientFormModal
        open={clientModalOpen}
        onOpenChange={setClientModalOpen}
        editingClient={editingClient}
        crmCompanies={crmCompaniesQuery.data ?? []}
        onSaved={() => refreshAll()}
      />

      <ClientDetailModal
        open={Boolean(viewClientId)}
        onOpenChange={(open) => {
          if (!open) setViewClientId(null);
        }}
        clientId={viewClientId}
        canEditClient={canEditClient}
        canCreateJob={canCreateJob}
        canDeleteJob={canDeleteJob}
        onEditClient={(client) => {
          setViewClientId(null);
          setEditingClient(client);
          setClientModalOpen(true);
        }}
        onAddJobForClient={(cId) => {
          setViewClientId(null);
          setEditingJob(null);
          setDefaultJobClientId(cId);
          setJobModalOpen(true);
        }}
        onEditJob={(job) => {
          setViewClientId(null);
          setEditingJob(job);
          setDefaultJobClientId(job.clientId);
          setJobModalOpen(true);
        }}
        onDeleted={() => refreshAll()}
      />

      <JobRequirementModal
        open={jobModalOpen}
        onOpenChange={setJobModalOpen}
        editingJob={editingJob}
        defaultClientId={defaultJobClientId}
        clients={clients}
        onSaved={() => refreshAll()}
      />

      {/* Quick Create Task Modal */}
      <Modal
        isOpen={showCreateTask}
        onClose={() => {
          if (!creatingTask) setShowCreateTask(false);
        }}
        title="Create Recruitment Task"
        className="max-w-lg max-h-[90vh] overflow-y-auto"
      >
        <form onSubmit={(e) => void handleCreateTask(e)} className="space-y-3 text-xs">
          <Input
            label="Task Title"
            optional
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="e.g. Priority Senior Java Sourcing Batch"
          />
          <Select
            label="Client"
            required
            value={taskClientId}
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
                label: `${c.name || c.clientCode} (${c.clientCode})${c.status !== "ACTIVE" ? ` [${c.status}]` : ""
                  }`,
              })),
            ]}
            onChange={(e) => {
              setTaskClientId(e.target.value);
              setTaskJobId("");
            }}
          />
          <Select
            label="Job Requirement"
            required
            value={taskJobId}
            options={[
              { value: "", label: "Select Job Profile" },
              ...jobs
                .filter(
                  (j) =>
                    (!taskClientId || j.clientId === taskClientId) &&
                    !["CLOSED", "CANCELLED", "DRAFT"].includes(j.status),
                )
                .map((j) => ({
                  value: j._id,
                  label: `${j.title || j.jobCode} (${j.openingsCount ?? "—"} open • ${j.location || "TBD"})`,
                })),
            ]}
            onChange={(e) => setTaskJobId(e.target.value)}
          />
          {taskClientId &&
            jobs.filter(
              (j) =>
                j.clientId === taskClientId &&
                !["CLOSED", "CANCELLED", "DRAFT"].includes(j.status),
            ).length === 0 && (
              <p className="text-[11px] text-amber-400">
                No Active/Open job requirements exist for this client yet. Publish or activate a
                Job Profile in Clients &amp; Jobs first.
              </p>
            )}
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Candidate Target"
              required
              type="number"
              min={1}
              value={taskTarget}
              onChange={(e) => setTaskTarget(e.target.value)}
            />
            <Input
              label="Deadline"
              required
              type="date"
              value={taskDeadline}
              onChange={(e) => setTaskDeadline(e.target.value)}
            />
            <Select
              label="Priority"
              value={taskPriority}
              options={[
                { value: "LOW", label: "Low" },
                { value: "MEDIUM", label: "Medium" },
                { value: "HIGH", label: "High" },
                { value: "URGENT", label: "Urgent" },
              ]}
              onChange={(e) => setTaskPriority(e.target.value as RecruitmentPriority)}
            />
            <Select
              label="Initial HR Executive"
              optional
              value={taskExecId}
              options={[
                { value: "", label: "Draft / Assign Later" },
                ...executivesList.map((e) => ({ value: e.id, label: e.name })),
              ]}
              onChange={(e) => setTaskExecId(e.target.value)}
            />
          </div>
          <Textarea
            label="Task Description"
            optional
            rows={2}
            value={taskDescription}
            onChange={(e) => setTaskDescription(e.target.value)}
            placeholder="Overview of role goals or hiring scope for assigned executive..."
          />
          <Textarea
            label="Instructions"
            optional
            rows={2}
            value={taskInstructions}
            onChange={(e) => setTaskInstructions(e.target.value)}
          />
          <div className="rounded border border-dashed border-border p-2.5 space-y-2 bg-muted/10">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium flex items-center gap-1.5">
                <Paperclip className="h-3.5 w-3.5 text-primary" />
                Optional Task Attachments (PDF, DOC, DOCX, PNG, JPEG)
              </span>
            </div>
            <input
              type="file"
              multiple
              accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                if (picked.length > 0) {
                  setPendingTaskFiles((prev) => [
                    ...prev,
                    ...picked.map((file) => ({ file, description: "" })),
                  ]);
                }
                e.target.value = "";
              }}
              className="block w-full text-[11px] text-muted-foreground"
            />
            {pendingTaskFiles.length > 0 && (
              <div className="space-y-1.5">
                {pendingTaskFiles.map((item, idx) => (
                  <div
                    key={`${item.file.name}-${idx}`}
                    className="rounded border border-border p-2 space-y-1 bg-background/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">
                        {item.file.name} ({Math.max(1, Math.round(item.file.size / 1024))} KB)
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-6 px-1.5 text-rose-400"
                        onClick={() =>
                          setPendingTaskFiles((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                    <Input
                      value={item.description}
                      onChange={(e) =>
                        setPendingTaskFiles((prev) =>
                          prev.map((p, i) =>
                            i === idx ? { ...p, description: e.target.value } : p,
                          ),
                        )
                      }
                      placeholder="Optional description for this document..."
                      className="h-7 text-xs"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              disabled={creatingTask}
              onClick={() => setShowCreateTask(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={creatingTask} className="gap-1">
              <Upload className="h-3.5 w-3.5" />
              {creatingTask ? "Creating..." : "Create Task"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Client / Job Profile Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (!deletingTarget) setDeleteTarget(null);
        }}
        title={
          deleteTarget?.type === "client"
            ? "Delete Recruitment Client"
            : "Delete Job Profile"
        }
        className="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <p className="text-muted-foreground">
            Are you sure you want to delete{" "}
            <strong className="text-foreground">{deleteTarget?.label}</strong>?{" "}
            {deleteTarget?.type === "client"
              ? "Unused job profiles under this client will also be archived. Deletion is blocked automatically if candidate applications or recruitment tasks exist."
              : "Deletion is blocked automatically if candidate applications or recruitment tasks are linked to this job profile."}
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              disabled={deletingTarget}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deletingTarget}
              onClick={() => void handleConfirmDelete()}
            >
              {deletingTarget ? "Deleting..." : "Confirm Delete"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
