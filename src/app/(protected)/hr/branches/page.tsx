"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { type ColumnDef } from "@tanstack/react-table";
import { Plus, Search, RefreshCw, MapPin, Pencil, Trash2, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { DataTable } from "@/components/tables/DataTable";
import {
  getBranchesList,
  createBranch,
  updateBranch,
  toggleBranchStatus,
  deleteBranch,
} from "@/features/dashboard/dashboardService";
import type { BranchItem } from "@/features/dashboard/types";

export default function BranchesPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canCreate = hasPermission("branches.create");
  const canEdit = hasPermission("branches.edit");
  const canDelete = hasPermission("branches.delete");

  const [searchTerm, setSearchTerm] = React.useState("");
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<BranchItem | null>(null);
  const [form, setForm] = React.useState({ name: "", address: "", timezone: "Asia/Kolkata" });

  const { data: branches = [], isLoading, refetch, isFetching } = useQuery<BranchItem[]>({
    queryKey: ["branches"],
    queryFn: () => getBranchesList(false),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: form.name.trim(),
        address: form.address.trim() || undefined,
        timezone: form.timezone.trim() || "Asia/Kolkata",
      };
      return editing ? updateBranch(editing.id, payload) : createBranch(payload);
    },
    onSuccess: () => {
      toast.success(editing ? "Branch updated" : "Branch created");
      setIsModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ["branches"] });
    },
    onError: (err: unknown) => toast.error("Failed to save branch", { description: getErrorMessage(err) }),
  });

  const filtered = React.useMemo(() => {
    if (!searchTerm) return branches;
    const term = searchTerm.toLowerCase();
    return branches.filter(
      (b) => b.name?.toLowerCase().includes(term) || b.address?.toLowerCase().includes(term)
    );
  }, [branches, searchTerm]);

  const columns = React.useMemo<ColumnDef<BranchItem>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Branch Location",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded bg-teal-500/10 text-teal-600 flex items-center justify-center shrink-0">
              <MapPin className="h-4 w-4" />
            </div>
            <div>
              <div className="font-semibold text-foreground">{row.original.name}</div>
              {row.original.address && (
                <div className="text-xs text-muted-foreground">{row.original.address}</div>
              )}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "timezone",
        header: "Timezone",
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.timezone || "Asia/Kolkata"}</span>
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
                    await toggleBranchStatus(row.original.id, row.original.isActive === false);
                    toast.success("Branch status updated");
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
                      address: row.original.address || "",
                      timezone: row.original.timezone || "Asia/Kolkata",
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
                  if (!confirm(`Delete branch "${row.original.name}"?`)) return;
                  await deleteBranch(row.original.id);
                  toast.success("Branch deleted");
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
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Branches &amp; Offices</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage regional offices, branch timezones, and regional weekly-off / holiday scopes.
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
                setForm({ name: "", address: "", timezone: "Asia/Kolkata" });
                setIsModalOpen(true);
              }}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" /> New Branch
            </Button>
          )}
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search branches by name or address..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-9"
        />
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        isLoading={isLoading}
        emptyMessage="No branches found."
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? `Edit Branch: ${editing.name}` : "Create Branch"}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-3"
        >
          <Input
            label="Branch Name"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <Input
            label="Address"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
          <Input
            label="Timezone"
            required
            placeholder="Asia/Kolkata"
            value={form.timezone}
            onChange={(e) => setForm({ ...form, timezone: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Saving..." : "Save Branch"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
