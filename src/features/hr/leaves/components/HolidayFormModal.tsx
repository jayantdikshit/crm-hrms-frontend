"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Branch } from "@/features/hr/branches/types";
import type { HolidayItem } from "@/features/hr/leaves/types";
import {
  createHoliday,
  getHolidayById,
  holidayKeys,
  invalidateHolidayQueries,
  updateHoliday,
} from "@/features/hr/leaves/leavesService";
import { mapHolidaySubmissionError } from "@/features/hr/leaves/leaveConfigErrorMapper";
import { getLocalTodayIsoDate } from "@/schemas/date.utils";
import {
  buildCreateHolidayPayload,
  buildUpdateHolidayPayload,
  HOLIDAY_TYPE_LABELS,
  HOLIDAY_TYPES,
  HolidayFormSchema,
  type HolidayFormValues,
} from "@/schemas/holiday.schema";

export interface HolidayFormModalProps {
  isOpen: boolean;
  editingHoliday: HolidayItem | null;
  branches: Branch[];
  canViewBranches: boolean;
  defaultYear?: number;
  onSaved?: (holiday: HolidayItem, mode: "create" | "edit") => void;
  onClose: () => void;
}

function toFormDefaults(
  item?: HolidayItem | null,
  defaultYear?: number,
): HolidayFormValues {
  if (!item) {
    const today = getLocalTodayIsoDate();
    const initialDate =
      defaultYear && !today.startsWith(String(defaultYear))
        ? `${defaultYear}-01-01`
        : today;
    return {
      name: "",
      date: initialDate,
      type: "PUBLIC",
      branchId: "",
      description: "",
      isActive: true,
    };
  }

  return {
    name: item.name,
    date: item.date ? item.date.slice(0, 10) : getLocalTodayIsoDate(),
    type: item.type,
    branchId: item.branchId ?? "",
    description: item.description ?? "",
    isActive: item.isActive,
  };
}

export function HolidayFormModal({
  isOpen,
  editingHoliday,
  branches,
  canViewBranches,
  defaultYear,
  onSaved,
  onClose,
}: HolidayFormModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);
  const isEditMode = Boolean(editingHoliday);

  const { data: freshDetail } = useQuery({
    queryKey: holidayKeys.detail(editingHoliday?.id ?? ""),
    queryFn: ({ signal }) => getHolidayById(editingHoliday!.id, { signal }),
    enabled: isOpen && Boolean(editingHoliday?.id),
    initialData: editingHoliday ?? undefined,
    staleTime: 60 * 1000,
  });

  const activeRecord = freshDetail ?? editingHoliday;
  const initializedKeyRef = React.useRef<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<HolidayFormValues>({
    resolver: zodResolver(HolidayFormSchema),
    defaultValues: toFormDefaults(activeRecord, defaultYear),
  });

  React.useEffect(() => {
    if (!isOpen) {
      initializedKeyRef.current = null;
      return;
    }
    const key = editingHoliday?.id ?? "__create__";
    if (initializedKeyRef.current !== key || !isDirty) {
      reset(toFormDefaults(activeRecord, defaultYear));
      initializedKeyRef.current = key;
    }
  }, [isOpen, editingHoliday?.id, activeRecord, defaultYear, isDirty, reset]);

  const branchOptions = React.useMemo(() => {
    const selectable = branches.filter(
      (b) => b.isActive || b.id === activeRecord?.branchId,
    );
    const base = [
      { value: "", label: "All Branches (Organization-Wide)" },
      ...selectable.map((b) => ({
        value: b.id,
        label: b.isActive ? b.name : `${b.name} (Inactive)`,
      })),
    ];

    if (
      activeRecord?.branchId &&
      !selectable.some((b) => b.id === activeRecord.branchId)
    ) {
      base.push({
        value: activeRecord.branchId,
        label: `Branch ${activeRecord.branchId.slice(-6)}`,
      });
    }
    return base;
  }, [branches, activeRecord?.branchId]);

  const mutation = useMutation({
    mutationFn: async (values: HolidayFormValues) => {
      if (editingHoliday) {
        const payload = buildUpdateHolidayPayload(values);
        return updateHoliday(editingHoliday.id, payload);
      }
      const payload = buildCreateHolidayPayload(values);
      return createHoliday(payload);
    },
    onSuccess: async (savedHoliday) => {
      await invalidateHolidayQueries(queryClient, editingHoliday?.id);
      onSaved?.(savedHoliday, isEditMode ? "edit" : "create");
      toast.success(
        isEditMode
          ? "Holiday updated successfully"
          : "Holiday declared successfully",
      );
      onClose();
    },
    onError: (err: unknown) => {
      const mapped = mapHolidaySubmissionError(err);
      (
        Object.entries(mapped.fieldErrors) as Array<
          [keyof HolidayFormValues, string | undefined]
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

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditMode ? `Edit Holiday: ${editingHoliday?.name}` : "Declare Holiday"}
      description="Configure holiday details and branch applicability for leave calculations."
      disableClose={mutation.isPending}
      className="max-w-lg p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <form
        onSubmit={onSubmit}
        className="flex flex-1 min-h-0 flex-col"
        noValidate
      >
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <Input
            label="Holiday Name"
            required
            placeholder="e.g. Republic Day"
            error={errors.name?.message}
            disabled={mutation.isPending}
            {...register("name")}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Holiday Date"
              type="date"
              required
              error={errors.date?.message}
              disabled={mutation.isPending}
              {...register("date")}
            />
            <Select
              label="Holiday Type"
              required
              error={errors.type?.message}
              disabled={mutation.isPending}
              options={HOLIDAY_TYPES.map((type) => ({
                value: type,
                label: HOLIDAY_TYPE_LABELS[type],
              }))}
              {...register("type")}
            />
          </div>

          <Select
            label="Branch Scope"
            description={
              canViewBranches
                ? "Choose All Branches for an organization-wide holiday or target a specific branch."
                : "Branch directory permission unavailable; defaults to All Branches unless retaining existing scope."
            }
            error={errors.branchId?.message}
            disabled={mutation.isPending}
            options={branchOptions}
            {...register("branchId")}
          />

          <Textarea
            label="Description"
            optional
            placeholder="Optional notes or regional applicability details..."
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
                Active Holiday
              </span>
              <span className="text-[11px] text-muted-foreground">
                Include in active holiday calendars and leave duration rules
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
                : "Saving..."
              : isEditMode
                ? "Save Changes"
                : "Save Holiday"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
