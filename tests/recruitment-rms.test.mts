import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const readSrc = (rel: string) =>
  fs.readFileSync(path.join(root, rel), "utf8").replace(/\r\n/g, "\n");

if (typeof module.registerHooks === "function") {
  module.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith("@/")) {
        const rel = specifier.slice(2);
        const candidates = [
          path.join(root, "src", `${rel}.ts`),
          path.join(root, "src", `${rel}.tsx`),
          path.join(root, "src", rel, "index.ts"),
        ];
        for (const candidate of candidates) {
          if (fs.existsSync(candidate)) {
            return nextResolve(pathToFileURL(candidate).href, context);
          }
        }
      }
      return nextResolve(specifier, context);
    },
  });
}

const { PERMISSIONS } = await import("../src/lib/permissions/permissions.ts");
const { getRoutePermissionRule } = await import(
  "../src/lib/permissions/routePermissions.ts"
);
const { evaluateCapabilities } = await import(
  "../src/lib/workspace/workspaceState.ts"
);
const {
  formatMmSs,
  validateCallOutcomeDraft,
  extractCooldownSecondsFromError,
  extractSubmissionCooldownFromError,
} = await import("../src/features/hr/recruitment/callingHelpers.ts");
const { ApiError } = await import("../src/lib/error/apiError.ts");

test("RBAC constants & route guard properly protect /hr/recruitment without leaking Business Head", () => {
  assert.equal(PERMISSIONS.RECRUITMENT_CALLING_SUBMIT, "recruitment.calling.submit");
  assert.equal(
    PERMISSIONS.RECRUITMENT_INTERNAL_FOLLOWUPS_RESPOND,
    "recruitment.internal-followups.respond",
  );

  const rule = getRoutePermissionRule("/hr/recruitment/applications/123");
  assert.ok(rule, "Recruitment route rule should match nested application routes");
  assert.equal(rule.requireHrmsAccess, true);
  assert.ok(rule.anyOf.includes("recruitment.tasks.view"));
  assert.ok(rule.anyOf.includes("recruitment.candidates.view"));

  // Business Head (CRM + employees.view/transfer only) MUST NOT unlock HR workspace
  const bhCaps = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    roleKeys: ["business-head"],
    permissions: [
      PERMISSIONS.EMPLOYEES_VIEW,
      PERMISSIONS.EMPLOYEES_TRANSFER,
      PERMISSIONS.LEADS_VIEW,
    ],
  });
  assert.equal(bhCaps.hasHrCapability, false);

  // Custom Recruitment role (even without hr-manager key) MUST unlock HR capability
  const customRecruiterCaps = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    roleKeys: ["talent-sourcer"],
    permissions: [
      PERMISSIONS.RECRUITMENT_TASKS_VIEW,
      PERMISSIONS.RECRUITMENT_CALLING_SUBMIT,
    ],
  });
  assert.equal(customRecruiterCaps.hasHrCapability, true);

  // Seeded HR Executive role unlocks HR workspace capability
  const hrExecCaps = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    roleKeys: ["hr-executive"],
    permissions: [PERMISSIONS.RECRUITMENT_CALLING_SUBMIT],
  });
  assert.equal(hrExecCaps.hasHrCapability, true);
});

test("Sidebar, Deep-Link Guard, Notifications Bell and Dashboard Summary wire Recruitment", () => {
  const sidebar = readSrc("src/components/layout/AppSidebar.tsx");
  assert.match(sidebar, /href:\s*"\/hr\/recruitment"/);
  assert.match(sidebar, /"\/hr\/recruitment"/);

  const guard = readSrc("src/components/auth/RoutePermissionGuard.tsx");
  assert.match(guard, /"\/hr\/recruitment"/);

  const bell = readSrc("src/components/layout/NotificationsBell.tsx");
  assert.match(bell, /case "RecruitmentApplication"/);
  assert.match(bell, /case "InternalFollowupRequest"/);
  assert.match(bell, /case "ManagerFollowupAssignment"/);

  const homePage = readSrc("src/app/(protected)/page.tsx");
  assert.match(homePage, /<RecruitmentSummaryCard \/>/);
});

