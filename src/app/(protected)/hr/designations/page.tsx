"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { type ColumnDef } from "@tanstack/react-table";
import { Plus, Search, RefreshCw, Award, Pencil, Trash2, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DataTable } from "@/components/tables/DataTable";
import {
  getDesignationsList,
  createDesignation,
  updateDesignation,
  toggleDesignationStatus,
  deleteDesignation,
} from "@/features/dashboard/dashboardService";
import type { DesignationItem } from "@/features/dashboard/types";

export default function DesignationsPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canCreate = hasPermission("designations.create");
  const canEdit = hasPermission("designations.edit");
  const canDelete = hasPermission("designations.delete");

  const [searchTerm, setSearchTerm] = React.useState("");
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<DesignationItem | null>(null);
  const [form, setForm] = React.useState({ name: "", description: "" });

  const { data: desigs = [], isLoading, refetch, isFetching } = useQuery<DesignationItem[]>({
    queryKey: ["designations"],
    queryFn: () => getDesignationsList(false),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || undefined,
      };
      return editing ? updateDesignation(editing.id, payload) : createDesignation(payload);
    },
    onSuccess: () => {
      toast.success(editing ? "Designation updated" : "Designation created");
      setIsModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ["designations"] });
    },
    onError: (err: unknown) => toast.error("Failed to save designation", { description: getErrorMessage(err) }),
  });

  const filtered = React.useMemo(() => {
    if (!searchTerm) return desigs;
    const term = searchTerm.toLowerCase();
    return desigs.filter((d) => (d.name || d.title || "").toLowerCase().includes(term));
  }, [desigs, searchTerm]);

  const columns = React.useMemo<ColumnDef<DesignationItem>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Designation Title",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded bg-purple-500/10 text-purple-600 flex items-center justify-center shrink-0">
              <Award className="h-4 w-4" />
            </div>
            <span className="font-semibold text-foreground">{row.original.name || row.original.title}</span>
          </div>
        ),
      },
      {
        accessorKey: "description",
        header: "Description",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">{row.original.description || "—"}</span>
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
                    await toggleDesignationStatus(row.original.id, row.original.isActive === false);
                    toast.success("Designation status updated");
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
                      name: row.original.name || row.original.title || "",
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
                  if (!confirm(`Delete designation "${row.original.name}"?`)) return;
                  await deleteDesignation(row.original.id);
                  toast.success("Designation deleted");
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
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Designations &amp; Titles</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Define hierarchical job titles across engineering, sales, HR, and operations.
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
                setForm({ name: "", description: "" });
                setIsModalOpen(true);
              }}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" /> New Designation
            </Button>
          )}
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search designations..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-9"
        />
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        isLoading={isLoading}
        emptyMessage="No designations found."
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? `Edit Designation: ${editing.name}` : "Create Designation"}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-3"
        >
          <Input
            label="Designation Title"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <Textarea
            label="Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Saving..." : "Save Designation"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
