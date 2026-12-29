import { z } from "zod";
import { getLocalTodayIsoDate, isValidIsoCalendarDate } from "@/schemas/date.utils";

export const EXPENSE_STATUSES = [
  "PENDING_MANAGER_APPROVAL",
  "PENDING_HR_APPROVAL",
  "APPROVED",
  "REJECTED",
  "PAID",
] as const;

export type ExpenseStatusValue = (typeof EXPENSE_STATUSES)[number];

export const EXPENSE_STATUS_LABELS: Record<ExpenseStatusValue, string> = {
  PENDING_MANAGER_APPROVAL: "Pending Manager Approval",
  PENDING_HR_APPROVAL: "Pending HR Approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  PAID: "Paid / Reimbursed",
};

export const EXPENSE_CATEGORIES = [
  "TRAVEL",
  "ACCOMMODATION",
  "MEALS",
  "TRANSPORT",
  "OFFICE_SUPPLIES",
  "COMMUNICATION",
  "TRAINING",
  "MEDICAL",
  "OTHER",
] as const;

export type ExpenseCategoryValue = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategoryValue, string> = {
  TRAVEL: "Travel",
  ACCOMMODATION: "Accommodation",
  MEALS: "Meals",
  TRANSPORT: "Local Transport",
  OFFICE_SUPPLIES: "Office Supplies",
  COMMUNICATION: "Communication",
  TRAINING: "Training",
  MEDICAL: "Medical",
  OTHER: "Other",
};

export const SUPPORTED_EXPENSE_CURRENCIES = [
  "INR",
  "USD",
  "EUR",
  "GBP",
  "AED",
  "SAR",
  "SGD",
] as const;

export type ExpenseCurrencyValue = (typeof SUPPORTED_EXPENSE_CURRENCIES)[number];

export const EXPENSE_LIMITS = {
  TITLE_MIN_LENGTH: 3,
  TITLE_MAX_LENGTH: 150,
  DESCRIPTION_MAX_LENGTH: 1000,
  MIN_AMOUNT: 0.01,
  MAX_AMOUNT: 10_000_000,
  MAX_SUBMISSION_AGE_DAYS: 90,
  MAX_RECEIPT_SIZE_BYTES: 5 * 1024 * 1024,
  ALLOWED_RECEIPT_MIME_TYPES: [
    "application/pdf",
    "image/jpeg",
    "image/png",
  ] as const,
} as const;

function hasAtMostTwoDecimals(value: number): boolean {
  const scaled = Math.round(value * 100);
  return Math.abs(value * 100 - scaled) < 1e-6;
}

function getDaysBetweenIsoDates(olderIso: string, newerIso: string): number {
  const [y1, m1, d1] = olderIso.split("-").map(Number);
  const [y2, m2, d2] = newerIso.split("-").map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.floor((t2 - t1) / 86_400_000);
}

export function validateReceiptFile(
  file: { size: number; type?: string; name?: string } | null | undefined,
): string | null {
  if (!file) return null;
  if (typeof file.size !== "number" || file.size <= 0) {
    return "Receipt file cannot be empty.";
  }
  if (file.size > EXPENSE_LIMITS.MAX_RECEIPT_SIZE_BYTES) {
    return "Receipt file size must not exceed 5 MB.";
  }
  const rawType = (file.type || "").trim().toLowerCase();
  const normalizedMime = rawType === "image/jpg" ? "image/jpeg" : rawType;
  if (
    !(EXPENSE_LIMITS.ALLOWED_RECEIPT_MIME_TYPES as readonly string[]).includes(
      normalizedMime,
    )
  ) {
    return "Receipt must be a PDF, JPEG, or PNG file.";
  }
  return null;
}

export const ExpenseFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(
      EXPENSE_LIMITS.TITLE_MIN_LENGTH,
      `Title must be at least ${EXPENSE_LIMITS.TITLE_MIN_LENGTH} characters`,
    )
    .max(
      EXPENSE_LIMITS.TITLE_MAX_LENGTH,
      `Title must not exceed ${EXPENSE_LIMITS.TITLE_MAX_LENGTH} characters`,
    ),
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.coerce
    .number({ error: "Amount must be a valid number" })
    .refine(Number.isFinite, "Amount must be a valid finite number")
    .refine(
      (val) => val >= EXPENSE_LIMITS.MIN_AMOUNT,
      `Amount must be at least ${EXPENSE_LIMITS.MIN_AMOUNT}`,
    )
    .refine(
      (val) => val <= EXPENSE_LIMITS.MAX_AMOUNT,
      `Amount must not exceed ${EXPENSE_LIMITS.MAX_AMOUNT.toLocaleString()}`,
    )
    .refine(hasAtMostTwoDecimals, "Amount can have at most 2 decimal places"),
  currency: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.enum(SUPPORTED_EXPENSE_CURRENCIES))
    .optional(),
  expenseDate: z
    .string()
    .trim()
    .refine(
      isValidIsoCalendarDate,
      "Expense date must be a valid calendar date (YYYY-MM-DD)",
    )
    .refine(
      (val) => val <= getLocalTodayIsoDate(),
      "Expense date cannot be in the future",
    )
    .refine(
      (val) =>
        getDaysBetweenIsoDates(val, getLocalTodayIsoDate()) <=
        EXPENSE_LIMITS.MAX_SUBMISSION_AGE_DAYS,
      `Expense date cannot be older than ${EXPENSE_LIMITS.MAX_SUBMISSION_AGE_DAYS} days`,
    ),
  description: z
    .string()
    .trim()
    .max(
      EXPENSE_LIMITS.DESCRIPTION_MAX_LENGTH,
      `Description must not exceed ${EXPENSE_LIMITS.DESCRIPTION_MAX_LENGTH} characters`,
    )
    .optional()
    .or(z.literal("")),
});

