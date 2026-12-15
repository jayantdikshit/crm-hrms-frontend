"use client";

import * as React from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  LocateFixed,
  Plus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  BRANCH_ADDRESS_MAX_LENGTH,
  BRANCH_NAME_MAX_LENGTH,
  BRANCH_TIMEZONE_MAX_LENGTH,
  buildBranchValidationInput,
  CreateBranchSchema,
  DEFAULT_BRANCH_RADIUS_METERS,
  isBranchVerificationConfigValid,
  isValidIpOrCidr,
  MAX_BRANCH_ALLOWED_IPS,
  MAX_BRANCH_RADIUS_METERS,
  MIN_BRANCH_RADIUS_METERS,
  UpdateBranchSchema,
  type CreateBranchInput,
  type OfficeVerificationModeValue,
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
import { getBrowserCurrentPosition } from "@/features/hr/attendance/geolocation";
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
      latitude: null,
      longitude: null,
      radiusMeters: DEFAULT_BRANCH_RADIUS_METERS,
      allowedIps: [],
      verificationMode: "IP_ONLY",
    };
  }

  return {
    name: branch.name,
    address: branch.address ?? "",
    timezone: branch.timezone ?? "",
    latitude: branch.latitude ?? null,
    longitude: branch.longitude ?? null,
    radiusMeters: branch.radiusMeters ?? DEFAULT_BRANCH_RADIUS_METERS,
    allowedIps: branch.allowedIps ?? [],
    verificationMode: branch.verificationMode ?? "IP_ONLY",
  };
}

function parseOptionalNumberInput(raw: unknown): number | null {
  if (raw === "" || raw === null || raw === undefined) return null;
  const num = Number(raw);
  return Number.isNaN(num) ? (raw as number) : num;
}

function parseRadiusInput(raw: unknown): number | undefined {
  if (raw === "" || raw === null || raw === undefined) return undefined;
  const num = Number(raw);
  return Number.isNaN(num) ? (raw as number) : num;
}

function areArraysEqual(a: string[] = [], b: string[] = []): boolean {
  return a.length === b.length && a.every((val, idx) => val === b[idx]);
}

