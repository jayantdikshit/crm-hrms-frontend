"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Shield,
  KeyRound,
  Users,
  UserCheck,
  UserX,
  UserPlus,
  Link2,
  Search,
  RefreshCw,
  ShieldCheck,
  Check,
  X,
  Loader2,
  Building2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { AssignRoleModal } from "./AssignRoleModal";
import { CreateUserModal } from "./CreateUserModal";
import { LinkEmployeeModal } from "./LinkEmployeeModal";
import { EmployeePermissionMatrix } from "./EmployeePermissionMatrix";
import { OrganizationStructurePanel } from "./OrganizationStructurePanel";
import { RoleManagerPanel } from "./RoleManagerPanel";
import {
  getEmployeesList,
  getDepartmentsList,
  getDesignationsList,
  getAllPermissionsCatalog,
  updateUserStatus,
  getBranchesList,
  getTeamsList,
} from "../dashboardService";
import type {
  UserItem,
  RoleItem,
  EmployeeItem,
  DepartmentItem,
  DesignationItem,
  BranchItem,
  TeamItem,
  PermissionCatalogItem,
} from "../types";

interface SuperAdminGovernancePanelProps {
  users: UserItem[];
  roles: RoleItem[];
  employees?: EmployeeItem[];
  departments?: DepartmentItem[];
  designations?: DesignationItem[];
  branches?: BranchItem[];
  totalAuditLogs?: number;
  onRefresh?: () => void;
}

