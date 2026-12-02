"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Palmtree, Plus, RefreshCw, Pencil, Trash2, MapPin, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Modal } from "@/components/ui/modal";
import {
  listHolidays,
  createHoliday,
  updateHoliday,
  deleteHoliday,
} from "@/features/hr/leaves/leavesService";
import { getBranchesList } from "@/features/dashboard/dashboardService";
import type { HolidayItem, HolidayType } from "@/features/hr/leaves/types";

export default function HolidaysPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canCreate = hasPermission("holidays.create");
  const canEdit = hasPermission("holidays.edit");
  const canDelete = hasPermission("holidays.delete");
  const canViewBranches = hasPermission("branches.view");

  const [year, setYear] = React.useState<number>(new Date().getFullYear());
  const [branchFilter, setBranchFilter] = React.useState("");
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<HolidayItem | null>(null);
  const [form, setForm] = React.useState({
    name: "",
    date: `${new Date().getFullYear()}-01-26`,
    type: "PUBLIC" as HolidayType,
    branchId: "",
    description: "",
  });

  const { data: branches = [] } = useQuery({
    queryKey: ["holidays-branches"],
    queryFn: () => getBranchesList(false),
    enabled: canViewBranches,
  });

  const branchMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    branches.forEach((b) => (map[b.id] = b.name));
    return map;
  }, [branches]);

  const { data: holidaysRes, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["holidays", year, branchFilter],
    queryFn: () =>
      listHolidays({
        year: year || undefined,
        branchId: branchFilter || undefined,
        limit: 100,
      }),
  });
  const holidays = holidaysRes?.data || [];

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: form.name.trim(),
        date: form.date,
        type: form.type,
        branchId: form.branchId ? form.branchId : null,
        description: form.description.trim() || undefined,
      };
      return editing ? updateHoliday(editing.id, payload) : createHoliday(payload);
    },
    onSuccess: () => {
      toast.success(editing ? "Holiday updated" : "Holiday declared");
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ["holidays"] });
    },
    onError: (err: unknown) => toast.error("Failed to save holiday", { description: getErrorMessage(err) }),
  });

  const handleDelete = async (h: HolidayItem) => {
    if (!confirm(`Delete holiday "${h.name}"?`)) return;
    try {
      await deleteHoliday(h.id);
      toast.success("Holiday deleted");
      refetch();
    } catch (err: unknown) {
      toast.error("Failed to delete holiday", { description: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Palmtree className="h-6 w-6 text-rose-500" />
            Organizational &amp; Regional Holidays
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Gazetted public holidays and branch-specific holiday schedules integrated with leave &amp; attendance calculations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching} className="gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          {canCreate && (
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setForm({
                  name: "",
                  date: `${year}-01-26`,
                  type: "PUBLIC",
                  branchId: "",
                  description: "",
                });
                setModalOpen(true);
              }}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" /> Declare Holiday
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium">Year:</label>
          <Input
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="w-24 h-8 text-xs"
          />
        </div>
        {canViewBranches && (
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="h-8 px-3 rounded-md border border-input bg-background text-xs"
          >
            <option value="">All Scopes (Org + Regional)</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        )}
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-muted-foreground text-xs">
          <Loader2 className="h-4 w-4 animate-spin inline mr-2" /> Loading holidays...
        </div>
      ) : holidays.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground text-xs">
          No holidays declared for {year}.
          {canCreate ? ' Click "Declare Holiday" to create one.' : ""}
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {holidays.map((h) => (
            <Card key={h.id} className="p-4 flex flex-col justify-between gap-3 border-border">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
                    <Palmtree className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground text-sm">{h.name}</h3>
                    <div className="text-xs text-muted-foreground font-mono mt-0.5">{h.date}</div>
                  </div>
                </div>
                <Badge variant={h.type === "OPTIONAL" ? "warning" : "info"} className="text-[10px]">
                  {h.type}
                </Badge>
              </div>
              {h.description && <p className="text-xs text-muted-foreground">{h.description}</p>}
              <div className="flex items-center justify-between pt-2 border-t border-border/50 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  {h.branchId ? branchMap[h.branchId] || h.branchId : "Organization-Wide"}
                </span>
                <div className="flex items-center gap-1">
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1.5"
                      onClick={() => {
                        setEditing(h);
                        setForm({
                          name: h.name,
                          date: h.date,
                          type: h.type,
                          branchId: h.branchId || "",
                          description: h.description || "",
                        });
                        setModalOpen(true);
                      }}
                    >
                      <Pencil className="h-3 w-3" />
                    </Button>
                  )}
                  {canDelete && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1.5 text-rose-600"
                      onClick={() => handleDelete(h)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Holiday" : "Declare New Holiday"}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-3"
        >
          <Input
            label="Holiday Name"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Date"
              type="date"
              required
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
            />
            <div>
              <label className="block text-sm font-medium mb-1">Holiday Type</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as HolidayType })}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="PUBLIC">PUBLIC</option>
                <option value="REGIONAL">REGIONAL</option>
                <option value="COMPANY">COMPANY</option>
                <option value="OPTIONAL">OPTIONAL</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Branch Scope</label>
            <select
              value={form.branchId}
              onChange={(e) => setForm({ ...form, branchId: e.target.value })}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              <option value="">Organization-Wide (All Branches)</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
          <Textarea
            label="Description (Optional)"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Saving..." : "Save Holiday"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