export function BranchFormModal({
  isOpen,
  onClose,
  editingBranch,
}: BranchFormModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);
  const timezoneDatalistId = React.useId();
  const [ipDraft, setIpDraft] = React.useState("");
  const [ipDraftError, setIpDraftError] = React.useState<string | null>(null);
  const [isCapturingLocation, setIsCapturingLocation] = React.useState(false);

  const branchFormResolver = React.useCallback<
    import("react-hook-form").Resolver<CreateBranchInput>
  >(
    (values, context, options) => {
      if (editingBranch) {
        const updateResolver = zodResolver(UpdateBranchSchema) as unknown as
          import("react-hook-form").Resolver<CreateBranchInput>;
        return updateResolver(
          buildBranchValidationInput(
            values,
            editingBranch,
          ) as CreateBranchInput,
          context,
          options,
        );
      }
      return zodResolver(CreateBranchSchema)(values, context, options);
    },
    [editingBranch],
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    clearErrors,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<CreateBranchInput>({
    resolver: branchFormResolver,
    defaultValues: buildDefaultValues(editingBranch),
    mode: "onSubmit",
    reValidateMode: "onChange",
    shouldFocusError: true,
  });

  const addressValue = useWatch({ control, name: "address" });
  const verificationMode =
    useWatch({ control, name: "verificationMode" }) ?? "IP_ONLY";
  const watchedAllowedIps = useWatch({ control, name: "allowedIps" });
  const allowedIps = React.useMemo(
    () => watchedAllowedIps ?? [],
    [watchedAllowedIps],
  );
  const latitudeValue = useWatch({ control, name: "latitude" });
  const longitudeValue = useWatch({ control, name: "longitude" });
  const radiusValue = useWatch({ control, name: "radiusMeters" });
  const addressLength = (addressValue ?? "").length;

  const isConfigValid = React.useMemo(
    () =>
      isBranchVerificationConfigValid({
        verificationMode,
        allowedIps,
        latitude: latitudeValue,
        longitude: longitudeValue,
        radiusMeters: radiusValue,
      }),
    [
      verificationMode,
      allowedIps,
      latitudeValue,
      longitudeValue,
      radiusValue,
    ],
  );

  React.useEffect(() => {
    reset(buildDefaultValues(editingBranch), {
      keepErrors: false,
      keepDirty: false,
      keepTouched: false,
    });
    setIpDraft("");
    setIpDraftError(null);
    submitLockRef.current = false;
  }, [isOpen, editingBranch, reset]);

  const handleAddIp = React.useCallback(() => {
    const cleaned = ipDraft.replace(/^::ffff:/, "").trim();
    if (!cleaned) {
      setIpDraftError("Enter an IPv4, IPv6, or CIDR address first.");
      return;
    }
    if (!isValidIpOrCidr(cleaned)) {
      setIpDraftError(
        "Invalid format. Examples: 203.0.113.10 or 203.0.113.0/24",
      );
      return;
    }
    if (allowedIps.includes(cleaned)) {
      setIpDraftError("This IP address is already in the list.");
      return;
    }
    if (allowedIps.length >= MAX_BRANCH_ALLOWED_IPS) {
      setIpDraftError(
        `Maximum of ${MAX_BRANCH_ALLOWED_IPS} IP entries allowed.`,
      );
      return;
    }

    setValue("allowedIps", [...allowedIps, cleaned], {
      shouldDirty: true,
      shouldValidate: true,
    });
    clearErrors("allowedIps");
    setIpDraft("");
    setIpDraftError(null);
  }, [allowedIps, clearErrors, ipDraft, setValue]);

  const handleRemoveIp = React.useCallback(
    (ipToRemove: string) => {
      setValue(
        "allowedIps",
        allowedIps.filter((ip) => ip !== ipToRemove),
        { shouldDirty: true, shouldValidate: true },
      );
      setIpDraftError(null);
    },
    [allowedIps, setValue],
  );

  const handleUseCurrentLocation = async () => {
    if (isCapturingLocation) return;
    setIsCapturingLocation(true);
    try {
      const pos = await getBrowserCurrentPosition();
      setValue("latitude", Number(pos.latitude.toFixed(6)), {
        shouldDirty: true,
        shouldValidate: true,
      });
      setValue("longitude", Number(pos.longitude.toFixed(6)), {
        shouldDirty: true,
        shouldValidate: true,
      });
      clearErrors(["latitude", "longitude"]);
      toast.success("Coordinates populated from current location");
    } catch (err: unknown) {
      toast.error("Unable to fetch coordinates", {
        description:
          err instanceof Error
            ? err.message
            : "Please enter office latitude and longitude manually.",
      });
    } finally {
      setIsCapturingLocation(false);
    }
  };

  const saveMutation = useMutation({
    mutationFn: async (values: CreateBranchInput) => {
      const normalizedName = values.name.trim();
      const normalizedAddress = (values.address ?? "").trim();
      const normalizedTimezone = (values.timezone ?? "").trim();
      const normalizedMode: OfficeVerificationModeValue =
        values.verificationMode ?? "IP_ONLY";
      const normalizedIps = values.allowedIps ?? [];
      const normalizedLat = values.latitude ?? null;
      const normalizedLng = values.longitude ?? null;
      const normalizedRadius =
        values.radiusMeters !== undefined
          ? values.radiusMeters
          : editingBranch
            ? (editingBranch.radiusMeters ?? DEFAULT_BRANCH_RADIUS_METERS)
            : DEFAULT_BRANCH_RADIUS_METERS;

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
        if ((editingBranch.verificationMode ?? "IP_ONLY") !== normalizedMode) {
          patch.verificationMode = normalizedMode;
        }
        if (!areArraysEqual(editingBranch.allowedIps ?? [], normalizedIps)) {
          patch.allowedIps = normalizedIps;
        }
        if ((editingBranch.latitude ?? null) !== normalizedLat) {
          patch.latitude = normalizedLat;
        }
        if ((editingBranch.longitude ?? null) !== normalizedLng) {
          patch.longitude = normalizedLng;
        }
        if (
          (editingBranch.radiusMeters ?? DEFAULT_BRANCH_RADIUS_METERS) !==
          normalizedRadius
        ) {
          patch.radiusMeters = normalizedRadius;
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
        verificationMode: normalizedMode,
        allowedIps: normalizedIps,
        latitude: normalizedLat,
        longitude: normalizedLng,
        radiusMeters: normalizedRadius,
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

    if (verificationMode === "IP_ONLY" && ipDraft.trim().length > 0) {
      setIpDraftError(
        "Click Add to include this IP address, or clear the field before saving.",
      );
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
    ? `Update office details and attendance verification for "${editingBranch.name}".`
    : "Add a physical office location and configure how office check-ins are verified.";

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={title}
      description={description}
      disableClose={isBusy}
      className="max-w-3xl max-h-[90vh] flex flex-col"
      headerClassName="px-6 py-4 shrink-0"
      bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
    >
      <form
        noValidate
        onSubmit={handleSubmit(onValidSubmit)}
        className="flex-1 min-h-0 flex flex-col"
        aria-label={title}
      >
        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Section A: Branch Details */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-foreground uppercase tracking-wider">
              Branch Details
            </h3>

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
                className="px-3.5 py-2.5 text-sm min-h-[84px]"
                error={errors.address?.message}
                {...register("address")}
              />
              <div className="flex justify-end">
                <span className="text-xs text-muted-foreground tabular-nums">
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
                description="IANA timezone (e.g. Asia/Kolkata) for attendance & payroll. Defaults to Asia/Kolkata if blank."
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

          {/* Section B: Office Attendance Verification */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-foreground uppercase tracking-wider">
                  Office Attendance Verification
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Choose how office check-ins are verified
                </p>
              </div>
              <Badge
                variant={isConfigValid ? "success" : "warning"}
                className="gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                {isConfigValid ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Valid Setup
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Incomplete Setup
                  </>
                )}
              </Badge>
            </div>

            <Select
              label="Verification Mode"
              required
              disabled={isBusy}
              error={errors.verificationMode?.message}
              {...register("verificationMode")}
            >
              <option value="IP_ONLY">
                IP Only — Verify office Wi-Fi / static public IP
              </option>
              <option value="GPS_ONLY">
                GPS Only — Verify location within office geofence radius
              </option>
            </Select>

            {verificationMode === "IP_ONLY" && (
              <div className="rounded-md border border-blue-200 bg-blue-50 dark:border-blue-900/50 dark:bg-blue-950/20 px-3.5 py-2.5">
                <p className="text-xs text-blue-900 dark:text-blue-100">
                  <strong>IP verification:</strong> Employees must check in from one of the allowed public IP addresses (office Wi-Fi or VPN).
                </p>
              </div>
            )}

            {verificationMode === "GPS_ONLY" && (
              <div className="rounded-md border border-emerald-200 bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/20 px-3.5 py-2.5">
                <p className="text-xs text-emerald-900 dark:text-emerald-100">
                  <strong>GPS verification:</strong> Employees must be within the specified radius of the office GPS coordinates to check in.
                </p>
              </div>
            )}
          </div>

          {/* Section C: Verification Configuration */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-foreground uppercase tracking-wider">
              Verification Configuration
            </h3>

            {/* Allowed Public IPs Section */}
            <div className="space-y-2.5">
              <label className="block text-sm font-semibold text-foreground">
                Allowed Public IPs / CIDRs
                {verificationMode === "IP_ONLY" ? (
                  <span className="text-destructive ml-1" aria-hidden="true">*</span>
                ) : (
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    (Optional)
                  </span>
                )}
              </label>
              <p className="text-xs text-muted-foreground">
                Add IPv4, IPv6, or CIDR ranges (e.g., 203.0.113.10 or 203.0.113.0/24)
              </p>

              <div className="flex items-center gap-2">
                <Input
                  value={ipDraft}
                  onChange={(e) => {
                    setIpDraft(e.target.value);
                    if (ipDraftError) setIpDraftError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddIp();
                    }
                  }}
                  placeholder="203.0.113.10 or 203.0.113.0/24"
                  disabled={isBusy}
                  aria-label="Add allowed public IP or CIDR"
                  className="h-9 text-sm font-mono"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddIp}
                  disabled={isBusy}
                  className="h-9 px-3 shrink-0 gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add
                </Button>
              </div>

              {(ipDraftError || errors.allowedIps?.message) && (
                <p className="text-xs font-semibold text-destructive flex items-center gap-1.5" role="alert">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {ipDraftError || errors.allowedIps?.message}
                </p>
              )}

              {allowedIps.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {allowedIps.map((ip) => (
                    <Badge
                      key={ip}
                      variant="secondary"
                      className="font-mono text-xs gap-1.5 pr-1.5"
                    >
                      <span>{ip}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveIp(ip)}
                        disabled={isBusy}
                        aria-label={`Remove IP ${ip}`}
                        className="rounded-full p-0.5 hover:bg-muted-foreground/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground italic">
                  No IP addresses added yet.
                </p>
              )}
            </div>

            {/* GPS Coordinates & Geofence Radius */}
            <div className="space-y-3 pt-3 border-t border-border">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="block text-sm font-semibold text-foreground">
                    GPS Geofence Coordinates
                    {verificationMode === "GPS_ONLY" ? (
                      <span className="text-destructive ml-1" aria-hidden="true">*</span>
                    ) : (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        (Optional)
                      </span>
                    )}
                  </span>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Office location coordinates and allowed radius
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleUseCurrentLocation}
                  disabled={isBusy || isCapturingLocation}
                  className="h-8 px-3 text-xs gap-1.5"
                >
                  {isCapturingLocation ? (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Use Current Location
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  label="Latitude"
                  type="number"
                  step="any"
                  required={verificationMode === "GPS_ONLY"}
                  optional={verificationMode !== "GPS_ONLY"}
                  placeholder="12.9716"
                  disabled={isBusy}
                  className="h-9 text-sm font-mono"
                  error={errors.latitude?.message}
                  {...register("latitude", {
                    setValueAs: parseOptionalNumberInput,
                  })}
                />
                <Input
                  label="Longitude"
                  type="number"
                  step="any"
                  required={verificationMode === "GPS_ONLY"}
                  optional={verificationMode !== "GPS_ONLY"}
                  placeholder="77.5946"
                  disabled={isBusy}
                  className="h-9 text-sm font-mono"
                  error={errors.longitude?.message}
                  {...register("longitude", {
                    setValueAs: parseOptionalNumberInput,
                  })}
                />
                <Input
                  label="Radius (m)"
                  type="number"
                  min={MIN_BRANCH_RADIUS_METERS}
                  max={MAX_BRANCH_RADIUS_METERS}
                  placeholder={String(DEFAULT_BRANCH_RADIUS_METERS)}
                  disabled={isBusy}
                  className="h-9 text-sm font-mono"
                  error={errors.radiusMeters?.message}
                  {...register("radiusMeters", {
                    setValueAs: parseRadiusInput,
                  })}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Default radius: {DEFAULT_BRANCH_RADIUS_METERS}m (range: {MIN_BRANCH_RADIUS_METERS}m–{MAX_BRANCH_RADIUS_METERS}m)
              </p>
            </div>
          </div>
        </div>

        {/* Fixed Footer */}
        <div className="shrink-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-border bg-muted/20 px-6 py-4">
          <p className="text-xs text-muted-foreground">
            <span className="text-destructive mr-1" aria-hidden="true">*</span>
            Required field
          </p>

          <div className="flex items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleClose}
              disabled={isBusy}
              className="h-9"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isBusy}
              className="min-w-[140px] h-9 gap-2"
            >
              {isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>
                    {editingBranch ? "Saving..." : "Creating..."}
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