test("Strictly NO Start Call button, timer, or call-start timestamp anywhere in recruitment frontend", () => {
  const files = [
    "src/features/hr/recruitment/recruitmentService.ts",
    "src/features/hr/recruitment/types.ts",
    "src/features/hr/recruitment/components/CallingOutcomeModal.tsx",
    "src/app/(protected)/hr/recruitment/page.tsx",
    "src/app/(protected)/hr/recruitment/applications/[id]/page.tsx",
  ];

  for (const file of files) {
    const src = readSrc(file);
    assert.doesNotMatch(src, /start[-_]?call/i, `${file} must not invoke Start Call APIs`);
    assert.doesNotMatch(src, /callStartTime|startCallAt/i, `${file} must not store call-start timestamps`);
  }
});

test("CallingOutcomeModal helpers validate conditionals & parse 429 live MM:SS cooldown", () => {
  assert.equal(formatMmSs(120), "02:00");
  assert.equal(formatMmSs(5), "00:05");

  assert.ok(
    validateCallOutcomeDraft({
      callStatus: "NO_ANSWER",
      remarks: "",
      rejectionReason: "",
      followUpDateTime: "",
    }),
  );
  assert.ok(
    validateCallOutcomeDraft({
      callStatus: "CALL_BACK_REQUESTED",
      remarks: "Callback requested",
      rejectionReason: "",
      followUpDateTime: "",
    }),
  );
  assert.ok(
    validateCallOutcomeDraft({
      callStatus: "NOT_INTERESTED",
      remarks: "Declined",
      rejectionReason: "",
      followUpDateTime: "",
    }),
  );
  assert.equal(
    validateCallOutcomeDraft({
      callStatus: "CONNECTED",
      remarks: "Good fit",
      rejectionReason: "",
      followUpDateTime: "",
    }),
    null,
  );

  const err429 = new ApiError({
    status: 429,
    message: "Cooldown",
    details: { details: { remainingCooldownSeconds: 118 } },
  });
  assert.equal(extractCooldownSecondsFromError(err429), 118);

  const modalSrc = readSrc(
    "src/features/hr/recruitment/components/CallingOutcomeModal.tsx",
  );
  assert.match(modalSrc, /disabled=\{submitting \|\| isCooldownBlocked\}/);
  assert.doesNotMatch(modalSrc, /disabled=\{.*isCooldownBlocked\}[^]*textarea/i);
});

test("All Section 4 logical workflows & two-way internal follow-up separation are present", () => {
  const workspace = readSrc("src/app/(protected)/hr/recruitment/page.tsx");
  const detail = readSrc("src/app/(protected)/hr/recruitment/applications/[id]/page.tsx");
  const internalModal = readSrc(
    "src/features/hr/recruitment/components/InternalFollowupModals.tsx",
  );
  const managerModal = readSrc(
    "src/features/hr/recruitment/components/ManagerFollowupModals.tsx",
  );

  assert.match(workspace, /Clients & Jobs/);
  assert.match(workspace, /Upload Excel\/CSV/);
  assert.match(workspace, /Add Candidate/);
  assert.match(workspace, /Internal Requests \(Exec→Mgr\)/);
  assert.match(workspace, /Assigned Follow-ups \(Mgr→Exec\)/);
  assert.match(workspace, /Reports & Settings/);

  assert.match(detail, /System-Generated Read-Only Audit Trail/);
  assert.match(detail, /Private Resume Vault/);
  assert.match(detail, /Other Job Applications for This Candidate/);

  assert.match(internalModal, /Private Internal Note/);
  assert.match(internalModal, /isVerifiedClientUpdate/);
  assert.match(managerModal, /does NOT auto-create a call attempt/);
});

