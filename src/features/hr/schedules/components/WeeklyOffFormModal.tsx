"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Info, Loader2, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Branch } from "@/features/hr/branches/types";
import type { WeeklyOffConfigItem } from "@/features/hr/schedules/types";
import {
  createWeeklyOffConfig,
  getWeeklyOffConfigById,
  invalidateWeeklyOffQueries,
  updateWeeklyOffConfig,
  weeklyOffKeys,
} from "@/features/hr/schedules/schedulesService";
import { mapWeeklyOffSubmissionError } from "@/features/hr/schedules/weeklyOffErrorMapper";
import {
  buildCreateBranchScopeOptions,
  normalizeUniqueBranches,
  resolveWeeklyOffScopeLabel,
} from "@/features/hr/schedules/branchOptions";
import { getErrorMessage } from "@/lib/error/apiError";
import { getLocalTodayIsoDate } from "@/schemas/date.utils";
import {
  ALL_OCCURRENCES,
  buildCreateWeeklyOffPayload,
  buildUpdateWeeklyOffPayload,
  DAY_OF_WEEK_OPTIONS,
  OCCURRENCE_OPTIONS,
  WeeklyOffFormSchema,
  type WeeklyOffDayInput,
  type WeeklyOffFormValues,
} from "@/schemas/weekly-off.schema";
import { cn } from "@/utils/cn";

export interface WeeklyOffFormModalProps {
  isOpen: boolean;
  editingSchedule: WeeklyOffConfigItem | null;
  branches: Branch[];
  branchMap?: Record<string, Branch>;
  canViewBranches: boolean;
  isLoadingBranches?: boolean;
  isBranchesError?: boolean;
  branchesError?: unknown;
  onRetryBranches?: () => void;
  onClose: () => void;
}

function toFormDefaults(item?: WeeklyOffConfigItem | null): WeeklyOffFormValues {
  if (!item) {
    return {
      name: "",
      description: "",
      branchId: "",
      days: [{ dayOfWeek: 0, occurrences: [...ALL_OCCURRENCES] }],
      effectiveFrom: getLocalTodayIsoDate(),
      effectiveTo: "",
      isActive: true,
    };
  }

  return {
    name: item.name,
    description: item.description ?? "",
    branchId: item.branchId ?? "",
    days:
      item.days && item.days.length > 0
        ? item.days.map((d) => ({
            dayOfWeek: d.dayOfWeek,
            occurrences:
              d.occurrences && d.occurrences.length > 0
                ? [...d.occurrences]
                : [...ALL_OCCURRENCES],
          }))
        : [{ dayOfWeek: 0, occurrences: [...ALL_OCCURRENCES] }],
    effectiveFrom: item.effectiveFrom
      ? item.effectiveFrom.slice(0, 10)
      : getLocalTodayIsoDate(),
    effectiveTo: item.effectiveTo ? item.effectiveTo.slice(0, 10) : "",
    isActive: item.isActive,
  };
}

