"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Briefcase,
  Building2,
  Check,
  ChevronsUpDown,
  UserCircle2,
  Users,
} from "lucide-react";
import { useWorkspace, type WorkspaceId } from "@/hooks/useWorkspace";
import { resolveWorkspaceSwitchPlan } from "@/lib/workspace/workspaceState";
import { useUIStore } from "@/stores/uiStore";
import { cn } from "@/utils/cn";

interface WorkspaceOption {
  id: WorkspaceId;
  label: string;
  shortLabel: string;
  description: string;
  icon: typeof Building2;
}

const WORKSPACE_OPTIONS: readonly WorkspaceOption[] = [
  {
    id: "hr",
    label: "HR Management",
    shortLabel: "HR",
    description: "Workforce, onboarding, payroll & operations",
    icon: Building2,
  },
  {
    id: "manager",
    label: "My Team",
    shortLabel: "Team",
    description: "Team leaves, comp-off & expense approvals",
    icon: Users,
  },
  {
    id: "ess",
    label: "My ESS",
    shortLabel: "ESS",
    description: "Profile, attendance, leaves, expenses & payslips",
    icon: UserCircle2,
  },
  {
    id: "crm",
    label: "CRM Workspace",
    shortLabel: "CRM",
    description: "Leads, deals, contacts, pipeline & sales",
    icon: Briefcase,
  },
];

export function WorkspaceSwitcher() {
  const router = useRouter();
  const pathname = usePathname();
  const { setMobileSidebarOpen } = useUIStore();
  const {
    effectiveWorkspace,
    availableWorkspaces,
    permissions,
    isUnifiedAdminMode,
    canSwitchWorkspace,
    isWorkspaceVisible,
    switchWorkspace,
    beginWorkspaceNavigation,
    clearWorkspaceNavigation,
  } = useWorkspace();

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (isUnifiedAdminMode || !isWorkspaceVisible) {
    return null;
  }

  const availableOptions = WORKSPACE_OPTIONS.filter((option) =>
    availableWorkspaces.includes(option.id),
  );

  const activeOption =
    availableOptions.find((option) => option.id === effectiveWorkspace) ??
    WORKSPACE_OPTIONS.find((option) => option.id === effectiveWorkspace) ??
    WORKSPACE_OPTIONS[0];
  const ActiveIcon = activeOption.icon;

  // Single-workspace users see a quiet read-only context indicator on wider viewports,
  // with zero unreachable switch controls.
  if (!canSwitchWorkspace || availableOptions.length <= 1) {
    return (
      <div
        className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-border/70 bg-muted/40 px-2.5 py-1 text-xs font-medium text-muted-foreground select-none"
        aria-label={`Workspace: ${activeOption.label}`}
      >
        <ActiveIcon className="h-3.5 w-3.5 text-primary shrink-0" />
        <span>{activeOption.label}</span>
      </div>
    );
  }

  const handleSelectWorkspace = (workspace: WorkspaceId) => {
    setOpen(false);
    setMobileSidebarOpen(false);
    if (!availableWorkspaces.includes(workspace)) {
      return;
    }
    const { targetRoute, needsNavigation } = resolveWorkspaceSwitchPlan(
      workspace,
      pathname,
      permissions,
    );
    if (needsNavigation) {
      beginWorkspaceNavigation({
        targetWorkspace: workspace,
        sourcePathname: pathname,
        targetPathname: targetRoute,
      });
    } else {
      clearWorkspaceNavigation();
    }
    if (workspace !== effectiveWorkspace) {
      switchWorkspace(workspace);
    }
    if (needsNavigation) {
      router.push(targetRoute);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Switch workspace (current: ${activeOption.label})`}
        data-testid="workspace-switcher-trigger"
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors",
          "border-border bg-background text-foreground shadow-xs hover:bg-accent hover:text-accent-foreground",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
        )}
      >
        <ActiveIcon className="h-3.5 w-3.5 text-primary shrink-0" />
        <span className="sm:hidden">{activeOption.shortLabel}</span>
        <span className="hidden sm:inline">{activeOption.label}</span>
        <ChevronsUpDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Available workspaces"
          data-testid="workspace-switcher-menu"
          className="absolute left-0 top-full z-50 mt-1.5 w-64 rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-lg"
        >
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Switch Workspace
          </div>
          <div className="space-y-0.5">
            {availableOptions.map((option) => {
              const Icon = option.icon;
              const isSelected = option.id === effectiveWorkspace;

              return (
                <button
                  key={option.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  data-testid={`workspace-option-${option.id}`}
                  onClick={() => handleSelectWorkspace(option.id)}
                  className={cn(
                    "flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors",
                    isSelected
                      ? "bg-primary/10 text-primary"
                      : "text-foreground hover:bg-muted",
                  )}
                >
                  <Icon
                    className={cn(
                      "mt-0.5 h-4 w-4 shrink-0",
                      isSelected ? "text-primary" : "text-muted-foreground",
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold leading-none">
                        {option.label}
                      </span>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                      {option.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
