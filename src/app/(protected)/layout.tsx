"use client";

import * as React from "react";
import { useRouter, usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useAuthStore } from "@/stores/authStore";
import { AppShell } from "@/components/layout/AppShell";
import { Loader2 } from "lucide-react";

/**
 * Protected Layout – wraps all dashboard routes.
 *
 * On first render it calls /auth/me to restore session from HttpOnly cookie.
 * Syncs session across tabs so another tab's login/logout never leaves stale RBAC UI.
 */
export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { user, isAuthenticated, isLoading } = useAuth();
  const loadUser = useAuthStore((s) => s.loadUser);
  const syncSessionFromCookie = useAuthStore((s) => s.syncSessionFromCookie);
  const [booting, setBooting] = React.useState(true);
  const prevUserIdRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    const currentId = user?.id ?? null;
    if (prevUserIdRef.current && currentId && prevUserIdRef.current !== currentId) {
      queryClient.clear();
    }
    prevUserIdRef.current = currentId;
  }, [user?.id, queryClient]);

  React.useEffect(() => {
    const restoreSession = async () => {
      if (!isAuthenticated) {
        await loadUser();
      }
      setBooting(false);
    };
    restoreSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (!isAuthenticated) return;

    const handleSync = async () => {
      const changed = await syncSessionFromCookie();
      if (changed) {
        queryClient.clear();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void handleSync();
      }
    };

    window.addEventListener("focus", handleSync);
    document.addEventListener("visibilitychange", handleVisibility);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel("crm_hrms_auth_sync");
        bc.onmessage = () => {
          void handleSync();
        };
      } catch {
        bc = null;
      }
    }

    return () => {
      window.removeEventListener("focus", handleSync);
      document.removeEventListener("visibilitychange", handleVisibility);
      bc?.close();
    };
  }, [isAuthenticated, syncSessionFromCookie, queryClient]);

  React.useEffect(() => {
    if (!booting && !isAuthenticated && !isLoading) {
      const redirectTo = encodeURIComponent(pathname);
      router.replace(`/login?redirectTo=${redirectTo}`);
    }
  }, [booting, isAuthenticated, isLoading, pathname, router]);

  // Full-screen boot loader
  if (booting || isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm font-medium">Loading workspace…</p>
        </div>
      </div>
    );
  }

  // Not authenticated – render nothing while redirect fires
  if (!isAuthenticated) {
    return null;
  }

  return <AppShell>{children}</AppShell>;
}
