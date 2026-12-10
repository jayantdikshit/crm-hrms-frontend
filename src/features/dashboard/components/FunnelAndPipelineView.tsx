"use client";

import React from "react";
import { AlertCircle, Filter, Layers, RefreshCw } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatEnumLabel } from "@/features/crm/utils/formatters";
import type { FunnelData } from "../types";

interface FunnelAndPipelineViewProps {
  funnel: FunnelData | null;
  isLoading?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
}

export function FunnelAndPipelineView({
  funnel,
  isLoading = false,
  errorMessage = null,
  onRetry,
}: FunnelAndPipelineViewProps) {
  const leadStages = funnel?.leadFunnel?.stages ?? [];
  const dealStages = funnel?.dealPipeline?.stages ?? [];

  return (
    <Card className="border-border bg-card shadow-xs">
      <CardHeader className="pb-3 border-b border-border/40">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-bold flex items-center gap-1.5">
            <Filter className="h-4 w-4 text-primary" />
            Lead Funnel &amp; Deal Opportunity Velocity
          </CardTitle>
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <Layers className="h-3.5 w-3.5" /> Stage Conversion Distribution
          </span>
        </div>
      </CardHeader>

      <CardContent className="pt-4 space-y-5">
        {isLoading && !funnel && !errorMessage ? (
          <div className="space-y-3 animate-pulse py-2">
            <div className="h-4 w-36 bg-muted rounded" />
            <div className="h-10 bg-muted rounded" />
            <div className="h-10 bg-muted rounded" />
          </div>
        ) : errorMessage && !funnel ? (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 flex items-center justify-between gap-3 text-xs">
            <span className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {errorMessage}
            </span>
            {onRetry && (
              <Button type="button" size="sm" variant="outline" onClick={onRetry} className="h-7 px-2.5 text-xs shrink-0">
                <RefreshCw className="h-3 w-3 mr-1" />
                Retry
              </Button>
            )}
          </div>
        ) : leadStages.length === 0 && dealStages.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            No live funnel or pipeline data in the current period.
          </div>
        ) : (
          <>
            {leadStages.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Lead Conversion Stages
                </p>
                {leadStages.map((st) => {
                  const barWidth = Math.max(st.percentOfTotal || 0, st.count > 0 ? 6 : 0);
                  return (
                    <div key={st.stage} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground">
                          {formatEnumLabel(st.stage)}
                        </span>
                        <span className="text-muted-foreground">
                          <strong className="text-foreground">{st.count}</strong> leads ({st.percentOfTotal}%)
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted/60 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-500"
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {dealStages.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-border/40">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Opportunity Pipeline Stages
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {dealStages.map((dst) => (
                    <div
                      key={dst.stage}
                      className="rounded-lg border border-border/70 bg-muted/20 px-2.5 py-2 text-xs"
                    >
                      <div className="font-medium text-foreground truncate">
                        {formatEnumLabel(dst.stage)}
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        <strong className="text-foreground">{dst.count}</strong> deals
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
