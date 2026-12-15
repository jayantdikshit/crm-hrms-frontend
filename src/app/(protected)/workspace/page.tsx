"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Briefcase,
  Building2,
  Loader2,
  UserCircle2,
  Users,
} from "lucide-react";
import {
  resolveWorkspaceLandingRoute,
  type WorkspaceId,
} from "@/lib/workspace/workspaceState";
import { useWorkspace } from "@/hooks/useWorkspace";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface WorkspaceCardMeta {
  title: string;
  description: string;
  actionLabel: string;
  icon: typeof Building2;
  borderHover: string;
  gradientClass: string;
  iconBoxClass: string;
}

const WORKSPACE_CARD_META: Record<WorkspaceId, WorkspaceCardMeta> = {
  ess: {
    title: "ESS — My Self Service",
    description: "View your profile, salary, attendance, leaves and payslips",
    actionLabel: "Open My ESS",
    icon: UserCircle2,
    borderHover: "hover:border-teal-500/40",
    gradientClass: "from-teal-500/5",
    iconBoxClass:
      "bg-teal-500/10 text-teal-600 dark:text-teal-400 ring-teal-500/20",
  },
  manager: {
    title: "Manager — My Team",
    description:
      "Review team attendance, leaves, comp-off and expense approvals",
    actionLabel: "Open My Team",
    icon: Users,
    borderHover: "hover:border-amber-500/40",
    gradientClass: "from-amber-500/5",
    iconBoxClass:
      "bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-amber-500/20",
  },
  hr: {
    title: "HR — HR Management",
    description: "Manage employees, attendance, leaves, payroll and approvals",
    actionLabel: "Open HR Management",
    icon: Building2,
    borderHover: "hover:border-blue-500/40",
    gradientClass: "from-blue-500/5",
    iconBoxClass:
      "bg-blue-500/10 text-blue-600 dark:text-blue-400 ring-blue-500/20",
  },
  crm: {
    title: "CRM — CRM Workspace",
    description: "Manage leads, deals, contacts, pipeline and sales reports",
    actionLabel: "Open CRM Workspace",
    icon: Briefcase,
    borderHover: "hover:border-violet-500/40",
    gradientClass: "from-violet-500/5",
    iconBoxClass:
      "bg-violet-500/10 text-violet-600 dark:text-violet-400 ring-violet-500/20",
  },
};

export default function WorkspaceSelectionPage() {
  const router = useRouter();
  const {
    userDisplayName,
    availableWorkspaces,
    permissions,
    canSwitchWorkspace,
    isResolvingWorkspace,
    switchWorkspace,
  } = useWorkspace();

  // Single-workspace, Super Admin, and users with 0 workspaces proceed directly
  // without stopping at a selection screen.
  React.useEffect(() => {
    if (isResolvingWorkspace) {
      return;
    }
    if (!canSwitchWorkspace) {
      router.replace("/");
    }
  }, [isResolvingWorkspace, canSwitchWorkspace, router]);

  if (isResolvingWorkspace || !canSwitchWorkspace) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
          <p className="text-sm font-medium">Preparing your workspace…</p>
        </div>
      </div>
    );
  }

  const handleOpenWorkspace = (workspaceId: WorkspaceId) => {
    switchWorkspace(workspaceId);
    router.push(resolveWorkspaceLandingRoute(workspaceId, permissions));
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-10rem)] max-w-4xl flex-col justify-center py-8 px-4">
      {/* Welcome Section */}
      <div className="mb-10 text-center space-y-2">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
          Welcome, {userDisplayName}
        </h1>
        <p className="text-base text-muted-foreground">
          Choose where you want to work
        </p>
        <p className="text-xs text-muted-foreground/80 max-w-md mx-auto pt-1">
          You can switch between workspaces anytime without signing in again
        </p>
      </div>

      {/* Dynamic Workspace Cards */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 max-w-3xl mx-auto w-full">
        {availableWorkspaces.map((workspaceId) => {
          const meta = WORKSPACE_CARD_META[workspaceId];
          const Icon = meta.icon;

          return (
            <Card
              key={workspaceId}
              className={`group relative overflow-hidden border-border bg-card ${meta.borderHover} hover:shadow-md transition-all duration-200 cursor-pointer`}
              onClick={() => handleOpenWorkspace(workspaceId)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleOpenWorkspace(workspaceId);
                }
              }}
            >
              {/* Subtle background gradient */}
              <div
                className={`absolute inset-0 bg-gradient-to-br ${meta.gradientClass} to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200`}
              />

              <div className="relative flex flex-col h-full">
                <CardHeader className="space-y-4 pb-4">
                  <div
                    className={`flex h-14 w-14 items-center justify-center rounded-xl ${meta.iconBoxClass} ring-1 group-hover:scale-105 transition-transform duration-200`}
                  >
                    <Icon className="h-7 w-7" aria-hidden="true" />
                  </div>
                  <div>
                    <CardTitle className="text-xl font-bold text-foreground mb-2">
                      {meta.title}
                    </CardTitle>
                    <CardDescription className="text-sm leading-relaxed text-muted-foreground">
                      {meta.description}
                    </CardDescription>
                  </div>
                </CardHeader>

                <CardContent className="flex-1" />

                <CardFooter className="pt-4">
                  <Button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenWorkspace(workspaceId);
                    }}
                    data-testid={`select-workspace-${workspaceId}`}
                    className="w-full justify-between font-semibold group-hover:bg-primary/90 transition-colors"
                    size="lg"
                  >
                    <span>{meta.actionLabel}</span>
                    <ArrowRight
                      className="h-4 w-4 group-hover:translate-x-1 transition-transform"
                      aria-hidden="true"
                    />
                  </Button>
                </CardFooter>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
