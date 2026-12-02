"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { type ColumnDef } from "@tanstack/react-table";
import {
  Plus,
  Search,
  RefreshCw,
  UserCheck,
  Mail,
  Building,
  Briefcase,
  Calendar,
  Eye,
  Pencil,
  Trash2,
  Landmark,
  FileArchive,
  DollarSign,
  History,
  Download,
  Upload,
  Loader2,
  Clock,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { DataTable } from "@/components/tables/DataTable";
import {
  listEmployees,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  updateEmployeeStatus,
  getEmployeeStatusHistory,
  getEmployeeBankDetails,
  listEmployeeDocuments,
  uploadEmployeeDocument,
  getEmployeeDocumentDownloadUrl,
  deleteEmployeeDocument,
} from "@/features/hr/employees/employeesService";
import {
  getDepartmentsList,
  getDesignationsList,
  getBranchesList,
  getTeamsList,
} from "@/features/dashboard/dashboardService";
import {
  listShifts,
  assignEmployeeShift,
} from "@/features/hr/attendance/attendanceService";
import {
  listSalaryStructures,
  getCurrentEmployeeSalary,
  getEmployeeSalaryHistory,
  assignEmployeeSalary,
} from "@/features/hr/salary/salaryService";
import type {
  Employee,
  CreateEmployeeInput,
  EmployeeDocumentCategory,
} from "@/features/hr/employees/types";

const EMP_STATUS_VARIANTS: Record<string, "success" | "warning" | "secondary" | "destructive"> = {
  active: "success",
  ACTIVE: "success",
  probation: "warning",
  PROBATION: "warning",
  notice_period: "secondary",
  terminated: "destructive",
  TERMINATED: "destructive",
  resigned: "secondary",
  RESIGNED: "secondary",
};

const DOC_CATEGORIES: EmployeeDocumentCategory[] = [
  "ID_PROOF",
  "RESUME",
  "OFFER_LETTER",
  "CERTIFICATE",
  "CONTRACT",
  "SALARY_SLIP",
  "TAX_DOCUMENT",
  "OTHER",
];

function emptyForm(defaults?: { deptId?: string; desigId?: string; branchId?: string }): CreateEmployeeInput {
  return {
    firstName: "",
    lastName: "",
    workEmail: "",
    phoneNumber: "",
    dateOfJoining: new Date().toISOString().split("T")[0],
    dateOfBirth: "",
    departmentId: defaults?.deptId || "",
    designationId: defaults?.desigId || "",
    branchId: defaults?.branchId || "",
    teamId: "",
    reportingManagerId: "",
    employmentType: "full_time",
    employmentStatus: "active",
    emergencyContact: { name: "", relationship: "Family", phoneNumber: "" },
    bankDetails: { bankName: "", accountNumber: "", ifscCode: "", branchName: "" },
  };
}

export default function EmployeesPage() {
  const { hasPermission, hasAnyPermission } = useAuth();
  const queryClient = useQueryClient();

  const canCreate = hasPermission("employees.create");
  const canEdit = hasPermission("employees.edit");
  const canDelete = hasPermission("employees.delete");
  const canViewSalary = hasAnyPermission("employee.salaries.view", "salary.view");
  const canAssignSalary = hasPermission("employee.salaries.assign");
  const canAssignShift = hasPermission("attendance.edit");

  const [searchTerm, setSearchTerm] = React.useState("");
  const [deptFilter, setDeptFilter] = React.useState("");
  const [branchFilter, setBranchFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");

  // Create / Edit modal state
  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [editingEmployee, setEditingEmployee] = React.useState<Employee | null>(null);
  const [formData, setFormData] = React.useState<CreateEmployeeInput>(emptyForm());

  // 360° Details modal state
  const [selectedEmp, setSelectedEmp] = React.useState<Employee | null>(null);
  const [detailTab, setDetailTab] = React.useState<"profile" | "status" | "bank" | "docs" | "salary">("profile");
  const [newStatus, setNewStatus] = React.useState<"active" | "probation" | "notice_period" | "terminated" | "resigned">("active");
  const [statusReason, setStatusReason] = React.useState("");
  const [docCategory, setDocCategory] = React.useState<EmployeeDocumentCategory>("ID_PROOF");
  const [docFile, setDocFile] = React.useState<File | null>(null);
  const [assignStructId, setAssignStructId] = React.useState("");
  const [assignEffectiveFrom, setAssignEffectiveFrom] = React.useState(
    () => new Date().toISOString().split("T")[0]
  );
  const [selectedShiftId, setSelectedShiftId] = React.useState("");

  const { data: empRes, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["employees", deptFilter, branchFilter, statusFilter],
    queryFn: () =>
      listEmployees({
        departmentId: deptFilter || undefined,
        branchId: branchFilter || undefined,
        employmentStatus: statusFilter || undefined,
        limit: 100,
      }),
  });
  const employees = empRes?.data || [];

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
  const { data: shifts = [] } = useQuery({
    queryKey: ["shifts-for-emp"],
    queryFn: () => listShifts({ isActive: true }),
    enabled: canAssignShift,
  });
  const { data: salaryStructsRes } = useQuery({
    queryKey: ["salary-structures-active"],
    queryFn: () => listSalaryStructures({ isActive: true, limit: 100 }),
    enabled: canViewSalary || canAssignSalary,
  });
  const salaryStructures = salaryStructsRes?.data || [];

  const deptMap = React.useMemo(() => {
    const m: Record<string, string> = {};
    departments.forEach((d) => (m[d.id] = d.name));
    return m;
  }, [departments]);

  const desigMap = React.useMemo(() => {
    const m: Record<string, string> = {};
    designations.forEach((d) => (m[d.id] = d.name || d.title || ""));
    return m;
  }, [designations]);

  const branchMap = React.useMemo(() => {
    const m: Record<string, string> = {};
    branches.forEach((b) => (m[b.id] = b.name));
    return m;
  }, [branches]);

  const openCreateModal = () => {
    setEditingEmployee(null);
    setFormData(
      emptyForm({
        deptId: departments.find((d) => d.isActive !== false)?.id || "",
        desigId: designations.find((d) => d.isActive !== false)?.id || "",
        branchId: branches.find((b) => b.isActive !== false)?.id || "",
      })
    );
    setIsFormOpen(true);
  };

  const openEditModal = (emp: Employee) => {
    setEditingEmployee(emp);
    setFormData({
      firstName: emp.firstName,
      lastName: emp.lastName,
      workEmail: emp.workEmail,
      phoneNumber: emp.phoneNumber || "",
      dateOfJoining: emp.dateOfJoining ? emp.dateOfJoining.slice(0, 10) : new Date().toISOString().split("T")[0],
      dateOfBirth: emp.dateOfBirth ? emp.dateOfBirth.slice(0, 10) : "",
      departmentId: emp.departmentId || "",
      designationId: emp.designationId || "",
      branchId: emp.branchId || "",
      teamId: emp.teamId || "",
      reportingManagerId: emp.reportingManagerId || "",
      employmentType: (String(emp.employmentType || "full_time").toLowerCase() as any),
      employmentStatus: (String(emp.employmentStatus || "active").toLowerCase() as any),
      emergencyContact: {
        name: emp.emergencyContact?.name || "",
        relationship: emp.emergencyContact?.relationship || "Family",
        phoneNumber: emp.emergencyContact?.phoneNumber || "",
      },
      bankDetails: { bankName: "", accountNumber: "", ifscCode: "", branchName: "" },
    });
    setIsFormOpen(true);
  };

  const saveEmployeeMutation = useMutation({
    mutationFn: async () => {
      if (editingEmployee) {
        return updateEmployee(editingEmployee.id, formData);
      }
      return createEmployee(formData);
    },
    onSuccess: () => {
      toast.success(editingEmployee ? "Employee profile updated" : "Employee created successfully");
      setIsFormOpen(false);
      queryClient.invalidateQueries({ queryKey: ["employees"] });
    },
    onError: (err: any) => {
      toast.error("Failed to save employee", { description: err?.message });
    },
  });

  // Queries for selected employee 360 modal
  const selectedId = selectedEmp?.id || "";
  const { data: statusHistoryRes, refetch: refetchHistory } = useQuery({
    queryKey: ["emp-status-history", selectedId],
    queryFn: () => getEmployeeStatusHistory(selectedId, { limit: 30 }),
    enabled: Boolean(selectedId) && detailTab === "status",
  });
  const { data: bankDetails, isLoading: loadingBank } = useQuery({
    queryKey: ["emp-bank", selectedId],
    queryFn: () => getEmployeeBankDetails(selectedId),
    enabled: Boolean(selectedId) && detailTab === "bank",
  });
  const { data: docsRes, refetch: refetchDocs } = useQuery({
    queryKey: ["emp-docs-drawer", selectedId],
    queryFn: () => listEmployeeDocuments(selectedId, { limit: 50 }),
    enabled: Boolean(selectedId) && detailTab === "docs",
  });
  const { data: currentSalary, refetch: refetchCurrentSal } = useQuery({
    queryKey: ["emp-sal-current", selectedId],
    queryFn: () => getCurrentEmployeeSalary(selectedId),
    enabled: Boolean(selectedId) && detailTab === "salary" && canViewSalary,
  });
  const { data: salaryHistoryRes, refetch: refetchSalHistory } = useQuery({
    queryKey: ["emp-sal-history", selectedId],
    queryFn: () => getEmployeeSalaryHistory(selectedId, { limit: 20 }),
    enabled: Boolean(selectedId) && detailTab === "salary" && canViewSalary,
  });

  const openDetails = (emp: Employee) => {
    setSelectedEmp(emp);
    setDetailTab("profile");
    setNewStatus((String(emp.employmentStatus || "active").toLowerCase() as any));
    setStatusReason("");
    setSelectedShiftId(emp.shiftId || "");
  };

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmp) return;
    try {
      const updated = await updateEmployeeStatus(selectedEmp.id, {
        employmentStatus: newStatus,
        reason: statusReason.trim() || undefined,
      });
      setSelectedEmp(updated);
      toast.success("Employment status updated");
      setStatusReason("");
      refetchHistory();
      queryClient.invalidateQueries({ queryKey: ["employees"] });
    } catch (err: any) {
      toast.error("Failed to update status", { description: err?.message });
    }
  };

  const handleAssignShift = async () => {
    if (!selectedEmp) return;
    try {
      await assignEmployeeShift(selectedEmp.id, selectedShiftId || null);
      toast.success(selectedShiftId ? "Shift assigned to employee" : "Reverted to default shift");
      queryClient.invalidateQueries({ queryKey: ["employees"] });
    } catch (err: any) {
      toast.error("Shift assignment failed", { description: err?.message });
    }
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmp || !docFile) return;
    try {
      await uploadEmployeeDocument(selectedEmp.id, docFile, docCategory);
      toast.success("Document uploaded");
      setDocFile(null);
      refetchDocs();
    } catch (err: any) {
      toast.error("Upload failed", { description: err?.message });
    }
  };

  const handleAssignSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmp || !assignStructId) return;
    try {
      await assignEmployeeSalary(selectedEmp.id, {
        salaryStructureId: assignStructId,
        effectiveFrom: assignEffectiveFrom,
      });
      toast.success("Salary structure assigned cleanly");
      refetchCurrentSal();
      refetchSalHistory();
    } catch (err: any) {
      toast.error("Salary assignment failed", { description: err?.message });
    }
  };

  const handleDeleteEmployee = async (emp: Employee) => {
    if (!confirm(`Soft-delete employee ${emp.firstName} ${emp.lastName} (${emp.employeeCode})?`)) {
      return;
    }
    try {
      await deleteEmployee(emp.id);
      toast.success("Employee deleted");
      queryClient.invalidateQueries({ queryKey: ["employees"] });
    } catch (err: any) {
      toast.error("Delete failed", { description: err?.message });
    }
  };

  const filtered = React.useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return employees;
    return employees.filter(
      (e) =>
        e.firstName?.toLowerCase().includes(term) ||
        e.lastName?.toLowerCase().includes(term) ||
        e.workEmail?.toLowerCase().includes(term) ||
        e.employeeCode?.toLowerCase().includes(term) ||
        (e.departmentId && deptMap[e.departmentId]?.toLowerCase().includes(term)) ||
        (e.designationId && desigMap[e.designationId]?.toLowerCase().includes(term))
    );
  }, [employees, searchTerm, deptMap, desigMap]);

  const columns = React.useMemo<ColumnDef<Employee>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Employee",
        cell: ({ row }) => {
          const e = row.original;
          return (
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                {e.firstName?.[0]}
                {e.lastName?.[0]}
              </div>
              <div>
                <div className="font-semibold text-foreground flex items-center gap-1.5">
                  {e.firstName} {e.lastName}
                  <Badge variant="outline" className="text-[10px] font-mono">
                    {e.employeeCode}
                  </Badge>
                </div>
                <div className="text-xs text-muted-foreground flex items-center gap-1">
                  <Briefcase className="h-3 w-3" />
                  {desigMap[e.designationId] || e.designationTitle || "Staff"}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "department",
        header: "Dept & Branch",
        cell: ({ row }) => {
          const e = row.original;
          return (
            <div className="text-xs">
              <div className="font-medium text-foreground flex items-center gap-1">
                <Building className="h-3 w-3 text-muted-foreground" />
                {deptMap[e.departmentId] || e.departmentName || "—"}
              </div>
              <div className="text-muted-foreground">
                {branchMap[e.branchId] || e.branchName || "—"}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "contact",
        header: "Contact",
        cell: ({ row }) => (
          <div className="text-xs space-y-0.5">
            <div className="flex items-center gap-1.5">
              <Mail className="h-3 w-3 text-muted-foreground" />
              <span>{row.original.workEmail}</span>
            </div>
            {row.original.phoneNumber && (
              <div className="text-muted-foreground">{row.original.phoneNumber}</div>
            )}
          </div>
        ),
      },
      {
        accessorKey: "employmentStatus",
        header: "Status",
        cell: ({ row }) => {
          const status = row.original.employmentStatus || "active";
          return (
            <Badge variant={EMP_STATUS_VARIANTS[status] || "secondary"} className="text-[11px] capitalize">
              {status.replace("_", " ")}
            </Badge>
          );
        },
      },
      {
        accessorKey: "dateOfJoining",
        header: "Joined",
        cell: ({ row }) => (
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Calendar className="h-3 w-3" />
            {row.original.dateOfJoining
              ? new Date(row.original.dateOfJoining).toLocaleDateString()
              : "—"}
          </div>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => openDetails(row.original)}
              className="h-7 px-2 text-xs gap-1"
              title="View 360 Profile, Status, Bank, Docs & Salary"
            >
              <Eye className="h-3.5 w-3.5" />
              360°
            </Button>
            {canEdit && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => openEditModal(row.original)}
                className="h-7 px-2"
                title="Edit Employee"
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
            )}
            {canDelete && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleDeleteEmployee(row.original)}
                className="h-7 px-2 text-rose-600"
                title="Soft Delete Employee"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        ),
      },
    ],
    [deptMap, desigMap, branchMap, canEdit, canDelete]
  );

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Employee Directory
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Complete staff profiles, organizational placement, status history, KYC documents, bank details, and salary snapshots.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          {canCreate && (
            <Button size="sm" onClick={openCreateModal} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Add Employee
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search name, code, email, role..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="h-9 px-3 rounded-md border border-input bg-background text-xs"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="h-9 px-3 rounded-md border border-input bg-background text-xs"
        >
          <option value="">All Branches</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-3 rounded-md border border-input bg-background text-xs"
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="probation">Probation</option>
          <option value="notice_period">Notice Period</option>
          <option value="resigned">Resigned</option>
          <option value="terminated">Terminated</option>
        </select>
        <Badge variant="secondary" className="text-xs px-3 py-1">
          <UserCheck className="h-3.5 w-3.5 mr-1 text-emerald-500" />
          {filtered.length} Staff
        </Badge>
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        isLoading={isLoading}
        emptyMessage="No employee profiles matched your filters."
      />

      {/* Create / Edit Employee Modal */}
      <Modal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editingEmployee ? `Edit Employee: ${editingEmployee.employeeCode}` : "Onboard New Employee"}
        description="Strict schema validation against Departments, Designations, Branches, and Teams."
        className="max-w-2xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveEmployeeMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="First Name"
              required
              value={formData.firstName}
              onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
            />
            <Input
              label="Last Name"
              required
              value={formData.lastName}
              onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
            />
            <Input
              label="Work Email"
              type="email"
              required
              value={formData.workEmail}
              onChange={(e) => setFormData({ ...formData, workEmail: e.target.value })}
            />
            <Input
              label="Phone Number"
              placeholder="+919876543210"
              value={formData.phoneNumber || ""}
              onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
            />
            <Input
              label="Date of Joining"
              type="date"
              required
              value={formData.dateOfJoining}
              onChange={(e) => setFormData({ ...formData, dateOfJoining: e.target.value })}
            />
            <Input
              label="Date of Birth (Optional)"
              type="date"
              value={formData.dateOfBirth || ""}
              onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Department"
              required
              value={formData.departmentId}
              onChange={(e) => setFormData({ ...formData, departmentId: e.target.value })}
            >
              <option value="">Select Dept</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
            <Select
              label="Designation"
              required
              value={formData.designationId}
              onChange={(e) => setFormData({ ...formData, designationId: e.target.value })}
            >
              <option value="">Select Role</option>
              {designations.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name || d.title}
                </option>
              ))}
            </Select>
            <Select
              label="Branch"
              required
              value={formData.branchId}
              onChange={(e) => setFormData({ ...formData, branchId: e.target.value })}
            >
              <option value="">Select Branch</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Team (Optional)"
              value={formData.teamId || ""}
              onChange={(e) => setFormData({ ...formData, teamId: e.target.value })}
            >
              <option value="">None</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
            <Select
              label="Reporting Manager (Optional)"
              value={formData.reportingManagerId || ""}
              onChange={(e) => setFormData({ ...formData, reportingManagerId: e.target.value })}
            >
              <option value="">None</option>
              {employees
                .filter((e) => e.id !== editingEmployee?.id)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.firstName} {e.lastName} ({e.employeeCode})
                  </option>
                ))}
            </Select>
            <Select
              label="Employment Type"
              value={formData.employmentType}
              onChange={(e) => setFormData({ ...formData, employmentType: e.target.value as any })}
            >
              <option value="full_time">Full Time</option>
              <option value="part_time">Part Time</option>
              <option value="contract">Contract</option>
              <option value="intern">Intern</option>
            </Select>
            <Select
              label="Employment Status"
              value={formData.employmentStatus}
              onChange={(e) => setFormData({ ...formData, employmentStatus: e.target.value as any })}
            >
              <option value="active">Active</option>
              <option value="probation">Probation</option>
              <option value="notice_period">Notice Period</option>
              <option value="resigned">Resigned</option>
              <option value="terminated">Terminated</option>
            </Select>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <Button type="button" variant="outline" onClick={() => setIsFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveEmployeeMutation.isPending}>
              {saveEmployeeMutation.isPending
                ? "Saving..."
                : editingEmployee
                ? "Save Profile"
                : "Create Employee"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* 360° Employee Inspector Modal */}
      <Modal
        isOpen={Boolean(selectedEmp)}
        onClose={() => setSelectedEmp(null)}
        title={selectedEmp ? `${selectedEmp.firstName} ${selectedEmp.lastName} (${selectedEmp.employeeCode})` : ""}
        description={selectedEmp?.workEmail}
        className="max-w-3xl"
      >
        {selectedEmp && (
          <div className="space-y-4">
            {/* Tabs */}
            <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
              <Button
                size="sm"
                variant={detailTab === "profile" ? "default" : "ghost"}
                onClick={() => setDetailTab("profile")}
                className="h-7 text-xs gap-1"
              >
                <UserCheck className="h-3.5 w-3.5" /> Overview &amp; Shift
              </Button>
              <Button
                size="sm"
                variant={detailTab === "status" ? "default" : "ghost"}
                onClick={() => setDetailTab("status")}
                className="h-7 text-xs gap-1"
              >
                <History className="h-3.5 w-3.5" /> Status History
              </Button>
              <Button
                size="sm"
                variant={detailTab === "bank" ? "default" : "ghost"}
                onClick={() => setDetailTab("bank")}
                className="h-7 text-xs gap-1"
              >
                <Landmark className="h-3.5 w-3.5" /> Bank Details
              </Button>
              <Button
                size="sm"
                variant={detailTab === "docs" ? "default" : "ghost"}
                onClick={() => setDetailTab("docs")}
                className="h-7 text-xs gap-1"
              >
                <FileArchive className="h-3.5 w-3.5" /> Documents
              </Button>
              {canViewSalary && (
                <Button
                  size="sm"
                  variant={detailTab === "salary" ? "default" : "ghost"}
                  onClick={() => setDetailTab("salary")}
                  className="h-7 text-xs gap-1"
                >
                  <DollarSign className="h-3.5 w-3.5" /> Salary &amp; CTC
                </Button>
              )}
            </div>

            {detailTab === "profile" && (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 rounded-lg border border-border bg-muted/20">
                  <div>
                    <span className="text-muted-foreground block">Department</span>
                    <strong>{deptMap[selectedEmp.departmentId] || selectedEmp.departmentId}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Designation</span>
                    <strong>{desigMap[selectedEmp.designationId] || selectedEmp.designationId}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Branch</span>
                    <strong>{branchMap[selectedEmp.branchId] || selectedEmp.branchId}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Employment Type</span>
                    <strong className="capitalize">{String(selectedEmp.employmentType).replace("_", " ")}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Current Status</span>
                    <Badge variant={EMP_STATUS_VARIANTS[selectedEmp.employmentStatus] || "secondary"}>
                      {selectedEmp.employmentStatus}
                    </Badge>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">User Account Linked</span>
                    <strong>{selectedEmp.userId ? "Yes" : "Not Linked"}</strong>
                  </div>
                </div>

                {canAssignShift && (
                  <div className="p-3 rounded-lg border border-border space-y-2">
                    <p className="font-semibold flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-indigo-600" /> Assigned Work Shift
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedShiftId}
                        onChange={(e) => setSelectedShiftId(e.target.value)}
                        className="h-8 px-2.5 rounded-md border border-input bg-background text-xs flex-1 min-w-[200px]"
                      >
                        <option value="">Organization Default Shift</option>
                        {shifts.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.code}: {s.startTime} - {s.endTime})
                          </option>
                        ))}
                      </select>
                      <Button size="sm" onClick={handleAssignShift} className="h-8 text-xs">
                        Update Shift
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {detailTab === "status" && (
              <div className="space-y-4">
                {canEdit && (
                  <form onSubmit={handleUpdateStatus} className="p-3 rounded-lg border border-border bg-muted/20 flex flex-wrap items-end gap-2">
                    <div>
                      <label className="block text-xs font-medium mb-1">New Status</label>
                      <select
                        value={newStatus}
                        onChange={(e) => setNewStatus(e.target.value as any)}
                        className="h-8 px-2.5 rounded-md border border-input bg-background text-xs"
                      >
                        <option value="active">Active</option>
                        <option value="probation">Probation</option>
                        <option value="notice_period">Notice Period</option>
                        <option value="resigned">Resigned</option>
                        <option value="terminated">Terminated</option>
                      </select>
                    </div>
                    <div className="flex-1 min-w-[180px]">
                      <Input
                        label="Audit Reason"
                        placeholder="Probation completed / resignation submitted..."
                        value={statusReason}
                        onChange={(e) => setStatusReason(e.target.value)}
                      />
                    </div>
                    <Button type="submit" size="sm">Apply Transition</Button>
                  </form>
                )}
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {(statusHistoryRes?.data || []).length === 0 ? (
                    <p className="text-xs text-muted-foreground py-4 text-center">No status transitions recorded.</p>
                  ) : (
                    (statusHistoryRes?.data || []).map((h, i) => (
                      <div key={h.id || h._id || i} className="p-2.5 rounded border border-border text-xs flex items-center justify-between">
                        <div>
                          <span className="font-semibold">{h.previousStatus}</span> &rarr;{" "}
                          <span className="font-semibold text-indigo-600">{h.newStatus}</span>
                          {h.reason && <p className="text-muted-foreground mt-0.5">{h.reason}</p>}
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          {new Date(h.changedAt).toLocaleString()}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {detailTab === "bank" && (
              <div className="p-4 rounded-lg border border-border text-xs">
                {loadingBank ? (
                  <Loader2 className="h-4 w-4 animate-spin inline mr-2" />
                ) : !bankDetails || (!bankDetails.bankName && !bankDetails.accountNumber) ? (
                  <p className="text-muted-foreground">No bank details on file for this employee.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <div><span className="text-muted-foreground block">Bank Name</span><strong>{bankDetails.bankName || "—"}</strong></div>
                    <div><span className="text-muted-foreground block">Account Number</span><strong className="font-mono">{bankDetails.accountNumber || "—"}</strong></div>
                    <div><span className="text-muted-foreground block">IFSC Code</span><strong className="font-mono">{bankDetails.ifscCode || "—"}</strong></div>
                    <div><span className="text-muted-foreground block">Branch</span><strong>{bankDetails.branchName || "—"}</strong></div>
                  </div>
                )}
              </div>
            )}

            {detailTab === "docs" && (
              <div className="space-y-3">
                {canEdit && (
                  <form onSubmit={handleUploadDoc} className="flex flex-wrap items-end gap-2 p-3 rounded border border-border bg-muted/20">
                    <select
                      value={docCategory}
                      onChange={(e) => setDocCategory(e.target.value as EmployeeDocumentCategory)}
                      className="h-8 px-2 rounded border border-input bg-background text-xs"
                    >
                      {DOC_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <input
                      type="file"
                      accept="application/pdf,image/jpeg,image/png"
                      onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                      className="text-xs flex-1"
                    />
                    <Button type="submit" size="sm" disabled={!docFile} className="gap-1 h-8">
                      <Upload className="h-3.5 w-3.5" /> Upload
                    </Button>
                  </form>
                )}
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {(docsRes?.data || []).length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-4">No documents uploaded.</p>
                  ) : (
                    (docsRes?.data || []).map((doc) => (
                      <div key={doc.id} className="p-2.5 rounded border border-border flex items-center justify-between text-xs">
                        <div>
                          <span className="font-semibold">{doc.originalFileName}</span>{" "}
                          <Badge variant="info" className="text-[10px] ml-1">{doc.category}</Badge>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs gap-1"
                            onClick={async () => {
                              const url = await getEmployeeDocumentDownloadUrl(selectedEmp.id, doc.id);
                              window.open(url, "_blank", "noopener,noreferrer");
                            }}
                          >
                            <Download className="h-3 w-3" /> Open
                          </Button>
                          {canEdit && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-rose-600"
                              onClick={async () => {
                                await deleteEmployeeDocument(selectedEmp.id, doc.id);
                                refetchDocs();
                              }}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {detailTab === "salary" && canViewSalary && (
              <div className="space-y-4 text-xs">
                {canAssignSalary && (
                  <form onSubmit={handleAssignSalary} className="p-3 rounded border border-border bg-muted/20 flex flex-wrap items-end gap-2">
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-xs font-medium mb-1">Assign Salary Structure</label>
                      <select
                        value={assignStructId}
                        onChange={(e) => setAssignStructId(e.target.value)}
                        required
                        className="h-8 w-full px-2.5 rounded border border-input bg-background text-xs"
                      >
                        <option value="">Select Template...</option>
                        {salaryStructures.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.code}) — {s.salaryBasis} {s.salaryAmount.toLocaleString()} / {s.salaryFrequency}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Effective From</label>
                      <Input
                        type="date"
                        required
                        value={assignEffectiveFrom}
                        onChange={(e) => setAssignEffectiveFrom(e.target.value)}
                      />
                    </div>
                    <Button type="submit" size="sm">Assign Salary</Button>
                  </form>
                )}

                {currentSalary ? (
                  <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 space-y-2">
                    <div className="flex items-center justify-between font-semibold">
                      <span>Current Compensation Snapshot ({currentSalary.salaryBasis} • Effective {currentSalary.effectiveFrom})</span>
                      <Badge variant="success">{currentSalary.status}</Badge>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div><span className="text-muted-foreground block">Monthly Gross</span><strong>{currentSalary.salarySnapshot.grossSalaryMonthly.toLocaleString()}</strong></div>
                      <div><span className="text-muted-foreground block">Monthly CTC</span><strong>{currentSalary.salarySnapshot.totalCtcMonthly.toLocaleString()}</strong></div>
                      <div><span className="text-muted-foreground block">Monthly Deductions</span><strong>{currentSalary.salarySnapshot.totalEmployeeDeductionsMonthly.toLocaleString()}</strong></div>
                      <div><span className="text-muted-foreground block">Est. Net Monthly</span><strong className="text-emerald-600">{currentSalary.salarySnapshot.estimatedNetSalaryMonthly.toLocaleString()}</strong></div>
                    </div>
                  </div>
                ) : (
                  <p className="text-muted-foreground">No currently effective salary assignment.</p>
                )}

                {(salaryHistoryRes?.data || []).length > 0 && (
                  <div className="space-y-1.5">
                    <p className="font-semibold">Revision History</p>
                    {(salaryHistoryRes?.data || []).map((item) => (
                      <div key={item.id} className="p-2 rounded border border-border flex items-center justify-between">
                        <span>{item.effectiveFrom} &rarr; {item.effectiveTo || "Present"} ({item.salaryBasis})</span>
                        <span>CTC/mo: {item.totalCtcMonthly.toLocaleString()} • Net/mo: {item.estimatedNetSalaryMonthly.toLocaleString()}</span>
                        <Badge variant="secondary">{item.status}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
