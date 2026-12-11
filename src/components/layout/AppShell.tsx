"use client";

import { usePathname } from "next/navigation";
import { useUIStore } from "@/stores/uiStore";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { AppHeader } from "@/components/layout/AppHeader";
import { RoutePermissionGuard } from "@/components/auth/RoutePermissionGuard";
import { cn } from "@/utils/cn";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { sidebarCollapsed } = useUIStore();
  const isWorkspacePicker = pathname === "/workspace";

  return (
    <div className="min-h-screen bg-background">
      {!isWorkspacePicker && <AppSidebar />}
      <div
        className={cn(
          "flex flex-col min-h-screen transition-all duration-300",
          !isWorkspacePicker && (sidebarCollapsed ? "md:pl-16" : "md:pl-64"),
        )}
      >
        <AppHeader />
        <main className="flex-1 p-4 md:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <RoutePermissionGuard>{children}</RoutePermissionGuard>
        </main>
      </div>
    </div>
  );
}
