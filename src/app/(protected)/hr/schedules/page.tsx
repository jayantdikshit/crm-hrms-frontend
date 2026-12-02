"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Clock,
  Plus,
  RefreshCw,
  Pencil,
  Trash2,
  CheckCircle2,
  XCircle,
  CalendarSearch,
  MapPin,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { getBranchesList } from "@/features/dashboard/dashboardService";
import {
  listWeeklyOffConfigs,
  getEffectiveWeeklyOff,
  createWeeklyOffConfig,
  updateWeeklyOffConfig,
  toggleWeeklyOffStatus,
  deleteWeeklyOffConfig,
} from "@/features/hr/schedules/schedulesService";
import type {
  CreateWeeklyOffConfigInput,
  EffectiveWeeklyOffResult,
  WeeklyOffConfigItem,
  WeeklyOffDayRule,
} from "@/features/hr/schedules/types";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const OCCURRENCE_LABELS = [1, 2, 3, 4, 5];

export default function WorkSchedulesPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canCreate = hasPermission("work_schedules.create");
  const canEdit = hasPermission("work_schedules.edit");
  const canDelete = hasPermission("work_schedules.delete");

  const [branchFilter, setBranchFilter] = React.useState<string>("");
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<WeeklyOffConfigItem | null>(null);

  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [branchId, setBranchId] = React.useState<string>("");
  const [effectiveFrom, setEffectiveFrom] = React.useState(
    () => new Date().toISOString().split("T")[0]
  );
  const [effectiveTo, setEffectiveTo] = React.useState("");
  const [selectedDays, setSelectedDays] = React.useState<Record<number, number[]>>({
    0: [1, 2, 3, 4, 5],
  });

  // Effective check tester
  const [checkDate, setCheckDate] = React.useState(() => new Date().toISOString().split("T")[0]);
  const [checkBranchId, setCheckBranchId] = React.useState("");
  const [checkResult, setCheckResult] = React.useState<EffectiveWeeklyOffResult | null>(null);
  const [checking, setChecking] = React.useState(false);

  const { data: branches = [] } = useQuery({
    queryKey: ["branches-list"],
    queryFn: () => getBranchesList(false),
  });

  const { data: schedulesRes, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["weekly-offs", branchFilter],
    queryFn: () =>
      listWeeklyOffConfigs({
        branchId: branchFilter || undefined,
        limit: 50,
      }),
  });
  const configs = schedulesRes?.data || [];

  const branchNameMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    branches.forEach((b) => {
      map[b.id] = b.name;
    });
    return map;
  }, [branches]);

  const openCreateModal = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setBranchId("");
    setEffectiveFrom(new Date().toISOString().split("T")[0]);
    setEffectiveTo("");
    setSelectedDays({ 0: [1, 2, 3, 4, 5] });
    setModalOpen(true);
  };

  const openEditModal = (cfg: WeeklyOffConfigItem) => {
    setEditing(cfg);
    setName(cfg.name);
    setDescription(cfg.description || "");
    setBranchId(cfg.branchId || "");
    setEffectiveFrom(cfg.effectiveFrom?.slice(0, 10) || "");
    setEffectiveTo(cfg.effectiveTo ? cfg.effectiveTo.slice(0, 10) : "");
    const next: Record<number, number[]> = {};
    (cfg.days || []).forEach((d) => {
      next[d.dayOfWeek] = d.occurrences?.length ? d.occurrences : [1, 2, 3, 4, 5];
    });
    setSelectedDays(next);
    setModalOpen(true);
  };

  const toggleDayEnabled = (dayIdx: number) => {
    setSelectedDays((prev) => {
      const next = { ...prev };
      if (next[dayIdx]) {
        delete next[dayIdx];
      } else {
        next[dayIdx] = [1, 2, 3, 4, 5];
      }
      return next;
    });
  };

  const toggleDayOccurrence = (dayIdx: number, occ: number) => {
    setSelectedDays((prev) => {
      const current = prev[dayIdx] || [1, 2, 3, 4, 5];
      const has = current.includes(occ);
      const updated = has ? current.filter((o) => o !== occ) : [...current, occ].sort((a, b) => a - b);
      if (updated.length === 0) {
        toast.warning("Select at least one occurrence or disable the day.");
        return prev;
      }
      return { ...prev, [dayIdx]: updated };
    });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const days: WeeklyOffDayRule[] = Object.entries(selectedDays).map(([day, occs]) => ({
        dayOfWeek: Number(day),
        occurrences: occs,
      }));
      if (days.length === 0) {
        throw new Error("Select at least one weekly off day rule.");
      }
      const payload: CreateWeeklyOffConfigInput = {
        name: name.trim(),
        description: description.trim() || undefined,
        branchId: branchId ? branchId : null,
        days,
        effectiveFrom,
        effectiveTo: effectiveTo ? effectiveTo : null,
      };
      if (editing) {
        return updateWeeklyOffConfig(editing.id, payload);
      }
      return createWeeklyOffConfig(payload);
    },
    onSuccess: () => {
      toast.success(editing ? "Weekly off policy updated" : "Weekly off policy created");
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ["weekly-offs"] });
    },
    onError: (err: unknown) => {
      toast.error("Failed to save weekly off policy", { description: getErrorMessage(err) });
    },
  });

  const handleToggleStatus = async (cfg: WeeklyOffConfigItem) => {
    try {
      await toggleWeeklyOffStatus(cfg.id, !cfg.isActive);
      toast.success(`Policy ${!cfg.isActive ? "activated" : "deactivated"}`);
      refetch();
    } catch (err: unknown) {
      toast.error("Failed to update status", { description: getErrorMessage(err) });
    }
  };

  const handleDelete = async (cfg: WeeklyOffConfigItem) => {
    if (!confirm(`Soft-delete weekly off policy "${cfg.name}"?`)) return;
    try {
      await deleteWeeklyOffConfig(cfg.id);
      toast.success("Weekly off policy deleted");
      refetch();
    } catch (err: unknown) {
      toast.error("Failed to delete policy", { description: getErrorMessage(err) });
    }
  };

  const handleCheckEffective = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkDate) return;
    setChecking(true);
    try {
      const res = await getEffectiveWeeklyOff({
        date: checkDate,
        branchId: checkBranchId || undefined,
      });
      setCheckResult(res);
    } catch (err: unknown) {
      toast.error("Failed to evaluate effective schedule", { description: getErrorMessage(err) });
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Clock className="h-6 w-6 text-indigo-600" />
            Work Schedules &amp; Weekly Off Policies
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Configure organization-wide or branch-specific weekly off rules (including 2nd/4th Saturday patterns) and effective dates.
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
            <Button
              size="sm"
              onClick={openCreateModal}
              className="gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              <Plus className="h-4 w-4" />
              New Weekly Off Policy
            </Button>
          )}
        </div>
      </div>

      {/* Effective Check Tester */}
      <Card className="border-indigo-500/20 bg-indigo-500/5">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <CalendarSearch className="h-4 w-4 text-indigo-600" />
            Effective Weekly Off Rule Checker
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCheckEffective} className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Calendar Date</label>
              <Input
                type="date"
                value={checkDate}
                onChange={(e) => setCheckDate(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Branch (Optional)</label>
              <select
                value={checkBranchId}
                onChange={(e) => setCheckBranchId(e.target.value)}
                className="h-9 px-3 rounded-md border border-input bg-background text-sm"
              >
                <option value="">Company Default Scope</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" size="sm" disabled={checking}>
              {checking ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
              Check Date
            </Button>
            {checkResult && (
              <div className="flex items-center gap-2 ml-2 px-3 py-1.5 rounded-md border border-border bg-card text-xs">
                <Badge variant={checkResult.isWeeklyOff ? "warning" : "success"}>
                  {checkResult.isWeeklyOff ? "Weekly Off" : "Working Day"}
                </Badge>
                <span className="text-muted-foreground">
                  Source: <strong className="text-foreground">{checkResult.source}</strong>
                  {checkResult.configuration ? ` (${checkResult.configuration.name})` : ""}
                </span>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Branch Filter */}
      <div className="flex items-center gap-3">
        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="h-9 px-3 rounded-md border border-input bg-background text-xs font-medium"
        >
          <option value="">All Branches &amp; Company Default</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <span className="text-xs text-muted-foreground">
          Showing {configs.length} weekly off configuration{configs.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Policies Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {isLoading ? (
          <Card className="p-8 text-center text-muted-foreground col-span-full">
            <Loader2 className="h-5 w-5 animate-spin inline mr-2" /> Loading schedules...
          </Card>
        ) : configs.length === 0 ? (
          <Card className="p-8 text-center text-muted-foreground col-span-full">
            No weekly off policies configured yet. Create your organization or branch schedule above.
          </Card>
        ) : (
          configs.map((cfg) => (
            <Card key={cfg.id} className="border-border shadow-xs">
              <CardHeader className="pb-2 border-b border-border/50">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base font-bold flex items-center gap-2">
                      {cfg.name}
                      <Badge variant={cfg.isActive ? "success" : "secondary"} className="text-[10px]">
                        {cfg.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </CardTitle>
                    <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {cfg.branchId ? branchNameMap[cfg.branchId] || cfg.branchId : "Company-Wide Default"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {canEdit && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleToggleStatus(cfg)}
                          className="h-7 px-2"
                          title={cfg.isActive ? "Deactivate" : "Activate"}
                        >
                          {cfg.isActive ? (
                            <XCircle className="h-3.5 w-3.5 text-rose-500" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditModal(cfg)}
                          className="h-7 px-2"
                          title="Edit policy"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                    {canDelete && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(cfg)}
                        className="h-7 px-2 text-rose-600"
                        title="Delete policy"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-3 space-y-3">
                {cfg.description && (
                  <p className="text-xs text-muted-foreground">{cfg.description}</p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {(cfg.days || []).map((d) => (
                    <Badge key={d.dayOfWeek} variant="info" className="text-[11px]">
                      {DAY_NAMES[d.dayOfWeek]} (
                      {!d.occurrences || d.occurrences.length === 5
                        ? "Every week"
                        : `Week ${d.occurrences.join(",")}`}
                      )
                    </Badge>
                  ))}
                </div>
                <div className="text-[11px] text-muted-foreground flex items-center justify-between pt-1">
                  <span>Effective From: {cfg.effectiveFrom?.slice(0, 10)}</span>
                  <span>Effective To: {cfg.effectiveTo ? cfg.effectiveTo.slice(0, 10) : "Open-ended"}</span>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Create / Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Weekly Off Policy" : "Create Weekly Off Policy"}
        description="Configure weekly rest days and monthly occurrences (e.g., all Sundays + 2nd & 4th Saturdays)."
        className="max-w-2xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Policy Name"
              required
              placeholder="e.g. Corporate Standard Weekly Off"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <div>
              <label className="block text-sm font-medium mb-1.5">Scope (Branch Override)</label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="">Company-Wide Default</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Effective From"
              type="date"
              required
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
            />
            <Input
              label="Effective To (Optional)"
              type="date"
              value={effectiveTo}
              onChange={(e) => setEffectiveTo(e.target.value)}
            />
          </div>

          <Textarea
            label="Description"
            placeholder="All Sundays and alternate Saturdays..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />

          <div className="space-y-2">
            <label className="block text-sm font-medium">Weekly Off Days &amp; Monthly Occurrences *</label>
            <div className="space-y-2 rounded-lg border border-border p-3 bg-muted/20">
              {DAY_NAMES.map((dayName, dayIdx) => {
                const enabled = Boolean(selectedDays[dayIdx]);
                const occs = selectedDays[dayIdx] || [];
                return (
                  <div
                    key={dayName}
                    className="flex flex-wrap items-center justify-between gap-2 py-1 border-b last:border-b-0 border-border/50"
                  >
                    <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer min-w-[110px]">
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={() => toggleDayEnabled(dayIdx)}
                        className="rounded border-input"
                      />
                      {dayName}
                    </label>
                    {enabled && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] text-muted-foreground mr-1">Weeks:</span>
                        {OCCURRENCE_LABELS.map((occ) => {
                          const active = occs.includes(occ);
                          return (
                            <button
                              type="button"
                              key={occ}
                              onClick={() => toggleDayOccurrence(dayIdx, occ)}
                              className={`px-2 py-0.5 rounded text-[11px] font-medium border transition-colors ${
                                active
                                  ? "bg-indigo-600 text-white border-indigo-600"
                                  : "bg-background text-muted-foreground border-border"
                              }`}
                            >
                              {occ === 1 ? "1st" : occ === 2 ? "2nd" : occ === 3 ? "3rd" : `${occ}th`}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Saving..." : editing ? "Update Policy" : "Create Policy"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
