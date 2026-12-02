"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { type ColumnDef } from "@tanstack/react-table";
import { Plus, Search, RefreshCw, UsersRound, Pencil, Trash2, CheckCircle2, XCircle } from "lucide-react";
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
  getTeamsList,
  getDepartmentsList,
  createTeam,
  updateTeam,
  toggleTeamStatus,
  deleteTeam,
} from "@/features/dashboard/dashboardService";
import type { TeamItem } from "@/features/dashboard/types";

export default function TeamsPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canCreate = hasPermission("teams.create");
  const canEdit = hasPermission("teams.edit");
  const canDelete = hasPermission("teams.delete");

  const [searchTerm, setSearchTerm] = React.useState("");
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<TeamItem | null>(null);
  const [form, setForm] = React.useState({ name: "", description: "", departmentId: "" });

  const { data: departments = [] } = useQuery({
    queryKey: ["teams-departments"],
    queryFn: () => getDepartmentsList(false),
  });

  const deptMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    departments.forEach((d) => (map[d.id] = d.name));
    return map;
  }, [departments]);

  const { data: teams = [], isLoading, refetch, isFetching } = useQuery<TeamItem[]>({
    queryKey: ["teams"],
    queryFn: () => getTeamsList(false),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        departmentId: form.departmentId,
      };
      return editing ? updateTeam(editing.id, payload) : createTeam(payload);
    },
    onSuccess: () => {
      toast.success(editing ? "Team updated" : "Team created");
      setIsModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ["teams"] });
    },
    onError: (err: unknown) => toast.error("Failed to save team", { description: getErrorMessage(err) }),
  });

  const filtered = React.useMemo(() => {
    if (!searchTerm) return teams;
    const term = searchTerm.toLowerCase();
    return teams.filter(
      (t) =>
        t.name?.toLowerCase().includes(term) ||
        (t.departmentId && deptMap[t.departmentId]?.toLowerCase().includes(term))
    );
  }, [teams, searchTerm, deptMap]);

  const columns = React.useMemo<ColumnDef<TeamItem>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Team Name",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <UsersRound className="h-4 w-4" />
            </div>
            <div>
              <div className="font-semibold text-foreground">{row.original.name}</div>
              {row.original.description && (
                <div className="text-xs text-muted-foreground">{row.original.description}</div>
              )}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "departmentId",
        header: "Parent Department",
        cell: ({ row }) => (
          <Badge variant="outline" className="text-xs">
            {deptMap[row.original.departmentId] || row.original.departmentId}
          </Badge>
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
                    await toggleTeamStatus(row.original.id, row.original.isActive === false);
                    toast.success("Team status updated");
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
                      description: row.original.description || "",
                      departmentId: row.original.departmentId,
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
                  if (!confirm(`Delete team "${row.original.name}"?`)) return;
                  await deleteTeam(row.original.id);
                  toast.success("Team deleted");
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
    [deptMap, canEdit, canDelete, refetch]
  );

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Teams Management</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Organize functional squads and department teams connected to employee onboarding.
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
                setForm({
                  name: "",
                  description: "",
                  departmentId: departments.find((d) => d.isActive !== false)?.id || "",
                });
                setIsModalOpen(true);
              }}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" /> New Team
            </Button>
          )}
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search teams by name or department..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-9"
        />
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        isLoading={isLoading}
        emptyMessage="No teams found."
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? `Edit Team: ${editing.name}` : "Create Team"}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-3"
        >
          <Input
            label="Team Name"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <div>
            <label className="block text-sm font-medium mb-1">Parent Department *</label>
            <select
              value={form.departmentId}
              onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
              required
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              <option value="">Select Department...</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          <Textarea
            label="Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Saving..." : "Save Team"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
