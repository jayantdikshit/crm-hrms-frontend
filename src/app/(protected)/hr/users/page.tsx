"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  UserCog,
  UserPlus,
  Search,
  RefreshCw,
  Link2,
  KeyRound,
  CheckCircle2,
  XCircle,
  Pencil,
  ShieldCheck,
  Loader2,
  UserCheck,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { CreateUserModal } from "@/features/dashboard/components/CreateUserModal";
import { LinkEmployeeModal } from "@/features/dashboard/components/LinkEmployeeModal";
import { AssignRoleModal } from "@/features/dashboard/components/AssignRoleModal";
import {
  getSystemUsers,
  getSystemRoles,
  getEmployeesList,
  getDepartmentsList,
  getDesignationsList,
  getBranchesList,
  getTeamsList,
  updateUserStatus,
  updateUserDetails,
} from "@/features/dashboard/dashboardService";
import type { UserItem } from "@/features/dashboard/types";

export default function HrUsersPage() {
  const { isSuperAdmin, hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canCreate = hasPermission("users.create");
  const canEdit = hasPermission("users.edit");
  const canAssignEmp = hasPermission("employees.assign");
  const canViewRoles = isSuperAdmin || hasPermission("roles.view");

  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "active" | "inactive"
  >("all");
  const [linkFilter, setLinkFilter] = React.useState<
    "all" | "linked" | "unassigned"
  >("all");

  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const [linkTargetUser, setLinkTargetUser] = React.useState<UserItem | null>(
    null,
  );
  const [roleTargetUser, setRoleTargetUser] = React.useState<UserItem | null>(
    null,
  );
  const [editUser, setEditUser] = React.useState<UserItem | null>(null);
  const [editEmail, setEditEmail] = React.useState("");
  const [savingEmail, setSavingEmail] = React.useState(false);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);

  const {
    data: usersRes,
    isLoading: loadingUsers,
    refetch: refetchUsers,
    isFetching,
  } = useQuery({
    queryKey: ["hr-users"],
    queryFn: () => getSystemUsers(),
  });
  const users = React.useMemo(() => usersRes?.users || [], [usersRes?.users]);

  const { data: rolesRes } = useQuery({
    queryKey: ["hr-roles"],
    queryFn: () =>
      canViewRoles
        ? getSystemRoles()
        : Promise.resolve({ roles: [], total: 0 }),
  });
  const roles = React.useMemo(() => rolesRes?.roles || [], [rolesRes?.roles]);

  const { data: employees = [], refetch: refetchEmps } = useQuery({
    queryKey: ["hr-users-employees"],
    queryFn: () => getEmployeesList(),
  });
  const { data: departments = [] } = useQuery({
    queryKey: ["departments-active"],
    queryFn: () => getDepartmentsList(false),
  });
  const { data: designations = [] } = useQuery({
    queryKey: ["designations-active"],
    queryFn: () => getDesignationsList(false),
  });
  const { data: branches = [] } = useQuery({
    queryKey: ["branches-active"],
    queryFn: () => getBranchesList(false),
  });
  const { data: teams = [] } = useQuery({
    queryKey: ["teams-active"],
    queryFn: () => getTeamsList(false),
  });

  const refreshAll = React.useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["hr-users"] }),
      queryClient.invalidateQueries({ queryKey: ["hr-users-employees"] }),
      refetchUsers(),
      refetchEmps(),
    ]);
  }, [queryClient, refetchUsers, refetchEmps]);

  const roleMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    roles.forEach((r) => {
      map[r.id] = r.name;
    });
    return map;
  }, [roles]);

  const deptMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    departments.forEach((d) => {
      map[d.id] = d.name;
    });
    return map;
  }, [departments]);

  const desigMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    designations.forEach((d) => {
      map[d.id] = d.name || d.title || "";
    });
    return map;
  }, [designations]);

  const empByUserId = React.useMemo(() => {
    const map: Record<string, (typeof employees)[number]> = {};
    employees.forEach((e) => {
      if (e.userId) map[e.userId] = e;
    });
    return map;
  }, [employees]);

  const filteredUsers = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      const emp = empByUserId[u.id];
      const matchQuery =
        !q ||
        u.email.toLowerCase().includes(q) ||
        emp?.firstName?.toLowerCase().includes(q) ||
        emp?.lastName?.toLowerCase().includes(q) ||
        emp?.employeeCode?.toLowerCase().includes(q);
      const matchStatus = statusFilter === "all" || u.status === statusFilter;
      const matchLink =
        linkFilter === "all" || (linkFilter === "linked" ? Boolean(emp) : !emp);
      return matchQuery && matchStatus && matchLink;
    });
  }, [users, empByUserId, searchQuery, statusFilter, linkFilter]);

  const activeCount = users.filter((u) => u.status === "active").length;
  const linkedCount = users.filter((u) => Boolean(empByUserId[u.id])).length;

  const handleToggleStatus = async (u: UserItem) => {
    const nextStatus = u.status === "active" ? "inactive" : "active";
    setTogglingId(u.id);
    try {
      await updateUserStatus(u.id, nextStatus);
      toast.success(
        `Account ${nextStatus === "active" ? "activated" : "deactivated"}`,
        {
          description: u.email,
        },
      );
      await refreshAll();
    } catch (err: unknown) {
      toast.error("Failed to update user status", {
        description: getErrorMessage(err),
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleSaveEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser || !editEmail.trim()) return;
    setSavingEmail(true);
    try {
      await updateUserDetails(editUser.id, {
        email: editEmail.trim().toLowerCase(),
      });
      toast.success("User email updated");
      setEditUser(null);
      await refreshAll();
    } catch (err: unknown) {
      toast.error("Failed to update user", {
        description: getErrorMessage(err),
      });
    } finally {
      setSavingEmail(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <UserCog className="h-6 w-6 text-indigo-600" />
            Users &amp; Account Provisioning
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Register employee login accounts, activate or deactivate access, and
            link accounts to official staff profiles.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refreshAll()}
            disabled={isFetching}
            className="gap-1.5"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          {canCreate && (
            <Button
              size="sm"
              onClick={() => setIsCreateOpen(true)}
              className="gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              <UserPlus className="h-4 w-4" />
              Register User
            </Button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4 border-border">
          <p className="text-xs text-muted-foreground font-medium">
            Total Accounts
          </p>
          <p className="text-2xl font-extrabold mt-1">{users.length}</p>
        </Card>
        <Card className="p-4 border-border">
          <p className="text-xs text-muted-foreground font-medium flex items-center gap-1">
            <UserCheck className="h-3.5 w-3.5 text-emerald-500" /> Active
            Accounts
          </p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">
            {activeCount}
          </p>
        </Card>
        <Card className="p-4 border-border">
          <p className="text-xs text-muted-foreground font-medium flex items-center gap-1">
            <UserX className="h-3.5 w-3.5 text-rose-500" /> Inactive Accounts
          </p>
          <p className="text-2xl font-extrabold text-rose-600 mt-1">
            {users.length - activeCount}
          </p>
        </Card>
        <Card className="p-4 border-border">
          <p className="text-xs text-muted-foreground font-medium flex items-center gap-1">
            <Link2 className="h-3.5 w-3.5 text-blue-500" /> Staff Profile Linked
          </p>
          <p className="text-2xl font-extrabold text-blue-600 mt-1">
            {linkedCount}{" "}
            <span className="text-xs font-normal text-muted-foreground">
              / {users.length}
            </span>
          </p>
        </Card>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by email, employee name, or code..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as "all" | "active" | "inactive")
          }
          className="h-9 px-3 rounded-md border border-input bg-background text-xs font-medium"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active Only</option>
          <option value="inactive">Inactive Only</option>
        </select>
        <select
          value={linkFilter}
          onChange={(e) =>
            setLinkFilter(e.target.value as "all" | "linked" | "unassigned")
          }
          className="h-9 px-3 rounded-md border border-input bg-background text-xs font-medium"
        >
          <option value="all">All Staff Links</option>
          <option value="linked">Linked to Employee</option>
          <option value="unassigned">Unassigned Login</option>
        </select>
      </div>

      {/* Directory Table */}
      <Card className="border-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 border-b border-border text-xs uppercase text-muted-foreground">
              <tr>
                <th className="py-3 px-4 text-left">Account Login</th>
                <th className="py-3 px-4 text-left">Status</th>
                <th className="py-3 px-4 text-left">Linked Employee Profile</th>
                <th className="py-3 px-4 text-left">Assigned Roles</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loadingUsers ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-10 text-center text-muted-foreground"
                  >
                    <Loader2 className="h-5 w-5 animate-spin inline mr-2" />
                    Loading user directory...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-10 text-center text-muted-foreground"
                  >
                    No matching user accounts found.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const emp = empByUserId[u.id];
                  const isActive = u.status === "active";
                  return (
                    <tr
                      key={u.id}
                      className="hover:bg-muted/30 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-foreground">
                          {u.email}
                        </div>
                        <div className="text-[11px] font-mono text-muted-foreground">
                          ID: {u.id.slice(0, 10)}...
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={isActive ? "success" : "destructive"}
                            className="text-[11px]"
                          >
                            {isActive ? "Active" : "Inactive"}
                          </Badge>
                          {canEdit && (
                            <button
                              onClick={() => handleToggleStatus(u)}
                              disabled={togglingId === u.id}
                              title={
                                isActive ? "Deactivate user" : "Activate user"
                              }
                              className="text-muted-foreground hover:text-foreground transition-colors"
                            >
                              {togglingId === u.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : isActive ? (
                                <XCircle className="h-3.5 w-3.5 text-rose-500" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {emp ? (
                          <div>
                            <div className="font-medium text-foreground flex items-center gap-1.5">
                              <span>
                                {emp.firstName} {emp.lastName}
                              </span>
                              <Badge
                                variant="outline"
                                className="text-[10px] font-mono"
                              >
                                {emp.employeeCode}
                              </Badge>
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {(emp.designationId &&
                                desigMap[emp.designationId]) ||
                                "Staff"}{" "}
                              &bull;{" "}
                              {(emp.departmentId &&
                                deptMap[emp.departmentId]) ||
                                "General"}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-amber-600 font-medium">
                            Unassigned
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1">
                          {(u.roleIds || []).length === 0 ? (
                            <span className="text-xs text-muted-foreground italic">
                              No Roles
                            </span>
                          ) : (
                            (u.roleIds || []).map((rid) => (
                              <Badge
                                key={rid}
                                variant="secondary"
                                className="text-[10px]"
                              >
                                {roleMap[rid] || rid.slice(-6)}
                              </Badge>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {canEdit && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setEditUser(u);
                                setEditEmail(u.email);
                              }}
                              className="h-7 px-2 text-xs"
                              title="Edit login email"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {canAssignEmp && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setLinkTargetUser(u)}
                              className="h-7 px-2.5 text-xs gap-1"
                            >
                              <Link2 className="h-3 w-3" />
                              {emp ? "Relink" : "Link Staff"}
                            </Button>
                          )}
                          {isSuperAdmin && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setRoleTargetUser(u)}
                              className="h-7 px-2.5 text-xs gap-1 border-indigo-200 dark:border-indigo-900 text-indigo-600"
                              title="Super Admin Exclusive: Assign Roles"
                            >
                              <KeyRound className="h-3 w-3" />
                              Roles
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {!isSuperAdmin && (
        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
          <ShieldCheck className="h-4 w-4 text-indigo-500 shrink-0" />
          <span>
            Role assignment (<code>PUT /users/:id/roles</code>) is restricted by
            backend security policy to Super Admin accounts.
          </span>
        </div>
      )}

      {/* Modals */}
      <CreateUserModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSuccess={refreshAll}
      />

      <LinkEmployeeModal
        isOpen={Boolean(linkTargetUser)}
        onClose={() => setLinkTargetUser(null)}
        targetUser={linkTargetUser}
        employees={employees}
        departments={departments}
        designations={designations}
        branches={branches}
        teams={teams}
        onSuccess={refreshAll}
      />

      {isSuperAdmin && (
        <AssignRoleModal
          isOpen={Boolean(roleTargetUser)}
          onClose={() => setRoleTargetUser(null)}
          users={users}
          roles={roles}
          initialUserId={roleTargetUser?.id}
          onSuccess={refreshAll}
        />
      )}

      <Modal
        isOpen={Boolean(editUser)}
        onClose={() => setEditUser(null)}
        title="Edit User Account"
        description="Update login email address for this organization user."
      >
        <form onSubmit={handleSaveEmail} className="space-y-4">
          <Input
            label="Login Email"
            type="email"
            required
            value={editEmail}
            onChange={(e) => setEditEmail(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditUser(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={savingEmail}>
              {savingEmail ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
