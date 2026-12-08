"use client";

import * as React from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSalaryStructureDetailQuery } from "@/features/hr/salary/hooks/useSalaryQueries";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  componentTypeBadgeVariant,
  formatComponentTypeLabel,
  formatSalaryAmount,
  formatStructureCalcRule,
} from "@/features/hr/salary/utils/salaryFormatters";

export interface SalaryStructureDetailModalProps {
  structureId: string | null;
  onClose: () => void;
}

export function SalaryStructureDetailModal({
  structureId,
  onClose,
}: SalaryStructureDetailModalProps) {
  const {
    data: detail,
    isLoading,
    isError,
    error,
    refetch,
  } = useSalaryStructureDetailQuery(structureId ?? "", Boolean(structureId));

  const monthly = detail?.summary?.monthly;
  const annual = detail?.summary?.annual;

  return (
    <Modal
      isOpen={Boolean(structureId)}
      onClose={onClose}
      title={
        detail
          ? `${detail.name} (${detail.code})`
          : "Salary Structure Breakdown"
      }
      description={
        detail
          ? `${detail.salaryBasis} ${formatSalaryAmount(detail.salaryAmount)} (${detail.salaryFrequency}) • Version v${detail.version}`
          : "Read-only backend salary calculation breakup."
      }
      className="max-w-3xl p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div className="px-6 py-5 overflow-y-auto space-y-4 text-xs">
        {isLoading ? (
          <div className="py-12 text-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin inline mr-2" />
            Loading salary structure breakdown...
          </div>
        ) : isError ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 flex items-center justify-between gap-3 text-destructive"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                {getErrorMessage(
                  error,
                  "Unable to load salary structure details.",
                )}
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetch()}
            >
              Retry
            </Button>
          </div>
        ) : detail ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={detail.isActive ? "success" : "secondary"}>
                {detail.isActive ? "Active" : "Inactive"}
              </Badge>
              <Badge variant="outline">Basis: {detail.salaryBasis}</Badge>
              <Badge variant="outline">Frequency: {detail.salaryFrequency}</Badge>
              <Badge variant="outline">v{detail.version}</Badge>
            </div>

            {detail.description && (
              <p className="text-muted-foreground">{detail.description}</p>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="p-3 rounded-lg border border-border bg-muted/20">
                <span className="text-[11px] text-muted-foreground block">
                  Gross (Mo / Yr)
                </span>
                <strong className="text-sm font-bold block mt-0.5">
                  {formatSalaryAmount(monthly?.grossSalary)}
                </strong>
                <span className="text-[11px] text-muted-foreground">
                  {formatSalaryAmount(annual?.grossSalary)} / yr
                </span>
              </div>
              <div className="p-3 rounded-lg border border-border bg-muted/20">
                <span className="text-[11px] text-muted-foreground block">
                  Deductions (Mo)
                </span>
                <strong className="text-sm font-bold text-rose-600 block mt-0.5">
                  {formatSalaryAmount(
                    monthly?.totalEmployeeDeductions ??
                      monthly?.employeeDeductions ??
                      0,
                  )}
                </strong>
                <span className="text-[11px] text-muted-foreground">
                  {formatSalaryAmount(
                    annual?.totalEmployeeDeductions ??
                      annual?.employeeDeductions ??
                      0,
                  )}{" "}
                  / yr
                </span>
              </div>
              <div className="p-3 rounded-lg border border-border bg-muted/20">
                <span className="text-[11px] text-muted-foreground block">
                  Employer Contrib.
                </span>
                <strong className="text-sm font-bold block mt-0.5">
                  {formatSalaryAmount(
                    monthly?.totalEmployerContributions ??
                      monthly?.employerContributions ??
                      0,
                  )}
                </strong>
                <span className="text-[11px] text-muted-foreground">
                  {formatSalaryAmount(
                    annual?.totalEmployerContributions ??
                      annual?.employerContributions ??
                      0,
                  )}{" "}
                  / yr
                </span>
              </div>
              <div className="p-3 rounded-lg border border-border bg-muted/20">
                <span className="text-[11px] text-muted-foreground block">
                  Total CTC (Mo / Yr)
                </span>
                <strong className="text-sm font-bold text-indigo-600 block mt-0.5">
                  {formatSalaryAmount(monthly?.totalCtc)}
                </strong>
                <span className="text-[11px] text-muted-foreground">
                  {formatSalaryAmount(annual?.totalCtc)} / yr
                </span>
              </div>
              <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10">
                <span className="text-[11px] text-muted-foreground block">
                  Est. Net Pay (Mo)
                </span>
                <strong className="text-sm font-bold text-emerald-600 block mt-0.5">
                  {formatSalaryAmount(monthly?.estimatedNetSalary)}
                </strong>
                <span className="text-[11px] text-muted-foreground">
                  {formatSalaryAmount(annual?.estimatedNetSalary)} / yr
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 border-b border-border text-muted-foreground">
                    <tr>
                      <th className="py-2 px-3 text-left">Component</th>
                      <th className="py-2 px-3 text-left">Type</th>
                      <th className="py-2 px-3 text-left">Rule</th>
                      <th className="py-2 px-3 text-right">Monthly</th>
                      <th className="py-2 px-3 text-right">Annual</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {detail.components.map((c) => (
                      <tr key={c.componentId}>
                        <td className="py-2 px-3 font-medium">
                          {c.name}{" "}
                          <span className="font-mono text-[10px] text-muted-foreground">
                            ({c.code})
                          </span>
                        </td>
                        <td className="py-2 px-3">
                          <Badge
                            variant={componentTypeBadgeVariant(c.type)}
                            className="text-[10px]"
                          >
                            {formatComponentTypeLabel(c.type)}
                          </Badge>
                        </td>
                        <td className="py-2 px-3 text-muted-foreground">
                          {formatStructureCalcRule(c)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono">
                          {formatSalaryAmount(c.monthlyAmount)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono">
                          {formatSalaryAmount(c.annualAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : null}
      </div>

      <div className="flex items-center justify-end px-6 py-3.5 border-t border-border bg-muted/20">
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
