"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ShieldAlert, ArrowLeft, Loader2, Briefcase, RefreshCw } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  isOperationalHrmsRoute,
  useHrmsEligibility,
} from "@/hooks/useHrmsEligibility";
import { useWorkspace } from "@/hooks/useWorkspace";
import {
  isPendingWorkspaceNavigationActive,
  PENDING_WORKSPACE_NAV_TTL_MS,
  resolveDeepLinkTargetWorkspace,
} from "@/lib/workspace/workspaceState";
import {
  evaluateRoutePermissionRule,
  getRoutePermissionRule,
} from "@/lib/permissions/routePermissions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const HR_ONLY_DEEP_LINK_PREFIXES = [
  "/hr/recruitment",
  "/hr/employees",
  "/hr/onboarding",
  "/hr/documents",
  "/hr/attendance",
  "/hr/schedules",
  "/hr/holidays",
  "/hr/expenses",
  "/hr/payroll",
  "/hr/departments",
  "/hr/designations",
  "/hr/branches",
  "/hr/teams",
] as const;

const ESS_ONLY_DEEP_LINK_PREFIXES = [
  "/attendance",
  "/leaves",
  "/profile",
  "/salary",
  "/onboarding",
  "/expenses",
  "/payslips",
] as const;

function matchesPrefix(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function WorkspaceSyncLoader() {
  return (
    <div className="py-16 flex items-center justify-center text-muted-foreground gap-2 text-sm">
      <Loader2 className="h-4 w-4 animate-spin text-primary" />
      <span>Synchronizing workspace…</span>
    </div>
  );
}

export function RoutePermissionGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    permissions,
    isSuperAdmin,
    isHrAdmin,
    hasAnyPermission,
    hasCrmAccess,
    hasHrmsAccess,
    roleTitle,
  } = useAuth();
  const {
    isRestricted,
    isVerificationError,
    restrictionReason,
    employmentStatus,
    onboardingStatus,
    isChecking,
    error: eligibilityError,
    retryEligibility,
  } = useHrmsEligibility();
  const {
    effectiveWorkspace,
    canAccessHrWorkspace,
    canAccessManagerWorkspace,
    canAccessEssWorkspace,
    canAccessCrmWorkspace,
    canSwitchWorkspace,
    isResolvingWorkspace,
    pendingWorkspaceNavigation,
    switchWorkspace,
    clearWorkspaceNavigation,
  } = useWorkspace();

  const isHrHolidaysRoute = matchesPrefix(pathname, ["/hr/holidays"]);
  const isHrAttendanceRoute = matchesPrefix(pathname, ["/hr/attendance"]);
  const isHrLeavesRoute = matchesPrefix(pathname, ["/hr/leaves"]);

  const holidaysRule = getRoutePermissionRule("/hr/holidays");
  const attendanceRule = getRoutePermissionRule("/hr/attendance");

  const canAccessHrHolidays = evaluateRoutePermissionRule({
    rule: holidaysRule,
    isSuperAdmin,
    hasHrmsAccess,
    canAccessHrWorkspace,
    hasHrAdminAccess: isHrAdmin,
    permissions,
  }).allowed;

  const canAccessHrAttendance = evaluateRoutePermissionRule({
    rule: attendanceRule,
    isSuperAdmin,
    hasHrmsAccess,
    canAccessHrWorkspace,
    hasHrAdminAccess: isHrAdmin,
    permissions,
  }).allowed;

  const canAccessHrLeaves = Boolean(
    isSuperAdmin ||
      (hasHrmsAccess &&
        hasAnyPermission(
          "leave_requests.view_pending_approvals",
          "leave_requests.approve",
          "leave_requests.reject",
          "leave_requests.view_team",
          "leave_requests.view",
          "leave_requests.edit",
          "leave_balances.view_team",
          "leave_balances.view_team_transactions",
          "leave_balances.allocate",
          "leave_balances.adjust",
          "leave_balances.carry_forward",
          "leave_calendar.view_team",
          "leave_calendar.view_organization",
          "leave_types.view",
          "leave_types.create",
          "leave_types.edit",
          "leave_types.delete",
          "leaves.view",
          "leaves.approve",
          "leaves.edit",
          "comp_off.review",
          "comp_off.view_team",
          "comp_off.view",
          "comp_off.config.view",
          "comp_off.config.edit",
        )),
  );

  // Seamless deep-link redirect when non-HR employees hit legacy /hr/attendance or /hr/leaves bookmarks
  const shouldRedirectToEssAttendance =
    !isResolvingWorkspace &&
    hasHrmsAccess &&
    isHrAttendanceRoute &&
    !canAccessHrAttendance &&
    hasAnyPermission("attendance.create", "attendance.view");

  const shouldRedirectToEssLeaves =
    !isResolvingWorkspace &&
    hasHrmsAccess &&
    isHrLeavesRoute &&
    !canAccessHrLeaves &&
    hasAnyPermission(
      "leave_requests.apply",
      "leave_requests.view_own",
      "leave_requests.cancel_own",
      "leave_balances.view_own",
      "leave_balances.view_own_transactions",
      "leave_calendar.view_own",
      "comp_off.claim",
      "comp_off.view_own",
    );

  React.useEffect(() => {
    if (shouldRedirectToEssAttendance) {
      router.replace("/attendance");
    } else if (shouldRedirectToEssLeaves) {
      router.replace("/leaves");
    }
  }, [shouldRedirectToEssAttendance, shouldRedirectToEssLeaves, router]);

  const isAwaitingWorkspaceNavigation = isPendingWorkspaceNavigationActive(
    pendingWorkspaceNavigation,
    pathname,
    effectiveWorkspace,
  );

  // Clear pending WorkspaceSwitcher transitions once the route commits, on popstate,
  // or after the safety TTL so abandoned/failed navigations cannot stall rendering.
  React.useEffect(() => {
    if (!pendingWorkspaceNavigation) {
      return;
    }
    if (
      pathname !== pendingWorkspaceNavigation.sourcePathname ||
      pendingWorkspaceNavigation.targetWorkspace !== effectiveWorkspace
    ) {
      clearWorkspaceNavigation();
      return;
    }

    const handlePopState = () => {
      clearWorkspaceNavigation();
    };
    window.addEventListener("popstate", handlePopState);

    const remainingMs = Math.max(
      0,
      pendingWorkspaceNavigation.startedAt +
        PENDING_WORKSPACE_NAV_TTL_MS -
        Date.now(),
    );
    const timeoutId = window.setTimeout(() => {
      clearWorkspaceNavigation();
    }, remainingMs);

    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.clearTimeout(timeoutId);
    };
  }, [
    pendingWorkspaceNavigation,
    pathname,
    effectiveWorkspace,
    clearWorkspaceNavigation,
  ]);

  // Keep active workspace synchronized when a dual-role user opens a workspace-specific deep link directly.
  const pendingWorkspaceTarget = resolveDeepLinkTargetWorkspace({
    pathname,
    isResolvingWorkspace,
    canSwitchWorkspace,
    effectiveWorkspace,
    canAccessHrWorkspace,
    canAccessManagerWorkspace,
    canAccessEssWorkspace,
    canAccessCrmWorkspace,
    hrOnlyPrefixes: HR_ONLY_DEEP_LINK_PREFIXES,
    essOnlyPrefixes: ESS_ONLY_DEEP_LINK_PREFIXES,
    pendingWorkspaceNavigation,
  });

  React.useEffect(() => {
    if (pendingWorkspaceTarget) {
      switchWorkspace(pendingWorkspaceTarget);
    }
  }, [pendingWorkspaceTarget, switchWorkspace]);

  if (shouldRedirectToEssAttendance || shouldRedirectToEssLeaves) {
    return (
      <div className="py-16 flex items-center justify-center text-muted-foreground gap-2 text-sm">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>Redirecting to My ESS…</span>
      </div>
    );
  }

  if (!isResolvingWorkspace && isHrHolidaysRoute && !canAccessHrHolidays) {
    return (
      <div className="py-12 flex items-center justify-center">
        <Card className="max-w-lg w-full p-6 border-rose-500/30 bg-rose-500/5 space-y-4 text-center">
          <div className="mx-auto h-12 w-12 rounded-full bg-rose-500/15 text-rose-600 flex items-center justify-center">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-foreground">
              HR Management Access Required
            </h2>
            <p className="text-xs text-muted-foreground">
              Holiday declaration and administration belong exclusively to the HR Management workspace.
            </p>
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

  if (
    !isResolvingWorkspace &&
    matchesPrefix(pathname, ["/crm"]) &&
    !isSuperAdmin &&
    (!hasCrmAccess || !canAccessCrmWorkspace)
  ) {
    return (
      <div className="py-12 flex items-center justify-center">
        <Card className="max-w-lg w-full p-6 border-rose-500/30 bg-rose-500/5 space-y-4 text-center">
          <div className="mx-auto h-12 w-12 rounded-full bg-rose-500/15 text-rose-600 flex items-center justify-center">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-foreground">
              CRM Access Required
            </h2>
            <p className="text-xs text-muted-foreground">
              CRM analytics and commercial modules are not enabled for your account.
            </p>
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

  const rule = getRoutePermissionRule(pathname);
  const ruleEvaluation = evaluateRoutePermissionRule({
    rule,
    isSuperAdmin,
    hasHrmsAccess,
    canAccessHrWorkspace,
    hasHrAdminAccess: isHrAdmin,
    permissions,
  });

  if (
    !isResolvingWorkspace &&
    ruleEvaluation.reason === "MISSING_HRMS_ACCESS" &&
    rule?.requireHrmsAccess &&
    !hasHrmsAccess
  ) {
    return (
      <div className="py-12 flex items-center justify-center">
        <Card className="max-w-lg w-full p-6 border-rose-500/30 bg-rose-500/5 space-y-4 text-center">
          <div className="mx-auto h-12 w-12 rounded-full bg-rose-500/15 text-rose-600 flex items-center justify-center">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-foreground">
              HRMS Access Required — {rule.label}
            </h2>
            <p className="text-xs text-muted-foreground">
              HRMS module access is not enabled for your account on <code>{pathname}</code>.
            </p>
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

  if (
    !isResolvingWorkspace &&
    rule?.requireHrAdmin &&
    !isSuperAdmin &&
    !isHrAdmin
  ) {
    return (
      <div className="py-12 flex items-center justify-center">
        <Card className="max-w-lg w-full p-6 border-rose-500/30 bg-rose-500/5 space-y-4 text-center">
          <div className="mx-auto h-12 w-12 rounded-full bg-rose-500/15 text-rose-600 flex items-center justify-center">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-foreground">
              HR Administration Access Required — {rule.label}
            </h2>
            <p className="text-xs text-muted-foreground">
              This HR administration module is restricted to HR administrators. Commercial sales hierarchy transfers can be managed in the CRM Sales Analytics workspace.
            </p>
          </div>
          <Button asChild size="sm" className="gap-1.5">
            <Link href={hasCrmAccess ? "/crm/deals" : "/"}>
              <ArrowLeft className="h-3.5 w-3.5" />
              {hasCrmAccess ? "Open Sales Workspace" : "Return to My Dashboard"}
            </Link>
          </Button>
        </Card>
      </div>
    );
  }

  const requiresRulePermission = Boolean(
    rule && (rule.anyOf.length > 0 || rule.hrWorkspaceAnyOf?.length),
  );

  if (
    !isResolvingWorkspace &&
    rule &&
    requiresRulePermission &&
    ruleEvaluation.reason === "MISSING_PERMISSION"
  ) {
    const displayedRequiredPerms = [
      ...rule.anyOf,
      ...(rule.hrWorkspaceAnyOf ?? []),
    ];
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
                {displayedRequiredPerms.map((perm) => (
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
      if (isVerificationError) {
        return (
          <div className="py-12 flex items-center justify-center">
            <Card className="max-w-lg w-full p-6 border-amber-500/30 bg-amber-500/5 space-y-4 text-center">
              <div className="mx-auto h-12 w-12 rounded-full bg-amber-500/15 text-amber-600 flex items-center justify-center">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-foreground">
                  Unable to Verify HRMS Eligibility
                </h2>
                <p className="text-xs text-muted-foreground">
                  {getErrorMessage(
                    eligibilityError,
                    "A temporary server or network error prevented verifying your employee status. Operational HRMS routes stay locked until verification succeeds.",
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void retryEligibility()}
                  className="gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry Verification
                </Button>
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

  if (pendingWorkspaceTarget !== null) {
    return <WorkspaceSyncLoader />;
  }

  if (isAwaitingWorkspaceNavigation) {
    return <WorkspaceSyncLoader />;
  }

  return <>{children}</>;
}
