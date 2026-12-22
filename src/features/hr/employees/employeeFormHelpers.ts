import type { FieldErrors } from "react-hook-form";
import {
  CreateEmployeeSchema,
  EmployeeFormEditSchema,
  type CreateEmployeeFormValues,
  type CreateEmployeeInput,
  type EmployeeFormEditInput,
  type UpdateEmployeeInput,
} from "@/schemas/employee.schema";
import { EMPLOYEE_FORM_FIELDS } from "@/features/hr/employees/employeeErrorMapper";
import type { Employee } from "@/features/hr/employees/types";

export type EmployeeFormValues = Omit<
  CreateEmployeeFormValues,
  "employeeCode"
> & {
  employeeCode?: string;
};

export type ParsedEmployeeFormSubmission =
  | { mode: "edit"; values: EmployeeFormEditInput }
  | { mode: "create"; values: CreateEmployeeInput };

export function getTodayDateInput(): string {
  return new Date().toISOString().split("T")[0];
}

export function buildEmployeeFormDefaultValues(
  employee: Employee | null,
): EmployeeFormValues {
  if (!employee) {
    return {
      employeeCode: "",
      firstName: "",
      lastName: "",
      workEmail: "",
      dateOfJoining: getTodayDateInput(),
      departmentId: "",
      designationId: "",
      branchId: "",
      teamId: undefined,
      reportingManagerId: undefined,
      employmentType: "",
      isRemoteAllowed: false,
    };
  }

  // Edit mode intentionally omits `employeeCode` because EmployeeFormEditSchema
  // is strict and `employeeCode` is immutable after employee creation.
  return {
    firstName: employee.firstName,
    lastName: employee.lastName,
    workEmail: employee.workEmail,
    dateOfJoining: employee.dateOfJoining
      ? employee.dateOfJoining.slice(0, 10)
      : getTodayDateInput(),
    departmentId: employee.departmentId || "",
    designationId: employee.designationId || "",
    branchId: employee.branchId || "",
    teamId: employee.teamId || undefined,
    reportingManagerId: employee.reportingManagerId || undefined,
    employmentType: employee.employmentType || "",
    isRemoteAllowed: Boolean(employee.isRemoteAllowed),
  };
}

export function parseEmployeeFormSubmitValues(
  editingEmployee: Employee | null,
  values: EmployeeFormValues,
): ParsedEmployeeFormSubmission {
  if (editingEmployee) {
    const candidate: Partial<EmployeeFormValues> = { ...values };
    delete candidate.employeeCode;
    return {
      mode: "edit",
      values: EmployeeFormEditSchema.parse(candidate),
    };
  }

  return {
    mode: "create",
    values: CreateEmployeeSchema.parse(values),
  };
}

export function buildEditEmployeeSubmissionPayload(
  editingEmployee: Employee,
  values: EmployeeFormEditInput,
): UpdateEmployeeInput {
  const updatableValues: Partial<EmployeeFormEditInput> & {
    employeeCode?: unknown;
  } = { ...values };
  delete updatableValues.employeeCode;

  return {
    ...updatableValues,
    teamId: updatableValues.teamId
      ? updatableValues.teamId
      : editingEmployee.teamId
        ? null
        : undefined,
    reportingManagerId: updatableValues.reportingManagerId
      ? updatableValues.reportingManagerId
      : editingEmployee.reportingManagerId
        ? null
        : undefined,
    isRemoteAllowed: Boolean(updatableValues.isRemoteAllowed),
  };
}

export function buildCreateEmployeeSubmissionPayload(
  values: CreateEmployeeInput,
): CreateEmployeeInput {
  return {
    ...values,
    teamId: values.teamId || undefined,
    reportingManagerId: values.reportingManagerId || undefined,
    isRemoteAllowed: Boolean(values.isRemoteAllowed),
  };
}

export function getFirstUnmappedFormError(
  errors: FieldErrors<EmployeeFormValues>,
  isEditMode: boolean,
): string | null {
  const visibleFields = new Set<string>(
    isEditMode
      ? EMPLOYEE_FORM_FIELDS.filter((f) => f !== "employeeCode")
      : EMPLOYEE_FORM_FIELDS,
  );

  if (typeof errors.root?.message === "string" && errors.root.message.trim()) {
    return errors.root.message.trim();
  }

  for (const [key, entry] of Object.entries(errors)) {
    if (key === "root") continue;
    if (!visibleFields.has(key) && entry && typeof entry === "object") {
      const msg = (entry as { message?: unknown }).message;
      if (typeof msg === "string" && msg.trim()) {
        return msg.trim();
      }
    }
  }

  return null;
}
