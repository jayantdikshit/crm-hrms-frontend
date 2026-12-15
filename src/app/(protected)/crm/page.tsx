"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

/**
 * Compatibility landing route for backend `access.defaultRoute === "/crm"`.
 * Directs authenticated CRM users into the unified role cockpit at `/`.
 */
export default function CrmLandingRedirectPage() {
  const router = useRouter();

  React.useEffect(() => {
    router.replace("/");
  }, [router]);

  return (
    <div className="min-h-[50vh] flex items-center justify-center text-muted-foreground">
      <div className="flex items-center gap-2 text-sm">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>Opening CRM Workspace…</span>
      </div>
    </div>
  );
}
