"use client";

import React from "react";
import { ChevronRight, ShieldCheck, Users, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { SalesDashboardDrillDownContext } from "@/features/dashboard/types";

interface SalesHierarchyDrilldownViewProps {
  actorEmail?: string;
  actorRoleTitle?: string;
  drillDownContext: SalesDashboardDrillDownContext;
  scopeMode: "SELF" | "SUBTREE";
  onChangeScopeMode: (mode: "SELF" | "SUBTREE") => void;
  onSelectAncestor: (userId: string) => void;
  onReset: () => void;
}

export function SalesHierarchyDrilldownView({
  actorEmail,
  actorRoleTitle,
  drillDownContext,
  scopeMode,
  onChangeScopeMode,
  onSelectAncestor,
  onReset,
}: SalesHierarchyDrilldownViewProps) {
  return (
    <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3.5 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge className="bg-indigo-600 text-white hover:bg-indigo-600 gap-1">
            <ShieldCheck className="h-3 w-3" />
            Management View Only (No Impersonation)
          </Badge>
          <span className="text-muted-foreground">
            Logged-in Actor:{" "}
            <strong className="text-foreground">
              {actorEmail || "Authenticated Leader"}
            </strong>{" "}
            ({actorRoleTitle || "Authorized Scope"})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={scopeMode === "SUBTREE" ? "default" : "outline"}
            className="h-7 px-2.5 text-xs gap-1"
            onClick={() => onChangeScopeMode("SUBTREE")}
          >
            <Users className="h-3 w-3" />
            Full Subtree ({drillDownContext.effectiveOwnerIdsCount})
          </Button>
          <Button
            type="button"
            size="sm"
            variant={scopeMode === "SELF" ? "default" : "outline"}
            className="h-7 px-2.5 text-xs"
            onClick={() => onChangeScopeMode("SELF")}
          >
            Selected User Only
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs text-destructive hover:text-destructive gap-1"
            onClick={onReset}
          >
            <X className="h-3.5 w-3.5" />
            Reset Scope
          </Button>
        </div>
      </div>

      {/* Hierarchy Breadcrumb Trail */}
      <div className="flex flex-wrap items-center gap-1 text-xs pt-1 border-t border-indigo-500/15">
        <span className="text-muted-foreground font-medium mr-1">
          Inspecting:
        </span>
        {drillDownContext.hierarchyPath.map((node, index) => {
          const isLast = index === drillDownContext.hierarchyPath.length - 1;
          return (
            <React.Fragment key={node.userId}>
              {index > 0 && (
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
              )}
              {isLast ? (
                <span className="font-bold text-foreground">
                  {node.name}{" "}
                  <span className="text-muted-foreground font-normal">
                    ({drillDownContext.targetEmail})
                  </span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectAncestor(node.userId)}
                  className="text-primary hover:underline font-medium"
                >
                  {node.name}
                </button>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
