import type { CrmTask } from "../tasks/types";

export type ActivityEntityType =
  | "Company"
  | "Contact"
  | "Deal"
  | "Lead"
  | "Task";

export type ActivityType =
  | "CALL"
  | "EMAIL"
  | "MEETING"
  | "SMS"
  | "NOTE"
  | "TASK";

export type ActivityOutcome =
  | "CONNECTED"
  | "BUSY"
  | "LEFT_VOICEMAIL"
  | "NO_ANSWER"
  | "INTERESTED"
  | "NOT_INTERESTED"
  | "SCHEDULED"
  | "SCHEDULED_MEETING"
  | "COMPLETED"
  | "DONE"
  | "CANCELLED"
  | "SUCCESS"
  | "PENDING"
  | "FOLLOW_UP"
  | "IN_PROGRESS"
  | "FAILED"
  | "RESCHEDULED"
  | "NO_SHOW"
  | "ATTENDED"
  | "WRONG_NUMBER"
  | "QUALIFIED"
  | "DISQUALIFIED"
  | "WON"
  | "LOST"
  | "RESOLVED"
  | "CLOSED";

export type CallDirection = "INBOUND" | "OUTBOUND";
export type CallStatus = "SCHEDULED" | "COMPLETED" | "MISSED" | "CANCELLED";
export type MeetingType =
  | "ONLINE"
  | "OFFLINE"
  | "INTERNAL"
  | "CUSTOMER"
  | "PRODUCT_DEMO"
  | "TECHNICAL"
  | "NEGOTIATION";
export type MeetingStatus = "SCHEDULED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
export type FollowUpStatus = "PENDING" | "COMPLETED" | "MISSED";

export interface ActivityExternalAttendee {
  name: string;
  email?: string | null;
  company?: string | null;
}

export interface ActivityAiMetadata {
  summary?: string | null;
  sentiment?: "POSITIVE" | "NEUTRAL" | "NEGATIVE" | null;
  extractedActionItems?: string[];
  highlights?: string[];
  providerStatus?: "NOT_CONFIGURED" | "PENDING" | "READY";
}

export interface CrmActivityItem {
  id: string;
  entityType: ActivityEntityType;
  entityId: string;
  type: ActivityType;
  subject: string;
  description?: string | null;
  activityDate: string;
  durationMinutes: number;
  outcome?: ActivityOutcome | null;
  performedBy: string;
  performer?: { id: string; name?: string; email?: string } | null;
  teamId?: string | null;
  callDirection?: CallDirection | null;
  callStatus?: CallStatus | null;
  phoneNumber?: string | null;
  meetingType?: MeetingType | null;
  meetingStatus?: MeetingStatus | null;
  scheduledStartAt?: string | null;
  scheduledEndAt?: string | null;
  actualStartAt?: string | null;
  actualEndAt?: string | null;
  timezone?: string | null;
  location?: string | null;
  meetingLink?: string | null;
  organizerId?: string | null;
  internalAttendeeIds?: string[];
  externalAttendees?: ActivityExternalAttendee[];
  agenda?: string | null;
  meetingNotes?: string | null;
  followUpDate?: string | null;
  followUpReason?: string | null;
  followUpStatus?: FollowUpStatus | null;
  spawnedTaskId?: string | null;
  aiMetadata?: ActivityAiMetadata | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface LogActivityPayload {
  entityType: ActivityEntityType;
  entityId: string;
  type: ActivityType;
  subject: string;
  description?: string;
  activityDate?: string;
  durationMinutes?: number;
  outcome?: ActivityOutcome;
  callDirection?: CallDirection;
  callStatus?: CallStatus;
  phoneNumber?: string;
  meetingType?: MeetingType;
  meetingStatus?: MeetingStatus;
  scheduledStartAt?: string;
  scheduledEndAt?: string;
  actualStartAt?: string;
  actualEndAt?: string;
  timezone?: string;
  location?: string;
  meetingLink?: string;
  organizerId?: string;
  internalAttendeeIds?: string[];
  externalAttendees?: ActivityExternalAttendee[];
  agenda?: string;
  meetingNotes?: string;
  followUpDate?: string;
  followUpReason?: string;
  followUpStatus?: FollowUpStatus;
}

export type UpdateActivityPayload = Partial<Omit<LogActivityPayload, "entityType" | "entityId">>;

export interface RecordOutcomePayload {
  outcome: ActivityOutcome;
  notes?: string;
  spawnFollowUpTask?: boolean;
  followUpTitle?: string;
  followUpDueDate?: string;
  followUpAssignedTo?: string;
  followUpPriority?: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  followUpTaskType?: "GENERAL" | "FOLLOW_UP" | "CALL" | "MEETING" | "EMAIL" | "DEMO" | "PROPOSAL";
  followUpDueTime?: string;
  callStatus?: CallStatus;
  meetingStatus?: MeetingStatus;
  meetingNotes?: string;
  followUpDate?: string;
  followUpReason?: string;
  followUpStatus?: FollowUpStatus;
}

export interface RecordOutcomeResponse {
  activity: CrmActivityItem;
  followUpTask?: CrmTask;
}

export interface ListActivitiesParams {
  page?: number;
  limit?: number;
  search?: string;
  entityType?: ActivityEntityType;
  entityId?: string;
  type?: ActivityType;
  outcome?: ActivityOutcome;
  performedBy?: string;
  dateFrom?: string;
  dateTo?: string;
  callDirection?: CallDirection;
  callStatus?: CallStatus;
  meetingType?: MeetingType;
  meetingStatus?: MeetingStatus;
  followUpStatus?: FollowUpStatus;
  queue?: "ALL" | "UPCOMING" | "COMPLETED" | "OVERDUE" | "FOLLOW_UPS" | "MISSED_CALLS";
  sortField?: "activityDate" | "type" | "subject" | "outcome" | "createdAt";
  sortOrder?: "asc" | "desc";
}

export interface ActivitySummary {
  total: number;
  byType: Record<string, number>;
  byOutcome: Record<string, number>;
}

export interface MeetingConflictResult {
  hasConflict: boolean;
  conflicts: CrmActivityItem[];
}

// Backward-compatible type aliases preserved for existing callers
export type Activity = CrmActivityItem;
export type CreateActivityInput = LogActivityPayload;
