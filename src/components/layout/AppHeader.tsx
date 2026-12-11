"use client";

import { useTheme } from "next-themes";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useUIStore } from "@/stores/uiStore";
import { useAuth } from "@/hooks/useAuth";
import { useWorkspace } from "@/hooks/useWorkspace";
import { evaluateHeaderQuickSearch } from "@/lib/workspace/workspaceState";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { WorkspaceSwitcher } from "@/components/layout/WorkspaceSwitcher";
import { NotificationsBell } from "@/components/layout/NotificationsBell";
import { Button } from "@/components/ui/button";
import {
  Menu,
  Moon,
  Sun,
  Search,
  LogOut,
  User,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";

export function AppHeader() {
  const pathname = usePathname();
  const isWorkspacePicker = pathname === "/workspace";
  const { theme, setTheme } = useTheme();
  const queryClient = useQueryClient();
  const { setMobileSidebarOpen, resetWorkspace } = useUIStore();
  const { user, isAuthenticated, logout, isLoading, roleTitle, isSuperAdmin, hasPermission, hasAnyPermission } = useAuth();
  const {
    effectiveWorkspace,
    canAccessHrWorkspace,
    canAccessCrmWorkspace,
    isResolvingWorkspace,
    requiresWorkspaceSelection,
  } = useWorkspace();
  const quickSearchState = evaluateHeaderQuickSearch({
    isAuthenticated,
    isWorkspacePicker,
    isSuperAdmin,
    isResolvingWorkspace,
    requiresWorkspaceSelection,
    effectiveWorkspace,
    canAccessHrWorkspace,
    canAccessCrmWorkspace,
    hasEmployeesViewPermission: hasPermission("employees.view"),
    hasCrmSearchPermission: hasAnyPermission(
      "leads.view",
      "contacts.view",
      "deals.view",
    ),
  });

  const handleLogout = async () => {
    try {
      await logout();
      resetWorkspace();
      queryClient.clear();
      toast.success("Logged out successfully");
      window.location.href = "/login";
    } catch {
      toast.error("Logout failed", { description: "Please try again." });
    }
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between gap-2 border-b border-border bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      {/* Left: Mobile Toggle, Workspace Switcher & Breadcrumbs */}
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        {!isWorkspacePicker && (
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden shrink-0 text-muted-foreground hover:text-foreground"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open mobile menu"
          >
            <Menu className="h-5 w-5" />
          </Button>
        )}
        {isWorkspacePicker ? (
          <span className="text-sm font-semibold text-foreground tracking-tight">
            Select Workspace
          </span>
        ) : (
          <>
            <WorkspaceSwitcher />
            <div className="hidden sm:block min-w-0 truncate">
              <Breadcrumbs />
            </div>
          </>
        )}
      </div>

      {/* Right: Quick actions */}
      <div className="flex items-center gap-2">
        {/* Quick Search */}
        {quickSearchState.visible && (
          <div className="hidden sm:flex items-center relative">
            <Search className="absolute left-2.5 h-4 w-4 text-muted-foreground pointer-events-none" />
            <input
              type="search"
              placeholder={quickSearchState.placeholder}
              className="h-9 w-48 lg:w-64 rounded-md border border-input bg-background pl-8 pr-3 text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        )}

        {/* Notifications */}
        <NotificationsBell />

        {/* Theme Toggle */}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="text-muted-foreground hover:text-foreground"
          aria-label="Toggle theme"
        >
          <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
          <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
        </Button>

        {/* User & Logout */}
        <div className="flex items-center gap-2 pl-2 border-l border-border">
          <div className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-semibold text-xs border border-primary/20 shrink-0">
            <User className="h-4 w-4" />
          </div>
          <div className="hidden lg:flex flex-col text-left">
            <span className="text-xs font-medium text-foreground leading-none truncate max-w-[120px]">
              {isAuthenticated && user ? user.email : "Guest"}
            </span>
            <span
              className={`text-[10px] font-semibold mt-0.5 ${
                roleTitle === "No Role Assigned"
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-primary"
              }`}
            >
              {isAuthenticated ? roleTitle : "Not signed in"}
            </span>
          </div>

          {isAuthenticated && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-destructive transition-colors"
              onClick={handleLogout}
              disabled={isLoading}
              aria-label="Sign out"
              title="Sign out"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