test("Enhancements: optional fields, dynamic Client->Job cascade, JD upload, Candidate Notes & Hiring Analytics", () => {
  const clientModal = readSrc(
    "src/features/hr/recruitment/components/ClientFormModal.tsx",
  );
  const jobModal = readSrc(
    "src/features/hr/recruitment/components/JobRequirementModal.tsx",
  );
  const addCandModal = readSrc(
    "src/features/hr/recruitment/components/AddCandidateModal.tsx",
  );
  const notesSection = readSrc(
    "src/features/hr/recruitment/components/CandidateNotesSection.tsx",
  );
  const reportsTab = readSrc(
    "src/features/hr/recruitment/components/RecruitmentReportsTab.tsx",
  );
  const detailPage = readSrc(
    "src/app/(protected)/hr/recruitment/applications/[id]/page.tsx",
  );

  // Zero user-entered fields required on Client/Job/Candidate/Note forms
  assert.doesNotMatch(clientModal, /\srequired(\s|>|=)/);
  assert.doesNotMatch(jobModal, /\srequired(\s|>|=)/);
  assert.doesNotMatch(addCandModal, /\srequired(\s|>|=)/);
  assert.doesNotMatch(notesSection, /\srequired(\s|>|=)/);
  assert.match(clientModal, /DRAFT/);
  assert.match(jobModal, /DRAFT/);

  // Private JD upload & signed download wired in JobRequirementModal
  assert.match(jobModal, /uploadJobJdDocument/);
  assert.match(jobModal, /getJobJdSignedDownloadUrl/);

  // Dynamic Client -> Job Requirement dropdown resets dependent selections & shows details
  assert.match(addCandModal, /listClientJobs/);
  assert.match(addCandModal, /eligibleOnly:\s*"true"/);
  assert.match(addCandModal, /setJobId\(""\)/);
  assert.match(addCandModal, /setTaskId\(""\)/);
  assert.match(addCandModal, /Loading job profiles/);
  assert.match(addCandModal, /Retry/);

  // Candidate Notes UI cleanly separates notes from calls and is wired on Application Detail
  assert.match(notesSection, /consume call quota/i);
  assert.match(notesSection, /createApplicationNote/);
  assert.match(notesSection, /updateApplicationNote/);
  assert.match(notesSection, /deleteApplicationNote/);
  assert.match(detailPage, /<CandidateNotesSection/);

  // Real persisted analytics + paginated client progress table
  assert.match(reportsTab, /listClientHiringProgress/);
  assert.match(reportsTab, /Active Clients/);
  assert.match(reportsTab, /Overdue Requirements/);
  assert.match(reportsTab, /Unassigned Job Profiles/);

  // HR Manager Overview quick workflow actions, empty states, and independent Screening Review
  const workspace = readSrc("src/app/(protected)/hr/recruitment/page.tsx");
  assert.match(workspace, /Recruitment Workflow Quick Actions/);
  assert.match(workspace, /Add First Client/);
  assert.match(workspace, /Create First Recruitment Task/);
  assert.match(detailPage, /\(canScreen \|\| canReviewScreen\)/);
  assert.match(detailPage, /Approve \/ Finalize Screening Review/);
  assert.match(jobModal, /Number of Openings/);
  assert.match(workspace, /Delete Recruitment Client/);
  assert.match(workspace, /Delete Job Profile/);
  const clientDetailModal = readSrc(
    "src/features/hr/recruitment/components/ClientDetailModal.tsx",
  );
  assert.match(clientDetailModal, /deleteRecruitmentJob/);
  assert.match(clientDetailModal, /Confirm Delete/);
});

