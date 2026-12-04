import { PhoneCall } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { hasEmergencyContact } from "../services/employeeProfileService";
import type { OwnEmployeeProfile } from "../types/employeeProfile.types";
import { ProfileField } from "./ProfileField";

export interface EmergencyContactCardProps {
  profile: OwnEmployeeProfile;
}

export function EmergencyContactCard({ profile }: EmergencyContactCardProps) {
  const hasContact = hasEmergencyContact(profile);
  const contact = profile.emergencyContact;

  return (
    <Card className="border-border">
      <CardHeader className="pb-4">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <PhoneCall className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
          <span>Emergency Contact</span>
        </CardTitle>
        <CardDescription className="text-xs">
          Designated point of contact in case of emergencies.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {hasContact && contact ? (
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <ProfileField label="Contact Name" value={contact.name} />
            <ProfileField label="Relationship" value={contact.relationship} />
            <ProfileField label="Phone Number" value={contact.phoneNumber} />
          </dl>
        ) : (
          <div className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">
              No emergency contact on file
            </p>
            <p className="mt-1">
              {profile.employmentStatus === "pending_approval"
                ? "Add an emergency contact in My Onboarding so HR has a primary point of contact."
                : "Contact your HR administrator if you would like to add or update your emergency contact."}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
