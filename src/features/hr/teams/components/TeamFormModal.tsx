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
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  CreateTeamSchema,
  TEAM_DESCRIPTION_MAX_LENGTH,
  TEAM_NAME_MAX_LENGTH,
  type CreateTeamInput,
} from "@/schemas/team.schema";
import {
  createTeam,
  invalidateTeamQueries,
  updateTeam,
} from "@/features/hr/teams/teamsService";
import {
  TEAM_FORM_FIELDS,
  mapTeamSubmissionError,
} from "@/features/hr/teams/teamErrorMapper";
import type { Team, UpdateTeamInput } from "@/features/hr/teams/types";
import type { Department } from "@/features/hr/departments/types";

export interface TeamFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingTeam: Team | null;
  departments: Department[];
}

function buildDefaultValues(team: Team | null): CreateTeamInput {
  if (!team) {
    return {
      name: "",
      description: "",
      departmentId: "",
    };
  }

  return {
    name: team.name,
    description: team.description ?? "",
    departmentId: team.departmentId,
  };
}

export function TeamFormModal({
  isOpen,
  onClose,
  editingTeam,
  departments,
}: TeamFormModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);

  const selectableDepartments = React.useMemo(() => {
    const active = departments.filter((dept) => dept.isActive);
    if (!editingTeam) {
      return active;
    }

    const currentInactive = departments.find(
      (dept) => dept.id === editingTeam.departmentId && !dept.isActive,
    );
    return currentInactive ? [currentInactive, ...active] : active;
  }, [departments, editingTeam]);

  const hasActiveDepartments = React.useMemo(
    () => departments.some((dept) => dept.isActive),
    [departments],
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<CreateTeamInput>({
    resolver: zodResolver(CreateTeamSchema),
    defaultValues: buildDefaultValues(editingTeam),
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
    reset(buildDefaultValues(editingTeam), {
      keepErrors: false,
      keepDirty: false,
      keepTouched: false,
    });
    submitLockRef.current = false;
  }, [isOpen, editingTeam, reset]);

  const saveMutation = useMutation({
    mutationFn: async (values: CreateTeamInput) => {
      const normalizedName = values.name.trim();
      const normalizedDescription = (values.description ?? "").trim();
      const normalizedDepartmentId = values.departmentId.trim();

      if (editingTeam) {
        const patch: UpdateTeamInput = {};
        if (normalizedName !== editingTeam.name) {
          patch.name = normalizedName;
        }
        const previousDescription = editingTeam.description ?? "";
        if (normalizedDescription !== previousDescription) {
          patch.description = normalizedDescription;
        }
        if (normalizedDepartmentId !== editingTeam.departmentId) {
          patch.departmentId = normalizedDepartmentId;
        }

        if (Object.keys(patch).length === 0) {
          return { team: editingTeam, unchanged: true };
        }

        const updated = await updateTeam(editingTeam.id, patch);
        return { team: updated, unchanged: false };
      }

      const created = await createTeam({
        name: normalizedName,
        description: normalizedDescription || undefined,
        departmentId: normalizedDepartmentId,
      });
      return { team: created, unchanged: false };
    },
    onSuccess: async ({ unchanged }) => {
      if (unchanged) {
        toast.info("No changes made");
      } else {
        toast.success(
          editingTeam
            ? "Team updated successfully"
            : "Team created successfully",
        );
        await invalidateTeamQueries(queryClient);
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

  const onValidSubmit = async (values: CreateTeamInput) => {
    if (submitLockRef.current || saveMutation.isPending) {
      return;
    }

    submitLockRef.current = true;
    try {
      await saveMutation.mutateAsync(values);
    } catch (err: unknown) {
      const mapped = mapTeamSubmissionError(err);
      let firstErrorField: (typeof TEAM_FORM_FIELDS)[number] | null = null;

      for (const field of TEAM_FORM_FIELDS) {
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

  const title = editingTeam ? "Edit Team" : "Create Team";
  const description = editingTeam
    ? `Update details for "${editingTeam.name}".`
    : "Add a team under an active department for employee assignments.";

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
            label="Team Name"
            required
            maxLength={TEAM_NAME_MAX_LENGTH}
            placeholder="e.g. Platform Engineering, Inside Sales"
            disabled={isBusy}
            className="h-10 px-3.5 text-sm"
            error={errors.name?.message}
            {...register("name")}
          />

          <div className="space-y-1.5">
            <Select
              label="Parent Department"
              required
              disabled={isBusy}
              className="h-10 px-3.5 text-sm"
              description={
                editingTeam
                  ? "Only active departments can be assigned when moving a team."
                  : "Team names are unique within each parent department."
              }
              error={errors.departmentId?.message}
              {...register("departmentId")}
            >
              <option value="">Select department...</option>
              {selectableDepartments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name}
                  {!dept.isActive ? " (Inactive)" : ""}
                </option>
              ))}
            </Select>
            {!hasActiveDepartments && (
              <p className="text-xs text-amber-600">
                No active departments found. Activate or create a department
                first.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Textarea
              label="Description"
              optional
              maxLength={TEAM_DESCRIPTION_MAX_LENGTH}
              placeholder="Optional summary of the team's scope and responsibilities..."
              disabled={isBusy}
              className="px-3.5 py-2.5 text-sm min-h-[104px]"
              error={errors.description?.message}
              {...register("description")}
            />
            <div className="flex justify-end">
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {descriptionLength} / {TEAM_DESCRIPTION_MAX_LENGTH}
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
              className="min-w-[144px] gap-2"
            >
              {isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>
                    {editingTeam ? "Saving Changes..." : "Creating..."}
                  </span>
                </>
              ) : editingTeam ? (
                "Save Changes"
              ) : (
                "Create Team"
              )}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
