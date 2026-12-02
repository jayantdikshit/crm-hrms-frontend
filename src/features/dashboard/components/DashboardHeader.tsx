"use client";

import React from "react";
import { Shield, Briefcase, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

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

  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-primary to-brand-700 p-6 md:p-7 text-primary-foreground shadow-md">
      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2 max-w-xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-primary-foreground/15 px-3 py-0.5 text-xs font-semibold backdrop-blur-xs">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{currentDate}</span>
          </div>

          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight flex items-center gap-2">
            Welcome, {userEmail?.split("@")[0] || "User"}
          </h1>

          <p className="text-xs md:text-sm text-primary-foreground/90 font-normal">
            Real-time executive cockpit connected to NestJS REST API and MongoDB.
          </p>
        </div>

        {/* Role Pill & Refresh Controls */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 bg-primary-foreground/15 backdrop-blur-xs px-3 py-1.5 rounded-xl border border-primary-foreground/20">
            {isSuperAdmin ? (
              <Shield className="h-4 w-4 text-amber-300" />
            ) : (
              <Briefcase className="h-4 w-4 text-emerald-300" />
            )}
            <div className="text-left">
              <p className="text-[10px] text-primary-foreground/70 uppercase tracking-wider font-semibold">
                Active Privileges
              </p>
              <p className="text-xs font-bold text-primary-foreground">
                {roleTitle}{" "}
                {isSuperAdmin
                  ? "(Full System Access)"
                  : roleTitle === "No Role Assigned"
                  ? "(Pending Role)"
                  : isAdmin
                  ? "(Organization Scope)"
                  : "(RBAC Scoped)"}
              </p>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={onRefresh}
            disabled={isLoading}
            className="text-xs font-medium shadow-xs"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 mr-1.5 ${isLoading ? "animate-spin" : ""}`}
            />
            Refresh Data
          </Button>
        </div>
      </div>

      {/* Decorative blurred background aura */}
      <div className="absolute -top-12 -right-12 h-64 w-64 rounded-full bg-white/10 blur-2xl pointer-events-none" />
    </div>
  );
}
