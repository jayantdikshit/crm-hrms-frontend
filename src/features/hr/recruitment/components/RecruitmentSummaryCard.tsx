"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Clock,
  PhoneCall,
  RefreshCw,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { getErrorMessage, getErrorStatus } from "@/lib/error/apiError";
import { getRecruitmentDashboardReport } from "../recruitmentService";

export function RecruitmentSummaryCard() {
  const { user, isAuthenticated, isSuperAdmin, hasAnyPermission } = useAuth();
  const canView =
    isSuperAdmin ||
    hasAnyPermission(
      "recruitment.reports.view",
      "recruitment.tasks.view",
      "recruitment.candidates.view",
    );

  const { data, isError, error, isFetching, refetch } = useQuery({
    queryKey: ["recruitment", "dashboard-summary", user?.id],
    queryFn: getRecruitmentDashboardReport,
    enabled: Boolean(isAuthenticated && canView),
    staleTime: 30000,
    retry: (failureCount, err) => {
      const status = getErrorStatus(err);
      if (status === 401 || status === 403 || status === 404) return false;
      return failureCount < 1;
    },
  });

  if (!canView) return null;

  const ov = data?.overview;

  return (
    <Card className="p-4 border-primary/20 bg-gradient-to-r from-primary/5 via-background to-background">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-primary/10 text-primary shrink-0">
            <Briefcase className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-foreground">
                Recruitment Management System
              </h3>
              <Badge variant="outline" className="text-[10px]">
                Live Pipeline
              </Badge>
              {ov && ov.overdueManagerResponses > 0 && (
                <Badge variant="destructive" className="text-[10px]">
                  {ov.overdueManagerResponses} Overdue Internal Requests
                </Badge>
              )}
            </div>
            {isError ? (
              <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-destructive">
                <span className="inline-flex items-center gap-1">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  {getErrorMessage(error, "Unable to load recruitment summary.")}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void refetch()}
                  disabled={isFetching}
                  className="h-6 px-2 text-[11px] gap-1"
                >
                  <RefreshCw className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`} />
                  Retry
                </Button>
              </div>
            ) : ov ? (
              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" />
                  {ov.totalUniqueCandidates} Candidates ({ov.totalApplications} Apps)
                </span>
                <span className="flex items-center gap-1">
                  <PhoneCall className="h-3.5 w-3.5" />
                  {ov.successfulCallSubmissions} Calls Logged
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {ov.pendingInternalRequests} Manager Requests •{" "}
                  {ov.managerFollowupAssignmentsOpen} Exec Follow-ups Open
                </span>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Manage recruitment tasks, candidate applications, manual call outcomes,
                interviews, and internal Manager-Executive follow-ups.
              </p>
            )}
          </div>
        </div>
        <Button asChild size="sm" className="gap-1.5 shrink-0">
          <Link href="/hr/recruitment">
            Open Recruitment Workspace
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>
    </Card>
  );
}
