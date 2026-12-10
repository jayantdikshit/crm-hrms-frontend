"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  RefreshCw,
  UserX,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useMyEmployeeProfile } from "@/features/employee-profile/hooks/useMyEmployeeProfile";
import { mapMyEmployeeProfileError } from "@/features/employee-profile/services/employeeProfileService";
import { ProfileHeader } from "@/features/employee-profile/components/ProfileHeader";
import { PersonalInformationCard } from "@/features/employee-profile/components/PersonalInformationCard";
import { EmploymentInformationCard } from "@/features/employee-profile/components/EmploymentInformationCard";
import { OrganizationInformationCard } from "@/features/employee-profile/components/OrganizationInformationCard";
import { EmergencyContactCard } from "@/features/employee-profile/components/EmergencyContactCard";
import { MyBankDetailsCard } from "@/features/employee-profile/components/MyBankDetailsCard";
import { MyDocumentsSection } from "@/features/employee-profile/components/MyDocumentsSection";
import { ProfileSkeleton } from "@/features/employee-profile/components/ProfileSkeleton";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function MyProfilePage() {
  const { user, hasCrmAccess } = useAuth();
  const {
    data: profile,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useMyEmployeeProfile();

  const mappedError = isError ? mapMyEmployeeProfileError(error) : null;

  return (
    <div className="space-y-6 pb-10">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          My Profile
        </h1>
        <p className="text-sm text-muted-foreground">
          View your official employment details, organization placement, and
          personal contact information.
        </p>
      </header>

      {isLoading && profile === undefined ? (
        <ProfileSkeleton />
      ) : mappedError ? (
        <Card
          role="alert"
          aria-live="assertive"
          className="max-w-xl border-destructive/30 bg-destructive/5"
        >
          <CardHeader>
            <CardTitle className="text-base font-semibold text-destructive flex items-center gap-2">
              <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{mappedError.title}</span>
            </CardTitle>
            <CardDescription className="text-foreground/80">
              {mappedError.message}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2">
            {mappedError.canRetry && (
              <Button
                type="button"
                size="sm"
                onClick={() => void refetch()}
                disabled={isFetching}
                className="gap-1.5"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                Try Again
              </Button>
            )}
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link href="/">
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Return to Dashboard
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : !profile ? (
        <Card className="max-w-xl border-border">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <UserX
                className="h-5 w-5 text-muted-foreground shrink-0"
                aria-hidden="true"
              />
              <span>No Linked Employee Profile</span>
            </CardTitle>
            <CardDescription>
              {user?.email
                ? `Your account (${user.email}) does not have an employee record linked yet.`
                : "Your user account does not have an employee record linked yet."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs text-muted-foreground leading-relaxed">
              This is expected for standalone administrative or CRM-only
              accounts. If you are an employee and expected to see your HR
              profile here, please contact your HR administrator.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild size="sm" variant="outline" className="gap-1.5">
                <Link href="/">
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Return to Dashboard
                </Link>
              </Button>
              {hasCrmAccess && (
                <Button asChild size="sm" className="gap-1.5">
                  <Link href="/crm/leads">
                    <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                    Open CRM Workspace
                  </Link>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          <ProfileHeader
            profile={profile}
            isRefreshing={isFetching}
            onRefresh={() => void refetch()}
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            <PersonalInformationCard profile={profile} />
            <EmploymentInformationCard profile={profile} />
            <OrganizationInformationCard profile={profile} />
            <EmergencyContactCard profile={profile} />
          </div>

          <MyBankDetailsCard profile={profile} />

          <MyDocumentsSection enabled={Boolean(profile)} />
        </div>
      )}
    </div>
  );
}
