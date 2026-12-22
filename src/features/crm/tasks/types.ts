export type TaskStatus =
  | "PENDING"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED"
  | "DEFERRED";

export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export type TaskType =
  | "GENERAL"
  | "FOLLOW_UP"
  | "CALL"
  | "MEETING"
  | "EMAIL"
  | "DEMO"
  | "PROPOSAL";

export type TaskQueueScope =
  | "MY"
  | "TEAM"
  | "DEPARTMENT"
  | "TODAY"
  | "UPCOMING"
  | "OVERDUE"
  | "HIGH_PRIORITY"
  | "UNASSIGNED"
  | "COMPLETED"
  | "DEFERRED";

export type TaskRelatedEntityType = "Lead" | "Contact" | "Company" | "Deal";

export type RecurrenceFrequency = "DAILY" | "WEEKLY" | "MONTHLY";
export type RecurrenceEndType = "NEVER" | "ON_DATE" | "AFTER_OCCURRENCES";

export interface TaskUserSummary {
  id: string;
  name?: string;
  email?: string;
}

export interface TaskChecklistItem {
  itemId: string;
  title: string;
  isCompleted: boolean;
  completedAt?: string | null;
  completedBy?: string | null;
}

export interface TaskCommentItem {
  commentId: string;
  authorId: string;
  body: string;
  mentions?: string[];
  createdAt: string;
  updatedAt?: string | null;
}

export interface TaskAttachmentItem {
  attachmentId: string;
  fileName: string;
  fileUrl: string;
  mimeType?: string | null;
  fileSize?: number | null;
  uploadedBy: string;
  uploadedAt: string;
}

export interface TaskRecurrenceConfig {
  enabled: boolean;
  frequency: RecurrenceFrequency;
  interval: number;
  endType: RecurrenceEndType;
  endDate?: string | null;
  maxOccurrences?: number | null;
  seriesId?: string | null;
  occurrenceNumber?: number;
  parentSeriesTaskId?: string | null;
}

export interface TaskStatusHistoryEntry {
  fromStatus: TaskStatus | null;
  toStatus: TaskStatus;
  changedBy: string;
  changedAt: string;
  reason?: string | null;
}

export interface TaskAssignmentHistoryEntry {
  fromUserId: string | null;
  toUserId: string;
  assignedBy: string;
  assignedAt: string;
  reason?: string | null;
}

export interface TaskAiMetadata {
  summary?: string | null;
  suggestedNextAction?: string | null;
  priorityScore?: number | null;
  readinessStatus?: "NONE" | "PENDING" | "READY";
  updatedAt?: string | null;
}

export interface CrmTask {
  id: string;
  title: string;
  description?: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  taskType?: TaskType;
  createdBy: string;
  creator?: TaskUserSummary | null;
  assignedTo: string;
  assignee?: TaskUserSummary | null;
  teamId?: string | null;
  startDate?: string | null;
  dueDate: string;
  dueTime?: string | null;
  estimatedDurationMinutes?: number | null;
  completedAt?: string | null;
  completedBy?: string | null;
  completionNotes?: string | null;
  cancelledAt?: string | null;
  cancelledBy?: string | null;
  cancelReason?: string | null;
  relatedToType?: TaskRelatedEntityType | null;
  relatedToId?: string | null;
  reminderAt?: string | null;
  reminderOffsetMinutes?: number | null;
  reminderChannels?: string[];
  isReminderSent?: boolean;
  reminderDismissedAt?: string | null;
  snoozedUntil?: string | null;
  escalationLevel?: number;
  escalatedAt?: string | null;
  tags?: string[];
  checklist?: TaskChecklistItem[];
  comments?: TaskCommentItem[];
  attachments?: TaskAttachmentItem[];
  followerIds?: string[];
  parentTaskId?: string | null;
  dependsOnTaskIds?: string[];
  recurrence?: TaskRecurrenceConfig | null;
  templateId?: string | null;
  workflowRuleId?: string | null;
  statusHistory?: TaskStatusHistoryEntry[];
  assignmentHistory?: TaskAssignmentHistoryEntry[];
  aiMetadata?: TaskAiMetadata | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateTaskPayload {
  title: string;
  description?: string;
  priority?: TaskPriority;
  taskType?: TaskType;
  assignedTo: string;
  startDate?: string;
  dueDate: string;
  dueTime?: string;
  estimatedDurationMinutes?: number;
  relatedToType?: TaskRelatedEntityType;
  relatedToId?: string;
  reminderAt?: string;
  reminderOffsetMinutes?: number;
  reminderChannels?: string[];
  tags?: string[];
  checklist?: Array<{ title: string; isCompleted?: boolean }>;
  followerIds?: string[];
  parentTaskId?: string;
  dependsOnTaskIds?: string[];
  recurrence?: {
    enabled: boolean;
    frequency: RecurrenceFrequency;
    interval?: number;
    endType?: RecurrenceEndType;
    endDate?: string;
    maxOccurrences?: number;
  };
  templateId?: string;
}

export type UpdateTaskPayload = Partial<Omit<CreateTaskPayload, "assignedTo">> & {
  completionNotes?: string;
};

export interface ListTasksParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  taskType?: TaskType;
  queue?: TaskQueueScope;
  tag?: string;
  assignedTo?: string;
  createdBy?: string;
  teamId?: string;
  relatedToType?: TaskRelatedEntityType;
  relatedToId?: string;
  parentTaskId?: string;
  dueBefore?: string;
  dueAfter?: string;
  sortField?: "dueDate" | "priority" | "status" | "createdAt" | "title";
  sortOrder?: "asc" | "desc";
}