test("Task-based Executive workflow: TaskDetailModal, locked AddCandidate + Resume upload, multi-attachment Task creation, and RBAC tab gating", () => {
  const workspace = readSrc("src/app/(protected)/hr/recruitment/page.tsx");
  const addCandModal = readSrc(
    "src/features/hr/recruitment/components/AddCandidateModal.tsx",
  );
  const taskDetailModal = readSrc(
    "src/features/hr/recruitment/components/TaskDetailModal.tsx",
  );
  const detailPage = readSrc(
    "src/app/(protected)/hr/recruitment/applications/[id]/page.tsx",
  );

  // Executive-safe Clients & Jobs tab visibility gating
  assert.match(workspace, /canAccessClientsJobs/);
  assert.match(workspace, /activeTab === "clients-jobs" && canAccessClientsJobs/);

  // Task creation supports title, description & multiple optional attachments
  assert.match(workspace, /uploadRecruitmentTaskAttachment/);
  assert.match(workspace, /Optional Task Attachments/);
  assert.match(workspace, /View Details/);

  // Task detail modal shows client, job, JD, attachments, progress, and resume versioning
  assert.match(taskDetailModal, /getRecruitmentTaskDetail/);
  assert.match(taskDetailModal, /getJobJdSignedDownloadUrl/);
  assert.match(taskDetailModal, /getRecruitmentTaskAttachmentDownloadUrl/);
  assert.match(taskDetailModal, /uploadApplicationResume/);
  assert.match(taskDetailModal, /getResumeSignedDownloadUrl/);

  // AddCandidateModal locks task context, accepts remarks & PDF/DOC/DOCX resume upload
  assert.match(addCandModal, /prefilledTask/);
  assert.match(addCandModal, /uploadApplicationResume/);
  assert.match(addCandModal, /accept="\.pdf,\.doc,\.docx"/);
  assert.match(addCandModal, /Candidate Remarks/);

  // Application 360 supports .pdf, .doc, .docx and renders sourcing remarks
  assert.match(detailPage, /\.pdf,\.doc,\.docx/);
  assert.match(detailPage, /app\.remarks/);

  // JD Upload failure recovery: prevents duplicate Job creation on retry and validates 10 MB / extension client-side
  const jobModal = readSrc(
    "src/features/hr/recruitment/components/JobRequirementModal.tsx",
  );
  assert.match(jobModal, /const existingTarget = editingJob \?\? currentJob;/);
  assert.match(jobModal, /setCurrentJob\(saved\)/);
  assert.match(jobModal, /without creating a duplicate/);
  assert.match(jobModal, /10 \* 1024 \* 1024/);
});

test("Candidate submission 250s cooldown helper, server revalidation, and workspace badge wiring", () => {
  const err429 = new ApiError({
    status: 429,
    message: "Candidate submission limit reached",
    details: {
      details: {
        blocked: true,
        retryAfterSeconds: 250,
        cooldownExpiresAt: "2026-12-21T12:30:00.000Z",
      },
    },
  });
  const parsed = extractSubmissionCooldownFromError(err429);
  assert.deepEqual(parsed, {
    blocked: true,
    retryAfterSeconds: 250,
    cooldownExpiresAt: "2026-12-21T12:30:00.000Z",
  });
  assert.equal(
    extractSubmissionCooldownFromError(
      new ApiError({ status: 403, message: "Forbidden" }),
    ),
    null,
  );

  const addCandModal = readSrc(
    "src/features/hr/recruitment/components/AddCandidateModal.tsx",
  );
  const workspace = readSrc("src/app/(protected)/hr/recruitment/page.tsx");

  assert.match(addCandModal, /getCandidateSubmissionRateLimitStatus/);
  assert.match(addCandModal, /extractSubmissionCooldownFromError/);
  assert.match(addCandModal, /setRevalidatingCooldown\(true\)/);
  assert.match(addCandModal, /Candidate Submission Cooldown Active/);
  assert.match(addCandModal, /disabled=\{submitting \|\| isCooldownBlocked\}/);
  assert.match(workspace, /getCandidateSubmissionRateLimitStatus/);
  assert.match(workspace, /Submissions:/);
});

