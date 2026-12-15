"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useWorkspace } from "@/hooks/useWorkspace";

/**
 * Compatibility landing route for backend `access.defaultRoute === "/hrms"`.
 * Directs authenticated HRMS users to workspace resolution or `/`.
 */
export default function HrmsLandingRedirectPage() {
  const router = useRouter();
  const { isResolvingWorkspace, canSwitchWorkspace } = useWorkspace();

  React.useEffect(() => {
    if (isResolvingWorkspace) return;
    router.replace(canSwitchWorkspace ? "/workspace" : "/");
  }, [isResolvingWorkspace, canSwitchWorkspace, router]);

  return (
    <div className="min-h-[50vh] flex items-center justify-center text-muted-foreground">
      <div className="flex items-center gap-2 text-sm">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>Opening HRMS Workspace…</span>
      </div>
    </div>
  );
}
