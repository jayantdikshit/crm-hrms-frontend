import Link from "next/link";
import { Info, User } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  formatGenderLabel,
  formatProfileDate,
} from "../services/employeeProfileService";
import type { OwnEmployeeProfile } from "../types/employeeProfile.types";
import { ProfileField } from "./ProfileField";

export interface PersonalInformationCardProps {
  profile: OwnEmployeeProfile;
}

export function PersonalInformationCard({
  profile,
}: PersonalInformationCardProps) {
  const fullName = `${profile.firstName} ${profile.lastName}`.trim();

  return (
    <Card className="border-border flex flex-col">
      <CardHeader className="pb-4">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <User className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
          <span>Personal Information</span>
        </CardTitle>
        <CardDescription className="text-xs">
          Personal contact and demographic details on file.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col justify-between gap-5">
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <ProfileField label="Full Name" value={fullName} />
          <ProfileField
            label="Date of Birth"
            value={formatProfileDate(profile.dateOfBirth)}
            valueClassName={
              !profile.dateOfBirth
                ? "text-muted-foreground italic font-normal"
                : undefined
            }
          />
          <ProfileField
            label="Gender"
            value={formatGenderLabel(profile.gender)}
            valueClassName={
              !profile.gender
                ? "text-muted-foreground italic font-normal"
                : undefined
            }
          />
          <ProfileField label="Phone Number" value={profile.phoneNumber} />
          <ProfileField
            label="Residential Address"
            value={profile.address}
            className="sm:col-span-2"
            valueClassName={
              profile.address
                ? "whitespace-pre-line break-words leading-relaxed"
                : undefined
            }
          />
        </dl>

        <div className="border-t border-border/50 pt-3 text-[11px] text-muted-foreground/80 flex items-start gap-1.5 leading-relaxed">
          <Info
            className="h-3.5 w-3.5 shrink-0 mt-0.5 text-muted-foreground/70"
            aria-hidden="true"
          />
          <p>
            {profile.employmentStatus === "pending_approval" ? (
              <>
                Need to update your personal details?{" "}
                <Link
                  href="/onboarding"
                  className="font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                >
                  Update them in My Onboarding
                </Link>
                .
              </>
            ) : (
              "To update your personal details, please contact your HR administrator to request a correction."
            )}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
