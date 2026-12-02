"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { getRoutePermissionRule } from "@/lib/permissions/routePermissions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export function RoutePermissionGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, isSuperAdmin, hasAnyPermission, roleTitle } = useAuth();

  const rule = getRoutePermissionRule(pathname);

  if (!rule || isSuperAdmin || hasAnyPermission(...rule.anyOf)) {
    return <>{children}</>;
  }

  return (
    <div className="py-12 flex items-center justify-center">
      <Card className="max-w-lg w-full p-6 border-rose-500/30 bg-rose-500/5 space-y-4 text-center">
        <div className="mx-auto h-12 w-12 rounded-full bg-rose-500/15 text-rose-600 flex items-center justify-center">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-foreground">
            Access Restricted — {rule.label}
          </h2>
          <p className="text-xs text-muted-foreground">
            Your active RBAC role does not grant permission to access <code>{pathname}</code>.
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card p-3 text-xs space-y-1.5 text-left">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Signed In Account:</span>
            <strong className="font-mono">{user?.email || "—"}</strong>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Assigned Role:</span>
            <Badge variant="secondary">{roleTitle}</Badge>
          </div>
          <div className="pt-1 border-t border-border/60">
            <span className="text-muted-foreground block mb-1">Required (any one):</span>
            <div className="flex flex-wrap gap-1">
              {rule.anyOf.map((perm) => (
                <Badge key={perm} variant="outline" className="font-mono text-[10px]">
                  {perm}
                </Badge>
              ))}
            </div>
          </div>
        </div>
        <Button asChild size="sm" className="gap-1.5">
          <Link href="/">
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to My Dashboard
          </Link>
        </Button>
      </Card>
    </div>
  );
}
