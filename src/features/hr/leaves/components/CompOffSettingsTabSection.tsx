"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Clock,
  ExternalLink,
  Info,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getErrorMessage } from "@/lib/error/apiError";
import { ORG_LIST_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import {
  compOffKeys,
  getCompOffConfig,
  invalidateCompOffConfigQueries,
  updateCompOffConfig,
} from "@/features/hr/leaves/leavesService";
import {
  COMP_OFF_CONFIG_FORM_FIELDS,
  mapCompOffConfigError,
} from "@/features/hr/leaves/compOffErrorMapper";
import type { CompOffConfigItem } from "@/features/hr/leaves/types";
import {
  buildUpdateCompOffConfigPayload,
  COMP_OFF_CONFIG_DEFAULTS,
  COMP_OFF_MINUTES_MAX,
  COMP_OFF_MINUTES_MIN,
  COMP_OFF_VALIDITY_DAYS_MAX,
  COMP_OFF_VALIDITY_DAYS_MIN,
  UpdateCompOffConfigFormSchema,
  type UpdateCompOffConfigFormValues,
} from "@/schemas/comp-off.schema";

export interface CompOffSettingsTabSectionProps {
  canView: boolean;
  canEdit: boolean;
  onOpenLeaveTypes?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}

function formatDurationLabel(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return "0m";
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

function toFormValues(
  config?: CompOffConfigItem,
): UpdateCompOffConfigFormValues {
  return {
    validityDays: config?.validityDays ?? COMP_OFF_CONFIG_DEFAULTS.validityDays,
    minimumQualifyingMinutes:
      config?.minimumQualifyingMinutes ??
      COMP_OFF_CONFIG_DEFAULTS.minimumQualifyingMinutes,
    fullDayThresholdMinutes:
      config?.fullDayThresholdMinutes ??
      COMP_OFF_CONFIG_DEFAULTS.fullDayThresholdMinutes,
  };
}

export function CompOffSettingsTabSection({
  canView,
  canEdit,
  onOpenLeaveTypes,
  onDirtyChange,
}: CompOffSettingsTabSectionProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);

  const configQuery = useQuery({
    queryKey: compOffKeys.config(),
    queryFn: ({ signal }) => getCompOffConfig({ signal }),
    enabled: canView,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setError,
    clearErrors,
    formState: { errors, isDirty },
  } = useForm<UpdateCompOffConfigFormValues>({
    resolver: zodResolver(UpdateCompOffConfigFormSchema),
    defaultValues: toFormValues(configQuery.data),
  });

  React.useEffect(() => {
    if (configQuery.data && !isDirty) {
      reset(toFormValues(configQuery.data));
    }
  }, [configQuery.data, isDirty, reset]);

  React.useEffect(() => {
    onDirtyChange?.(Boolean(canEdit && isDirty));
  }, [canEdit, isDirty, onDirtyChange]);

  React.useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  React.useEffect(() => {
    if (!canEdit || !isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [canEdit, isDirty]);

  const updateMutation = useMutation({
    mutationFn: (values: UpdateCompOffConfigFormValues) =>
      updateCompOffConfig(buildUpdateCompOffConfigPayload(values)),
    onSuccess: async (updatedConfig) => {
      queryClient.setQueryData(compOffKeys.config(), updatedConfig);
      reset(toFormValues(updatedConfig));
      await invalidateCompOffConfigQueries(queryClient);
      toast.success("Comp-Off settings saved", {
        description:
          "New claims submitted from now on will use the updated thresholds and validity.",
      });
    },
    onError: (err: unknown) => {
      const mapped = mapCompOffConfigError(err);
      COMP_OFF_CONFIG_FORM_FIELDS.forEach((field) => {
        const message = mapped.fieldErrors[field];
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

  const watchedMinMinutes = Number(
    watch("minimumQualifyingMinutes") ??
      COMP_OFF_CONFIG_DEFAULTS.minimumQualifyingMinutes,
  );
  const watchedFullDayMinutes = Number(
    watch("fullDayThresholdMinutes") ??
      COMP_OFF_CONFIG_DEFAULTS.fullDayThresholdMinutes,
  );
  const watchedValidityDays = Number(
    watch("validityDays") ?? COMP_OFF_CONFIG_DEFAULTS.validityDays,
  );

  const onSubmit = (values: UpdateCompOffConfigFormValues) => {
    if (!canEdit || submitLockRef.current || updateMutation.isPending) {
      return;
    }
    clearErrors();
    submitLockRef.current = true;
    updateMutation.mutate(values);
  };

  const handleResetToSaved = () => {
    clearErrors();
    reset(toFormValues(configQuery.data));
  };

  if (!canView) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-xs text-muted-foreground">
          You do not have permission to view Comp-Off Settings.
        </CardContent>
      </Card>
    );
  }

  if (configQuery.isLoading) {
    return (
      <Card>
        <CardContent className="py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading Comp-Off configuration...
        </CardContent>
      </Card>
    );
  }

  if (configQuery.isError) {
    return (
      <Card className="border-destructive/30 bg-destructive/5">
        <CardContent className="py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-2.5 text-xs text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Failed to load Comp-Off settings</p>
              <p className="text-muted-foreground mt-0.5">
                {getErrorMessage(
                  configQuery.error,
                  "Unable to reach the Comp-Off configuration endpoint.",
                )}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void configQuery.refetch()}
            className="gap-1.5 shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const config = configQuery.data;
  if (!config) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-xs text-muted-foreground">
          No Comp-Off configuration data returned.
        </CardContent>
      </Card>
    );
  }

  const hasValidThresholdOrder =
    Number.isFinite(watchedMinMinutes) &&
    Number.isFinite(watchedFullDayMinutes) &&
    watchedFullDayMinutes >= watchedMinMinutes;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-primary" />
              Comp-Off Configuration
            </h2>
            <Badge variant={config.isDefault ? "secondary" : "success"}>
              {config.isDefault
                ? "Using Default Policy"
                : "Saved Custom Policy"}
            </Badge>
            {!canEdit && <Badge variant="outline">Read-Only Access</Badge>}
          </div>
          <p className="text-xs text-muted-foreground">
            Control Comp-Off expiry duration and overtime/work-minute thresholds
            for new employee claims.
            {config.updatedAt
              ? ` Last saved ${new Date(config.updatedAt).toLocaleString()}.`
              : " No overrides saved yet; system defaults are currently active."}
          </p>
        </div>

        {canEdit && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!isDirty || updateMutation.isPending}
              onClick={handleResetToSaved}
              className="gap-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={!isDirty || updateMutation.isPending}
              className="gap-1.5"
            >
              {updateMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save Settings
            </Button>
          </div>
        )}
      </div>

      {!canEdit && (
        <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
          <span>
            You have view-only access (<code>comp_off.config.view</code>).
            Contact an administrator with <code>comp_off.config.edit</code> to
            modify these rules.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              Validity &amp; Expiry Rules
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              label={`Validity Period (Days, ${COMP_OFF_VALIDITY_DAYS_MIN}–${COMP_OFF_VALIDITY_DAYS_MAX})`}
              type="number"
              min={COMP_OFF_VALIDITY_DAYS_MIN}
              max={COMP_OFF_VALIDITY_DAYS_MAX}
              step={1}
              disabled={!canEdit || updateMutation.isPending}
              error={errors.validityDays?.message}
              {...register("validityDays", { valueAsNumber: true })}
            />
            <div className="rounded-md bg-muted/40 border border-border px-3 py-2.5 text-xs text-muted-foreground space-y-1">
              <p className="font-medium text-foreground">
                Current Expiry Window:{" "}
                {Number.isFinite(watchedValidityDays) && watchedValidityDays > 0
                  ? `${watchedValidityDays} day${watchedValidityDays === 1 ? "" : "s"}`
                  : "—"}
              </p>
              <p>
                Applied when calculating the <code>expiryDate</code> for newly
                submitted Comp-Off claims. Existing pending or approved claims
                keep their original saved expiry dates.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-primary" />
              Earning Thresholds
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label={`Min Qualifying Minutes (${COMP_OFF_MINUTES_MIN}–${COMP_OFF_MINUTES_MAX})`}
                type="number"
                min={COMP_OFF_MINUTES_MIN}
                max={COMP_OFF_MINUTES_MAX}
                step={1}
                disabled={!canEdit || updateMutation.isPending}
                error={errors.minimumQualifyingMinutes?.message}
                {...register("minimumQualifyingMinutes", {
                  valueAsNumber: true,
                })}
              />
              <Input
                label={`Full-Day Threshold Minutes (${COMP_OFF_MINUTES_MIN}–${COMP_OFF_MINUTES_MAX})`}
                type="number"
                min={COMP_OFF_MINUTES_MIN}
                max={COMP_OFF_MINUTES_MAX}
                step={1}
                disabled={!canEdit || updateMutation.isPending}
                error={errors.fullDayThresholdMinutes?.message}
                {...register("fullDayThresholdMinutes", {
                  valueAsNumber: true,
                })}
              />
            </div>

            <div className="rounded-md bg-muted/40 border border-border px-3 py-2.5 text-xs space-y-1.5">
              <p className="font-medium text-foreground">
                Live Qualification Preview
              </p>
              {hasValidThresholdOrder ? (
                <ul className="space-y-1 text-muted-foreground list-disc list-inside">
                  <li>
                    Below <strong>{watchedMinMinutes} min</strong> (
                    {formatDurationLabel(watchedMinMinutes)}): Not eligible to
                    claim Comp-Off.
                  </li>
                  <li>
                    <strong>{watchedMinMinutes} min</strong> to{" "}
                    <strong>
                      {Math.max(watchedMinMinutes, watchedFullDayMinutes - 1)}{" "}
                      min
                    </strong>{" "}
                    (when &lt; {watchedFullDayMinutes} min): Earns{" "}
                    <strong>0.5 Comp-Off day</strong>.
                  </li>
                  <li>
                    <strong>{watchedFullDayMinutes} min+</strong> (
                    {formatDurationLabel(watchedFullDayMinutes)} or more): Earns{" "}
                    <strong>1.0 Comp-Off day</strong>.
                  </li>
                </ul>
              ) : (
                <p className="text-destructive">
                  Full-day threshold must be greater than or equal to minimum
                  qualifying minutes.
                </p>
              )}
              <p className="text-[11px] text-muted-foreground pt-1 border-t border-border/60">
                Normal working days evaluate recorded overtime minutes (
                <code>overtimeMinutes</code>); weekly offs and holidays evaluate
                total worked minutes.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <Info className="h-4 w-4 text-primary" />
              Half-Day Comp-Off Redemption Policy (Leave Type Master)
            </span>
            <Badge
              variant={
                !config.leaveTypeExists
                  ? "warning"
                  : config.leaveTypeHalfDayEnabled
                    ? "success"
                    : "secondary"
              }
            >
              {!config.leaveTypeExists
                ? "COMP_OFF Leave Type Not Found"
                : config.leaveTypeHalfDayEnabled
                  ? "Half-Day Redemption Enabled"
                  : "Half-Day Redemption Disabled"}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-xs text-muted-foreground">
          <p>
            Half-day Comp-Off redemption (<code>allowHalfDay</code>) is governed
            by the <code>COMP_OFF</code> Leave Type record in Leave Types so
            policy stays synchronized across leave requests and balances.
          </p>
          {onOpenLeaveTypes && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenLeaveTypes}
              className="gap-1.5 shrink-0"
            >
              Configure in Leave Types <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          )}
        </CardContent>
      </Card>
    </form>
  );
}
