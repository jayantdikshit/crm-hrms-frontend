import { apiClient } from "@/lib/api/apiClient";
import type {
  ActivityNotificationItem,
  AssignableTaskUser,
  CreateTaskPayload,
  CreateTaskTemplatePayload,
  CrmTask,
  ListTasksParams,
  NotificationPreferenceSettings,
  TaskStatus,
  TasksProductivityDashboard,
  TasksSummary,
  TaskTemplateItem,
  UpdateTaskPayload,
  WorkflowRuleItem,
} from "./types";

interface ApiEnvelope<T> {
  success?: boolean;
  data: T;
  meta?: PaginationMeta;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedTasksResponse {
  data: CrmTask[];
  meta: PaginationMeta;
}

function unwrapObject<T>(res: ApiEnvelope<T> | T): T {
  if (
    typeof res === "object" &&
    res !== null &&
    "data" in res &&
    (res as ApiEnvelope<T>).data !== undefined &&
    !("id" in res && "title" in res)
  ) {
    return (res as ApiEnvelope<T>).data;
  }
  return res as T;
}

function unwrapPaginated(
  res: PaginatedTasksResponse | ApiEnvelope<CrmTask[]> | CrmTask[]
): PaginatedTasksResponse {
  if (Array.isArray(res)) {
    return {
      data: res,
      meta: { total: res.length, page: 1, limit: res.length || 20, totalPages: 1 },
    };
  }
  const items = Array.isArray(res.data) ? res.data : [];
  return {
    data: items,
    meta: res.meta ?? {
      total: items.length,
      page: 1,
      limit: items.length || 20,
      totalPages: 1,
    },
  };
}

function toQueryParams(
  params?: ListTasksParams | Record<string, string | number | boolean | undefined>
): Record<string, string | number | boolean | undefined> | undefined {
  if (!params) return undefined;
  const out: Record<string, string | number | boolean | undefined> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      out[k] = v;
    }
  }
  return out;
}

export async function getTasks(params?: ListTasksParams): Promise<CrmTask[]> {
  const res = await getTasksPaginated(params);
  return res.data;
}

export async function getTasksPaginated(
  params?: ListTasksParams
): Promise<PaginatedTasksResponse> {
  const res = await apiClient<PaginatedTasksResponse | CrmTask[]>("/tasks", {
    params: toQueryParams(params),
  });
  return unwrapPaginated(res);
}

export async function getMyTasks(
  params?: ListTasksParams
): Promise<PaginatedTasksResponse> {
  const res = await apiClient<PaginatedTasksResponse | CrmTask[]>("/tasks/my", {
    params: toQueryParams(params),
  });
  return unwrapPaginated(res);
}

export async function getTeamTasks(
  params?: ListTasksParams
): Promise<PaginatedTasksResponse> {
  const res = await apiClient<PaginatedTasksResponse | CrmTask[]>("/tasks/team", {
    params: toQueryParams(params),
  });
  return unwrapPaginated(res);
}

export async function getDepartmentTasks(
  params?: ListTasksParams
): Promise<PaginatedTasksResponse> {
  const res = await apiClient<PaginatedTasksResponse | CrmTask[]>(
    "/tasks/department",
    { params: toQueryParams(params) }
  );
  return unwrapPaginated(res);
}

export async function getOverdueTasks(
  page = 1,
  limit = 50
): Promise<PaginatedTasksResponse> {
  const res = await apiClient<PaginatedTasksResponse | CrmTask[]>(
    "/tasks/overdue",
    { params: { page, limit } }
  );
  return unwrapPaginated(res);
}

export async function getUpcomingTasks(
  page = 1,
  limit = 50
): Promise<PaginatedTasksResponse> {
  const res = await apiClient<PaginatedTasksResponse | CrmTask[]>(
    "/tasks/upcoming",
    { params: { page, limit } }
  );
  return unwrapPaginated(res);
}

