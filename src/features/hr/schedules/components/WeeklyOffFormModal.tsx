"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Info, Loader2 } from "lucide-react";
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
  branchNameMap: Record<string, string>;
  canViewBranches: boolean;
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
  branchNameMap,
  canViewBranches,
  onClose,
}: WeeklyOffFormModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);
  const isEditMode = Boolean(editingSchedule);

  const { data: freshDetail } = useQuery({
    queryKey: weeklyOffKeys.detail(editingSchedule?.id ?? ""),
    queryFn: ({ signal }) =>
      getWeeklyOffConfigById(editingSchedule!.id, { signal }),
    enabled: isOpen && Boolean(editingSchedule?.id),
    initialData: editingSchedule ?? undefined,
    staleTime: 60 * 1000,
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
  } = useForm<WeeklyOffFormValues>({
    resolver: zodResolver(WeeklyOffFormSchema),
    defaultValues: toFormDefaults(activeRecord),
  });

  React.useEffect(() => {
    if (!isOpen) {
      initializedKeyRef.current = null;
      return;
    }
    const key = editingSchedule?.id ?? "__create__";
    if (initializedKeyRef.current !== key || !isDirty) {
      reset(toFormDefaults(activeRecord));
      initializedKeyRef.current = key;
    }
  }, [isOpen, editingSchedule?.id, activeRecord, isDirty, reset]);

  const branchOptions = React.useMemo(() => {
    const activeBranches = branches.filter((b) => b.isActive);
    return [
      { value: "", label: "Company-Wide Default (All Branches)" },
      ...activeBranches.map((b) => ({
        value: b.id,
        label: b.name,
      })),
    ];
  }, [branches]);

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

  const editScopeLabel = React.useMemo(() => {
    if (!activeRecord?.branchId) return "Company-Wide Default (All Branches)";
    return (
      branchNameMap[activeRecord.branchId] ||
      `Branch ${activeRecord.branchId.slice(-6)}`
    );
  }, [activeRecord?.branchId, branchNameMap]);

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
      className="max-w-2xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <form
        onSubmit={onSubmit}
        className="flex flex-1 min-h-0 flex-col"
        noValidate
      >
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <Input
            label="Schedule Name"
            required
            placeholder="e.g. Standard Alternate Saturdays"
            error={errors.name?.message}
            disabled={mutation.isPending}
            {...register("name")}
          />

          {isEditMode ? (
            <div className="rounded-md border border-border bg-muted/30 px-3.5 py-2.5 space-y-1">
              <div className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Branch Scope (Read-Only on Edit)</span>
              </div>
              <p className="text-sm font-medium text-foreground">
                {editScopeLabel}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Scope cannot be changed after creation. Create a new rule for a
                different branch scope if needed.
              </p>
            </div>
          ) : (
            <Select
              label="Scope"
              description={
                canViewBranches
                  ? "Select a branch to override the company-wide default for that location."
                  : "Branch directory permission unavailable; creates a Company-Wide Default rule."
              }
              error={errors.branchId?.message}
              disabled={mutation.isPending}
              options={branchOptions}
              {...register("branchId")}
            />
          )}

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
              description="Leave blank for an ongoing schedule with no end date"
              error={errors.effectiveTo?.message}
              disabled={mutation.isPending}
              {...register("effectiveTo")}
            />
          </div>

          <Controller
            control={control}
            name="days"
            render={({ field }) => {
              const currentDays: WeeklyOffDayInput[] = field.value || [];
              const dayMap = new Map<number, number[]>(
                currentDays.map((d) => [d.dayOfWeek, d.occurrences]),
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
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <label className="text-sm font-medium text-foreground">
                      Weekly Off Days &amp; Week Occurrences{" "}
                      <span className="text-destructive" aria-hidden="true">
                        *
                      </span>
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px] px-2"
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
                        className="h-7 text-[11px] px-2"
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
                        className="h-7 text-[11px] px-2"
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

                  <div className="divide-y divide-border rounded-lg border border-border">
                    {DAY_OF_WEEK_OPTIONS.map((day) => {
                      const activeOccurrences = dayMap.get(day.value);
                      const isDaySelected = Boolean(activeOccurrences);
                      return (
                        <div
                          key={day.value}
                          className={cn(
                            "flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5",
                            isDaySelected ? "bg-primary/[0.03]" : "bg-background",
                          )}
                        >
                          <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer min-w-[120px]">
                            <input
                              type="checkbox"
                              className="h-4 w-4 rounded border-input accent-primary"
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
                                      "rounded border px-2 py-0.5 text-xs font-medium transition-colors",
                                      checked
                                        ? "border-primary bg-primary text-primary-foreground"
                                        : "border-border bg-background text-muted-foreground hover:bg-muted",
                                    )}
                                  >
                                    {occ.label}
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Working day
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {errors.days?.message && (
                    <p
                      className="text-xs font-medium text-destructive"
                      role="alert"
                    >
                      {errors.days.message}
                    </p>
                  )}
                </div>
              );
            }}
          />

          <Textarea
            label="Description"
            optional
            placeholder="Optional notes explaining when this schedule applies..."
            error={errors.description?.message}
            disabled={mutation.isPending}
            rows={2}
            {...register("description")}
          />

          <label className="flex items-center gap-2.5 rounded-md border border-border px-3 py-2.5 cursor-pointer hover:bg-muted/30 transition-colors">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-input accent-primary"
              disabled={mutation.isPending}
              {...register("isActive")}
            />
            <span className="flex flex-col">
              <span className="text-xs font-semibold text-foreground">
                Active Schedule
              </span>
              <span className="text-[11px] text-muted-foreground">
                Include when resolving effective weekly offs for attendance &amp;
                leaves
              </span>
            </span>
          </label>
        </div>

        <div className="px-6 py-3.5 border-t border-border bg-muted/20 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={mutation.isPending}
            className="gap-1.5"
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
