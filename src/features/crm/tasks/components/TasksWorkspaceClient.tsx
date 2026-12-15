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
  CheckCircle2,
  Clock,
  LayoutGrid,
  List as ListIcon,
  Download,
  UserPlus,
  Users,
  AlertTriangle,
  BarChart3,
  Settings2,
  PauseCircle,
  XCircle,
  RotateCcw,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Play,
  Workflow,
  FileText,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmActionModal } from "@/components/ui/confirm-modal";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { useWorkspace } from "@/hooks/useWorkspace";
import { isCrmWorkspaceActive } from "@/lib/workspace/workspaceState";
import { crmKeys } from "@/features/crm/crmQueryKeys";
import { formatEnumLabel } from "@/features/crm/utils/formatters";
import {
  assignTask,
  bulkAssignTasks,
  cancelTask,
  completeTask,
  createTaskTemplate,
  deleteTask,
  deleteTaskTemplate,
  exportTasksCsv,
  getAssignableTaskUsers,
  getDepartmentTasks,
  getMyTasks,
  getNotificationPreferences,
  getTasksCalendar,
  getTasksPaginated,
  getTasksProductivityDashboard,
  getTasksSummary,
  getTaskTemplates,
  getTeamTasks,
  getWorkflowRules,
  runReminderAutomationNow,
  snoozeTask,
  updateNotificationPreferences,
  updateTaskStatus,
  updateWorkflowRule,
} from "../tasksService";
import type {
  CrmTask,
  TaskPriority,
  TaskQueueScope,
  TaskStatus,
  TaskType,
} from "../types";
import { TaskFormModal } from "./TaskFormModal";
import { TaskDetailDrawer } from "./TaskDetailDrawer";

type ViewMode = "LIST" | "KANBAN" | "CALENDAR" | "PRODUCTIVITY";

const QUEUE_TABS: Array<{ key: TaskQueueScope; label: string }> = [
  { key: "MY", label: "My Tasks" },
  { key: "TEAM", label: "Team Queue" },
  { key: "DEPARTMENT", label: "All / Dept" },
  { key: "TODAY", label: "Today" },
  { key: "UPCOMING", label: "Upcoming 7d" },
  { key: "OVERDUE", label: "Overdue" },
  { key: "HIGH_PRIORITY", label: "High Priority" },
  { key: "UNASSIGNED", label: "Unassigned" },
  { key: "COMPLETED", label: "Completed" },
  { key: "DEFERRED", label: "Deferred" },
];

const KANBAN_COLUMNS: Array<{ status: TaskStatus; label: string; accent: string }> = [
  { status: "PENDING", label: "Pending", accent: "border-t-slate-400" },
  { status: "IN_PROGRESS", label: "In Progress", accent: "border-t-blue-500" },
  { status: "DEFERRED", label: "Deferred", accent: "border-t-amber-500" },
  { status: "COMPLETED", label: "Completed", accent: "border-t-emerald-500" },
  { status: "CANCELLED", label: "Cancelled", accent: "border-t-rose-500" },
];

const priorityVariant = (p: TaskPriority) =>
  p === "URGENT"
    ? "destructive"
    : p === "HIGH"
    ? "warning"
    : p === "MEDIUM"
    ? "info"
    : "secondary";

const statusVariant = (s: TaskStatus) =>
  s === "COMPLETED"
    ? "success"
    : s === "IN_PROGRESS"
    ? "info"
    : s === "DEFERRED"
    ? "warning"
    : s === "CANCELLED"
    ? "destructive"
    : "secondary";

