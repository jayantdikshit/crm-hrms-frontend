"use client";

import * as React from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useAuthStore } from "@/stores/authStore";
import { AppShell } from "@/components/layout/AppShell";
import { Loader2 } from "lucide-react";

/**
 * Protected Layout – wraps all dashboard routes.
 *
 * On first render it calls /auth/me to restore session from HttpOnly cookie.
 * Auth cache isolation and cross-tab sync live at the root in AppProviders so
 * public-route transitions (`User A -> null -> User B`) never leave stale cache.
 */
export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isLoading } = useAuth();
  const loadUser = useAuthStore((s) => s.loadUser);
  const [booting, setBooting] = React.useState(true);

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
