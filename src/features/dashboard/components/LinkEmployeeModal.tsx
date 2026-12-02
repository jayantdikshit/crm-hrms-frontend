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
  MapPin,
  Phone,
  Mail,
  User,
  Sparkles,
  Calendar,
  Users,
  ChevronDown,
  ChevronUp,
  CreditCard,
  HeartHandshake,
  Award,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  linkEmployeeToUser,
  createAndLinkEmployee,
  getDepartmentsList,
  getDesignationsList,
  getBranchesList,
  getTeamsList,
  getEmployeesList,
} from "../dashboardService";
import type {
  UserItem,
  EmployeeItem,
  DepartmentItem,
  DesignationItem,
  BranchItem,
  TeamItem,
} from "../types";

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
  // Mode: "select" (link existing employee) vs "create" (create fresh profile and link)
  const [mode, setMode] = useState<"select" | "create">("create");

  // Selection mode states
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyUnassigned, setOnlyUnassigned] = useState(true);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [forceReassign, setForceReassign] = useState(false);

  // Create mode states - Basic Details
  const [newFirstName, setNewFirstName] = useState("");
  const [newLastName, setNewLastName] = useState("");
  const [newWorkEmail, setNewWorkEmail] = useState("");
  const [newPhone, setNewPhone] = useState("+919876543210");
  const [newDob, setNewDob] = useState("");
  const [newDoj, setNewDoj] = useState(() => new Date().toISOString().split("T")[0]);

  // Create mode states - Organization Placement
  const [newDepartmentId, setNewDepartmentId] = useState("");
  const [newDesignationId, setNewDesignationId] = useState("");
  const [newBranchId, setNewBranchId] = useState("");
  const [newTeamId, setNewTeamId] = useState("");
  const [newReportingManagerId, setNewReportingManagerId] = useState("");

  // Create mode states - Employment Status & Type
  const [newEmploymentType, setNewEmploymentType] = useState("full_time");
  const [newEmploymentStatus, setNewEmploymentStatus] = useState("active");

  // Create mode states - Collapsible Advanced Sections
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Emergency Contact
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyRelation, setEmergencyRelation] = useState("Family");
  const [emergencyPhone, setEmergencyPhone] = useState("");

  // Bank Details
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifscCode, setIfscCode] = useState("");
  const [bankBranch, setBankBranch] = useState("");

  // Skills & Certifications
  const [skillsStr, setSkillsStr] = useState("");

  // Fallback states for departments, designations, branches, teams & employees
  const [localDepartments, setLocalDepartments] = useState<DepartmentItem[]>(departments);
  const [localDesignations, setLocalDesignations] = useState<DesignationItem[]>(designations);
  const [localBranches, setLocalBranches] = useState<BranchItem[]>(branches);
  const [localTeams, setLocalTeams] = useState<TeamItem[]>(teams);
  const [localEmployees, setLocalEmployees] = useState<EmployeeItem[]>(employees);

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
      const [depts, desigs, brs, tms, emps] = await Promise.all([
        departments.length === 0 ? getDepartmentsList() : Promise.resolve(null),
        designations.length === 0 ? getDesignationsList() : Promise.resolve(null),
        branches.length === 0 ? getBranchesList() : Promise.resolve(null),
        teams.length === 0 ? getTeamsList() : Promise.resolve(null),
        employees.length === 0 ? getEmployeesList() : Promise.resolve(null),
      ]);
      if (!active) return;
      if (depts && depts.length > 0) setLocalDepartments(depts);
      if (desigs && desigs.length > 0) setLocalDesignations(desigs);
      if (brs && brs.length > 0) setLocalBranches(brs);
      if (tms && tms.length > 0) setLocalTeams(tms);
      if (emps && emps.length > 0) setLocalEmployees(emps);
    };

    loadMissing();
    return () => {
      active = false;
    };
  }, [isOpen, departments.length, designations.length, branches.length, teams.length, employees.length]);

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

  // Filter teams by currently selected department
  const filteredTeams = useMemo(() => {
    if (!newDepartmentId) return localTeams;
    return localTeams.filter(
      (t) => !t.departmentId || t.departmentId === newDepartmentId
    );
  }, [localTeams, newDepartmentId]);

  // Reset & initialize form fields whenever modal opens for a targetUser
  useEffect(() => {
    if (isOpen && targetUser) {
      setErrorMsg(null);
      setSearchQuery("");
      setForceReassign(false);

      const currentEmp = localEmployees.find((e) => e.userId === targetUser.id);
      setSelectedEmployeeId(currentEmp ? currentEmp.id : null);

      const unassignedCount = localEmployees.filter(
        (e) => !e.userId || e.userId === targetUser.id
      ).length;

      if (unassignedCount === 0 && !currentEmp) {
        setMode("create");
      } else {
        setMode(currentEmp ? "select" : "create");
      }

      // Pre-fill creation form fields intelligently from user email
      const emailPrefix = targetUser.email.split("@")[0] || "User";
      const cleanName = emailPrefix.replace(/[._-]/g, " ").trim();
      const parts = cleanName.split(/\s+/);
      const first =
        parts[0] ? parts[0].charAt(0).toUpperCase() + parts[0].slice(1) : "Staff";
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
      setNewPhone("+919876543210");
      setNewDoj(new Date().toISOString().split("T")[0]);
      setNewDob("");
      setNewEmploymentType("full_time");
      setNewEmploymentStatus("active");

      setNewDepartmentId(activeDepartments[0]?.id || "");
      setNewDesignationId(activeDesignations[0]?.id || "");
      setNewBranchId(activeBranches[0]?.id || "");
      setNewTeamId("");
      setNewReportingManagerId("");

      // Reset advanced
      setEmergencyName("");
      setEmergencyRelation("Family");
      setEmergencyPhone("");
      setBankName("");
      setAccountNumber("");
      setIfscCode("");
      setBankBranch("");
      setSkillsStr("");
      setShowAdvanced(false);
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
  }, [isOpen, newDepartmentId, newDesignationId, newBranchId, activeDepartments, activeDesignations, activeBranches]);

  // Lookup maps
  const deptMap = useMemo(() => {
    const map = new Map<string, string>();
    localDepartments.forEach((d) => map.set(d.id, d.name));
    return map;
  }, [localDepartments]);

  const desigMap = useMemo(() => {
    const map = new Map<string, string>();
    localDesignations.forEach((d) => map.set(d.id, d.name || d.title || ""));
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
      const dept = emp.departmentId ? (deptMap.get(emp.departmentId) || "").toLowerCase() : "";
      const desig = emp.designationId ? (desigMap.get(emp.designationId) || "").toLowerCase() : "";

      return (
        fullName.includes(q) ||
        code.includes(q) ||
        email.includes(q) ||
        dept.includes(q) ||
        desig.includes(q)
      );
    });
  }, [localEmployees, onlyUnassigned, searchQuery, targetUser?.id, deptMap, desigMap]);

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
      await linkEmployeeToUser(selectedEmployeeId, targetUser.id, forceReassign);
      toast.success(
        forceReassign ? "Employee Reassigned Successfully" : "Employee Linked Successfully",
        {
          description: `Linked ${selectedEmployee?.firstName} ${selectedEmployee?.lastName} (${selectedEmployee?.employeeCode}) to ${targetUser.email}`,
        }
      );
      onSuccess?.();
      onClose();
    } catch (err: any) {
      if (
        err?.status === 401 ||
        err?.message?.toLowerCase().includes("unauthorized") ||
        err?.message?.toLowerCase().includes("expired")
      ) {
        setErrorMsg("Your session has expired. Please log out and sign in again.");
      } else if (
        err?.status === 409 ||
        err?.message?.toLowerCase().includes("already linked")
      ) {
        setErrorMsg("This employee is already linked to another user account. Check the 'Transfer & Reassign' box if you intend to reassign.");
      } else {
        const msg = err?.response?.data?.message || err?.message || "Failed to link employee";
        setErrorMsg(Array.isArray(msg) ? msg.join(", ") : msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // 2. Submit Create & Link New Employee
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

    // Phone regex check if provided
    if (newPhone.trim() && !/^\+?[1-9]\d{9,14}$/.test(newPhone.trim())) {
      setErrorMsg("Phone number must be valid (e.g. +919876543210 or 10-15 digits).");
      return;
    }

    // Bank IFSC regex check if provided
    if (ifscCode.trim() && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode.trim().toUpperCase())) {
      setErrorMsg("Invalid IFSC code format (e.g. SBIN0001234).");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const skillsArray = skillsStr
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const created = await createAndLinkEmployee({
        firstName: newFirstName.trim(),
        lastName: newLastName.trim(),
        workEmail: newWorkEmail.trim().toLowerCase(),
        phoneNumber: newPhone.trim() || undefined,
        dateOfJoining: newDoj,
        dateOfBirth: newDob || undefined,
        departmentId: newDepartmentId,
        designationId: newDesignationId,
        branchId: newBranchId,
        teamId: newTeamId || undefined,
        reportingManagerId: newReportingManagerId || undefined,
        employmentType: newEmploymentType,
        employmentStatus: newEmploymentStatus,
        userId: targetUser.id,
        emergencyContact:
          emergencyName.trim() && emergencyPhone.trim()
            ? {
                name: emergencyName.trim(),
                relationship: emergencyRelation.trim() || "Family",
                phoneNumber: emergencyPhone.trim(),
              }
            : undefined,
        bankDetails:
          bankName.trim() && accountNumber.trim() && ifscCode.trim()
            ? {
                bankName: bankName.trim(),
                accountNumber: accountNumber.trim(),
                ifscCode: ifscCode.trim().toUpperCase(),
                branchName: bankBranch.trim() || undefined,
              }
            : undefined,
        skills: skillsArray.length > 0 ? skillsArray : undefined,
      });

      toast.success("Employee Profile Created & Linked!", {
        description: `Created profile for ${created.firstName} ${created.lastName} (${created.employeeCode}) and auto-linked to ${targetUser.email}`,
      });
      onSuccess?.();
      onClose();
    } catch (err: any) {
      // 409 Conflict: either email already registered or employee already linked
      if (
        err?.status === 409 ||
        err?.message?.toLowerCase().includes("conflict") ||
        err?.message?.toLowerCase().includes("already exists") ||
        err?.message?.toLowerCase().includes("already linked")
      ) {
        toast.success("Employee Profile Already Linked!", {
          description: `${targetUser.email} is already linked to an employee profile in the system. Refreshing ledger...`,
        });
        onSuccess?.();
        onClose();
        return;
      }

      const rawMsg =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to create and link employee profile";
      setErrorMsg(Array.isArray(rawMsg) ? rawMsg.join(", ") : rawMsg);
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
                Target Account: <span className="font-semibold text-foreground">{targetUser.email}</span>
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
          const currentEmp = localEmployees.find((e) => e.userId === targetUser.id);
          if (!currentEmp) return null;
          return (
            <div className="mt-3 p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Currently linked to profile: <strong>{currentEmp.firstName} {currentEmp.lastName} ({currentEmp.employeeCode})</strong>
                </span>
              </div>
              <Badge className="bg-emerald-600 text-white text-[10px]">Active Link</Badge>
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
            <span>+ Create New Employee for User</span>
            <Badge variant="outline" className={`ml-1 text-[9px] py-0 px-1 border-0 ${mode === "create" ? "bg-white/20 text-white" : "bg-indigo-500/10 text-indigo-600"}`}>
              Full Schema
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
            <span>Link Existing Employee ({localEmployees.length})</span>
          </button>
        </div>

        {/* Global Error Banner */}
        {errorMsg && (
          <div className="mt-3 p-2.5 rounded-md bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="font-medium">{errorMsg}</span>
          </div>
        )}

        {/* ---------------- MODE 1: CREATE NEW EMPLOYEE FORM ---------------- */}
        {mode === "create" && (
          <form onSubmit={handleCreateAndLink} className="mt-3 flex-1 overflow-y-auto space-y-4 pr-1">
            {/* Header info */}
            <div className="p-2.5 rounded-lg border border-indigo-500/20 bg-indigo-500/5 text-xs text-foreground space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-indigo-600 dark:text-indigo-400">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Direct Employee Provisioning (Enterprise Database Schema)</span>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Creates an official employee record in MongoDB with auto-generated code (e.g. <strong>EMP-0008</strong>) and auto-binds to <strong>{targetUser.email}</strong>.
              </p>
            </div>

            {/* 1. Basic & Personal Details */}
            <div className="space-y-2.5">
              <h4 className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1">
                <User className="h-3.5 w-3.5" /> 1. Personal &amp; Identity Details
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
                    <Mail className="h-3 w-3 text-muted-foreground" /> Work Email <span className="text-destructive">*</span>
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

                {/* Phone Number */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground flex items-center gap-1">
                    <Phone className="h-3 w-3 text-muted-foreground" /> Contact Phone
                  </label>
                  <Input
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="+919876543210"
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Date of Joining */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground flex items-center gap-1">
                    <Calendar className="h-3 w-3 text-muted-foreground" /> Date of Joining <span className="text-destructive">*</span>
                  </label>
                  <Input
                    type="date"
                    value={newDoj}
                    onChange={(e) => setNewDoj(e.target.value)}
                    required
                    className="h-8 text-xs"
                  />
                </div>

                {/* Date of Birth */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground flex items-center gap-1">
                    <Calendar className="h-3 w-3 text-muted-foreground" /> Date of Birth (Optional)
                  </label>
                  <Input
                    type="date"
                    value={newDob}
                    onChange={(e) => setNewDob(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* 2. Organizational Placement & Hierarchy */}
            <div className="space-y-2.5 pt-2 border-t border-border/50">
              <h4 className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1">
                <Building className="h-3.5 w-3.5" /> 2. Organization, Branch &amp; Designation
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* Department */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">
                    Department <span className="text-destructive">*</span>
                  </label>
                  <select
                    value={newDepartmentId}
                    onChange={(e) => setNewDepartmentId(e.target.value)}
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
                        {d.name || d.title}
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
                    <Users className="h-3 w-3 text-muted-foreground" /> Reporting Manager (Optional)
                  </label>
                  <select
                    value={newReportingManagerId}
                    onChange={(e) => setNewReportingManagerId(e.target.value)}
                    className="w-full h-8 rounded-md border border-input bg-background px-2 text-foreground text-xs"
                  >
                    <option value="">None (Top Level / Self)</option>
                    {localEmployees.map((emp) => (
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
                    onChange={(e) => setNewEmploymentType(e.target.value)}
                    required
                    className="w-full h-8 rounded-md border border-input bg-background px-2 text-foreground text-xs"
                  >
                    <option value="full_time">Full Time</option>
                    <option value="part_time">Part Time</option>
                    <option value="contract">Contract</option>
                    <option value="intern">Intern</option>
                  </select>
                </div>

                {/* Employment Status */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">
                    Employment Status <span className="text-destructive">*</span>
                  </label>
                  <select
                    value={newEmploymentStatus}
                    onChange={(e) => setNewEmploymentStatus(e.target.value)}
                    required
                    className="w-full h-8 rounded-md border border-input bg-background px-2 text-foreground text-xs"
                  >
                    <option value="active">Active</option>
                    <option value="probation">Probation</option>
                    <option value="notice_period">Notice Period</option>
                  </select>
                </div>
              </div>
            </div>

            {/* 4. Collapsible Advanced Sections (Emergency Contact, Bank, Skills) */}
            <div className="pt-2 border-t border-border/50">
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="w-full flex items-center justify-between p-2 rounded-lg bg-muted/40 hover:bg-muted/70 text-xs font-semibold text-foreground transition-colors"
              >
                <span className="flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5 text-indigo-500" />
                  Additional Details (Bank, Emergency Contact, Skills)
                </span>
                {showAdvanced ? (
                  <ChevronUp className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-muted-foreground" />
                )}
              </button>

              {showAdvanced && (
                <div className="mt-3 space-y-3.5 p-3 rounded-lg border border-border/60 bg-card/50 text-xs">
                  {/* Emergency Contact */}
                  <div className="space-y-2">
                    <span className="font-semibold text-foreground flex items-center gap-1 text-[11px]">
                      <HeartHandshake className="h-3.5 w-3.5 text-rose-500" /> Emergency Contact
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <Input
                        value={emergencyName}
                        onChange={(e) => setEmergencyName(e.target.value)}
                        placeholder="Contact Name"
                        className="h-8 text-xs"
                      />
                      <Input
                        value={emergencyRelation}
                        onChange={(e) => setEmergencyRelation(e.target.value)}
                        placeholder="Relationship (e.g. Spouse)"
                        className="h-8 text-xs"
                      />
                      <Input
                        value={emergencyPhone}
                        onChange={(e) => setEmergencyPhone(e.target.value)}
                        placeholder="Phone (e.g. +919876543210)"
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>

                  {/* Bank Details */}
                  <div className="space-y-2 pt-2 border-t border-border/40">
                    <span className="font-semibold text-foreground flex items-center gap-1 text-[11px]">
                      <CreditCard className="h-3.5 w-3.5 text-emerald-500" /> Bank Details
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <Input
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder="Bank Name (e.g. HDFC Bank)"
                        className="h-8 text-xs"
                      />
                      <Input
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value)}
                        placeholder="Account Number (9-18 digits)"
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <Input
                        value={ifscCode}
                        onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                        placeholder="IFSC Code (e.g. HDFC0001234)"
                        className="h-8 text-xs font-mono uppercase"
                      />
                      <Input
                        value={bankBranch}
                        onChange={(e) => setBankBranch(e.target.value)}
                        placeholder="Bank Branch Name"
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>

                  {/* Skills */}
                  <div className="space-y-1.5 pt-2 border-t border-border/40">
                    <label className="font-semibold text-foreground flex items-center gap-1 text-[11px]">
                      <Award className="h-3.5 w-3.5 text-indigo-500" /> Skills (Comma-separated)
                    </label>
                    <Input
                      value={skillsStr}
                      onChange={(e) => setSkillsStr(e.target.value)}
                      placeholder="e.g. React, Node.js, TypeScript, PostgreSQL"
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
              )}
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
                    Creating &amp; Linking...
                  </>
                ) : (
                  <>
                    <UserPlus className="h-3.5 w-3.5 mr-1.5" />
                    Create Profile &amp; Link to {targetUser.email.split("@")[0]}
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
                  {filteredEmployees.length} employee{filteredEmployees.length === 1 ? "" : "s"} match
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
                    All existing employees are currently linked to user logins. Instead of transferring or reassigning an existing staff member, you can directly create a new employee profile for <strong>{targetUser.email}</strong>!
                  </p>
                  <div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setMode("create")}
                      className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                    >
                      <UserPlus className="h-3.5 w-3.5 mr-1.5" />
                      + Create New Employee for {targetUser.email.split("@")[0]}
                    </Button>
                  </div>
                </div>
              ) : (
                filteredEmployees.map((emp) => {
                  const isSelected = selectedEmployeeId === emp.id;
                  const isAlreadyLinked = Boolean(emp.userId);
                  const isLinkedToThisUser = emp.userId === targetUser.id;
                  const deptName = emp.departmentId ? deptMap.get(emp.departmentId) : null;
                  const desigTitle = emp.designationId ? desigMap.get(emp.designationId) : null;

                  return (
                    <div
                      key={emp.id}
                      onClick={() => setSelectedEmployeeId(emp.id)}
                      className={`p-2.5 rounded-md flex items-center justify-between gap-3 cursor-pointer transition-all ${
                        isSelected
                          ? "bg-indigo-500/15 border border-indigo-500/40"
                          : "hover:bg-accent/60"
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
                            <Badge variant="outline" className="text-[10px] py-0 px-1 font-mono">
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
                                <Briefcase className="h-2.5 w-2.5" /> {desigTitle}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {isLinkedToThisUser ? (
                          <Badge variant="default" className="text-[10px] bg-emerald-600">
                            Current
                          </Badge>
                        ) : isAlreadyLinked ? (
                          <Badge variant="outline" className="text-[10px] text-amber-600 border-amber-500/30">
                            Already Linked
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] text-emerald-600 border-emerald-500/30">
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
                👆 <strong>Kisi employee par click karein:</strong> Upar list me se kisi employee par click karke select karein, tabhi Confirm button enable hoga.
              </div>
            )}

            {selectedEmployee && (
              <div
                className={`mt-3 p-3 rounded-lg border text-xs space-y-1.5 ${
                  selectedEmployee.userId && selectedEmployee.userId !== targetUser.id
                    ? "border-amber-500/40 bg-amber-500/5 text-foreground"
                    : "border-indigo-500/30 bg-indigo-500/5 text-foreground"
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                  <span>
                    {selectedEmployee.userId && selectedEmployee.userId !== targetUser.id
                      ? "Reassignment Confirmation"
                      : "Assignment Confirmation"}
                  </span>
                </div>
                {selectedEmployee.userId && selectedEmployee.userId !== targetUser.id ? (
                  <div className="space-y-2 pt-0.5">
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      <strong className="text-foreground">
                        {selectedEmployee.firstName} {selectedEmployee.lastName} ({selectedEmployee.employeeCode})
                      </strong>{" "}
                      is currently assigned to another user account. Check the box below if you wish to transfer and reassign this employee to <strong>{targetUser.email}</strong>.
                    </p>
                    <label className="flex items-start gap-2 p-2 rounded-md bg-background border border-border cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={forceReassign}
                        onChange={(e) => setForceReassign(e.target.checked)}
                        className="mt-0.5 rounded border-input h-3.5 w-3.5 text-indigo-600 focus:ring-indigo-500"
                      />
                      <div className="text-[11px] text-foreground">
                        <span className="font-semibold block text-indigo-600 dark:text-indigo-400">
                          Transfer &amp; Reassign to {targetUser.email}
                        </span>
                        <span className="text-muted-foreground text-[10px]">
                          As Super Admin, unbind from the previous user and link to this account.
                        </span>
                      </div>
                    </label>
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Linking will associate employee profile{" "}
                    <strong className="text-foreground">
                      {selectedEmployee.firstName} {selectedEmployee.lastName} ({selectedEmployee.employeeCode})
                    </strong>{" "}
                    with login account{" "}
                    <strong className="text-foreground">{targetUser.email}</strong>. All CRM deals, leads, tasks, attendance records, and HR payroll items will belong to this user.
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
                  Boolean(selectedEmployee?.userId && selectedEmployee.userId !== targetUser.id && !forceReassign)
                }
                className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    {forceReassign ? "Reassigning..." : "Linking Identity..."}
                  </>
                ) : (
                  <>
                    <UserCheck className="h-3.5 w-3.5 mr-1.5" />
                    {forceReassign ? "Transfer & Reassign" : "Confirm Assignment"}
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
