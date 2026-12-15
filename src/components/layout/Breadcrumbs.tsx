"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Home } from "lucide-react";

const SEGMENT_LABELS: Record<string, string> = {
  hr: "HR Management",
  crm: "CRM Commercial",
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

function formatSegmentLabel(segment: string): string {
  const mapped = SEGMENT_LABELS[segment.toLowerCase()];
  if (mapped) return mapped;
  return segment
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function Breadcrumbs() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);

  if (segments.length === 0) {
    return (
      <div className="flex items-center text-sm font-medium text-muted-foreground">
        <Home className="h-4 w-4 mr-1 text-primary" />
        <span>Dashboard</span>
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
        const formatted =
          segments[0] === "hr"
            ? segment
                .replace(/-/g, " ")
                .replace(/\b\w/g, (c) => c.toUpperCase())
            : formatSegmentLabel(segment);

        return (
          <div key={href} className="flex items-center">
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/60 mx-1" />
            {isLast ? (
              <span className="font-semibold text-foreground">{formatted}</span>
            ) : href === "/hr" || href === "/admin" || href === "/crm" ? (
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
