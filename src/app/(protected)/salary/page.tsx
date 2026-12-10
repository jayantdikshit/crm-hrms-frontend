"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, ShieldAlert } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import {
  useHrmsEligibility,
  useMyProfileEligibility,
} from "@/hooks/useHrmsEligibility";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MySalarySection } from "@/features/hr/salary/components/MySalarySection";

export default function MySalaryPage() {
  const { isAuthenticated, hasHrmsAccess } = useAuth();
  const { canViewMyProfile, isCheckingProfile, linkedProfile } =
    useMyProfileEligibility();
  const { restrictionReason } = useHrmsEligibility();

  if (isCheckingProfile) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>Loading salary workspace...</span>
      </div>
    );
  }

  if (!isAuthenticated || !hasHrmsAccess || !canViewMyProfile || !linkedProfile) {
    return (
      <div className="py-12 flex items-center justify-center">
        <Card className="max-w-lg w-full p-6 border-border text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-foreground">
              {!hasHrmsAccess
                ? "HRMS Salary Access Required"
                : "Employee Profile Required"}
            </h1>
            <p className="text-xs text-muted-foreground">
              {!hasHrmsAccess
                ? "HRMS module access is not enabled for your account, so personal salary details are unavailable."
                : "Your account is not linked to an employee profile, so no personal salary assignment is available."}
            </p>
          </div>
          <Button asChild size="sm" variant="outline" className="gap-1.5">
            <Link href="/">
              <ArrowLeft className="h-3.5 w-3.5" />
              Return to Dashboard
            </Link>
          </Button>
        </Card>
      </div>
    );
  }

  if (restrictionReason === "PENDING_APPROVAL") {
    return (
      <div className="py-12 flex items-center justify-center">
        <Card className="max-w-lg w-full p-6 border-amber-500/30 bg-amber-500/5 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-full bg-amber-500/15 text-amber-600 flex items-center justify-center">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-foreground">
              Salary Details Unavailable Pending Approval
            </h1>
            <p className="text-xs text-muted-foreground">
              Salary assignments are configured only after HR approves your
              employee onboarding.
            </p>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link href="/">Return to Dashboard</Link>
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <MySalarySection isSeparated={restrictionReason === "OFFBOARDED"} />
  );
}
