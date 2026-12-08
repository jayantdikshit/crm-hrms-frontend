import { Briefcase } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  formatEmploymentStatusLabel,
  formatEmploymentTypeLabel,
  formatOnboardingStatusLabel,
  formatProfileDate,
  getEmploymentStatusVariant,
} from "../services/employeeProfileService";
import type { OwnEmployeeProfile } from "../types/employeeProfile.types";
import { ProfileField } from "./ProfileField";

export interface EmploymentInformationCardProps {
  profile: OwnEmployeeProfile;
}

export function EmploymentInformationCard({
  profile,
}: EmploymentInformationCardProps) {
  const statusLabel = formatEmploymentStatusLabel(profile.employmentStatus);
  const statusVariant = getEmploymentStatusVariant(profile.employmentStatus);

  return (
    <Card className="border-border">
      <CardHeader className="pb-4">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Briefcase className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
          <span>Employment Information</span>
        </CardTitle>
        <CardDescription className="text-xs">
          Official employee code, work email, joining date, employment type, and status.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <ProfileField
            label="Employee Code"
            value={profile.employeeCode}
            valueClassName="font-mono"
          />
          <ProfileField
            label="Work Email"
            value={profile.workEmail}
            valueClassName="break-all"
          />
          <ProfileField
            label="Date of Joining"
            value={formatProfileDate(profile.dateOfJoining)}
          />
          <ProfileField
            label="Employment Type"
            value={formatEmploymentTypeLabel(profile.employmentType)}
          />
          <ProfileField
            label="Employment Status"
            value={
              <Badge variant={statusVariant} className="text-xs">
                {statusLabel}
              </Badge>
            }
          />
          <ProfileField
            label="Remote Attendance"
            value={
              <Badge
                variant={profile.isRemoteAllowed ? "success" : "secondary"}
                className="text-xs"
              >
                {profile.isRemoteAllowed ? "Allowed" : "Office Only"}
              </Badge>
            }
          />
          {profile.onboardingStatus && (
            <ProfileField
              label="Onboarding Status"
              value={formatOnboardingStatusLabel(profile.onboardingStatus)}
            />
          )}
        </dl>
      </CardContent>
    </Card>
  );
}
