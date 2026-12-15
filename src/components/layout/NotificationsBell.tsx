"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  CheckCheck,
  Clock,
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
  const queryClient = useQueryClient();
  const { user, isAuthenticated, isSuperAdmin } = useAuth();
  const {
    tasks: taskPerms,
    leads: leadPerms,
    deals: dealPerms,
    quotations: quotePerms,
    products: productPerms,
    salesOrders: orderPerms,
  } = usePermissions();
  const { effectiveWorkspace, canAccessCrmWorkspace } = useWorkspace();
  const [open, setOpen] = React.useState(false);
  const panelRef = React.useRef<HTMLDivElement>(null);

  const enabled = Boolean(
    isAuthenticated &&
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
        orderPerms.canView),
  );

  const { data } = useQuery({
    queryKey: crmKeys.notifications(user?.id),
    queryFn: () => getActivityNotifications(25),
    enabled,
    refetchInterval: 60000,
    staleTime: 30000,
  });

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
        title="No active CRM alerts"
      >
        <Bell className="h-4 w-4" />
      </Button>
    );
  }

  const unreadCount = data?.unreadCount ?? 0;
  const items = data?.items ?? [];

  const refreshFeed = async () => {
    await queryClient.invalidateQueries({ queryKey: ["crm-activity-notifications"] });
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
      default:
        return null;
    }
  };

  const renderIcon = (cat: ActivityNotificationItem["category"]) => {
    switch (cat) {
      case "TASK_ESCALATED":
        return <AlertTriangle className="h-3.5 w-3.5 text-rose-500 shrink-0 mt-0.5" />;
      case "TASK_ASSIGNED":
      case "LEAD_ASSIGNED":
      case "LEAD_TRANSFERRED":
        return <UserCheck className="h-3.5 w-3.5 text-blue-500 shrink-0 mt-0.5" />;
      case "QUOTATION_APPROVAL":
      case "DEAL_APPROVAL":
        return <FileCheck2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />;
      case "DISCOUNT_APPROVAL":
        return <Percent className="h-3.5 w-3.5 text-orange-500 shrink-0 mt-0.5" />;
      case "SALES_ORDER_UPDATED":
        return <PackageCheck className="h-3.5 w-3.5 text-indigo-500 shrink-0 mt-0.5" />;
      case "WORKFLOW_AUTOMATION":
        return <Workflow className="h-3.5 w-3.5 text-purple-500 shrink-0 mt-0.5" />;
      default:
        return <CalendarClock className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />;
    }
  };

  return (
    <div className="relative" ref={panelRef}>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen((prev) => !prev)}
        className="text-muted-foreground hover:text-foreground relative"
        aria-label="CRM Notifications"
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
                CRM Reminders &amp; Alerts
              </h4>
              <p className="text-[11px] text-muted-foreground">
                {unreadCount} unread notification{unreadCount === 1 ? "" : "s"}
              </p>
            </div>
            <div className="flex items-center gap-1">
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
              <Link href="/crm/tasks" onClick={() => setOpen(false)}>
                <Button size="sm" variant="outline" className="h-7 text-[11px]">
                  Tasks
                </Button>
              </Link>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-border/60">
            {items.length === 0 ? (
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
