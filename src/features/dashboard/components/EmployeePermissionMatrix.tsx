"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  ShieldCheck,
  Search,
  CheckCircle,
  KeyRound,
  User,
  ChevronDown,
  ChevronRight,
  CheckSquare,
  Square,
  Loader2,
  Sparkles,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { updateRolePermissions } from "../dashboardService";
import type {
  UserItem,
  RoleItem,
  EmployeeItem,
  PermissionCatalogItem,
} from "../types";

interface EmployeePermissionMatrixProps {
  users: UserItem[];
  roles: RoleItem[];
  employees?: EmployeeItem[];
  permissions: PermissionCatalogItem[];
  initialUserId?: string;
  onOpenAssignRole?: (user: UserItem) => void;
  onRefresh?: () => void | Promise<void>;
  canManagePermissions?: boolean;
  actorIsSuperAdmin?: boolean;
  actorRoleIds?: string[];
  heldPermissionIds?: string[];
}

export function EmployeePermissionMatrix({
  users,
  roles,
  employees = [],
  permissions,
  initialUserId,
  onOpenAssignRole,
  onRefresh,
  canManagePermissions = true,
  actorIsSuperAdmin = false,
  actorRoleIds = [],
  heldPermissionIds = [],
}: EmployeePermissionMatrixProps) {
  const [selectedUserId, setSelectedUserId] = useState<string>(
    initialUserId || users[0]?.id || ""
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedModuleFilter, setSelectedModuleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "granted" | "unassigned">("all");
  const [collapsedModules, setCollapsedModules] = useState<Record<string, boolean>>({});

  // Local roles cache synced with server responses
  const [localRoles, setLocalRoles] = useState<RoleItem[]>(roles);
  const [targetRoleId, setTargetRoleId] = useState<string>("");
  const [togglingPermId, setTogglingPermId] = useState<string | null>(null);
  const toggleLockRef = React.useRef(false);

  useEffect(() => {
    setLocalRoles(roles);
  }, [roles]);

  // Active selected user
  const selectedUser = useMemo(() => {
    return users.find((u) => u.id === selectedUserId) || users[0] || null;
  }, [users, selectedUserId]);

  // Default targetRoleId to the user's first assigned role
  useEffect(() => {
    if (selectedUser?.roleIds && selectedUser.roleIds.length > 0) {
      setTargetRoleId(selectedUser.roleIds[0]);
    } else {
      setTargetRoleId("");
    }
  }, [selectedUser]);

  // Linked employee (prefers GET /users hydrated summary across 100+ employees)
  const linkedEmployee = useMemo(() => {
    if (!selectedUser) return null;
    if (selectedUser.employee) return selectedUser.employee;
    return employees.find((e) => e.userId === selectedUser.id) || null;
  }, [employees, selectedUser]);

  // User's assigned roles
  const userRoles = useMemo(() => {
    if (!selectedUser) return [];
    return localRoles.filter((r) => selectedUser.roleIds?.includes(r.id));
  }, [localRoles, selectedUser]);

  // Currently configured role
  const activeConfiguredRole = useMemo(() => {
    return localRoles.find((r) => r.id === targetRoleId) || userRoles[0] || null;
  }, [localRoles, targetRoleId, userRoles]);

  // Is Super Admin? Strictly driven by assigned backend role (no hardcoded email bypass)
  const isSuperAdmin = useMemo(() => {
    if (!selectedUser) return false;
    return userRoles.some((r) => r.key === "super-admin");
  }, [selectedUser, userRoles]);

  // Set of permission IDs granted via user's roles
  const grantedPermissionIds = useMemo(() => {
    const ids = new Set<string>();
    userRoles.forEach((r) => {
      r.permissionIds?.forEach((pid) => ids.add(pid));
    });
    return ids;
  }, [userRoles]);

  // Role attribution map: permissionId -> roleName
  const permissionRoleAttribution = useMemo(() => {
    const map = new Map<string, string[]>();
    userRoles.forEach((role) => {
      role.permissionIds?.forEach((pid) => {
        const existing = map.get(pid) || [];
        existing.push(role.name);
        map.set(pid, existing);
      });
    });
    return map;
  }, [userRoles]);

  const heldPermissionSet = useMemo(
    () => new Set(heldPermissionIds),
    [heldPermissionIds],
  );
  const actorRoleIdSet = useMemo(
    () => new Set(actorRoleIds),
    [actorRoleIds],
  );

  // Interactive toggle handler for Mark / Unmark
  const handleTogglePermission = async (permId: string, permKey: string) => {
    if (toggleLockRef.current || togglingPermId !== null) {
      return;
    }

    if (!canManagePermissions && !actorIsSuperAdmin) {
      toast.error("Permission denied", {
        description: "You need roles.edit permission to update role permissions.",
      });
      return;
    }

    if (isSuperAdmin) {
      toast.info("Super Admin Global Bypass", {
        description: "Super Admin accounts have supreme root access over all permissions.",
      });
      return;
    }

    if (!selectedUser) return;

    if (userRoles.length === 0) {
      toast.error("No Security Role Assigned", {
        description: `Assign a role to ${selectedUser.email} using 'Manage Roles' before configuring permissions.`,
      });
      return;
    }

    const activeRole = activeConfiguredRole || userRoles[0];
    if (!activeRole) {
      toast.error("No active role selected.");
      return;
    }

    if (
      activeRole.isSystemRole ||
      (activeRole.key ?? "").trim().toLowerCase() === "super-admin"
    ) {
      toast.error("System Role Protected", {
        description: `Role "${activeRole.name}" is a protected system role and cannot be altered directly.`,
      });
      return;
    }

    if (!actorIsSuperAdmin && actorRoleIdSet.has(activeRole.id)) {
      toast.error("Self-role modification restricted", {
        description: "You cannot modify permissions of your own assigned role.",
      });
      return;
    }

    const currentIds = activeRole.permissionIds ? [...activeRole.permissionIds] : [];
    const isCurrentlyGranted = currentIds.includes(permId);

    if (
      !isCurrentlyGranted &&
      !actorIsSuperAdmin &&
      heldPermissionSet.size > 0 &&
      !heldPermissionSet.has(permId)
    ) {
      toast.error("Delegation Restricted", {
        description: `You cannot grant '${permKey}' because your account does not hold it.`,
      });
      return;
    }

    const nextFallbackIds = isCurrentlyGranted
      ? currentIds.filter((id) => id !== permId)
      : [...currentIds, permId];

    toggleLockRef.current = true;
    setTogglingPermId(permId);
    try {
      const updatedRole = await updateRolePermissions(
        activeRole.id,
        isCurrentlyGranted
          ? { removePermissionIds: [permId] }
          : { addPermissionIds: [permId] },
      );

      setLocalRoles((prev) =>
        prev.map((r) =>
          r.id === activeRole.id
            ? updatedRole ?? { ...r, permissionIds: nextFallbackIds }
            : r,
        ),
      );

      if (isCurrentlyGranted) {
        toast.success(`Permission Revoked: ${permKey}`, {
          description: `Unmarked from role "${activeRole.name}" for ${selectedUser.email}`,
        });
      } else {
        toast.success(`Permission Granted: ${permKey}`, {
          description: `Marked into role "${activeRole.name}" for ${selectedUser.email}`,
        });
      }

      await Promise.resolve(onRefresh?.());
    } catch (err: unknown) {
      toast.error("Permission Toggle Failed", {
        description: getErrorMessage(err, "Failed to update permissions on role."),
      });
    } finally {
      toggleLockRef.current = false;
      setTogglingPermId(null);
    }
  };

  // Unique modules in catalog
  const modulesList = useMemo(() => {
    const set = new Set<string>();
    permissions.forEach((p) => set.add(p.module));
    return Array.from(set).sort();
  }, [permissions]);

  // Group permissions by module
  const groupedPermissions = useMemo(() => {
    const groups: Record<string, PermissionCatalogItem[]> = {};

    permissions.forEach((p) => {
      // Module filter
      if (selectedModuleFilter !== "all" && p.module !== selectedModuleFilter) {
        return;
      }

      // Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesKey = p.key.toLowerCase().includes(q);
        const matchesDesc = (p.description || "").toLowerCase().includes(q);
        const matchesModule = p.module.toLowerCase().includes(q);
        const matchesAction = p.action.toLowerCase().includes(q);
        if (!matchesKey && !matchesDesc && !matchesModule && !matchesAction) {
          return;
        }
      }

      // Status filter
      const isGranted = isSuperAdmin || grantedPermissionIds.has(p._id);
      if (statusFilter === "granted" && !isGranted) return;
      if (statusFilter === "unassigned" && isGranted) return;

      if (!groups[p.module]) {
        groups[p.module] = [];
      }
      groups[p.module].push(p);
    });

    return groups;
  }, [
    permissions,
    selectedModuleFilter,
    searchQuery,
    statusFilter,
    isSuperAdmin,
    grantedPermissionIds,
  ]);

  const toggleModuleCollapse = (moduleName: string) => {
    setCollapsedModules((prev) => ({
      ...prev,
      [moduleName]: !prev[moduleName],
    }));
  };

  const totalCatalogCount = permissions.length;
  const effectiveGrantedCount = isSuperAdmin
    ? totalCatalogCount
    : permissions.filter((p) => grantedPermissionIds.has(p._id)).length;

  return (
    <div className="space-y-4">
      {/* 1. Header Toolbar: User Selector & Context Summary */}
      <div className="p-4 rounded-xl border border-border/70 bg-card shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* User Combobox / Selector */}
          <div className="space-y-1.5 flex-1 max-w-md">
            <label className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 text-indigo-500" />
              Audit Permissions For Account:
            </label>
            <div className="relative">
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full text-xs h-9 rounded-md border border-input bg-background px-3 py-1 text-foreground shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring font-medium"
              >
                {users.map((u) => {
                  const emp =
                    u.employee ?? employees.find((e) => e.userId === u.id);
                  const roleNames = roles
                    .filter((r) => u.roleIds?.includes(r.id))
                    .map((r) => r.name)
                    .join(", ");
                  return (
                    <option key={u.id} value={u.id}>
                      {u.email} {emp ? `[${emp.employeeCode} - ${emp.firstName} ${emp.lastName}]` : "[Unassigned Staff]"} ({roleNames || "No Role"})
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* Quick Metrics & Manage Roles CTA */}
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-xs text-muted-foreground">Effective Access Scope</div>
              <div className="text-sm font-bold text-foreground">
                {isSuperAdmin ? (
                  <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 justify-end">
                    <ShieldCheck className="h-4 w-4" /> 100% Full Root Bypass
                  </span>
                ) : (
                  <span>
                    {effectiveGrantedCount} / {totalCatalogCount} Permissions
                  </span>
                )}
              </div>
            </div>

            {selectedUser && onOpenAssignRole && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onOpenAssignRole(selectedUser)}
                className="text-xs h-9 border-indigo-500/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
              >
                <KeyRound className="h-3.5 w-3.5 mr-1.5" />
                Manage Roles
              </Button>
            )}
          </div>
        </div>

        {/* Selected User Identity Banner */}
        {selectedUser && (
          <div className="pt-3 border-t border-border/50 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="space-y-0.5">
              <span className="text-[11px] text-muted-foreground font-medium">User Login:</span>
              <p className="font-semibold text-foreground truncate">{selectedUser.email}</p>
            </div>
            <div className="space-y-0.5">
              <span className="text-[11px] text-muted-foreground font-medium">Linked Staff Identity:</span>
              <p className="font-semibold text-foreground">
                {linkedEmployee ? (
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {linkedEmployee.firstName} {linkedEmployee.lastName} ({linkedEmployee.employeeCode})
                  </span>
                ) : (
                  <span className="text-amber-600 dark:text-amber-400 italic">
                    Unlinked (No employee profile bound)
                  </span>
                )}
              </p>
            </div>
            <div className="space-y-0.5">
              <span className="text-[11px] text-muted-foreground font-medium">Assigned Roles:</span>
              <div className="flex flex-wrap items-center gap-1 mt-0.5">
                {userRoles.length > 0 ? (
                  userRoles.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setTargetRoleId(r.id)}
                      className={`text-[10px] px-2 py-0.5 rounded-full font-medium transition-all border ${
                        targetRoleId === r.id
                          ? "bg-indigo-600 text-white border-indigo-600 shadow-xs ring-2 ring-indigo-400/30"
                          : "bg-muted text-foreground border-border hover:border-indigo-400"
                      }`}
                      title={`Click to target "${r.name}" for permission toggles`}
                    >
                      {r.name} {targetRoleId === r.id && "✓"}
                    </button>
                  ))
                ) : (
                  <span className="text-muted-foreground italic text-[11px]">
                    No security roles assigned
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Live Interactive Action Banner */}
        {selectedUser && !isSuperAdmin && (
          <div className="mt-2 p-2.5 rounded-lg bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>
                <strong className="text-indigo-900 dark:text-indigo-200 font-semibold">
                  Interactive Permission Editor:
                </strong>{" "}
                Click the checkbox (<CheckSquare className="h-3.5 w-3.5 inline text-emerald-600 mx-0.5" /> / <Square className="h-3.5 w-3.5 inline text-muted-foreground mx-0.5" />) in any row to immediately <strong>grant (mark)</strong> or <strong>revoke (unmark)</strong> that capability for{" "}
                <Badge variant="outline" className="text-[11px] font-semibold border-indigo-400 bg-white dark:bg-background">
                  {activeConfiguredRole?.name || "Selected Role"}
                </Badge>.
              </span>
            </div>
            {userRoles.length > 1 && (
              <div className="flex items-center gap-1.5 shrink-0 text-[11px]">
                <span className="text-muted-foreground">Target Role:</span>
                <select
                  value={targetRoleId}
                  onChange={(e) => setTargetRoleId(e.target.value)}
                  className="h-7 text-xs rounded border border-indigo-300 bg-background px-1.5 font-medium"
                >
                  {userRoles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. Filters & Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search permissions by key (e.g. users.create)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-8 text-xs h-8"
          />
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          {/* Status filter */}
          <div className="flex items-center rounded-md border border-border p-0.5 bg-muted/30 text-xs">
            <button
              onClick={() => setStatusFilter("all")}
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                statusFilter === "all" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              All ({permissions.length})
            </button>
            <button
              onClick={() => setStatusFilter("granted")}
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                statusFilter === "granted" ? "bg-background text-emerald-600 shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Granted ({effectiveGrantedCount})
            </button>
            <button
              onClick={() => setStatusFilter("unassigned")}
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                statusFilter === "unassigned" ? "bg-background text-amber-600 shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Missing ({totalCatalogCount - effectiveGrantedCount})
            </button>
          </div>

          {/* Module selector */}
          <select
            value={selectedModuleFilter}
            onChange={(e) => setSelectedModuleFilter(e.target.value)}
            className="text-xs h-8 rounded-md border border-input bg-background px-2 text-foreground"
          >
            <option value="all">All Modules ({modulesList.length})</option>
            {modulesList.map((m) => (
              <option key={m} value={m}>
                {m.toUpperCase()}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 3. Granular Module-Wise Permission Matrix */}
      <div className="space-y-3">
        {Object.keys(groupedPermissions).length === 0 ? (
          <div className="p-8 text-center text-xs text-muted-foreground border border-dashed rounded-xl bg-muted/10">
            No permissions match the selected filter criteria.
          </div>
        ) : (
          Object.entries(groupedPermissions).map(([moduleName, modulePerms]) => {
            const isCollapsed = collapsedModules[moduleName];
            const grantedInModule = isSuperAdmin
              ? modulePerms.length
              : modulePerms.filter((p) => grantedPermissionIds.has(p._id)).length;

            return (
              <div
                key={moduleName}
                className="rounded-xl border border-border/70 bg-card overflow-hidden shadow-xs transition-all"
              >
                {/* Module Group Header */}
                <div
                  onClick={() => toggleModuleCollapse(moduleName)}
                  className="px-4 py-2.5 bg-muted/40 hover:bg-muted/60 flex items-center justify-between cursor-pointer border-b border-border/50 select-none transition-colors"
                >
                  <div className="flex items-center gap-2">
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    )}
                    <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Module: {moduleName}
                    </span>
                    <Badge variant="outline" className="text-[10px] py-0 px-1.5 font-mono">
                      {modulePerms.length} perms
                    </Badge>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      Coverage:{" "}
                      <strong className={grantedInModule > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}>
                        {grantedInModule} / {modulePerms.length}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Module Permissions Table */}
                {!isCollapsed && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted/20 text-muted-foreground border-b border-border/40 text-[10px] uppercase font-semibold">
                        <tr>
                          <th className="py-2 px-4 w-16 text-center">Toggle</th>
                          <th className="py-2 px-4">Action</th>
                          <th className="py-2 px-4 font-mono">Permission Key</th>
                          <th className="py-2 px-4">Description</th>
                          <th className="py-2 px-4 text-right">Attribution Source</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/30">
                        {modulePerms.map((perm) => {
                          const isGrantedByRole = grantedPermissionIds.has(perm._id);
                          const isEffective = isSuperAdmin || isGrantedByRole;
                          const attributedRoles = permissionRoleAttribution.get(perm._id) || [];
                          const isTogglingThis = togglingPermId === perm._id;

                          return (
                            <tr
                              key={perm._id}
                              className={`transition-colors ${
                                isEffective
                                  ? "bg-emerald-500/5 hover:bg-emerald-500/10"
                                  : "hover:bg-muted/30"
                              }`}
                            >
                              {/* Interactive Toggle / Status Column */}
                              <td className="py-2 px-4 text-center">
                                {isSuperAdmin ? (
                                  <span title="Super Admin Global Bypass (Permanent Full Access)">
                                    <CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400 inline" />
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={
                                      isTogglingThis ||
                                      togglingPermId !== null ||
                                      (!canManagePermissions && !actorIsSuperAdmin) ||
                                      userRoles.length === 0 ||
                                      Boolean(
                                        activeConfiguredRole?.isSystemRole ||
                                          activeConfiguredRole?.key === "super-admin" ||
                                          (!actorIsSuperAdmin &&
                                            activeConfiguredRole?.id &&
                                            actorRoleIdSet.has(activeConfiguredRole.id)),
                                      )
                                    }
                                    onClick={() => handleTogglePermission(perm._id, perm.key)}
                                    className={`p-1 rounded-md transition-all inline-flex items-center justify-center cursor-pointer hover:scale-110 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed ${
                                      isGrantedByRole
                                        ? "text-emerald-600 hover:text-emerald-700 bg-emerald-100/60 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700 shadow-xs"
                                        : "text-muted-foreground/60 hover:text-indigo-600 bg-muted/30 hover:bg-muted border border-border"
                                    }`}
                                    title={
                                      userRoles.length === 0
                                        ? "Assign a role first using 'Manage Roles'"
                                        : activeConfiguredRole?.isSystemRole
                                        ? "Protected System Role"
                                        : isGrantedByRole
                                        ? `Click to REVOKE (Unmark) '${perm.key}' from ${activeConfiguredRole?.name}`
                                        : `Click to GRANT (Mark) '${perm.key}' to ${activeConfiguredRole?.name}`
                                    }
                                  >
                                    {isTogglingThis ? (
                                      <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                                    ) : isGrantedByRole ? (
                                      <CheckSquare className="h-4 w-4 fill-emerald-600/15" />
                                    ) : (
                                      <Square className="h-4 w-4" />
                                    )}
                                  </button>
                                )}
                              </td>

                              {/* Action Column */}
                              <td className="py-2 px-4">
                                <Badge
                                  variant="outline"
                                  className="text-[10px] py-0 px-1.5 font-semibold capitalize bg-background"
                                >
                                  {perm.action}
                                </Badge>
                              </td>

                              {/* Key Column */}
                              <td className="py-2 px-4 font-mono text-[11px] font-medium text-foreground">
                                {perm.key}
                              </td>

                              {/* Description Column */}
                              <td className="py-2 px-4 text-muted-foreground text-[11px]">
                                {perm.description || `Grants capability to ${perm.action} ${perm.module} entities.`}
                              </td>

                              {/* Attribution Column */}
                              <td className="py-2 px-4 text-right">
                                {isSuperAdmin ? (
                                  <Badge variant="purple" className="text-[10px] py-0 px-1.5 font-semibold">
                                    Super Admin Global Bypass
                                  </Badge>
                                ) : attributedRoles.length > 0 ? (
                                  <div className="flex flex-wrap gap-1 justify-end">
                                    {attributedRoles.map((rName) => (
                                      <Badge
                                        key={rName}
                                        variant="default"
                                        className="text-[10px] py-0 px-1.5 bg-indigo-600 hover:bg-indigo-600"
                                      >
                                        Inherited via {rName}
                                      </Badge>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-[10px] text-muted-foreground/60 italic">
                                    Not Permitted
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
