"use client";

import React, { useState, useMemo, useRef } from "react";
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
import { ConfirmActionModal } from "@/components/ui/confirm-modal";
import {
  computeRolePermissionDiff,
  createRole,
  updateRoleDetails,
  RoleUpdatePartialError,
  toggleRoleStatus,
  deleteRole,
  getGovernanceAuditLogs,
  type AuditLogRecord,
} from "../dashboardService";
import {
  grantsCrmWorkspaceAccess,
  groupPermissionsByCategory,
} from "../rolePermissionGroups";
import type { PermissionCatalogItem, RoleItem } from "../types";

interface RoleManagerPanelProps {
  roles: RoleItem[];
  permissions: PermissionCatalogItem[];
  onRefresh?: () => void | Promise<void>;
  canCreate?: boolean;
  canEdit?: boolean;
  canManagePermissions?: boolean;
  canDelete?: boolean;
  isSuperAdmin?: boolean;
  actorRoleIds?: string[];
  heldPermissionIds?: string[];
}

const ROLE_SCOPE_MAP: Record<string, string> = {
  "super-admin": "ORGANIZATION",
  admin: "ORGANIZATION",
  "hr-manager": "ORGANIZATION (HR)",
  hr_manager: "ORGANIZATION (HR)",
  hr: "ORGANIZATION (HR)",
  finance: "ORGANIZATION",
  "business-head": "SALES_ORGANIZATION",
  business_head: "SALES_ORGANIZATION",
  "sales-head": "SALES_DEPARTMENT",
  sales_head: "SALES_DEPARTMENT",
  "sales-manager": "TEAM",
  sales_manager: "TEAM",
  "sales-executive": "SELF",
  sales_executive: "SELF",
};

const SENSITIVE_ADMIN_PREFIXES = ["roles.", "permissions.", "users.", "audit_logs."];
const PROTECTED_GOVERNANCE_KEYS = new Set(["attendance.resolve_all"]);
const CONFIDENTIAL_HR_PREFIXES = ["payroll.", "salary.", "employee.salaries.", "payslips.", "tax."];

function isProtectedGovernanceKey(key: string): boolean {
  const lower = key.trim().toLowerCase();
  return (
    SENSITIVE_ADMIN_PREFIXES.some((p) => lower.startsWith(p)) ||
    PROTECTED_GOVERNANCE_KEYS.has(lower)
  );
}

