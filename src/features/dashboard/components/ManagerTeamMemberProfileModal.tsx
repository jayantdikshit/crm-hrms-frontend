"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Clock, Loader2, RefreshCw, ShieldCheck, UserCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { getErrorMessage, getErrorStatus } from "@/lib/error/apiError";
import {
  getManagerTeamMemberProfile,
  managerDashboardKeys,
} from "../dashboardService";
import {
  formatManagerEmploymentStatusLabel,
  formatManagerEmploymentTypeLabel,
  formatManagerJoiningDate,
  getManagerEmploymentStatusVariant,
} from "../managerDashboardUtils";
import type { ManagerTeamMemberItem } from "../types";

export interface ManagerTeamMemberProfileModalProps {
  userId: string | null | undefined;
  employee: ManagerTeamMemberItem | null;
  isOpen: boolean;
  onClose: () => void;
}

function ProfileDetailField({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="space-y-1 rounded-md border border-border/60 bg-muted/20 p-2.5">
      <div className="text-[11px] font-medium text-muted-foreground">{label}</div>
      <div className="text-xs font-medium text-foreground break-words">
        {value}
      </div>
    </div>
  );
}

export function ManagerTeamMemberProfileModal({
  userId,
  employee,
  isOpen,
  onClose,
}: ManagerTeamMemberProfileModalProps) {
  const employeeId = employee?.employeeId ?? null;

  const {
    data: profile,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: managerDashboardKeys.teamMember(userId, employeeId),
    queryFn: ({ signal }) => getManagerTeamMemberProfile(employeeId!, { signal }),
    enabled: Boolean(isOpen && employeeId),
    staleTime: 30_000,
    retry: (failureCount, err) => {
      const status = getErrorStatus(err);
      if (status === 403 || status === 404) return false;
      return failureCount < 1;
    },
  });

  const errorStatus = isError ? getErrorStatus(error) : null;
  const isNotFound = errorStatus === 404;

  const displayName =
    profile?.fullName ||
    employee?.fullName ||
    "Direct Report Profile";

  const shiftLabel = profile?.shift
    ? `${profile.shift.name} (${profile.shift.code}) · ${profile.shift.startTime} – ${profile.shift.endTime}${profile.shift.isOvernight ? " (Overnight)" : ""}${profile.shift.isDefaultFallback ? " (Org Default)" : ""}`
    : "Not configured";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={displayName}
      description={
        employee?.employeeCode
          ? `Direct-report operational profile · ${employee.employeeCode}`
          : "Direct-report operational profile"
      }
      className="max-w-xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div
        className="px-6 py-4 space-y-4 overflow-y-auto max-h-[70vh]"
        data-testid="manager-team-profile-modal-body"
      >
        {isLoading ? (
          <div
            className="space-y-3"
            role="status"
            aria-label="Loading team member profile"
            data-testid="manager-team-profile-loading"
          >
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
              <span>Loading direct report details...</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-14 rounded-md bg-muted animate-pulse"
                />
              ))}
            </div>
          </div>
        ) : isError ? (
          <div
            role="alert"
            data-testid="manager-team-profile-error"
            className="rounded-md border border-destructive/30 bg-destructive/5 p-3 space-y-2 text-xs text-destructive"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  {isNotFound
                    ? "Team member unavailable"
                    : "Unable to load profile"}
                </p>
                <p className="mt-0.5 text-destructive/90">
                  {isNotFound
                    ? "This employee was not found in your direct reports or may have been reassigned."
                    : getErrorMessage(error)}
                </p>
              </div>
            </div>
            {!isNotFound && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void refetch()}
                disabled={isFetching}
                className="h-7 px-2.5 text-xs"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 mr-1 ${isFetching ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                Retry
              </Button>
            )}
          </div>
        ) : profile ? (
          <div className="space-y-4" data-testid="manager-team-profile-content">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card p-3">
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {profile.fullName}
                </p>
                <p className="text-xs font-mono text-muted-foreground">
                  {profile.employeeCode} · {profile.workEmail}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  variant={getManagerEmploymentStatusVariant(
                    profile.employmentStatus,
                  )}
                  className="text-[11px]"
                >
                  {formatManagerEmploymentStatusLabel(profile.employmentStatus)}
                </Badge>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ProfileDetailField
                label="Employee Code"
                value={<span className="font-mono">{profile.employeeCode}</span>}
              />
              <ProfileDetailField label="Work Email" value={profile.workEmail} />
              <ProfileDetailField
                label="Department"
                value={profile.department?.name ?? "—"}
              />
              <ProfileDetailField
                label="Designation"
                value={profile.designation?.name ?? "—"}
              />
              <ProfileDetailField
                label="Branch"
                value={profile.branch?.name ?? "—"}
              />
              <ProfileDetailField
                label="Team"
                value={profile.team?.name ?? "—"}
              />
              <ProfileDetailField
                label="Employment Type"
                value={formatManagerEmploymentTypeLabel(profile.employmentType)}
              />
              <ProfileDetailField
                label="Joining Date"
                value={formatManagerJoiningDate(profile.dateOfJoining)}
              />
              <ProfileDetailField
                label="Remote Attendance"
                value={
                  <span className="inline-flex items-center gap-1.5">
                    {profile.isRemoteAllowed ? (
                      <>
                        <ShieldCheck
                          className="h-3.5 w-3.5 text-emerald-600"
                          aria-hidden="true"
                        />
                        <span>Remote / WFH Allowed</span>
                      </>
                    ) : (
                      <>
                        <UserCheck
                          className="h-3.5 w-3.5 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span>Standard Office Policy</span>
                      </>
                    )}
                  </span>
                }
              />
              <ProfileDetailField
                label="Assigned Shift"
                value={
                  <span className="inline-flex items-center gap-1.5">
                    <Clock
                      className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                      aria-hidden="true"
                    />
                    <span>{shiftLabel}</span>
                  </span>
                }
              />
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex justify-end px-6 py-3 border-t border-border bg-muted/20">
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