export function WeeklyOffFormModal({
  isOpen,
  editingSchedule,
  branches,
  branchMap,
  canViewBranches,
  isLoadingBranches = false,
  isBranchesError = false,
  branchesError,
  onRetryBranches,
  onClose,
}: WeeklyOffFormModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);
  const isEditMode = Boolean(editingSchedule);
  const [branchSearch, setBranchSearch] = React.useState("");

  const { data: freshDetail } = useQuery({
    queryKey: weeklyOffKeys.detail(editingSchedule?.id ?? ""),
    queryFn: ({ signal }) =>
      getWeeklyOffConfigById(editingSchedule!.id, { signal }),
    enabled: isOpen && Boolean(editingSchedule?.id),
    placeholderData: editingSchedule ?? undefined,
  });

  const activeRecord = freshDetail ?? editingSchedule;
  const initializedKeyRef = React.useRef<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(WeeklyOffFormSchema),
    defaultValues: toFormDefaults(activeRecord),
  });

  const selectedBranchId = useWatch({ control, name: "branchId" }) || "";

  React.useEffect(() => {
    if (!isOpen) {
      initializedKeyRef.current = null;
      setBranchSearch("");
      return;
    }
    const key = editingSchedule?.id ?? "__create__";
    if (initializedKeyRef.current !== key || !isDirty) {
      reset(toFormDefaults(activeRecord), {
        keepErrors: false,
      });
      initializedKeyRef.current = key;
    }
  }, [isOpen, editingSchedule?.id, activeRecord, isDirty, reset]);

  const uniqueBranches = React.useMemo(
    () => normalizeUniqueBranches(branches),
    [branches],
  );
  const activeBranches = React.useMemo(
    () => uniqueBranches.filter((b) => b.isActive),
    [uniqueBranches],
  );
  const resolvedBranchMap = React.useMemo(() => {
    if (branchMap) return branchMap;
    const map: Record<string, Branch> = {};
    for (const b of uniqueBranches) {
      map[b.id] = b;
    }
    return map;
  }, [branchMap, uniqueBranches]);

  const branchOptions = React.useMemo(
    () =>
      buildCreateBranchScopeOptions({
        branches: uniqueBranches,
        searchQuery: branchSearch,
        selectedBranchId,
        isLoading: isLoadingBranches,
      }),
    [uniqueBranches, branchSearch, selectedBranchId, isLoadingBranches],
  );

  const showBranchSearch = canViewBranches && activeBranches.length > 5;
  const branchSearchNoMatches =
    Boolean(branchSearch.trim()) &&
    activeBranches.length > 0 &&
    !activeBranches.some((b) =>
      b.name.toLowerCase().includes(branchSearch.trim().toLowerCase()),
    );

  const mutation = useMutation({
    mutationFn: async (values: WeeklyOffFormValues) => {
      if (editingSchedule) {
        const payload = buildUpdateWeeklyOffPayload(values);
        return updateWeeklyOffConfig(editingSchedule.id, payload);
      }
      const payload = buildCreateWeeklyOffPayload(values);
      return createWeeklyOffConfig(payload);
    },
    onSuccess: async () => {
      await invalidateWeeklyOffQueries(queryClient, editingSchedule?.id);
      toast.success(
        isEditMode
          ? "Weekly off configuration updated"
          : "Weekly off configuration created",
      );
      onClose();
    },
    onError: (err: unknown) => {
      const mapped = mapWeeklyOffSubmissionError(err);
      (
        Object.entries(mapped.fieldErrors) as Array<
          [keyof WeeklyOffFormValues, string | undefined]
        >
      ).forEach(([field, message]) => {
        if (message) {
          setError(field, { type: "server", message });
        }
      });
      if (mapped.toastError) {
        toast.error(mapped.toastError.title, {
          description: mapped.toastError.description,
        });
      }
    },
    onSettled: () => {
      submitLockRef.current = false;
    },
  });

  const onSubmit = handleSubmit((values) => {
    if (submitLockRef.current || mutation.isPending) return;
    submitLockRef.current = true;
    mutation.mutate(values);
  });

  const editScopeLabel = React.useMemo(
    () =>
      resolveWeeklyOffScopeLabel({
        branchId: activeRecord?.branchId,
        branchMap: resolvedBranchMap,
        isLoadingBranches,
        defaultLabel: "Company-Wide Default (All Branches)",
      }),
    [activeRecord?.branchId, resolvedBranchMap, isLoadingBranches],
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        isEditMode
          ? `Edit Weekly Off: ${editingSchedule?.name}`
          : "Create Weekly Off Rule"
      }
      description="Configure weekly off days, nth-week occurrences (such as 2nd & 4th Saturday), and effective dates."
      disableClose={mutation.isPending}
      className="max-w-3xl max-h-[90vh] flex flex-col"
      headerClassName="px-6 py-4 shrink-0"
      bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
    >
      <form
        onSubmit={onSubmit}
        className="flex-1 min-h-0 flex flex-col"
        noValidate
      >
        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Section A: Schedule Details */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-foreground uppercase tracking-wider">
              Schedule Details
            </h3>
            
            <Input
              label="Schedule Name"
              required
              placeholder="e.g. Standard Alternate Saturdays"
              error={errors.name?.message}
              disabled={mutation.isPending}
              {...register("name")}
            />

            {isEditMode ? (
              <div className="rounded-md border border-border bg-muted/30 px-4 py-3 space-y-1.5">
                <div className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Branch Scope (Read-Only)</span>
                </div>
                <p className="text-sm font-semibold text-foreground">
                  {editScopeLabel}
                </p>
                <p className="text-xs text-muted-foreground">
                  Scope cannot be changed after creation. Create a new rule for a different branch if needed.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {showBranchSearch && (
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={branchSearch}
                      onChange={(e) => setBranchSearch(e.target.value)}
                      disabled={mutation.isPending}
                      placeholder="Filter active branches by name..."
                      aria-label="Filter active branches"
                      className="flex h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-xs shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:border-ring disabled:opacity-60"
                    />
                  </div>
                )}

                <Select
                  label="Scope"
                  description={
                    !canViewBranches
                      ? "Branch directory permission unavailable; creates a Company-Wide Default rule."
                      : isLoadingBranches && uniqueBranches.length === 0
                        ? "Loading active organization branches..."
                        : isBranchesError
                          ? "Unable to load branches. You can retry below or save a Company-Wide Default rule."
                          : activeBranches.length === 0
                            ? "No active branches available. You can still configure a Company-Wide Default rule."
                            : "Select an active branch to override the company-wide default for that location."
                  }
                  error={errors.branchId?.message}
                  disabled={mutation.isPending}
                  {...register("branchId")}
                >
                  {branchOptions.map((opt) => (
                    <option
                      key={opt.value}
                      value={opt.value}
                      disabled={opt.disabled}
                    >
                      {opt.label}
                    </option>
                  ))}
                </Select>

                {branchSearchNoMatches && (
                  <p className="text-xs text-muted-foreground">
                    No active branches match &ldquo;{branchSearch.trim()}&rdquo;.
                  </p>
                )}

                {canViewBranches && isBranchesError && (
                  <div
                    role="alert"
                    className="rounded-md border border-destructive/40 bg-destructive/5 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-destructive"
                  >
                    <span className="flex items-center gap-1.5">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {getErrorMessage(
                        branchesError,
                        "Failed to fetch branch list.",
                      )}
                    </span>
                    {onRetryBranches && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={onRetryBranches}
                        className="h-7 px-2.5 text-xs gap-1 shrink-0"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                        Retry
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Section B: Effective Period */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-foreground uppercase tracking-wider">
              Effective Period
            </h3>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Effective From"
                type="date"
                required
                error={errors.effectiveFrom?.message}
                disabled={mutation.isPending}
                {...register("effectiveFrom")}
              />
              <Input
                label="Effective To"
                type="date"
                optional
                description="Leave blank for ongoing schedule"
                error={errors.effectiveTo?.message}
                disabled={mutation.isPending}
                {...register("effectiveTo")}
              />
            </div>
          </div>

          {/* Section C: Weekly Off Configuration */}
          <Controller
            control={control}
            name="days"
            render={({ field }) => {
              const rawDays = Array.isArray(field.value) ? field.value : [];
              const dayMap = new Map<number, number[]>(
                rawDays.map((d) => [
                  Number(d.dayOfWeek),
                  Array.isArray(d.occurrences) ? d.occurrences.map(Number) : [],
                ]),
              );

              const updateFromMap = (nextMap: Map<number, number[]>) => {
                const nextDays: WeeklyOffDayInput[] = Array.from(
                  nextMap.entries(),
                )
                  .sort(([a], [b]) => a - b)
                  .map(([dayOfWeek, occurrences]) => ({
                    dayOfWeek,
                    occurrences: Array.from(new Set(occurrences)).sort(
                      (a, b) => a - b,
                    ),
                  }));
                field.onChange(nextDays);
              };

              const toggleDay = (dayValue: number) => {
                const nextMap = new Map(dayMap);
                if (nextMap.has(dayValue)) {
                  nextMap.delete(dayValue);
                } else {
                  nextMap.set(dayValue, [...ALL_OCCURRENCES]);
                }
                updateFromMap(nextMap);
              };

              const toggleOccurrence = (dayValue: number, occ: number) => {
                const existing = dayMap.get(dayValue);
                if (!existing) return;
                const nextMap = new Map(dayMap);
                if (existing.includes(occ)) {
                  const filtered = existing.filter((o) => o !== occ);
                  if (filtered.length === 0) {
                    nextMap.delete(dayValue);
                  } else {
                    nextMap.set(dayValue, filtered);
                  }
                } else {
                  nextMap.set(dayValue, [...existing, occ]);
                }
                updateFromMap(nextMap);
              };

              const applyPreset = (preset: WeeklyOffDayInput[]) => {
                field.onChange(preset);
              };

              return (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h3 className="text-sm font-bold text-foreground uppercase tracking-wider">
                      Weekly Off Configuration
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs px-3"
                        disabled={mutation.isPending}
                        onClick={() =>
                          applyPreset([
                            { dayOfWeek: 0, occurrences: [...ALL_OCCURRENCES] },
                          ])
                        }
                      >
                        Sundays Only
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs px-3"
                        disabled={mutation.isPending}
                        onClick={() =>
                          applyPreset([
                            { dayOfWeek: 0, occurrences: [...ALL_OCCURRENCES] },
                            { dayOfWeek: 6, occurrences: [2, 4] },
                          ])
                        }
                      >
                        Sun + 2nd/4th Sat
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs px-3"
                        disabled={mutation.isPending}
                        onClick={() =>
                          applyPreset([
                            { dayOfWeek: 0, occurrences: [...ALL_OCCURRENCES] },
                            { dayOfWeek: 6, occurrences: [...ALL_OCCURRENCES] },
                          ])
                        }
                      >
                        Sat &amp; Sun (All)
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <label className="block text-sm font-semibold text-foreground">
                      Select Days &amp; Week Occurrences{" "}
                      <span className="text-destructive" aria-hidden="true">*</span>
                    </label>
                    <p className="text-xs text-muted-foreground">
                      Check weekdays to mark as weekly offs, then select which weeks (1st, 2nd, 3rd, 4th, 5th) apply.
                    </p>

                    <div className="divide-y divide-border rounded-lg border border-border bg-card shadow-sm">
                      {DAY_OF_WEEK_OPTIONS.map((day) => {
                        const activeOccurrences = dayMap.get(day.value);
                        const isDaySelected = Boolean(activeOccurrences);
                        return (
                          <div
                            key={day.value}
                            className={cn(
                              "flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 transition-colors",
                              isDaySelected ? "bg-primary/5" : "bg-background hover:bg-muted/30",
                            )}
                          >
                            <label className="flex items-center gap-2.5 text-sm font-semibold cursor-pointer min-w-[110px]">
                              <input
                                type="checkbox"
                                className="h-4 w-4 rounded border-input accent-primary cursor-pointer"
                                checked={isDaySelected}
                                disabled={mutation.isPending}
                                onChange={() => toggleDay(day.value)}
                              />
                              <span
                                className={
                                  isDaySelected
                                    ? "text-foreground"
                                    : "text-muted-foreground"
                                }
                              >
                                {day.label}
                              </span>
                            </label>

                            {isDaySelected ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {OCCURRENCE_OPTIONS.map((occ) => {
                                  const checked = activeOccurrences!.includes(
                                    occ.value,
                                  );
                                  return (
                                    <button
                                      key={occ.value}
                                      type="button"
                                      disabled={mutation.isPending}
                                      onClick={() =>
                                        toggleOccurrence(day.value, occ.value)
                                      }
                                      className={cn(
                                        "rounded-md border px-3 py-1.5 text-xs font-semibold transition-all",
                                        checked
                                          ? "border-primary bg-primary text-primary-foreground shadow-sm"
                                          : "border-border bg-background text-muted-foreground hover:bg-muted hover:border-muted-foreground/40",
                                      )}
                                      aria-pressed={checked}
                                    >
                                      {occ.label}
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              <span className="text-xs font-medium text-muted-foreground">
                                Working day
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {errors.days?.message && (
                      <p
                        className="text-xs font-semibold text-destructive flex items-center gap-1.5"
                        role="alert"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {errors.days.message}
                      </p>
                    )}
                  </div>
                </div>
              );
            }}
          />

          {/* Section D: Additional Information */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-foreground uppercase tracking-wider">
              Additional Information
            </h3>

            <Textarea
              label="Description"
              optional
              placeholder="Optional notes explaining when this schedule applies..."
              error={errors.description?.message}
              disabled={mutation.isPending}
              rows={3}
              {...register("description")}
            />

            <label className="flex items-start gap-3 rounded-md border border-border px-4 py-3 cursor-pointer hover:bg-muted/30 transition-colors">
              <input
                type="checkbox"
                className="h-4 w-4 mt-0.5 rounded border-input accent-primary cursor-pointer shrink-0"
                disabled={mutation.isPending}
                {...register("isActive")}
              />
              <span className="flex flex-col">
                <span className="text-sm font-semibold text-foreground">
                  Active Schedule
                </span>
                <span className="text-xs text-muted-foreground mt-0.5">
                  Include when resolving effective weekly offs for attendance and leaves
                </span>
              </span>
            </label>
          </div>
        </div>

        {/* Fixed Footer */}
        <div className="shrink-0 px-6 py-4 border-t border-border bg-muted/20 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={mutation.isPending}
            className="h-9"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={mutation.isPending}
            className="h-9 gap-1.5"
          >
            {mutation.isPending && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            )}
            {mutation.isPending
              ? isEditMode
                ? "Updating..."
                : "Creating..."
              : isEditMode
                ? "Save Changes"
                : "Create Schedule"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
