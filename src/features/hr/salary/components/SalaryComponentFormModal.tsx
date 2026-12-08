"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  createSalaryComponent,
  invalidateSalaryComponentQueries,
  updateSalaryComponent,
} from "@/features/hr/salary/salaryService";
import type { SalaryComponentItem } from "@/features/hr/salary/types";
import {
  buildCreateSalaryComponentPayload,
  buildUpdateSalaryComponentPayload,
  getSalaryComponentFormDefaults,
  SALARY_COMPONENT_TYPES,
  SalaryComponentFormSchema,
  type SalaryComponentFormValues,
} from "@/schemas/salary.schema";
import {
  ApiError,
  getErrorMessage,
  getErrorStatus,
  mapValidationIssuesToFields,
} from "@/lib/error/apiError";
import { formatComponentTypeLabel } from "@/features/hr/salary/utils/salaryFormatters";

export interface SalaryComponentFormModalProps {
  isOpen: boolean;
  editingComponent: SalaryComponentItem | null;
  onClose: () => void;
}

const COMPONENT_FIELD_KEYS = [
  "name",
  "code",
  "type",
  "isTaxable",
  "isStatutory",
  "description",
] as const;

export function SalaryComponentFormModal({
  isOpen,
  editingComponent,
  onClose,
}: SalaryComponentFormModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);
  const initializedKeyRef = React.useRef<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const isEditMode = Boolean(editingComponent);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors },
  } = useForm<SalaryComponentFormValues>({
    resolver: zodResolver(SalaryComponentFormSchema),
    defaultValues: getSalaryComponentFormDefaults(editingComponent),
  });

  const watchedCode = useWatch({ control, name: "code" }) || "";
  const isGratuityCode = watchedCode.trim().toUpperCase() === "GRATUITY";

  React.useEffect(() => {
    if (!isOpen) {
      initializedKeyRef.current = null;
      setFormError(null);
      return;
    }
    const key = editingComponent?.id ?? "__create__";
    if (initializedKeyRef.current !== key) {
      reset(getSalaryComponentFormDefaults(editingComponent), {
        keepErrors: false,
      });
      setFormError(null);
      initializedKeyRef.current = key;
    }
  }, [isOpen, editingComponent, reset]);

  React.useEffect(() => {
    if (isGratuityCode) {
      setValue("type", "EMPLOYER_CONTRIBUTION", { shouldValidate: true });
      setValue("isStatutory", true, { shouldValidate: true });
    }
  }, [isGratuityCode, setValue]);

  const mutation = useMutation({
    mutationFn: async (values: SalaryComponentFormValues) => {
      if (editingComponent) {
        const payload = buildUpdateSalaryComponentPayload(values);
        return updateSalaryComponent(editingComponent.id, payload);
      }
      const payload = buildCreateSalaryComponentPayload(values);
      return createSalaryComponent(payload);
    },
    onSuccess: async () => {
      await invalidateSalaryComponentQueries(
        queryClient,
        editingComponent?.id,
      );
      toast.success(
        isEditMode
          ? "Salary component updated successfully"
          : "Salary component created successfully",
      );
      onClose();
    },
    onError: (error: unknown) => {
      const status = getErrorStatus(error);
      const mapped = mapValidationIssuesToFields(error, COMPONENT_FIELD_KEYS);
      if (mapped.hasFieldErrors) {
        for (const [field, msg] of Object.entries(mapped.fieldErrors)) {
          if (msg) {
            setError(field as keyof SalaryComponentFormValues, {
              type: "server",
              message: msg,
            });
          }
        }
        setFormError(
          mapped.unmappedMessages.length > 0
            ? mapped.unmappedMessages[0]
            : null,
        );
        return;
      }

      const rawMessage = getErrorMessage(
        error,
        "Unable to save salary component.",
      );
      if (status === 409 || /code.*already exists/i.test(rawMessage)) {
        setError("code", { type: "server", message: rawMessage });
        return;
      }
      if (status === 400 && error instanceof ApiError) {
        setFormError(rawMessage);
        return;
      }

      toast.error("Failed to save salary component", {
        description: rawMessage,
      });
    },
  });

  const onSubmit = async (values: SalaryComponentFormValues) => {
    if (submitLockRef.current || mutation.isPending) return;
    submitLockRef.current = true;
    setFormError(null);
    try {
      await mutation.mutateAsync(values);
    } catch {
      // Handled inside mutation onError
    } finally {
      submitLockRef.current = false;
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        isEditMode
          ? `Edit Component: ${editingComponent?.code}`
          : "Create Salary Component"
      }
      description="Define earning, employee deduction, or employer contribution components used in salary structures."
      disableClose={mutation.isPending}
      className="max-w-xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-1 min-h-0 flex-col overflow-hidden"
      >
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 pb-6 space-y-5">
          {formError && (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-3.5 py-2.5 flex items-start gap-2 text-xs text-destructive"
            >
              <AlertCircle
                className="h-4 w-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <Input
              label="Component Name"
              required
              placeholder="e.g. Basic Salary"
              disabled={mutation.isPending}
              error={errors.name?.message}
              {...register("name")}
            />

            <div className="flex flex-col gap-1.5">
              <Input
                label="Component Code"
                required
                placeholder="e.g. BASIC"
                disabled={mutation.isPending}
                error={errors.code?.message}
                {...register("code", {
                  onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                    e.target.value = e.target.value.toUpperCase();
                  },
                })}
              />
              <p className="text-[11px] leading-snug text-muted-foreground">
                Use uppercase letters, numbers, underscores, or hyphens.
              </p>
            </div>
          </div>

          <Select
            label="Component Type"
            required
            disabled={mutation.isPending || isGratuityCode}
            error={errors.type?.message}
            options={SALARY_COMPONENT_TYPES.map((t) => ({
              value: t,
              label: formatComponentTypeLabel(t),
            }))}
            {...register("type")}
          />

          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground leading-snug">
              Classification Flags
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/20 px-3 py-2.5 cursor-pointer hover:bg-muted/35 transition-colors">
                <input
                  type="checkbox"
                  disabled={mutation.isPending}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-input accent-primary"
                  {...register("isTaxable")}
                />
                <span className="min-w-0">
                  <span className="block text-xs font-medium text-foreground">
                    Taxable Component
                  </span>
                  <span className="block text-[11px] leading-snug text-muted-foreground mt-0.5">
                    Included in taxable payroll earnings.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/20 px-3 py-2.5 cursor-pointer hover:bg-muted/35 transition-colors">
                <input
                  type="checkbox"
                  disabled={mutation.isPending || isGratuityCode}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-input accent-primary"
                  {...register("isStatutory")}
                />
                <span className="min-w-0">
                  <span className="block text-xs font-medium text-foreground">
                    Statutory Compliance
                  </span>
                  <span className="block text-[11px] leading-snug text-muted-foreground mt-0.5">
                    Required under PF, ESI, PT, or Gratuity rules.
                  </span>
                </span>
              </label>
            </div>
            {isGratuityCode && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                GRATUITY must be classified as a statutory Employer Contribution.
              </p>
            )}
            {(errors.isTaxable?.message || errors.isStatutory?.message) && (
              <p className="text-xs text-destructive" role="alert">
                {errors.isTaxable?.message || errors.isStatutory?.message}
              </p>
            )}
          </div>

          <Textarea
            label="Description"
            optional
            rows={3}
            className="min-h-[96px] resize-y"
            placeholder="Optional notes for HR or payroll administrators..."
            disabled={mutation.isPending}
            error={errors.description?.message}
            {...register("description")}
          />
        </div>

        <div className="shrink-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 px-6 py-3.5 border-t border-border bg-muted/20">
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
            {mutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {mutation.isPending
              ? isEditMode
                ? "Updating..."
                : "Creating..."
              : isEditMode
                ? "Save Changes"
                : "Create Component"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