export function RoleManagerPanel({
  roles,
  permissions,
  onRefresh,
  canCreate = true,
  canEdit = true,
  canManagePermissions = true,
  canDelete = true,
  isSuperAdmin = false,
  actorRoleIds = [],
  heldPermissionIds = [],
}: RoleManagerPanelProps) {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleItem | null>(null);
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [description, setDescription] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [selectedPermIds, setSelectedPermIds] = useState<string[]>([]);
  const [permFilter, setPermFilter] = useState("");
  const [saving, setSaving] = useState(false);
  const submitLockRef = useRef(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [confirmDeleteRole, setConfirmDeleteRole] = useState<RoleItem | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const permByIdMap = useMemo(() => {
    const map = new Map<string, PermissionCatalogItem>();
    permissions.forEach((p) => map.set(p._id, p));
    return map;
  }, [permissions]);

  const getExcessivePrivilegeFlags = (role: RoleItem): string[] => {
    const normalizedRoleKey = (role.key ?? "").trim().toLowerCase();
    if (normalizedRoleKey === "super-admin" || role.isSystemRole) return [];
    const keys = (role.permissionIds || [])
      .map((id) => (permByIdMap.get(id)?.key || "").trim().toLowerCase())
      .filter(Boolean);

    const flags: string[] = [];
    const isSalesRole =
      normalizedRoleKey.startsWith("sales-") ||
      normalizedRoleKey.startsWith("sales_") ||
      normalizedRoleKey === "business-head" ||
      normalizedRoleKey === "business_head";
    if (
      keys.some(
        (k) =>
          isProtectedGovernanceKey(k) &&
          k !== "roles.view",
      )
    ) {
      flags.push("Holds administrative role/user permissions");
    }
    if (isSalesRole && keys.some((k) => CONFIDENTIAL_HR_PREFIXES.some((p) => k.startsWith(p)))) {
      flags.push("Sales role has confidential HR/payroll permissions");
    }
    if (
      (normalizedRoleKey === "sales-executive" || normalizedRoleKey === "sales_executive") &&
      (keys.includes("leads.delete") || keys.includes("leads.assign") || keys.includes("leads.bulk_assign"))
    ) {
      flags.push("Sales Executive holds privileged assign/delete capabilities");
    }
    if (
      (normalizedRoleKey === "sales-manager" || normalizedRoleKey === "sales_manager") &&
      keys.includes("leads.delete")
    ) {
      flags.push("Sales Manager holds lead deletion permission");
    }
    return flags;
  };

  const heldPermissionSet = useMemo(
    () => new Set(heldPermissionIds),
    [heldPermissionIds],
  );
  const actorRoleIdSet = useMemo(
    () => new Set(actorRoleIds),
    [actorRoleIds],
  );

  const canDelegatePermission = (perm: PermissionCatalogItem): boolean => {
    if (isSuperAdmin) return true;
    if (isProtectedGovernanceKey(perm.key)) return false;
    if (heldPermissionSet.size > 0 && !heldPermissionSet.has(perm._id)) {
      return false;
    }
    return true;
  };

  const roleHasProtectedPermissions = (role: RoleItem): boolean => {
    return (role.permissionIds || []).some((pid) => {
      const p = permByIdMap.get(pid);
      return p ? isProtectedGovernanceKey(p.key) : false;
    });
  };

  const canModifyTargetRole = (role: RoleItem): boolean => {
    if (role.isSystemRole || (role.key ?? "").trim().toLowerCase() === "super-admin") {
      return false;
    }
    if (isSuperAdmin) return true;
    if (actorRoleIdSet.has(role.id)) return false;
    if (roleHasProtectedPermissions(role)) return false;
    return true;
  };

  const openCreateModal = () => {
    if (!canCreate) {
      toast.error("Permission denied", {
        description: "You need roles.create permission to create custom roles.",
      });
      return;
    }
    setEditingRole(null);
    setName("");
    setKey("");
    setDescription("");
    setIsDefault(false);
    setSelectedPermIds([]);
    setPermFilter("");
    setIsCreateOpen(true);
  };

  const openEditModal = (role: RoleItem) => {
    if (role.isSystemRole || role.key === "super-admin") {
      toast.error("System Role Protected", {
        description: `Role "${role.name}" cannot be modified.`,
      });
      return;
    }
    if (!canModifyTargetRole(role)) {
      toast.error("Restricted Role", {
        description:
          "Only Super Admin can modify your own assigned role or roles holding protected governance permissions.",
      });
      return;
    }
    setEditingRole(role);
    setName(role.name);
    setKey(role.key);
    setDescription(role.description || "");
    setIsDefault(Boolean(role.isDefault));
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
    if (submitLockRef.current || saving) {
      return;
    }
    if (selectedPermIds.length === 0) {
      toast.warning("Select at least one permission for the role.");
      return;
    }

    const trimmedName = name.trim();
    const trimmedDescription = description.trim();
    if (!trimmedName) {
      toast.warning("Role name is required.");
      return;
    }

    if (editingRole) {
      if (
        editingRole.isSystemRole ||
        (editingRole.key ?? "").trim().toLowerCase() === "super-admin"
      ) {
        toast.error("System Role Protected", {
          description: `Role "${editingRole.name}" cannot be modified.`,
        });
        return;
      }

      const originalDescription = (editingRole.description || "").trim();
      const nameChanged = trimmedName !== editingRole.name;
      const descriptionChanged = trimmedDescription !== originalDescription;
      const isDefaultChanged = isDefault !== Boolean(editingRole.isDefault);
      const originalPermIds = editingRole.permissionIds || [];
      const permDiff = computeRolePermissionDiff(
        originalPermIds,
        selectedPermIds,
      );

      if (!nameChanged && !descriptionChanged && !isDefaultChanged && !permDiff.hasChanges) {
        toast.info("No changes to save");
        return;
      }

      if (isDefault && editingRole.isActive === false) {
        toast.warning("Inactive roles cannot be set as the default employee role.");
        return;
      }

      submitLockRef.current = true;
      setSaving(true);
      try {
        await updateRoleDetails(editingRole.id, {
          ...(nameChanged ? { name: trimmedName } : {}),
          ...(descriptionChanged ? { description: trimmedDescription } : {}),
          ...(isDefaultChanged ? { isDefault } : {}),
          ...(permDiff.hasChanges
            ? {
                permissionIds: selectedPermIds,
                originalPermissionIds: originalPermIds,
              }
            : {}),
        });

        const hasMetaChanges = nameChanged || descriptionChanged || isDefaultChanged;
        if (hasMetaChanges && permDiff.hasChanges) {
          toast.success("Role details and permissions updated", {
            description: `+${permDiff.addPermissionIds.length} added, -${permDiff.removePermissionIds.length} removed`,
          });
        } else if (permDiff.hasChanges) {
          toast.success("Role permissions updated", {
            description: `+${permDiff.addPermissionIds.length} added, -${permDiff.removePermissionIds.length} removed`,
          });
        } else {
          toast.success("Role details updated");
        }

        await Promise.resolve(onRefresh?.());
        setIsCreateOpen(false);
        setEditingRole(null);
        setName("");
        setKey("");
        setDescription("");
        setIsDefault(false);
        setSelectedPermIds([]);
      } catch (err: unknown) {
        if (err instanceof RoleUpdatePartialError) {
          toast.error("Partial update — some changes failed", {
            description: `${err.message} Refreshing latest role data...`,
          });
          await Promise.resolve(onRefresh?.());
          setIsCreateOpen(false);
          setEditingRole(null);
        } else {
          toast.error("Failed to update role", {
            description: getErrorMessage(err),
          });
        }
      } finally {
        submitLockRef.current = false;
        setSaving(false);
      }
      return;
    }

    submitLockRef.current = true;
    setSaving(true);
    try {
      await createRole({
        name: trimmedName,
        key: key.trim(),
        description: trimmedDescription || undefined,
        permissionIds: selectedPermIds,
        ...(isDefault ? { isDefault: true } : {}),
      });
      toast.success("Role created successfully");
      await Promise.resolve(onRefresh?.());
      setIsCreateOpen(false);
      setEditingRole(null);
      setName("");
      setKey("");
      setDescription("");
      setIsDefault(false);
      setSelectedPermIds([]);
    } catch (err: unknown) {
      toast.error("Failed to create role", {
        description: getErrorMessage(err),
      });
    } finally {
      submitLockRef.current = false;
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

  const handleDelete = (role: RoleItem) => {
    setConfirmDeleteRole(role);
  };

  const executeDeleteRole = async () => {
    if (!confirmDeleteRole) return;
    const role = confirmDeleteRole;
    setBusyId(role.id);
    try {
      await deleteRole(role.id);
      toast.success("Role deleted cleanly");
      setConfirmDeleteRole(null);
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

  const groupedPerms = useMemo(
    () => groupPermissionsByCategory(filteredPerms),
    [filteredPerms],
  );

  const selectedCrmAccessPermCount = useMemo(
    () =>
      selectedPermIds.reduce((count, id) => {
        const p = permByIdMap.get(id);
        return p && grantsCrmWorkspaceAccess(p.key) ? count + 1 : count;
      }, 0),
    [selectedPermIds, permByIdMap],
  );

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
          {canCreate && (
            <Button size="sm" onClick={openCreateModal} className="gap-1.5 text-xs">
              <Plus className="h-3.5 w-3.5" /> Create Role
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {roles.map((r) => {
          const active = r.isActive !== false;
          const isSystem = Boolean(r.isSystemRole || r.key === "super-admin");
          const canModifyThisRole = canModifyTargetRole(r);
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
                    {r.isDefault && (
                      <Badge variant="info" className="text-[10px]">
                        Default Employee Role
                      </Badge>
                    )}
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
              {(() => {
                const roleCrmCount = (r.permissionIds || []).reduce((acc, pid) => {
                  const p = permByIdMap.get(pid);
                  return p && grantsCrmWorkspaceAccess(p.key) ? acc + 1 : acc;
                }, 0);
                if (roleCrmCount === 0 || isSystem) return null;
                return (
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant="purple"
                      className="text-[10px] font-medium"
                    >
                      Unlocks CRM Workspace ({roleCrmCount})
                    </Badge>
                  </div>
                );
              })()}
              <div className="flex items-center justify-between pt-2 border-t border-border/50 text-[11px]">
                <span className="flex items-center gap-1 text-muted-foreground font-medium">
                  <KeyRound className="h-3 w-3 text-emerald-500" />
                  {r.permissionIds?.length ?? 0} Permissions
                </span>
                {!isSystem && (canEdit || canManagePermissions || canDelete) && (
                  <div className="flex items-center gap-1">
                    {(canEdit || canManagePermissions) && canModifyThisRole && (
                      <>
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
                        {canEdit && (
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
                        )}
                      </>
                    )}
                    {canDelete && canModifyThisRole && (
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
                    )}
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
              disabled={Boolean(editingRole && !canEdit)}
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
            disabled={Boolean(editingRole && !canEdit)}
            placeholder="Department-scoped sales leadership..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="rounded-lg border border-border/80 bg-muted/20 p-2.5 space-y-1">
            <label
              className={`flex items-start gap-2 text-xs ${
                editingRole && !canEdit
                  ? "opacity-60 cursor-not-allowed"
                  : "cursor-pointer"
              }`}
            >
              <input
                type="checkbox"
                className="mt-0.5"
                disabled={Boolean(editingRole && !canEdit)}
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
              />
              <span>
                <strong className="text-foreground">
                  Set as Default Employee Role (isDefault)
                </strong>
                <span className="block text-[11px] text-muted-foreground mt-0.5">
                  Automatically assigned when invited employees accept an onboarding
                  invitation. Only one active role can be default at a time.
                </span>
              </span>
            </label>
            {isDefault &&
              (() => {
                const otherDefault = roles.find(
                  (r) => r.isDefault && r.id !== editingRole?.id,
                );
                if (!otherDefault) return null;
                return (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 pl-5">
                    Saving will replace <strong>{otherDefault.name}</strong> as the
                    default employee role.
                  </p>
                );
              })()}
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <label className="text-xs font-semibold">
                  Assigned Permissions ({selectedPermIds.length} selected) *
                </label>
                {selectedCrmAccessPermCount > 0 && (
                  <Badge variant="purple" className="text-[10px]">
                    Grants CRM Workspace ({selectedCrmAccessPermCount})
                  </Badge>
                )}
              </div>
              <Input
                placeholder="Filter permissions..."
                value={permFilter}
                onChange={(e) => setPermFilter(e.target.value)}
                className="h-7 w-48 text-xs"
              />
            </div>
            <div className="max-h-72 overflow-y-auto rounded-lg border border-border p-2.5 space-y-3 text-xs">
              {groupedPerms.length === 0 ? (
                <div className="py-4 text-center text-muted-foreground">
                  No permissions match &ldquo;{permFilter}&rdquo;.
                </div>
              ) : (
                groupedPerms.map((section) => {
                  const sectionSelectedCount = section.permissions.filter((p) =>
                    selectedPermIds.includes(p._id),
                  ).length;
                  return (
                    <div
                      key={section.category}
                      data-testid={`perm-group-${section.category.toLowerCase()}`}
                      className="space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-1">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-foreground">
                              {section.label}
                            </span>
                            {section.category === "CRM" && (
                              <Badge variant="purple" className="text-[9px] px-1.5 py-0">
                                Grants CRM Access
                              </Badge>
                            )}
                          </div>
                          <p className="text-[10px] text-muted-foreground">
                            {section.description}
                          </p>
                        </div>
                        <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                          {sectionSelectedCount}/{section.permissions.length}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {section.permissions.map((p) => {
                          const delegable = canDelegatePermission(p);
                          const permEditable = editingRole ? canManagePermissions : canCreate;
                          const checkboxDisabled = !permEditable || !delegable;
                          const isCrmAccessPerm = grantsCrmWorkspaceAccess(p.key);
                          return (
                            <label
                              key={p._id}
                              data-crm-access={isCrmAccessPerm ? "true" : "false"}
                              className={`flex items-center justify-between gap-2 px-1.5 py-1 rounded ${
                                isCrmAccessPerm
                                  ? "border border-violet-500/30 bg-violet-500/5"
                                  : ""
                              } ${
                                checkboxDisabled
                                  ? "opacity-50 cursor-not-allowed"
                                  : "hover:bg-muted/40 cursor-pointer"
                              }`}
                              title={
                                !permEditable
                                  ? "Permission editing not enabled for your account"
                                  : !delegable
                                    ? isProtectedGovernanceKey(p.key)
                                      ? "Protected governance permission (Super Admin only)"
                                      : "Cannot grant permissions your account does not hold"
                                    : isCrmAccessPerm
                                      ? "Granting this permission unlocks CRM Workspace access"
                                      : undefined
                              }
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  disabled={checkboxDisabled}
                                  checked={selectedPermIds.includes(p._id)}
                                  onChange={() => {
                                    if (!checkboxDisabled) togglePerm(p._id);
                                  }}
                                />
                                <span className="font-mono text-[11px] truncate">
                                  {p.key}
                                </span>
                              </span>
                              {isCrmAccessPerm && (
                                <span className="text-[9px] font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300 shrink-0">
                                  CRM
                                </span>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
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

      <ConfirmActionModal
        isOpen={Boolean(confirmDeleteRole)}
        onClose={() => setConfirmDeleteRole(null)}
        onConfirm={executeDeleteRole}
        isPending={Boolean(confirmDeleteRole && busyId === confirmDeleteRole.id)}
        title="Delete Custom RBAC Role"
        description={
          confirmDeleteRole
            ? `Permanently delete custom role "${confirmDeleteRole.name}" (${confirmDeleteRole.key})?`
            : ""
        }
        confirmLabel="Delete Role"
      />
    </div>
  );
}