test("Candidate Follow-up workflow: bucket filters, attribution, update/reschedule/complete/reassign & history UI", () => {
  const workspace = readSrc("src/app/(protected)/hr/recruitment/page.tsx");
  const detailPage = readSrc(
    "src/app/(protected)/hr/recruitment/applications/[id]/page.tsx",
  );
  const followupModal = readSrc(
    "src/features/hr/recruitment/components/CandidateFollowupModal.tsx",
  );

  // Dashboard bucket tabs & Manage/History actions + quick scheduling
  assert.match(workspace, /candFollowupBucket/);
  assert.match(workspace, /Schedule Follow-up/);
  assert.match(workspace, /CandidateFollowupActionModal/);
  assert.match(workspace, /fu\.bucket \?\? fu\.computedBucket/);
  assert.match(workspace, /fu\.ownerName/);

  // Application 360 schedule includes nextAction and opens CandidateFollowupActionModal
  assert.match(detailPage, /candFollowupNextAction/);
  assert.match(detailPage, /CandidateFollowupActionModal/);

  // Action modal supports status transition, reschedule reason, completion remarks, reassign & chronological history
  assert.match(followupModal, /updateCandidateFollowup/);
  assert.match(followupModal, /rescheduleReason/);
  assert.match(followupModal, /completionRemarks/);
  assert.match(followupModal, /Assigned Executive Owner/);
  assert.match(followupModal, /Follow-up History/);
});

test("Internal Follow-up & Manager Assignment workflows: enrichment, quick triggers, ON_HOLD & chronological history", () => {
  const workspace = readSrc("src/app/(protected)/hr/recruitment/page.tsx");
  const internalModal = readSrc(
    "src/features/hr/recruitment/components/InternalFollowupModals.tsx",
  );
  const managerModal = readSrc(
    "src/features/hr/recruitment/components/ManagerFollowupModals.tsx",
  );
  const detailPage = readSrc(
    "src/app/(protected)/hr/recruitment/applications/[id]/page.tsx",
  );

  // Tab 6 & Tab 7 support quick request/assign triggers + UPCOMING bucket + enriched attribution
  assert.match(workspace, /Request Update/);
  assert.match(workspace, /Assign Follow-up/);
  assert.match(workspace, /RequestManagerUpdateModal/);
  assert.match(workspace, /AssignManagerFollowupModal/);
  assert.match(workspace, /req\.requestedByName/);
  assert.match(workspace, /item\.assignedByManagerName/);
  assert.match(workspace, /item\.completionRemarks/);

  // Modals reset state on switch, show requester/assignee/client/job, ON_HOLD progress, and full chronological history
  assert.match(internalModal, /Requested By:/);
  assert.match(internalModal, /request\.reopenedReason/);
  assert.match(managerModal, /Put On Hold/);
  assert.match(managerModal, /Chronological History/);
  assert.match(managerModal, /assignment\.status !== "COMPLETED"/);
  assert.match(detailPage, /mfa\.assignedExecutiveName/);
});

test("Notification system: Recruitment RBAC bell polling, multi-workspace alerts, deep links & live invalidation", () => {
  const bell = readSrc("src/components/layout/NotificationsBell.tsx");
  const workspace = readSrc("src/app/(protected)/hr/recruitment/page.tsx");
  const detailPage = readSrc(
    "src/app/(protected)/hr/recruitment/applications/[id]/page.tsx",
  );
  const notifTypes = readSrc("src/features/crm/tasks/types.ts");

  // Supports HR Recruitment across workspaces + loading/error UI + live refresh
  assert.match(bell, /isRecruitmentBellEnabled/);
  assert.match(bell, /RECRUITMENT_INTERNAL_FOLLOWUPS_VIEW/);
  assert.match(bell, /refetchOnWindowFocus:\s*true/);
  assert.match(bell, /isError/);
  assert.match(bell, /\/hr\/recruitment\?tab=tasks&taskId=\$\{id\}/);
  assert.match(bell, /\/hr\/recruitment\?tab=internal-requests&internalReqId=\$\{id\}/);
  assert.match(bell, /\/hr\/recruitment\?tab=assigned-followups&mfaId=\$\{id\}/);
  assert.match(bell, /\/hr\/recruitment\?tab=interviews/);
  assert.match(bell, /RECRUITMENT_JOB_UPDATED/);
  assert.match(notifTypes, /RECRUITMENT_JOB_UPDATED/);

  // Workspace handles deep-link query params & invalidates notifications cache on mutations
  assert.match(workspace, /useSearchParams/);
  assert.match(workspace, /VALID_WORKSPACE_TABS/);
  assert.match(workspace, /crm-activity-notifications/);
  assert.match(detailPage, /crm-activity-notifications/);
});
