"use client";

import Link from "next/link";
import { ArrowUpRight, Briefcase, Building2, MapPin, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  formatEmploymentStatusLabel,
  getEmployeeInitials,
  getEmploymentStatusVariant,
  resolveRelatedEntityName,
} from "../services/employeeProfileService";
import type { OwnEmployeeProfile } from "../types/employeeProfile.types";

export interface ProfileHeaderProps {
  profile: OwnEmployeeProfile;
  isRefreshing?: boolean;
  onRefresh?: () => void;
}

export function ProfileHeader({
  profile,
  isRefreshing = false,
  onRefresh,
}: ProfileHeaderProps) {
  const fullName = `${profile.firstName} ${profile.lastName}`.trim();
  const initials = getEmployeeInitials(profile.firstName, profile.lastName);
  const designationName = resolveRelatedEntityName(
    profile.designation,
    profile.designationName,
    "Designation Not Assigned",
  );
  const departmentName = resolveRelatedEntityName(
    profile.department,
    profile.departmentName,
    "Department Not Assigned",
  );
  const branchName = resolveRelatedEntityName(
    profile.branch,
    profile.branchName,
    "",
  );
  const statusLabel = formatEmploymentStatusLabel(profile.employmentStatus);
  const statusVariant = getEmploymentStatusVariant(profile.employmentStatus);

  return (
    <Card className="border-border">
      <CardContent className="p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <div
              aria-hidden="true"
              className="h-16 w-16 rounded-full bg-primary/10 text-primary border border-primary/20 flex items-center justify-center text-xl font-bold shrink-0"
            >
              {initials}
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold text-foreground truncate">
                  {fullName || "Employee"}
                </h2>
                <Badge variant="outline" className="font-mono text-xs">
                  {profile.employeeCode}
                </Badge>
                <Badge variant={statusVariant} aria-label={`Employment status: ${statusLabel}`}>
                  {statusLabel}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Briefcase className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{designationName}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{departmentName}</span>
                </span>
                {branchName && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{branchName}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {profile.employmentStatus === "pending_approval" && (
              <Button asChild size="sm" className="gap-1.5 text-xs">
                <Link href="/onboarding">
                  {profile.onboardingStatus === "completed"
                    ? "View Onboarding Status"
                    : "Complete Onboarding"}
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            )}
            {onRefresh && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isRefreshing}
                onClick={onRefresh}
                className="gap-1.5 text-xs"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                Refresh
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
