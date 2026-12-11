"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Save,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { getErrorMessage, mapValidationIssuesToFields } from "@/lib/error/apiError";
import {
  payrollPeriodKeys,
  updatePayrollCalculationRules,
  updatePayrollSettings,
} from "@/features/hr/payroll/payrollPeriodService";
import {
  usePayrollCalculationRulesQuery,
  usePayrollSettingsQuery,
} from "@/features/hr/payroll/hooks/usePayrollPeriodQueries";
import { PayrollRulePreviewSimulator } from "@/features/hr/payroll/components/PayrollRulePreviewSimulator";
import {
  buildUpdateCalculationRulesPayload,
  buildUpdatePayrollSettingsPayload,
  CalculationRulesFormSchema,
  type CalculationRulesFormValues,
  NEGATIVE_NET_PAY_POLICIES,
  PAYROLL_FREQUENCIES,
  PAYROLL_PRORATION_POLICIES,
  PAYROLL_ROUNDING_MODES,
  PayrollSettingsFormSchema,
  type PayrollSettingsFormValues,
  SUPPORTED_PAYROLL_CURRENCIES,
  WORKING_DAYS_POLICIES,
} from "@/schemas/payrollPeriod.schema";

export interface PayrollSettingsTabProps {
  canViewSettings: boolean;
  canEditSettings: boolean;
}

const SETTINGS_FIELD_KEYS = [
  "currency",
  "payrollFrequency",
  "cutoffDay",
  "paymentDay",
  "financialYearStartMonth",
  "workingDaysPolicy",
  "fixedWorkingDaysPerMonth",
  "isPayrollProcessingEnabled",
] as const;

const RULE_FIELD_KEYS = [
  "roundingMode",
  "roundingPrecision",
  "prorationPolicy",
  "prorateFixedComponents",
  "prorateDeductions",
  "prorateEmployerContributions",
  "negativeNetPayPolicy",
] as const;

const WORKING_DAYS_LABELS: Record<string, string> = {
  CALENDAR_DAYS: "Calendar Days (28-31)",
  EXCLUDE_WEEKLY_OFFS: "Exclude Weekly Offs",
  FIXED_30_DAYS: "Fixed 30 Days",
  FIXED_WORKING_DAYS: "Fixed Working Days per Month",
};

const PRORATION_LABELS: Record<string, string> = {
  CALENDAR_DAYS: "Calendar Days",
  FIXED_30_DAYS: "Fixed 30 Days",
  WORKING_DAYS: "Working Days (requires Fixed Working Days)",
};

const ROUNDING_LABELS: Record<string, string> = {
  HALF_EVEN: "Half Even (Banker's Rounding)",
  HALF_UP: "Half Up",
  HALF_DOWN: "Half Down",
  FLOOR: "Floor (Round Down)",
  CEIL: "Ceiling (Round Up)",
};

const MONTH_OPTIONS = [
  { value: "1", label: "January (1)" },
  { value: "4", label: "April (4)" },
  { value: "7", label: "July (7)" },
  { value: "10", label: "October (10)" },
];