export async function getTasksCalendar(params: {
  startDate: string;
  endDate: string;
  assignedTo?: string;
  status?: TaskStatus;
  priority?: string;
  taskType?: string;
}): Promise<CrmTask[]> {
  const res = await apiClient<CrmTask[] | ApiEnvelope<CrmTask[]>>(
    "/tasks/calendar",
    { params: toQueryParams(params) }
  );
  return Array.isArray(res) ? res : res.data || [];
}

export async function getTasksSummary(): Promise<TasksSummary> {
  const res = await apiClient<TasksSummary | ApiEnvelope<TasksSummary>>(
    "/tasks/summary"
  );
  return unwrapObject(res);
}

export async function getDueTaskReminders(): Promise<CrmTask[]> {
  const res = await apiClient<CrmTask[] | ApiEnvelope<CrmTask[]>>(
    "/tasks/reminders/due"
  );
  return Array.isArray(res) ? res : res.data || [];
}

export async function getAssignableTaskUsers(): Promise<AssignableTaskUser[]> {
  const res = await apiClient<
    AssignableTaskUser[] | ApiEnvelope<AssignableTaskUser[]>
  >("/tasks/assignable-users");
  return Array.isArray(res) ? res : res.data || [];
}

export async function getTaskById(id: string): Promise<CrmTask> {
  const res = await apiClient<CrmTask | ApiEnvelope<CrmTask>>(`/tasks/${id}`);
  return unwrapObject(res);
}

export async function createTask(input: CreateTaskPayload): Promise<CrmTask> {
  const res = await apiClient<CrmTask | ApiEnvelope<CrmTask>>("/tasks", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return unwrapObject(res);
}

export async function updateTask(
  id: string,
  input: UpdateTaskPayload
): Promise<CrmTask> {
  const res = await apiClient<CrmTask | ApiEnvelope<CrmTask>>(`/tasks/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return unwrapObject(res);
}

export async function updateTaskStatus(
  id: string,
  status: TaskStatus,
  reason?: string
): Promise<CrmTask> {
  const res = await apiClient<CrmTask | ApiEnvelope<CrmTask>>(
    `/tasks/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({
        status,
        ...(reason?.trim() ? { reason: reason.trim() } : {}),
      }),
    }
  );
  return unwrapObject(res);
}

export async function completeTask(
  id: string,
  completionNotes?: string
): Promise<CrmTask> {
  const res = await apiClient<CrmTask | ApiEnvelope<CrmTask>>(
    `/tasks/${id}/complete`,
    {
      method: "PATCH",
      body: JSON.stringify(
        completionNotes?.trim() ? { completionNotes: completionNotes.trim() } : {}
      ),
    }
  );
  return unwrapObject(res);
}

export async function cancelTask(id: string, reason: string): Promise<CrmTask> {
  const res = await apiClient<CrmTask | ApiEnvelope<CrmTask>>(
    `/tasks/${id}/cancel`,
    {
      method: "PATCH",
      body: JSON.stringify({ reason: reason.trim() }),
    }
  );
  return unwrapObject(res);
}

export async function assignTask(
  id: string,
  assignedTo: string,
  reason?: string
): Promise<CrmTask> {
  const res = await apiClient<CrmTask | ApiEnvelope<CrmTask>>(
    `/tasks/${id}/assign`,
    {
      method: "PATCH",
      body: JSON.stringify({
        assignedTo,
        ...(reason?.trim() ? { reason: reason.trim() } : {}),
      }),
    }
  );
  return unwrapObject(res);
}

export async function bulkAssignTasks(
  taskIds: string[],
  assignedTo: string,
  reason?: string
): Promise<{ modifiedCount: number }> {
  const res = await apiClient<
    { modifiedCount: number } | ApiEnvelope<{ modifiedCount: number }>
  >("/tasks/bulk-assign", {
    method: "POST",
    body: JSON.stringify({
      taskIds,
      assignedTo,
      ...(reason?.trim() ? { reason: reason.trim() } : {}),
    }),
  });
  return unwrapObject(res);
}

export async function snoozeTask(
  id: string,
  snoozedUntil: string
): Promise<CrmTask> {
  const res = await apiClient<CrmTask | ApiEnvelope<CrmTask>>(
    `/tasks/${id}/snooze`,
    {
      method: "PATCH",
      body: JSON.stringify({ snoozedUntil }),
    }
  );
  return unwrapObject(res);
}

