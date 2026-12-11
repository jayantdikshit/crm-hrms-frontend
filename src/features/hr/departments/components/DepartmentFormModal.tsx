"use client";

import * as React from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  CreateDepartmentSchema,
  DEPARTMENT_DESCRIPTION_MAX_LENGTH,
  DEPARTMENT_NAME_MAX_LENGTH,
  type CreateDepartmentInput,
} from "@/schemas/department.schema";
import {
  createDepartment,
  invalidateDepartmentQueries,
  updateDepartment,
} from "@/features/hr/departments/departmentsService";
import {
  DEPARTMENT_FORM_FIELDS,
  mapDepartmentSubmissionError,
} from "@/features/hr/departments/departmentErrorMapper";
import type { Department, UpdateDepartmentInput } from "@/features/hr/departments/types";

export interface DepartmentFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingDepartment: Department | null;
}

function buildDefaultValues(
  department: Department | null,
): CreateDepartmentInput {
  if (!department) {
    return {
      name: "",
      description: "",
    };
  }

  return {
    name: department.name,
    description: department.description ?? "",
  };
}

export function DepartmentFormModal({
  isOpen,
  onClose,
  editingDepartment,
}: DepartmentFormModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<CreateDepartmentInput>({
    resolver: zodResolver(CreateDepartmentSchema),
    defaultValues: buildDefaultValues(editingDepartment),
    mode: "onSubmit",
    reValidateMode: "onChange",
    shouldFocusError: true,
  });

  const descriptionValue = useWatch({
    control,
    name: "description",
  });
  const descriptionLength = (descriptionValue ?? "").length;

  React.useEffect(() => {
    reset(buildDefaultValues(editingDepartment), {
      keepErrors: false,
      keepDirty: false,
      keepTouched: false,
    });
    submitLockRef.current = false;
  }, [isOpen, editingDepartment, reset]);

  const saveMutation = useMutation({
    mutationFn: async (values: CreateDepartmentInput) => {
      const normalizedName = values.name.trim();
      const normalizedDescription = (values.description ?? "").trim();

      if (editingDepartment) {
        const patch: UpdateDepartmentInput = {};
        if (normalizedName !== editingDepartment.name) {
          patch.name = normalizedName;
        }
        const previousDescription = editingDepartment.description ?? "";
        if (normalizedDescription !== previousDescription) {
          patch.description = normalizedDescription;
        }

        if (Object.keys(patch).length === 0) {
          return { department: editingDepartment, unchanged: true };
        }

        const updated = await updateDepartment(editingDepartment.id, patch);
        return { department: updated, unchanged: false };
      }

      const created = await createDepartment({
        name: normalizedName,
        description: normalizedDescription || undefined,
      });
      return { department: created, unchanged: false };
    },
    onSuccess: async ({ unchanged }) => {
      if (unchanged) {
        toast.info("No changes made");
      } else {
        toast.success(
          editingDepartment
            ? "Department updated successfully"
            : "Department created successfully",
        );
        await invalidateDepartmentQueries(queryClient);
      }

      reset(buildDefaultValues(null), {
        keepErrors: false,
        keepDirty: false,
      });
      onClose();
    },
  });

  const isBusy = isSubmitting || saveMutation.isPending;

  const handleClose = React.useCallback(() => {
    if (isBusy) return;
    reset(buildDefaultValues(null), {
      keepErrors: false,
      keepDirty: false,
    });
    onClose();
  }, [isBusy, reset, onClose]);

  const onValidSubmit = async (values: CreateDepartmentInput) => {
    if (submitLockRef.current || saveMutation.isPending) {
      return;
    }

    submitLockRef.current = true;
    try {
      await saveMutation.mutateAsync(values);
    } catch (err: unknown) {
      const mapped = mapDepartmentSubmissionError(err);
      let firstErrorField: (typeof DEPARTMENT_FORM_FIELDS)[number] | null =
        null;

      for (const field of DEPARTMENT_FORM_FIELDS) {
        const message = mapped.fieldErrors[field];
        if (message) {
          setError(field, { type: "server", message });
          if (!firstErrorField) {
            firstErrorField = field;
          }
        }
      }

      if (firstErrorField) {
        setFocus(firstErrorField);
      }

      if (mapped.toastError) {
        toast.error(mapped.toastError.title, {
          description: mapped.toastError.description,
        });
      }
    } finally {
      submitLockRef.current = false;
    }
  };

  const title = editingDepartment ? "Edit Department" : "Create Department";
  const description = editingDepartment
    ? `Update details for "${editingDepartment.name}".`
    : "Add a new department to organize teams and employee records.";

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={title}
      description={description}
      disableClose={isBusy}
      className="max-w-lg p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <form
        noValidate
        onSubmit={handleSubmit(onValidSubmit)}
        className="flex flex-1 min-h-0 flex-col"
        aria-label={title}
      >
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <Input
            label="Department Name"
            required
            maxLength={DEPARTMENT_NAME_MAX_LENGTH}
            placeholder="e.g. Engineering, Human Resources, Finance"
            disabled={isBusy}
            className="h-10 px-3.5 text-sm"
            error={errors.name?.message}
            {...register("name")}
          />

          <div className="space-y-1.5">
            <Textarea
              label="Description"
              optional
              maxLength={DEPARTMENT_DESCRIPTION_MAX_LENGTH}
              placeholder="Optional summary of responsibilities or scope..."
              disabled={isBusy}
              className="px-3.5 py-2.5 text-sm min-h-[104px]"
              error={errors.description?.message}
              {...register("description")}
            />
            <div className="flex justify-end">
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {descriptionLength} / {DEPARTMENT_DESCRIPTION_MAX_LENGTH}
              </span>
            </div>
          </div>
        </div>

        <div className="shrink-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-border bg-muted/20 px-6 py-4">
          <p className="text-xs text-muted-foreground">
            <span className="text-destructive mr-1" aria-hidden="true">
              *
            </span>
            Required field
          </p>

          <div className="flex items-center justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={isBusy}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isBusy}
              className="min-w-[152px] gap-2"
            >
              {isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>
                    {editingDepartment ? "Saving Changes..." : "Creating..."}
                  </span>
                </>
              ) : editingDepartment ? (
                "Save Changes"
              ) : (
                "Create Department"
              )}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
