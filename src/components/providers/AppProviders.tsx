"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import { ToastProvider } from "@/components/feedback/ToastProvider";
import { getErrorStatus } from "@/lib/error/apiError";
import {
  attachAuthCacheLifecycle,
  attachRootCrossTabAuthSync,
} from "@/lib/auth/authCacheLifecycle";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            retry: (failureCount, error: unknown) => {
              const status = getErrorStatus(error);
              if (
                status === 400 ||
                status === 401 ||
                status === 403 ||
                status === 404 ||
                status === 409 ||
                status === 422
              ) {
                return false;
              }
              if (status === 408) {
                return failureCount < 1;
              }
              return failureCount < 2;
            },
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const syncSessionFromCookie = useAuthStore((s) => s.syncSessionFromCookie);
  const [hasObservedAuthSession, setHasObservedAuthSession] =
    React.useState(false);

  React.useEffect(() => {
    if (isAuthenticated && !hasObservedAuthSession) {
      setHasObservedAuthSession(true);
    }
  }, [isAuthenticated, hasObservedAuthSession]);

  React.useEffect(() => {
    return attachAuthCacheLifecycle({
      store: useAuthStore,
      queryClient,
      clearCache: () => {
        queryClient.clear();
        useUIStore.getState().resetWorkspace();
      },
    });
  }, [queryClient]);

  React.useEffect(() => {
    if (!isAuthenticated && !hasObservedAuthSession) {
      return;
    }
    return attachRootCrossTabAuthSync({ syncSessionFromCookie });
  }, [isAuthenticated, hasObservedAuthSession, syncSessionFromCookie]);

  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <QueryClientProvider client={queryClient}>
        {children}
        <ToastProvider />
      </QueryClientProvider>
    </NextThemesProvider>
  );
}
