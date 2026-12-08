import type {
  PayrollPeriodStatus,
  PayrollProcessingStatus,
  PayrollRecordStatus,
} from "@/features/hr/payroll/payrollPeriodTypes";

export function formatMoneyString(
  value?: string | number | null,
  currency = "INR",
): string {
  if (value === undefined || value === null || value === "") {
    return "0.00";
  }
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return String(value);
  return `${currency === "INR" ? "₹" : `${currency} `}${num.toLocaleString(
    "en-IN",
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    },
  )}`;
}

export function formatPeriodStatusLabel(status: PayrollPeriodStatus): string {
  switch (status) {
    case "DRAFT":
      return "Draft";
    case "PROCESSING":
      return "Processing";
    case "COMPLETED":
      return "Completed";
    case "APPROVED":
      return "Approved";
    case "FINALIZED":
      return "Finalized";
    default:
      return String(status);
  }
}

export function periodStatusBadgeVariant(
  status: PayrollPeriodStatus,
): "secondary" | "info" | "warning" | "purple" | "success" {
  switch (status) {
    case "DRAFT":
      return "secondary";
    case "PROCESSING":
      return "info";
    case "COMPLETED":
      return "warning";
    case "APPROVED":
      return "purple";
    case "FINALIZED":
      return "success";
    default:
      return "secondary";
  }
}

export function formatProcessingStatusLabel(
  status: PayrollProcessingStatus,
): string {
  switch (status) {
    case "NOT_STARTED":
      return "Not Started";
    case "PROCESSING":
      return "Processing";
    case "COMPLETED":
      return "Completed";
    case "COMPLETED_WITH_ERRORS":
      return "Completed with Errors";
    case "FAILED":
      return "Failed";
    default:
      return String(status);
  }
}

export function processingStatusBadgeVariant(
  status: PayrollProcessingStatus,
): "secondary" | "info" | "success" | "warning" | "destructive" {
  switch (status) {
    case "NOT_STARTED":
      return "secondary";
    case "PROCESSING":
      return "info";
    case "COMPLETED":
      return "success";
    case "COMPLETED_WITH_ERRORS":
      return "warning";
    case "FAILED":
      return "destructive";
    default:
      return "secondary";
  }
}

export function recordStatusBadgeVariant(
  status: PayrollRecordStatus,
): "info" | "success" | "secondary" {
  switch (status) {
    case "CALCULATED":
      return "info";
    case "APPROVED":
      return "success";
    case "INVALIDATED":
      return "secondary";
    default:
      return "secondary";
  }
}
