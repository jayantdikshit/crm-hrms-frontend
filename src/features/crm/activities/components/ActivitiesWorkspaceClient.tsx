"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCrmSearchParamsSync } from "@/features/crm/hooks/useCrmUrlSync";
import {
  ORG_SEARCH_DEBOUNCE_MS,
  normalizeSearchTerm,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import {
  Plus,
  Search,
  RefreshCw,
  Calendar as CalendarIcon,
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Users as MeetingIcon,
  Mail,
  MessageSquare,
  FileText,
  CheckCircle2,
  Download,
  Clock,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Edit3,
  ArrowUpRight,
  Activity as ActivityIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { ConfirmActionModal } from "@/components/ui/confirm-modal";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { useWorkspace } from "@/hooks/useWorkspace";
import { isCrmWorkspaceActive } from "@/lib/workspace/workspaceState";
import { crmKeys } from "@/features/crm/crmQueryKeys";
import { formatEnumLabel } from "@/features/crm/utils/formatters";
import { getCompanies } from "@/features/crm/companies/companiesService";
import { getContacts } from "@/features/crm/contacts/contactsService";
import { getDeals } from "@/features/crm/deals/dealsService";
import { getLeads } from "@/features/crm/leads/leadsService";
import { getAssignableTaskUsers } from "@/features/crm/tasks/tasksService";
import {
  deleteActivity,
  exportActivitiesCsv,
  getActivitiesCalendar,
  getActivitiesPaginated,
  getActivitiesSummary,
  getPendingFollowUps,
  getUnifiedEntityTimeline,
} from "../activitiesService";
import type {
  ActivityEntityType,
  ActivityType,
  CrmActivityItem,
} from "../types";
import { LogEnterpriseActivityModal } from "./LogEnterpriseActivityModal";
import { RecordOutcomeModal } from "./RecordOutcomeModal";

type ActivityTab =
  | "ALL"
  | "CALLS"
  | "MEETINGS"
  | "FOLLOW_UPS"
  | "MISSED_CALLS"
  | "OVERDUE"
  | "CALENDAR"
  | "TIMELINE";

function getEntityHref(type: string, id: string): string | null {
  switch (type) {
    case "Deal":
      return `/crm/deals/${id}`;
    case "Company":
      return `/crm/companies/${id}`;
    case "Contact":
      return `/crm/contacts/${id}`;
    case "Lead":
      return "/crm/leads";
    case "Task":
      return "/crm/tasks";
    default:
      return null;
  }
}

export function ActivitiesWorkspaceClient() {
  const urlSearchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const {
    crmScopeKey,
    activities: actPerms,
    isSuperAdmin,
    isSalesHead,
    isSalesManager,
  } = usePermissions();
  const { effectiveWorkspace, canAccessCrmWorkspace, isResolvingWorkspace } =
    useWorkspace();
  const crmWorkspaceActive = isCrmWorkspaceActive({
    isSuperAdmin,
    canAccessCrmWorkspace,
    effectiveWorkspace,
  });

  const [tab, setTab] = React.useState<ActivityTab>(
    () => (urlSearchParams.get("tab") as ActivityTab) || "ALL",
  );
  const [searchTerm, setSearchTerm] = React.useState(
    () => urlSearchParams.get("search") ?? "",
  );
  const [entityTypeFilter, setEntityTypeFilter] = React.useState<ActivityEntityType | "">(
    () => (urlSearchParams.get("entityType") as ActivityEntityType) ?? "",
  );
  const [page, setPage] = React.useState(
    () => Math.max(1, Number(urlSearchParams.get("page")) || 1),
  );
  const [debouncedSearch] = useDebouncedValue(
    searchTerm,
    ORG_SEARCH_DEBOUNCE_MS,
    {
      normalize: normalizeSearchTerm,
      onSettledChange: () => setPage(1),
    },
  );

  useCrmSearchParamsSync({
    tab: tab !== "ALL" ? tab : undefined,
    search: debouncedSearch || undefined,
    entityType: entityTypeFilter || undefined,
    page: page > 1 ? page : undefined,
  });

  const [calendarMonth, setCalendarMonth] = React.useState(() => {
    const d = new Date();
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  });

  // Unified Timeline state
  const [timelineEntityType, setTimelineEntityType] =
    React.useState<ActivityEntityType>("Deal");
  const [timelineEntityId, setTimelineEntityId] = React.useState("");
  const [timelineOptions, setTimelineOptions] = React.useState<
    Array<{ id: string; label: string }>
  >([]);

  // Modals
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingActivity, setEditingActivity] =
    React.useState<CrmActivityItem | null>(null);
  const [defaultModalType, setDefaultModalType] =
    React.useState<ActivityType>("CALL");
  const [outcomeTarget, setOutcomeTarget] =
    React.useState<CrmActivityItem | null>(null);
  const [confirmDeleteAct, setConfirmDeleteAct] =
    React.useState<CrmActivityItem | null>(null);
  const [deletingAct, setDeletingAct] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);

  const enabled = crmWorkspaceActive && actPerms.canView;
  const canExport =
    actPerms.canExport || isSuperAdmin || isSalesHead || isSalesManager;

  const listParams = React.useMemo(() => {
    return {
      page,
      limit: 20,
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      ...(entityTypeFilter ? { entityType: entityTypeFilter } : {}),
      ...(tab === "CALLS" ? { type: "CALL" as const } : {}),
      ...(tab === "MEETINGS" ? { type: "MEETING" as const } : {}),
      ...(tab === "FOLLOW_UPS" ? { queue: "FOLLOW_UPS" as const } : {}),
      ...(tab === "MISSED_CALLS" ? { queue: "MISSED_CALLS" as const } : {}),
      ...(tab === "OVERDUE" ? { queue: "OVERDUE" as const } : {}),
    };
  }, [page, debouncedSearch, entityTypeFilter, tab]);

  const {
    data: activitiesPage,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: crmKeys.activitiesList(user?.id, crmScopeKey, listParams),
    enabled: enabled && !["CALENDAR", "TIMELINE"].includes(tab),
    queryFn: () => getActivitiesPaginated(listParams),
  });

  const { data: summary } = useQuery({
    queryKey: crmKeys.activitiesSummary(user?.id, crmScopeKey),
    enabled,
    queryFn: getActivitiesSummary,
  });

  const { data: followUps = [] } = useQuery({
    queryKey: crmKeys.activitiesFollowUps(user?.id, crmScopeKey),
    enabled,
    queryFn: getPendingFollowUps,
  });

  const { data: assignableUsers = [] } = useQuery({
    queryKey: crmKeys.tasksAssignableUsers(user?.id, crmScopeKey),
    enabled,
    queryFn: getAssignableTaskUsers,
  });

  const calStart = React.useMemo(
    () =>
      new Date(
        Date.UTC(calendarMonth.getUTCFullYear(), calendarMonth.getUTCMonth(), 1)
      ),
    [calendarMonth]
  );
  const calEnd = React.useMemo(
    () =>
      new Date(
        Date.UTC(
          calendarMonth.getUTCFullYear(),
          calendarMonth.getUTCMonth() + 1,
          0,
          23,
          59,
          59
        )
      ),
    [calendarMonth]
  );

  const { data: calendarItems = [] } = useQuery({
    queryKey: crmKeys.activitiesCalendar(
      user?.id,
      crmScopeKey,
      calStart.toISOString(),
    ),
    enabled: enabled && tab === "CALENDAR",
    queryFn: () =>
      getActivitiesCalendar({
        startDate: calStart.toISOString(),
        endDate: calEnd.toISOString(),
      }),
  });

  React.useEffect(() => {
    if (!enabled || tab !== "TIMELINE") {
      setTimelineOptions([]);
      setTimelineEntityId("");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        let opts: Array<{ id: string; label: string }> = [];
        if (timelineEntityType === "Deal") {
          const list = await getDeals({ limit: 50 });
          opts = list.map((d) => ({ id: d.id, label: d.title }));
        } else if (timelineEntityType === "Lead") {
          const res = await getLeads({ limit: 50 });
          opts = (res.data || []).map((l) => ({
            id: l.id || l._id || "",
            label: `${l.firstName} ${l.lastName}`,
          }));
        } else if (timelineEntityType === "Contact") {
          const list = await getContacts({ limit: 50 });
          opts = list.map((c) => ({
            id: c.id,
            label: `${c.firstName} ${c.lastName}`,
          }));
        } else if (timelineEntityType === "Company") {
          const list = await getCompanies({ limit: 50 });
          opts = list.map((c) => ({ id: c.id, label: c.name }));
        }
        if (!cancelled) {
          const clean = opts.filter((o) => o.id);
          setTimelineOptions(clean);
          setTimelineEntityId(clean[0]?.id || "");
        }
      } catch {
        if (!cancelled) setTimelineOptions([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, user?.id, crmScopeKey, tab, timelineEntityType]);

  const { data: timelineFeed } = useQuery({
    queryKey: crmKeys.unifiedTimeline(
      user?.id,
      crmScopeKey,
      timelineEntityType,
      timelineEntityId,
    ),
    enabled: enabled && tab === "TIMELINE" && Boolean(timelineEntityId),
    queryFn: () =>
      getUnifiedEntityTimeline(timelineEntityType, timelineEntityId, { limit: 50 }),
  });

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["crm-activities-list"] }),
      queryClient.invalidateQueries({ queryKey: ["crm-activities-summary"] }),
      queryClient.invalidateQueries({ queryKey: ["crm-activities-follow-ups"] }),
      queryClient.invalidateQueries({ queryKey: ["crm-activities-calendar"] }),
      queryClient.invalidateQueries({ queryKey: ["crm-unified-timeline"] }),
    ]);
  };

  if (!crmWorkspaceActive && (isResolvingWorkspace || canAccessCrmWorkspace)) {
    return (
      <div className="p-6">
        <Card className="p-6 text-xs text-muted-foreground">
          Preparing CRM Activities workspace…
        </Card>
      </div>
    );
  }

  if (!crmWorkspaceActive || !actPerms.canView) {
    return (
      <div className="p-6">
        <Card className="p-6">
          <CardTitle className="text-base">CRM Activities Restricted</CardTitle>
          <p className="text-xs text-muted-foreground mt-2">
            Active CRM workspace access and <code>activities.view</code> permission are required to access activity logs, calls, and meetings.
          </p>
        </Card>
      </div>
    );
  }

  const handleDelete = (act: CrmActivityItem) => {
    setConfirmDeleteAct(act);
  };

  const executeDeleteActivity = async () => {
    if (!confirmDeleteAct || deletingAct) return;
    setDeletingAct(true);
    try {
      await deleteActivity(confirmDeleteAct.id);
      toast.success("Activity soft-deleted");
      setConfirmDeleteAct(null);
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete activity");
    } finally {
      setDeletingAct(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      await exportActivitiesCsv(listParams);
      toast.success("Activities CSV downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to export CSV");
    } finally {
      setExporting(false);
    }
  };

  const renderTypeIcon = (act: CrmActivityItem) => {
    if (act.type === "CALL") {
      if (act.callStatus === "MISSED")
        return <PhoneMissed className="h-4 w-4 text-rose-500" />;
      if (act.callDirection === "INBOUND")
        return <PhoneIncoming className="h-4 w-4 text-emerald-500" />;
      if (act.callDirection === "OUTBOUND")
        return <PhoneOutgoing className="h-4 w-4 text-blue-500" />;
      return <Phone className="h-4 w-4 text-blue-500" />;
    }
    if (act.type === "MEETING")
      return <MeetingIcon className="h-4 w-4 text-purple-500" />;
    if (act.type === "EMAIL")
      return <Mail className="h-4 w-4 text-indigo-500" />;
    if (act.type === "SMS")
      return <MessageSquare className="h-4 w-4 text-amber-500" />;
    return <FileText className="h-4 w-4 text-slate-500" />;
  };

  const rows = activitiesPage?.data ?? [];
  const meta = activitiesPage?.meta;

  const daysInMonth = calEnd.getUTCDate();
  const firstWeekday = calStart.getUTCDay();
  const calByDay = new Map<number, CrmActivityItem[]>();
  for (const item of calendarItems) {
    const dt = new Date(item.scheduledStartAt || item.activityDate);
    const d = dt.getUTCDate();
    const list = calByDay.get(d) ?? [];
    list.push(item);
    calByDay.set(d, list);
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Calls, Meetings &amp; Activity Hub
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Omnichannel sales engagement: Calls, Scheduled Meetings with conflict checks, Follow-ups, Customer Timelines &amp; Outcome task spawning.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExport && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void handleExportCsv()}
              disabled={exporting}
            >
              <Download className="h-3.5 w-3.5 mr-1.5" />
              {exporting ? "Exporting..." : "Export CSV"}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          {actPerms.canCreate && (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setEditingActivity(null);
                  setDefaultModalType("CALL");
                  setModalOpen(true);
                }}
              >
                <Phone className="h-3.5 w-3.5 mr-1.5" /> Log Call
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setEditingActivity(null);
                  setDefaultModalType("MEETING");
                  setModalOpen(true);
                }}
              >
                <MeetingIcon className="h-3.5 w-3.5 mr-1.5" /> Schedule Meeting
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setEditingActivity(null);
                  setDefaultModalType("NOTE");
                  setModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5 mr-1.5" /> Log Activity
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-muted-foreground">Total Scoped</div>
          <div className="text-xl font-bold mt-1">{summary?.total ?? 0}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-muted-foreground">Calls Logged</div>
          <div className="text-xl font-bold mt-1 text-blue-600 dark:text-blue-400">
            {summary?.byType?.CALL ?? 0}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-muted-foreground">Meetings</div>
          <div className="text-xl font-bold mt-1 text-purple-600 dark:text-purple-400">
            {summary?.byType?.MEETING ?? 0}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-muted-foreground">Emails &amp; Notes</div>
          <div className="text-xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">
            {(summary?.byType?.EMAIL ?? 0) + (summary?.byType?.NOTE ?? 0)}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-muted-foreground">Open Follow-Ups</div>
          <div className="text-xl font-bold mt-1 text-amber-600 dark:text-amber-400">
            {followUps.length}
          </div>
        </Card>
      </div>

      {/* Workspace Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-2.5">
        {(
          [
            { k: "ALL", label: "All Activities" },
            { k: "CALLS", label: "Calls" },
            { k: "MEETINGS", label: "Meetings" },
            { k: "FOLLOW_UPS", label: "Follow-ups" },
            { k: "MISSED_CALLS", label: "Missed Calls" },
            { k: "OVERDUE", label: "Overdue Follow-ups" },
            { k: "CALENDAR", label: "Calendar" },
            { k: "TIMELINE", label: "Customer 360 Timeline" },
          ] as const
        ).map((item) => (
          <Button
            key={item.k}
            size="sm"
            variant={tab === item.k ? "default" : "outline"}
            className="h-7 text-[11px] px-2.5"
            onClick={() => {
              setTab(item.k);
              setPage(1);
            }}
          >
            {item.k === "CALENDAR" && <CalendarIcon className="h-3 w-3 mr-1" />}
            {item.k === "TIMELINE" && <ActivityIcon className="h-3 w-3 mr-1" />}
            {item.label}
          </Button>
        ))}
      </div>

      {/* Filters for list tabs */}
      {!["CALENDAR", "TIMELINE"].includes(tab) && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative sm:col-span-2">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
            <input
              type="search"
              placeholder="Search subject or notes..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-md border border-input bg-background pl-8 pr-3 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <Select
            value={entityTypeFilter}
            onChange={(e) => {
              setEntityTypeFilter(e.target.value as ActivityEntityType | "");
              setPage(1);
            }}
          >
            <option value="">All CRM Modules</option>
            <option value="Deal">Deal</option>
            <option value="Lead">Lead</option>
            <option value="Contact">Contact</option>
            <option value="Company">Company</option>
            <option value="Task">Task</option>
          </Select>
        </div>
      )}

      {/* CALENDAR VIEW */}
      {tab === "CALENDAR" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-border">
            <CardTitle className="text-sm font-bold">
              Calls &amp; Meetings Calendar —{" "}
              {calendarMonth.toLocaleString("en-US", {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              })}
            </CardTitle>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setCalendarMonth(
                    (prev) =>
                      new Date(Date.UTC(prev.getUTCFullYear(), prev.getUTCMonth() - 1, 1))
                  )
                }
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setCalendarMonth(
                    (prev) =>
                      new Date(Date.UTC(prev.getUTCFullYear(), prev.getUTCMonth() + 1, 1))
                  )
                }
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-3 overflow-x-auto">
            <div className="min-w-[640px]">
              <div className="grid grid-cols-7 gap-1 text-[11px] font-semibold text-center text-muted-foreground mb-2">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: firstWeekday }).map((_, i) => (
                  <div key={`p-${i}`} className="min-h-24 rounded-lg bg-muted/10 border border-border/30" />
                ))}
                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const day = idx + 1;
                  const dayList = calByDay.get(day) ?? [];
                  return (
                    <div
                      key={day}
                      className="min-h-24 rounded-lg border border-border/70 bg-card p-1.5 space-y-1"
                    >
                      <div className="text-[11px] font-semibold text-muted-foreground">
                        {day}
                      </div>
                      <div className="space-y-1 max-h-20 overflow-y-auto">
                        {dayList.map((act) => (
                          <button
                            key={act.id}
                            type="button"
                            onClick={() => setOutcomeTarget(act)}
                            className={`w-full text-left text-[10px] px-1.5 py-0.5 rounded truncate block ${act.type === "MEETING"
                              ? "bg-purple-500/15 text-purple-700 dark:text-purple-300"
                              : "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                              }`}
                          >
                            {act.type === "MEETING" ? "Mtg: " : "Call: "}
                            {act.subject}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* UNIFIED TIMELINE VIEW */}
      {tab === "TIMELINE" && (
        <Card>
          <CardHeader className="pb-3 border-b border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <CardTitle className="text-sm font-bold">
              Customer 360 Unified Activity Timeline
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={timelineEntityType}
                onChange={(e) => {
                  setTimelineEntityType(e.target.value as ActivityEntityType);
                  setTimelineEntityId("");
                }}
              >
                <option value="Deal">Deal</option>
                <option value="Lead">Lead</option>
                <option value="Contact">Contact</option>
                <option value="Company">Company</option>
              </Select>
              <Select
                value={timelineEntityId}
                onChange={(e) => setTimelineEntityId(e.target.value)}
              >
                <option value="">Select {timelineEntityType}...</option>
                {timelineOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </Select>
              {actPerms.canCreate && timelineEntityId && (
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingActivity(null);
                    setModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Log for Record
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="pt-4 space-y-2.5 text-xs">
            {!(timelineFeed?.data.length ?? 0) ? (
              <p className="text-muted-foreground">
                No activities recorded yet for this CRM record.
              </p>
            ) : (
              timelineFeed!.data.map((act) => (
                <div
                  key={act.id}
                  className="p-3 rounded-lg border border-border flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="p-1.5 rounded bg-muted/50 mt-0.5">
                      {renderTypeIcon(act)}
                    </div>
                    <div className="space-y-1">
                      <div className="font-semibold text-foreground">{act.subject}</div>
                      {act.description && (
                        <p className="text-muted-foreground whitespace-pre-wrap">
                          {act.description}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-1.5 text-[10px] text-muted-foreground">
                        <span>{new Date(act.activityDate).toLocaleString()}</span>
                        {act.outcome && <Badge variant="info">{formatEnumLabel(act.outcome)}</Badge>}
                        {act.followUpDate && (
                          <Badge variant="warning">
                            Follow-up: {new Date(act.followUpDate).toLocaleDateString()}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                  {actPerms.canEdit && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setOutcomeTarget(act)}
                    >
                      Outcome / Follow-up
                    </Button>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* LIST VIEW */}
      {!["CALENDAR", "TIMELINE"].includes(tab) && (
        <div className="space-y-2.5">
          {isLoading ? (
            <Card className="p-8 text-center text-xs text-muted-foreground">
              Loading activities...
            </Card>
          ) : isError ? (
            <Card className="p-4 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-3 text-xs">
              <span className="text-destructive font-medium">
                {error instanceof Error ? error.message : "Failed to load activities."}
              </span>
              <Button size="sm" variant="outline" onClick={() => void refetch()}>
                Retry
              </Button>
            </Card>
          ) : rows.length === 0 ? (
            <Card className="p-8 text-center text-xs text-muted-foreground">
              No activities match this view.
            </Card>
          ) : (
            rows.map((act) => {
              const entityHref = getEntityHref(act.entityType, act.entityId);
              return (
                <Card key={act.id} className="p-4">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 text-xs">
                    <div className="flex items-start gap-3">
                      <div className="p-2 rounded-lg border border-border bg-muted/40 shrink-0">
                        {renderTypeIcon(act)}
                      </div>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-foreground">
                            {act.subject}
                          </span>
                          <Badge variant="outline">{act.type}</Badge>
                          {act.outcome && (
                            <Badge variant="info">{formatEnumLabel(act.outcome)}</Badge>
                          )}
                          {act.callDirection && (
                            <Badge variant="secondary">{act.callDirection}</Badge>
                          )}
                          {act.callStatus && (
                            <Badge variant={act.callStatus === "MISSED" ? "destructive" : "success"}>
                              {act.callStatus}
                            </Badge>
                          )}
                          {act.meetingType && (
                            <Badge variant="purple">{formatEnumLabel(act.meetingType)}</Badge>
                          )}
                          {act.meetingStatus && (
                            <Badge variant={act.meetingStatus === "NO_SHOW" ? "destructive" : "secondary"}>
                              {formatEnumLabel(act.meetingStatus)}
                            </Badge>
                          )}
                          {act.spawnedTaskId && (
                            <Badge variant="success">Follow-up Task Spawned</Badge>
                          )}
                        </div>

                        {act.description && (
                          <p className="text-muted-foreground whitespace-pre-wrap">
                            {act.description}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground pt-1">
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {new Date(act.scheduledStartAt || act.activityDate).toLocaleString()}
                            {act.durationMinutes > 0 ? ` (${act.durationMinutes} min)` : ""}
                          </span>
                          <span>
                            By: {act.performer?.name || act.performer?.email || act.performedBy.slice(-6)}
                          </span>
                          {entityHref ? (
                            <Link
                              href={entityHref}
                              className="text-primary font-medium hover:underline inline-flex items-center gap-0.5"
                            >
                              {act.entityType} #{act.entityId.slice(-5)}
                              <ArrowUpRight className="h-3 w-3" />
                            </Link>
                          ) : (
                            <span>
                              {act.entityType} #{act.entityId.slice(-5)}
                            </span>
                          )}
                          {act.meetingLink && (
                            <a
                              href={act.meetingLink}
                              target="_blank"
                              rel="noreferrer"
                              className="text-primary underline"
                            >
                              Meeting Link
                            </a>
                          )}
                          {act.followUpDate && (
                            <span className="text-amber-600 font-medium">
                              Next Follow-up: {new Date(act.followUpDate).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {actPerms.canEdit && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setOutcomeTarget(act)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                            Outcome / Follow-up
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditingActivity(act);
                              setModalOpen(true);
                            }}
                            title="Edit Activity"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                      {actPerms.canDelete && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-rose-600"
                          onClick={() => void handleDelete(act)}
                          title="Soft Delete Activity"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })
          )}

          {meta && meta.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs">
              <span className="text-muted-foreground">
                Page {meta.page} of {meta.totalPages} ({meta.total} activities)
              </span>
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      <LogEnterpriseActivityModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingActivity(null);
        }}
        editingActivity={editingActivity}
        defaultType={defaultModalType}
        defaultEntityType={tab === "TIMELINE" ? timelineEntityType : "Lead"}
        defaultEntityId={tab === "TIMELINE" ? timelineEntityId : ""}
        onSaved={refreshAll}
      />

      <RecordOutcomeModal
        activity={outcomeTarget}
        onClose={() => setOutcomeTarget(null)}
        assignableUsers={assignableUsers}
        currentUserId={user?.id}
        onCompleted={refreshAll}
      />

      <ConfirmActionModal
        isOpen={Boolean(confirmDeleteAct)}
        onClose={() => setConfirmDeleteAct(null)}
        onConfirm={executeDeleteActivity}
        isPending={deletingAct}
        title="Delete Activity Record"
        description={
          confirmDeleteAct
            ? `Soft-delete activity "${confirmDeleteAct.subject}"?`
            : ""
        }
        confirmLabel="Delete Activity"
      />
    </div>
  );
}
