"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  DollarSign,
  Plus,
  RefreshCw,
  Calculator,
  Layers,
  UserCheck,
  Pencil,
  CheckCircle2,
  XCircle,
  Loader2,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Modal } from "@/components/ui/modal";
import {
  listSalaryComponents,
  createSalaryComponent,
  updateSalaryComponent,
  toggleSalaryComponentStatus,
  listSalaryStructures,
  getSalaryStructureById,
  createSalaryStructure,
  toggleSalaryStructureStatus,
  calculateSalaryPreview,
  getCurrentEmployeeSalary,
  getEmployeeSalaryHistory,
  assignEmployeeSalary,
} from "@/features/hr/salary/salaryService";
import {
  employeeKeys,
  invalidateEmployeeSalaryQueries,
} from "@/features/hr/employees/employeesService";
import { ORG_LIST_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import { AsyncEmployeeSelect } from "@/features/hr/shared/components/AsyncEmployeeSelect";
import type {
  SalaryComponentItem,
  SalaryComponentType,
  SalaryStructureBasis,
  SalaryStructureBreakupResult,
  SalaryStructureComponentInput,
  SalaryStructureFrequency,
  StructureComponentCalculationType,
  StructureComponentPercentageBasis,
} from "@/features/hr/salary/types";

function money(val?: number) {
  return (val ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export default function PayrollPage() {
  return (
    <React.Suspense
      fallback={
        <div className="p-8 text-center text-xs text-muted-foreground">
          Loading salary management...
        </div>
      }
    >
      <PayrollPageContent />
    </React.Suspense>
  );
}

function PayrollPageContent() {
  const { hasPermission, hasAnyPermission } = useAuth();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();

  const canViewComp = hasPermission("salary.components.view");
  const canCreateComp = hasPermission("salary.components.create");
  const canEditComp = hasPermission("salary.components.edit");
  const canViewStruct = hasPermission("salary.structures.view");
  const canCreateStruct = hasPermission("salary.structures.create");
  const canEditStruct = hasPermission("salary.structures.edit");
  const canViewEmpSal = hasPermission("employee.salaries.view");
  const canAssignEmpSal = hasPermission("employee.salaries.assign");
  const canViewEmployees = hasPermission("employees.view");
  const canLookupPayrollEmployees = hasAnyPermission(
    "employees.view",
    "employee.salaries.view",
    "employee.salaries.assign",
  );

  const initialQueryEmployeeId = React.useMemo(() => {
    if (!canViewEmpSal && !canAssignEmpSal) return "";
    const raw = searchParams.get("employeeId")?.trim() || "";
    return /^[0-9a-fA-F]{24}$/.test(raw) ? raw : "";
  }, [searchParams, canViewEmpSal, canAssignEmpSal]);

  const [tab, setTab] = React.useState<"assignments" | "structures" | "components">(
    canViewEmpSal ? "assignments" : canViewStruct ? "structures" : "components"
  );

  // Employee Salary Assignment state (starts empty unless explicit authorized employeeId param)
  const [selectedEmpId, setSelectedEmpId] = React.useState(
    initialQueryEmployeeId,
  );
  const [assignStructId, setAssignStructId] = React.useState("");
  const [assignEffDate, setAssignEffDate] = React.useState(() => new Date().toISOString().split("T")[0]);

  // Components Modal state
  const [compModalOpen, setCompModalOpen] = React.useState(false);
  const [editingComp, setEditingComp] = React.useState<SalaryComponentItem | null>(null);
  const [compForm, setCompForm] = React.useState({
    name: "",
    code: "",
    type: "EARNING" as SalaryComponentType,
    isTaxable: true,
    isStatutory: false,
    description: "",
  });

  // Structure Modal & Calculator state
  const [structModalOpen, setStructModalOpen] = React.useState(false);
  const [structForm, setStructForm] = React.useState({
    name: "",
    code: "",
    description: "",
    salaryBasis: "CTC" as SalaryStructureBasis,
    salaryFrequency: "MONTHLY" as SalaryStructureFrequency,
    salaryAmount: 50000,
  });
  const [structItems, setStructItems] = React.useState<SalaryStructureComponentInput[]>([]);
  const [previewResult, setPreviewResult] = React.useState<SalaryStructureBreakupResult | null>(null);
  const [selectedStructId, setSelectedStructId] = React.useState<string>("");

  // Queries
  const { data: compRes, refetch: refetchComps } = useQuery({
    queryKey: ["salary-components"],
    queryFn: () => listSalaryComponents({ limit: 100 }),
    enabled: canViewComp || canCreateStruct,
  });
  const components = React.useMemo(() => compRes?.data || [], [compRes?.data]);

  const { data: structRes, refetch: refetchStructs } = useQuery({
    queryKey: ["salary-structures"],
    queryFn: () => listSalaryStructures({ limit: 100 }),
    enabled: canViewStruct || canAssignEmpSal,
  });
  const structures = structRes?.data || [];

  const { data: structDetail } = useQuery({
    queryKey: ["salary-structure-detail", selectedStructId],
    queryFn: () => getSalaryStructureById(selectedStructId),
    enabled: Boolean(selectedStructId),
  });

  const { data: currentSalary, isLoading: loadingCurrSal, refetch: refetchCurrSal } = useQuery({
    queryKey: employeeKeys.salaryCurrent(selectedEmpId),
    queryFn: ({ signal }) =>
      getCurrentEmployeeSalary(selectedEmpId, undefined, { signal }),
    enabled: Boolean(selectedEmpId) && canViewEmpSal,
    staleTime: ORG_LIST_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });

  const { data: salaryHistoryRes, refetch: refetchSalHistory } = useQuery({
    queryKey: employeeKeys.salaryHistory(selectedEmpId, { limit: 20 }),
    queryFn: ({ signal }) =>
      getEmployeeSalaryHistory(selectedEmpId, { limit: 20 }, { signal }),
    enabled: Boolean(selectedEmpId) && canViewEmpSal,
    staleTime: ORG_LIST_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });

  const saveComponentMutation = useMutation({
    mutationFn: () =>
      editingComp ? updateSalaryComponent(editingComp.id, compForm) : createSalaryComponent(compForm),
    onSuccess: () => {
      toast.success(editingComp ? "Salary component updated" : "Salary component created");
      setCompModalOpen(false);
      refetchComps();
    },
    onError: (err: unknown) => toast.error("Failed to save component", { description: getErrorMessage(err) }),
  });

  const handleAddStructComponent = () => {
    const unused = components.find((c) => c.isActive && !structItems.some((i) => i.componentId === c.id));
    if (!unused) {
      toast.warning("All active components have already been added.");
      return;
    }
    setStructItems((prev) => [
      ...prev,
      { componentId: unused.id, calculationType: "FIXED", amount: 5000 },
    ]);
  };

  const handleCalculatePreview = async () => {
    if (structItems.length === 0) {
      toast.warning("Add at least one component line item to calculate.");
      return;
    }
    try {
      const res = await calculateSalaryPreview({
        salaryBasis: structForm.salaryBasis,
        salaryFrequency: structForm.salaryFrequency,
        salaryAmount: Number(structForm.salaryAmount),
        components: structItems,
      });
      setPreviewResult(res);
      toast.success("Salary breakup calculated successfully");
    } catch (err: unknown) {
      toast.error("Calculation error", { description: getErrorMessage(err) });
    }
  };

  const saveStructureMutation = useMutation({
    mutationFn: () =>
      createSalaryStructure({
        ...structForm,
        salaryAmount: Number(structForm.salaryAmount),
        components: structItems,
      }),
    onSuccess: () => {
      toast.success("Salary structure created cleanly");
      setStructModalOpen(false);
      setPreviewResult(null);
      refetchStructs();
    },
    onError: (err: unknown) => toast.error("Failed to create structure", { description: getErrorMessage(err) }),
  });

  const handleAssignSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmpId || !assignStructId) return;
    const targetEmpId = selectedEmpId;
    try {
      await assignEmployeeSalary(targetEmpId, {
        salaryStructureId: assignStructId,
        effectiveFrom: assignEffDate,
      });
      toast.success("Salary assigned to employee");
      await invalidateEmployeeSalaryQueries(queryClient, targetEmpId);
    } catch (err: unknown) {
      toast.error("Failed to assign salary", { description: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <DollarSign className="h-6 w-6 text-emerald-600" />
            Salary Structures, Components &amp; Compensation
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Live CTC/Gross salary engine with exact component formulas, real-time calculation preview, and immutable employee salary snapshots.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            refetchComps();
            refetchStructs();
            refetchCurrSal();
            refetchSalHistory();
          }}
          className="gap-1.5"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh All
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {canViewEmpSal && (
          <Button
            size="sm"
            variant={tab === "assignments" ? "default" : "outline"}
            onClick={() => setTab("assignments")}
            className="text-xs gap-1.5"
          >
            <UserCheck className="h-3.5 w-3.5" /> Employee Salaries
          </Button>
        )}
        {canViewStruct && (
          <Button
            size="sm"
            variant={tab === "structures" ? "default" : "outline"}
            onClick={() => setTab("structures")}
            className="text-xs gap-1.5"
          >
            <Calculator className="h-3.5 w-3.5" /> Salary Structures ({structures.length})
          </Button>
        )}
        {canViewComp && (
          <Button
            size="sm"
            variant={tab === "components" ? "default" : "outline"}
            onClick={() => setTab("components")}
            className="text-xs gap-1.5"
          >
            <Layers className="h-3.5 w-3.5" /> Salary Components ({components.length})
          </Button>
        )}
      </div>

      {/* TAB 1: EMPLOYEE SALARIES */}
      {tab === "assignments" && canViewEmpSal && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="p-4 border-border space-y-3">
              <AsyncEmployeeSelect
                label="Select Employee"
                value={selectedEmpId}
                onChange={(id) => {
                  setSelectedEmpId(id);
                  setAssignStructId("");
                }}
                allowClear
                purpose="payroll"
                canResolveById={canViewEmployees}
                enabled={
                  (canViewEmpSal || canAssignEmpSal) && canLookupPayrollEmployees
                }
                placeholder="Select Employee..."
                searchPlaceholder="Search employee by name or code..."
              />

              {canAssignEmpSal && Boolean(selectedEmpId) && (
                <form onSubmit={handleAssignSalary} className="pt-3 border-t border-border space-y-2.5">
                  <p className="text-xs font-bold">Assign / Revise Salary Structure</p>
                  <select
                    value={assignStructId}
                    onChange={(e) => setAssignStructId(e.target.value)}
                    required
                    className="flex h-9 w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
                  >
                    <option value="">Choose Active Structure...</option>
                    {structures.filter((s) => s.isActive).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.salaryBasis} {money(s.salaryAmount)} / {s.salaryFrequency})
                      </option>
                    ))}
                  </select>
                  <Input
                    label="Effective From"
                    type="date"
                    required
                    value={assignEffDate}
                    onChange={(e) => setAssignEffDate(e.target.value)}
                  />
                  <Button type="submit" size="sm" className="w-full">
                    Assign Compensation
                  </Button>
                </form>
              )}
            </Card>

            <Card className="p-4 border-border lg:col-span-2">
              <CardTitle className="text-sm font-bold mb-3">
                Current Effective Compensation Snapshot
              </CardTitle>
              {!selectedEmpId ? (
                <div className="py-10 text-center text-xs text-muted-foreground">
                  Select an employee to view or assign compensation.
                </div>
              ) : loadingCurrSal ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin inline mr-1.5" /> Loading salary snapshot...
                </div>
              ) : !currentSalary ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  No active salary structure assigned to this employee yet.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-lg border border-border bg-muted/20">
                      <span className="text-[11px] text-muted-foreground block">Monthly Gross</span>
                      <span className="text-lg font-extrabold">{money(currentSalary.salarySnapshot.grossSalaryMonthly)}</span>
                    </div>
                    <div className="p-3 rounded-lg border border-border bg-muted/20">
                      <span className="text-[11px] text-muted-foreground block">Monthly CTC</span>
                      <span className="text-lg font-extrabold text-indigo-600">{money(currentSalary.salarySnapshot.totalCtcMonthly)}</span>
                    </div>
                    <div className="p-3 rounded-lg border border-border bg-muted/20">
                      <span className="text-[11px] text-muted-foreground block">Deductions/Mo</span>
                      <span className="text-lg font-extrabold text-rose-600">{money(currentSalary.salarySnapshot.totalEmployeeDeductionsMonthly)}</span>
                    </div>
                    <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10">
                      <span className="text-[11px] text-muted-foreground block">Est. Net Pay/Mo</span>
                      <span className="text-lg font-extrabold text-emerald-600">{money(currentSalary.salarySnapshot.estimatedNetSalaryMonthly)}</span>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/50 border-b border-border text-muted-foreground">
                        <tr>
                          <th className="py-2 px-3 text-left">Component</th>
                          <th className="py-2 px-3 text-left">Category</th>
                          <th className="py-2 px-3 text-right">Monthly</th>
                          <th className="py-2 px-3 text-right">Annual</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {[
                          ...(currentSalary.salarySnapshot.earnings || []),
                          ...(currentSalary.salarySnapshot.employeeDeductions || []),
                          ...(currentSalary.salarySnapshot.employerContributions || []),
                        ].map((item) => (
                          <tr key={item.componentId}>
                            <td className="py-2 px-3 font-medium">
                              {item.name} <span className="font-mono text-[10px] text-muted-foreground">({item.code})</span>
                            </td>
                            <td className="py-2 px-3">
                              <Badge variant={item.type === "EARNING" ? "success" : item.type === "EMPLOYEE_DEDUCTION" ? "destructive" : "info"} className="text-[10px]">
                                {item.type.replace("_", " ")}
                              </Badge>
                            </td>
                            <td className="py-2 px-3 text-right font-mono">{money(item.monthlyAmount)}</td>
                            <td className="py-2 px-3 text-right font-mono">{money(item.annualAmount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </Card>
          </div>

          {Boolean(selectedEmpId) && (salaryHistoryRes?.data || []).length > 0 && (
            <Card className="border-border overflow-hidden">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold">Revision History</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 border-b border-border text-muted-foreground">
                    <tr>
                      <th className="py-2 px-4 text-left">Effective Window</th>
                      <th className="py-2 px-4 text-left">Basis &amp; Input</th>
                      <th className="py-2 px-4 text-right">Monthly Gross</th>
                      <th className="py-2 px-4 text-right">Monthly CTC</th>
                      <th className="py-2 px-4 text-right">Est. Net/Mo</th>
                      <th className="py-2 px-4 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {(salaryHistoryRes?.data || []).map((h) => (
                      <tr key={h.id}>
                        <td className="py-2 px-4 font-mono">{h.effectiveFrom} &rarr; {h.effectiveTo || "Ongoing"}</td>
                        <td className="py-2 px-4">{h.salaryBasis} {money(h.salaryAmount)} ({h.salaryFrequency})</td>
                        <td className="py-2 px-4 text-right font-mono">{money(h.grossSalaryMonthly)}</td>
                        <td className="py-2 px-4 text-right font-mono">{money(h.totalCtcMonthly)}</td>
                        <td className="py-2 px-4 text-right font-mono font-semibold text-emerald-600">{money(h.estimatedNetSalaryMonthly)}</td>
                        <td className="py-2 px-4 text-center"><Badge variant="secondary">{h.status}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: SALARY STRUCTURES */}
      {tab === "structures" && canViewStruct && (
        <div className="space-y-4">
          {canCreateStruct && (
            <Button
              size="sm"
              onClick={() => {
                setPreviewResult(null);
                setStructForm({
                  name: "",
                  code: "",
                  description: "",
                  salaryBasis: "CTC",
                  salaryFrequency: "MONTHLY",
                  salaryAmount: 50000,
                });
                setStructItems([]);
                setStructModalOpen(true);
              }}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" /> Create Salary Structure
            </Button>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {structures.map((s) => (
              <Card key={s.id} className="p-4 border-border space-y-2">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-bold text-sm flex items-center gap-1.5">
                      {s.name}
                      <Badge variant="outline" className="font-mono text-[10px]">{s.code}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Basis: <strong>{s.salaryBasis}</strong> ({s.salaryFrequency}) &bull;{" "}
                      <strong>{money(s.salaryAmount)}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Badge variant={s.isActive ? "success" : "secondary"} className="text-[10px]">
                      {s.isActive ? "Active" : "Inactive"}
                    </Badge>
                    {canEditStruct && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-1.5"
                        onClick={async () => {
                          await toggleSalaryStructureStatus(s.id, !s.isActive);
                          refetchStructs();
                        }}
                      >
                        {s.isActive ? <XCircle className="h-3.5 w-3.5 text-rose-500" /> : <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />}
                      </Button>
                    )}
                  </div>
                </div>
                <div className="text-xs grid grid-cols-2 gap-1 pt-2 border-t border-border/50">
                  <span>Gross: <strong>{money(s.grossSalary)}</strong></span>
                  <span>Total CTC: <strong>{money(s.totalCtc)}</strong></span>
                  <span>Components: {s.componentsCount}</span>
                  <span>Version: v{s.version}</span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSelectedStructId(s.id)}
                  className="w-full h-7 text-xs"
                >
                  Inspect Component Breakup
                </Button>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: SALARY COMPONENTS */}
      {tab === "components" && canViewComp && (
        <div className="space-y-4">
          {canCreateComp && (
            <Button
              size="sm"
              onClick={() => {
                setEditingComp(null);
                setCompForm({
                  name: "",
                  code: "",
                  type: "EARNING",
                  isTaxable: true,
                  isStatutory: false,
                  description: "",
                });
                setCompModalOpen(true);
              }}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" /> Create Salary Component
            </Button>
          )}

          <Card className="border-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 border-b border-border uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2.5 px-4 text-left">Name</th>
                    <th className="py-2.5 px-4 text-left">Code</th>
                    <th className="py-2.5 px-4 text-left">Type</th>
                    <th className="py-2.5 px-4 text-left">Taxable / Statutory</th>
                    <th className="py-2.5 px-4 text-left">Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {components.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 px-4 font-semibold">{c.name}</td>
                      <td className="py-2.5 px-4 font-mono">{c.code}</td>
                      <td className="py-2.5 px-4">
                        <Badge variant={c.type === "EARNING" ? "success" : c.type === "EMPLOYEE_DEDUCTION" ? "destructive" : "info"}>
                          {c.type}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-4">
                        {c.isTaxable ? "Taxable" : "Tax-Exempt"} &bull; {c.isStatutory ? "Statutory" : "Non-Statutory"}
                      </td>
                      <td className="py-2.5 px-4">
                        <Badge variant={c.isActive ? "success" : "secondary"}>{c.isActive ? "Active" : "Inactive"}</Badge>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {canEditComp && (
                          <div className="flex justify-end gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2"
                              onClick={async () => {
                                await toggleSalaryComponentStatus(c.id, !c.isActive);
                                refetchComps();
                              }}
                            >
                              {c.isActive ? <XCircle className="h-3.5 w-3.5 text-rose-500" /> : <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2"
                              onClick={() => {
                                setEditingComp(c);
                                setCompForm({
                                  name: c.name,
                                  code: c.code,
                                  type: c.type,
                                  isTaxable: c.isTaxable,
                                  isStatutory: c.isStatutory,
                                  description: c.description || "",
                                });
                                setCompModalOpen(true);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* Component Create/Edit Modal */}
      <Modal
        isOpen={compModalOpen}
        onClose={() => setCompModalOpen(false)}
        title={editingComp ? `Edit Component: ${editingComp.code}` : "Create Salary Component"}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveComponentMutation.mutate();
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Component Name"
              required
              value={compForm.name}
              onChange={(e) => setCompForm({ ...compForm, name: e.target.value })}
            />
            <Input
              label="Code (UPPERCASE)"
              required
              value={compForm.code}
              onChange={(e) => setCompForm({ ...compForm, code: e.target.value.toUpperCase() })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Type</label>
            <select
              value={compForm.type}
              onChange={(e) => setCompForm({ ...compForm, type: e.target.value as SalaryComponentType })}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              <option value="EARNING">EARNING</option>
              <option value="EMPLOYEE_DEDUCTION">EMPLOYEE_DEDUCTION</option>
              <option value="EMPLOYER_CONTRIBUTION">EMPLOYER_CONTRIBUTION</option>
            </select>
          </div>
          <div className="flex gap-4 text-xs">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={compForm.isTaxable}
                onChange={(e) => setCompForm({ ...compForm, isTaxable: e.target.checked })}
              />
              Taxable
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={compForm.isStatutory}
                onChange={(e) => setCompForm({ ...compForm, isStatutory: e.target.checked })}
              />
              Statutory Compliance
            </label>
          </div>
          <Textarea
            label="Description"
            value={compForm.description}
            onChange={(e) => setCompForm({ ...compForm, description: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCompModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saveComponentMutation.isPending}>
              {saveComponentMutation.isPending ? "Saving..." : "Save Component"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create Salary Structure & Live Calculator Modal */}
      <Modal
        isOpen={structModalOpen}
        onClose={() => setStructModalOpen(false)}
        title="Build Salary Structure & Live Preview"
        description="Configure earnings, deductions, and employer contributions; preview calculation before saving."
        className="max-w-3xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveStructureMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <Input
              label="Structure Name"
              required
              value={structForm.name}
              onChange={(e) => setStructForm({ ...structForm, name: e.target.value })}
            />
            <Input
              label="Unique Code"
              required
              value={structForm.code}
              onChange={(e) => setStructForm({ ...structForm, code: e.target.value.toUpperCase() })}
            />
            <Input
              label="Salary Amount"
              type="number"
              min="1"
              required
              value={structForm.salaryAmount}
              onChange={(e) => setStructForm({ ...structForm, salaryAmount: Number(e.target.value) })}
            />
            <div>
              <label className="block text-xs font-medium mb-1">Basis</label>
              <select
                value={structForm.salaryBasis}
                onChange={(e) => setStructForm({ ...structForm, salaryBasis: e.target.value as SalaryStructureBasis })}
                className="flex h-9 w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
              >
                <option value="CTC">CTC</option>
                <option value="GROSS">GROSS</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Frequency</label>
              <select
                value={structForm.salaryFrequency}
                onChange={(e) =>
                  setStructForm({ ...structForm, salaryFrequency: e.target.value as SalaryStructureFrequency })
                }
                className="flex h-9 w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
              >
                <option value="MONTHLY">MONTHLY</option>
                <option value="ANNUAL">ANNUAL</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">Configured Component Lines ({structItems.length})</span>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" onClick={handleAddStructComponent} className="h-7 text-xs">
                  + Add Component
                </Button>
                <Button type="button" size="sm" variant="secondary" onClick={handleCalculatePreview} className="h-7 text-xs gap-1">
                  <Calculator className="h-3 w-3" /> Preview Breakup
                </Button>
              </div>
            </div>

            {structItems.map((item, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-2 rounded border border-border bg-muted/20 items-center">
                <select
                  value={item.componentId}
                  onChange={(e) => {
                    const next = [...structItems];
                    next[idx] = { ...next[idx], componentId: e.target.value };
                    setStructItems(next);
                  }}
                  className="h-8 px-2 rounded border border-input bg-background text-xs sm:col-span-2"
                >
                  {components.filter((c) => c.isActive).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
                <select
                  value={item.calculationType}
                  onChange={(e) => {
                    const calc = e.target.value as StructureComponentCalculationType;
                    const next = [...structItems];
                    next[idx] = {
                      componentId: next[idx].componentId,
                      calculationType: calc,
                      ...(calc === "FIXED" ? { amount: 5000 } : {}),
                      ...(calc === "PERCENTAGE" ? { percentage: 40, percentageOf: "BASIC" } : {}),
                    };
                    setStructItems(next);
                  }}
                  className="h-8 px-2 rounded border border-input bg-background text-xs"
                >
                  <option value="FIXED">FIXED</option>
                  <option value="PERCENTAGE">PERCENTAGE</option>
                  <option value="BALANCE">BALANCE</option>
                </select>
                {item.calculationType === "FIXED" && (
                  <Input
                    type="number"
                    placeholder="Amount"
                    value={item.amount ?? 0}
                    onChange={(e) => {
                      const next = [...structItems];
                      next[idx] = { ...next[idx], amount: Number(e.target.value) };
                      setStructItems(next);
                    }}
                  />
                )}
                {item.calculationType === "PERCENTAGE" && (
                  <div className="flex gap-1">
                    <Input
                      type="number"
                      placeholder="%"
                      value={item.percentage ?? 0}
                      onChange={(e) => {
                        const next = [...structItems];
                        next[idx] = { ...next[idx], percentage: Number(e.target.value) };
                        setStructItems(next);
                      }}
                    />
                    <select
                      value={item.percentageOf || "BASIC"}
                      onChange={(e) => {
                        const next = [...structItems];
                        next[idx] = {
                          ...next[idx],
                          percentageOf: e.target.value as StructureComponentPercentageBasis,
                        };
                        setStructItems(next);
                      }}
                      className="h-8 px-1 rounded border border-input bg-background text-[11px]"
                    >
                      <option value="BASIC">of BASIC</option>
                      <option value="GROSS_SALARY">of GROSS</option>
                    </select>
                  </div>
                )}
                {item.calculationType === "BALANCE" && (
                  <span className="text-[11px] text-muted-foreground">Auto-balanced remainder</span>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setStructItems(structItems.filter((_, i) => i !== idx))}
                  className="h-7 px-2 text-rose-600 justify-self-end"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>

          {previewResult && (
            <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 text-xs grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div><span className="text-muted-foreground block">Gross/Mo</span><strong>{money(previewResult.grossSalaryMonthly)}</strong></div>
              <div><span className="text-muted-foreground block">CTC/Mo</span><strong>{money(previewResult.totalCtcMonthly)}</strong></div>
              <div><span className="text-muted-foreground block">Deductions/Mo</span><strong>{money(previewResult.totalEmployeeDeductionsMonthly)}</strong></div>
              <div><span className="text-muted-foreground block">Est. Net/Mo</span><strong className="text-emerald-600">{money(previewResult.estimatedNetSalaryMonthly)}</strong></div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button type="button" variant="outline" onClick={() => setStructModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saveStructureMutation.isPending || structItems.length === 0}>
              {saveStructureMutation.isPending ? "Saving..." : "Create Structure"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Structure Detail Inspector Modal */}
      <Modal
        isOpen={Boolean(selectedStructId)}
        onClose={() => setSelectedStructId("")}
        title={structDetail ? `${structDetail.name} (${structDetail.code})` : "Structure Breakup"}
        className="max-w-2xl"
      >
        {structDetail && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="p-2.5 rounded border border-border"><span className="text-muted-foreground block">Monthly Gross</span><strong>{money(structDetail.summary.monthly.grossSalary)}</strong></div>
              <div className="p-2.5 rounded border border-border"><span className="text-muted-foreground block">Monthly CTC</span><strong>{money(structDetail.summary.monthly.totalCtc)}</strong></div>
              <div className="p-2.5 rounded border border-border"><span className="text-muted-foreground block">Annual CTC</span><strong>{money(structDetail.summary.annual.totalCtc)}</strong></div>
              <div className="p-2.5 rounded border border-emerald-500/30 bg-emerald-500/5"><span className="text-muted-foreground block">Net/Mo</span><strong className="text-emerald-600">{money(structDetail.summary.monthly.estimatedNetSalary)}</strong></div>
            </div>
            <table className="w-full">
              <thead className="bg-muted/50 border-b border-border text-muted-foreground">
                <tr>
                  <th className="py-2 px-3 text-left">Component</th>
                  <th className="py-2 px-3 text-left">Rule</th>
                  <th className="py-2 px-3 text-right">Monthly</th>
                  <th className="py-2 px-3 text-right">Annual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {structDetail.components.map((c) => (
                  <tr key={c.componentId}>
                    <td className="py-2 px-3 font-medium">{c.name} ({c.code})</td>
                    <td className="py-2 px-3">
                      {c.calculationType}
                      {c.percentage !== undefined ? ` ${c.percentage}% of ${c.percentageOf}` : ""}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">{money(c.monthlyAmount)}</td>
                    <td className="py-2 px-3 text-right font-mono">{money(c.annualAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}
