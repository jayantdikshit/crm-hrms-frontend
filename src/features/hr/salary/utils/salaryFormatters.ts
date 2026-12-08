import type {
  SalaryComponentType,
  StructureComponentCalculationType,
} from "@/features/hr/salary/types";

export function formatSalaryAmount(value?: number | null): string {
  if (value === undefined || value === null || Number.isNaN(value)) {
    return "0";
  }
  return value.toLocaleString(undefined, {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function formatComponentTypeLabel(type: SalaryComponentType | string): string {
  switch (type) {
    case "EARNING":
      return "Earning";
    case "EMPLOYEE_DEDUCTION":
      return "Employee Deduction";
    case "EMPLOYER_CONTRIBUTION":
      return "Employer Contribution";
    default:
      return String(type).replace(/_/g, " ");
  }
}

export function componentTypeBadgeVariant(
  type: SalaryComponentType | string,
): "success" | "destructive" | "info" | "secondary" {
  switch (type) {
    case "EARNING":
      return "success";
    case "EMPLOYEE_DEDUCTION":
      return "destructive";
    case "EMPLOYER_CONTRIBUTION":
      return "info";
    default:
      return "secondary";
  }
}

export function formatPercentageBasisLabel(basis?: string | null): string {
  if (!basis) return "";
  if (basis === "BASIC") return "BASIC";
  if (basis === "GROSS_SALARY") return "GROSS SALARY";
  return basis.replace(/_/g, " ");
}

export function formatStructureCalcRule(item: {
  calculationType: StructureComponentCalculationType | string;
  amount?: number | null;
  percentage?: number | null;
  percentageOf?: string | null;
}): string {
  if (item.calculationType === "FIXED") {
    return item.amount !== undefined && item.amount !== null
      ? `Fixed (${formatSalaryAmount(item.amount)})`
      : "Fixed";
  }
  if (item.calculationType === "PERCENTAGE") {
    const pct =
      item.percentage !== undefined && item.percentage !== null
        ? `${item.percentage}%`
        : "%";
    const basis = item.percentageOf
      ? ` of ${formatPercentageBasisLabel(item.percentageOf)}`
      : "";
    return `${pct}${basis}`;
  }
  if (item.calculationType === "BALANCE") {
    return "Balance (Remainder)";
  }
  return String(item.calculationType);
}
