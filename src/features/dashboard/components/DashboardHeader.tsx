"use client";

import React from "react";
import { Briefcase, CalendarDays, RefreshCw, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";

interface DashboardHeaderProps {
  userEmail?: string;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  roleTitle: string;
  isLoading?: boolean;
  onRefresh: () => void;
}

export function DashboardHeader({
  userEmail,
  isSuperAdmin,
  isAdmin,
  roleTitle,
  isLoading,
  onRefresh,
}: DashboardHeaderProps) {
  const currentDate = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  const displayName = userEmail?.split("@")[0] || "User";
  const scopeLabel = isSuperAdmin
    ? "Full System Access"
    : roleTitle === "No Role Assigned"
      ? "Pending Role"
      : isAdmin
        ? "Organization"
        : roleTitle;

  return (
    <div className="rounded-xl bg-primary px-4 py-4 sm:px-5 sm:py-4 text-primary-foreground shadow-sm border border-primary/20">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-primary-foreground/80">
            <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{currentDate}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight truncate">
            Welcome, {displayName}
          </h1>
          <p className="text-xs text-primary-foreground/85">
            Track your daily work summary, requests, and quick actions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-primary-foreground/15 px-2.5 py-1.5 text-xs font-medium border border-primary-foreground/20">
            {isSuperAdmin ? (
              <Shield className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Briefcase className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{scopeLabel}</span>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={onRefresh}
            disabled={isLoading}
            className="h-8 px-3 text-xs font-medium shadow-xs"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 mr-1.5 ${isLoading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </Button>
        </div>
      </div>
    </div>
  );
}
