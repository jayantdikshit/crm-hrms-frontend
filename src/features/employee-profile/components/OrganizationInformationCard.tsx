import { Building2 } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { resolveRelatedEntityName } from "../services/employeeProfileService";
import type { OwnEmployeeProfile } from "../types/employeeProfile.types";
import { ProfileField } from "./ProfileField";

export interface OrganizationInformationCardProps {
  profile: OwnEmployeeProfile;
}

export function OrganizationInformationCard({
  profile,
}: OrganizationInformationCardProps) {
  const department = profile.department?.name || profile.departmentName;
  const designation = profile.designation?.name || profile.designationName;
  const branch = profile.branch?.name || profile.branchName;
  const manager =
    profile.reportingManager?.name || profile.reportingManagerName;

  return (
    <Card className="border-border">
      <CardHeader className="pb-4">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Building2 className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
          <span>Organization Placement</span>
        </CardTitle>
        <CardDescription className="text-xs">
          Department, role, work location, and reporting hierarchy.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <ProfileField
            label="Department"
            value={resolveRelatedEntityName(
              profile.department,
              profile.departmentName,
              "",
            )}
            fallback="Not assigned"
            valueClassName={
              !department
                ? "text-muted-foreground italic font-normal"
                : undefined
            }
          />
          <ProfileField
            label="Designation"
            value={resolveRelatedEntityName(
              profile.designation,
              profile.designationName,
              "",
            )}
            fallback="Not assigned"
            valueClassName={
              !designation
                ? "text-muted-foreground italic font-normal"
                : undefined
            }
          />
          <ProfileField
            label="Branch / Work Location"
            value={resolveRelatedEntityName(
              profile.branch,
              profile.branchName,
              "",
            )}
            fallback="Not assigned"
            valueClassName={
              !branch ? "text-muted-foreground italic font-normal" : undefined
            }
          />
          <ProfileField
            label="Reporting Manager"
            value={resolveRelatedEntityName(
              profile.reportingManager,
              profile.reportingManagerName,
              "",
            )}
            fallback="No reporting manager assigned"
            valueClassName={
              !manager ? "text-muted-foreground italic font-normal" : undefined
            }
          />
        </dl>
      </CardContent>
    </Card>
  );
}
