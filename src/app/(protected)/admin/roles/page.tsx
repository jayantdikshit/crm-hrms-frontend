"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import {
  getAllPermissionsCatalog,
  getSystemRoles,
  getSystemUsers,
} from "@/features/dashboard/dashboardService";
import { RoleManagerPanel } from "@/features/dashboard/components/RoleManagerPanel";
import { EmployeePermissionMatrix } from "@/features/dashboard/components/EmployeePermissionMatrix";
import { AssignRoleModal } from "@/features/dashboard/components/AssignRoleModal";
import type { UserItem } from "@/features/dashboard/types";

type RolesWorkspaceTab = "roles" | "permissions";

function AdminRolesPageContent() {
  const { user, isSuperAdmin, hasPermission, hasAnyPermission } = useAuth();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const canViewRoles =
    isSuperAdmin ||
    hasAnyPermission(
      PERMISSIONS.ROLES_VIEW,
      PERMISSIONS.ROLES_CREATE,
      PERMISSIONS.ROLES_EDIT,
    );
  const canCreateRoles =
    isSuperAdmin || hasPermission(PERMISSIONS.ROLES_CREATE);
  const canEditRoles = isSuperAdmin || hasPermission(PERMISSIONS.ROLES_EDIT);
  const canDeleteRoles =
    isSuperAdmin || hasPermission(PERMISSIONS.ROLES_DELETE);
  const canManagePermissions = canEditRoles;
  const canViewUsers = isSuperAdmin || hasPermission(PERMISSIONS.USERS_VIEW);
  const canAssignUserRoles =
    isSuperAdmin || hasPermission(PERMISSIONS.USERS_ASSIGN);

  const initialTabParam = searchParams.get("tab");
  const initialUserIdParam = searchParams.get("userId") || undefined;

  const [activeTab, setActiveTab] = React.useState<RolesWorkspaceTab>(
    initialTabParam === "permissions" ? "permissions" : "roles",
  );
  const [assignRoleTargetUser, setAssignRoleTargetUser] =
    React.useState<UserItem | null>(null);

  const rolesQuery = useQuery({
    queryKey: ["rbac-roles"],
    queryFn: ({ signal }) => getSystemRoles({ signal }),
    enabled: canViewRoles,
  });

  const permissionsQuery = useQuery({
    queryKey: ["rbac-permissions-catalog"],
    queryFn: ({ signal }) => getAllPermissionsCatalog({ signal }),
    enabled: canViewRoles,
  });

  const usersQuery = useQuery({
    queryKey: ["rbac-users"],
    queryFn: ({ signal }) => getSystemUsers({ signal }),
    enabled: canViewUsers,
  });

  const roles = React.useMemo(
    () => rolesQuery.data?.roles || [],
    [rolesQuery.data?.roles],
  );
  const permissions = React.useMemo(
    () => permissionsQuery.data || [],
    [permissionsQuery.data],
  );
  const users = React.useMemo(
    () => usersQuery.data?.users || [],
    [usersQuery.data?.users],
  );

  const actorRoleIds = React.useMemo(() => user?.roleIds || [], [user?.roleIds]);

  const heldPermissionIds = React.useMemo(() => {
    if (isSuperAdmin) return [];
    const set = new Set<string>();
    const actorRoleSet = new Set(actorRoleIds);
    for (const r of roles) {
      if (!actorRoleSet.has(r.id)) continue;
      for (const pid of r.permissionIds || []) {
        set.add(pid);
      }
    }
    return Array.from(set);
  }, [actorRoleIds, isSuperAdmin, roles]);

  const refreshAll = React.useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["rbac-roles"] }),
      queryClient.invalidateQueries({ queryKey: ["rbac-permissions-catalog"] }),
      ...(canViewUsers
        ? [queryClient.invalidateQueries({ queryKey: ["rbac-users"] })]
        : []),
    ]);
  }, [canViewUsers, queryClient]);

  if (!canViewRoles) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-xs text-muted-foreground">
          You do not have System Administration permission to access Roles &amp;
          Permissions management.
        </CardContent>
      </Card>
    );
  }

  const isLoading = rolesQuery.isLoading || permissionsQuery.isLoading;
  const isFetching =
    rolesQuery.isFetching ||
    permissionsQuery.isFetching ||
    usersQuery.isFetching;

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-indigo-600" />
              System Administration — Roles &amp; Permissions
            </h1>
            {isSuperAdmin ? (
              <Badge variant="purple" className="text-[10px]">
                Super Admin Authority
              </Badge>
            ) : (
              <Badge variant="outline" className="text-[10px]">
                Delegated RBAC Mode
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Manage global application RBAC roles, metadata, and module
            permissions across CRM and HRMS with full audit logging.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refreshAll()}
            disabled={isFetching}
            className="text-xs gap-1.5"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
            />{" "}
            Refresh
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        <Button
          size="sm"
          variant={activeTab === "roles" ? "default" : "outline"}
          onClick={() => setActiveTab("roles")}
          className="text-xs gap-1.5"
        >
          <KeyRound className="h-3.5 w-3.5" /> Role Manager ({roles.length})
        </Button>
        <Button
          size="sm"
          variant={activeTab === "permissions" ? "default" : "outline"}
          onClick={() => setActiveTab("permissions")}
          className="text-xs gap-1.5"
        >
          <ShieldCheck className="h-3.5 w-3.5" /> User Permission Matrix (
          {permissions.length} Perms)
        </Button>
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading roles and permission catalog...
          </CardContent>
        </Card>
      ) : rolesQuery.isError || permissionsQuery.isError ? (
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-2 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  Failed to load roles or permission catalog
                </p>
                <p className="text-muted-foreground mt-0.5">
                  Please check backend connectivity and try again.
                </p>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void refreshAll()}
              className="gap-1.5 shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {activeTab === "roles" && (
            <RoleManagerPanel
              roles={roles}
              permissions={permissions}
              onRefresh={refreshAll}
              canCreate={canCreateRoles}
              canEdit={canEditRoles}
              canManagePermissions={canManagePermissions}
              canDelete={canDeleteRoles}
              isSuperAdmin={isSuperAdmin}
              actorRoleIds={actorRoleIds}
              heldPermissionIds={heldPermissionIds}
            />
          )}

          {activeTab === "permissions" &&
            (canViewUsers ? (
              usersQuery.isError ? (
                <Card className="border-destructive/30 bg-destructive/5">
                  <CardContent className="py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-start gap-2 text-xs text-destructive">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold">
                          Failed to load user directory
                        </p>
                        <p className="text-muted-foreground mt-0.5">
                          Unable to fetch users for the permission matrix.
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void usersQuery.refetch()}
                      className="gap-1.5 shrink-0"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Retry
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <EmployeePermissionMatrix
                  users={users}
                  roles={roles}
                  permissions={permissions}
                  initialUserId={initialUserIdParam}
                  onOpenAssignRole={
                    canAssignUserRoles
                      ? (target) => setAssignRoleTargetUser(target)
                      : undefined
                  }
                  onRefresh={refreshAll}
                  canManagePermissions={canManagePermissions}
                  actorIsSuperAdmin={isSuperAdmin}
                  actorRoleIds={actorRoleIds}
                  heldPermissionIds={heldPermissionIds}
                />
              )
            ) : (
              <Card>
                <CardContent className="py-10 text-center text-xs text-muted-foreground space-y-2">
                  <p className="font-semibold text-foreground">
                    User Directory Permission Required
                  </p>
                  <p>
                    The User Permission Matrix audits permissions per user
                    account and requires <code>users.view</code>. Use the{" "}
                    <strong>Role Manager</strong> tab to configure role
                    permissions directly.
                  </p>
                </CardContent>
              </Card>
            ))}
        </>
      )}

      {canAssignUserRoles && (
        <AssignRoleModal
          isOpen={Boolean(assignRoleTargetUser)}
          onClose={() => setAssignRoleTargetUser(null)}
          users={users}
          roles={roles}
          initialUserId={assignRoleTargetUser?.id}
          onSuccess={refreshAll}
        />
      )}
    </div>
  );
}

export default function AdminRolesPage() {
  return (
    <React.Suspense
      fallback={
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading Roles &amp; Permissions...
        </div>
      }
    >
      <AdminRolesPageContent />
    </React.Suspense>
  );
}
