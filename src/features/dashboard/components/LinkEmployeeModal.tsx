"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  Link2,
  Search,
  CheckCircle2,
  AlertTriangle,
  Building,
  Briefcase,
  UserCheck,
  Loader2,
  X,
  UserPlus,
  Mail,
  User,
  Sparkles,
  Calendar,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { getErrorMessage, getErrorStatus } from "@/lib/error/apiError";
import {
  linkEmployeeToUser,
  getDepartmentsList,
  getDesignationsList,
  getBranchesList,
  getTeamsList,
  getEmployeesList,
} from "../dashboardService";
import {
  ACTIVE_MANAGER_EMPLOYMENT_STATUSES,
  createEmployee,
  inviteEmployee,
  listEligibleManagers,
  listEmployees,
} from "@/features/hr/employees/employeesService";
import type {
  UserItem,
  EmployeeItem,
  DepartmentItem,
  DesignationItem,
  BranchItem,
  TeamItem,
} from "../types";
import type { EmploymentType } from "@/features/hr/employees/types";

interface LinkEmployeeModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetUser: UserItem | null;
  employees: EmployeeItem[];
  departments: DepartmentItem[];
  designations: DesignationItem[];
  branches?: BranchItem[];
  teams?: TeamItem[];
  onSuccess?: () => void;
}

