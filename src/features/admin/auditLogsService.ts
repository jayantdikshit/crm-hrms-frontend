import { apiClient, triggerApiDownload } from "@/lib/api/apiClient";

export interface AuditLogEntry {
  id: string;
  actorId: string | null;
  actorName?: string | null;
  actorEmail?: string | null;
  action: string;
  targetId: string | null;
  targetModel: string | null;
  details: Record<string, unknown>;
  ipAddress: string | null;
  userAgent?: string | null;
  email?: string | null;
  reason?: string | null;
  createdAt: string | null;
}

export interface AuditLogsFilterParams {
  targetModel?: string;
  targetId?: string;
  actorId?: string;
  action?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedAuditLogsResponse {
  data: AuditLogEntry[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

export const AUDIT_TARGET_MODEL_OPTIONS = [
  "Role",
  "User",
  "Employee",
  "Department",
  "Designation",
  "Branch",
  "Team",
  "Lead",
  "Contact",
  "Company",
  "Deal",
  "Task",
  "TaskTemplate",
  "ActivityWorkflowRule",
  "CrmActivity",
  "Product",
  "ProductCategory",
  "DiscountApproval",
  "Quotation",
  "SalesOrder",
  "EmployeeDocument",
  "InvitationToken",
  "Attendance",
  "AttendanceRegularization",
  "WorkModeRequest",
  "Shift",
  "WeeklyOffConfig",
  "LeaveType",
  "Holiday",
  "LeaveBalance",
  "LeaveRequest",
  "LeaveTransaction",
  "CompOffRecord",
  "CompOffConfiguration",
  "SalaryComponent",
  "SalaryStructure",
  "EmployeeSalary",
  "PayrollSettings",
  "PayrollCalculationRule",
  "PayrollPeriod",
  "PayrollRecord",
  "Payslip",
  "Expense",
] as const;

export async function listAuditLogs(
  params: AuditLogsFilterParams = {},
  options?: { signal?: AbortSignal },
): Promise<PaginatedAuditLogsResponse> {
  const res = await apiClient<{
    success: boolean;
    data: AuditLogEntry[];
    meta: PaginatedAuditLogsResponse["meta"];
  }>("/audit-logs", {
    params: {
      ...(params.targetModel && params.targetModel !== "ALL"
        ? { targetModel: params.targetModel }
        : {}),
      ...(params.targetId?.trim() ? { targetId: params.targetId.trim() } : {}),
      ...(params.actorId?.trim() ? { actorId: params.actorId.trim() } : {}),
      ...(params.action?.trim() ? { action: params.action.trim() } : {}),
      page: params.page ?? 1,
      limit: params.limit ?? 30,
    },
    signal: options?.signal,
  });

  return {
    data: res.data || [],
    meta: res.meta || {
      total: 0,
      page: params.page ?? 1,
      limit: params.limit ?? 30,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    },
  };
}

export async function exportAuditLogsCsv(
  params: Omit<AuditLogsFilterParams, "page" | "limit"> = {},
): Promise<void> {
  await triggerApiDownload(
    "/audit-logs/export",
    `audit-logs-export-${new Date().toISOString().slice(0, 10)}.csv`,
    {
      params: {
        ...(params.targetModel && params.targetModel !== "ALL"
          ? { targetModel: params.targetModel }
          : {}),
        ...(params.targetId?.trim()
          ? { targetId: params.targetId.trim() }
          : {}),
        ...(params.actorId?.trim() ? { actorId: params.actorId.trim() } : {}),
        ...(params.action?.trim() ? { action: params.action.trim() } : {}),
      },
    },
  );
}
