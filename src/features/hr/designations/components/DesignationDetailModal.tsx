"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Calendar, Pencil, RefreshCw } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/error/apiError";
import {
  designationKeys,
  getDesignationById,
} from "@/features/hr/designations/designationsService";
import { ORG_LIST_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import type { Designation } from "@/features/hr/designations/types";

export interface DesignationDetailModalProps {
  designationId: string | null;
  onClose: () => void;
  canEdit: boolean;
  onEdit: (designation: Designation) => void;
}

function formatDateTime(value?: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function DesignationDetailModal({
  designationId,
  onClose,
  canEdit,
  onEdit,
}: DesignationDetailModalProps) {
  const isOpen = Boolean(designationId);

  const {
    data: designation,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: designationKeys.detail(designationId || ""),
    queryFn: ({ signal }) => getDesignationById(designationId!, { signal }),
    enabled: Boolean(designationId),
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={designation ? designation.name : "Designation Details"}
      description="Organization designation record details and status."
      className="max-w-lg p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <div className="flex-1 overflow-y-auto px-6 py-5">
        {isLoading ? (
          <div className="space-y-4 animate-pulse">
            <div className="h-5 w-32 rounded bg-muted" />
            <div className="h-16 w-full rounded bg-muted" />
            <div className="grid grid-cols-2 gap-4">
              <div className="h-10 rounded bg-muted" />
              <div className="h-10 rounded bg-muted" />
            </div>
          </div>
        ) : isError ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 space-y-3">
            <div className="flex items-start gap-2.5 text-sm text-destructive">
              <AlertCircle
                className="h-4 w-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="font-medium">Unable to load designation details</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {getErrorMessage(error, "Please try again.")}
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => refetch()}
              disabled={isFetching}
              className="gap-1.5"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Retry
            </Button>
          </div>
        ) : designation ? (
          <div className="space-y-5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="text-xs text-muted-foreground block">
                  Designation Title
                </span>
                <p className="text-base font-semibold text-foreground mt-0.5">
                  {designation.name}
                </p>
              </div>
              <Badge variant={designation.isActive ? "success" : "secondary"}>
                {designation.isActive ? "Active" : "Inactive"}
              </Badge>
            </div>

            <div>
              <span className="text-xs text-muted-foreground block">
                Description
              </span>
              <p className="mt-1 text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                {designation.description?.trim()
                  ? designation.description
                  : "No description provided."}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-border/70 text-xs">
              <div className="flex items-start gap-2">
                <Calendar
                  className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <span className="text-muted-foreground block">Created</span>
                  <span className="font-medium text-foreground">
                    {formatDateTime(designation.createdAt)}
                  </span>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Calendar
                  className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <span className="text-muted-foreground block">
                    Last Updated
                  </span>
                  <span className="font-medium text-foreground">
                    {formatDateTime(designation.updatedAt)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <div className="shrink-0 flex items-center justify-end gap-3 border-t border-border bg-muted/20 px-6 py-4">
        <Button type="button" variant="outline" onClick={onClose}>
          Close
        </Button>
        {canEdit && designation && (
          <Button
            type="button"
            className="gap-1.5"
            onClick={() => {
              onClose();
              onEdit(designation);
            }}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit Designation
          </Button>
        )}
      </div>
    </Modal>
  );
}
