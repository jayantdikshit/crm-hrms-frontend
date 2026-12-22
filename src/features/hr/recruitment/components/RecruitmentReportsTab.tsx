"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Briefcase,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Search,
  Settings2,
  ShieldCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  listClientHiringProgress,
  updateRecruitmentSettings,
} from "../recruitmentService";
import type {
  RecruiterOption,
  RecruitmentAuditTimelineEntry,
  RecruitmentClient,
  RecruitmentDashboardReport,
  RecruitmentJob,
  RecruitmentSettings,
} from "../types";

interface RecruitmentReportsTabProps {
  report: RecruitmentDashboardReport | null;
  timeline: RecruitmentAuditTimelineEntry[];
  settings: RecruitmentSettings | null;
  recruiters: RecruiterOption[];
  clients: RecruitmentClient[];
  jobs: RecruitmentJob[];
  canManageSettings: boolean;
  canViewAudit: boolean;
  onSettingsUpdated: (updated: RecruitmentSettings) => void;
}

export function RecruitmentReportsTab({
  report,
  timeline,
  settings,
  recruiters,
  clients,
  jobs,
  canManageSettings,
  canViewAudit,
  onSettingsUpdated,
}: RecruitmentReportsTabProps) {
  const [maxCalls, setMaxCalls] = React.useState(
    String(settings?.callRateLimitMaxCalls ?? 3),
  );
  const [windowSec, setWindowSec] = React.useState(
    String(settings?.callRateLimitWindowSeconds ?? 300),
  );
  const [cooldownSec, setCooldownSec] = React.useState(
    String(settings?.callRateLimitCooldownSeconds ?? 120),
  );
  const [slaHours, setSlaHours] = React.useState(
    String(settings?.internalFollowupSlaHours ?? 24),
  );
  const [timezone, setTimezone] = React.useState(
    settings?.displayTimezone ?? "Asia/Kolkata",
  );
  const [savingSettings, setSavingSettings] = React.useState(false);

  const [clientPage, setClientPage] = React.useState(1);
  const [clientSearch, setClientSearch] = React.useState("");
  const [clientStatusFilter, setClientStatusFilter] = React.useState("");

  React.useEffect(() => {
    if (!settings) return;
    setMaxCalls(String(settings.callRateLimitMaxCalls));
    setWindowSec(String(settings.callRateLimitWindowSeconds));
    setCooldownSec(String(settings.callRateLimitCooldownSeconds));
    setSlaHours(String(settings.internalFollowupSlaHours));
    setTimezone(settings.displayTimezone);
  }, [settings]);

  const clientProgressQuery = useQuery({
    queryKey: [
      "recruitment",
      "reports",
      "client-progress",
      clientPage,
      clientSearch,
      clientStatusFilter,
    ],
    queryFn: () =>
      listClientHiringProgress({
        page: clientPage,
        limit: 10,
        search: clientSearch.trim() || undefined,
        status: clientStatusFilter || undefined,
      }),
  });

  const recruiterNameMap = React.useMemo(
    () => new Map(recruiters.map((r) => [r.id, r.name])),
    [recruiters],
  );
  const clientNameMap = React.useMemo(
    () => new Map(clients.map((c) => [c._id, c.name || c.clientCode])),
    [clients],
  );
  const jobNameMap = React.useMemo(
    () => new Map(jobs.map((j) => [j._id, j.title || j.jobCode])),
    [jobs],
  );

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const updated = await updateRecruitmentSettings({
        callRateLimitMaxCalls: Number(maxCalls),
        callRateLimitWindowSeconds: Number(windowSec),
        callRateLimitCooldownSeconds: Number(cooldownSec),
        internalFollowupSlaHours: Number(slaHours),
        displayTimezone: timezone.trim() || "Asia/Kolkata",
      });
      onSettingsUpdated(updated);
      toast.success("Recruitment rate-limit and SLA settings updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSavingSettings(false);
    }
  };

  const ov = report?.overview;
  const clientRows =
    clientProgressQuery.data?.data ?? report?.clientHiringProgress ?? [];
  const clientMeta = clientProgressQuery.data?.meta;

  return (
    <div className="space-y-5">
      {ov && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <Card className="p-3">
              <div className="text-[11px] text-muted-foreground">Active Clients</div>
              <div className="text-lg font-bold mt-0.5">
                {ov.activeClients}
                <span className="text-xs font-normal text-muted-foreground ml-1">
                  / {ov.totalClients}
                </span>
              </div>
            </Card>
            <Card className="p-3">
              <div className="text-[11px] text-muted-foreground">Total Job Profiles</div>
              <div className="text-lg font-bold mt-0.5">{ov.totalJobProfiles}</div>
            </Card>
            <Card className="p-3">
              <div className="text-[11px] text-muted-foreground">Total Openings</div>
              <div className="text-lg font-bold mt-0.5">{ov.totalOpenings}</div>
            </Card>
            <Card className="p-3">
              <div className="text-[11px] text-muted-foreground">Candidates Submitted</div>
              <div className="text-lg font-bold mt-0.5">
                {ov.candidatesSubmitted}
                <span className="text-[11px] font-normal text-muted-foreground ml-1">
                  ({ov.totalUniqueCandidates} people)
                </span>
              </div>
            </Card>
            <Card className="p-3">
              <div className="text-[11px] text-muted-foreground">In Screening</div>
              <div className="text-lg font-bold mt-0.5">{ov.candidatesInScreening}</div>
            </Card>
            <Card className="p-3">
              <div className="text-[11px] text-muted-foreground">Shortlisted</div>
              <div className="text-lg font-bold mt-0.5">{ov.candidatesShortlisted}</div>
            </Card>
            <Card className="p-3">
              <div className="text-[11px] text-muted-foreground">Interviews Scheduled</div>
              <div className="text-lg font-bold mt-0.5">{ov.interviewsScheduled}</div>
            </Card>
            <Card className="p-3">
              <div className="text-[11px] text-muted-foreground">Selected Candidates</div>
              <div className="text-lg font-bold mt-0.5">{ov.selectedCandidates}</div>
            </Card>
            <Card className="p-3">
              <div className="text-[11px] text-muted-foreground">Offers Released</div>
              <div className="text-lg font-bold mt-0.5">{ov.offersReleased}</div>
            </Card>
            <Card className="p-3">
              <div className="text-[11px] text-muted-foreground">Candidates Joined</div>
              <div className="text-lg font-bold mt-0.5 text-emerald-400">
                {ov.candidatesJoined}
              </div>
            </Card>
            <Card className="p-3">
              <div className="text-[11px] text-muted-foreground">Remaining Openings</div>
              <div className="text-lg font-bold mt-0.5 text-sky-400">
                {ov.remainingOpenings}
              </div>
            </Card>
            <Card className="p-3">
              <div className="text-[11px] text-muted-foreground">Overdue Requirements</div>
              <div
                className={`text-lg font-bold mt-0.5 ${
                  ov.overdueRequirements > 0 ? "text-amber-400" : ""
                }`}
              >
                {ov.overdueRequirements}
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card className="p-3">
              <div className="text-[11px] text-muted-foreground">Manager Upload vs Exec</div>
              <div className="text-sm font-semibold mt-0.5">
                {ov.managerUploadCount} / {ov.executiveSourcedCount}
              </div>
            </Card>
            <Card className="p-3">
              <div className="text-[11px] text-muted-foreground">Calls (Conn / NoAns / NI)</div>
              <div className="text-sm font-semibold mt-0.5">
                {ov.callsConnected} / {ov.callsNoAnswer} / {ov.callsNotInterested}
              </div>
            </Card>
            <Card className="p-3">
              <div className="text-[11px] text-muted-foreground">Screening Done / Calls</div>
              <div className="text-sm font-semibold mt-0.5">
                {ov.screeningCompleted} / {ov.successfulCallSubmissions}
              </div>
            </Card>
            <Card className="p-3">
              <div className="text-[11px] text-muted-foreground">SLA Compliance / Avg Resp</div>
              <div className="text-sm font-semibold mt-0.5 flex items-center gap-1.5">
                <span>{ov.slaCompliancePercent}%</span>
                <span className="text-xs font-normal text-muted-foreground">
                  ({ov.avgInternalResponseHours}h)
                </span>
              </div>
            </Card>
          </div>
        </>
      )}

      {/* Client-wise Hiring Progress (Server-paginated & filtered) */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Building2 className="h-4 w-4 text-primary" />
              Client-wise Hiring Progress
            </h3>
            <p className="text-[11px] text-muted-foreground">
              Filled openings count strictly reflects Joined candidates; remaining openings
              are bounded at zero.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-48">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
              <Input
                value={clientSearch}
                onChange={(e) => {
                  setClientSearch(e.target.value);
                  setClientPage(1);
                }}
                placeholder="Search client..."
                className="pl-8 h-8 text-xs"
              />
            </div>
            <Select
              value={clientStatusFilter}
              options={[
                { value: "", label: "All Statuses" },
                { value: "ACTIVE", label: "Active" },
                { value: "DRAFT", label: "Draft" },
                { value: "INACTIVE", label: "Inactive" },
              ]}
              onChange={(e) => {
                setClientStatusFilter(e.target.value);
                setClientPage(1);
              }}
              className="h-8 text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Client</th>
                <th className="py-2 pr-3 font-medium text-right">Profiles</th>
                <th className="py-2 pr-3 font-medium text-right">Openings</th>
                <th className="py-2 pr-3 font-medium text-right">Candidates Submitted</th>
                <th className="py-2 pr-3 font-medium text-right">Interviewed</th>
                <th className="py-2 pr-3 font-medium text-right">Selected</th>
                <th className="py-2 pr-3 font-medium text-right">Joined</th>
                <th className="py-2 font-medium text-right">Remaining</th>
              </tr>
            </thead>
            <tbody>
              {clientProgressQuery.isLoading ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-muted-foreground">
                    Loading client hiring progress...
                  </td>
                </tr>
              ) : clientRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-muted-foreground">
                    No client hiring records match your filters.
                  </td>
                </tr>
              ) : (
                clientRows.map((row) => (
                  <tr key={row.clientId} className="border-b border-border/50">
                    <td className="py-2 pr-3">
                      <div className="font-medium flex items-center gap-1.5">
                        <span>{row.clientName || row.clientCode}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {row.status}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {row.industry || "Industry not specified"}
                      </div>
                    </td>
                    <td className="py-2 pr-3 text-right font-mono">{row.profilesCount}</td>
                    <td className="py-2 pr-3 text-right font-mono">{row.totalOpenings}</td>
                    <td className="py-2 pr-3 text-right font-mono">
                      {row.candidatesSubmitted}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono">
                      {row.interviewedCount}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono">{row.selectedCount}</td>
                    <td className="py-2 pr-3 text-right font-mono text-emerald-400">
                      {row.joinedCount}
                    </td>
                    <td className="py-2 text-right font-mono font-semibold">
                      {row.remainingOpenings}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {clientMeta && clientMeta.totalPages > 1 && (
          <div className="flex items-center justify-between text-xs pt-1">
            <span className="text-muted-foreground">
              Page {clientMeta.page} of {clientMeta.totalPages} ({clientMeta.total}{" "}
              clients)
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
                disabled={clientPage >= clientMeta.totalPages}
                onClick={() => setClientPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Job Profile-wise Progress */}
      {report && (
        <Card className="p-4 space-y-3">
          <h3 className="text-sm font-semibold flex items-center gap-1.5">
            <Briefcase className="h-4 w-4 text-primary" />
            Job Profile-wise Hiring Progress
          </h3>
          {report.jobHiringProgress.length === 0 ? (
            <p className="text-xs text-muted-foreground">No job requirements yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Job Profile</th>
                    <th className="py-2 pr-3 font-medium">Client</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 pr-3 font-medium text-right">Openings</th>
                    <th className="py-2 pr-3 font-medium text-right">Submitted</th>
                    <th className="py-2 pr-3 font-medium text-right">Screening</th>
                    <th className="py-2 pr-3 font-medium text-right">Interviewed</th>
                    <th className="py-2 pr-3 font-medium text-right">Selected</th>
                    <th className="py-2 pr-3 font-medium text-right">Joined</th>
                    <th className="py-2 font-medium text-right">Remaining</th>
                  </tr>
                </thead>
                <tbody>
                  {report.jobHiringProgress.slice(0, 20).map((jobRow) => (
                    <tr key={jobRow.jobId} className="border-b border-border/50">
                      <td className="py-2 pr-3">
                        <div className="font-medium">
                          {jobRow.title || jobRow.jobCode}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {jobRow.location || "Location TBD"}
                          {jobRow.isOverdue && (
                            <span className="text-amber-400 ml-1.5">• Overdue</span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 pr-3 text-muted-foreground">
                        {jobRow.clientName || clientNameMap.get(jobRow.clientId) || "—"}
                      </td>
                      <td className="py-2 pr-3">
                        <Badge variant="outline" className="text-[10px]">
                          {jobRow.status}
                        </Badge>
                      </td>
                      <td className="py-2 pr-3 text-right font-mono">
                        {jobRow.openingsCount ?? "—"}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono">
                        {jobRow.candidatesSubmitted}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono">
                        {jobRow.inScreening}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono">
                        {jobRow.interviewed}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono">
                        {jobRow.selected}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-emerald-400">
                        {jobRow.joined}
                      </td>
                      <td className="py-2 text-right font-mono font-semibold">
                        {jobRow.remainingOpenings}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Alerts: Overdue, Upcoming Deadlines, Unassigned, Profiles Without Submissions */}
      {report && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="p-3.5 space-y-2">
            <h4 className="text-xs font-semibold flex items-center gap-1.5 text-amber-400">
              <AlertTriangle className="h-3.5 w-3.5" />
              Overdue Requirements ({report.overdueJobRequirements.length})
            </h4>
            {report.overdueJobRequirements.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">No overdue profiles.</p>
            ) : (
              <div className="space-y-1.5 text-[11px]">
                {report.overdueJobRequirements.slice(0, 5).map((j) => (
                  <div key={j.jobId} className="border-b border-border/50 pb-1">
                    <div className="font-medium truncate">{j.title || j.jobCode}</div>
                    <div className="text-muted-foreground flex justify-between">
                      <span>{j.clientName || "—"}</span>
                      <span>
                        {j.expectedCompletionDate
                          ? new Date(j.expectedCompletionDate).toLocaleDateString()
                          : "—"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-3.5 space-y-2">
            <h4 className="text-xs font-semibold flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5 text-primary" />
              Upcoming Deadlines ({report.upcomingDeadlines.length})
            </h4>
            {report.upcomingDeadlines.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">No upcoming deadlines.</p>
            ) : (
              <div className="space-y-1.5 text-[11px]">
                {report.upcomingDeadlines.slice(0, 5).map((j) => (
                  <div key={j.jobId} className="border-b border-border/50 pb-1">
                    <div className="font-medium truncate">{j.title || j.jobCode}</div>
                    <div className="text-muted-foreground flex justify-between">
                      <span>{j.remainingOpenings} open left</span>
                      <span>
                        {j.expectedCompletionDate
                          ? new Date(j.expectedCompletionDate).toLocaleDateString()
                          : "—"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-3.5 space-y-2">
            <h4 className="text-xs font-semibold flex items-center gap-1.5">
              <Briefcase className="h-3.5 w-3.5 text-sky-400" />
              Unassigned Job Profiles ({report.unassignedJobProfiles.length})
            </h4>
            {report.unassignedJobProfiles.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">All active profiles assigned.</p>
            ) : (
              <div className="space-y-1.5 text-[11px]">
                {report.unassignedJobProfiles.slice(0, 5).map((j) => (
                  <div key={j.jobId} className="border-b border-border/50 pb-1">
                    <div className="font-medium truncate">{j.title || j.jobCode}</div>
                    <div className="text-muted-foreground">{j.clientName || "—"}</div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-3.5 space-y-2">
            <h4 className="text-xs font-semibold flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-muted-foreground" />
              Profiles Without Submissions ({report.profilesWithoutSubmissions.length})
            </h4>
            {report.profilesWithoutSubmissions.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">All active profiles have submissions.</p>
            ) : (
              <div className="space-y-1.5 text-[11px]">
                {report.profilesWithoutSubmissions.slice(0, 5).map((j) => (
                  <div key={j.jobId} className="border-b border-border/50 pb-1">
                    <div className="font-medium truncate">{j.title || j.jobCode}</div>
                    <div className="text-muted-foreground">{j.clientName || "—"}</div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Executive Performance + Upcoming Interviews + Offers Pending Joining */}
      {report && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="p-4 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              Executive Performance ({report.executivePerformance.length})
            </h3>
            {report.executivePerformance.length === 0 ? (
              <p className="text-xs text-muted-foreground">No executive activity yet.</p>
            ) : (
              <div className="space-y-1.5 text-xs">
                {report.executivePerformance.map((ex) => (
                  <div
                    key={ex.executiveId}
                    className="rounded border border-border/50 p-2 space-y-0.5"
                  >
                    <div className="font-medium">
                      {recruiterNameMap.get(ex.executiveId) ?? ex.executiveId}
                    </div>
                    <div className="text-[11px] text-muted-foreground flex flex-wrap gap-2">
                      <span>Apps: {ex.totalApplications}</span>
                      <span>Calls: {ex.callsSubmitted}</span>
                      <span>Int: {ex.interviewed}</span>
                      <span>Sel: {ex.selected}</span>
                      <span className="text-emerald-400">Joined: {ex.joined}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5" />
              Upcoming Interviews ({report.upcomingInterviews.length})
            </h3>
            {report.upcomingInterviews.length === 0 ? (
              <p className="text-xs text-muted-foreground">No upcoming interviews scheduled.</p>
            ) : (
              <div className="space-y-1.5 text-xs">
                {report.upcomingInterviews.slice(0, 6).map((iv) => (
                  <div
                    key={iv.id}
                    className="flex items-center justify-between border-b border-border/50 pb-1.5 gap-2"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/hr/recruitment/applications/${iv.applicationId}`}
                        className="font-medium hover:underline truncate block"
                      >
                        {jobNameMap.get(iv.jobId) ?? iv.interviewCode} • {iv.round}
                      </Link>
                      <div className="text-[11px] text-muted-foreground">
                        {new Date(iv.scheduledAt).toLocaleString()} ({iv.mode})
                      </div>
                    </div>
                    <Badge variant="outline" className="text-[10px] shrink-0">
                      {iv.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Offers Pending Joining ({report.offersPendingJoining.length})
            </h3>
            {report.offersPendingJoining.length === 0 ? (
              <p className="text-xs text-muted-foreground">No pending offers awaiting joining.</p>
            ) : (
              <div className="space-y-1.5 text-xs">
                {report.offersPendingJoining.slice(0, 6).map((of) => (
                  <div
                    key={of.id}
                    className="flex items-center justify-between border-b border-border/50 pb-1.5 gap-2"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/hr/recruitment/applications/${of.id}`}
                        className="font-medium hover:underline truncate block"
                      >
                        {of.applicationCode} — {clientNameMap.get(of.clientId) ?? "Client"}
                      </Link>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {jobNameMap.get(of.jobId) ?? "Job Profile"}
                      </div>
                    </div>
                    <Badge variant="secondary" className="text-[10px] shrink-0">
                      {of.stage.replace(/_/g, " ")}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {report && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="p-4 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <BarChart3 className="h-3.5 w-3.5" />
              Executive Call Activity
            </h3>
            {report.executiveActivity.length === 0 ? (
              <p className="text-xs text-muted-foreground">No call submissions yet.</p>
            ) : (
              <div className="space-y-1.5 text-xs">
                {report.executiveActivity.map((row, i) => (
                  <div
                    key={`${row.executiveId}-${row.callStatus}-${i}`}
                    className="flex items-center justify-between border-b border-border/50 pb-1"
                  >
                    <span className="truncate max-w-[65%]">
                      {recruiterNameMap.get(row.executiveId) ?? row.executiveId} •{" "}
                      {row.callStatus}
                    </span>
                    <Badge variant="secondary">{row.count}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Job-wise Application Stage Breakdown
            </h3>
            {report.jobWiseProgress.length === 0 ? (
              <p className="text-xs text-muted-foreground">No applications recorded yet.</p>
            ) : (
              <div className="space-y-1.5 text-xs">
                {report.jobWiseProgress.map((row, i) => (
                  <div
                    key={`${row.jobId}-${row.stage}-${i}`}
                    className="flex items-center justify-between border-b border-border/50 pb-1"
                  >
                    <span className="truncate max-w-[65%]">
                      {jobNameMap.get(row.jobId) ?? row.jobId} • {row.stage}
                    </span>
                    <Badge variant="outline">{row.count}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              Client-wise Selection Status
            </h3>
            {report.clientWiseSelection.length === 0 ? (
              <p className="text-xs text-muted-foreground">No selection data yet.</p>
            ) : (
              <div className="space-y-1.5 text-xs">
                {report.clientWiseSelection.map((row, i) => (
                  <div
                    key={`${row.clientId}-${row.stage}-${i}`}
                    className="flex items-center justify-between border-b border-border/50 pb-1"
                  >
                    <span className="truncate max-w-[65%]">
                      {clientNameMap.get(row.clientId) ?? row.clientId} • {row.stage}
                    </span>
                    <Badge variant="default">{row.count}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {canManageSettings && (
        <Card className="p-4 space-y-3 border-primary/25">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Settings2 className="h-4 w-4 text-primary" />
              Recruitment Rate-Limit &amp; SLA Settings (Super Admin)
            </h3>
            <Badge variant="outline" className="gap-1">
              <ShieldCheck className="h-3 w-3" />
              Authoritative Server Policy
            </Badge>
          </div>
          <form
            onSubmit={(e) => void handleSaveSettings(e)}
            className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs items-end"
          >
            <Input
              label="Max Calls / Window"
              type="number"
              min={1}
              max={50}
              value={maxCalls}
              onChange={(e) => setMaxCalls(e.target.value)}
            />
            <Input
              label="Rolling Window (sec)"
              type="number"
              min={60}
              max={3600}
              value={windowSec}
              onChange={(e) => setWindowSec(e.target.value)}
            />
            <Input
              label="Cooldown (sec)"
              type="number"
              min={30}
              max={3600}
              value={cooldownSec}
              onChange={(e) => setCooldownSec(e.target.value)}
            />
            <Input
              label="Internal SLA (hrs)"
              type="number"
              min={1}
              max={720}
              value={slaHours}
              onChange={(e) => setSlaHours(e.target.value)}
            />
            <div className="flex items-end gap-2">
              <Input
                label="Display Timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              />
              <Button type="submit" size="sm" disabled={savingSettings}>
                {savingSettings ? "Saving..." : "Save"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {canViewAudit && (
        <Card className="p-4 space-y-3">
          <h3 className="text-sm font-semibold flex items-center gap-1.5">
            <Activity className="h-4 w-4 text-primary" />
            Scoped Recruitment Activity &amp; Audit History
          </h3>
          {timeline.length === 0 ? (
            <p className="text-xs text-muted-foreground">No recruitment activity events yet.</p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
              {timeline.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 p-2.5"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 font-medium">
                      <Badge variant="outline" className="text-[10px]">
                        {item.action}
                      </Badge>
                      <span>{item.actorName || item.actorEmail || "System"}</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground font-mono">
                      {item.targetModel} {item.targetId ? `#${item.targetId.slice(-6)}` : ""}
                    </div>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {item.createdAt ? new Date(item.createdAt).toLocaleString() : "—"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