export function SuperAdminGovernancePanel({
  users,
  roles,
  employees: propEmployees,
  departments: propDepartments,
  designations: propDesignations,
  branches: propBranches,
  onRefresh,
}: SuperAdminGovernancePanelProps) {
  // Navigation tabs
  const [activeTab, setActiveTab] = useState<
    "directory" | "permissions" | "organization" | "roles"
  >("directory");

  // Auxiliary state (pre-seeded from HomePage props to avoid redundant bursts)
  const [employees, setEmployees] = useState<EmployeeItem[]>(
    propEmployees || [],
  );
  const [departments, setDepartments] = useState<DepartmentItem[]>(
    propDepartments || [],
  );
  const [designations, setDesignations] = useState<DesignationItem[]>(
    propDesignations || [],
  );
  const [branches, setBranches] = useState<BranchItem[]>(propBranches || []);
  const [teams, setTeams] = useState<TeamItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionCatalogItem[]>([]);
  const [isLoadingAux, setIsLoadingAux] = useState(false);

  useEffect(() => {
    if (propEmployees && propEmployees.length > 0) setEmployees(propEmployees);
  }, [propEmployees]);
  useEffect(() => {
    if (propDepartments && propDepartments.length > 0)
      setDepartments(propDepartments);
  }, [propDepartments]);
  useEffect(() => {
    if (propDesignations && propDesignations.length > 0)
      setDesignations(propDesignations);
  }, [propDesignations]);
  useEffect(() => {
    if (propBranches && propBranches.length > 0) setBranches(propBranches);
  }, [propBranches]);

  // Search and filters for User Directory
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "inactive"
  >("all");
  const [linkFilter, setLinkFilter] = useState<"all" | "linked" | "unassigned">(
    "all",
  );

  // Modals state
  const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
  const [isAssignRoleOpen, setIsAssignRoleOpen] = useState(false);
  const [isLinkEmployeeOpen, setIsLinkEmployeeOpen] = useState(false);
  const [targetUserForModal, setTargetUserForModal] = useState<UserItem | null>(
    null,
  );

  // User highlighted in Permission Matrix tab
  const [matrixInitialUserId, setMatrixInitialUserId] = useState<
    string | undefined
  >(undefined);

  // Status toggle in-flight tracker
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null);

  // Load auxiliary staff, departments, designations, permissions, branches, teams
  const loadAuxData = useCallback(
    async (forceAll = false) => {
      setIsLoadingAux(true);
      try {
        const needEmps = forceAll || !propEmployees?.length;
        const needDepts = forceAll || !propDepartments?.length;
        const needDesigs = forceAll || !propDesignations?.length;
        const needBrs = forceAll || !propBranches?.length;

        const [emps, depts, desigs, perms, brs, tms] = await Promise.all([
          needEmps ? getEmployeesList() : Promise.resolve(null),
          needDepts ? getDepartmentsList() : Promise.resolve(null),
          needDesigs ? getDesignationsList() : Promise.resolve(null),
          getAllPermissionsCatalog(),
          needBrs ? getBranchesList() : Promise.resolve(null),
          getTeamsList(),
        ]);
        if (emps) setEmployees(emps);
        if (depts) setDepartments(depts);
        if (desigs) setDesignations(desigs);
        if (perms) setPermissions(perms);
        if (brs) setBranches(brs);
        if (tms) setTeams(tms);
      } catch {
        // Handled silently
      } finally {
        setIsLoadingAux(false);
      }
    },
    [
      propEmployees?.length,
      propDepartments?.length,
      propDesignations?.length,
      propBranches?.length,
    ],
  );

  useEffect(() => {
    loadAuxData(false);
  }, [loadAuxData]);

  const handleRefreshAll = () => {
    loadAuxData(true);
    onRefresh?.();
  };

  // Lookup maps for departments and designations
  const deptMap = useMemo(() => {
    const map = new Map<string, string>();
    departments.forEach((d) => map.set(d.id, d.name));
    return map;
  }, [departments]);

  const desigMap = useMemo(() => {
    const map = new Map<string, string>();
    designations.forEach((d) => map.set(d.id, d.name || d.title || ""));
    return map;
  }, [designations]);

  // Employee lookup by userId
  const employeeByUserMap = useMemo(() => {
    const map = new Map<string, EmployeeItem>();
    employees.forEach((e) => {
      if (e.userId) {
        map.set(e.userId, e);
      }
    });
    return map;
  }, [employees]);

  // Calculated Metrics
  const activeUsersCount = users.filter((u) => u.status === "active").length;
  const inactiveUsersCount = users.filter(
    (u) => u.status === "inactive",
  ).length;
  const linkedEmployeesCount = users.filter((u) =>
    employeeByUserMap.has(u.id),
  ).length;
  const unassignedUsersCount = users.length - linkedEmployeesCount;

  // Filtered Users List
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      // Status filter
      if (statusFilter !== "all" && u.status !== statusFilter) {
        return false;
      }

      // Link filter
      const isLinked = employeeByUserMap.has(u.id);
      if (linkFilter === "linked" && !isLinked) return false;
      if (linkFilter === "unassigned" && isLinked) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesEmail = u.email.toLowerCase().includes(q);
        const emp = employeeByUserMap.get(u.id);
        const matchesEmpName = emp
          ? `${emp.firstName} ${emp.lastName}`.toLowerCase().includes(q)
          : false;
        const matchesEmpCode = emp
          ? emp.employeeCode.toLowerCase().includes(q)
          : false;

        if (!matchesEmail && !matchesEmpName && !matchesEmpCode) {
          return false;
        }
      }

      return true;
    });
  }, [users, statusFilter, linkFilter, searchQuery, employeeByUserMap]);

  // Handle status toggle
  const handleToggleStatus = async (user: UserItem) => {
    const newStatus = user.status === "active" ? "inactive" : "active";
    setTogglingUserId(user.id);
    try {
      await updateUserStatus(user.id, newStatus);
      toast.success(
        `User ${newStatus === "active" ? "Activated" : "Deactivated"}`,
        {
          description: `${user.email} status is now ${newStatus.toUpperCase()}.`,
        },
      );
      handleRefreshAll();
    } catch (err: unknown) {
      toast.error("Failed to update status", {
        description: getErrorMessage(err, "An error occurred."),
      });
    } finally {
      setTogglingUserId(null);
    }
  };

  // Open Link modal for specific user
  const handleOpenLinkModal = (user: UserItem) => {
    setTargetUserForModal(user);
    setIsLinkEmployeeOpen(true);
  };

  // Open Assign Role modal for specific user
  const handleOpenAssignRoleModal = (user: UserItem) => {
    setTargetUserForModal(user);
    setIsAssignRoleOpen(true);
  };

  // Jump to Permission Matrix for user
  const handleJumpToPermissions = (user: UserItem) => {
    setMatrixInitialUserId(user.id);
    setActiveTab("permissions");
  };

  return (
    <>
      <Card className="border-indigo-500/20 bg-gradient-to-br from-indigo-500/5 via-transparent to-purple-500/5 shadow-xs overflow-hidden">
        {/* Card Header & Controls */}
        <CardHeader className="pb-3 border-b border-border/40">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                  <Shield className="h-4 w-4" />
                </div>
                <CardTitle className="text-base font-bold">
                  Super Admin System Governance & RBAC Shield
                </CardTitle>
                <Badge variant="purple" className="text-[10px] font-semibold">
                  Full Authority
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Centralized authority over identity provisioning,
                employee-to-user linking, and module-wise permission matrices.
              </p>
            </div>

            <div className="flex items-center flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleRefreshAll}
                disabled={isLoadingAux}
                className="text-xs h-8 border-border hover:bg-accent"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 mr-1.5 ${isLoadingAux ? "animate-spin" : ""}`}
                />
                Sync Ledger
              </Button>

              <Button
                size="sm"
                onClick={() => setIsCreateUserOpen(true)}
                className="text-xs h-8 bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
              >
                <UserPlus className="h-3.5 w-3.5 mr-1.5" />
                Provision User
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-4 space-y-5">
          {/* 1. Compact Governance KPI Metric Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {/* Metric 1: System Accounts */}
            <div className="p-3 rounded-lg border border-border/60 bg-card/60 space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                <Users className="h-3 w-3 text-indigo-500" /> Total Users
              </span>
              <div className="flex items-baseline justify-between">
                <span className="text-xl font-extrabold text-foreground tracking-tight">
                  {users.length}
                </span>
                <span className="text-[11px] text-muted-foreground font-medium">
                  {roles.length} Roles
                </span>
              </div>
            </div>

            {/* Metric 2: Active Accounts */}
            <div className="p-3 rounded-lg border border-border/60 bg-card/60 space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                <UserCheck className="h-3 w-3 text-emerald-500" /> Active Users
              </span>
              <div className="flex items-baseline justify-between">
                <span className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 tracking-tight">
                  {activeUsersCount}
                </span>
                <span className="text-[11px] text-emerald-600/80 font-medium">
                  Enabled
                </span>
              </div>
            </div>

            {/* Metric 3: Inactive Accounts */}
            <div className="p-3 rounded-lg border border-border/60 bg-card/60 space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                <UserX className="h-3 w-3 text-rose-500" /> Inactive Users
              </span>
              <div className="flex items-baseline justify-between">
                <span className="text-xl font-extrabold text-rose-600 dark:text-rose-400 tracking-tight">
                  {inactiveUsersCount}
                </span>
                <span className="text-[11px] text-muted-foreground font-medium">
                  Disabled
                </span>
              </div>
            </div>

            {/* Metric 4: Assigned Employees */}
            <div className="p-3 rounded-lg border border-border/60 bg-card/60 space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                <Link2 className="h-3 w-3 text-blue-500" /> Linked Staff
              </span>
              <div className="flex items-baseline justify-between">
                <span className="text-xl font-extrabold text-blue-600 dark:text-blue-400 tracking-tight">
                  {linkedEmployeesCount}
                </span>
                <span className="text-[11px] text-muted-foreground font-medium">
                  of {employees.length} Staff
                </span>
              </div>
            </div>

            {/* Metric 5: Unassigned Accounts */}
            <div className="p-3 rounded-lg border border-border/60 bg-card/60 space-y-1 col-span-2 sm:col-span-1">
              <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                <ShieldCheck className="h-3 w-3 text-amber-500" /> Unassigned
                Accounts
              </span>
              <div className="flex items-baseline justify-between">
                <span className="text-xl font-extrabold text-amber-600 dark:text-amber-400 tracking-tight">
                  {unassignedUsersCount}
                </span>
                <span className="text-[11px] text-muted-foreground font-medium">
                  Pending Link
                </span>
              </div>
            </div>
          </div>

          {/* 2. Primary Navigation Tabs (Directory vs Permission Matrix) */}
          <div className="flex items-center gap-2 border-b border-border/60 pb-1">
            <button
              onClick={() => setActiveTab("directory")}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "directory"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              User Directory & Staff Assignment ({users.length})
            </button>

            <button
              onClick={() => setActiveTab("permissions")}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "permissions"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Employee Permission Matrix ({permissions.length || 206} Perms)
            </button>

            <button
              onClick={() => setActiveTab("organization")}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "organization"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Organization Master ({departments.length} Depts,{" "}
              {designations.length} Roles, {branches.length} Branches)
            </button>

            <button
              onClick={() => setActiveTab("roles")}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "roles"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Role Manager ({roles.length})
            </button>
          </div>

          {/* 3. Tab 1: Organization Users & Employee Assignment Table */}
          {activeTab === "directory" && (
            <div className="space-y-3">
              {/* Search & Filter Toolbar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search by email, employee name or code..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8 text-xs h-8"
                  />
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 text-xs">
                  {/* Status Filter */}
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
                    className="h-8 rounded-md border border-input bg-background px-2 text-foreground text-xs"
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">Active Accounts</option>
                    <option value="inactive">Inactive Accounts</option>
                  </select>

                  {/* Staff Link Filter */}
                  <select
                    value={linkFilter}
                    onChange={(e) => setLinkFilter(e.target.value as "all" | "linked" | "unassigned")}
                    className="h-8 rounded-md border border-input bg-background px-2 text-foreground text-xs"
                  >
                    <option value="all">All Staff Links</option>
                    <option value="linked">Linked Staff Only</option>
                    <option value="unassigned">Unassigned Accounts</option>
                  </select>

                  {/* Quick Register User Button */}
                  <Button
                    size="sm"
                    onClick={() => setIsCreateUserOpen(true)}
                    className="text-xs h-8 bg-indigo-600 hover:bg-indigo-700 text-white shrink-0"
                  >
                    <UserPlus className="h-3.5 w-3.5 mr-1" />+ Register User
                  </Button>
                </div>
              </div>

              {/* Users Interactive Table */}
              <div className="rounded-xl border border-border/70 bg-card overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/30 text-muted-foreground border-b border-border/50 text-[10px] uppercase font-semibold">
                      <tr>
                        <th className="py-2.5 px-4">Account Login</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Linked Employee Profile</th>
                        <th className="py-2.5 px-3">Assigned Roles</th>
                        <th className="py-2.5 px-3">Created</th>
                        <th className="py-2.5 px-4 text-right">
                          Governance Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {filteredUsers.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="py-8 text-center text-muted-foreground"
                          >
                            No users found matching current filters.
                          </td>
                        </tr>
                      ) : (
                        filteredUsers.map((u) => {
                          const emp = employeeByUserMap.get(u.id);
                          const userRolesList = roles.filter((r) =>
                            u.roleIds?.includes(r.id),
                          );
                          const isToggling = togglingUserId === u.id;
                          const deptName = emp?.departmentId
                            ? deptMap.get(emp.departmentId)
                            : null;
                          const desigTitle = emp?.designationId
                            ? desigMap.get(emp.designationId)
                            : null;

                          return (
                            <tr
                              key={u.id}
                              className="hover:bg-muted/20 transition-colors"
                            >
                              {/* Account Login */}
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2.5">
                                  <div className="h-7 w-7 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-[11px] shrink-0">
                                    {u.email.charAt(0).toUpperCase()}
                                  </div>
                                  <div>
                                    <p className="font-semibold text-foreground text-xs leading-none">
                                      {u.email}
                                    </p>
                                    <span className="font-mono text-[10px] text-muted-foreground mt-0.5 block">
                                      ID: {u.id.substring(0, 10)}...
                                    </span>
                                  </div>
                                </div>
                              </td>

                              {/* Status Badge + Toggle */}
                              <td className="py-3 px-3">
                                <div className="flex items-center gap-1.5">
                                  <Badge
                                    variant={
                                      u.status === "active"
                                        ? "default"
                                        : "outline"
                                    }
                                    className={`text-[10px] py-0 px-1.5 capitalize font-semibold ${
                                      u.status === "active"
                                        ? "bg-emerald-600 hover:bg-emerald-600"
                                        : "text-muted-foreground"
                                    }`}
                                  >
                                    {u.status}
                                  </Badge>

                                  <button
                                    onClick={() => handleToggleStatus(u)}
                                    disabled={isToggling}
                                    title={`Click to ${u.status === "active" ? "deactivate" : "activate"}`}
                                    className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-accent text-[10px]"
                                  >
                                    {isToggling ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : u.status === "active" ? (
                                      <X className="h-3 w-3 text-rose-500" />
                                    ) : (
                                      <Check className="h-3 w-3 text-emerald-500" />
                                    )}
                                  </button>
                                </div>
                              </td>

                              {/* Linked Employee Profile */}
                              <td className="py-3 px-3">
                                {emp ? (
                                  <div className="space-y-0.5">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-semibold text-foreground text-xs">
                                        {emp.firstName} {emp.lastName}
                                      </span>
                                      <Badge
                                        variant="outline"
                                        className="text-[10px] py-0 px-1 font-mono"
                                      >
                                        {emp.employeeCode}
                                      </Badge>
                                    </div>
                                    <p className="text-[10px] text-muted-foreground">
                                      {desigTitle || "Staff"}{" "}
                                      {deptName ? `• ${deptName}` : ""}
                                    </p>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-1.5">
                                    <Badge
                                      variant="outline"
                                      className="text-[10px] text-amber-600 border-amber-500/40 bg-amber-500/5 py-0 px-1.5"
                                    >
                                      Unassigned
                                    </Badge>
                                    <button
                                      onClick={() => handleOpenLinkModal(u)}
                                      className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                                    >
                                      + Link Staff
                                    </button>
                                  </div>
                                )}
                              </td>

                              {/* Assigned Roles */}
                              <td className="py-3 px-3">
                                <div className="flex flex-wrap gap-1">
                                  {userRolesList.length > 0 ? (
                                    userRolesList.map((r) => (
                                      <Badge
                                        key={r.id}
                                        variant={
                                          r.key === "super-admin"
                                            ? "purple"
                                            : "outline"
                                        }
                                        className="text-[10px] py-0 px-1.5"
                                      >
                                        {r.name}
                                      </Badge>
                                    ))
                                  ) : (
                                    <span className="text-[10px] text-muted-foreground italic">
                                      No Roles
                                    </span>
                                  )}
                                </div>
                              </td>

                              {/* Created Date */}
                              <td className="py-3 px-3 text-[11px] text-muted-foreground">
                                {u.createdAt
                                  ? new Date(u.createdAt).toLocaleDateString()
                                  : "—"}
                              </td>

                              {/* Row Actions */}
                              <td className="py-3 px-4 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleOpenLinkModal(u)}
                                    className="text-[11px] h-7 px-2 border-indigo-500/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                                    title="Link or change assigned employee"
                                  >
                                    <Link2 className="h-3 w-3 mr-1" />
                                    {emp ? "Relink" : "Link Staff"}
                                  </Button>

                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleOpenAssignRoleModal(u)}
                                    className="text-[11px] h-7 px-2 border-border"
                                    title="Modify role assignments"
                                  >
                                    <KeyRound className="h-3 w-3 mr-1" />
                                    Roles
                                  </Button>

                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleJumpToPermissions(u)}
                                    className="text-[11px] h-7 px-2 text-muted-foreground hover:text-foreground"
                                    title="Audit permission matrix for this user"
                                  >
                                    <ShieldCheck className="h-3 w-3 mr-1 text-emerald-600" />
                                    Perms
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 4. Tab 2: Module-Wise Permission Matrix (RBAC Shield) */}
          {activeTab === "permissions" && (
            <EmployeePermissionMatrix
              users={users}
              roles={roles}
              employees={employees}
              permissions={permissions}
              initialUserId={matrixInitialUserId}
              onOpenAssignRole={handleOpenAssignRoleModal}
              onRefresh={handleRefreshAll}
            />
          )}

          {/* 5. Tab 3: Organization Master (Departments, Designations & Branches) */}
          {activeTab === "organization" && (
            <OrganizationStructurePanel
              departments={departments}
              designations={designations}
              branches={branches}
              onRefresh={handleRefreshAll}
            />
          )}

          {/* 6. Tab 4: Role Manager (Create / Toggle / Delete Roles) */}
          {activeTab === "roles" && (
            <RoleManagerPanel
              roles={roles}
              permissions={permissions}
              onRefresh={handleRefreshAll}
            />
          )}
        </CardContent>
      </Card>

      {/* 5. Modals Mounted */}
      {/* Create User Modal */}
      <CreateUserModal
        isOpen={isCreateUserOpen}
        onClose={() => setIsCreateUserOpen(false)}
        onSuccess={handleRefreshAll}
      />

      {/* Link Employee Modal */}
      <LinkEmployeeModal
        isOpen={isLinkEmployeeOpen}
        onClose={() => {
          setIsLinkEmployeeOpen(false);
          setTargetUserForModal(null);
        }}
        targetUser={targetUserForModal}
        employees={employees}
        departments={departments}
        designations={designations}
        branches={branches}
        teams={teams}
        onSuccess={handleRefreshAll}
      />

      {/* Assign Role Modal */}
      <AssignRoleModal
        isOpen={isAssignRoleOpen}
        onClose={() => {
          setIsAssignRoleOpen(false);
          setTargetUserForModal(null);
        }}
        users={users}
        roles={roles}
        initialUserId={targetUserForModal?.id}
        onSuccess={handleRefreshAll}
      />
    </>
  );
}
