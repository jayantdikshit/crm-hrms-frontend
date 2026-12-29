"use client";

import React, { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { assignUserRoles } from "../dashboardService";
import {
  getRoleScopeHint,
  isBusinessHeadRoleKey,
  isSuperAdminRoleKey,
  orderRolesForAssignment,
} from "../roleOptions";
import type { UserItem, RoleItem } from "../types";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { ShieldCheck, UserCheck, Loader2, Search, Lock } from "lucide-react";

interface AssignRoleModalProps {
  isOpen: boolean;
  onClose: () => void;
  users: UserItem[];
  roles: RoleItem[];
  initialUserId?: string;
  onSuccess?: () => void;
}

export function AssignRoleModal({
  isOpen,
  onClose,
  users,
  roles,
  initialUserId,
  onSuccess,
}: AssignRoleModalProps) {
  const queryClient = useQueryClient();
  const [selectedUserId, setSelectedUserId] = useState<string>(
    initialUserId || users[0]?.id || "",
  );
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [roleSearch, setRoleSearch] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Sync target user only when opening modal or changing initialUserId prop (never overwrite manual user switch)
  React.useEffect(() => {
    if (!isOpen) return;
    setRoleSearch("");
    if (initialUserId) {
      setSelectedUserId(initialUserId);
    } else if (users.length > 0) {
      setSelectedUserId((prev) =>
        prev && users.some((u) => u.id === prev) ? prev : users[0].id,
      );
    }
  }, [isOpen, initialUserId, users]);

  // Sync role selection whenever target user changes
  React.useEffect(() => {
    if (!isOpen) return;
    const u = users.find((x) => x.id === selectedUserId);
    setSelectedRoleIds(u?.roleIds || []);
  }, [isOpen, selectedUserId, users]);

  const targetUser = useMemo(
    () => users.find((u) => u.id === selectedUserId),
    [users, selectedUserId],
  );

  const bhRole = useMemo(
    () => roles.find((r) => isBusinessHeadRoleKey(r)),
    [roles],
  );

  const existingActiveBh = useMemo(() => {
    if (!bhRole) return undefined;
    return users.find(
      (u) =>
        u.id !== selectedUserId &&
        u.status === "active" &&
        u.roleIds?.includes(bhRole.id),
    );
  }, [bhRole, selectedUserId, users]);

  const orderedVisibleRoles = useMemo(() => {
    const query = roleSearch.trim().toLowerCase();
    return orderRolesForAssignment(roles).filter((r) => {
      const isHeld = selectedRoleIds.includes(r.id);
      if (r.isActive === false && !isHeld) {
        return false;
      }
      if (!query) return true;
      return (
        r.name.toLowerCase().includes(query) ||
        r.key.toLowerCase().includes(query)
      );
    });
  }, [roles, roleSearch, selectedRoleIds]);

  const handleToggleRole = (role: RoleItem) => {
    if (isSuperAdminRoleKey(role)) {
      return;
    }
    if (role.isActive === false && !selectedRoleIds.includes(role.id)) {
      return;
    }
    setSelectedRoleIds((prev) =>
      prev.includes(role.id)
        ? prev.filter((id) => id !== role.id)
        : [...prev, role.id],
    );
  };

  const handleSave = async () => {
    if (!selectedUserId) {
      toast.error("Please select a target user.");
      return;
    }

    if (!targetUser) return;

    if (
      bhRole &&
      selectedRoleIds.includes(bhRole.id) &&
      targetUser.status === "active" &&
      existingActiveBh
    ) {
      toast.error("Single Active Business Head Conflict", {
        description: `${existingActiveBh.email} is currently the active Business Head. Deactivate or reassign them first.`,
      });
      return;
    }

    setIsSaving(true);
    try {
      await assignUserRoles(selectedUserId, selectedRoleIds);
      toast.success("Roles Assigned Successfully", {
        description: `Updated privileges for ${targetUser.email}`,
      });
      await Promise.all([
        ...(onSuccess
          ? []
          : [
              queryClient.invalidateQueries({ queryKey: ["rbac-users"] }),
              queryClient.invalidateQueries({ queryKey: ["rbac-roles"] }),
            ]),
        queryClient.invalidateQueries({
          queryKey: ["system-roles", "transfer-modal"],
        }),
        queryClient.invalidateQueries({ queryKey: ["employees"] }),
        queryClient.invalidateQueries({ queryKey: ["sales-hierarchy"] }),
      ]);
      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      toast.error("Role Assignment Failed", {
        description: getErrorMessage(err, "Only Super Admins can assign roles."),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const bhSelected = Boolean(bhRole && selectedRoleIds.includes(bhRole.id));

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Assign System Roles (Super Admin Exclusive)"
      description="Manage role privileges for organization users. Enforced with cryptographic audit logging."
      className="max-w-xl"
    >
      <div className="space-y-4">
        {/* User Selector */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
            <UserCheck className="h-3.5 w-3.5 text-primary" /> Target User:
          </label>
          <select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.email} ({u.status})
              </option>
            ))}
          </select>
        </div>

        {/* Roles Selection */}
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-600" /> Assignable Roles ({orderedVisibleRoles.length}):
            </label>
            <div className="relative sm:w-52">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2" />
              <Input
                value={roleSearch}
                onChange={(e) => setRoleSearch(e.target.value)}
                placeholder="Search roles..."
                className="h-7 pl-7 text-xs"
              />
            </div>
          </div>

          {(bhSelected || existingActiveBh) && bhRole && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
              <span className="font-semibold">Single Active Business Head Policy:</span>{" "}
              {existingActiveBh
                ? `${existingActiveBh.email} currently holds the single active Business Head slot.`
                : "Only one active user may hold the Business Head role across the organization."}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto p-1">
            {orderedVisibleRoles.map((r) => {
              const isChecked = selectedRoleIds.includes(r.id);
              const isLockedSuperAdmin = isSuperAdminRoleKey(r);
              const isInactive = r.isActive === false;
              const scopeHint = getRoleScopeHint(r.key);

              return (
                <div
                  key={r.id}
                  onClick={() => handleToggleRole(r)}
                  className={`p-3 rounded-lg border transition-all flex items-start gap-2.5 ${
                    isLockedSuperAdmin
                      ? "border-border/60 bg-muted/40 opacity-80 cursor-not-allowed"
                      : isChecked
                        ? "border-primary bg-primary/5 shadow-xs cursor-pointer"
                        : "border-border hover:border-border/80 bg-card cursor-pointer"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    disabled={isLockedSuperAdmin}
                    onChange={() => {}}
                    className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-semibold text-foreground truncate">
                        {r.name}
                      </span>
                      {isLockedSuperAdmin && (
                        <Badge variant="outline" className="text-[10px] py-0 px-1 gap-0.5">
                          <Lock className="h-2.5 w-2.5" /> Exclusive
                        </Badge>
                      )}
                      {r.isSystemRole && !isLockedSuperAdmin && (
                        <Badge variant="outline" className="text-[10px] py-0 px-1">
                          System
                        </Badge>
                      )}
                      {isInactive && (
                        <Badge variant="destructive" className="text-[10px] py-0 px-1">
                          Inactive
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                      Key: {r.key}
                    </p>
                    {scopeHint && (
                      <p className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium mt-0.5">
                        Scope: {scopeHint}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
            {orderedVisibleRoles.length === 0 && (
              <p className="col-span-2 py-6 text-center text-xs text-muted-foreground">
                No matching roles found.
              </p>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex justify-end gap-2.5 pt-3 border-t border-border">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleSave} disabled={isSaving}>
            {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
            Save Role Assignment
          </Button>
        </div>
      </div>
    </Modal>
  );
}