export interface TasksSummary {
  total: number;
  byStatus: Record<string, number>;
  byPriority: Record<string, number>;
  completionRate: number;
  overdueCount: number;
}

export interface AssignableTaskUser {
  id: string;
  name: string;
  email: string;
}

export interface TaskTemplateItem {
  id: string;
  name: string;
  description: string | null;
  taskType: TaskType;
  defaultPriority: TaskPriority;
  dueInDays: number;
  defaultDueTime: string | null;
  estimatedDurationMinutes: number | null;
  reminderOffsetMinutes: number | null;
  defaultTags: string[];
  checklistItems: Array<{ title: string }>;
  scope: "ORGANIZATION" | "TEAM" | "PERSONAL";
  teamId: string | null;
  isActive: boolean;
  createdBy: string;
}

export interface CreateTaskTemplatePayload {
  name: string;
  description?: string;
  taskType?: TaskType;
  defaultPriority?: TaskPriority;
  dueInDays?: number;
  defaultDueTime?: string;
  estimatedDurationMinutes?: number;
  reminderOffsetMinutes?: number;
  defaultTags?: string[];
  checklistItems?: Array<{ title: string; isCompleted?: boolean }>;
  scope?: "ORGANIZATION" | "TEAM" | "PERSONAL";
}

export interface ActivityNotificationItem {
  id: string;
  category:
    | "TASK_REMINDER"
    | "TASK_ASSIGNED"
    | "TASK_ESCALATED"
    | "MEETING_REMINDER"
    | "WORKFLOW_AUTOMATION"
    | "MENTION"
    | "LEAD_ASSIGNED"
    | "LEAD_TRANSFERRED"
    | "QUOTATION_APPROVAL"
    | "DISCOUNT_APPROVAL"
    | "DEAL_APPROVAL"
    | "SALES_ORDER_UPDATED"
    | "RECRUITMENT_TASK_ASSIGNED"
    | "RECRUITMENT_APPLICATION_ASSIGNED"
    | "RECRUITMENT_INTERVIEW_SCHEDULED"
    | "INTERNAL_FOLLOWUP_REQUESTED"
    | "INTERNAL_FOLLOWUP_RESPONSE"
    | "RECRUITMENT_FOLLOWUP_ASSIGNED"
    | "RECRUITMENT_FOLLOWUP_COMPLETED"
    | "RECRUITMENT_FOLLOWUP_OVERDUE"
    | "RECRUITMENT_SLA_ESCALATION"
    | "RECRUITMENT_JOB_UPDATED"
    | "ATTENDANCE_REGULARIZATION"
    | "ATTENDANCE_WORK_MODE"
    | "ATTENDANCE_UPDATED"
    | "LEAVE_REQUEST"
    | "LEAVE_BALANCE_UPDATED"
    | "COMP_OFF_CLAIM"
    | "EXPENSE_CLAIM"
    | "PAYROLL_PERIOD_UPDATED"
    | "PAYSLIP_PUBLISHED";
  channel: "IN_APP" | "EMAIL" | "PUSH";
  status:
    | "PENDING"
    | "DELIVERED"
    | "READ"
    | "FAILED"
    | "DISMISSED"
    | "PROVIDER_NOT_CONFIGURED";
  title: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  scheduledFor: string | null;
  deliveredAt: string | null;
  readAt: string | null;
  snoozedUntil: string | null;
  createdAt?: string;
}

export interface NotificationPreferenceSettings {
  userId: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  pushEnabled: boolean;
  defaultReminderOffsetMinutes: number;
  overdueDigestEnabled: boolean;
  assignmentAlertsEnabled: boolean;
  escalationAlertsEnabled: boolean;
  timezone: string;
}

export interface WorkflowRuleItem {
  id: string;
  name: string;
  description: string | null;
  triggerEvent:
    | "DEAL_STAGE_PROPOSAL_SENT"
    | "MEETING_COMPLETED"
    | "TASK_OVERDUE_ESCALATION"
    | "DEAL_NO_NEXT_ACTIVITY"
    | "OWNER_REASSIGNED";
  isActive: boolean;
  conditions: {
    stageFilter?: string | null;
    dueInDays?: number;
    escalateAfterHours?: number;
    inactivityDays?: number;
  };
  actionConfig: {
    taskTitleTemplate?: string;
    taskType?: TaskType;
    taskPriority?: TaskPriority;
    escalateToRole?: "MANAGER" | "SALES_HEAD" | "SUPER_ADMIN";
    notifyInApp?: boolean;
  };
  triggerCount: number;
  lastTriggeredAt: string | null;
}

export interface TasksProductivityDashboard {
  scopeLevel: string;
  summary: TasksSummary & { dueTodayCount: number };
  teamWorkload: Array<{
    userId: string;
    name: string;
    email: string;
    openTasks: number;
    overdueTasks: number;
    completedTasks: number;
    activitiesLast7Days: number;
    callsLogged: number;
    meetingsHeld: number;
  }>;
  dealsWithoutNextActivity: Array<{
    id: string;
    title: string;
    stage: string;
    ownerId: string | null;
    lastActivityAt: string | null;
  }>;
}

// Backward-compatible type aliases preserved for existing callers
export type Task = CrmTask;
export type CreateTaskInput = CreateTaskPayload;
