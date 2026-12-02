"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { AlertCircle, RotateCcw } from "lucide-react";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log unexpected runtime error
    console.error("Application error boundary triggered:", error);

    // Auto-reload on ChunkLoadError caused by build/deployment chunk cache updates
    if (
      error.name === "ChunkLoadError" ||
      error.message?.includes("Loading chunk") ||
      error.message?.includes("ChunkLoadError")
    ) {
      const lastReload = sessionStorage.getItem("chunk_reload_timestamp");
      const now = Date.now();
      // Prevent infinite reload loop (limit to 1 auto-reload per 10s)
      if (!lastReload || now - parseInt(lastReload, 10) > 10000) {
        sessionStorage.setItem("chunk_reload_timestamp", now.toString());
        window.location.reload();
      }
    }
  }, [error]);

  const handleHardRefresh = () => {
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4 space-y-4">
      <div className="h-12 w-12 rounded-full bg-destructive/15 text-destructive flex items-center justify-center">
        <AlertCircle className="h-6 w-6" />
      </div>
      <div className="space-y-1">
        <h2 className="text-xl font-bold text-foreground">Something went wrong</h2>
        <p className="text-sm text-muted-foreground max-w-md">
          {error.message || "An unexpected application error has occurred. Please try again."}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button onClick={() => reset()} variant="outline" size="sm">
          Try Again
        </Button>
        <Button onClick={handleHardRefresh} variant="default" size="sm">
          <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
          Reload Page
        </Button>
      </div>
    </div>
  );
}
