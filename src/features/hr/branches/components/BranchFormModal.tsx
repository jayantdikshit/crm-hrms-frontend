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
  BRANCH_ADDRESS_MAX_LENGTH,
  BRANCH_NAME_MAX_LENGTH,
  BRANCH_TIMEZONE_MAX_LENGTH,
  CreateBranchSchema,
  type CreateBranchInput,
} from "@/schemas/branch.schema";
import {
  createBranch,
  invalidateBranchQueries,
  updateBranch,
} from "@/features/hr/branches/branchesService";
import {
  BRANCH_FORM_FIELDS,
  mapBranchSubmissionError,
} from "@/features/hr/branches/branchErrorMapper";
import type { Branch, UpdateBranchInput } from "@/features/hr/branches/types";

export interface BranchFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingBranch: Branch | null;
}

const COMMON_IANA_TIMEZONES = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Australia/Sydney",
  "UTC",
] as const;

function buildDefaultValues(branch: Branch | null): CreateBranchInput {
  if (!branch) {
    return {
      name: "",
      address: "",
      timezone: "",
    };
  }

  return {
    name: branch.name,
    address: branch.address ?? "",
    timezone: branch.timezone ?? "",
  };
}

export function BranchFormModal({
  isOpen,
  onClose,
  editingBranch,
}: BranchFormModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);
  const timezoneDatalistId = React.useId();

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<CreateBranchInput>({
    resolver: zodResolver(CreateBranchSchema),
    defaultValues: buildDefaultValues(editingBranch),
    mode: "onSubmit",
    reValidateMode: "onChange",
    shouldFocusError: true,
  });

  const addressValue = useWatch({
    control,
    name: "address",
  });
  const addressLength = (addressValue ?? "").length;

  React.useEffect(() => {
    reset(buildDefaultValues(editingBranch), {
      keepErrors: false,
      keepDirty: false,
      keepTouched: false,
    });
    submitLockRef.current = false;
  }, [isOpen, editingBranch, reset]);

  const saveMutation = useMutation({
    mutationFn: async (values: CreateBranchInput) => {
      const normalizedName = values.name.trim();
      const normalizedAddress = (values.address ?? "").trim();
      const normalizedTimezone = (values.timezone ?? "").trim();

      if (editingBranch) {
        const patch: UpdateBranchInput = {};
        if (normalizedName !== editingBranch.name) {
          patch.name = normalizedName;
        }
        const previousAddress = editingBranch.address ?? "";
        if (normalizedAddress !== previousAddress) {
          patch.address = normalizedAddress;
        }
        const previousTimezone = editingBranch.timezone ?? "";
        if (normalizedTimezone !== previousTimezone) {
          patch.timezone = normalizedTimezone;
        }

        if (Object.keys(patch).length === 0) {
          return { branch: editingBranch, unchanged: true };
        }

        const updated = await updateBranch(editingBranch.id, patch);
        return { branch: updated, unchanged: false };
      }

      const created = await createBranch({
        name: normalizedName,
        address: normalizedAddress || undefined,
        timezone: normalizedTimezone || undefined,
      });
      return { branch: created, unchanged: false };
    },
    onSuccess: async ({ unchanged }) => {
      if (unchanged) {
        toast.info("No changes made");
      } else {
        toast.success(
          editingBranch
            ? "Branch updated successfully"
            : "Branch created successfully",
        );
        await invalidateBranchQueries(queryClient);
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

  const onValidSubmit = async (values: CreateBranchInput) => {
    if (submitLockRef.current || saveMutation.isPending) {
      return;
    }

    submitLockRef.current = true;
    try {
      await saveMutation.mutateAsync(values);
    } catch (err: unknown) {
      const mapped = mapBranchSubmissionError(err);
      let firstErrorField: (typeof BRANCH_FORM_FIELDS)[number] | null = null;

      for (const field of BRANCH_FORM_FIELDS) {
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

  const title = editingBranch ? "Edit Branch" : "Create Branch";
  const description = editingBranch
    ? `Update office details for "${editingBranch.name}".`
    : "Add a physical office or regional work location for employee onboarding and attendance.";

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
            label="Branch Name"
            required
            maxLength={BRANCH_NAME_MAX_LENGTH}
            placeholder="e.g. Headquarters, Bengaluru Tech Hub"
            disabled={isBusy}
            className="h-10 px-3.5 text-sm"
            error={errors.name?.message}
            {...register("name")}
          />

          <div className="space-y-1.5">
            <Textarea
              label="Address"
              optional
              maxLength={BRANCH_ADDRESS_MAX_LENGTH}
              placeholder="Street address, city, postal code..."
              disabled={isBusy}
              className="px-3.5 py-2.5 text-sm min-h-[96px]"
              error={errors.address?.message}
              {...register("address")}
            />
            <div className="flex justify-end">
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {addressLength} / {BRANCH_ADDRESS_MAX_LENGTH}
              </span>
            </div>
          </div>

          <div>
            <Input
              label="Timezone"
              optional
              list={timezoneDatalistId}
              maxLength={BRANCH_TIMEZONE_MAX_LENGTH}
              placeholder="e.g. Asia/Kolkata"
              description="Optional IANA timezone (e.g. Asia/Kolkata) used for attendance & payroll cutoffs. Defaults to Asia/Kolkata if blank."
              disabled={isBusy}
              className="h-10 px-3.5 text-sm"
              error={errors.timezone?.message}
              {...register("timezone")}
            />
            <datalist id={timezoneDatalistId}>
              {COMMON_IANA_TIMEZONES.map((tz) => (
                <option key={tz} value={tz} />
              ))}
            </datalist>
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
                    {editingBranch ? "Saving Changes..." : "Creating..."}
                  </span>
                </>
              ) : editingBranch ? (
                "Save Changes"
              ) : (
                "Create Branch"
              )}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
