"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { type ColumnDef } from "@tanstack/react-table";
import { Plus, Search, RefreshCw, Network, Pencil, Trash2, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DataTable } from "@/components/tables/DataTable";
import {
  getDepartmentsList,
  createDepartment,
  updateDepartment,
  toggleDepartmentStatus,
  deleteDepartment,
} from "@/features/dashboard/dashboardService";
import type { DepartmentItem } from "@/features/dashboard/types";

export default function DepartmentsPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canCreate = hasPermission("departments.create");
  const canEdit = hasPermission("departments.edit");
  const canDelete = hasPermission("departments.delete");

  const [searchTerm, setSearchTerm] = React.useState("");
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<DepartmentItem | null>(null);
  const [form, setForm] = React.useState({ name: "", code: "", description: "" });

  const { data: depts = [], isLoading, refetch, isFetching } = useQuery<DepartmentItem[]>({
    queryKey: ["departments"],
    queryFn: () => getDepartmentsList(false),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        code: form.code.trim() ? form.code.trim().toUpperCase() : undefined,
        description: form.description.trim() || undefined,
      };
      return editing ? updateDepartment(editing.id, payload) : createDepartment(payload);
    },
    onSuccess: () => {
      toast.success(editing ? "Department updated" : "Department created");
      setIsModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ["departments"] });
    },
    onError: (err: any) => toast.error("Failed to save department", { description: err?.message }),
  });

  const filtered = React.useMemo(() => {
    if (!searchTerm) return depts;
    const term = searchTerm.toLowerCase();
    return depts.filter(
      (d) => d.name?.toLowerCase().includes(term) || d.code?.toLowerCase().includes(term)
    );
  }, [depts, searchTerm]);

  const columns = React.useMemo<ColumnDef<DepartmentItem>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Department",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Network className="h-4 w-4" />
            </div>
            <div>
              <div className="font-semibold text-foreground">{row.original.name}</div>
              {row.original.code && (
                <Badge variant="outline" className="font-mono text-[10px] mt-0.5">
                  {row.original.code}
                </Badge>
              )}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "description",
        header: "Description",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {row.original.description || "—"}
          </span>
        ),
      },
      {
        accessorKey: "isActive",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={row.original.isActive !== false ? "success" : "secondary"}>
            {row.original.isActive !== false ? "Active" : "Inactive"}
          </Badge>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            {canEdit && (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2"
                  onClick={async () => {
                    await toggleDepartmentStatus(row.original.id, row.original.isActive === false);
                    toast.success("Department status updated");
                    refetch();
                  }}
                >
                  {row.original.isActive !== false ? (
                    <XCircle className="h-3.5 w-3.5 text-rose-500" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  )}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2"
                  onClick={() => {
                    setEditing(row.original);
                    setForm({
                      name: row.original.name,
                      code: row.original.code || "",
                      description: row.original.description || "",
                    });
                    setIsModalOpen(true);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
              </>
            )}
            {canDelete && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-rose-600"
                onClick={async () => {
                  if (!confirm(`Delete department "${row.original.name}"?`)) return;
                  await deleteDepartment(row.original.id);
                  toast.success("Department deleted");
                  refetch();
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        ),
      },
    ],
    [canEdit, canDelete, refetch]
  );

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Departments Master</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Create, edit, activate/deactivate, and organize company departments.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching} className="gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> Refresh
          </Button>
          {canCreate && (
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setForm({ name: "", code: "", description: "" });
                setIsModalOpen(true);
              }}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" /> New Department
            </Button>
          )}
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search departments by name or code..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-9"
        />
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        isLoading={isLoading}
        emptyMessage="No departments found."
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? `Edit Department: ${editing.name}` : "Create Department"}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-3"
        >
          <Input
            label="Department Name"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <Input
            label="Department Code (Optional)"
            placeholder="e.g. ENG, HR, FIN"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
          />
          <Textarea
            label="Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Saving..." : "Save Department"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
