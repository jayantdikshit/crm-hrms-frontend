"use client";

import * as React from "react";
import { AlertCircle, Briefcase, Home, Loader2 } from "lucide-react";
import { ZodError } from "zod";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/error/apiError";
import { getLocalTodayIsoDate } from "@/schemas/date.utils";
import {
  buildCreateWorkModeRequestPayload,
  type WorkModeRequestTypeValue,
} from "@/schemas/attendance.schema";
import type { CreateWorkModeRequestInput } from "@/features/hr/attendance/types";

export interface WorkModeRequestFormModalProps {
  isOpen: boolean;
  initialType?: WorkModeRequestTypeValue;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateWorkModeRequestInput) => Promise<void>;
}

export function WorkModeRequestFormModal({
  isOpen,
  initialType = "WFH",
  isSubmitting,
  onClose,
  onSubmit,
}: WorkModeRequestFormModalProps) {
  const todayStr = getLocalTodayIsoDate();
  const submitLockRef = React.useRef(false);

  const [requestType, setRequestType] =
    React.useState<WorkModeRequestTypeValue>(initialType);
  const [startDate, setStartDate] = React.useState(todayStr);
  const [endDate, setEndDate] = React.useState(todayStr);
  const [purpose, setPurpose] = React.useState("");
  const [destination, setDestination] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [attachmentUrl, setAttachmentUrl] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setRequestType(initialType);
      setStartDate(todayStr);
      setEndDate(todayStr);
      setPurpose("");
      setDestination("");
      setReason("");
      setAttachmentUrl("");
      setFormError(null);
      submitLockRef.current = false;
    }
  }, [isOpen, initialType, todayStr]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting) return;
    setFormError(null);

    let payload: CreateWorkModeRequestInput;
    try {
      payload = buildCreateWorkModeRequestPayload({
        requestType,
        startDate,
        endDate,
        reason,
        purpose: requestType === "ON_DUTY" ? purpose : undefined,
        destination: requestType === "ON_DUTY" ? destination : undefined,
        attachmentUrl,
      });
    } catch (err: unknown) {
      if (err instanceof ZodError) {
        setFormError(
          err.issues[0]?.message || "Please check all request fields.",
        );
      } else {
        setFormError(getErrorMessage(err));
      }
      return;
    }

    submitLockRef.current = true;
    try {
      await onSubmit(payload);
    } catch (err: unknown) {
      setFormError(getErrorMessage(err));
    } finally {
      submitLockRef.current = false;
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !isSubmitting && onClose()}
      title="Submit WFH / On Duty Request"
      description="Request approval before punching attendance as Work From Home or On Duty."
      className="max-w-lg p-0 shadow-lg"
      headerClassName="px-6 py-4"
      bodyClassName="p-0 flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <form onSubmit={handleSubmit} className="flex flex-1 min-h-0 flex-col">
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-md bg-destructive/10 border border-destructive/20 p-3 flex items-start gap-2 text-xs text-destructive"
            >
              <AlertCircle
                className="h-4 w-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{formError}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground block">
              Request Type
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setRequestType("WFH");
                  setFormError(null);
                }}
                className={`flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
                  requestType === "WFH"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-input bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                <Home className="h-3.5 w-3.5" aria-hidden="true" />
                Work From Home (WFH)
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setRequestType("ON_DUTY");
                  setFormError(null);
                }}
                className={`flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
                  requestType === "ON_DUTY"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-input bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                On Duty (Client / Field)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Start Date *"
              type="date"
              value={startDate}
              disabled={isSubmitting}
              onChange={(e) => {
                const val = e.target.value;
                setStartDate(val);
                if (!endDate || endDate < val) {
                  setEndDate(val);
                }
              }}
              className="h-9 text-xs"
            />
            <Input
              label="End Date *"
              type="date"
              min={startDate}
              value={endDate}
              disabled={isSubmitting}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          {requestType === "ON_DUTY" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-md border border-border bg-muted/20 p-3">
              <Input
                label="Purpose *"
                placeholder="e.g. Client deployment"
                value={purpose}
                disabled={isSubmitting}
                maxLength={200}
                onChange={(e) => setPurpose(e.target.value)}
                className="h-9 text-xs"
              />
              <Input
                label="Destination / Site *"
                placeholder="e.g. Acme HQ, Mumbai"
                value={destination}
                disabled={isSubmitting}
                maxLength={200}
                onChange={(e) => setDestination(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          )}

          <Textarea
            label="Reason * (Min 5 chars)"
            placeholder={
              requestType === "ON_DUTY"
                ? "Describe the off-site visit or field assignment..."
                : "Describe why you are requesting Work From Home..."
            }
            value={reason}
            disabled={isSubmitting}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            className="min-h-[85px] text-xs"
          />

          <Input
            label="Supporting Document URL (Optional)"
            type="url"
            placeholder="https://storage.company.com/docs/approval.pdf"
            value={attachmentUrl}
            disabled={isSubmitting}
            maxLength={500}
            onChange={(e) => setAttachmentUrl(e.target.value)}
            className="h-9 text-xs"
          />
        </div>

        <div className="flex justify-end gap-2 px-6 py-4 border-t border-border bg-muted/20">
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting} className="gap-1.5">
            {isSubmitting && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            )}
            {isSubmitting ? "Submitting..." : "Submit Request"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
