"use client";

import React, { useState, useMemo } from "react";
import {
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  Shield,
  KeyRound,
  Loader2,
  Pencil,
  AlertTriangle,
  History,
} from "lucide-react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  createRole,
  updateRoleDetails,
  toggleRoleStatus,
  deleteRole,
  getGovernanceAuditLogs,
  type AuditLogRecord,
} from "../dashboardService";
import type { PermissionCatalogItem, RoleItem } from "../types";

interface RoleManagerPanelProps {
  roles: RoleItem[];
  permissions: PermissionCatalogItem[];
  onRefresh?: () => void;
}

const ROLE_SCOPE_MAP: Record<string, string> = {
  "super-admin": "ORGANIZATION",
  admin: "ORGANIZATION",
  "hr-manager": "ORGANIZATION (HR)",
  hr: "ORGANIZATION (HR)",
  finance: "ORGANIZATION",
  "sales-head": "SALES_DEPARTMENT",
  "sales-manager": "TEAM",
  "sales-executive": "SELF",
};

const SENSITIVE_ADMIN_PREFIXES = ["roles.", "users.", "audit_logs."];
const CONFIDENTIAL_HR_PREFIXES = ["payroll.", "salary.", "employee.salaries.", "payslips.", "tax."];

export function RoleManagerPanel({ roles, permissions, onRefresh }: RoleManagerPanelProps) {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleItem | null>(null);
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [description, setDescription] = useState("");
  const [selectedPermIds, setSelectedPermIds] = useState<string[]>([]);
  const [permFilter, setPermFilter] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const permByIdMap = useMemo(() => {
    const map = new Map<string, PermissionCatalogItem>();
    permissions.forEach((p) => map.set(p._id, p));
    return map;
  }, [permissions]);

  const getExcessivePrivilegeFlags = (role: RoleItem): string[] => {
    if (role.key === "super-admin" || role.isSystemRole) return [];
    const keys = (role.permissionIds || [])
      .map((id) => permByIdMap.get(id)?.key || "")
      .filter(Boolean);

    const flags: string[] = [];
    const isSalesRole = role.key.startsWith("sales-");
    if (keys.some((k) => SENSITIVE_ADMIN_PREFIXES.some((p) => k.startsWith(p)) && k !== "roles.view")) {
      flags.push("Holds administrative role/user permissions");
    }
    if (isSalesRole && keys.some((k) => CONFIDENTIAL_HR_PREFIXES.some((p) => k.startsWith(p)))) {
      flags.push("Sales role has confidential HR/payroll permissions");
    }
    if (role.key === "sales-executive" && (keys.includes("leads.delete") || keys.includes("leads.assign") || keys.includes("leads.bulk_assign"))) {
      flags.push("Sales Executive holds privileged assign/delete capabilities");
    }
    if (role.key === "sales-manager" && keys.includes("leads.delete")) {
      flags.push("Sales Manager holds lead deletion permission");
    }
    return flags;
  };

  const openCreateModal = () => {
    setEditingRole(null);
    setName("");
    setKey("");
    setDescription("");
    setSelectedPermIds([]);
    setPermFilter("");
    setIsCreateOpen(true);
  };

  const openEditModal = (role: RoleItem) => {
    setEditingRole(role);
    setName(role.name);
    setKey(role.key);
    setDescription(role.description || "");
    setSelectedPermIds(role.permissionIds ? [...role.permissionIds] : []);
    setPermFilter("");
    setIsCreateOpen(true);
  };

  const openHistoryModal = async () => {
    setIsHistoryOpen(true);
    setLoadingLogs(true);
    try {
      const logs = await getGovernanceAuditLogs({ targetModel: "Role,User", limit: 40 });
      setAuditLogs(logs);
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (!editingRole) {
      setKey(
        val
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
      );
    }
  };

  const togglePerm = (id: string) => {
    setSelectedPermIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedPermIds.length === 0) {
      toast.warning("Select at least one permission for the role.");
      return;
    }
    setSaving(true);
    try {
      if (editingRole) {
        await updateRoleDetails(editingRole.id, {
          name: name.trim(),
          description: description.trim() || undefined,
          permissionIds: selectedPermIds,
        });
        toast.success("Role updated successfully");
      } else {
        await createRole({
          name: name.trim(),
          key: key.trim(),
          description: description.trim() || undefined,
          permissionIds: selectedPermIds,
        });
        toast.success("Role created successfully");
      }
      setIsCreateOpen(false);
      setEditingRole(null);
      setName("");
      setKey("");
      setDescription("");
      setSelectedPermIds([]);
      onRefresh?.();
    } catch (err: unknown) {
      toast.error(editingRole ? "Failed to update role" : "Failed to create role", {
        description: getErrorMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (role: RoleItem) => {
    setBusyId(role.id);
    try {
      await toggleRoleStatus(role.id, role.isActive === false);
      toast.success(`Role ${role.isActive === false ? "activated" : "deactivated"}`);
      onRefresh?.();
    } catch (err: unknown) {
      toast.error("Failed to update role status", { description: getErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (role: RoleItem) => {
    if (!confirm(`Delete custom role "${role.name}"?`)) return;
    setBusyId(role.id);
    try {
      await deleteRole(role.id);
      toast.success("Role deleted cleanly");
      onRefresh?.();
    } catch (err: unknown) {
      toast.error("Failed to delete role", { description: getErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  };

  const filteredPerms = permissions.filter((p) => {
    if (!permFilter.trim()) return true;
    const q = permFilter.toLowerCase();
    return p.key.toLowerCase().includes(q) || p.module.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-muted-foreground">
          Create, edit, activate/deactivate, or audit Sales, HR, and custom RBAC roles. System role (<code>super-admin</code>) is protected.
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={openHistoryModal} className="gap-1.5 text-xs">
            <History className="h-3.5 w-3.5" /> Audit History
          </Button>
          <Button size="sm" onClick={openCreateModal} className="gap-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" /> Create Role
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {roles.map((r) => {
          const active = r.isActive !== false;
          const isSystem = Boolean(r.isSystemRole || r.key === "super-admin");
          const busy = busyId === r.id;
          const scopeLabel = ROLE_SCOPE_MAP[r.key] || "CUSTOM / SELF";
          const privilegeWarnings = getExcessivePrivilegeFlags(r);

          return (
            <div key={r.id} className="p-3.5 rounded-xl border border-border/70 bg-card space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-xs flex items-center gap-1.5 flex-wrap">
                    <Shield className="h-3.5 w-3.5 text-indigo-600" />
                    {r.name}
                    {isSystem && <Badge variant="purple" className="text-[10px]">System</Badge>}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                    <span className="text-[11px] font-mono text-muted-foreground">{r.key}</span>
                    <Badge variant="outline" className="text-[9px] py-0 px-1 font-mono">
                      Scope: {scopeLabel}
                    </Badge>
                  </div>
                </div>
                <Badge variant={active ? "success" : "secondary"} className="text-[10px]">
                  {active ? "Active" : "Inactive"}
                </Badge>
              </div>
              {r.description && <p className="text-[11px] text-muted-foreground">{r.description}</p>}
              {privilegeWarnings.length > 0 && (
                <div className="rounded-md bg-amber-500/10 border border-amber-500/30 px-2 py-1 text-[10px] text-amber-700 dark:text-amber-300 flex items-start gap-1.5">
                  <AlertTriangle className="h-3 w-3 shrink-0 mt-0.5" />
                  <span>{privilegeWarnings[0]}</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-2 border-t border-border/50 text-[11px]">
                <span className="flex items-center gap-1 text-muted-foreground font-medium">
                  <KeyRound className="h-3 w-3 text-emerald-500" />
                  {r.permissionIds?.length ?? 0} Permissions
                </span>
                {!isSystem && (
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => openEditModal(r)}
                      className="h-6 px-1.5 text-indigo-600"
                      title="Edit Role & Permission Matrix"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => handleToggleStatus(r)}
                      className="h-6 px-1.5"
                      title={active ? "Deactivate Role" : "Activate Role"}
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : active ? (
                        <XCircle className="h-3.5 w-3.5 text-rose-500" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => handleDelete(r)}
                      className="h-6 px-1.5 text-rose-600"
                      title="Delete Custom Role"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Modal
        isOpen={isCreateOpen}
        onClose={() => {
          setIsCreateOpen(false);
          setEditingRole(null);
        }}
        title={editingRole ? `Edit Role: ${editingRole.name}` : "Create Custom RBAC Role"}
        description={
          editingRole
            ? "Update role metadata and fine-grained permission matrix dynamically."
            : "Assign exact granular backend permissions to a new role."
        }
        className="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Role Name"
              required
              placeholder="e.g. Sales Head"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
            />
            <Input
              label="Role Key (lowercase slug)"
              required
              disabled={Boolean(editingRole)}
              placeholder="e.g. sales-head"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
          </div>
          <Input
            label="Description"
            placeholder="Department-scoped sales leadership..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold">
                Assigned Permissions ({selectedPermIds.length} selected) *
              </label>
              <Input
                placeholder="Filter permissions..."
                value={permFilter}
                onChange={(e) => setPermFilter(e.target.value)}
                className="h-7 w-48 text-xs"
              />
            </div>
            <div className="max-h-56 overflow-y-auto rounded-lg border border-border p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
              {filteredPerms.map((p) => (
                <label key={p._id} className="flex items-center gap-2 p-1 rounded hover:bg-muted/40 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedPermIds.includes(p._id)}
                    onChange={() => togglePerm(p._id)}
                  />
                  <span className="font-mono text-[11px]">{p.key}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : editingRole ? "Save Role Changes" : "Create Role"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        title="Role & Permission Governance Audit Trail"
        description="Immutable audit events recording role updates, permission grants/revocations, and user role assignments."
        className="max-w-3xl"
      >
        <div className="max-h-96 overflow-y-auto space-y-2">
          {loadingLogs ? (
            <div className="py-8 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading audit history...
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              No governance audit events recorded yet.
            </div>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="p-2.5 rounded-lg border border-border/60 bg-muted/20 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {log.action}
                    </Badge>
                    <span className="font-medium text-foreground">
                      {log.targetModel} {log.targetId ? `#${log.targetId.slice(-6)}` : ""}
                    </span>
                  </div>
                  <span className="text-[10px] text-muted-foreground">
                    {log.createdAt ? new Date(log.createdAt).toLocaleString() : ""}
                  </span>
                </div>
                <div className="text-[11px] text-muted-foreground font-mono break-all">
                  Actor: {log.actorId || "System"} • {JSON.stringify(log.details)}
                </div>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
}