export function PayrollSettingsTab({
  canViewSettings,
  canEditSettings,
}: PayrollSettingsTabProps) {
  const queryClient = useQueryClient();
  const [settingsError, setSettingsError] = React.useState<string | null>(null);
  const [rulesError, setRulesError] = React.useState<string | null>(null);
  const [confirmSave, setConfirmSave] = React.useState<
    | { kind: "settings"; values: PayrollSettingsFormValues }
    | { kind: "rules"; values: CalculationRulesFormValues }
    | null
  >(null);

  const {
    data: settings,
    isLoading: loadingSettings,
    isFetching: fetchingSettings,
    isError: isSettingsErr,
    error: settingsErrObj,
    refetch: refetchSettings,
  } = usePayrollSettingsQuery(canViewSettings);

  const {
    data: rules,
    isLoading: loadingRules,
    isFetching: fetchingRules,
    isError: isRulesErr,
    error: rulesErrObj,
    refetch: refetchRules,
  } = usePayrollCalculationRulesQuery(canViewSettings);

  const settingsForm = useForm<PayrollSettingsFormValues>({
    resolver: zodResolver(PayrollSettingsFormSchema),
    defaultValues: {
      currency: "INR",
      payrollFrequency: "MONTHLY",
      cutoffDay: 25,
      paymentDay: 1,
      financialYearStartMonth: 4,
      workingDaysPolicy: "CALENDAR_DAYS",
      fixedWorkingDaysPerMonth: null,
      isPayrollProcessingEnabled: true,
    },
  });

  const rulesForm = useForm<CalculationRulesFormValues>({
    resolver: zodResolver(CalculationRulesFormSchema),
    defaultValues: {
      roundingMode: "HALF_EVEN",
      roundingPrecision: 2,
      prorationPolicy: "CALENDAR_DAYS",
      prorateFixedComponents: true,
      prorateDeductions: false,
      prorateEmployerContributions: false,
      negativeNetPayPolicy: "REJECT",
      pfEnabled: true,
      esiEnabled: true,
      ptEnabled: true,
      tdsEnabled: true,
      componentExecutionOrderText: "",
    },
  });

  const watchedWorkingPolicy = useWatch({
    control: settingsForm.control,
    name: "workingDaysPolicy",
  });
  const watchedProrationPolicy = useWatch({
    control: rulesForm.control,
    name: "prorationPolicy",
  });

  const initializedSettingsKey = React.useRef<string>("");
  React.useEffect(() => {
    if (!settings) return;
    const key = `${settings.id}:v${settings.version}`;
    if (initializedSettingsKey.current !== key) {
      settingsForm.reset({
        currency: (settings.currency as PayrollSettingsFormValues["currency"]) ?? "INR",
        payrollFrequency: settings.payrollFrequency,
        cutoffDay: settings.cutoffDay,
        paymentDay: settings.paymentDay,
        financialYearStartMonth: settings.financialYearStartMonth,
        workingDaysPolicy: settings.workingDaysPolicy,
        fixedWorkingDaysPerMonth: settings.fixedWorkingDaysPerMonth ?? null,
        isPayrollProcessingEnabled: settings.isPayrollProcessingEnabled,
      });
      initializedSettingsKey.current = key;
    }
  }, [settings, settingsForm]);

  const initializedRulesKey = React.useRef<string>("");
  React.useEffect(() => {
    if (!rules) return;
    const key = `${rules.id}:v${rules.version}`;
    if (initializedRulesKey.current !== key) {
      rulesForm.reset({
        roundingMode: rules.roundingMode,
        roundingPrecision: rules.roundingPrecision,
        prorationPolicy: rules.prorationPolicy,
        prorateFixedComponents: rules.prorateFixedComponents,
        prorateDeductions: rules.prorateDeductions,
        prorateEmployerContributions: rules.prorateEmployerContributions,
        negativeNetPayPolicy: rules.negativeNetPayPolicy,
        pfEnabled: rules.statutoryConfig.pfEnabled,
        esiEnabled: rules.statutoryConfig.esiEnabled,
        ptEnabled: rules.statutoryConfig.ptEnabled,
        tdsEnabled: rules.statutoryConfig.tdsEnabled,
        componentExecutionOrderText: (rules.componentExecutionOrder || []).join(", "),
      });
      initializedRulesKey.current = key;
    }
  }, [rules, rulesForm]);

  const saveSettingsMutation = useMutation({
    mutationFn: (values: PayrollSettingsFormValues) =>
      updatePayrollSettings(buildUpdatePayrollSettingsPayload(values)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: payrollPeriodKeys.settings(),
      });
      setSettingsError(null);
      setConfirmSave(null);
      toast.success("Payroll general settings saved");
    },
    onError: (err) => {
      setConfirmSave(null);
      const mapped = mapValidationIssuesToFields(err, SETTINGS_FIELD_KEYS);
      if (mapped.hasFieldErrors) {
        for (const [f, msg] of Object.entries(mapped.fieldErrors)) {
          if (msg) {
            settingsForm.setError(f as keyof PayrollSettingsFormValues, {
              type: "server",
              message: msg,
            });
          }
        }
      }
      setSettingsError(
        getErrorMessage(err, "Unable to update payroll settings."),
      );
    },
  });

  const saveRulesMutation = useMutation({
    mutationFn: (values: CalculationRulesFormValues) =>
      updatePayrollCalculationRules(buildUpdateCalculationRulesPayload(values)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: payrollPeriodKeys.calculationRules(),
      });
      setRulesError(null);
      setConfirmSave(null);
      toast.success("Payroll calculation rules saved");
    },
    onError: (err) => {
      setConfirmSave(null);
      const mapped = mapValidationIssuesToFields(err, RULE_FIELD_KEYS);
      if (mapped.hasFieldErrors) {
        for (const [f, msg] of Object.entries(mapped.fieldErrors)) {
          if (msg) {
            rulesForm.setError(f as keyof CalculationRulesFormValues, {
              type: "server",
              message: msg,
            });
          }
        }
      }
      setRulesError(
        getErrorMessage(err, "Unable to update calculation rules."),
      );
    },
  });

  if (!canViewSettings) {
    return (
      <Card className="p-8 border-border text-center text-xs text-muted-foreground">
        Viewing payroll settings requires &ldquo;payroll.settings.view&rdquo; permission.
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-foreground flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-primary" />
            Payroll Settings &amp; Calculation Rules
          </h2>
          <p className="text-xs text-muted-foreground">
            Manage company-wide payroll cycles, proration and rounding policies, and statutory visibility flags.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            void refetchSettings();
            void refetchRules();
          }}
          disabled={fetchingSettings || fetchingRules}
          className="gap-1.5 h-8 text-xs self-start sm:self-auto"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${
              fetchingSettings || fetchingRules ? "animate-spin" : ""
            }`}
          />
          Refresh
        </Button>
      </div>

      {!canEditSettings && (
        <div className="rounded-lg border border-border bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Read-only mode: editing settings requires &ldquo;payroll.settings.edit&rdquo; permission.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* SECTION 1: GENERAL PAYROLL SETTINGS */}
        <Card className="border-border">
          <CardHeader className="pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-primary" />
                General Payroll Settings
              </CardTitle>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Currency, cycle dates, working-day policy, and global run switch.
              </p>
            </div>
            {settings && (
              <Badge variant="outline" className="text-[10px]">
                v{settings.version}
              </Badge>
            )}
          </CardHeader>

          <CardContent className="pt-4">
            {loadingSettings ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin inline mr-2" />
                Loading payroll settings...
              </div>
            ) : isSettingsErr ? (
              <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive flex items-center justify-between gap-2">
                <span>
                  {getErrorMessage(
                    settingsErrObj,
                    "Unable to load payroll settings.",
                  )}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void refetchSettings()}
                >
                  Retry
                </Button>
              </div>
            ) : (
              <form
                onSubmit={settingsForm.handleSubmit((values) => {
                  setSettingsError(null);
                  setConfirmSave({ kind: "settings", values });
                })}
                noValidate
                className="space-y-4"
              >
                {settingsError && (
                  <div
                    role="alert"
                    className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-start gap-2 text-xs text-destructive"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{settingsError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
                  <Select
                    label="Currency"
                    disabled={!canEditSettings || saveSettingsMutation.isPending}
                    error={settingsForm.formState.errors.currency?.message}
                    options={SUPPORTED_PAYROLL_CURRENCIES.map((c) => ({
                      value: c,
                      label: c,
                    }))}
                    {...settingsForm.register("currency")}
                  />

                  <Select
                    label="Payroll Frequency"
                    disabled={!canEditSettings || saveSettingsMutation.isPending}
                    error={
                      settingsForm.formState.errors.payrollFrequency?.message
                    }
                    options={PAYROLL_FREQUENCIES.map((f) => ({
                      value: f,
                      label: f,
                    }))}
                    {...settingsForm.register("payrollFrequency")}
                  />

                  <Input
                    label="Cutoff Day (1-28)"
                    type="number"
                    min={1}
                    max={28}
                    disabled={!canEditSettings || saveSettingsMutation.isPending}
                    error={settingsForm.formState.errors.cutoffDay?.message}
                    {...settingsForm.register("cutoffDay", {
                      valueAsNumber: true,
                    })}
                  />

                  <Input
                    label="Payment Day (1-31)"
                    type="number"
                    min={1}
                    max={31}
                    disabled={!canEditSettings || saveSettingsMutation.isPending}
                    error={settingsForm.formState.errors.paymentDay?.message}
                    {...settingsForm.register("paymentDay", {
                      valueAsNumber: true,
                    })}
                  />

                  <Select
                    label="Financial Year Start"
                    disabled={!canEditSettings || saveSettingsMutation.isPending}
                    error={
                      settingsForm.formState.errors.financialYearStartMonth
                        ?.message
                    }
                    options={MONTH_OPTIONS}
                    {...settingsForm.register("financialYearStartMonth", {
                      valueAsNumber: true,
                    })}
                  />

                  <Select
                    label="Working Days Policy"
                    disabled={!canEditSettings || saveSettingsMutation.isPending}
                    error={
                      settingsForm.formState.errors.workingDaysPolicy?.message
                    }
                    options={WORKING_DAYS_POLICIES.map((p) => ({
                      value: p,
                      label: WORKING_DAYS_LABELS[p] ?? p,
                    }))}
                    {...settingsForm.register("workingDaysPolicy", {
                      onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
                        if (e.target.value !== "FIXED_WORKING_DAYS") {
                          settingsForm.setValue(
                            "fixedWorkingDaysPerMonth",
                            null,
                            { shouldValidate: true },
                          );
                        }
                      },
                    })}
                  />
                </div>

                {watchedWorkingPolicy === "FIXED_WORKING_DAYS" && (
                  <Input
                    label="Fixed Working Days per Month (1-31)"
                    type="number"
                    min={1}
                    max={31}
                    disabled={!canEditSettings || saveSettingsMutation.isPending}
                    error={
                      settingsForm.formState.errors.fixedWorkingDaysPerMonth
                        ?.message
                    }
                    {...settingsForm.register("fixedWorkingDaysPerMonth")}
                  />
                )}

                <label className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/20 p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEditSettings || saveSettingsMutation.isPending}
                    className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
                    {...settingsForm.register("isPayrollProcessingEnabled")}
                  />
                  <span className="text-xs">
                    <span className="font-semibold text-foreground block">
                      Enable Batch Payroll Processing
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      When disabled, batch and single-employee payroll runs are paused across the organization.
                    </span>
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 text-[11px] text-muted-foreground">
                  <span>
                    {settings?.updatedAt
                      ? `Last updated: ${new Date(settings.updatedAt).toLocaleString()}`
                      : ""}
                  </span>
                  {canEditSettings && (
                    <Button
                      type="submit"
                      size="sm"
                      disabled={saveSettingsMutation.isPending}
                      className="gap-1.5"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save General Settings
                    </Button>
                  )}
                </div>
              </form>
            )}
          </CardContent>
        </Card>

        {/* SECTION 2: CALCULATION RULES & STATUTORY FLAGS */}
        <Card className="border-border">
          <CardHeader className="pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-primary" />
                Calculation Rules &amp; Statutory Flags
              </CardTitle>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Salary proration, rounding precision, and statutory configuration switches.
              </p>
            </div>
            {rules && (
              <Badge variant="outline" className="text-[10px]">
                v{rules.version}
              </Badge>
            )}
          </CardHeader>

          <CardContent className="pt-4">
            {loadingRules ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin inline mr-2" />
                Loading calculation rules...
              </div>
            ) : isRulesErr ? (
              <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive flex items-center justify-between gap-2">
                <span>
                  {getErrorMessage(
                    rulesErrObj,
                    "Unable to load calculation rules.",
                  )}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void refetchRules()}
                >
                  Retry
                </Button>
              </div>
            ) : (
              <form
                onSubmit={rulesForm.handleSubmit((values) => {
                  setRulesError(null);
                  setConfirmSave({ kind: "rules", values });
                })}
                noValidate
                className="space-y-4"
              >
                {rulesError && (
                  <div
                    role="alert"
                    className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-start gap-2 text-xs text-destructive"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{rulesError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
                  <Select
                    label="Proration Policy"
                    disabled={!canEditSettings || saveRulesMutation.isPending}
                    error={rulesForm.formState.errors.prorationPolicy?.message}
                    options={PAYROLL_PRORATION_POLICIES.map((p) => ({
                      value: p,
                      label: PRORATION_LABELS[p] ?? p,
                    }))}
                    {...rulesForm.register("prorationPolicy")}
                  />

                  <Select
                    label="Rounding Mode"
                    disabled={!canEditSettings || saveRulesMutation.isPending}
                    error={rulesForm.formState.errors.roundingMode?.message}
                    options={PAYROLL_ROUNDING_MODES.map((m) => ({
                      value: m,
                      label: ROUNDING_LABELS[m] ?? m,
                    }))}
                    {...rulesForm.register("roundingMode")}
                  />

                  <Input
                    label="Rounding Precision (0-4 decimals)"
                    type="number"
                    min={0}
                    max={4}
                    disabled={!canEditSettings || saveRulesMutation.isPending}
                    error={
                      rulesForm.formState.errors.roundingPrecision?.message
                    }
                    {...rulesForm.register("roundingPrecision", {
                      valueAsNumber: true,
                    })}
                  />

                  <Select
                    label="Negative Net Pay Policy"
                    disabled={!canEditSettings || saveRulesMutation.isPending}
                    error={
                      rulesForm.formState.errors.negativeNetPayPolicy?.message
                    }
                    options={NEGATIVE_NET_PAY_POLICIES.map((p) => ({
                      value: p,
                      label:
                        p === "REJECT"
                          ? "Reject Calculation (Strict)"
                          : "Clamp Net Pay to 0",
                    }))}
                    {...rulesForm.register("negativeNetPayPolicy")}
                  />
                </div>

                {watchedProrationPolicy === "WORKING_DAYS" &&
                  watchedWorkingPolicy !== "FIXED_WORKING_DAYS" && (
                    <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-300 flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>
                        Working-days proration requires General Payroll Settings to configure Fixed Working Days per Month (1-31) first.
                      </span>
                    </div>
                  )}

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-foreground">
                    Proration Scope
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <label className="flex items-center gap-2 rounded border border-border px-2.5 py-2 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canEditSettings || saveRulesMutation.isPending}
                        {...rulesForm.register("prorateFixedComponents")}
                      />
                      <span>Fixed Earnings</span>
                    </label>
                    <label className="flex items-center gap-2 rounded border border-border px-2.5 py-2 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canEditSettings || saveRulesMutation.isPending}
                        {...rulesForm.register("prorateDeductions")}
                      />
                      <span>Deductions</span>
                    </label>
                    <label className="flex items-center gap-2 rounded border border-border px-2.5 py-2 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canEditSettings || saveRulesMutation.isPending}
                        {...rulesForm.register("prorateEmployerContributions")}
                      />
                      <span>Employer Contrib.</span>
                    </label>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-foreground">
                    Statutory Configuration Flags
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <label className="flex items-center gap-2 rounded border border-border px-2.5 py-2 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canEditSettings || saveRulesMutation.isPending}
                        {...rulesForm.register("pfEnabled")}
                      />
                      <span>PF Enabled</span>
                    </label>
                    <label className="flex items-center gap-2 rounded border border-border px-2.5 py-2 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canEditSettings || saveRulesMutation.isPending}
                        {...rulesForm.register("esiEnabled")}
                      />
                      <span>ESI Enabled</span>
                    </label>
                    <label className="flex items-center gap-2 rounded border border-border px-2.5 py-2 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canEditSettings || saveRulesMutation.isPending}
                        {...rulesForm.register("ptEnabled")}
                      />
                      <span>PT Enabled</span>
                    </label>
                    <label className="flex items-center gap-2 rounded border border-border px-2.5 py-2 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canEditSettings || saveRulesMutation.isPending}
                        {...rulesForm.register("tdsEnabled")}
                      />
                      <span>TDS Enabled</span>
                    </label>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Note: These flags store statutory applicability configuration metadata; deduction formulas come strictly from configured Salary Components and Salary Structures rather than an automatic statutory slab engine.
                  </p>
                </div>

                <Input
                  label="Preferred Component Execution Order"
                  optional
                  placeholder="e.g. BASIC, HRA, PF_EE"
                  disabled={!canEditSettings || saveRulesMutation.isPending}
                  error={
                    rulesForm.formState.errors.componentExecutionOrderText
                      ?.message
                  }
                  {...rulesForm.register("componentExecutionOrderText")}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 text-[11px] text-muted-foreground">
                  <span>
                    {rules?.updatedAt
                      ? `Last updated: ${new Date(rules.updatedAt).toLocaleString()}`
                      : ""}
                  </span>
                  {canEditSettings && (
                    <Button
                      type="submit"
                      size="sm"
                      disabled={saveRulesMutation.isPending}
                      className="gap-1.5"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save Calculation Rules
                    </Button>
                  )}
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      <PayrollRulePreviewSimulator canViewSettings={canViewSettings} />

      {/* Confirmation Modal */}
      <Modal
        isOpen={Boolean(confirmSave)}
        onClose={() => setConfirmSave(null)}
        title={
          confirmSave?.kind === "settings"
            ? "Confirm Payroll Settings Update"
            : "Confirm Calculation Rules Update"
        }
        description="Updated rules affect future payroll calculations and previews. Existing APPROVED/FINALIZED snapshots remain unchanged."
        disableClose={
          saveSettingsMutation.isPending || saveRulesMutation.isPending
        }
        className="max-w-md p-0 shadow-lg"
        headerClassName="px-6 py-4"
        bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
      >
        <div className="px-6 py-5 text-xs text-muted-foreground space-y-2">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
            <span>
              {confirmSave?.kind === "settings"
                ? `Apply settings (${confirmSave.values.currency}, ${WORKING_DAYS_LABELS[confirmSave.values.workingDaysPolicy] ?? confirmSave.values.workingDaysPolicy}, processing ${confirmSave.values.isPayrollProcessingEnabled ? "enabled" : "paused"}).`
                : `Apply calculation rules (${confirmSave?.values.prorationPolicy}, ${confirmSave?.values.roundingMode}, precision ${confirmSave?.values.roundingPrecision}).`}
            </span>
          </div>
        </div>
        <div className="shrink-0 flex justify-end gap-2 px-6 py-3.5 border-t border-border bg-muted/20">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={
              saveSettingsMutation.isPending || saveRulesMutation.isPending
            }
            onClick={() => setConfirmSave(null)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={
              saveSettingsMutation.isPending || saveRulesMutation.isPending
            }
            onClick={() => {
              if (!confirmSave) return;
              if (confirmSave.kind === "settings") {
                saveSettingsMutation.mutate(confirmSave.values);
              } else {
                saveRulesMutation.mutate(confirmSave.values);
              }
            }}
            className="gap-1.5"
          >
            {(saveSettingsMutation.isPending || saveRulesMutation.isPending) && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            )}
            Confirm &amp; Save
          </Button>
        </div>
      </Modal>
    </div>
  );
}
