"use client";

import * as React from "react";
import { UserCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ShiftItem, WorkMode } from "@/features/hr/attendance/types";
import { AsyncEmployeeSelect } from "@/features/hr/shared/components/AsyncEmployeeSelect";

export interface ManualAttendanceFormState {
  employeeId: string;
  attendanceDate: string;
  checkInTime: string;
  checkOutTime: string;
  shiftId: string;
  workMode: WorkMode;
  notes: string;
}

export interface HrManualAttendanceCardProps {
  canManageManualAttendance: boolean;
  canViewEmployees?: boolean;
  canLookupEmployees?: boolean;
  form: ManualAttendanceFormState;
  shifts: ShiftItem[];
  isSubmitting: boolean;
  serverError?: string | null;
  onClearServerError?: () => void;
  onChange: (next: ManualAttendanceFormState) => void;
  onSubmit: () => void;
}

export function HrManualAttendanceCard({
  canManageManualAttendance,
  canViewEmployees = true,
  canLookupEmployees = canViewEmployees,
  form,
  shifts,
  isSubmitting,
  serverError = null,
  onClearServerError,
  onChange,
  onSubmit,
}: HrManualAttendanceCardProps) {
  const [validationError, setValidationError] = React.useState<string | null>(
    null,
  );

  if (!canManageManualAttendance) {
    return null;
  }

  const activeShifts = shifts.filter((s) => s.isActive);
  const selectedShift = form.shiftId
    ? activeShifts.find((s) => s.id === form.shiftId) ?? null
    : null;
  const hasOvernightOption = activeShifts.some((s) => s.isOvernight);
  const allowOvernightCheckout = selectedShift
    ? selectedShift.isOvernight
    : hasOvernightOption;

  const clearErrors = () => {
    setValidationError(null);
    onClearServerError?.();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!form.employeeId) {
      setValidationError("Select an employee before recording attendance.");
      return;
    }
    if (!form.attendanceDate || !form.checkInTime) {
      setValidationError("Attendance date and check-in time are required.");
      return;
    }
    if (
      form.checkOutTime &&
      !allowOvernightCheckout &&
      form.checkOutTime <= form.checkInTime
    ) {
      setValidationError(
        "Check-out time must be later than check-in time for day shifts.",
      );
      return;
    }
    if (form.notes.trim().length > 200) {
      setValidationError("HR Audit Notes cannot exceed 200 characters.");
      return;
    }
    clearErrors();
    onSubmit();
  };

  const activeError = validationError || serverError;

  return (
    <Card className="max-w-2xl border-border bg-card shadow-xs">
      <CardHeader className="pb-3 border-b border-border/60">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <UserCheck className="h-4 w-4 text-primary" aria-hidden="true" />
          Record Manual / Backdated Attendance
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Log attendance on behalf of an employee for biometric outages, field
          duty, or approved backdated entries.
        </p>
      </CardHeader>
      <CardContent className="pt-4">
        <form onSubmit={handleSubmit} className="space-y-4">
          {activeError && (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
            >
              {activeError}
            </div>
          )}

          <div>
            <AsyncEmployeeSelect
              label="Employee"
              required
              allowClear={false}
              purpose="attendance"
              canResolveById={canViewEmployees}
              value={form.employeeId}
              onChange={(id) => {
                clearErrors();
                onChange({ ...form, employeeId: id });
              }}
              enabled={canManageManualAttendance && canLookupEmployees}
              placeholder="Select Employee..."
              searchPlaceholder="Search employee by name or code..."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Attendance Date"
              type="date"
              required
              disabled={isSubmitting}
              value={form.attendanceDate}
              onChange={(e) => {
                clearErrors();
                onChange({
                  ...form,
                  attendanceDate: e.target.value,
                });
              }}
            />
            <Input
              label="Check In"
              type="time"
              required
              disabled={isSubmitting}
              value={form.checkInTime}
              onChange={(e) => {
                clearErrors();
                onChange({
                  ...form,
                  checkInTime: e.target.value,
                });
              }}
            />
            <Input
              label="Check Out"
              type="time"
              optional
              disabled={isSubmitting}
              value={form.checkOutTime}
              onChange={(e) => {
                clearErrors();
                onChange({
                  ...form,
                  checkOutTime: e.target.value,
                });
              }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Shift Override"
              optional
              disabled={isSubmitting}
              value={form.shiftId}
              onChange={(e) => {
                clearErrors();
                onChange({ ...form, shiftId: e.target.value });
              }}
            >
              <option value="">Employee Default Shift</option>
              {activeShifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </Select>

            <Select
              label="Work Mode"
              disabled={isSubmitting}
              value={form.workMode}
              onChange={(e) => {
                clearErrors();
                onChange({
                  ...form,
                  workMode: e.target.value as WorkMode,
                });
              }}
            >
              <option value="OFFICE">Office</option>
              <option value="WORK_FROM_HOME">Work From Home</option>
              <option value="ON_DUTY">On Duty</option>
            </Select>
          </div>

          <Textarea
            label="HR Audit Notes"
            optional
            disabled={isSubmitting}
            maxLength={200}
            placeholder="Biometric offline / approved manual entry..."
            value={form.notes}
            onChange={(e) => {
              clearErrors();
              onChange({ ...form, notes: e.target.value });
            }}
          />

          <div className="flex justify-end pt-1">
            <Button
              type="submit"
              disabled={isSubmitting || !form.employeeId}
              className="h-9 px-4 text-xs"
            >
              {isSubmitting ? "Saving..." : "Record Attendance"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