export function TasksWorkspaceClient() {
  const urlSearchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const {
    crmScopeKey,
    tasks: taskPerms,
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

  const [viewMode, setViewMode] = React.useState<ViewMode>(
    () => (urlSearchParams.get("view") as ViewMode) || "LIST",
  );
  const [queue, setQueue] = React.useState<TaskQueueScope>(
    () => (urlSearchParams.get("queue") as TaskQueueScope) || "MY",
  );
  const [searchTerm, setSearchTerm] = React.useState(
    () => urlSearchParams.get("search") ?? "",
  );
  const [statusFilter, setStatusFilter] = React.useState<TaskStatus | "">(
    () => (urlSearchParams.get("status") as TaskStatus) ?? "",
  );
  const [priorityFilter, setPriorityFilter] = React.useState<TaskPriority | "">(
    () => (urlSearchParams.get("priority") as TaskPriority) ?? "",
  );
  const [taskTypeFilter, setTaskTypeFilter] = React.useState<TaskType | "">(
    () => (urlSearchParams.get("taskType") as TaskType) ?? "",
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
    view: viewMode !== "LIST" ? viewMode : undefined,
    queue: queue !== "MY" ? queue : undefined,
    search: debouncedSearch || undefined,
    status: statusFilter || undefined,
    priority: priorityFilter || undefined,
    taskType: taskTypeFilter || undefined,
    page: page > 1 ? page : undefined,
  });

  const [calendarMonth, setCalendarMonth] = React.useState(() => {
    const d = new Date();
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  });

  // Selections & Modals
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingTask, setEditingTask] = React.useState<CrmTask | null>(null);
  const [detailTask, setDetailTask] = React.useState<CrmTask | null>(null);
  const [assignTarget, setAssignTarget] = React.useState<CrmTask | null>(null);
  const [bulkAssignOpen, setBulkAssignOpen] = React.useState(false);
  const [assigneeId, setAssigneeId] = React.useState("");
  const [assignReason, setAssignReason] = React.useState("");
  const [cancelTarget, setCancelTarget] = React.useState<CrmTask | null>(null);
  const [cancelReason, setCancelReason] = React.useState("");
  const [reopenTarget, setReopenTarget] = React.useState<CrmTask | null>(null);
  const [reopenReason, setReopenReason] = React.useState("");
  const [snoozeTarget, setSnoozeTarget] = React.useState<CrmTask | null>(null);
  const [snoozeCustomAt, setSnoozeCustomAt] = React.useState("");
  const [confirmDeleteTask, setConfirmDeleteTask] = React.useState<CrmTask | null>(null);
  const [deletingTask, setDeletingTask] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);

  // Template Create mini-form state
  const [tplName, setTplName] = React.useState("");
  const [tplType, setTplType] = React.useState<TaskType>("FOLLOW_UP");
  const tplPriority: TaskPriority = "HIGH";
  const tplDueDays = "2";

  const enabled = crmWorkspaceActive && taskPerms.canView;
  const canExport = taskPerms.canExport || isSuperAdmin || isSalesHead || isSalesManager;
  const canManageRules = taskPerms.canManage || isSuperAdmin || isSalesHead;

  const listParams = React.useMemo(
    () => ({
      page,
      limit: viewMode === "KANBAN" ? 100 : 20,
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(priorityFilter ? { priority: priorityFilter } : {}),
      ...(taskTypeFilter ? { taskType: taskTypeFilter } : {}),
      ...(!["MY", "TEAM", "DEPARTMENT"].includes(queue) ? { queue } : {}),
    }),
    [page, viewMode, debouncedSearch, statusFilter, priorityFilter, taskTypeFilter, queue]
  );

  const {
    data: taskPage,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: crmKeys.tasksList(user?.id, crmScopeKey, queue, listParams),
    enabled,
    queryFn: () => {
      if (queue === "MY") return getMyTasks(listParams);
      if (queue === "TEAM") return getTeamTasks(listParams);
      if (queue === "DEPARTMENT") return getDepartmentTasks(listParams);
      return getTasksPaginated(listParams);
    },
  });

  const { data: summary } = useQuery({
    queryKey: crmKeys.tasksSummary(user?.id, crmScopeKey),
    enabled,
    queryFn: getTasksSummary,
  });

  const { data: assignableUsers = [] } = useQuery({
    queryKey: crmKeys.tasksAssignableUsers(user?.id, crmScopeKey),
    enabled,
    queryFn: getAssignableTaskUsers,
  });

  const { data: templates = [], refetch: refetchTemplates } = useQuery({
    queryKey: crmKeys.taskTemplates(user?.id, crmScopeKey),
    enabled,
    queryFn: () => getTaskTemplates(false),
  });

  const calStart = React.useMemo(
    () => new Date(Date.UTC(calendarMonth.getUTCFullYear(), calendarMonth.getUTCMonth(), 1)),
    [calendarMonth]
  );
  const calEnd = React.useMemo(
    () => new Date(Date.UTC(calendarMonth.getUTCFullYear(), calendarMonth.getUTCMonth() + 1, 0, 23, 59, 59)),
    [calendarMonth]
  );

  const { data: calendarTasks = [], refetch: refetchCalendar } = useQuery({
    queryKey: crmKeys.tasksCalendar(
      user?.id,
      crmScopeKey,
      calStart.toISOString(),
      priorityFilter,
      statusFilter,
      taskTypeFilter,
    ),
    enabled: enabled && viewMode === "CALENDAR",
    queryFn: () =>
      getTasksCalendar({
        startDate: calStart.toISOString(),
        endDate: calEnd.toISOString(),
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(priorityFilter ? { priority: priorityFilter } : {}),
        ...(taskTypeFilter ? { taskType: taskTypeFilter } : {}),
      }),
  });

  const { data: productivity, refetch: refetchProductivity } = useQuery({
    queryKey: crmKeys.tasksProductivity(user?.id, crmScopeKey),
    enabled: enabled && viewMode === "PRODUCTIVITY",
    queryFn: getTasksProductivityDashboard,
  });

  const { data: notifPrefs, refetch: refetchPrefs } = useQuery({
    queryKey: crmKeys.notificationPreferences(user?.id),
    enabled: enabled && viewMode === "PRODUCTIVITY",
    queryFn: getNotificationPreferences,
  });

  const { data: workflowRules = [], refetch: refetchRules } = useQuery({
    queryKey: crmKeys.workflowRules(user?.id, crmScopeKey),
    enabled: enabled && viewMode === "PRODUCTIVITY",
    queryFn: getWorkflowRules,
  });

  const tasks = taskPage?.data ?? [];
  const meta = taskPage?.meta;

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["crm-tasks-list"] }),
      queryClient.invalidateQueries({ queryKey: ["crm-tasks-summary"] }),
      queryClient.invalidateQueries({ queryKey: ["crm-activity-notifications"] }),
      viewMode === "CALENDAR" ? refetchCalendar() : Promise.resolve(),
      viewMode === "PRODUCTIVITY" ? refetchProductivity() : Promise.resolve(),
    ]);
  };

  if (!crmWorkspaceActive && (isResolvingWorkspace || canAccessCrmWorkspace)) {
    return (
      <div className="p-6">
        <Card className="p-6 text-xs text-muted-foreground">
          Preparing CRM Tasks workspace…
        </Card>
      </div>
    );
  }

  if (!crmWorkspaceActive || !taskPerms.canView) {
    return (
      <div className="p-6">
        <Card className="p-6">
          <CardTitle className="text-base">CRM Tasks Restricted</CardTitle>
          <p className="text-xs text-muted-foreground mt-2">
            You require CRM workspace access and <code>tasks.view</code> permission to view commercial CRM tasks.
          </p>
        </Card>
      </div>
    );
  }

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleQuickStatus = async (
    task: CrmTask,
    status: "IN_PROGRESS" | "DEFERRED" | "COMPLETED"
  ) => {
    try {
      const updated =
        status === "COMPLETED"
          ? await completeTask(task.id)
          : await updateTaskStatus(task.id, status);
      toast.success(`Task marked ${formatEnumLabel(status)}`);
      if (detailTask?.id === task.id) setDetailTask(updated);
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update task status");
    }
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    if (cancelReason.trim().length < 3) {
      toast.error("Cancellation reason requires at least 3 characters");
      return;
    }
    try {
      const updated = await cancelTask(cancelTarget.id, cancelReason.trim());
      toast.success("Task cancelled");
      if (detailTask?.id === cancelTarget.id) setDetailTask(updated);
      setCancelTarget(null);
      setCancelReason("");
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to cancel task");
    }
  };

  const handleConfirmReopen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopenTarget) return;
    if (reopenReason.trim().length < 5) {
      toast.error("Reopen reason requires at least 5 characters");
      return;
    }
    try {
      const updated = await updateTaskStatus(
        reopenTarget.id,
        "IN_PROGRESS",
        reopenReason.trim()
      );
      toast.success("Task reopened to In Progress");
      if (detailTask?.id === reopenTarget.id) setDetailTask(updated);
      setReopenTarget(null);
      setReopenReason("");
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reopen task");
    }
  };

  const handleConfirmAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigneeId) {
      toast.error("Select an assignee");
      return;
    }
    try {
      if (bulkAssignOpen && selectedIds.length > 0) {
        const res = await bulkAssignTasks(selectedIds, assigneeId, assignReason);
        toast.success(`Reassigned ${res.modifiedCount} task(s)`);
        setSelectedIds([]);
        setBulkAssignOpen(false);
      } else if (assignTarget) {
        const updated = await assignTask(assignTarget.id, assigneeId, assignReason);
        toast.success("Task assigned");
        if (detailTask?.id === assignTarget.id) setDetailTask(updated);
        setAssignTarget(null);
      }
      setAssignReason("");
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Assignment failed");
    }
  };

  const handleSnoozePreset = async (targetIso: string) => {
    if (!snoozeTarget) return;
    try {
      const updated = await snoozeTask(snoozeTarget.id, targetIso);
      toast.success("Reminder snoozed");
      if (detailTask?.id === snoozeTarget.id) setDetailTask(updated);
      setSnoozeTarget(null);
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to snooze task");
    }
  };

  const handleDeleteTask = (task: CrmTask) => {
    setConfirmDeleteTask(task);
  };

  const executeDeleteTask = async () => {
    if (!confirmDeleteTask || deletingTask) return;
    const task = confirmDeleteTask;
    setDeletingTask(true);
    try {
      await deleteTask(task.id);
      toast.success("Task deleted");
      if (detailTask?.id === task.id) setDetailTask(null);
      setConfirmDeleteTask(null);
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeletingTask(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      await exportTasksCsv(listParams);
      toast.success("Tasks CSV downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "CSV export failed");
    } finally {
      setExporting(false);
    }
  };

  // Calendar day cells calculation
  const daysInMonth = calEnd.getUTCDate();
  const firstWeekday = calStart.getUTCDay();
  const tasksByDay = new Map<number, CrmTask[]>();
  for (const t of calendarTasks) {
    const d = new Date(t.dueDate).getUTCDate();
    const list = tasksByDay.get(d) ?? [];
    list.push(t);
    tasksByDay.set(d, list);
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Enterprise Tasks &amp; My Day
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Role-scoped CRM tasks, Kanban execution, due-date calendar, reminders, checklists, and automation workflows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
            {(
              [
                { k: "LIST", icon: ListIcon, label: "List" },
                { k: "KANBAN", icon: LayoutGrid, label: "Kanban" },
                { k: "CALENDAR", icon: CalendarIcon, label: "Calendar" },
                { k: "PRODUCTIVITY", icon: BarChart3, label: "Productivity & Rules" },
              ] as const
            ).map(({ k, icon: Icon, label }) => (
              <Button
                key={k}
                size="sm"
                variant={viewMode === k ? "default" : "ghost"}
                className="h-8 text-xs px-2.5"
                onClick={() => setViewMode(k)}
              >
                <Icon className="h-3.5 w-3.5 mr-1.5" />
                {label}
              </Button>
            ))}
          </div>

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

          {taskPerms.canCreate && (
            <Button
              size="sm"
              onClick={() => {
                setEditingTask(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5 mr-1.5" />
              New Task
            </Button>
          )}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-muted-foreground">Total In Scope</div>
          <div className="text-xl font-bold mt-1">{summary?.total ?? 0}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-muted-foreground">Pending / Active</div>
          <div className="text-xl font-bold mt-1 text-blue-600 dark:text-blue-400">
            {(summary?.byStatus?.PENDING ?? 0) + (summary?.byStatus?.IN_PROGRESS ?? 0)}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-muted-foreground">Overdue</div>
          <div className="text-xl font-bold mt-1 text-rose-600 dark:text-rose-400">
            {summary?.overdueCount ?? 0}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-muted-foreground">Deferred</div>
          <div className="text-xl font-bold mt-1 text-amber-600 dark:text-amber-400">
            {summary?.byStatus?.DEFERRED ?? 0}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-muted-foreground">Completion Rate</div>
          <div className="text-xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">
            {summary?.completionRate ?? 0}%
          </div>
        </Card>
      </div>

      {/* Queue Tabs + Filter Controls (shown for List/Kanban/Calendar) */}
      {viewMode !== "PRODUCTIVITY" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5 border-b border-border pb-2.5">
            {QUEUE_TABS.map((tab) => (
              <Button
                key={tab.key}
                size="sm"
                variant={queue === tab.key ? "default" : "outline"}
                className="h-7 text-[11px] px-2.5"
                onClick={() => {
                  setQueue(tab.key);
                  setPage(1);
                }}
              >
                {tab.label}
              </Button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="relative lg:col-span-2">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
              <input
                type="search"
                placeholder="Search title or description..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                className="h-9 w-full rounded-md border border-input bg-background pl-8 pr-3 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <Select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as TaskStatus | "");
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="DEFERRED">Deferred</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </Select>

            <Select
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value as TaskPriority | "");
                setPage(1);
              }}
            >
              <option value="">All Priorities</option>
              <option value="URGENT">Urgent</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </Select>

            <Select
              value={taskTypeFilter}
              onChange={(e) => {
                setTaskTypeFilter(e.target.value as TaskType | "");
                setPage(1);
              }}
            >
              <option value="">All Task Types</option>
              <option value="GENERAL">General</option>
              <option value="FOLLOW_UP">Follow-up</option>
              <option value="CALL">Call</option>
              <option value="MEETING">Meeting</option>
              <option value="EMAIL">Email</option>
              <option value="DEMO">Demo</option>
              <option value="PROPOSAL">Proposal</option>
            </Select>
          </div>
        </div>
      )}

      {/* Bulk Assign Action Bar */}
      {taskPerms.canAssign && selectedIds.length > 0 && viewMode === "LIST" && (
        <div className="flex items-center justify-between rounded-lg border border-primary/40 bg-primary/5 px-4 py-2 text-xs">
          <span className="font-semibold">
            {selectedIds.length} task{selectedIds.length === 1 ? "" : "s"} selected
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                setAssigneeId(assignableUsers[0]?.id || "");
                setBulkAssignOpen(true);
              }}
            >
              <Users className="h-3.5 w-3.5 mr-1.5" /> Bulk Reassign
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelectedIds([])}
            >
              Clear
            </Button>
          </div>
        </div>
      )}

      {/* VIEW 1: LIST */}
      {isError && viewMode !== "CALENDAR" && viewMode !== "PRODUCTIVITY" && (
        <Card className="p-4 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-3 text-xs">
          <span className="text-destructive font-medium">
            {error instanceof Error ? error.message : "Failed to load CRM tasks."}
          </span>
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            Retry
          </Button>
        </Card>
      )}
      {viewMode === "LIST" && (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                <tr>
                  {taskPerms.canAssign && <th className="p-3 w-8" />}
                  <th className="p-3 font-semibold">Task</th>
                  <th className="p-3 font-semibold">Type &amp; Link</th>
                  <th className="p-3 font-semibold">Assignee</th>
                  <th className="p-3 font-semibold">Due</th>
                  <th className="p-3 font-semibold">Priority</th>
                  <th className="p-3 font-semibold">Status</th>
                  <th className="p-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {isLoading ? (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-muted-foreground">
                      Loading CRM tasks...
                    </td>
                  </tr>
                ) : tasks.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-muted-foreground">
                      No tasks match this queue and filter criteria.
                    </td>
                  </tr>
                ) : (
                  tasks.map((task) => {
                    const isOverdue =
                      task.dueDate &&
                      new Date(task.dueDate).getTime() < Date.now() &&
                      !["COMPLETED", "CANCELLED"].includes(task.status);
                    const isTerminal =
                      task.status === "COMPLETED" || task.status === "CANCELLED";
                    return (
                      <tr key={task.id} className="hover:bg-muted/20">
                        {taskPerms.canAssign && (
                          <td className="p-3">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(task.id)}
                              onChange={() => toggleSelect(task.id)}
                              className="h-3.5 w-3.5 accent-primary"
                            />
                          </td>
                        )}
                        <td className="p-3 max-w-xs">
                          <button
                            type="button"
                            onClick={() => setDetailTask(task)}
                            className="font-semibold text-foreground hover:text-primary text-left"
                          >
                            {task.title}
                          </button>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {(task.checklist?.length ?? 0) > 0 && (
                              <span className="text-[10px] text-muted-foreground">
                                Checklist:{" "}
                                {task.checklist!.filter((c) => c.isCompleted).length}/
                                {task.checklist!.length}
                              </span>
                            )}
                            {(task.escalationLevel ?? 0) > 0 && (
                              <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                                Escalated
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="p-3 space-y-1">
                          <Badge variant="purple" className="text-[10px]">
                            {formatEnumLabel(task.taskType || "GENERAL")}
                          </Badge>
                          {task.relatedToType && task.relatedToId && (
                            <div className="text-[11px] text-primary">
                              {task.relatedToType} #{task.relatedToId.slice(-5)}
                            </div>
                          )}
                        </td>
                        <td className="p-3">
                          {task.assignee?.name || task.assignee?.email || task.assignedTo.slice(-6)}
                        </td>
                        <td className="p-3">
                          <span className={isOverdue ? "font-semibold text-rose-600" : ""}>
                            {new Date(task.dueDate).toLocaleDateString()}
                          </span>
                          {task.dueTime && (
                            <span className="block text-[10px] text-muted-foreground">
                              {task.dueTime}
                            </span>
                          )}
                        </td>
                        <td className="p-3">
                          <Badge variant={priorityVariant(task.priority)}>
                            {task.priority}
                          </Badge>
                        </td>
                        <td className="p-3">
                          <Badge variant={statusVariant(task.status)}>
                            {formatEnumLabel(task.status)}
                          </Badge>
                        </td>
                        <td className="p-3">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => setDetailTask(task)}
                            >
                              Open
                            </Button>
                            {taskPerms.canEdit && !isTerminal && (
                              <>
                                <Button
                                  size="sm"
                                  className="h-7 px-2 text-[11px]"
                                  onClick={() => void handleQuickStatus(task, "COMPLETED")}
                                  title="Mark Completed"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-[11px]"
                                  onClick={() => setSnoozeTarget(task)}
                                  title="Snooze Reminder"
                                >
                                  <Clock className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-[11px]"
                                  onClick={() => setCancelTarget(task)}
                                  title="Cancel Task"
                                >
                                  <XCircle className="h-3.5 w-3.5 text-rose-500" />
                                </Button>
                              </>
                            )}
                            {taskPerms.canEdit && task.status === "COMPLETED" && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => setReopenTarget(task)}
                                title="Reopen Task"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {taskPerms.canAssign && !isTerminal && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => {
                                  setAssigneeId(task.assignedTo);
                                  setAssignTarget(task);
                                }}
                                title="Reassign Task"
                              >
                                <UserPlus className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {taskPerms.canDelete && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-[11px] text-rose-600"
                                onClick={() => void handleDeleteTask(task)}
                                title="Soft Delete"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>

            {meta && meta.totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-border text-xs">
                <span className="text-muted-foreground">
                  Page {meta.page} of {meta.totalPages} ({meta.total} tasks)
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
          </CardContent>
        </Card>
      )}

      {/* VIEW 2: KANBAN */}
      {viewMode === "KANBAN" && (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">
          {KANBAN_COLUMNS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.status);
            return (
              <div
                key={col.status}
                className={`rounded-xl border border-border border-t-4 ${col.accent} bg-muted/20 p-3 space-y-2.5`}
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold">{col.label}</h4>
                  <Badge variant="outline" className="text-[10px]">
                    {colTasks.length}
                  </Badge>
                </div>

                <div className="space-y-2 max-h-[65vh] overflow-y-auto">
                  {colTasks.length === 0 ? (
                    <div className="p-4 text-center text-[11px] text-muted-foreground border border-dashed border-border rounded-lg">
                      No {col.label.toLowerCase()} tasks
                    </div>
                  ) : (
                    colTasks.map((t) => (
                      <div
                        key={t.id}
                        className="rounded-lg border border-border bg-card p-2.5 space-y-2 text-xs shadow-sm"
                      >
                        <button
                          type="button"
                          onClick={() => setDetailTask(t)}
                          className="font-semibold text-left hover:text-primary leading-snug block"
                        >
                          {t.title}
                        </button>
                        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                          <span>{new Date(t.dueDate).toLocaleDateString()}</span>
                          <Badge variant={priorityVariant(t.priority)} className="text-[9px]">
                            {t.priority}
                          </Badge>
                        </div>
                        {taskPerms.canEdit && (
                          <div className="flex flex-wrap gap-1 pt-1 border-t border-border/50">
                            {t.status !== "IN_PROGRESS" && t.status !== "COMPLETED" && t.status !== "CANCELLED" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 px-1.5 text-[10px]"
                                onClick={() => void handleQuickStatus(t, "IN_PROGRESS")}
                              >
                                <Play className="h-2.5 w-2.5 mr-0.5" /> Start
                              </Button>
                            )}
                            {t.status !== "DEFERRED" && t.status !== "COMPLETED" && t.status !== "CANCELLED" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 px-1.5 text-[10px]"
                                onClick={() => void handleQuickStatus(t, "DEFERRED")}
                              >
                                <PauseCircle className="h-2.5 w-2.5 mr-0.5" /> Defer
                              </Button>
                            )}
                            {t.status !== "COMPLETED" && t.status !== "CANCELLED" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 px-1.5 text-[10px] text-emerald-600"
                                onClick={() => void handleQuickStatus(t, "COMPLETED")}
                              >
                                Complete
                              </Button>
                            )}
                            {t.status === "COMPLETED" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 px-1.5 text-[10px]"
                                onClick={() => setReopenTarget(t)}
                              >
                                Reopen
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 3: CALENDAR */}
      {viewMode === "CALENDAR" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-border">
            <CardTitle className="text-sm font-bold">
              {calendarMonth.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}
            </CardTitle>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setCalendarMonth(
                    (prev) => new Date(Date.UTC(prev.getUTCFullYear(), prev.getUTCMonth() - 1, 1))
                  )
                }
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const d = new Date();
                  setCalendarMonth(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)));
                }}
              >
                Today
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setCalendarMonth(
                    (prev) => new Date(Date.UTC(prev.getUTCFullYear(), prev.getUTCMonth() + 1, 1))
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
                  <div key={`pad-${i}`} className="min-h-24 rounded-lg bg-muted/10 border border-border/30" />
                ))}
                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const day = idx + 1;
                  const dayTasks = tasksByDay.get(day) ?? [];
                  return (
                    <div
                      key={day}
                      className="min-h-24 rounded-lg border border-border/70 bg-card p-1.5 space-y-1"
                    >
                      <div className="text-[11px] font-semibold text-muted-foreground">{day}</div>
                      <div className="space-y-1 max-h-20 overflow-y-auto">
                        {dayTasks.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setDetailTask(t)}
                            className={`w-full text-left text-[10px] px-1.5 py-0.5 rounded truncate block ${
                              t.status === "COMPLETED"
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : t.priority === "URGENT" || t.priority === "HIGH"
                                ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                : "bg-primary/10 text-primary"
                            }`}
                          >
                            {t.dueTime ? `${t.dueTime} ` : ""}
                            {t.title}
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

      {/* VIEW 4: PRODUCTIVITY, WORKLOAD, TEMPLATES, PREFERENCES & WORKFLOW RULES */}
      {viewMode === "PRODUCTIVITY" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Team Workload */}
            <Card>
              <CardHeader className="pb-2 border-b border-border/60">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  Team Workload &amp; 7-Day Activity Output ({productivity?.scopeLevel ?? "SELF"})
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                    <tr>
                      <th className="p-2.5">Rep</th>
                      <th className="p-2.5 text-right">Open</th>
                      <th className="p-2.5 text-right">Overdue</th>
                      <th className="p-2.5 text-right">Completed</th>
                      <th className="p-2.5 text-right">Calls/Mtgs (7d)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {(productivity?.teamWorkload ?? []).length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-4 text-center text-muted-foreground">
                          No scoped workload data available.
                        </td>
                      </tr>
                    ) : (
                      productivity!.teamWorkload.map((row) => (
                        <tr key={row.userId}>
                          <td className="p-2.5">
                            <div className="font-medium">{row.name}</div>
                            <div className="text-[10px] text-muted-foreground">{row.email}</div>
                          </td>
                          <td className="p-2.5 text-right font-semibold">{row.openTasks}</td>
                          <td className="p-2.5 text-right text-rose-600 font-semibold">
                            {row.overdueTasks}
                          </td>
                          <td className="p-2.5 text-right text-emerald-600 font-semibold">
                            {row.completedTasks}
                          </td>
                          <td className="p-2.5 text-right">
                            {row.callsLogged} calls / {row.meetingsHeld} mtgs
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            {/* Deals Missing Next Activity */}
            <Card>
              <CardHeader className="pb-2 border-b border-border/60">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                  Open Deals Missing Scheduled Next Task ({productivity?.dealsWithoutNextActivity.length ?? 0})
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-3 space-y-2 text-xs">
                {!(productivity?.dealsWithoutNextActivity.length ?? 0) ? (
                  <p className="text-muted-foreground">
                    Every active deal in your scope has an upcoming task scheduled.
                  </p>
                ) : (
                  productivity!.dealsWithoutNextActivity.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between rounded-lg border border-border p-2.5"
                    >
                      <div>
                        <Link
                          href={`/crm/deals/${d.id}`}
                          className="font-semibold text-primary hover:underline"
                        >
                          {d.title}
                        </Link>
                        <div className="text-[10px] text-muted-foreground">
                          Stage: {formatEnumLabel(d.stage)}
                        </div>
                      </div>
                      {taskPerms.canCreate && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingTask(null);
                            setFormOpen(true);
                          }}
                        >
                          Add Next Task
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Task Templates */}
            <Card>
              <CardHeader className="pb-2 border-b border-border/60">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" />
                  Task Templates ({templates.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-3 space-y-3 text-xs">
                {taskPerms.canCreate && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!tplName.trim()) return;
                      try {
                        await createTaskTemplate({
                          name: tplName.trim(),
                          taskType: tplType,
                          defaultPriority: tplPriority,
                          dueInDays: Number(tplDueDays) || 1,
                          scope: isSuperAdmin || isSalesHead ? "ORGANIZATION" : "PERSONAL",
                        });
                        setTplName("");
                        await refetchTemplates();
                        toast.success("Template created");
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Failed to save template");
                      }
                    }}
                    className="grid grid-cols-1 sm:grid-cols-4 gap-2"
                  >
                    <Input
                      placeholder="New template title..."
                      value={tplName}
                      onChange={(e) => setTplName(e.target.value)}
                      className="sm:col-span-2"
                    />
                    <Select
                      value={tplType}
                      onChange={(e) => setTplType(e.target.value as TaskType)}
                    >
                      <option value="FOLLOW_UP">Follow-up</option>
                      <option value="CALL">Call</option>
                      <option value="MEETING">Meeting</option>
                      <option value="PROPOSAL">Proposal</option>
                    </Select>
                    <Button type="submit" size="sm">
                      Add Template
                    </Button>
                  </form>
                )}
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {templates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="flex items-center justify-between rounded border border-border/70 px-2.5 py-2"
                    >
                      <div>
                        <span className="font-semibold">{tpl.name}</span>
                        <span className="block text-[10px] text-muted-foreground">
                          {tpl.taskType} • {tpl.defaultPriority} • +{tpl.dueInDays}d • {tpl.scope}
                        </span>
                      </div>
                      {(tpl.createdBy === user?.id || canManageRules) && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-rose-600"
                          onClick={async () => {
                            await deleteTaskTemplate(tpl.id);
                            await refetchTemplates();
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Notification Preferences */}
            <Card>
              <CardHeader className="pb-2 border-b border-border/60">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Settings2 className="h-4 w-4 text-primary" />
                  My Reminder &amp; Escalation Preferences
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-3 space-y-2.5 text-xs">
                {notifPrefs && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { k: "inAppEnabled", label: "In-App Alerts" },
                          { k: "assignmentAlertsEnabled", label: "Assignment Alerts" },
                          { k: "escalationAlertsEnabled", label: "Overdue Escalations" },
                          { k: "overdueDigestEnabled", label: "Overdue Digest" },
                        ] as const
                      ).map(({ k, label }) => (
                        <label
                          key={k}
                          className="flex items-center gap-2 rounded border border-border px-2.5 py-2 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={notifPrefs[k]}
                            onChange={async (e) => {
                              await updateNotificationPreferences({ [k]: e.target.checked });
                              await refetchPrefs();
                              toast.success("Preferences saved");
                            }}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Default offset: {notifPrefs.defaultReminderOffsetMinutes} min before due date •
                      Email background delivery: {notifPrefs.emailEnabled ? "Enabled (requires SMTP config)" : "Disabled"}.
                    </p>
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Workflow Automation Rules */}
          <Card>
            <CardHeader className="pb-2 border-b border-border/60 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Workflow className="h-4 w-4 text-primary" />
                CRM Activity Workflow Automation Rules ({workflowRules.length})
              </CardTitle>
              {canManageRules && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const res = await runReminderAutomationNow();
                    toast.success(
                      `Scheduler ran: ${res.remindersProcessed} reminder(s), ${res.escalationsTriggered} escalation(s)`
                    );
                    await refetchRules();
                    await refreshAll();
                  }}
                >
                  Run Scheduler Check Now
                </Button>
              )}
            </CardHeader>
            <CardContent className="pt-3 space-y-2 text-xs">
              {workflowRules.map((rule) => (
                <div
                  key={rule.id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg border border-border p-3"
                >
                  <div>
                    <div className="font-semibold flex items-center gap-2">
                      {rule.name}
                      <Badge variant={rule.isActive ? "success" : "secondary"}>
                        {rule.isActive ? "Active" : "Paused"}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {rule.description || rule.triggerEvent} • Triggered {rule.triggerCount} time(s)
                    </p>
                  </div>
                  {canManageRules && (
                    <Button
                      size="sm"
                      variant={rule.isActive ? "outline" : "default"}
                      onClick={async () => {
                        await updateWorkflowRule(rule.id, { isActive: !rule.isActive });
                        await refetchRules();
                        toast.success(`Rule ${rule.isActive ? "paused" : "activated"}`);
                      }}
                    >
                      {rule.isActive ? "Pause Rule" : "Activate Rule"}
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Create / Edit Task Modal */}
      <TaskFormModal
        isOpen={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingTask(null);
        }}
        editingTask={editingTask}
        assignableUsers={assignableUsers}
        templates={templates}
        currentUserId={user?.id}
        canAssign={taskPerms.canAssign}
        onSaved={refreshAll}
      />

      {/* Task Detail Drawer */}
      <TaskDetailDrawer
        task={detailTask}
        onClose={() => setDetailTask(null)}
        onTaskUpdated={(u) => {
          setDetailTask(u);
          void refreshAll();
        }}
        canEdit={taskPerms.canEdit}
        canAssign={taskPerms.canAssign}
        canDelete={taskPerms.canDelete}
        currentUserId={user?.id}
        onOpenEdit={(t) => {
          setEditingTask(t);
          setFormOpen(true);
        }}
        onOpenAssign={(t) => {
          setAssigneeId(t.assignedTo);
          setAssignTarget(t);
        }}
        onOpenCancel={(t) => setCancelTarget(t)}
        onOpenReopen={(t) => setReopenTarget(t)}
        onOpenSnooze={(t) => setSnoozeTarget(t)}
        onQuickStatus={(t, st) => void handleQuickStatus(t, st)}
        onDelete={(t) => void handleDeleteTask(t)}
      />

      {/* Single / Bulk Assign Modal */}
      <Modal
        isOpen={Boolean(assignTarget) || bulkAssignOpen}
        onClose={() => {
          setAssignTarget(null);
          setBulkAssignOpen(false);
          setAssignReason("");
        }}
        title={
          bulkAssignOpen
            ? `Bulk Reassign ${selectedIds.length} Task(s)`
            : `Assign Task — ${assignTarget?.title || ""}`
        }
        description="Assign strictly within your authorized DataScope team or department."
        className="max-w-md"
      >
        <form onSubmit={(e) => void handleConfirmAssign(e)} className="space-y-4 text-xs">
          <Select
            label="Target Assignee *"
            required
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
          >
            <option value="">Select active user...</option>
            {assignableUsers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.email})
              </option>
            ))}
          </Select>
          <Input
            label="Assignment Reason (Optional)"
            placeholder="e.g., Rebalancing territory coverage"
            value={assignReason}
            onChange={(e) => setAssignReason(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setAssignTarget(null);
                setBulkAssignOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit">Confirm Assignment</Button>
          </div>
        </form>
      </Modal>

      {/* Cancel Reason Modal */}
      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => {
          setCancelTarget(null);
          setCancelReason("");
        }}
        title={`Cancel Task — ${cancelTarget?.title || ""}`}
        description="A mandatory reason (minimum 3 characters) is required for audit compliance."
        className="max-w-md"
      >
        <form onSubmit={(e) => void handleConfirmCancel(e)} className="space-y-4 text-xs">
          <Textarea
            label="Cancellation Reason *"
            required
            minLength={3}
            rows={3}
            placeholder="e.g., Client postponed onboarding to Q1"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCancelTarget(null)}>
              Back
            </Button>
            <Button type="submit" variant="destructive">
              Cancel Task
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reopen Reason Modal */}
      <Modal
        isOpen={Boolean(reopenTarget)}
        onClose={() => {
          setReopenTarget(null);
          setReopenReason("");
        }}
        title={`Reopen Task — ${reopenTarget?.title || ""}`}
        description="Reopening a completed task requires at least 5 characters explaining why."
        className="max-w-md"
      >
        <form onSubmit={(e) => void handleConfirmReopen(e)} className="space-y-4 text-xs">
          <Textarea
            label="Reopen Reason *"
            required
            minLength={5}
            rows={3}
            placeholder="e.g., Client requested pricing revision annexure"
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setReopenTarget(null)}>
              Back
            </Button>
            <Button type="submit">Reopen Task</Button>
          </div>
        </form>
      </Modal>

      {/* Snooze Modal */}
      <Modal
        isOpen={Boolean(snoozeTarget)}
        onClose={() => setSnoozeTarget(null)}
        title={`Snooze Reminder — ${snoozeTarget?.title || ""}`}
        className="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: "+15 Minutes", ms: 15 * 60000 },
              { label: "+1 Hour", ms: 60 * 60000 },
              { label: "+3 Hours", ms: 180 * 60000 },
              { label: "+1 Day", ms: 24 * 60 * 60000 },
            ].map((p) => (
              <Button
                key={p.label}
                size="sm"
                variant="outline"
                onClick={() =>
                  void handleSnoozePreset(new Date(Date.now() + p.ms).toISOString())
                }
              >
                {p.label}
              </Button>
            ))}
          </div>
          <div className="pt-2 border-t border-border space-y-2">
            <Input
              label="Or Custom Future Time"
              type="datetime-local"
              value={snoozeCustomAt}
              onChange={(e) => setSnoozeCustomAt(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setSnoozeTarget(null)}>
                Close
              </Button>
              <Button
                type="button"
                disabled={!snoozeCustomAt}
                onClick={() =>
                  void handleSnoozePreset(new Date(snoozeCustomAt).toISOString())
                }
              >
                Apply Snooze
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmActionModal
        isOpen={Boolean(confirmDeleteTask)}
        onClose={() => setConfirmDeleteTask(null)}
        onConfirm={executeDeleteTask}
        isPending={deletingTask}
        title="Delete Sales Task"
        description={
          confirmDeleteTask
            ? `Soft-delete task "${confirmDeleteTask.title}"?`
            : ""
        }
        confirmLabel="Delete Task"
      />
    </div>
  );
}
