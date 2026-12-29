"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  MessageSquarePlus,
  PhoneCall,
  Send,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import {
  createCandidateFollowup,
  decideShortlist,
  getApplicationDetail,
  getResumeSignedDownloadUrl,
  listRecruiters,
  recommendShortlist,
  reviewScreening,
  scheduleInterview,
  submitScreening,
  transitionApplicationStage,
  uploadApplicationResume,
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
import { CandidateNotesSection } from "@/features/hr/recruitment/components/CandidateNotesSection";
import { CandidateFollowupActionModal } from "@/features/hr/recruitment/components/CandidateFollowupModal";
import type {
  ApplicationStage,
  InternalFollowupRequest,
  InterviewMode,
  InterviewRound,
  ManagerFollowupAssignment,
  RecruitmentCandidateFollowup,
  ScreeningResult,
  ShortlistDecision,
} from "@/features/hr/recruitment/types";

export default function RecruitmentApplicationDetailPage() {
  const params = useParams<{ id: string }>();
  const applicationId = params?.id ?? "";
  const queryClient = useQueryClient();
  const { user, isSuperAdmin, hasPermission, hasAnyPermission } = useAuth();

  // Modals
  const [showCallModal, setShowCallModal] = React.useState(false);
  const [showRequestManager, setShowRequestManager] = React.useState(false);
  const [showAssignFollowup, setShowAssignFollowup] = React.useState(false);
  const [selectedInternalReq, setSelectedInternalReq] =
    React.useState<InternalFollowupRequest | null>(null);
  const [selectedManagerFollowup, setSelectedManagerFollowup] =
    React.useState<ManagerFollowupAssignment | null>(null);

  // Forms state
  const [techSkills, setTechSkills] = React.useState("");
  const [relExp, setRelExp] = React.useState("");
  const [commAssessment, setCommAssessment] = React.useState("");
  const [jobMatch, setJobMatch] = React.useState("");
  const [screeningNotes, setScreeningNotes] = React.useState("");
  const [screeningResult, setScreeningResult] =
    React.useState<ScreeningResult>("SUITABLE");
  const [notSuitableReason, setNotSuitableReason] = React.useState("");
  const [questionAnswers, setQuestionAnswers] = React.useState<Record<string, string>>({});

  const [shortlistNotes, setShortlistNotes] = React.useState("");
  const [shortlistDecision, setShortlistDecision] =
    React.useState<ShortlistDecision>("RECOMMENDED");
  const [expectedRound, setExpectedRound] =
    React.useState<InterviewRound>("TECHNICAL");

  const [ivRound, setIvRound] = React.useState<InterviewRound>("TECHNICAL");
  const [ivMode, setIvMode] = React.useState<InterviewMode>("VIDEO");
  const [ivDateTime, setIvDateTime] = React.useState("");
  const [interviewerName, setInterviewerName] = React.useState("");

  const [candFollowupAt, setCandFollowupAt] = React.useState("");
  const [candFollowupReason, setCandFollowupReason] = React.useState("");
  const [candFollowupNextAction, setCandFollowupNextAction] = React.useState("");
  const [selectedCandFollowup, setSelectedCandFollowup] =
    React.useState<RecruitmentCandidateFollowup | null>(null);

  const [nextStage, setNextStage] = React.useState<ApplicationStage>("SHORTLISTED");
  const [stageRemarks, setStageRemarks] = React.useState("");
  const [verifiedStageUpdate, setVerifiedStageUpdate] = React.useState(false);

  const detailQuery = useQuery({
    queryKey: ["recruitment", "application-detail", applicationId],
    queryFn: () => getApplicationDetail(applicationId),
    enabled: Boolean(applicationId),
  });
  const recruitersQuery = useQuery({
    queryKey: ["recruitment", "recruiters"],
    queryFn: listRecruiters,
  });

  const refreshDetail = () => {
    void queryClient.invalidateQueries({
      queryKey: ["recruitment", "application-detail", applicationId],
    });
    void queryClient.invalidateQueries({
      queryKey: ["crm-activity-notifications"],
    });
  };

  // Permissions
  const canSubmitCall = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_CALLING_SUBMIT);
  const canScreen = isSuperAdmin || hasAnyPermission(PERMISSIONS.RECRUITMENT_SCREENING_CREATE, PERMISSIONS.RECRUITMENT_SCREENING_UPDATE);
  const canReviewScreen = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_SCREENING_REVIEW);
  const canUploadResume = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_RESUME_UPLOAD);
  const canDownloadResume = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_RESUME_DOWNLOAD);
  const canScheduleInterview = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_INTERVIEWS_CREATE);
  const canCreateFollowup = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_FOLLOWUPS_CREATE);
  const canUpdateFollowup =
    isSuperAdmin ||
    hasAnyPermission(
      PERMISSIONS.RECRUITMENT_FOLLOWUPS_UPDATE,
      PERMISSIONS.RECRUITMENT_FOLLOWUPS_COMPLETE,
    );
  const canReassignFollowup =
    isSuperAdmin ||
    hasAnyPermission(
      PERMISSIONS.RECRUITMENT_FOLLOWUPS_REASSIGN,
      PERMISSIONS.RECRUITMENT_FOLLOWUPS_ASSIGN,
    );
  const canCreateInternalReq = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_INTERNAL_FOLLOWUPS_CREATE);
  const canRespondInternal = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_INTERNAL_FOLLOWUPS_RESPOND);
  const canReassignInternal = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_INTERNAL_FOLLOWUPS_REASSIGN);
  const canAssignMfa = isSuperAdmin || hasPermission(PERMISSIONS.RECRUITMENT_FOLLOWUPS_ASSIGN);
  const canCompleteMfa = isSuperAdmin || hasAnyPermission(PERMISSIONS.RECRUITMENT_FOLLOWUPS_COMPLETE, PERMISSIONS.RECRUITMENT_FOLLOWUPS_UPDATE);
  const canCreateNotes =
    isSuperAdmin ||
    hasAnyPermission(
      PERMISSIONS.RECRUITMENT_CANDIDATES_CREATE,
      PERMISSIONS.RECRUITMENT_CANDIDATES_UPDATE,
      PERMISSIONS.RECRUITMENT_CALLING_SUBMIT,
    );
  const isManagerActor =
    isSuperAdmin || canRespondInternal || canReviewScreen || canAssignMfa;

  const bundle = detailQuery.data;
  const app = bundle?.application;
  const recruiters = recruitersQuery.data ?? [];
  const managersList = recruiters.filter((r) =>
    r.roleKeys.some((k) =>
      ["hr-manager", "hr_manager", "hr", "super-admin", "admin"].includes(
        k.trim().toLowerCase(),
      ),
    ),
  );
  const executivesList = recruiters.filter(
    (r) =>
      r.roleKeys.some((k) =>
        ["hr-executive", "hr_executive"].includes(k.trim().toLowerCase()),
      ) ||
      r.roleKeys.length === 0 ||
      isSuperAdmin,
  );
  const recruiterNameMap = React.useMemo(
    () => new Map(recruiters.map((r) => [r.id, r.name])),
    [recruiters],
  );

  React.useEffect(() => {
    if (!app?.screening) return;
    setTechSkills(app.screening.technicalSkills ?? "");
    setRelExp(
      app.screening.relevantExperience !== null &&
        app.screening.relevantExperience !== undefined
        ? String(app.screening.relevantExperience)
        : "",
    );
    setCommAssessment(app.screening.communicationAssessment ?? "");
    setJobMatch(app.screening.jobMatch ?? "");
    setScreeningNotes(app.screening.screeningNotes ?? "");
    setScreeningResult(app.screening.screeningResult);
  }, [app?.id]);

  if (detailQuery.isLoading) {
    return (
      <div className="p-8 text-center text-sm text-muted-foreground">
        Loading candidate application details...
      </div>
    );
  }

  if (!bundle || !app) {
    return (
      <div className="p-8 text-center space-y-3">
        <p className="text-sm text-destructive">
          Application not found or outside your authorized scope.
        </p>
        <Button asChild size="sm" variant="outline">
          <Link href="/hr/recruitment">
            <ArrowLeft className="h-3.5 w-3.5 mr-1" />
            Back to Recruitment Workspace
          </Link>
        </Button>
      </div>
    );
  }

  const rateLimit = bundle.callRateLimitStatus;
  const latestInternal = bundle.internalFollowupRequests[0] ?? null;

  const handleResumeUpload = async (file: File | null) => {
    if (!file) return;
    try {
      await uploadApplicationResume(app.id, file);
      toast.success("Resume uploaded securely to private S3 vault.");
      refreshDetail();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Resume upload failed");
    }
  };

  const handleResumeDownload = async (version?: number) => {
    try {
      const res = await getResumeSignedDownloadUrl(app.id, version);
      window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
      toast.success(`Opening signed download (${res.expiresInSeconds}s expiry).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Resume download failed");
    }
  };

  const handleScreeningSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (screeningResult === "NOT_SUITABLE" && !notSuitableReason.trim()) {
      toast.error("Reason is required when screening result is Not Suitable.");
      return;
    }
    const questions = app.job?.screeningQuestions ?? [];
    try {
      await submitScreening(app.id, {
        technicalSkills: techSkills.trim() || undefined,
        relevantExperience: relExp ? Number(relExp) : undefined,
        communicationAssessment: commAssessment.trim() || undefined,
        jobMatch: jobMatch.trim() || undefined,
        screeningNotes: screeningNotes.trim() || undefined,
        screeningResult,
        notSuitableReason: notSuitableReason.trim() || undefined,
        questionAnswers: questions.map((q) => ({
          questionId: q.questionId,
          prompt: q.prompt,
          answer: questionAnswers[q.questionId] ?? "",
        })),
      });
      toast.success("Screening assessment saved.");
      refreshDetail();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit screening");
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Button asChild size="sm" variant="ghost" className="h-7 px-2">
              <Link href="/hr/recruitment">
                <ArrowLeft className="h-3.5 w-3.5 mr-1" />
                Recruitment
              </Link>
            </Button>
            <Badge variant="outline">{app.applicationCode}</Badge>
            <Badge variant="default">{app.stage.replace(/_/g, " ")}</Badge>
            <Badge variant="secondary">{app.source.replace(/_/g, " ")}</Badge>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            {app.candidate?.name || app.candidate?.candidateCode || "Draft Candidate"} —{" "}
            {app.job?.title || app.job?.jobCode || "Job"}
          </h1>
          <p className="text-xs text-muted-foreground">
            {app.client?.name || app.client?.clientCode || "Client"} •{" "}
            {app.candidate?.mobile || "No mobile"} •{" "}
            {app.candidate?.email || "No email"} • Candidate Master{" "}
            {app.candidate?.candidateCode}
          </p>
          {app.remarks && (
            <p className="text-xs text-muted-foreground">
              Sourcing Remarks: <span className="text-foreground">{app.remarks}</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canSubmitCall && (
            <Button
              size="sm"
              className="gap-1.5"
              onClick={() => setShowCallModal(true)}
            >
              <PhoneCall className="h-3.5 w-3.5" />
              Log Call Outcome
              {rateLimit.isInCooldown
                ? ` (Cooldown ${formatMmSs(rateLimit.remainingCooldownSeconds)})`
                : ` (${rateLimit.remainingCalls}/${rateLimit.maxCalls})`}
            </Button>
          )}
          {canCreateInternalReq && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() => setShowRequestManager(true)}
            >
              <Send className="h-3.5 w-3.5" />
              Request Manager Status Update
            </Button>
          )}
          {canAssignMfa && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() => setShowAssignFollowup(true)}
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              Assign Follow-up to Executive
            </Button>
          )}
        </div>
      </div>

      {/* Read-Only System Generated Five Audit Fields */}
      <Card className="p-3.5 border-primary/20 bg-primary/5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-primary mb-2">
          <ShieldCheck className="h-3.5 w-3.5" />
          System-Generated Read-Only Audit Trail (Server UTC)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div>
            <div className="text-[11px] text-muted-foreground">Created By</div>
            <div className="font-medium">
              {recruiterNameMap.get(app.createdBy) ?? app.createdBy}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">Created Date</div>
            <div className="font-medium">
              {app.createdAt ? new Date(app.createdAt).toLocaleString() : "—"}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">Timestamp</div>
            <div className="font-medium">
              {app.timestamp ? new Date(app.timestamp).toLocaleString() : "—"}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">Submitted At</div>
            <div className="font-medium">
              {app.submittedAt ? new Date(app.submittedAt).toLocaleString() : "—"}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">
              Last Contacted (Call Only)
            </div>
            <div className="font-medium">
              {app.lastContactedAt
                ? new Date(app.lastContactedAt).toLocaleString()
                : "Never contacted"}
            </div>
          </div>
        </div>
      </Card>

      {/* Latest Manager Response Banner */}
      {latestInternal?.latestResponse && (
        <Card className="p-3.5 border-emerald-500/30 bg-emerald-500/5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" />
              Latest HR Manager Status ({latestInternal.requestCode}):{" "}
              {latestInternal.latestResponse.responseStatus.replace(/_/g, " ")}
            </div>
            <div className="text-muted-foreground mt-0.5">
              Responded by {latestInternal.latestResponse.respondedByName} on{" "}
              {new Date(latestInternal.latestResponse.submittedAt).toLocaleString()}
              {latestInternal.latestResponse.clientFeedback
                ? ` — ${latestInternal.latestResponse.clientFeedback}`
                : ""}
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setSelectedInternalReq(latestInternal)}
          >
            View Request History
          </Button>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* LEFT 2 COLUMNS: PIPELINE SECTIONS */}
        <div className="lg:col-span-2 space-y-5">
          {/* Manual Call History (NO Start Call Timer/Timestamp) */}
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold flex items-center gap-1.5">
                <PhoneCall className="h-4 w-4 text-primary" />
                Manual Phone Call Attempts ({bundle.callAttempts.length})
              </h2>
              {canSubmitCall && (
                <Button size="sm" variant="outline" onClick={() => setShowCallModal(true)}>
                  Record Call Outcome
                </Button>
              )}
            </div>
            <div className="space-y-2 text-xs">
              {bundle.callAttempts.map((c) => (
                <div
                  key={c.id}
                  className="rounded-md border border-border p-2.5 space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-medium">
                      <span>{c.callAttemptCode}</span>
                      <Badge variant="outline">{c.callStatus.replace(/_/g, " ")}</Badge>
                      <Badge variant="secondary">{c.candidateInterest}</Badge>
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      Submitted At: {new Date(c.submittedAt).toLocaleString()}
                    </span>
                  </div>
                  {c.remarks && <p className="text-muted-foreground">{c.remarks}</p>}
                  {c.rejectionReason && (
                    <p className="text-rose-600">Reason: {c.rejectionReason}</p>
                  )}
                </div>
              ))}
              {bundle.callAttempts.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No phone call outcomes recorded for this application yet.
                </p>
              )}
            </div>
          </Card>

          {/* Screening & Manager Screening Review */}
          <Card className="p-4 space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <ClipboardCheck className="h-4 w-4 text-primary" />
              Candidate Screening ({app.screening?.screeningResult ?? "PENDING"})
            </h2>
            {app.screening && (
              <div className="rounded-md border border-border/60 bg-muted/20 p-2.5 text-xs space-y-1">
                <div className="flex flex-wrap gap-3 text-muted-foreground">
                  <span>Tech: {app.screening.technicalSkills || "—"}</span>
                  <span>
                    Rel Exp: {app.screening.relevantExperience ?? "—"} yrs
                  </span>
                  <span>Comm: {app.screening.communicationAssessment || "—"}</span>
                  <span>Match: {app.screening.jobMatch || "—"}</span>
                </div>
                {app.screening.screeningNotes && (
                  <p className="text-muted-foreground">
                    Notes: {app.screening.screeningNotes}
                  </p>
                )}
              </div>
            )}
            {(canScreen || canReviewScreen) && (
              <form onSubmit={(e) => void handleScreeningSubmit(e)} className="space-y-3 text-xs">
                {canScreen && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Input
                        label="Technical Skills Assessment"
                        value={techSkills}
                        onChange={(e) => setTechSkills(e.target.value)}
                      />
                      <Input
                        label="Relevant Experience (yrs)"
                        type="number"
                        step="0.5"
                        value={relExp}
                        onChange={(e) => setRelExp(e.target.value)}
                      />
                      <Input
                        label="Communication Assessment"
                        value={commAssessment}
                        onChange={(e) => setCommAssessment(e.target.value)}
                      />
                      <Input
                        label="Job Match Summary"
                        value={jobMatch}
                        onChange={(e) => setJobMatch(e.target.value)}
                      />
                    </div>

                    {(app.job?.screeningQuestions ?? []).length > 0 && (
                      <div className="space-y-2 rounded-md border border-border/60 p-2.5">
                        <div className="font-semibold">Job-Specific Screening Questions</div>
                        {(app.job?.screeningQuestions ?? []).map((q) => (
                          <Input
                            key={q.questionId}
                            label={q.prompt}
                            required={q.required}
                            value={questionAnswers[q.questionId] ?? ""}
                            onChange={(e) =>
                              setQuestionAnswers((prev) => ({
                                ...prev,
                                [q.questionId]: e.target.value,
                              }))
                            }
                          />
                        ))}
                      </div>
                    )}

                    <Textarea
                      label="Screening Notes"
                      rows={2}
                      value={screeningNotes}
                      onChange={(e) => setScreeningNotes(e.target.value)}
                    />
                  </>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Select
                    label="Screening Result"
                    required
                    value={screeningResult}
                    options={[
                      { value: "PENDING", label: "Pending" },
                      { value: "SUITABLE", label: "Suitable" },
                      { value: "HOLD", label: "Hold" },
                      { value: "NOT_SUITABLE", label: "Not Suitable" },
                    ]}
                    onChange={(e) => setScreeningResult(e.target.value as ScreeningResult)}
                  />
                  {screeningResult === "NOT_SUITABLE" && (
                    <Input
                      label="Not Suitable Reason"
                      required
                      value={notSuitableReason}
                      onChange={(e) => setNotSuitableReason(e.target.value)}
                    />
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {canScreen && (
                    <Button type="submit" size="sm">
                      Save Screening
                    </Button>
                  )}
                  {canReviewScreen && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void reviewScreening(app.id, {
                          screeningResult,
                          notSuitableReason: notSuitableReason.trim() || undefined,
                          reviewRemarks: "Manager screening review confirmed",
                        })
                          .then(() => {
                            toast.success("Manager screening review recorded.");
                            refreshDetail();
                          })
                          .catch((err: unknown) =>
                            toast.error(
                              err instanceof Error ? err.message : "Review failed",
                            ),
                          )
                      }
                    >
                      Approve / Finalize Screening Review
                    </Button>
                  )}
                </div>
              </form>
            )}
          </Card>

          {/* Shortlisting & Stage Control */}
          <Card className="p-4 space-y-3 text-xs">
            <h2 className="text-sm font-semibold">
              Shortlist Recommendation &amp; Manager Selection Decision
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Shortlist Recommendation"
                value={shortlistDecision}
                options={[
                  { value: "RECOMMENDED", label: "Recommended" },
                  { value: "FURTHER_DISCUSSION", label: "Further Discussion" },
                  { value: "NOT_RECOMMENDED", label: "Not Recommended" },
                ]}
                onChange={(e) => setShortlistDecision(e.target.value as ShortlistDecision)}
              />
              <Select
                label="Expected Interview Round"
                value={expectedRound}
                options={[
                  { value: "HR_SCREENING", label: "HR Screening" },
                  { value: "TECHNICAL", label: "Technical" },
                  { value: "MANAGER", label: "Manager" },
                  { value: "CLIENT_FINAL", label: "Client Final" },
                ]}
                onChange={(e) => setExpectedRound(e.target.value as InterviewRound)}
              />
            </div>
            <Input
              label="Recommendation Notes"
              value={shortlistNotes}
              onChange={(e) => setShortlistNotes(e.target.value)}
              placeholder="Required when recommending for shortlisting..."
            />
            <div className="flex flex-wrap gap-2">
              {canScreen && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    void recommendShortlist(app.id, {
                      decision: shortlistDecision,
                      notes: shortlistNotes.trim() || undefined,
                      expectedInterviewRound: expectedRound,
                    })
                      .then(() => {
                        toast.success("Shortlist recommendation submitted.");
                        refreshDetail();
                      })
                      .catch((err: unknown) =>
                        toast.error(err instanceof Error ? err.message : "Failed"),
                      )
                  }
                >
                  Submit Recommendation
                </Button>
              )}
              {isManagerActor && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void decideShortlist(app.id, {
                        decision: "SHORTLISTED",
                        reviewRemarks: "Shortlisted by HR Manager",
                      }).then(() => {
                        toast.success("Candidate Shortlisted.");
                        refreshDetail();
                      })
                    }
                  >
                    Approve Shortlist
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() =>
                      void decideShortlist(app.id, {
                        decision: "REJECTED",
                        reviewRemarks: shortlistNotes.trim() || "Rejected in shortlist review",
                      }).then(() => {
                        toast.success("Candidate Rejected.");
                        refreshDetail();
                      })
                    }
                  >
                    Reject
                  </Button>
                </>
              )}
            </div>

            {isManagerActor && (
              <div className="pt-3 border-t border-border space-y-2">
                <div className="font-semibold">Manager Selection / Offer / Joining Transition</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Select
                    value={nextStage}
                    options={[
                      "SHORTLISTED",
                      "INTERVIEW_SCHEDULED",
                      "INTERVIEW_COMPLETED",
                      "SELECTED",
                      "NOT_SELECTED",
                      "REJECTED",
                      "OFFER_RELEASED",
                      "OFFER_ACCEPTED",
                      "OFFER_DECLINED",
                      "JOINED",
                      "NOT_JOINED",
                      "CLOSED",
                    ].map((s) => ({ value: s, label: s.replace(/_/g, " ") }))}
                    onChange={(e) => setNextStage(e.target.value as ApplicationStage)}
                  />
                  <Input
                    value={stageRemarks}
                    onChange={(e) => setStageRemarks(e.target.value)}
                    placeholder="Feedback or rejection reason..."
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={verifiedStageUpdate}
                      onChange={(e) => setVerifiedStageUpdate(e.target.checked)}
                    />
                    Verified client update (required for Selected / Offer / Joined)
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      void transitionApplicationStage(app.id, {
                        stage: nextStage,
                        remarks: stageRemarks.trim() || undefined,
                        rejectionReason:
                          nextStage === "REJECTED" || nextStage === "NOT_SELECTED"
                            ? stageRemarks.trim()
                            : undefined,
                        isVerifiedClientUpdate: verifiedStageUpdate,
                      })
                        .then(() => {
                          toast.success(`Stage moved to ${nextStage}.`);
                          refreshDetail();
                        })
                        .catch((err: unknown) =>
                          toast.error(err instanceof Error ? err.message : "Failed"),
                        )
                    }
                  >
                    Apply Stage Change
                  </Button>
                </div>
              </div>
            )}
          </Card>

          {/* Candidate Notes / Comments (Strictly Separate from Call Attempts) */}
          <CandidateNotesSection
            applicationId={app.id}
            notes={bundle.notes ?? []}
            currentUserId={user?.id ?? ""}
            isSuperAdmin={isSuperAdmin}
            isManagerActor={isManagerActor}
            canCreate={canCreateNotes}
            canEditAny={isSuperAdmin || isManagerActor}
            onChanged={() => refreshDetail()}
          />

          {/* Two-Way Internal Follow-up Panels */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-sm">
                  Exec→Manager Requests ({bundle.internalFollowupRequests.length})
                </h3>
                {canCreateInternalReq && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setShowRequestManager(true)}
                  >
                    New Request
                  </Button>
                )}
              </div>
              {bundle.internalFollowupRequests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-md border border-border p-2.5 space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1 font-medium">
                    <div className="flex items-center gap-1.5">
                      <span>{req.requestCode}</span>
                      <Badge variant={req.isOverdue ? "destructive" : "secondary"}>
                        {req.priority}
                      </Badge>
                    </div>
                    <Badge variant="outline">{req.status.replace(/_/g, " ")}</Badge>
                  </div>
                  <p className="text-muted-foreground line-clamp-2">{req.requestMessage}</p>
                  <div className="text-[11px] text-muted-foreground">
                    By: {req.requestedByName ?? "Executive"} • Mgr:{" "}
                    {req.assignedHrManagerName ?? "Manager"}
                    {req.slaDueAt ? ` • SLA: ${new Date(req.slaDueAt).toLocaleString()}` : ""}
                  </div>
                  {req.latestResponse && (
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                      Response: {req.latestResponse.responseStatus.replace(/_/g, " ")} (
                      {req.latestResponse.respondedByName})
                    </div>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => setSelectedInternalReq(req)}
                  >
                    Open Conversation &amp; Response
                  </Button>
                </div>
              ))}
              {bundle.internalFollowupRequests.length === 0 && (
                <p className="text-muted-foreground">No internal status requests yet.</p>
              )}
            </Card>

            <Card className="p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-sm">
                  Manager Follow-ups ({bundle.managerFollowupAssignments.length})
                </h3>
                {canAssignMfa && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setShowAssignFollowup(true)}
                  >
                    Assign
                  </Button>
                )}
              </div>
              {bundle.managerFollowupAssignments.map((mfa) => (
                <div
                  key={mfa.id}
                  className="rounded-md border border-border p-2.5 space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1 font-medium">
                    <div className="flex items-center gap-1.5">
                      <span>{mfa.followupCode}</span>
                      <Badge variant={mfa.isOverdue ? "destructive" : "secondary"}>
                        {mfa.priority}
                      </Badge>
                    </div>
                    <Badge variant="outline">{mfa.status.replace(/_/g, " ")}</Badge>
                  </div>
                  <p className="text-muted-foreground line-clamp-2">{mfa.instructions}</p>
                  <div className="text-[11px] text-muted-foreground">
                    Exec: {mfa.assignedExecutiveName ?? "Executive"} • Due:{" "}
                    {new Date(mfa.dueAt).toLocaleString()}
                  </div>
                  {mfa.completionRemarks && (
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                      Outcome: {mfa.completionRemarks}
                    </div>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => setSelectedManagerFollowup(mfa)}
                  >
                    Update / Complete
                  </Button>
                </div>
              ))}
              {bundle.managerFollowupAssignments.length === 0 && (
                <p className="text-muted-foreground">No follow-ups assigned by Manager.</p>
              )}
            </Card>
          </div>
        </div>

        {/* RIGHT COLUMN: RESUME VAULT, INTERVIEWS, FOLLOW-UPS, OTHER JOB APPS */}
        <div className="space-y-5 text-xs">
          {/* Private S3 Resume Versioning */}
          <Card className="p-4 space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <FileText className="h-4 w-4 text-primary" />
              Private Resume Vault ({app.resumeVersions.length})
            </h2>
            {canUploadResume && (
              <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-border p-3 cursor-pointer hover:bg-muted/30">
                <Upload className="h-4 w-4 text-primary" />
                <span>Upload PDF / DOC / DOCX (Max 10 MB)</span>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="hidden"
                  onChange={(e) => void handleResumeUpload(e.target.files?.[0] ?? null)}
                />
              </label>
            )}
            <div className="space-y-1.5">
              {app.resumeVersions.map((rv) => (
                <div
                  key={rv.versionNumber}
                  className="flex items-center justify-between gap-2 rounded border border-border/60 p-2"
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">
                      v{rv.versionNumber}: {rv.originalFileName}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      {Math.round(rv.sizeBytes / 1024)} KB •{" "}
                      {new Date(rv.uploadedAt).toLocaleDateString()}
                    </div>
                  </div>
                  {canDownloadResume && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleResumeDownload(rv.versionNumber)}
                    >
                      <Download className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </Card>

          {/* Schedule Interview */}
          <Card className="p-4 space-y-3">
            <h2 className="text-sm font-semibold">Interviews ({bundle.interviews.length})</h2>
            {canScheduleInterview && (
              <div className="space-y-2 border-b border-border pb-3">
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    value={ivRound}
                    options={[
                      { value: "HR_SCREENING", label: "HR Screening" },
                      { value: "TECHNICAL", label: "Technical" },
                      { value: "MANAGER", label: "Manager" },
                      { value: "CLIENT_FINAL", label: "Client Final" },
                      { value: "FINAL_HR", label: "Final HR" },
                    ]}
                    onChange={(e) => setIvRound(e.target.value as InterviewRound)}
                  />
                  <Select
                    value={ivMode}
                    options={[
                      { value: "VIDEO", label: "Video" },
                      { value: "IN_PERSON", label: "In-Person" },
                      { value: "PHONE", label: "Phone" },
                      { value: "CLIENT_PANEL", label: "Client Panel" },
                    ]}
                    onChange={(e) => setIvMode(e.target.value as InterviewMode)}
                  />
                </div>
                <Input
                  type="datetime-local"
                  value={ivDateTime}
                  onChange={(e) => setIvDateTime(e.target.value)}
                />
                <Input
                  placeholder="Interviewer name"
                  value={interviewerName}
                  onChange={(e) => setInterviewerName(e.target.value)}
                />
                <Button
                  size="sm"
                  className="w-full"
                  disabled={!ivDateTime}
                  onClick={() =>
                    void scheduleInterview(app.id, {
                      round: ivRound,
                      mode: ivMode,
                      scheduledAt: new Date(ivDateTime).toISOString(),
                      interviewerName: interviewerName.trim() || undefined,
                    })
                      .then(() => {
                        toast.success("Interview scheduled.");
                        setIvDateTime("");
                        setInterviewerName("");
                        refreshDetail();
                      })
                      .catch((err: unknown) =>
                        toast.error(err instanceof Error ? err.message : "Failed"),
                      )
                  }
                >
                  Schedule Interview Round
                </Button>
              </div>
            )}
            <div className="space-y-1.5">
              {bundle.interviews.map((iv) => (
                <div key={iv.id} className="rounded border border-border/60 p-2">
                  <div className="font-medium flex justify-between">
                    <span>
                      {iv.interviewCode} • {iv.round.replace(/_/g, " ")}
                    </span>
                    <Badge variant="outline">{iv.status}</Badge>
                  </div>
                  <div className="text-muted-foreground">
                    {new Date(iv.scheduledAt).toLocaleString()} ({iv.mode})
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Candidate Follow-ups */}
          <Card className="p-4 space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <CalendarClock className="h-4 w-4 text-primary" />
              Candidate Follow-ups ({bundle.candidateFollowups.length})
            </h2>
            {canCreateFollowup && (
              <div className="space-y-2 border-b border-border pb-3">
                <Input
                  type="datetime-local"
                  value={candFollowupAt}
                  onChange={(e) => setCandFollowupAt(e.target.value)}
                />
                <Input
                  placeholder="Follow-up reason..."
                  value={candFollowupReason}
                  onChange={(e) => setCandFollowupReason(e.target.value)}
                />
                <Input
                  placeholder="Next action (optional)..."
                  value={candFollowupNextAction}
                  onChange={(e) => setCandFollowupNextAction(e.target.value)}
                />
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full"
                  disabled={!candFollowupAt || candFollowupReason.trim().length < 3}
                  onClick={() =>
                    void createCandidateFollowup(app.id, {
                      scheduledAt: new Date(candFollowupAt).toISOString(),
                      reason: candFollowupReason.trim(),
                      nextAction: candFollowupNextAction.trim() || undefined,
                    })
                      .then(() => {
                        toast.success("Candidate follow-up scheduled.");
                        setCandFollowupAt("");
                        setCandFollowupReason("");
                        setCandFollowupNextAction("");
                        refreshDetail();
                      })
                      .catch((err: unknown) =>
                        toast.error(err instanceof Error ? err.message : "Failed"),
                      )
                  }
                >
                  Schedule Candidate Follow-up
                </Button>
              </div>
            )}
            <div className="space-y-1.5">
              {bundle.candidateFollowups.map((f) => {
                const resolvedBucket = f.bucket ?? f.computedBucket ?? f.status;
                return (
                  <div key={f.id} className="rounded border border-border/60 p-2 space-y-1">
                    <div className="font-medium flex items-center justify-between gap-2">
                      <span>{f.followupCode}</span>
                      <div className="flex items-center gap-1">
                        <Badge
                          variant={
                            resolvedBucket === "OVERDUE"
                              ? "destructive"
                              : resolvedBucket === "DUE_TODAY"
                                ? "default"
                                : "outline"
                          }
                        >
                          {resolvedBucket.replace(/_/g, " ")}
                        </Badge>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-6 px-2 text-[11px]"
                          onClick={() => setSelectedCandFollowup(f)}
                        >
                          {canUpdateFollowup ? "Manage" : "History"}
                        </Button>
                      </div>
                    </div>
                    <div className="text-muted-foreground">{f.reason}</div>
                    {f.nextAction && (
                      <div className="text-[10px] text-muted-foreground">
                        Next Action: {f.nextAction}
                      </div>
                    )}
                    {f.completionRemarks && (
                      <div className="text-[10px] text-emerald-500">
                        Outcome: {f.completionRemarks}
                      </div>
                    )}
                    <div className="text-[10px] text-muted-foreground flex flex-wrap justify-between gap-1">
                      <span>Due: {new Date(f.scheduledAt).toLocaleString()}</span>
                      <span>Owner: {f.ownerName || "Executive"}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Other Applications for Same Person (Identity Isolation) */}
          {bundle.otherApplicationsForCandidate.length > 0 && (
            <Card className="p-4 space-y-2">
              <h3 className="text-sm font-semibold">
                Other Job Applications for This Candidate (
                {bundle.otherApplicationsForCandidate.length})
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Each job application maintains isolated calling, screening, and outcome
                history.
              </p>
              {bundle.otherApplicationsForCandidate.map((other) => (
                <Link
                  key={other.id}
                  href={`/hr/recruitment/applications/${other.id}`}
                  className="flex items-center justify-between gap-2 rounded border border-border/60 p-2 hover:bg-muted/30"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-primary block">
                      {other.applicationCode}
                    </span>
                    <span className="text-[11px] text-muted-foreground truncate block">
                      {other.jobTitle ?? "Job Profile"} • {other.clientName ?? "Client"}
                    </span>
                  </div>
                  <Badge variant="outline" className="shrink-0">
                    {other.stage.replace(/_/g, " ")}
                  </Badge>
                </Link>
              ))}
            </Card>
          )}
        </div>
      </div>

      {/* Modals */}
      <CallingOutcomeModal
        open={showCallModal}
        onOpenChange={setShowCallModal}
        application={app}
        rateLimitStatus={rateLimit}
        onSubmitted={() => refreshDetail()}
      />

      <RequestManagerUpdateModal
        open={showRequestManager}
        onOpenChange={setShowRequestManager}
        applicationId={app.id}
        candidateName={app.candidate?.name ?? undefined}
        defaultManagerId={app.assignedHrManagerId}
        managers={managersList}
        canSelectManager={isSuperAdmin || canRespondInternal}
        onCreated={() => refreshDetail()}
      />

      <AssignManagerFollowupModal
        open={showAssignFollowup}
        onOpenChange={setShowAssignFollowup}
        applicationId={app.id}
        taskId={app.taskId}
        candidateName={app.candidate?.name ?? undefined}
        defaultExecutiveId={app.assignedExecutiveId}
        executives={executivesList}
        onCreated={() => refreshDetail()}
      />

      <InternalFollowupDetailDialog
        open={Boolean(selectedInternalReq)}
        onOpenChange={(open) => {
          if (!open) setSelectedInternalReq(null);
        }}
        request={selectedInternalReq}
        canRespond={canRespondInternal}
        canReassign={canReassignInternal}
        canReopen={isSuperAdmin || canRespondInternal || canCreateInternalReq}
        canClose={isSuperAdmin || canRespondInternal}
        managers={managersList}
        onUpdated={(updated) => {
          setSelectedInternalReq(updated);
          refreshDetail();
        }}
      />

      <ManagerFollowupActionDialog
        open={Boolean(selectedManagerFollowup)}
        onOpenChange={(open) => {
          if (!open) setSelectedManagerFollowup(null);
        }}
        assignment={selectedManagerFollowup}
        canComplete={canCompleteMfa}
        canReopen={canAssignMfa}
        canReassign={isSuperAdmin || canAssignMfa}
        executives={executivesList}
        onUpdated={(updated) => {
          setSelectedManagerFollowup(updated);
          refreshDetail();
        }}
      />

      <CandidateFollowupActionModal
        open={Boolean(selectedCandFollowup)}
        onOpenChange={(open) => {
          if (!open) setSelectedCandFollowup(null);
        }}
        followup={selectedCandFollowup}
        canUpdate={canUpdateFollowup}
        canReassign={canReassignFollowup}
        executives={executivesList}
        onUpdated={() => refreshDetail()}
      />
    </div>
  );
}
