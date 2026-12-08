"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  Loader2,
  UserCircle2,
} from "lucide-react";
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

export default function WorkspaceSelectionPage() {
  const router = useRouter();
  const {
    userDisplayName,
    canAccessHrWorkspace,
    canAccessEssWorkspace,
    canSwitchWorkspace,
    isResolvingWorkspace,
    switchWorkspace,
  } = useWorkspace();

  // Single-workspace, Super Admin, and CRM-only users should proceed directly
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

  const handleOpenHr = () => {
    switchWorkspace("hr");
    router.push("/");
  };

  const handleOpenEss = () => {
    switchWorkspace("ess");
    router.push("/");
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

      {/* Workspace Cards */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 max-w-3xl mx-auto w-full">
        {canAccessHrWorkspace && (
          <Card className="group relative overflow-hidden border-border bg-card hover:border-blue-500/40 hover:shadow-md transition-all duration-200 cursor-pointer"
            onClick={handleOpenHr}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleOpenHr();
              }
            }}
          >
            {/* Subtle background gradient */}
            <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
            
            <div className="relative flex flex-col h-full">
              <CardHeader className="space-y-4 pb-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 ring-1 ring-blue-500/20 group-hover:scale-105 transition-transform duration-200">
                  <Building2 className="h-7 w-7" aria-hidden="true" />
                </div>
                <div>
                  <CardTitle className="text-xl font-bold text-foreground mb-2">
                    HR Management
                  </CardTitle>
                  <CardDescription className="text-sm leading-relaxed text-muted-foreground">
                    Manage employees, attendance, leaves, payroll and approvals
                  </CardDescription>
                </div>
              </CardHeader>
              
              <CardContent className="flex-1" />
              
              <CardFooter className="pt-4">
                <Button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenHr();
                  }}
                  data-testid="select-workspace-hr"
                  className="w-full justify-between font-semibold group-hover:bg-primary/90 transition-colors"
                  size="lg"
                >
                  <span>Open HR Management</span>
                  <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" aria-hidden="true" />
                </Button>
              </CardFooter>
            </div>
          </Card>
        )}

        {canAccessEssWorkspace && (
          <Card className="group relative overflow-hidden border-border bg-card hover:border-teal-500/40 hover:shadow-md transition-all duration-200 cursor-pointer"
            onClick={handleOpenEss}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleOpenEss();
              }
            }}
          >
            {/* Subtle background gradient */}
            <div className="absolute inset-0 bg-gradient-to-br from-teal-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
            
            <div className="relative flex flex-col h-full">
              <CardHeader className="space-y-4 pb-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 ring-1 ring-teal-500/20 group-hover:scale-105 transition-transform duration-200">
                  <UserCircle2 className="h-7 w-7" aria-hidden="true" />
                </div>
                <div>
                  <CardTitle className="text-xl font-bold text-foreground mb-2">
                    My ESS
                  </CardTitle>
                  <CardDescription className="text-sm leading-relaxed text-muted-foreground">
                    View your profile, salary, attendance, leaves and payslips
                  </CardDescription>
                </div>
              </CardHeader>
              
              <CardContent className="flex-1" />
              
              <CardFooter className="pt-4">
                <Button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenEss();
                  }}
                  data-testid="select-workspace-ess"
                  className="w-full justify-between font-semibold group-hover:bg-primary/90 transition-colors"
                  size="lg"
                >
                  <span>Open My ESS</span>
                  <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" aria-hidden="true" />
                </Button>
              </CardFooter>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