export function LinkEmployeeModal({
  isOpen,
  onClose,
  targetUser,
  employees,
  departments,
  designations,
  branches = [],
  teams = [],
  onSuccess,
}: LinkEmployeeModalProps) {
  // Mode: "select" (link existing active employee) vs "create" (create & invite for onboarding)
  const [mode, setMode] = useState<"select" | "create">("select");

  // Selection mode states
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyUnassigned, setOnlyUnassigned] = useState(true);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(
    null,
  );

  // Create mode states - Basic Details (aligned to CreateEmployeeDto)
  const [newFirstName, setNewFirstName] = useState("");
  const [newLastName, setNewLastName] = useState("");
  const [newWorkEmail, setNewWorkEmail] = useState("");
  const [newDoj, setNewDoj] = useState(
    () => new Date().toISOString().split("T")[0],
  );

  // Create mode states - Organization Placement
  const [newDepartmentId, setNewDepartmentId] = useState("");
  const [newDesignationId, setNewDesignationId] = useState("");
  const [newBranchId, setNewBranchId] = useState("");
  const [newTeamId, setNewTeamId] = useState("");
  const [newReportingManagerId, setNewReportingManagerId] = useState("");

  // Create mode states - Employment Type
  const [newEmploymentType, setNewEmploymentType] =
    useState<EmploymentType>("full_time");

  // Fallback states for departments, designations, branches, teams & employees
  const [localDepartments, setLocalDepartments] =
    useState<DepartmentItem[]>(departments);
  const [localDesignations, setLocalDesignations] =
    useState<DesignationItem[]>(designations);
  const [localBranches, setLocalBranches] = useState<BranchItem[]>(branches);
  const [localTeams, setLocalTeams] = useState<TeamItem[]>(teams);
  const [localEmployees, setLocalEmployees] =
    useState<EmployeeItem[]>(employees);

  // Common submission states
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Keep local lists synced with props and self-heal if any list is empty on modal open
  useEffect(() => {
    if (departments.length > 0) setLocalDepartments(departments);
  }, [departments]);

  useEffect(() => {
    if (designations.length > 0) setLocalDesignations(designations);
  }, [designations]);

  useEffect(() => {
    if (branches.length > 0) setLocalBranches(branches);
  }, [branches]);

  useEffect(() => {
    if (teams.length > 0) setLocalTeams(teams);
  }, [teams]);

  useEffect(() => {
    if (employees.length > 0) setLocalEmployees(employees);
  }, [employees]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    const loadMissing = async () => {
      const [depts, desigs, brs, tms, emps, mgrLookup] = await Promise.all([
        departments.length === 0 ? getDepartmentsList() : Promise.resolve(null),
        designations.length === 0
          ? getDesignationsList()
          : Promise.resolve(null),
        branches.length === 0 ? getBranchesList() : Promise.resolve(null),
        teams.length === 0 ? getTeamsList() : Promise.resolve(null),
        employees.length === 0 ? getEmployeesList() : Promise.resolve(null),
        listEligibleManagers().catch(() => null),
      ]);
      if (!active) return;
      if (depts && depts.length > 0) setLocalDepartments(depts);
      if (desigs && desigs.length > 0) setLocalDesignations(desigs);
      if (brs && brs.length > 0) setLocalBranches(brs);
      if (tms && tms.length > 0) setLocalTeams(tms);
      if (emps && emps.length > 0) {
        setLocalEmployees(emps);
      } else if (mgrLookup && mgrLookup.managers.length > 0) {
        setLocalEmployees((prev) => {
          const seen = new Set(prev.map((e) => e.id));
          const merged = [...prev];
          for (const mgr of mgrLookup.managers) {
            if (!seen.has(mgr.id)) {
              seen.add(mgr.id);
              merged.push(mgr);
            }
          }
          return merged;
        });
      }
    };

    loadMissing();
    return () => {
      active = false;
    };
  }, [
    isOpen,
    departments.length,
    designations.length,
    branches.length,
    teams.length,
    employees.length,
  ]);

  // Server-backed employee search fallback when directory exceeds first 100 employees
  useEffect(() => {
    if (!isOpen) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await listEmployees(
          { search: trimmed, limit: 50 },
          { signal: controller.signal },
        );
        if (controller.signal.aborted || res.data.length === 0) return;
        setLocalEmployees((prev) => {
          const seen = new Set(prev.map((e) => e.id));
          const merged = [...prev];
          for (const emp of res.data) {
            if (!seen.has(emp.id)) {
              seen.add(emp.id);
              merged.push(emp);
            }
          }
          return merged;
        });
      } catch {
        // Ignore abort / transient lookup errors
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, searchQuery]);

  // Filter only active departments, designations and branches
  const activeDepartments = useMemo(() => {
    return localDepartments.filter((d) => d.isActive !== false);
  }, [localDepartments]);

  const activeDesignations = useMemo(() => {
    return localDesignations.filter((d) => d.isActive !== false);
  }, [localDesignations]);

  const activeBranches = useMemo(() => {
    return localBranches.filter((b) => b.isActive !== false);
  }, [localBranches]);

  // Filter active teams by currently selected department
  const filteredTeams = useMemo(() => {
    const activeTeams = localTeams.filter((t) => t.isActive !== false);
    if (!newDepartmentId) return activeTeams;
    return activeTeams.filter(
      (t) => !t.departmentId || t.departmentId === newDepartmentId,
    );
  }, [localTeams, newDepartmentId]);

  const eligibleManagers = useMemo(() => {
    return localEmployees.filter((emp) =>
      ACTIVE_MANAGER_EMPLOYMENT_STATUSES.includes(emp.employmentStatus),
    );
  }, [localEmployees]);

  // Reset & initialize form fields whenever modal opens for a targetUser
  useEffect(() => {
    if (isOpen && targetUser) {
      setErrorMsg(null);
      setSearchQuery("");

      const currentEmp = localEmployees.find((e) => e.userId === targetUser.id);
      setSelectedEmployeeId(currentEmp ? currentEmp.id : null);

      const eligibleUnassignedCount = localEmployees.filter(
        (e) =>
          (!e.userId || e.userId === targetUser.id) &&
          ACTIVE_MANAGER_EMPLOYMENT_STATUSES.includes(e.employmentStatus),
      ).length;

      if (eligibleUnassignedCount === 0 && !currentEmp) {
        setMode("create");
      } else {
        setMode("select");
      }

      // Pre-fill creation form fields intelligently from user email
      const emailPrefix = targetUser.email.split("@")[0] || "User";
      const cleanName = emailPrefix.replace(/[._-]/g, " ").trim();
      const parts = cleanName.split(/\s+/);
      const first = parts[0]
        ? parts[0].charAt(0).toUpperCase() + parts[0].slice(1)
        : "Staff";
      const last =
        parts.length > 1
          ? parts
              .slice(1)
              .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
              .join(" ")
          : "Kumar";

      setNewFirstName(first);
      setNewLastName(last);
      setNewWorkEmail(targetUser.email);
      setNewDoj(new Date().toISOString().split("T")[0]);
      setNewEmploymentType("full_time");

      setNewDepartmentId(activeDepartments[0]?.id || "");
      setNewDesignationId(activeDesignations[0]?.id || "");
      setNewBranchId(activeBranches[0]?.id || "");
      setNewTeamId("");
      setNewReportingManagerId("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, targetUser?.id]);

  // Backfill dropdown defaults if lists arrive asynchronously after modal opens
  useEffect(() => {
    if (!isOpen) return;
    if (!newDepartmentId && activeDepartments.length > 0) {
      setNewDepartmentId(activeDepartments[0].id);
    }
    if (!newDesignationId && activeDesignations.length > 0) {
      setNewDesignationId(activeDesignations[0].id);
    }
    if (!newBranchId && activeBranches.length > 0) {
      setNewBranchId(activeBranches[0].id);
    }
  }, [
    isOpen,
    newDepartmentId,
    newDesignationId,
    newBranchId,
    activeDepartments,
    activeDesignations,
    activeBranches,
  ]);

  // Lookup maps
  const deptMap = useMemo(() => {
    const map = new Map<string, string>();
    localDepartments.forEach((d) => map.set(d.id, d.name));
    return map;
  }, [localDepartments]);

  const desigMap = useMemo(() => {
    const map = new Map<string, string>();
    localDesignations.forEach((d) => map.set(d.id, d.name || ""));
    return map;
  }, [localDesignations]);

  // Filter employees for selection mode
  const filteredEmployees = useMemo(() => {
    return localEmployees.filter((emp) => {
      if (onlyUnassigned && emp.userId && emp.userId !== targetUser?.id) {
        return false;
      }

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const fullName = `${emp.firstName} ${emp.lastName}`.toLowerCase();
      const code = emp.employeeCode.toLowerCase();
      const email = emp.workEmail.toLowerCase();
      const dept = emp.departmentId
        ? (deptMap.get(emp.departmentId) || "").toLowerCase()
        : "";
      const desig = emp.designationId
        ? (desigMap.get(emp.designationId) || "").toLowerCase()
        : "";

      return (
        fullName.includes(q) ||
        code.includes(q) ||
        email.includes(q) ||
        dept.includes(q) ||
        desig.includes(q)
      );
    });
  }, [
    localEmployees,
    onlyUnassigned,
    searchQuery,
    targetUser?.id,
    deptMap,
    desigMap,
  ]);

  const selectedEmployee = useMemo(() => {
    return localEmployees.find((e) => e.id === selectedEmployeeId) || null;
  }, [localEmployees, selectedEmployeeId]);

  if (!isOpen || !targetUser) return null;

  // 1. Submit Link Existing Employee
  const handleLinkExisting = async () => {
    if (!selectedEmployeeId) {
      setErrorMsg("Please select an employee to link.");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await linkEmployeeToUser(selectedEmployeeId, targetUser.id);
      toast.success("Employee Linked Successfully", {
        description: `Linked ${selectedEmployee?.firstName} ${selectedEmployee?.lastName} (${selectedEmployee?.employeeCode}) to ${targetUser.email}`,
      });
      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      const status = getErrorStatus(err);
      const message = getErrorMessage(err, "Failed to link employee");
      if (
        status === 401 ||
        message.toLowerCase().includes("unauthorized") ||
        message.toLowerCase().includes("expired")
      ) {
        setErrorMsg(
          "Your session has expired. Please log out and sign in again.",
        );
      } else if (
        status === 409 ||
        message.toLowerCase().includes("already linked")
      ) {
        setErrorMsg("This employee is already linked to another user account.");
      } else {
        setErrorMsg(message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // 2. Submit Create & Send Onboarding Invite (separates onboarding from manual active-employee linking)
  const handleCreateAndLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUser) return;

    if (!newFirstName.trim()) {
      setErrorMsg("First name is required.");
      return;
    }
    if (!newLastName.trim()) {
      setErrorMsg("Last name is required.");
      return;
    }
    if (!newWorkEmail.trim()) {
      setErrorMsg("Work email is required.");
      return;
    }
    if (!newDepartmentId) {
      setErrorMsg("Please select a department.");
      return;
    }
    if (!newDesignationId) {
      setErrorMsg("Please select an active designation.");
      return;
    }
    if (!newBranchId) {
      setErrorMsg("Please select an active branch.");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const created = await createEmployee({
        firstName: newFirstName.trim(),
        lastName: newLastName.trim(),
        workEmail: newWorkEmail.trim().toLowerCase(),
        dateOfJoining: newDoj,
        departmentId: newDepartmentId,
        designationId: newDesignationId,
        branchId: newBranchId,
        teamId: newTeamId || undefined,
        reportingManagerId: newReportingManagerId || undefined,
        employmentType: newEmploymentType,
      });

      const inviteRes = await inviteEmployee(created.id);
      if (inviteRes.emailSent) {
        toast.success("Employee Created & Invited", {
          description: `Created ${created.firstName} ${created.lastName} (${created.employeeCode}) and sent onboarding invitation to ${inviteRes.email}.`,
        });
      } else {
        toast.warning("Employee Created — Email Not Delivered", {
          description: `${created.firstName} ${created.lastName} (${created.employeeCode}) was created, but: ${inviteRes.message}`,
        });
      }
      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      const rawMsg = getErrorMessage(
        err,
        "Failed to create employee or send onboarding invitation",
      );
      setErrorMsg(rawMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Modal Dialog */}
      <div className="relative z-50 w-full max-w-2xl rounded-xl border border-border bg-card p-5 shadow-2xl animate-in fade-in-50 zoom-in-95 duration-200 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-border/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Link2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Employee Profile Assignment
              </h3>
              <p className="text-xs text-muted-foreground">
                Target Account:{" "}
                <span className="font-semibold text-foreground">
                  {targetUser.email}
                </span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Existing Active Link Notice if already associated */}
        {(() => {
          const currentEmp = localEmployees.find(
            (e) => e.userId === targetUser.id,
          );
          if (!currentEmp) return null;
          return (
            <div className="mt-3 p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Currently linked to profile:{" "}
                  <strong>
                    {currentEmp.firstName} {currentEmp.lastName} (
                    {currentEmp.employeeCode})
                  </strong>
                </span>
              </div>
              <Badge className="bg-emerald-600 text-white text-[10px]">
                Active Link
              </Badge>
            </div>
          );
        })()}

        {/* Mode Selector Tabs */}
        <div className="mt-3 flex items-center gap-1.5 p-1 rounded-lg bg-muted/50 border border-border/50">
          <button
            type="button"
            onClick={() => {
              setMode("create");
              setErrorMsg(null);
            }}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-xs font-semibold transition-all ${
              mode === "create"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-muted-foreground hover:text-foreground hover:bg-background/50"
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>+ Create &amp; Invite Employee</span>
            <Badge
              variant="outline"
              className={`ml-1 text-[9px] py-0 px-1 border-0 ${mode === "create" ? "bg-white/20 text-white" : "bg-indigo-500/10 text-indigo-600"}`}
            >
              Onboarding
            </Badge>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode("select");
              setErrorMsg(null);
            }}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-xs font-semibold transition-all ${
              mode === "select"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-muted-foreground hover:text-foreground hover:bg-background/50"
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span>Link Existing Active Employee ({localEmployees.length})</span>
          </button>
        </div>

        {/* Global Error Banner */}
        {errorMsg && (
          <div className="mt-3 p-2.5 rounded-md bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="font-medium">{errorMsg}</span>
          </div>
        )}

        {/* ---------------- MODE 1: CREATE & INVITE NEW EMPLOYEE FORM ---------------- */}
        {mode === "create" && (
          <form
            onSubmit={handleCreateAndLink}
            className="mt-3 flex-1 overflow-y-auto space-y-4 pr-1"
          >
            {/* Header info */}
            <div className="p-2.5 rounded-lg border border-indigo-500/20 bg-indigo-500/5 text-xs text-foreground space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-indigo-600 dark:text-indigo-400">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  Create Employee &amp; Send Onboarding Invitation
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Creates an employee record in <strong>pending_approval</strong>{" "}
                status and emails an onboarding invitation to{" "}
                <strong>{targetUser.email}</strong>. Accepting the invitation
                safely links this existing login account.
              </p>
            </div>

            {/* 1. Basic & Personal Details */}
            <div className="space-y-2.5">
              <h4 className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1">
                <User className="h-3.5 w-3.5" /> 1. Personal &amp; Identity
                Details
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* First Name */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">
                    First Name <span className="text-destructive">*</span>
                  </label>
                  <Input
                    value={newFirstName}
                    onChange={(e) => setNewFirstName(e.target.value)}
                    placeholder="e.g. Jayant"
                    required
                    className="h-8 text-xs"
                  />
                </div>

                {/* Last Name */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">
                    Last Name <span className="text-destructive">*</span>
                  </label>
                  <Input
                    value={newLastName}
                    onChange={(e) => setNewLastName(e.target.value)}
                    placeholder="e.g. Kumar"
                    required
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Work Email */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground flex items-center gap-1">
                    <Mail className="h-3 w-3 text-muted-foreground" /> Work
                    Email <span className="text-destructive">*</span>
                  </label>
                  <Input
                    type="email"
                    value={newWorkEmail}
                    onChange={(e) => setNewWorkEmail(e.target.value)}
                    placeholder="user@company.com"
                    required
                    className="h-8 text-xs bg-muted/40 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Date of Joining */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground flex items-center gap-1">
                    <Calendar className="h-3 w-3 text-muted-foreground" /> Date
                    of Joining <span className="text-destructive">*</span>
                  </label>
                  <Input
                    type="date"
                    value={newDoj}
                    onChange={(e) => setNewDoj(e.target.value)}
                    required
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* 2. Organizational Placement & Hierarchy */}
            <div className="space-y-2.5 pt-2 border-t border-border/50">
              <h4 className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1">
                <Building className="h-3.5 w-3.5" /> 2. Organization, Branch
                &amp; Designation
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* Department */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">
                    Department <span className="text-destructive">*</span>
                  </label>
                  <select
                    value={newDepartmentId}
                    onChange={(e) => {
                      const nextDeptId = e.target.value;
                      setNewDepartmentId(nextDeptId);
                      if (newTeamId) {
                        const matchedTeam = localTeams.find(
                          (t) => t.id === newTeamId,
                        );
                        if (
                          !matchedTeam ||
                          (nextDeptId && matchedTeam.departmentId !== nextDeptId)
                        ) {
                          setNewTeamId("");
                        }
                      }
                    }}
                    required
                    className="w-full h-8 rounded-md border border-input bg-background px-2 text-foreground text-xs"
                  >
                    <option value="">Select Department</option>
                    {activeDepartments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Designation */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">
                    Designation <span className="text-destructive">*</span>
                  </label>
                  <select
                    value={newDesignationId}
                    onChange={(e) => setNewDesignationId(e.target.value)}
                    required
                    className="w-full h-8 rounded-md border border-input bg-background px-2 text-foreground text-xs"
                  >
                    <option value="">Select Designation</option>
                    {activeDesignations.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Branch */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">
                    Branch <span className="text-destructive">*</span>
                  </label>
                  <select
                    value={newBranchId}
                    onChange={(e) => setNewBranchId(e.target.value)}
                    required
                    className="w-full h-8 rounded-md border border-input bg-background px-2 text-foreground text-xs"
                  >
                    <option value="">Select Branch</option>
                    {activeBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* Team (Filtered by department) */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">
                    Team (Optional)
                  </label>
                  <select
                    value={newTeamId}
                    onChange={(e) => setNewTeamId(e.target.value)}
                    className="w-full h-8 rounded-md border border-input bg-background px-2 text-foreground text-xs"
                  >
                    <option value="">None / General</option>
                    {filteredTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Reporting Manager */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground flex items-center gap-1">
                    <Users className="h-3 w-3 text-muted-foreground" />{" "}
                    Reporting Manager (Optional)
                  </label>
                  <select
                    value={newReportingManagerId}
                    onChange={(e) => setNewReportingManagerId(e.target.value)}
                    className="w-full h-8 rounded-md border border-input bg-background px-2 text-foreground text-xs"
                  >
                    <option value="">None (Top Level / Self)</option>
                    {eligibleManagers.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.firstName} {emp.lastName} ({emp.employeeCode})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* 3. Employment Terms */}
            <div className="space-y-2.5 pt-2 border-t border-border/50">
              <h4 className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1">
                <Briefcase className="h-3.5 w-3.5" /> 3. Employment Terms
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Employment Type */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">
                    Employment Type <span className="text-destructive">*</span>
                  </label>
                  <select
                    value={newEmploymentType}
                    onChange={(e) =>
                      setNewEmploymentType(e.target.value as EmploymentType)
                    }
                    required
                    className="w-full h-8 rounded-md border border-input bg-background px-2 text-foreground text-xs"
                  >
                    <option value="full_time">Full Time</option>
                    <option value="part_time">Part Time</option>
                    <option value="contract">Contract</option>
                    <option value="intern">Intern</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Modal Footer for Create Mode */}
            <div className="pt-3 border-t border-border/60 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClose}
                disabled={isSubmitting}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSubmitting}
                className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    Creating &amp; Sending Invite...
                  </>
                ) : (
                  <>
                    <UserPlus className="h-3.5 w-3.5 mr-1.5" />
                    Create &amp; Send Onboarding Invite
                  </>
                )}
              </Button>
            </div>
          </form>
        )}

        {/* ---------------- MODE 2: SELECT EXISTING EMPLOYEE ---------------- */}
        {mode === "select" && (
          <div className="mt-3 flex-1 flex flex-col overflow-hidden">
            {/* Search & Filter Controls */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by employee name, code (e.g. EMP-0003), email, or department..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 text-xs h-9"
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOnlyUnassigned(true)}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                      onlyUnassigned
                        ? "bg-indigo-600 text-white"
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Unassigned Only
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnlyUnassigned(false)}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                      !onlyUnassigned
                        ? "bg-indigo-600 text-white"
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    All Employees ({localEmployees.length})
                  </button>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {filteredEmployees.length} employee
                  {filteredEmployees.length === 1 ? "" : "s"} match
                </span>
              </div>
            </div>

            {/* Employee Selection List */}
            <div className="mt-2 flex-1 overflow-y-auto max-h-[260px] border border-border/60 rounded-lg divide-y divide-border/40 p-1">
              {filteredEmployees.length === 0 ? (
                <div className="py-7 px-4 text-center text-xs text-muted-foreground space-y-3">
                  <p className="font-semibold text-foreground text-sm">
                    No available unassigned employees found
                  </p>
                  <p className="text-[11px] leading-relaxed max-w-sm mx-auto">
                    All existing employees are currently linked to user logins.
                    Instead of transferring or reassigning an existing staff
                    member, you can directly create a new employee profile for{" "}
                    <strong>{targetUser.email}</strong>!
                  </p>
                  <div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setMode("create")}
                      className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                    >
                      <UserPlus className="h-3.5 w-3.5 mr-1.5" />+ Create New
                      Employee for {targetUser.email.split("@")[0]}
                    </Button>
                  </div>
                </div>
              ) : (
                filteredEmployees.map((emp) => {
                  const isSelected = selectedEmployeeId === emp.id;
                  const isAlreadyLinked = Boolean(emp.userId);
                  const isLinkedToThisUser = emp.userId === targetUser.id;
                  const isEligibleStatus =
                    ACTIVE_MANAGER_EMPLOYMENT_STATUSES.includes(
                      emp.employmentStatus,
                    );
                  const isSelectable = !isAlreadyLinked && isEligibleStatus;
                  const deptName = emp.departmentId
                    ? deptMap.get(emp.departmentId)
                    : null;
                  const desigTitle = emp.designationId
                    ? desigMap.get(emp.designationId)
                    : null;

                  return (
                    <div
                      key={emp.id}
                      onClick={() => {
                        if (isSelectable || isLinkedToThisUser) {
                          setSelectedEmployeeId(emp.id);
                        }
                      }}
                      className={`p-2.5 rounded-md flex items-center justify-between gap-3 transition-all ${
                        !isSelectable && !isLinkedToThisUser
                          ? "opacity-60 cursor-not-allowed"
                          : isSelected
                            ? "bg-indigo-500/15 border border-indigo-500/40 cursor-pointer"
                            : "hover:bg-accent/60 cursor-pointer"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold ${
                            isSelected
                              ? "bg-indigo-600 text-white"
                              : "bg-muted text-foreground"
                          }`}
                        >
                          {emp.firstName.charAt(0)}
                          {emp.lastName.charAt(0)}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-foreground">
                              {emp.firstName} {emp.lastName}
                            </span>
                            <Badge
                              variant="outline"
                              className="text-[10px] py-0 px-1 font-mono"
                            >
                              {emp.employeeCode}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            {emp.workEmail}
                          </p>
                          <div className="flex items-center gap-2 mt-0.5 text-[10px] text-muted-foreground">
                            {deptName && (
                              <span className="flex items-center gap-0.5">
                                <Building className="h-2.5 w-2.5" /> {deptName}
                              </span>
                            )}
                            {desigTitle && (
                              <span className="flex items-center gap-0.5">
                                <Briefcase className="h-2.5 w-2.5" />{" "}
                                {desigTitle}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {isLinkedToThisUser ? (
                          <Badge
                            variant="default"
                            className="text-[10px] bg-emerald-600"
                          >
                            Current
                          </Badge>
                        ) : isAlreadyLinked ? (
                          <Badge
                            variant="outline"
                            className="text-[10px] text-amber-600 border-amber-500/30"
                          >
                            Already Linked
                          </Badge>
                        ) : !isEligibleStatus ? (
                          <Badge
                            variant="outline"
                            className="text-[10px] text-amber-600 border-amber-500/30 capitalize"
                          >
                            {emp.employmentStatus.replace("_", " ")}
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="text-[10px] text-emerald-600 border-emerald-500/30"
                          >
                            Available
                          </Badge>
                        )}
                        {isSelected && (
                          <CheckCircle2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Selection Guidance or Confirmation Banner */}
            {!selectedEmployee && filteredEmployees.length > 0 && (
              <div className="mt-3 p-2.5 rounded-lg border border-border/70 bg-muted/30 text-xs text-muted-foreground text-center">
                👆 <strong>Kisi employee par click karein:</strong> Upar list me
                se kisi employee par click karke select karein, tabhi Confirm
                button enable hoga.
              </div>
            )}

            {selectedEmployee && (
              <div
                className={`mt-3 p-3 rounded-lg border text-xs space-y-1.5 ${
                  selectedEmployee.userId &&
                  selectedEmployee.userId !== targetUser.id
                    ? "border-amber-500/40 bg-amber-500/5 text-foreground"
                    : "border-indigo-500/30 bg-indigo-500/5 text-foreground"
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                  <span>
                    {selectedEmployee.userId &&
                    selectedEmployee.userId !== targetUser.id
                      ? "Already Linked"
                      : "Assignment Confirmation"}
                  </span>
                </div>
                {selectedEmployee.userId &&
                selectedEmployee.userId !== targetUser.id ? (
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    <strong className="text-foreground">
                      {selectedEmployee.firstName} {selectedEmployee.lastName} (
                      {selectedEmployee.employeeCode})
                    </strong>{" "}
                    is already linked to another user account and cannot be
                    reassigned directly.
                  </p>
                ) : (
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Linking will associate employee profile{" "}
                    <strong className="text-foreground">
                      {selectedEmployee.firstName} {selectedEmployee.lastName} (
                      {selectedEmployee.employeeCode})
                    </strong>{" "}
                    with login account{" "}
                    <strong className="text-foreground">
                      {targetUser.email}
                    </strong>
                    . All CRM deals, leads, tasks, attendance records, and HR
                    payroll items will belong to this user.
                  </p>
                )}
              </div>
            )}

            {/* Modal Footer for Select Mode */}
            <div className="mt-3 pt-3 border-t border-border/60 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClose}
                disabled={isSubmitting}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleLinkExisting}
                disabled={
                  isSubmitting ||
                  !selectedEmployeeId ||
                  Boolean(
                    selectedEmployee?.userId &&
                    selectedEmployee.userId !== targetUser.id,
                  ) ||
                  Boolean(
                    selectedEmployee &&
                    !selectedEmployee.userId &&
                    !ACTIVE_MANAGER_EMPLOYMENT_STATUSES.includes(
                      selectedEmployee.employmentStatus,
                    ),
                  )
                }
                className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    Linking Identity...
                  </>
                ) : (
                  <>
                    <UserCheck className="h-3.5 w-3.5 mr-1.5" />
                    Confirm Assignment
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