export async function deleteTask(id: string): Promise<{ success: boolean }> {
  return apiClient<{ success: boolean }>(`/tasks/${id}`, { method: "DELETE" });
}

// ── Collaboration: Checklist, Comments, Followers, Dependencies ──────────────

export async function addTaskChecklistItem(
  taskId: string,
  title: string
): Promise<CrmTask> {
  const res = await apiClient<CrmTask | ApiEnvelope<CrmTask>>(
    `/tasks/${taskId}/checklist`,
    { method: "POST", body: JSON.stringify({ title }) }
  );
  return unwrapObject(res);
}

export async function toggleTaskChecklistItem(
  taskId: string,
  itemId: string,
  isCompleted: boolean
): Promise<CrmTask> {
  const res = await apiClient<CrmTask | ApiEnvelope<CrmTask>>(
    `/tasks/${taskId}/checklist/${itemId}`,
    { method: "PATCH", body: JSON.stringify({ isCompleted }) }
  );
  return unwrapObject(res);
}

export async function removeTaskChecklistItem(
  taskId: string,
  itemId: string
): Promise<CrmTask> {
  const res = await apiClient<CrmTask | ApiEnvelope<CrmTask>>(
    `/tasks/${taskId}/checklist/${itemId}`,
    { method: "DELETE" }
  );
  return unwrapObject(res);
}

export async function addTaskComment(
  taskId: string,
  body: string,
  mentions?: string[]
): Promise<CrmTask> {
  const res = await apiClient<CrmTask | ApiEnvelope<CrmTask>>(
    `/tasks/${taskId}/comments`,
    { method: "POST", body: JSON.stringify({ body, mentions }) }
  );
  return unwrapObject(res);
}

export async function removeTaskComment(
  taskId: string,
  commentId: string
): Promise<CrmTask> {
  const res = await apiClient<CrmTask | ApiEnvelope<CrmTask>>(
    `/tasks/${taskId}/comments/${commentId}`,
    { method: "DELETE" }
  );
  return unwrapObject(res);
}

export async function updateTaskFollowers(
  taskId: string,
  followerIds: string[]
): Promise<CrmTask> {
  const res = await apiClient<CrmTask | ApiEnvelope<CrmTask>>(
    `/tasks/${taskId}/followers`,
    { method: "PATCH", body: JSON.stringify({ followerIds }) }
  );
  return unwrapObject(res);
}

export async function updateTaskDependencies(
  taskId: string,
  dependsOnTaskIds: string[]
): Promise<CrmTask> {
  const res = await apiClient<CrmTask | ApiEnvelope<CrmTask>>(
    `/tasks/${taskId}/dependencies`,
    { method: "PATCH", body: JSON.stringify({ dependsOnTaskIds }) }
  );
  return unwrapObject(res);
}

export async function getTaskSubtasks(taskId: string): Promise<CrmTask[]> {
  const res = await apiClient<CrmTask[] | ApiEnvelope<CrmTask[]>>(
    `/tasks/${taskId}/subtasks`
  );
  return Array.isArray(res) ? res : res.data || [];
}

// ── Templates, Notifications, Workflow Rules, Productivity & Export ─────────

export async function getTaskTemplates(
  includeInactive = false
): Promise<TaskTemplateItem[]> {
  const res = await apiClient<
    TaskTemplateItem[] | ApiEnvelope<TaskTemplateItem[]>
  >("/tasks/templates", {
    params: includeInactive ? { includeInactive: true } : undefined,
  });
  return Array.isArray(res) ? res : res.data || [];
}

export async function createTaskTemplate(
  payload: CreateTaskTemplatePayload
): Promise<TaskTemplateItem> {
  const res = await apiClient<TaskTemplateItem | ApiEnvelope<TaskTemplateItem>>(
    "/tasks/templates",
    { method: "POST", body: JSON.stringify(payload) }
  );
  return unwrapObject(res);
}