export type ExpenseFormValues = z.infer<typeof ExpenseFormSchema>;

export function buildExpenseFormData(
  rawValues: ExpenseFormValues,
  receiptFile?: File | Blob | null,
): FormData {
  const parsed = ExpenseFormSchema.parse(rawValues);
  const receiptError = validateReceiptFile(
    receiptFile as { size: number; type?: string } | null | undefined,
  );
  if (receiptError) {
    throw new Error(receiptError);
  }

  const fd = new FormData();
  fd.append("title", parsed.title);
  fd.append("category", parsed.category);
  fd.append("amount", parsed.amount.toFixed(2));
  if (parsed.currency) {
    fd.append("currency", parsed.currency);
  }
  fd.append("expenseDate", parsed.expenseDate);
  if (parsed.description && parsed.description.trim()) {
    fd.append("description", parsed.description.trim());
  }
  if (receiptFile) {
    fd.append("receipt", receiptFile);
  }
  return fd;
}

export function buildUpdateExpenseFormData(
  rawValues: Partial<ExpenseFormValues>,
  receiptFile?: File | Blob | null,
): FormData {
  const PartialSchema = ExpenseFormSchema.partial();
  const parsed = PartialSchema.parse(rawValues);

  const receiptError = validateReceiptFile(
    receiptFile as { size: number; type?: string } | null | undefined,
  );
  if (receiptError) {
    throw new Error(receiptError);
  }

  const fd = new FormData();
  let hasField = false;

  if (parsed.title !== undefined) {
    fd.append("title", parsed.title);
    hasField = true;
  }
  if (parsed.category !== undefined) {
    fd.append("category", parsed.category);
    hasField = true;
  }
  if (parsed.amount !== undefined) {
    fd.append("amount", parsed.amount.toFixed(2));
    hasField = true;
  }
  if (parsed.currency !== undefined) {
    fd.append("currency", parsed.currency);
    hasField = true;
  }
  if (parsed.expenseDate !== undefined) {
    fd.append("expenseDate", parsed.expenseDate);
    hasField = true;
  }
  if (parsed.description !== undefined) {
    fd.append("description", parsed.description.trim());
    hasField = true;
  }
  if (receiptFile) {
    fd.append("receipt", receiptFile);
    hasField = true;
  }

  if (!hasField) {
    throw new Error("Please update at least one expense field or upload a receipt.");
  }

  return fd;
}

export const HrExpenseApprovalSchema = z
  .object({
    decision: z.enum(["APPROVE", "REJECT"]),
    reason: z
      .string()
      .trim()
      .max(500, "Rejection reason must not exceed 500 characters")
      .optional(),
    remarks: z
      .string()
      .trim()
      .max(500, "Remarks must not exceed 500 characters")
      .optional(),
  })
  .superRefine((values, ctx) => {
    if (values.decision === "REJECT") {
      const trimmed = (values.reason ?? "").trim();
      if (trimmed.length < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["reason"],
          message: "Rejection reason must be at least 5 characters",
        });
      }
    }
  });

export type HrExpenseApprovalFormValues = z.infer<typeof HrExpenseApprovalSchema>;

export const ReimburseExpenseSchema = z.object({
  paidAmount: z.coerce
    .number({ error: "Paid amount must be a valid number" })
    .refine(Number.isFinite, "Paid amount must be a valid finite number")
    .refine(
      (val) => val >= EXPENSE_LIMITS.MIN_AMOUNT,
      `Paid amount must be at least ${EXPENSE_LIMITS.MIN_AMOUNT}`,
    )
    .refine(
      (val) => val <= EXPENSE_LIMITS.MAX_AMOUNT,
      `Paid amount must not exceed ${EXPENSE_LIMITS.MAX_AMOUNT.toLocaleString()}`,
    )
    .refine(hasAtMostTwoDecimals, "Paid amount can have at most 2 decimal places"),
  reimbursementDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Reimbursement date must be in YYYY-MM-DD format")
    .refine(
      (val) => {
        const parsed = new Date(`${val}T00:00:00.000Z`);
        if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== val) {
          return false;
        }
        const todayStr = new Date().toISOString().slice(0, 10);
        return val <= todayStr;
      },
      { message: "Reimbursement date cannot be in the future" },
    ),
  paymentReference: z
    .string()
    .trim()
    .min(1, "Payment reference is required")
    .max(100, "Payment reference must not exceed 100 characters"),
  remarks: z
    .string()
    .trim()
    .max(500, "Remarks must not exceed 500 characters")
    .optional(),
});

export type ReimburseExpenseFormValues = z.infer<typeof ReimburseExpenseSchema>;
