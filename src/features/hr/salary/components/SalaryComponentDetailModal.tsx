"use client";

import * as React from "react";
import { AlertCircle, Layers, Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSalaryComponentDetailQuery } from "@/features/hr/salary/hooks/useSalaryQueries";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  componentTypeBadgeVariant,
  formatComponentTypeLabel,
  formatSalaryAmount,
} from "@/features/hr/salary/utils/salaryFormatters";

export interface SalaryComponentDetailModalProps {
  componentId: string | null;
  onClose: () => void;
}

export function SalaryComponentDetailModal({
  componentId,
  onClose,
}: SalaryComponentDetailModalProps) {
  const isOpen = Boolean(componentId);
  const { data, isLoading, isError, error, refetch } =
    useSalaryComponentDetailQuery(componentId ?? "", isOpen);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={data ? `${data.name} (${data.code})` : "Salary Component Details"}
      description="Authoritative salary component master definition."
      className="max-w-lg p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4 text-xs">
        {isLoading ? (
          <div className="py-10 text-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin inline mr-2" />
            Loading salary component details...
          </div>
        ) : isError ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 flex items-center justify-between gap-3 text-destructive"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                {getErrorMessage(error, "Unable to load salary component details.")}
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void refetch()}
            >
              Retry
            </Button>
          </div>
        ) : data ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={componentTypeBadgeVariant(data.type)}>
                {formatComponentTypeLabel(data.type)}
              </Badge>
              <Badge variant={data.isActive ? "success" : "secondary"}>
                {data.isActive ? "Active" : "Inactive"}
              </Badge>
              <Badge variant="outline" className="font-mono text-[10px]">
                {data.code}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/20 p-3.5">
              <div>
                <span className="text-muted-foreground block">
                  Calculation Method
                </span>
                <strong className="text-foreground">
                  {data.calculationType ?? "Configured per structure"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">
                  Percentage Basis
                </span>
                <strong className="text-foreground">
                  {data.percentageOf ?? "—"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Default Value</span>
                <strong className="font-mono text-foreground">
                  {data.defaultValue !== null && data.defaultValue !== undefined
                    ? formatSalaryAmount(data.defaultValue)
                    : "—"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Compliance</span>
                <strong className="text-foreground">
                  {data.isTaxable ? "Taxable" : "Tax-Exempt"} &bull;{" "}
                  {data.isStatutory ? "Statutory" : "Non-Statutory"}
                </strong>
              </div>
            </div>

            {data.description && (
              <div className="rounded-lg border border-border p-3 space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5" />
                  Description
                </span>
                <p className="text-foreground leading-relaxed">
                  {data.description}
                </p>
              </div>
            )}

            <div className="text-[11px] text-muted-foreground flex flex-wrap justify-between gap-2 pt-2 border-t border-border/60">
              <span>
                Created:{" "}
                {data.createdAt
                  ? new Date(data.createdAt).toLocaleString()
                  : "—"}
              </span>
              <span>
                Updated:{" "}
                {data.updatedAt
                  ? new Date(data.updatedAt).toLocaleString()
                  : "—"}
              </span>
            </div>
          </>
        ) : null}
      </div>

      <div className="shrink-0 flex justify-end px-6 py-3.5 border-t border-border bg-muted/20">
        <Button type="button" size="sm" variant="outline" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
