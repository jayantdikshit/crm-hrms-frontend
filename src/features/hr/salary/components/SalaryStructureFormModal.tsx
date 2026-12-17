"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  Calculator,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  useAllSalaryComponentsLookupQuery,
  useSalaryStructureDetailQuery,
} from "@/features/hr/salary/hooks/useSalaryQueries";
import {
  calculateSalaryPreview,
  createSalaryStructure,
  invalidateSalaryStructureQueries,
  updateSalaryStructure,
} from "@/features/hr/salary/salaryService";
import type {
  SalaryBreakupLineItem,
  SalaryComponentItem,
  SalaryStructureBreakupResult,
  StructureComponentCalculationType,
} from "@/features/hr/salary/types";
import {
  buildCalculateSalaryPreviewPayload,
  buildCreateSalaryStructurePayload,
  buildUpdateSalaryStructurePayload,
  getSalaryStructureFormDefaults,
  SALARY_STRUCTURE_BASES,
  SALARY_STRUCTURE_FREQUENCIES,
  SalaryStructureFormSchema,
  STRUCTURE_COMPONENT_CALCULATION_TYPES,
  STRUCTURE_COMPONENT_PERCENTAGE_BASES,
  validateStructureComponentMasterRules,
  type SalaryStructureFormValues,
} from "@/schemas/salary.schema";
import {
  ApiError,
  getErrorMessage,
  getErrorStatus,
  mapValidationIssuesToFields,
} from "@/lib/error/apiError";
import {
  formatComponentTypeLabel,
  formatPercentageBasisLabel,
  formatSalaryAmount,
} from "@/features/hr/salary/utils/salaryFormatters";

export interface SalaryStructureFormModalProps {
  isOpen: boolean;
  editingStructureId: string | null;
  canPreview: boolean;
  onClose: () => void;
}

const STRUCTURE_FIELD_KEYS = [
  "name",
  "code",
  "description",
  "salaryBasis",
  "salaryFrequency",
  "salaryAmount",
  "components",
] as const;