export async function deleteTaskTemplate(
  id: string
): Promise<{ success: boolean }> {
  return apiClient<{ success: boolean }>(`/tasks/templates/${id}`, {
    method: "DELETE",
  });
}

export async function getActivityNotifications(limit = 30): Promise<{
  unreadCount: number;
  items: ActivityNotificationItem[];
}> {
  const res = await apiClient<
    | { unreadCount: number; items: ActivityNotificationItem[] }
    | ApiEnvelope<{ unreadCount: number; items: ActivityNotificationItem[] }>
  >("/tasks/notifications", { params: { limit } });
  return unwrapObject(res);
}

export async function markNotificationRead(id: string): Promise<void> {
  await apiClient(`/tasks/notifications/${id}/read`, { method: "PATCH" });
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiClient("/tasks/notifications/read-all", { method: "PATCH" });
}

export async function dismissNotification(id: string): Promise<void> {
  await apiClient(`/tasks/notifications/${id}/dismiss`, { method: "PATCH" });
}

export async function getNotificationPreferences(): Promise<NotificationPreferenceSettings> {
  const res = await apiClient<
    NotificationPreferenceSettings | ApiEnvelope<NotificationPreferenceSettings>
  >("/tasks/notification-preferences");
  return unwrapObject(res);
}

export async function updateNotificationPreferences(
  payload: Partial<Omit<NotificationPreferenceSettings, "userId">>
): Promise<NotificationPreferenceSettings> {
  const res = await apiClient<
    NotificationPreferenceSettings | ApiEnvelope<NotificationPreferenceSettings>
  >("/tasks/notification-preferences", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return unwrapObject(res);
}

export async function getWorkflowRules(): Promise<WorkflowRuleItem[]> {
  const res = await apiClient<
    WorkflowRuleItem[] | ApiEnvelope<WorkflowRuleItem[]>
  >("/tasks/workflow-rules");
  return Array.isArray(res) ? res : res.data || [];
}

export async function updateWorkflowRule(
  id: string,
  payload: {
    isActive?: boolean;
    dueInDays?: number;
    escalateAfterHours?: number;
    inactivityDays?: number;
    taskTitleTemplate?: string;
  }
): Promise<WorkflowRuleItem> {
  const res = await apiClient<WorkflowRuleItem | ApiEnvelope<WorkflowRuleItem>>(
    `/tasks/workflow-rules/${id}`,
    { method: "PATCH", body: JSON.stringify(payload) }
  );
  return unwrapObject(res);
}

export async function runReminderAutomationNow(): Promise<{
  remindersProcessed: number;
  escalationsTriggered: number;
}> {
  const res = await apiClient<
    | { remindersProcessed: number; escalationsTriggered: number }
    | ApiEnvelope<{ remindersProcessed: number; escalationsTriggered: number }>
  >("/tasks/workflow-rules/run-cron", { method: "POST" });
  return unwrapObject(res);
}

export async function getTasksProductivityDashboard(): Promise<TasksProductivityDashboard> {
  const res = await apiClient<
    TasksProductivityDashboard | ApiEnvelope<TasksProductivityDashboard>
  >("/tasks/analytics/productivity");
  return unwrapObject(res);
}

export async function exportTasksCsv(params?: ListTasksParams): Promise<void> {
  const qs = new URLSearchParams();
  const clean = toQueryParams(params);
  if (clean) {
    for (const [k, v] of Object.entries(clean)) {
      if (v !== undefined) qs.set(k, String(v));
    }
  }
  const tenantId = process.env.NEXT_PUBLIC_TENANT_ID || "demo";
  const url = `/api/tasks/export/csv${qs.toString() ? `?${qs.toString()}` : ""}`;
  const response = await fetch(url, {
    method: "GET",
    headers: { "X-Tenant-Id": tenantId },
    credentials: "include",
  });
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(errText || `Failed to export tasks CSV (${response.status})`);
  }
  const blob = await response.blob();
  const downloadUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = downloadUrl;
  a.download = `crm-tasks-export-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(downloadUrl);
}
