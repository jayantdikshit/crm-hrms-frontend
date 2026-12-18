"use client";

import React from "react";
import {
  Briefcase,
  Users,
  Building,
  UserPlus,
  PlusCircle,
  Kanban,
  FileCheck2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";

interface AdminOperationsPanelProps {
  totalEmployees: number;
  totalLeads: number;
  openDeals: number;
  totalDepartments?: number;
  totalBranches?: number;
  hasReportsAccess?: boolean;
  includeHrmsMetrics?: boolean;
}

export function AdminOperationsPanel({
  totalEmployees,
  totalLeads,
  openDeals,
  totalDepartments,
  totalBranches,
  hasReportsAccess = false,
  includeHrmsMetrics = true,
}: AdminOperationsPanelProps) {
  const { hasPermission, isHrAdmin, isSuperAdmin } = useAuth();
  const canAccessHrAdminData = Boolean(isSuperAdmin || isHrAdmin);

  const canViewLeads = hasPermission("leads.view");
  const canViewDeals = hasPermission("deals.view");
  const canViewEmployees =
    includeHrmsMetrics && canAccessHrAdminData && hasPermission("employees.view");
  const canCreateEmployees =
    includeHrmsMetrics && canAccessHrAdminData && hasPermission("employees.create");
  const canTransferEmployees = hasPermission("employees.transfer");
  const canViewDepartments =
    includeHrmsMetrics && hasPermission("departments.view");
  const canViewBranches =
    includeHrmsMetrics && hasPermission("branches.view");

  return (
    <Card className="border-emerald-500/20 bg-gradient-to-br from-emerald-500/5 via-transparent to-teal-500/5 shadow-xs">
      <CardHeader className="pb-3 border-b border-border/40">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <Briefcase className="h-4 w-4" />
              </div>
              <CardTitle className="text-base font-bold">
                Business Operations & Team Velocity
              </CardTitle>
              <Badge variant="success" className="text-[10px] font-semibold">
                RBAC Scoped Workspace
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {includeHrmsMetrics
                ? "Role-scoped operational overview across sales pipelines, accounts, and active organizational resources."
                : "Role-scoped CRM overview across leads, deals, and active commercial pipelines."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canViewLeads && (
              <Button asChild size="sm" variant="outline" className="text-xs h-8">
                <Link href="/crm/leads">
                  <PlusCircle className="h-3.5 w-3.5 mr-1 text-primary" />
                  Leads Workspace
                </Link>
              </Button>
            )}
            {canViewDeals && (
              <Button asChild size="sm" variant="outline" className="text-xs h-8">
                <Link href="/crm/deals">
                  <Kanban className="h-3.5 w-3.5 mr-1 text-amber-500" />
                  Deals Pipeline
                </Link>
              </Button>
            )}
            {canCreateEmployees ? (
              <Button asChild size="sm" className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs">
                <Link href="/hr/employees">
                  <UserPlus className="h-3.5 w-3.5 mr-1" />
                  Onboard Staff
                </Link>
              </Button>
            ) : (
              canTransferEmployees && (
                <Button asChild size="sm" variant="outline" className="text-xs h-8">
                  <Link href="/crm/deals">
                    <Users className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                    Sales Transfers
                  </Link>
                </Button>
              )
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-4">
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            includeHrmsMetrics ? "lg:grid-cols-4" : ""
          } gap-3`}
        >
          {canViewEmployees && (
            <div className="p-3.5 rounded-lg border border-border/60 bg-card/60 space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                <Users className="h-3 w-3 text-emerald-500" /> Active Staff Headcount
              </span>
              <div className="flex items-baseline justify-between">
                <span className="text-xl font-extrabold text-foreground tracking-tight">
                  {totalEmployees}
                </span>
                <span className="text-[11px] text-emerald-600 font-medium">
                  {canViewDepartments && typeof totalDepartments === "number"
                    ? `${totalDepartments} ${totalDepartments === 1 ? "Department" : "Departments"}`
                    : "Workforce Active"}
                </span>
              </div>
            </div>
          )}

          {(canViewLeads || hasReportsAccess) && (
            <div className="p-3.5 rounded-lg border border-border/60 bg-card/60 space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                <PlusCircle className="h-3 w-3 text-blue-500" /> Commercial Leads
              </span>
              <div className="flex items-baseline justify-between">
                <span className="text-xl font-extrabold text-foreground tracking-tight">
                  {totalLeads}
                </span>
                <span className="text-[11px] text-blue-600 font-medium">
                  Pipeline Active
                </span>
              </div>
            </div>
          )}

          {(canViewDeals || hasReportsAccess) && (
            <div className="p-3.5 rounded-lg border border-border/60 bg-card/60 space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                <Kanban className="h-3 w-3 text-amber-500" /> Active Deals
              </span>
              <div className="flex items-baseline justify-between">
                <span className="text-xl font-extrabold text-foreground tracking-tight">
                  {openDeals}
                </span>
                <span className="text-[11px] text-amber-600 font-medium">
                  In Negotiation
                </span>
              </div>
            </div>
          )}

          {canViewBranches && (
            <div className="p-3.5 rounded-lg border border-border/60 bg-card/60 space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                <Building className="h-3 w-3 text-purple-500" /> Operating Branches
              </span>
              <div className="flex items-baseline justify-between">
                <span className="text-xl font-extrabold text-foreground tracking-tight">
                  {typeof totalBranches === "number" ? totalBranches : 0}
                </span>
                <span className="text-[11px] text-muted-foreground font-medium flex items-center gap-0.5">
                  <FileCheck2 className="h-3 w-3 text-emerald-500 inline" /> Operational
                </span>
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