function BreakupGroupTable({
  title,
  items,
  emptyLabel,
}: {
  title: string;
  items: SalaryBreakupLineItem[];
  emptyLabel: string;
}) {
  return (
    <div className="space-y-1">
      <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h4>
      {items.length === 0 ? (
        <p className="text-[11px] text-muted-foreground italic">{emptyLabel}</p>
      ) : (
        <div className="rounded border border-border bg-background overflow-hidden">
          <table className="w-full text-[11px]">
            <thead className="bg-muted/40 border-b border-border text-muted-foreground">
              <tr>
                <th className="py-1.5 px-2.5 text-left">Component</th>
                <th className="py-1.5 px-2.5 text-left">Method</th>
                <th className="py-1.5 px-2.5 text-right">Monthly</th>
                <th className="py-1.5 px-2.5 text-right">Annual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {items.map((item) => (
                <tr key={item.componentId}>
                  <td className="py-1.5 px-2.5 font-medium">
                    {item.name}{" "}
                    <span className="font-mono text-[10px] text-muted-foreground">
                      ({item.code})
                    </span>
                  </td>
                  <td className="py-1.5 px-2.5 text-muted-foreground">
                    {item.calculationType}
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-mono">
                    {formatSalaryAmount(item.monthlyAmount)}
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-mono">
                    {formatSalaryAmount(item.annualAmount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function SalaryStructureFormModal({
  isOpen,
  editingStructureId,
  canPreview,
  onClose,
}: SalaryStructureFormModalProps) {
  const queryClient = useQueryClient();
  const submitLockRef = React.useRef(false);
  const initializedKeyRef = React.useRef<string | null>(null);
  const isEditMode = Boolean(editingStructureId);

  const [formError, setFormError] = React.useState<string | null>(null);

  // Backend preview state + request dedupe/cancellation tracking
  const [previewResult, setPreviewResult] =
    React.useState<SalaryStructureBreakupResult | null>(null);
  const [previewResultKey, setPreviewResultKey] = React.useState<string>("");
  const [previewError, setPreviewError] = React.useState<string | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = React.useState(false);

  const previewSeqRef = React.useRef(0);
  const previewAbortRef = React.useRef<AbortController | null>(null);
  const inFlightPreviewKeyRef = React.useRef<string>("");

  const {
    data: componentsRes,
    isLoading: loadingComponents,
    isError: componentsError,
    refetch: refetchComponents,
  } = useAllSalaryComponentsLookupQuery(isOpen);

  const {
    data: editingDetail,
    isLoading: loadingDetail,
    isError: detailError,
    error: detailErrObj,
    refetch: refetchDetail,
  } = useSalaryStructureDetailQuery(
    editingStructureId ?? "",
    isOpen && isEditMode,
  );

  const masterComponents = React.useMemo(
    () => componentsRes?.data ?? [],
    [componentsRes?.data],
  );
  const activeComponents = React.useMemo(
    () => masterComponents.filter((c) => c.isActive),
    [masterComponents],
  );
  const componentMap = React.useMemo(() => {
    const map = new Map<string, SalaryComponentItem>();
    for (const c of masterComponents) {
      map.set(c.id, c);
    }
    return map;
  }, [masterComponents]);

  const effectiveMasterMap = React.useMemo(() => {
    const map = new Map<
      string,
      Pick<SalaryComponentItem, "code" | "name" | "type">
    >();
    for (const [id, comp] of componentMap.entries()) {
      map.set(id, comp);
    }
    if (editingDetail) {
      for (const dc of editingDetail.components) {
        if (!map.has(dc.componentId)) {
          map.set(dc.componentId, {
            code: dc.code,
            name: dc.name,
            type: dc.type,
          });
        }
      }
    }
    return map;
  }, [componentMap, editingDetail]);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(SalaryStructureFormSchema),
    defaultValues: getSalaryStructureFormDefaults(null),
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "components",
    keyName: "fieldKey",
  });

  const watchedBasis = useWatch({ control, name: "salaryBasis" });
  const watchedFreq = useWatch({ control, name: "salaryFrequency" });
  const watchedAmount = useWatch({ control, name: "salaryAmount" });
  const rawWatchedComponents = useWatch({ control, name: "components" });
  const watchedComponents = React.useMemo<SalaryStructureFormValues["components"]>(
    () =>
      (rawWatchedComponents ?? []).map((line) => ({
        componentId: line.componentId,
        calculationType: line.calculationType,
        amount:
          line.amount === "" || line.amount === null || line.amount === undefined
            ? undefined
            : Number(line.amount),
        percentage:
          line.percentage === "" ||
          line.percentage === null ||
          line.percentage === undefined
            ? undefined
            : Number(line.percentage),
        percentageOf: line.percentageOf,
      })),
    [rawWatchedComponents],
  );

  // Initialize or reset form when modal opens or editing detail loads
  React.useEffect(() => {
    if (!isOpen) {
      initializedKeyRef.current = null;
      previewAbortRef.current?.abort();
      inFlightPreviewKeyRef.current = "";
      setPreviewResult(null);
      setPreviewResultKey("");
      setPreviewError(null);
      setIsPreviewLoading(false);
      setFormError(null);
      return;
    }

    if (isEditMode) {
      if (!editingDetail) return;
      const key = `edit:${editingDetail.id}:v${editingDetail.version}`;
      if (initializedKeyRef.current !== key) {
        const defaults = getSalaryStructureFormDefaults(editingDetail);
        reset(defaults, { keepErrors: false });
        setFormError(null);
        setPreviewError(null);
        setPreviewResult(null);
        setPreviewResultKey("");
        initializedKeyRef.current = key;
      }
      return;
    }

    if (initializedKeyRef.current !== "__create__") {
      reset(getSalaryStructureFormDefaults(null), { keepErrors: false });
      setFormError(null);
      setPreviewError(null);
      setPreviewResult(null);
      setPreviewResultKey("");
      initializedKeyRef.current = "__create__";
    }
  }, [isOpen, isEditMode, editingDetail, reset]);

  const structureRuleIssues = React.useMemo(
    () =>
      validateStructureComponentMasterRules(
        watchedComponents,
        effectiveMasterMap,
      ),
    [watchedComponents, effectiveMasterMap],
  );

  // Serialize valid preview payload to avoid unnecessary/duplicate requests
  const validPreviewCandidate = React.useMemo(() => {
    if (structureRuleIssues.length > 0) {
      return null;
    }
    try {
      const payload = buildCalculateSalaryPreviewPayload(
        {
          salaryBasis: watchedBasis ?? "CTC",
          salaryFrequency: watchedFreq ?? "MONTHLY",
          salaryAmount: Number(watchedAmount),
          components: watchedComponents,
        },
        { includeDiagnostics: false },
      );
      return {
        payload,
        key: JSON.stringify(payload),
      };
    } catch {
      return null;
    }
  }, [
    watchedBasis,
    watchedFreq,
    watchedAmount,
    watchedComponents,
    structureRuleIssues,
  ]);

  const executePreviewRequest = React.useCallback(
    async (
      payload: ReturnType<typeof buildCalculateSalaryPreviewPayload>,
      payloadKey: string,
    ) => {
      if (!canPreview) return;
      if (inFlightPreviewKeyRef.current === payloadKey) return;

      previewAbortRef.current?.abort();
      const controller = new AbortController();
      previewAbortRef.current = controller;
      inFlightPreviewKeyRef.current = payloadKey;
      const seq = ++previewSeqRef.current;

      setIsPreviewLoading(true);
      setPreviewError(null);

      try {
        const res = await calculateSalaryPreview(payload, {
          signal: controller.signal,
        });
        if (controller.signal.aborted || seq !== previewSeqRef.current) {
          return;
        }
        setPreviewResult(res);
        setPreviewResultKey(payloadKey);
        setPreviewError(null);
      } catch (err: unknown) {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === "AbortError") ||
          seq !== previewSeqRef.current
        ) {
          return;
        }
        setPreviewError(
          getErrorMessage(
            err,
            "Unable to calculate salary preview for current inputs.",
          ),
        );
      } finally {
        if (seq === previewSeqRef.current) {
          inFlightPreviewKeyRef.current = "";
          setIsPreviewLoading(false);
        }
      }
    },
    [canPreview],
  );

  // Debounced automatic recalculation when valid inputs change
  React.useEffect(() => {
    if (!isOpen || !canPreview || !validPreviewCandidate) {
      return;
    }
    if (
      validPreviewCandidate.key === previewResultKey ||
      validPreviewCandidate.key === inFlightPreviewKeyRef.current
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      void executePreviewRequest(
        validPreviewCandidate.payload,
        validPreviewCandidate.key,
      );
    }, 450);

    return () => window.clearTimeout(timer);
  }, [
    isOpen,
    canPreview,
    validPreviewCandidate,
    previewResultKey,
    executePreviewRequest,
  ]);

  const handleManualPreview = () => {
    if (structureRuleIssues.length > 0) {
      setPreviewError(structureRuleIssues[0].message);
      return;
    }
    if (!validPreviewCandidate) {
      setPreviewError(
        "Complete all component line items and enter a valid salary amount (>= 1) to calculate preview.",
      );
      return;
    }
    void executePreviewRequest(
      validPreviewCandidate.payload,
      validPreviewCandidate.key,
    );
  };

  const inactiveComponentsUsed = React.useMemo(() => {
    return watchedComponents
      .map((line) => componentMap.get(line.componentId))
      .filter((comp): comp is SalaryComponentItem => Boolean(comp && !comp.isActive));
  }, [watchedComponents, componentMap]);

  const handleAddLine = () => {
    const selectedIds = new Set(watchedComponents.map((l) => l.componentId));
    const nextAvailable = activeComponents.find((c) => !selectedIds.has(c.id));
    if (!nextAvailable) {
      toast.warning("All active salary components have already been added.");
      return;
    }
    append({
      componentId: nextAvailable.id,
      calculationType: "FIXED",
      amount: 5000,
    });
  };

  const mutation = useMutation({
    mutationFn: async (values: SalaryStructureFormValues) => {
      if (editingStructureId) {
        const payload = buildUpdateSalaryStructurePayload(values);
        return updateSalaryStructure(editingStructureId, payload);
      }
      const payload = buildCreateSalaryStructurePayload(values);
      return createSalaryStructure(payload);
    },
    onSuccess: async (saved) => {
      await invalidateSalaryStructureQueries(queryClient, saved.id);
      toast.success(
        isEditMode
          ? "Salary structure updated successfully"
          : "Salary structure created successfully",
      );
      onClose();
    },
    onError: (err: unknown) => {
      const status = getErrorStatus(err);
      const mapped = mapValidationIssuesToFields(err, STRUCTURE_FIELD_KEYS);
      if (mapped.hasFieldErrors) {
        for (const [field, msg] of Object.entries(mapped.fieldErrors)) {
          if (msg && field !== "components") {
            setError(field as keyof SalaryStructureFormValues, {
              type: "server",
              message: msg,
            });
          }
        }
        setFormError(
          mapped.fieldErrors.components ||
            mapped.unmappedMessages[0] ||
            null,
        );
        return;
      }

      const rawMessage = getErrorMessage(
        err,
        "Unable to save salary structure.",
      );
      if (status === 409 && /code/i.test(rawMessage)) {
        setError("code", { type: "server", message: rawMessage });
        return;
      }
      if (status === 400 || status === 409) {
        if (err instanceof ApiError) {
          setFormError(rawMessage);
          return;
        }
      }

      toast.error("Failed to save salary structure", {
        description: rawMessage,
      });
    },
  });

  const onSubmit = async (values: SalaryStructureFormValues) => {
    if (submitLockRef.current || mutation.isPending) return;
    const ruleIssues = validateStructureComponentMasterRules(
      values.components,
      effectiveMasterMap,
    );
    if (ruleIssues.length > 0) {
      for (const issue of ruleIssues) {
        if (issue.rowIndex !== undefined && issue.field) {
          setError(`components.${issue.rowIndex}.${issue.field}`, {
            type: "manual",
            message: issue.message,
          });
        }
      }
      setFormError(ruleIssues[0].message);
      return;
    }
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

  const isPreviewStale =
    Boolean(previewResult) &&
    Boolean(validPreviewCandidate) &&
    validPreviewCandidate?.key !== previewResultKey;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        isEditMode
          ? `Edit Salary Structure${editingDetail ? `: ${editingDetail.code}` : ""}`
          : "Create Salary Structure & Preview"
      }
      description="Configure salary components and preview the exact backend breakup before saving."
      disableClose={mutation.isPending}
      className="max-w-5xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      {isEditMode && loadingDetail ? (
        <div className="py-16 text-center text-xs text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin inline mr-2" />
          Loading salary structure configuration...
        </div>
      ) : isEditMode && detailError ? (
        <div className="p-6 space-y-4">
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 flex items-center justify-between gap-3 text-xs text-destructive"
          >
            <span>
              {getErrorMessage(
                detailErrObj,
                "Failed to load salary structure for editing.",
              )}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => refetchDetail()}
            >
              Retry
            </Button>
          </div>
          <div className="flex justify-end">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="flex flex-col flex-1 min-h-0"
        >
          <div className="flex-1 overflow-y-auto px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* LEFT: EDITABLE INPUTS */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-foreground">
                  Editable Structure Inputs
                </span>
                {isEditMode && editingDetail && (
                  <Badge variant="outline" className="text-[11px]">
                    Version v{editingDetail.version}
                  </Badge>
                )}
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-start gap-2 text-xs text-destructive"
                >
                  <AlertCircle
                    className="h-4 w-4 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{formError}</span>
                </div>
              )}

              {inactiveComponentsUsed.length > 0 && (
                <div
                  role="alert"
                  className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Inactive component(s) selected:{" "}
                    <strong>
                      {inactiveComponentsUsed.map((c) => c.code).join(", ")}
                    </strong>
                    . Remove them or reactivate the component before saving.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Structure Name"
                  required
                  placeholder="e.g. Standard Engineering CTC"
                  disabled={mutation.isPending}
                  error={errors.name?.message}
                  {...register("name")}
                />
                <Input
                  label="Structure Code"
                  required
                  placeholder="e.g. ENG_CTC_STD"
                  disabled={mutation.isPending}
                  error={errors.code?.message}
                  {...register("code", {
                    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                      e.target.value = e.target.value.toUpperCase();
                    },
                  })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Select
                  label="Salary Basis"
                  required
                  disabled={mutation.isPending}
                  error={errors.salaryBasis?.message}
                  options={SALARY_STRUCTURE_BASES.map((b) => ({
                    value: b,
                    label: b === "CTC" ? "CTC (Cost to Company)" : "GROSS",
                  }))}
                  {...register("salaryBasis")}
                />
                <Select
                  label="Frequency"
                  required
                  disabled={mutation.isPending}
                  error={errors.salaryFrequency?.message}
                  options={SALARY_STRUCTURE_FREQUENCIES.map((f) => ({
                    value: f,
                    label: f === "MONTHLY" ? "Monthly" : "Annual",
                  }))}
                  {...register("salaryFrequency")}
                />
                <Input
                  label="Salary Amount"
                  type="number"
                  step="0.01"
                  min={1}
                  required
                  disabled={mutation.isPending}
                  error={errors.salaryAmount?.message}
                  {...register("salaryAmount")}
                />
              </div>

              <Textarea
                label="Description"
                optional
                rows={2}
                placeholder="Optional internal description..."
                disabled={mutation.isPending}
                error={errors.description?.message}
                {...register("description")}
              />

              {/* Component Lines */}
              <div className="space-y-2.5 pt-2 border-t border-border">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-foreground">
                      Component Rules ({fields.length})
                    </span>
                    <p className="text-[11px] text-muted-foreground">
                      Include BASIC if any component calculates as a percentage of BASIC.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleAddLine}
                      disabled={
                        mutation.isPending ||
                        loadingComponents ||
                        activeComponents.length === 0
                      }
                      className="h-8 text-xs gap-1"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Component
                    </Button>
                    {canPreview && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={handleManualPreview}
                        disabled={isPreviewLoading || mutation.isPending}
                        className="h-8 text-xs gap-1"
                      >
                        {isPreviewLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Calculator className="h-3.5 w-3.5" />
                        )}
                        Preview Breakup
                      </Button>
                    )}
                  </div>
                </div>

                {componentsError && (
                  <div className="rounded border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center justify-between text-xs text-destructive">
                    <span>Unable to load salary components list.</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => refetchComponents()}
                    >
                      Retry
                    </Button>
                  </div>
                )}

                {errors.components?.root?.message && (
                  <p className="text-xs text-destructive" role="alert">
                    {errors.components.root.message}
                  </p>
                )}
                {typeof errors.components?.message === "string" && (
                  <p className="text-xs text-destructive" role="alert">
                    {errors.components.message}
                  </p>
                )}

                {structureRuleIssues.length > 0 && (
                  <div
                    role="alert"
                    className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{structureRuleIssues[0].message}</span>
                  </div>
                )}

                {fields.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
                    No component rules configured. Click &ldquo;+ Add Component&rdquo; to begin.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {fields.map((field, idx) => {
                      const currentLine = watchedComponents[idx];
                      const calcType = currentLine?.calculationType ?? "FIXED";
                      const lineComp = componentMap.get(
                        currentLine?.componentId ?? "",
                      );
                      const detailComp = editingDetail?.components.find(
                        (dc) => dc.componentId === currentLine?.componentId,
                      );
                      const options: SalaryComponentItem[] = [
                        ...activeComponents,
                      ];
                      if (lineComp && !lineComp.isActive) {
                        options.unshift(lineComp);
                      } else if (
                        !lineComp &&
                        detailComp &&
                        currentLine?.componentId
                      ) {
                        options.unshift({
                          id: detailComp.componentId,
                          name: detailComp.name,
                          code: detailComp.code,
                          type: detailComp.type,
                          isTaxable: false,
                          isStatutory: false,
                          description: null,
                          isActive: false,
                        });
                      }

                      const lineErrors = errors.components?.[idx];
                      const effectiveComp = effectiveMasterMap.get(
                        currentLine?.componentId ?? "",
                      );
                      const isBasicRow =
                        effectiveComp?.code?.trim().toUpperCase() === "BASIC";
                      const allowsBalance =
                        !isBasicRow &&
                        (!effectiveComp || effectiveComp.type === "EARNING");
                      const calcMethodOptions =
                        STRUCTURE_COMPONENT_CALCULATION_TYPES.filter(
                          (ct) =>
                            ct !== "BALANCE" ||
                            allowsBalance ||
                            calcType === "BALANCE",
                        );
                      const percentageBasisOptions =
                        STRUCTURE_COMPONENT_PERCENTAGE_BASES.filter(
                          (b) =>
                            !isBasicRow ||
                            b !== "BASIC" ||
                            currentLine?.percentageOf === "BASIC",
                        );

                      return (
                        <div
                          key={field.fieldKey}
                          className="rounded-lg border border-border bg-muted/20 p-2.5 space-y-2"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
                            <div className="sm:col-span-5">
                              <Select
                                aria-label={`Component row ${idx + 1}`}
                                disabled={mutation.isPending}
                                error={lineErrors?.componentId?.message}
                                options={options.map((c) => ({
                                  value: c.id,
                                  label: `${c.name} (${c.code}) — ${formatComponentTypeLabel(c.type)}${c.isActive ? "" : " [Inactive]"}`,
                                }))}
                                {...register(`components.${idx}.componentId`, {
                                  onChange: (
                                    e: React.ChangeEvent<HTMLSelectElement>,
                                  ) => {
                                    const nextComp = effectiveMasterMap.get(
                                      e.target.value,
                                    );
                                    const nextIsBasic =
                                      nextComp?.code?.trim().toUpperCase() ===
                                      "BASIC";
                                    const nextAllowsBalance =
                                      !nextIsBasic &&
                                      (!nextComp ||
                                        nextComp.type === "EARNING");
                                    if (
                                      calcType === "BALANCE" &&
                                      !nextAllowsBalance
                                    ) {
                                      setValue(
                                        `components.${idx}.calculationType`,
                                        "FIXED",
                                        { shouldValidate: true },
                                      );
                                      setValue(
                                        `components.${idx}.amount`,
                                        currentLine?.amount || 5000,
                                        { shouldValidate: true },
                                      );
                                    } else if (
                                      nextIsBasic &&
                                      calcType === "PERCENTAGE" &&
                                      currentLine?.percentageOf === "BASIC"
                                    ) {
                                      setValue(
                                        `components.${idx}.percentageOf`,
                                        "GROSS_SALARY",
                                        { shouldValidate: true },
                                      );
                                    }
                                  },
                                })}
                              />
                            </div>

                            <div className="sm:col-span-3">
                              <Select
                                aria-label={`Calculation method row ${idx + 1}`}
                                disabled={mutation.isPending}
                                error={lineErrors?.calculationType?.message}
                                options={calcMethodOptions.map((ct) => ({
                                  value: ct,
                                  label: ct,
                                }))}
                                {...register(
                                  `components.${idx}.calculationType`,
                                  {
                                    onChange: (
                                      e: React.ChangeEvent<HTMLSelectElement>,
                                    ) => {
                                      const nextType = e.target
                                        .value as StructureComponentCalculationType;
                                      if (nextType === "FIXED") {
                                        setValue(
                                          `components.${idx}.amount`,
                                          currentLine?.amount || 5000,
                                          { shouldValidate: true },
                                        );
                                        setValue(
                                          `components.${idx}.percentage`,
                                          undefined,
                                        );
                                        setValue(
                                          `components.${idx}.percentageOf`,
                                          "",
                                        );
                                      } else if (nextType === "PERCENTAGE") {
                                        const fallbackBasis = isBasicRow
                                          ? "GROSS_SALARY"
                                          : "BASIC";
                                        const nextBasis =
                                          isBasicRow &&
                                          currentLine?.percentageOf === "BASIC"
                                            ? "GROSS_SALARY"
                                            : currentLine?.percentageOf ||
                                              fallbackBasis;
                                        setValue(
                                          `components.${idx}.percentage`,
                                          currentLine?.percentage || 40,
                                          { shouldValidate: true },
                                        );
                                        setValue(
                                          `components.${idx}.percentageOf`,
                                          nextBasis,
                                          { shouldValidate: true },
                                        );
                                        setValue(
                                          `components.${idx}.amount`,
                                          undefined,
                                        );
                                      } else {
                                        setValue(
                                          `components.${idx}.amount`,
                                          undefined,
                                        );
                                        setValue(
                                          `components.${idx}.percentage`,
                                          undefined,
                                        );
                                        setValue(
                                          `components.${idx}.percentageOf`,
                                          "",
                                        );
                                      }
                                    },
                                  },
                                )}
                              />
                            </div>

                            <div className="sm:col-span-3">
                              {calcType === "FIXED" && (
                                <Input
                                  type="number"
                                  step="0.01"
                                  min={0.01}
                                  placeholder="Amount"
                                  disabled={mutation.isPending}
                                  error={lineErrors?.amount?.message}
                                  {...register(`components.${idx}.amount`)}
                                />
                              )}
                              {calcType === "PERCENTAGE" && (
                                <div className="grid grid-cols-2 gap-1.5">
                                  <Input
                                    type="number"
                                    step="0.01"
                                    min={0.01}
                                    max={100}
                                    placeholder="%"
                                    disabled={mutation.isPending}
                                    error={lineErrors?.percentage?.message}
                                    {...register(
                                      `components.${idx}.percentage`,
                                    )}
                                  />
                                  <Select
                                    aria-label={`Percentage basis row ${idx + 1}`}
                                    disabled={mutation.isPending}
                                    error={lineErrors?.percentageOf?.message}
                                    options={percentageBasisOptions.map((b) => ({
                                      value: b,
                                      label: formatPercentageBasisLabel(b),
                                    }))}
                                    {...register(
                                      `components.${idx}.percentageOf`,
                                    )}
                                  />
                                </div>
                              )}
                              {calcType === "BALANCE" && (
                                <div className="h-9 flex items-center text-[11px] text-muted-foreground px-2 rounded border border-dashed border-border bg-background">
                                  Auto-balanced remainder
                                </div>
                              )}
                            </div>

                            <div className="sm:col-span-1 flex justify-end">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={mutation.isPending}
                                aria-label={`Remove component row ${idx + 1}`}
                                onClick={() => remove(idx)}
                                className="h-9 px-2 text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT: READ-ONLY BACKEND PREVIEW */}
            <div className="lg:col-span-5 rounded-xl border border-border bg-muted/20 p-4 space-y-4 flex flex-col">
              <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-foreground block">
                    Calculated Preview (Read-Only)
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    Computed directly by the backend salary engine.
                  </span>
                </div>
                {isPreviewLoading ? (
                  <Badge variant="info" className="gap-1">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Calculating
                  </Badge>
                ) : isPreviewStale ? (
                  <Badge variant="warning">Pending recalc</Badge>
                ) : previewResult ? (
                  <Badge variant="success">Synced</Badge>
                ) : null}
              </div>

              {!canPreview ? (
                <div className="py-10 text-center text-xs text-muted-foreground">
                  Salary preview requires &ldquo;salary.structures.view&rdquo; permission.
                </div>
              ) : previewError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive flex items-start gap-2"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Backend Preview Validation</p>
                    <p className="mt-0.5">{previewError}</p>
                  </div>
                </div>
              ) : !previewResult ? (
                <div className="py-12 text-center text-xs text-muted-foreground space-y-2">
                  <Calculator className="h-7 w-7 mx-auto text-muted-foreground/60" />
                  <p>
                    Add valid component rules and amount to preview Monthly &amp;
                    Annual salary breakdown.
                  </p>
                </div>
              ) : (
                <div className="space-y-4 overflow-y-auto">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-2.5 rounded-lg border border-border bg-background">
                      <span className="text-[10px] text-muted-foreground block">
                        Gross Salary (Mo / Yr)
                      </span>
                      <strong className="text-sm font-bold block">
                        {formatSalaryAmount(previewResult.grossSalaryMonthly)}
                      </strong>
                      <span className="text-[10px] text-muted-foreground">
                        {formatSalaryAmount(previewResult.grossSalaryAnnual)} / yr
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg border border-border bg-background">
                      <span className="text-[10px] text-muted-foreground block">
                        Total CTC (Mo / Yr)
                      </span>
                      <strong className="text-sm font-bold text-indigo-600 block">
                        {formatSalaryAmount(previewResult.totalCtcMonthly)}
                      </strong>
                      <span className="text-[10px] text-muted-foreground">
                        {formatSalaryAmount(previewResult.totalCtcAnnual)} / yr
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg border border-border bg-background">
                      <span className="text-[10px] text-muted-foreground block">
                        Employee Deductions (Mo)
                      </span>
                      <strong className="text-sm font-bold text-rose-600 block">
                        {formatSalaryAmount(
                          previewResult.totalEmployeeDeductionsMonthly,
                        )}
                      </strong>
                      <span className="text-[10px] text-muted-foreground">
                        {formatSalaryAmount(
                          previewResult.totalEmployeeDeductionsAnnual,
                        )}{" "}
                        / yr
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10">
                      <span className="text-[10px] text-muted-foreground block">
                        Est. Net Salary (Mo / Yr)
                      </span>
                      <strong className="text-sm font-bold text-emerald-600 block">
                        {formatSalaryAmount(
                          previewResult.estimatedNetSalaryMonthly,
                        )}
                      </strong>
                      <span className="text-[10px] text-muted-foreground">
                        {formatSalaryAmount(
                          previewResult.estimatedNetSalaryAnnual,
                        )}{" "}
                        / yr
                      </span>
                    </div>
                  </div>

                  {previewResult.totalEmployerContributionsMonthly > 0 && (
                    <div className="px-3 py-2 rounded border border-border bg-background text-[11px] flex justify-between">
                      <span className="text-muted-foreground">
                        Employer Contributions (Mo / Yr)
                      </span>
                      <span className="font-mono font-medium">
                        {formatSalaryAmount(
                          previewResult.totalEmployerContributionsMonthly,
                        )}{" "}
                        /{" "}
                        {formatSalaryAmount(
                          previewResult.totalEmployerContributionsAnnual,
                        )}
                      </span>
                    </div>
                  )}

                  <BreakupGroupTable
                    title="Earnings"
                    items={previewResult.earnings}
                    emptyLabel="No earning components configured."
                  />
                  <BreakupGroupTable
                    title="Employee Deductions"
                    items={previewResult.employeeDeductions}
                    emptyLabel="No employee deductions configured."
                  />
                  {previewResult.employerContributions.length > 0 && (
                    <BreakupGroupTable
                      title="Employer Contributions"
                      items={previewResult.employerContributions}
                      emptyLabel="No employer contributions configured."
                    />
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 px-6 py-3.5 border-t border-border bg-muted/20">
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
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              {mutation.isPending
                ? isEditMode
                  ? "Updating..."
                  : "Creating..."
                : isEditMode
                  ? "Save Structure Changes"
                  : "Create Structure"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
