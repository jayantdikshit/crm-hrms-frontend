"use client";

import React, { useState, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Briefcase,
  MapPin,
  Plus,
  Search,
  RefreshCw,
  Edit2,
  Trash2,
  Loader2,
  Check,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ConfirmActionModal } from "@/components/ui/confirm-modal";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { invalidateBranchQueries } from "@/features/hr/branches/branchesService";
import { invalidateDepartmentQueries } from "@/features/hr/departments/departmentsService";
import { invalidateDesignationQueries } from "@/features/hr/designations/designationsService";
import {
  createDepartment,
  updateDepartment,
  toggleDepartmentStatus,
  deleteDepartment,
  createDesignation,
  updateDesignation,
  toggleDesignationStatus,
  deleteDesignation,
  createBranch,
  updateBranch,
  toggleBranchStatus,
  deleteBranch,
} from "../dashboardService";
import type { DepartmentItem, DesignationItem, BranchItem } from "../types";

interface OrganizationStructurePanelProps {
  departments: DepartmentItem[];
  designations: DesignationItem[];
  branches: BranchItem[];
  onRefresh: () => void;
}

type OrgItem = DepartmentItem | DesignationItem | BranchItem;

export function OrganizationStructurePanel({
  departments,
  designations,
  branches,
  onRefresh,
}: OrganizationStructurePanelProps) {
  const queryClient = useQueryClient();
  // Active sub-tab
  const [subTab, setSubTab] = useState<"departments" | "designations" | "branches">("departments");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  // Modal states for Create / Edit
  const [modalType, setModalType] = useState<"dept" | "desig" | "branch" | null>(null);
  const [editItem, setEditItem] = useState<OrgItem | null>(null); // If editing, holds the item

  // Form states
  const [formName, setFormName] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formAddress, setFormAddress] = useState("");
  const [formTimezone, setFormTimezone] = useState("Asia/Kolkata");

  // In-flight operation states
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionInProgressId, setActionInProgressId] = useState<string | null>(null);
  const [confirmDeleteOrg, setConfirmDeleteOrg] = useState<{
    type: "dept" | "desig" | "branch";
    item: OrgItem;
  } | null>(null);

  // Filtered lists
  const filteredDepartments = useMemo(() => {
    return departments.filter((d) => {
      if (statusFilter === "active" && d.isActive === false) return false;
      if (statusFilter === "inactive" && d.isActive !== false) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        d.name.toLowerCase().includes(q) ||
        (d.description && d.description.toLowerCase().includes(q))
      );
    });
  }, [departments, statusFilter, searchQuery]);

  const filteredDesignations = useMemo(() => {
    return designations.filter((d) => {
      if (statusFilter === "active" && d.isActive === false) return false;
      if (statusFilter === "inactive" && d.isActive !== false) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        d.name.toLowerCase().includes(q) ||
        (d.description && d.description.toLowerCase().includes(q))
      );
    });
  }, [designations, statusFilter, searchQuery]);

  const filteredBranches = useMemo(() => {
    return branches.filter((b) => {
      if (statusFilter === "active" && b.isActive === false) return false;
      if (statusFilter === "inactive" && b.isActive !== false) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        b.name.toLowerCase().includes(q) ||
        (b.address && b.address.toLowerCase().includes(q))
      );
    });
  }, [branches, statusFilter, searchQuery]);

  // Open modal handlers
  const handleOpenCreateModal = (type: "dept" | "desig" | "branch") => {
    setModalType(type);
    setEditItem(null);
    setFormName("");
    setFormDescription("");
    setFormAddress("");
    setFormTimezone("Asia/Kolkata");
  };

  const handleOpenEditModal = (type: "dept" | "desig" | "branch", item: OrgItem) => {
    setModalType(type);
    setEditItem(item);
    setFormName(item.name || "");
    setFormDescription("description" in item ? item.description || "" : "");
    setFormAddress("address" in item ? item.address || "" : "");
    setFormTimezone("timezone" in item ? item.timezone || "Asia/Kolkata" : "Asia/Kolkata");
  };

  const handleCloseModal = () => {
    setModalType(null);
    setEditItem(null);
  };

  // Submit Create or Update
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      toast.error("Name is required");
      return;
    }

    setIsSubmitting(true);
    try {
      if (modalType === "dept") {
        if (editItem) {
          await updateDepartment(editItem.id, {
            name: formName.trim(),
            description: formDescription.trim(),
          });
          toast.success("Department Updated Successfully");
        } else {
          await createDepartment({
            name: formName.trim(),
            description: formDescription.trim() || undefined,
          });
          toast.success("Department Created Successfully");
        }
        await invalidateDepartmentQueries(queryClient);
      } else if (modalType === "desig") {
        if (editItem) {
          await updateDesignation(editItem.id, {
            name: formName.trim(),
            description: formDescription.trim(),
          });
          toast.success("Designation Updated Successfully");
        } else {
          await createDesignation({
            name: formName.trim(),
            description: formDescription.trim() || undefined,
          });
          toast.success("Designation Created Successfully");
        }
        await invalidateDesignationQueries(queryClient);
      } else if (modalType === "branch") {
        if (editItem) {
          await updateBranch(editItem.id, {
            name: formName.trim(),
            address: formAddress.trim(),
            timezone: formTimezone.trim(),
          });
          toast.success("Branch Updated Successfully");
        } else {
          await createBranch({
            name: formName.trim(),
            address: formAddress.trim() || undefined,
            timezone: formTimezone.trim() || undefined,
          });
          toast.success("Branch Created Successfully");
        }
        await invalidateBranchQueries(queryClient);
      }

      handleCloseModal();
      onRefresh();
    } catch (err: unknown) {
      toast.error("Operation Failed", {
        description: getErrorMessage(err, "An error occurred while saving."),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Status Toggle Handlers
  const handleToggleStatus = async (type: "dept" | "desig" | "branch", item: OrgItem) => {
    const nextStatus = item.isActive === false ? true : false;
    setActionInProgressId(item.id);
    try {
      if (type === "dept") {
        await toggleDepartmentStatus(item.id, nextStatus);
        await invalidateDepartmentQueries(queryClient);
        toast.success(`Department ${nextStatus ? "Activated" : "Deactivated"}`);
      } else if (type === "desig") {
        await toggleDesignationStatus(item.id, nextStatus);
        await invalidateDesignationQueries(queryClient);
        toast.success(`Designation ${nextStatus ? "Activated" : "Deactivated"}`);
      } else if (type === "branch") {
        await toggleBranchStatus(item.id, nextStatus);
        await invalidateBranchQueries(queryClient);
        toast.success(`Branch ${nextStatus ? "Activated" : "Deactivated"}`);
      }
      onRefresh();
    } catch (err: unknown) {
      toast.error("Status update failed", { description: getErrorMessage(err) });
    } finally {
      setActionInProgressId(null);
    }
  };

  // Delete Handlers
  const handleDeleteItem = (type: "dept" | "desig" | "branch", item: OrgItem) => {
    setConfirmDeleteOrg({ type, item });
  };

  const executeDeleteOrgItem = async () => {
    if (!confirmDeleteOrg) return;
    const { type, item } = confirmDeleteOrg;
    setActionInProgressId(item.id);
    try {
      if (type === "dept") {
        await deleteDepartment(item.id);
        await invalidateDepartmentQueries(queryClient);
        toast.success("Department Deleted");
      } else if (type === "desig") {
        await deleteDesignation(item.id);
        await invalidateDesignationQueries(queryClient);
        toast.success("Designation Deleted");
      } else if (type === "branch") {
        await deleteBranch(item.id);
        await invalidateBranchQueries(queryClient);
        toast.success("Branch Deleted");
      }
      setConfirmDeleteOrg(null);
      onRefresh();
    } catch (err: unknown) {
      toast.error("Delete failed", { description: getErrorMessage(err) });
    } finally {
      setActionInProgressId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-Tabs Navigation & Quick Add Actions */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-b border-border/50 pb-2">
        <div className="flex items-center gap-1.5 p-1 rounded-lg bg-muted/40 border border-border/40">
          <button
            type="button"
            onClick={() => {
              setSubTab("departments");
              setSearchQuery("");
            }}
            className={`flex items-center gap-1.5 py-1 px-3 rounded-md text-xs font-semibold transition-all ${
              subTab === "departments"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-muted-foreground hover:text-foreground hover:bg-background/50"
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>Departments ({departments.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab("designations");
              setSearchQuery("");
            }}
            className={`flex items-center gap-1.5 py-1 px-3 rounded-md text-xs font-semibold transition-all ${
              subTab === "designations"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-muted-foreground hover:text-foreground hover:bg-background/50"
            }`}
          >
            <Briefcase className="h-3.5 w-3.5" />
            <span>Designations ({designations.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab("branches");
              setSearchQuery("");
            }}
            className={`flex items-center gap-1.5 py-1 px-3 rounded-md text-xs font-semibold transition-all ${
              subTab === "branches"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-muted-foreground hover:text-foreground hover:bg-background/50"
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>Branches ({branches.length})</span>
          </button>
        </div>

        {/* Action Button */}
        <div>
          {subTab === "departments" && (
            <Button
              size="sm"
              onClick={() => handleOpenCreateModal("dept")}
              className="text-xs h-8 bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              Add Department
            </Button>
          )}

          {subTab === "designations" && (
            <Button
              size="sm"
              onClick={() => handleOpenCreateModal("desig")}
              className="text-xs h-8 bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              Add Designation
            </Button>
          )}

          {subTab === "branches" && (
            <Button
              size="sm"
              onClick={() => handleOpenCreateModal("branch")}
              className="text-xs h-8 bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              Add Branch
            </Button>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder={`Search ${subTab}...`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-8 text-xs h-8"
          />
        </div>

        <div className="flex items-center gap-2 text-xs">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
            className="h-8 rounded-md border border-input bg-background px-2 text-foreground text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>

          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            className="h-8 text-xs border-border"
          >
            <RefreshCw className="h-3 w-3 mr-1" /> Refresh
          </Button>
        </div>
      </div>

      {/* Table Content */}
      <div className="rounded-xl border border-border/70 bg-card overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          {/* 1. DEPARTMENTS TABLE */}
          {subTab === "departments" && (
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/30 text-muted-foreground border-b border-border/50 text-[10px] uppercase font-semibold">
                <tr>
                  <th className="py-2.5 px-4">Department Name</th>
                  <th className="py-2.5 px-3">Description</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {filteredDepartments.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-muted-foreground">
                      No departments found. Click &quot;Add Department&quot; to create one.
                    </td>
                  </tr>
                ) : (
                  filteredDepartments.map((dept) => {
                    const isBusy = actionInProgressId === dept.id;
                    const isActive = dept.isActive !== false;

                    return (
                      <tr key={dept.id} className="hover:bg-muted/20 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="h-7 w-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xs shrink-0">
                              <Building2 className="h-3.5 w-3.5" />
                            </div>
                            <span className="font-semibold text-foreground text-xs">
                              {dept.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-muted-foreground text-xs">
                          {dept.description || "—"}
                        </td>
                        <td className="py-3 px-3">
                          <Badge
                            variant={isActive ? "default" : "outline"}
                            className={`text-[10px] py-0 px-1.5 font-semibold ${
                              isActive
                                ? "bg-emerald-600 hover:bg-emerald-600"
                                : "text-muted-foreground"
                            }`}
                          >
                            {isActive ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenEditModal("dept", dept)}
                              disabled={isBusy}
                              className="text-[11px] h-7 px-2 border-border"
                            >
                              <Edit2 className="h-3 w-3 mr-1" /> Edit
                            </Button>

                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleToggleStatus("dept", dept)}
                              disabled={isBusy}
                              title={isActive ? "Deactivate" : "Activate"}
                              className="text-[11px] h-7 px-2 border-border"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : isActive ? (
                                <X className="h-3 w-3 text-rose-500" />
                              ) : (
                                <Check className="h-3 w-3 text-emerald-500" />
                              )}
                            </Button>

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteItem("dept", dept)}
                              disabled={isBusy}
                              className="text-[11px] h-7 px-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {/* 2. DESIGNATIONS TABLE */}
          {subTab === "designations" && (
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/30 text-muted-foreground border-b border-border/50 text-[10px] uppercase font-semibold">
                <tr>
                  <th className="py-2.5 px-4">Designation Name</th>
                  <th className="py-2.5 px-3">Description</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {filteredDesignations.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-muted-foreground">
                      No designations found. Click &quot;Add Designation&quot; to create one.
                    </td>
                  </tr>
                ) : (
                  filteredDesignations.map((desig) => {
                    const isBusy = actionInProgressId === desig.id;
                    const isActive = desig.isActive !== false;
                    const title = desig.name || "";

                    return (
                      <tr key={desig.id} className="hover:bg-muted/20 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="h-7 w-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xs shrink-0">
                              <Briefcase className="h-3.5 w-3.5" />
                            </div>
                            <span className="font-semibold text-foreground text-xs">
                              {title}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-muted-foreground text-xs">
                          {desig.description || "—"}
                        </td>
                        <td className="py-3 px-3">
                          <Badge
                            variant={isActive ? "default" : "outline"}
                            className={`text-[10px] py-0 px-1.5 font-semibold ${
                              isActive
                                ? "bg-emerald-600 hover:bg-emerald-600"
                                : "text-muted-foreground"
                            }`}
                          >
                            {isActive ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenEditModal("desig", desig)}
                              disabled={isBusy}
                              className="text-[11px] h-7 px-2 border-border"
                            >
                              <Edit2 className="h-3 w-3 mr-1" /> Edit
                            </Button>

                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleToggleStatus("desig", desig)}
                              disabled={isBusy}
                              title={isActive ? "Deactivate" : "Activate"}
                              className="text-[11px] h-7 px-2 border-border"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : isActive ? (
                                <X className="h-3 w-3 text-rose-500" />
                              ) : (
                                <Check className="h-3 w-3 text-emerald-500" />
                              )}
                            </Button>

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteItem("desig", desig)}
                              disabled={isBusy}
                              className="text-[11px] h-7 px-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {/* 3. BRANCHES TABLE */}
          {subTab === "branches" && (
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/30 text-muted-foreground border-b border-border/50 text-[10px] uppercase font-semibold">
                <tr>
                  <th className="py-2.5 px-4">Branch Location</th>
                  <th className="py-2.5 px-3">Physical Address</th>
                  <th className="py-2.5 px-3">Timezone</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {filteredBranches.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-muted-foreground">
                      No branches found. Click &quot;Add Branch&quot; to configure an office location.
                    </td>
                  </tr>
                ) : (
                  filteredBranches.map((br) => {
                    const isBusy = actionInProgressId === br.id;
                    const isActive = br.isActive !== false;

                    return (
                      <tr key={br.id} className="hover:bg-muted/20 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="h-7 w-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xs shrink-0">
                              <MapPin className="h-3.5 w-3.5" />
                            </div>
                            <span className="font-semibold text-foreground text-xs">
                              {br.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-muted-foreground text-xs">
                          {br.address || "—"}
                        </td>
                        <td className="py-3 px-3 text-muted-foreground font-mono text-[11px]">
                          {br.timezone || "Asia/Kolkata"}
                        </td>
                        <td className="py-3 px-3">
                          <Badge
                            variant={isActive ? "default" : "outline"}
                            className={`text-[10px] py-0 px-1.5 font-semibold ${
                              isActive
                                ? "bg-emerald-600 hover:bg-emerald-600"
                                : "text-muted-foreground"
                            }`}
                          >
                            {isActive ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenEditModal("branch", br)}
                              disabled={isBusy}
                              className="text-[11px] h-7 px-2 border-border"
                            >
                              <Edit2 className="h-3 w-3 mr-1" /> Edit
                            </Button>

                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleToggleStatus("branch", br)}
                              disabled={isBusy}
                              title={isActive ? "Deactivate" : "Activate"}
                              className="text-[11px] h-7 px-2 border-border"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : isActive ? (
                                <X className="h-3 w-3 text-rose-500" />
                              ) : (
                                <Check className="h-3 w-3 text-emerald-500" />
                              )}
                            </Button>

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteItem("branch", br)}
                              disabled={isBusy}
                              className="text-[11px] h-7 px-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Create / Edit Modal Dialog */}
      {modalType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
            onClick={handleCloseModal}
          />
          <div className="relative z-50 w-full max-w-md rounded-xl border border-border bg-card p-5 shadow-2xl animate-in fade-in-50 zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-border/60">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                  {modalType === "dept" ? (
                    <Building2 className="h-4 w-4" />
                  ) : modalType === "desig" ? (
                    <Briefcase className="h-4 w-4" />
                  ) : (
                    <MapPin className="h-4 w-4" />
                  )}
                </div>
                <h3 className="text-sm font-bold text-foreground">
                  {editItem ? "Edit" : "Add"}{" "}
                  {modalType === "dept"
                    ? "Department"
                    : modalType === "desig"
                    ? "Designation"
                    : "Branch"}
                </h3>
              </div>
              <button
                onClick={handleCloseModal}
                className="p-1 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="mt-3.5 space-y-3">
              {/* Name field */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">
                  {modalType === "dept"
                    ? "Department Name"
                    : modalType === "desig"
                    ? "Designation Title"
                    : "Branch Name"}{" "}
                  <span className="text-destructive">*</span>
                </label>
                <Input
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder={
                    modalType === "dept"
                      ? "e.g. Marketing & Sales"
                      : modalType === "desig"
                      ? "e.g. Lead Frontend Engineer"
                      : "e.g. Mumbai Corporate Branch"
                  }
                  required
                  className="h-8 text-xs"
                />
              </div>

              {/* Description field (Dept & Desig) */}
              {(modalType === "dept" || modalType === "desig") && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">
                    Description (Optional)
                  </label>
                  <Input
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Functional role or team scope..."
                    className="h-8 text-xs"
                  />
                </div>
              )}

              {/* Address field (Branch) */}
              {modalType === "branch" && (
                <>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">
                      Physical Address (Optional)
                    </label>
                    <Input
                      value={formAddress}
                      onChange={(e) => setFormAddress(e.target.value)}
                      placeholder="e.g. Bandra Kurla Complex, Mumbai, MH"
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">
                      Local Timezone
                    </label>
                    <Input
                      value={formTimezone}
                      onChange={(e) => setFormTimezone(e.target.value)}
                      placeholder="Asia/Kolkata"
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </>
              )}

              {/* Footer */}
              <div className="pt-3 border-t border-border/60 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCloseModal}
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
                      Saving...
                    </>
                  ) : editItem ? (
                    "Save Changes"
                  ) : (
                    "Create Record"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmActionModal
        isOpen={Boolean(confirmDeleteOrg)}
        onClose={() => setConfirmDeleteOrg(null)}
        onConfirm={executeDeleteOrgItem}
        isPending={Boolean(
          confirmDeleteOrg && actionInProgressId === confirmDeleteOrg.item.id,
        )}
        title="Delete Organization Record"
        description={
          confirmDeleteOrg
            ? `Are you sure you want to delete "${confirmDeleteOrg.item.name || "item"}"?`
            : ""
        }
        confirmLabel="Delete Record"
      />
    </div>
  );
}
