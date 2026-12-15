"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Home } from "lucide-react";
import { useWorkspace } from "@/hooks/useWorkspace";
import {
  resolveCrmBreadcrumbHref,
  type WorkspaceId,
} from "@/lib/workspace/workspaceState";

const SEGMENT_LABELS: Record<string, string> = {
  crm: "CRM",
  hr: "HR Management",
  "sales-orders": "Sales Orders",
  admin: "System Administration",
  roles: "Roles & Permissions",
  "audit-logs": "Audit Logs",
  attendance: "My Attendance",
  leaves: "My Leaves & Comp-Off",
  profile: "My Profile",
  salary: "My Salary",
  expenses: "My Expenses",
  payslips: "My Payslips",
  onboarding: "My Onboarding",
  workspace: "Workspaces",
};

const HR_CHILD_LABELS: Record<string, string> = {
  employees: "Employees",
  onboarding: "Onboarding Approvals",
  documents: "Employee Documents",
  attendance: "Attendance Approvals",
  schedules: "Work Schedules",
  leaves: "Leaves & Comp-Off",
  holidays: "Holidays",
  payroll: "Salary & Payroll",
  departments: "Departments",
  designations: "Designations",
  branches: "Branches",
  teams: "Teams",
};

function formatTitleCase(segment: string): string {
  return segment
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function resolveHomeBreadcrumbLabel(
  workspace: WorkspaceId,
  isUnifiedAdminMode: boolean,
): string {
  if (isUnifiedAdminMode) return "Dashboard";
  switch (workspace) {
    case "manager":
      return "My Team Dashboard";
    case "hr":
      return "HR Dashboard";
    case "crm":
      return "CRM Dashboard";
    case "ess":
      return "My Self Service";
    default:
      return "Dashboard";
  }
}

export function resolveBreadcrumbSegmentLabel(
  segments: string[],
  index: number,
  workspace: WorkspaceId,
  isUnifiedAdminMode: boolean,
): string {
  const segment = segments[index] ?? "";
  const lower = segment.toLowerCase();
  const isManagerWorkspace = !isUnifiedAdminMode && workspace === "manager";

  if (segments[0] === "hr") {
    if (index === 0) {
      return isManagerWorkspace ? "My Team" : SEGMENT_LABELS.hr;
    }
    if (isManagerWorkspace && lower === "leaves") {
      return "Team Leaves & Comp-Off";
    }
    return HR_CHILD_LABELS[lower] ?? formatTitleCase(segment);
  }

  return SEGMENT_LABELS[lower] ?? formatTitleCase(segment);
}

export function Breadcrumbs() {
  const pathname = usePathname();
  const { effectiveWorkspace, isUnifiedAdminMode, permissions } =
    useWorkspace();
  const segments = pathname.split("/").filter(Boolean);

  if (segments.length === 0) {
    return (
      <div className="flex items-center text-sm font-medium text-muted-foreground">
        <Home className="h-4 w-4 mr-1 text-primary" />
        <span>
          {resolveHomeBreadcrumbLabel(effectiveWorkspace, isUnifiedAdminMode)}
        </span>
      </div>
    );
  }

  return (
    <nav aria-label="Breadcrumb" className="flex items-center space-x-1 text-sm text-muted-foreground">
      <Link
        href="/"
        className="flex items-center hover:text-foreground transition-colors"
      >
        <Home className="h-4 w-4" />
      </Link>
      {segments.map((segment, index) => {
        const href = `/${segments.slice(0, index + 1).join("/")}`;
        const isLast = index === segments.length - 1;
        const formatted = resolveBreadcrumbSegmentLabel(
          segments,
          index,
          effectiveWorkspace,
          isUnifiedAdminMode,
        );
        const isManagerHrRoot =
          !isUnifiedAdminMode &&
          effectiveWorkspace === "manager" &&
          href === "/hr";
        const crmRootHref =
          href === "/crm"
            ? resolveCrmBreadcrumbHref(permissions, isUnifiedAdminMode)
            : null;

        return (
          <div key={href} className="flex items-center">
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/60 mx-1" />
            {isLast ? (
              <span className="font-semibold text-foreground">{formatted}</span>
            ) : isManagerHrRoot ? (
              <Link
                href="/"
                className="hover:text-foreground transition-colors"
              >
                {formatted}
              </Link>
            ) : href === "/crm" ? (
              crmRootHref ? (
                <Link
                  href={crmRootHref}
                  className="hover:text-foreground transition-colors"
                >
                  {formatted}
                </Link>
              ) : (
                <span className="font-medium text-muted-foreground">
                  {formatted}
                </span>
              )
            ) : href === "/hr" || href === "/admin" ? (
              <span className="font-medium text-muted-foreground">{formatted}</span>
            ) : (
              <Link
                href={href}
                className="hover:text-foreground transition-colors"
              >
                {formatted}
              </Link>
            )}
          </div>
        );
      })}
    </nav>
  );
}
