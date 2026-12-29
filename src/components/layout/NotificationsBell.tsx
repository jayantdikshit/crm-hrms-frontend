"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Briefcase,
  CheckCheck,
  Clock,
  RefreshCw,
  X,
  AlertTriangle,
  CalendarClock,
  Workflow,
  UserCheck,
  FileCheck2,
  Percent,
  PackageCheck,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { useWorkspace } from "@/hooks/useWorkspace";
import { isCrmWorkspaceActive } from "@/lib/workspace/workspaceState";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { crmKeys } from "@/features/crm/crmQueryKeys";
import {
  dismissNotification,
  getActivityNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  snoozeTask,
} from "@/features/crm/tasks/tasksService";
import type { ActivityNotificationItem } from "@/features/crm/tasks/types";

export function NotificationsBell() {
  const NOTIFICATIONS_SYNC_CHANNEL = "crm_hrms_notifications_sync";
  const queryClient = useQueryClient();
  const {
    user,
    isAuthenticated,
    isSuperAdmin,
    isAdmin,
    hasHrmsAccess,
    hasHrCapability,
    hasManagerCapability,
    hasEssCapability,
    hasAnyPermission,
  } = useAuth();
  const {
    tasks: taskPerms,
    leads: leadPerms,
    deals: dealPerms,
    quotations: quotePerms,
    products: productPerms,
    salesOrders: orderPerms,
  } = usePermissions();
  const {
    effectiveWorkspace,
    canAccessCrmWorkspace,
    canAccessHrWorkspace,
  } = useWorkspace();
  const [open, setOpen] = React.useState(false);
  const panelRef = React.useRef<HTMLDivElement>(null);

  const hasRecruitmentAccess = hasAnyPermission(
    PERMISSIONS.RECRUITMENT_CLIENTS_VIEW,
    PERMISSIONS.RECRUITMENT_JOBS_VIEW,
    PERMISSIONS.RECRUITMENT_TASKS_VIEW,
    PERMISSIONS.RECRUITMENT_CANDIDATES_VIEW,
    PERMISSIONS.RECRUITMENT_ASSIGNMENTS_VIEW,
    PERMISSIONS.RECRUITMENT_CALLING_VIEW,
    PERMISSIONS.RECRUITMENT_SCREENING_VIEW,
    PERMISSIONS.RECRUITMENT_INTERVIEWS_VIEW,
    PERMISSIONS.RECRUITMENT_FOLLOWUPS_VIEW,
    PERMISSIONS.RECRUITMENT_INTERNAL_FOLLOWUPS_VIEW,
    PERMISSIONS.RECRUITMENT_REPORTS_VIEW,
  );

  const isCrmActive =
    isCrmWorkspaceActive({
      isSuperAdmin,
      canAccessCrmWorkspace,
      effectiveWorkspace,
    }) &&
    (taskPerms.canView ||
      leadPerms.canView ||
      dealPerms.canView ||
      quotePerms.canView ||
      productPerms.canView ||
      orderPerms.canView);

  const hasPayrollOrExpenseAccess = hasAnyPermission(
    PERMISSIONS.PAYROLL_VIEW,
    PERMISSIONS.PAYROLL_APPROVE,
    PERMISSIONS.PAYROLL_CALCULATIONS_VIEW,
    PERMISSIONS.PAYSLIPS_VIEW,
    PERMISSIONS.PAYSLIPS_VIEW_OWN,
    PERMISSIONS.EXPENSES_VIEW,
    PERMISSIONS.EXPENSES_VIEW_OWN,
    PERMISSIONS.EXPENSES_MANAGER_APPROVE,
    PERMISSIONS.EXPENSES_HR_APPROVE,
    PERMISSIONS.EXPENSES_REIMBURSE,
    PERMISSIONS.ATTENDANCE_VIEW,
    PERMISSIONS.LEAVE_REQUESTS_VIEW,
    PERMISSIONS.LEAVE_REQUESTS_APPROVE,
  );

  const isHrmsWorkspaceUser = Boolean(
    hasHrmsAccess &&
      (isAdmin ||
        hasHrCapability ||
        hasManagerCapability ||
        hasEssCapability ||
        hasRecruitmentAccess ||
        hasPayrollOrExpenseAccess),
  );

  const isRecruitmentBellEnabled = Boolean(
    isSuperAdmin ||
      isAdmin ||
      isHrmsWorkspaceUser ||
      (canAccessHrWorkspace && hasRecruitmentAccess),
  );

  const enabled = Boolean(
    isAuthenticated && (isCrmActive || isRecruitmentBellEnabled),
  );

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: crmKeys.notifications(user?.id),
    queryFn: ({ signal }) => getActivityNotifications(30, { signal }),
    enabled,
    refetchInterval: 30000,
    refetchOnWindowFocus: true,
    staleTime: 15000,
  });

  React.useEffect(() => {
    if (!enabled) return;

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void queryClient.invalidateQueries({
          queryKey: crmKeys.notifications(user?.id),
        });
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined" && user?.id) {
      try {
        channel = new BroadcastChannel(NOTIFICATIONS_SYNC_CHANNEL);
        channel.onmessage = (event: MessageEvent<{ type?: string; userId?: string }>) => {
          if (event.data?.type === "sync" && event.data?.userId === user.id) {
            void queryClient.invalidateQueries({
              queryKey: crmKeys.notifications(user?.id),
            });
          }
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      channel?.close();
    };
  }, [enabled, queryClient, user?.id]);

  React.useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener("mousedown", onDocClick);
    }
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  if (!enabled) {
    return (
      <Button
        variant="ghost"
        size="icon"
        className="text-muted-foreground hover:text-foreground relative"
        aria-label="Notifications"
        title="No active alerts"
      >
        <Bell className="h-4 w-4" />
      </Button>
    );
  }

  const unreadCount = data?.unreadCount ?? 0;
  const items = data?.items ?? [];

  const refreshFeed = async () => {
    await queryClient.invalidateQueries({
      queryKey: crmKeys.notifications(user?.id),
    });
    if (typeof BroadcastChannel !== "undefined" && user?.id) {
      try {
        const channel = new BroadcastChannel(NOTIFICATIONS_SYNC_CHANNEL);
        channel.postMessage({ type: "sync", userId: user.id });
        channel.close();
      } catch {
        // Ignore broadcast errors in restricted browser contexts.
      }
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      await markNotificationRead(id);
      await refreshFeed();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to mark read");
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      await refreshFeed();
      toast.success("All notifications marked as read");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to mark all read");
    }
  };

  const handleDismiss = async (id: string) => {
    try {
      await dismissNotification(id);
      await refreshFeed();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to dismiss");
    }
  };

  const handleQuickSnooze = async (item: ActivityNotificationItem, minutes: number) => {
    if (!item.entityId) return;
    try {
      const target = new Date(Date.now() + minutes * 60000).toISOString();
      await snoozeTask(item.entityId, target);
      await dismissNotification(item.id);
      await refreshFeed();
      toast.success(`Snoozed reminder by ${minutes >= 60 ? `${minutes / 60}h` : `${minutes}m`}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to snooze");
    }
  };

  const resolveNotificationHref = (item: ActivityNotificationItem): string | null => {
    const id = item.entityId;
    switch (item.entityType) {
      case "Lead":
        return id ? `/crm/leads/${id}` : "/crm/leads";
      case "Deal":
        return id ? `/crm/deals/${id}` : "/crm/deals";
      case "Quotation":
        return "/crm/quotations";
      case "DiscountApproval":
        return "/crm/products";
      case "SalesOrder":
        return "/crm/sales-orders";
      case "Task":
        return "/crm/tasks";
      case "RecruitmentApplication":
        return id ? `/hr/recruitment/applications/${id}` : "/hr/recruitment";
      case "RecruitmentTask":
        return id ? `/hr/recruitment?tab=tasks&taskId=${id}` : "/hr/recruitment?tab=tasks";
      case "RecruitmentInterview":
        return "/hr/recruitment?tab=interviews";
      case "InternalFollowupRequest":
        return id
          ? `/hr/recruitment?tab=internal-requests&internalReqId=${id}`
          : "/hr/recruitment?tab=internal-requests";
      case "ManagerFollowupAssignment":
        return id
          ? `/hr/recruitment?tab=assigned-followups&mfaId=${id}`
          : "/hr/recruitment?tab=assigned-followups";
      case "RecruitmentJob":
        return "/hr/recruitment?tab=clients-jobs";
      case "Attendance":
      case "AttendanceRegularization":
      case "WorkModeRequest":
        return effectiveWorkspace !== "ess" &&
          hasAnyPermission(PERMISSIONS.ATTENDANCE_APPROVE, PERMISSIONS.ATTENDANCE_VIEW)
          ? "/hr/attendance"
          : "/attendance";
      case "LeaveRequest":
        return effectiveWorkspace !== "ess" &&
          hasAnyPermission(
            PERMISSIONS.LEAVE_REQUESTS_APPROVE,
            PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
            PERMISSIONS.LEAVE_REQUESTS_VIEW_TEAM,
            PERMISSIONS.LEAVE_REQUESTS_VIEW,
          )
          ? "/hr/leaves"
          : "/leaves";
      case "LeaveBalance":
        return effectiveWorkspace !== "ess" &&
          hasAnyPermission(
            PERMISSIONS.LEAVE_BALANCES_ALLOCATE,
            PERMISSIONS.LEAVE_BALANCES_ADJUST,
            PERMISSIONS.LEAVE_REQUESTS_VIEW,
          )
          ? "/hr/leaves?tab=balances"
          : "/leaves?tab=balances";
      case "CompOffRecord":
        return effectiveWorkspace !== "ess" &&
          hasAnyPermission(PERMISSIONS.COMP_OFF_REVIEW, PERMISSIONS.COMP_OFF_VIEW)
          ? "/hr/leaves?tab=compoff"
          : "/leaves?tab=my-compoff";
      case "Expense":
        if (
          effectiveWorkspace === "hr" &&
          hasAnyPermission(
            PERMISSIONS.EXPENSES_VIEW,
            PERMISSIONS.EXPENSES_HR_APPROVE,
            PERMISSIONS.EXPENSES_REIMBURSE,
          )
        ) {
          return "/hr/expenses";
        }
        if (
          effectiveWorkspace === "manager" &&
          hasAnyPermission(PERMISSIONS.EXPENSES_MANAGER_APPROVE)
        ) {
          return "/";
        }
        return hasAnyPermission(
          PERMISSIONS.EXPENSES_VIEW_OWN,
          PERMISSIONS.EXPENSES_CREATE,
          PERMISSIONS.EXPENSES_EDIT,
          PERMISSIONS.EXPENSES_DELETE,
        )
          ? "/expenses"
          : null;
      case "PayrollPeriod":
        return effectiveWorkspace !== "ess" &&
          hasAnyPermission(
            PERMISSIONS.PAYROLL_VIEW,
            PERMISSIONS.PAYROLL_APPROVE,
            PERMISSIONS.PAYROLL_CALCULATIONS_VIEW,
            PERMISSIONS.PAYROLL_REPORTS_VIEW,
            PERMISSIONS.PAYROLL_HISTORY_VIEW,
          )
          ? "/hr/payroll"
          : null;
      case "Payslip":
        if (
          hasAnyPermission(
            PERMISSIONS.PAYSLIPS_VIEW_OWN,
            PERMISSIONS.PAYROLL_HISTORY_VIEW_OWN,
          )
        ) {
          return "/payslips";
        }
        return effectiveWorkspace !== "ess" &&
          hasAnyPermission(PERMISSIONS.PAYSLIPS_VIEW, PERMISSIONS.PAYROLL_VIEW)
          ? "/hr/payroll"
          : null;
      default:
        return null;
    }
  };

  const renderIcon = (cat: ActivityNotificationItem["category"]) => {
    switch (cat) {
      case "TASK_ESCALATED":
      case "RECRUITMENT_FOLLOWUP_OVERDUE":
      case "RECRUITMENT_SLA_ESCALATION":
        return <AlertTriangle className="h-3.5 w-3.5 text-rose-500 shrink-0 mt-0.5" />;
      case "TASK_ASSIGNED":
      case "LEAD_ASSIGNED":
      case "LEAD_TRANSFERRED":
      case "RECRUITMENT_TASK_ASSIGNED":
      case "RECRUITMENT_APPLICATION_ASSIGNED":
      case "RECRUITMENT_FOLLOWUP_ASSIGNED":
        return <UserCheck className="h-3.5 w-3.5 text-blue-500 shrink-0 mt-0.5" />;
      case "RECRUITMENT_JOB_UPDATED":
      case "ATTENDANCE_REGULARIZATION":
      case "ATTENDANCE_WORK_MODE":
      case "ATTENDANCE_UPDATED":
        return <Briefcase className="h-3.5 w-3.5 text-cyan-500 shrink-0 mt-0.5" />;
      case "QUOTATION_APPROVAL":
      case "DEAL_APPROVAL":
      case "INTERNAL_FOLLOWUP_RESPONSE":
      case "RECRUITMENT_FOLLOWUP_COMPLETED":
      case "LEAVE_REQUEST":
      case "COMP_OFF_CLAIM":
      case "PAYSLIP_PUBLISHED":
        return <FileCheck2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />;
      case "INTERNAL_FOLLOWUP_REQUESTED":
      case "LEAVE_BALANCE_UPDATED":
      case "PAYROLL_PERIOD_UPDATED":
        return <Workflow className="h-3.5 w-3.5 text-purple-500 shrink-0 mt-0.5" />;
      case "DISCOUNT_APPROVAL":
      case "EXPENSE_CLAIM":
        return <Percent className="h-3.5 w-3.5 text-orange-500 shrink-0 mt-0.5" />;
      case "SALES_ORDER_UPDATED":
        return <PackageCheck className="h-3.5 w-3.5 text-indigo-500 shrink-0 mt-0.5" />;
      case "WORKFLOW_AUTOMATION":
        return <Workflow className="h-3.5 w-3.5 text-purple-500 shrink-0 mt-0.5" />;
      default:
        return <CalendarClock className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />;
    }
  };

  const quickNavHref =
    effectiveWorkspace === "crm" || (taskPerms.canView && !hasRecruitmentAccess)
      ? "/crm/tasks"
      : hasRecruitmentAccess || canAccessHrWorkspace || hasHrCapability
        ? "/hr/recruitment"
        : "/";
  const quickNavLabel =
    quickNavHref === "/crm/tasks"
      ? "Tasks"
      : quickNavHref === "/hr/recruitment"
        ? "Recruitment"
        : "Dashboard";

  return (
    <div className="relative" ref={panelRef}>
      <Button
        variant="ghost"
        size="icon"
        onClick={() =>
          setOpen((prev) => {
            const next = !prev;
            if (next) void refetch();
            return next;
          })
        }
        className="text-muted-foreground hover:text-foreground relative"
        aria-label="Notifications"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-border bg-card shadow-xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
            <div>
              <h4 className="text-xs font-bold text-foreground">
                Reminders &amp; Alerts
              </h4>
              <p className="text-[11px] text-muted-foreground">
                {unreadCount} unread notification{unreadCount === 1 ? "" : "s"}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                className="h-7 w-7 p-0"
                onClick={() => void refetch()}
                disabled={isFetching}
                title="Refresh notifications"
                aria-label="Refresh notifications"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              </Button>
              {unreadCount > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-[11px]"
                  onClick={() => void handleMarkAllRead()}
                >
                  <CheckCheck className="h-3.5 w-3.5 mr-1" /> Mark all
                </Button>
              )}
              <Link href={quickNavHref} onClick={() => setOpen(false)}>
                <Button size="sm" variant="outline" className="h-7 text-[11px]">
                  {quickNavLabel}
                </Button>
              </Link>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-border/60">
            {isLoading ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                Loading notifications...
              </div>
            ) : isError ? (
              <div className="p-6 text-center space-y-2 text-xs">
                <p className="text-destructive">Unable to load notifications.</p>
                <Button size="sm" variant="outline" onClick={() => void refetch()}>
                  Retry
                </Button>
              </div>
            ) : items.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                You are all caught up. Scheduled reminders and workflow alerts appear here.
              </div>
            ) : (
              items.map((item) => {
                const isUnread = !item.readAt;
                return (
                  <div
                    key={item.id}
                    className={`p-3 text-xs space-y-1.5 transition-colors ${
                      isUnread ? "bg-primary/5" : "bg-card"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        {renderIcon(item.category)}
                        <div>
                          <div className="font-semibold text-foreground leading-snug">
                            {item.title}
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {item.message}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDismiss(item.id)}
                        className="text-muted-foreground hover:text-foreground p-0.5"
                        title="Dismiss"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 pl-5 pt-1">
                      <span className="text-[10px] text-muted-foreground">
                        {item.createdAt
                          ? new Date(item.createdAt).toLocaleString()
                          : ""}
                      </span>
                      <div className="flex items-center gap-1">
                        {isUnread && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-2 text-[10px]"
                            onClick={() => void handleMarkRead(item.id)}
                          >
                            Read
                          </Button>
                        )}
                        {(() => {
                          const targetHref = resolveNotificationHref(item);
                          return targetHref ? (
                            <Link
                              href={targetHref}
                              onClick={() => {
                                if (isUnread) void handleMarkRead(item.id);
                                setOpen(false);
                              }}
                            >
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-6 px-2 text-[10px]"
                              >
                                <ExternalLink className="h-2.5 w-2.5 mr-1" /> Open
                              </Button>
                            </Link>
                          ) : null;
                        })()}
                        {item.entityType === "Task" &&
                          item.entityId &&
                          taskPerms.canEdit && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 px-2 text-[10px]"
                              onClick={() => void handleQuickSnooze(item, 30)}
                            >
                              <Clock className="h-2.5 w-2.5 mr-1" /> 30m
                            </Button>
                          )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
