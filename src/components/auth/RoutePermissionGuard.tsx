"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldAlert, ArrowLeft, Loader2, Briefcase } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import {
  isOperationalHrmsRoute,
  useHrmsEligibility,
} from "@/hooks/useHrmsEligibility";
import { getRoutePermissionRule } from "@/lib/permissions/routePermissions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export function RoutePermissionGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, isSuperAdmin, hasAnyPermission, hasCrmAccess, roleTitle } = useAuth();
  const {
    isRestricted,
    restrictionReason,
    employmentStatus,
    onboardingStatus,
    isChecking,
  } = useHrmsEligibility();

  const rule = getRoutePermissionRule(pathname);

  if (rule && !isSuperAdmin && !hasAnyPermission(...rule.anyOf)) {
    return (
      <div className="py-12 flex items-center justify-center">
        <Card className="max-w-lg w-full p-6 border-rose-500/30 bg-rose-500/5 space-y-4 text-center">
          <div className="mx-auto h-12 w-12 rounded-full bg-rose-500/15 text-rose-600 flex items-center justify-center">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-foreground">
              Access Restricted — {rule.label}
            </h2>
            <p className="text-xs text-muted-foreground">
              Your active RBAC role does not grant permission to access <code>{pathname}</code>.
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-3 text-xs space-y-1.5 text-left">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Signed In Account:</span>
              <strong className="font-mono">{user?.email || "—"}</strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Assigned Role:</span>
              <Badge variant="secondary">{roleTitle}</Badge>
            </div>
            <div className="pt-1 border-t border-border/60">
              <span className="text-muted-foreground block mb-1">Required (any one):</span>
              <div className="flex flex-wrap gap-1">
                {rule.anyOf.map((perm) => (
                  <Badge key={perm} variant="outline" className="font-mono text-[10px]">
                    {perm}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
          <Button asChild size="sm" className="gap-1.5">
            <Link href="/">
              <ArrowLeft className="h-3.5 w-3.5" />
              Return to My Dashboard
            </Link>
          </Button>
        </Card>
      </div>
    );
  }

  // Enforce backend HrmsAccessGuard lifecycle UX on operational HRMS routes only (never CRM)
  if (isOperationalHrmsRoute(pathname)) {
    if (isChecking) {
      return (
        <div className="py-16 flex items-center justify-center text-muted-foreground gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Verifying HRMS eligibility…</span>
        </div>
      );
    }

    if (isRestricted) {
      const isOffboarded = restrictionReason === "OFFBOARDED";
      return (
        <div className="py-12 flex items-center justify-center">
          <Card className="max-w-lg w-full p-6 border-amber-500/30 bg-amber-500/5 space-y-4 text-center">
            <div className="mx-auto h-12 w-12 rounded-full bg-amber-500/15 text-amber-600 flex items-center justify-center">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-foreground">
                {isOffboarded
                  ? "HRMS Access Disabled — Offboarded Account"
                  : "HRMS Access Pending Approval"}
              </h2>
              <p className="text-xs text-muted-foreground">
                {isOffboarded
                  ? "Your linked employee profile has been offboarded, so operational HRMS features are no longer available. Any permitted CRM modules remain active."
                  : "Your employee onboarding is currently pending HR approval. Operational HRMS modules unlock once HR verifies your profile."}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3 text-xs space-y-1.5 text-left">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Account:</span>
                <strong className="font-mono">{user?.email || "—"}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Employment Status:</span>
                <Badge variant={isOffboarded ? "destructive" : "warning"}>
                  {employmentStatus || "—"}
                </Badge>
              </div>
              {onboardingStatus && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Onboarding Status:</span>
                  <Badge variant="outline">{onboardingStatus}</Badge>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {!isOffboarded && (
                <Button asChild size="sm" className="gap-1.5">
                  <Link href="/onboarding">
                    Complete My Onboarding
                  </Link>
                </Button>
              )}
              <Button asChild size="sm" variant="outline" className="gap-1.5">
                <Link href="/">
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Return to Dashboard
                </Link>
              </Button>
              {hasCrmAccess && (
                <Button asChild size="sm" variant="secondary" className="gap-1.5">
                  <Link href="/crm/leads">
                    <Briefcase className="h-3.5 w-3.5" />
                    Open CRM Workspace
                  </Link>
                </Button>
              )}
            </div>
          </Card>
        </div>
      );
    }
  }

  return <>{children}</>;
}
