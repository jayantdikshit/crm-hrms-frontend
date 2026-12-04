"use client";

import React, { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { assignUserRoles } from "../dashboardService";
import type { UserItem, RoleItem } from "../types";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { ShieldCheck, UserCheck, Loader2 } from "lucide-react";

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
  const [selectedUserId, setSelectedUserId] = useState<string>(
    initialUserId || users[0]?.id || ""
  );
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  // Sync selected roles when user selection or initialUserId changes
  React.useEffect(() => {
    if (initialUserId) {
      setSelectedUserId(initialUserId);
      const u = users.find((x) => x.id === initialUserId);
      if (u) {
        setSelectedRoleIds(u.roleIds || []);
      }
    } else if (selectedUserId) {
      const u = users.find((x) => x.id === selectedUserId);
      if (u) {
        setSelectedRoleIds(u.roleIds || []);
      }
    } else if (users.length > 0) {
      setSelectedUserId(users[0].id);
      setSelectedRoleIds(users[0].roleIds || []);
    }
  }, [initialUserId, selectedUserId, users]);

  const handleToggleRole = (roleId: string) => {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId)
        ? prev.filter((id) => id !== roleId)
        : [...prev, roleId]
    );
  };

  const handleSave = async () => {
    if (!selectedUserId) {
      toast.error("Please select a target user.");
      return;
    }

    const targetUser = users.find((u) => u.id === selectedUserId);
    if (!targetUser) return;

    setIsSaving(true);
    try {
      await assignUserRoles(selectedUserId, selectedRoleIds);
      toast.success("Roles Assigned Successfully", {
        description: `Updated privileges for ${targetUser.email}`,
      });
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

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Assign System Roles (Super Admin Exclusive)"
      description="Manage role privileges for organization users. Enforced with cryptographic audit logging."
      className="max-w-xl"
    >
      <div className="space-y-5">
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
          <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-brand-600" /> Assignable Roles:
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto p-1">
            {roles.map((r) => {
              const isChecked = selectedRoleIds.includes(r.id);
              return (
                <div
                  key={r.id}
                  onClick={() => handleToggleRole(r.id)}
                  className={`p-3 rounded-lg border cursor-pointer transition-all flex items-start gap-2.5 ${
                    isChecked
                      ? "border-primary bg-primary/5 shadow-xs"
                      : "border-border hover:border-border/80 bg-card"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => {}}
                    className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-foreground truncate">
                        {r.name}
                      </span>
                      {r.isSystemRole && (
                        <Badge variant="outline" className="text-[10px] py-0 px-1">
                          System
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                      Key: {r.key}
                    </p>
                  </div>
                </div>
              );
            })}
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
