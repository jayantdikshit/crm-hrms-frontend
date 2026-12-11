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
  CreateDesignationSchema,
  DESIGNATION_DESCRIPTION_MAX_LENGTH,
  DESIGNATION_NAME_MAX_LENGTH,
  type CreateDesignationInput,
} from "@/schemas/designation.schema";
import {
  createDesignation,
  invalidateDesignationQueries,
  updateDesignation,
} from "@/features/hr/designations/designationsService";
import {
  DESIGNATION_FORM_FIELDS,
  mapDesignationSubmissionError,
} from "@/features/hr/designations/designationErrorMapper";
import type {
  Designation,
  UpdateDesignationInput,
} from "@/features/hr/designations/types";

export interface DesignationFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingDesignation: Designation | null;
}

function buildDefaultValues(
  designation: Designation | null,
): CreateDesignationInput {
  if (!designation) {
    return {
      name: "",
      description: "",
    };
  }

  return {
    name: designation.name,
    description: designation.description ?? "",
  };
}

export function DesignationFormModal({
  isOpen,
  onClose,
  editingDesignation,
}: DesignationFormModalProps) {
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
  } = useForm<CreateDesignationInput>({
    resolver: zodResolver(CreateDesignationSchema),
    defaultValues: buildDefaultValues(editingDesignation),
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
    reset(buildDefaultValues(editingDesignation), {
      keepErrors: false,
      keepDirty: false,
      keepTouched: false,
    });
    submitLockRef.current = false;
  }, [isOpen, editingDesignation, reset]);

  const saveMutation = useMutation({
    mutationFn: async (values: CreateDesignationInput) => {
      const normalizedName = values.name.trim();
      const normalizedDescription = (values.description ?? "").trim();

      if (editingDesignation) {
        const patch: UpdateDesignationInput = {};
        if (normalizedName !== editingDesignation.name) {
          patch.name = normalizedName;
        }
        const previousDescription = editingDesignation.description ?? "";
        if (normalizedDescription !== previousDescription) {
          patch.description = normalizedDescription;
        }

        if (Object.keys(patch).length === 0) {
          return { designation: editingDesignation, unchanged: true };
        }

        const updated = await updateDesignation(editingDesignation.id, patch);
        return { designation: updated, unchanged: false };
      }

      const created = await createDesignation({
        name: normalizedName,
        description: normalizedDescription || undefined,
      });
      return { designation: created, unchanged: false };
    },
    onSuccess: async ({ unchanged }) => {
      if (unchanged) {
        toast.info("No changes made");
      } else {
        toast.success(
          editingDesignation
            ? "Designation updated successfully"
            : "Designation created successfully",
        );
        await invalidateDesignationQueries(queryClient);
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

  const onValidSubmit = async (values: CreateDesignationInput) => {
    if (submitLockRef.current || saveMutation.isPending) {
      return;
    }

    submitLockRef.current = true;
    try {
      await saveMutation.mutateAsync(values);
    } catch (err: unknown) {
      const mapped = mapDesignationSubmissionError(err);
      let firstErrorField: (typeof DESIGNATION_FORM_FIELDS)[number] | null =
        null;

      for (const field of DESIGNATION_FORM_FIELDS) {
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

  const title = editingDesignation ? "Edit Designation" : "Create Designation";
  const description = editingDesignation
    ? `Update details for "${editingDesignation.name}".`
    : "Add a standardized job title or role available for employee onboarding.";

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
            label="Designation Title"
            required
            maxLength={DESIGNATION_NAME_MAX_LENGTH}
            placeholder="e.g. Senior Software Engineer, HR Specialist"
            disabled={isBusy}
            className="h-10 px-3.5 text-sm"
            error={errors.name?.message}
            {...register("name")}
          />

          <div className="space-y-1.5">
            <Textarea
              label="Description"
              optional
              maxLength={DESIGNATION_DESCRIPTION_MAX_LENGTH}
              placeholder="Optional role summary or key responsibilities..."
              disabled={isBusy}
              className="px-3.5 py-2.5 text-sm min-h-[104px]"
              error={errors.description?.message}
              {...register("description")}
            />
            <div className="flex justify-end">
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {descriptionLength} / {DESIGNATION_DESCRIPTION_MAX_LENGTH}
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
              className="min-w-[156px] gap-2"
            >
              {isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>
                    {editingDesignation ? "Saving Changes..." : "Creating..."}
                  </span>
                </>
              ) : editingDesignation ? (
                "Save Changes"
              ) : (
                "Create Designation"
              )}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
