import type {
  ExpenseCategoryValue,
  ExpenseCurrencyValue,
  ExpenseStatusValue,
} from "@/schemas/expense.schema";

export type ExpenseStatus = ExpenseStatusValue;
export type ExpenseCategory = ExpenseCategoryValue;
export type ExpenseCurrency = ExpenseCurrencyValue;

export interface ExpenseReceiptMeta {
  fileName: string;
  mimeType: string;
  fileSize: number;
  uploadedAt: string;
}

export interface ExpenseStageApproval {
  actionBy: string;
  actionAt: string;
  remarks: string | null;
}

export interface ExpenseRejection {
  rejectedBy: string;
  rejectedAt: string;
  stage: "MANAGER" | "HR";
  reason: string;
}

export interface ExpenseReimbursement {
  reimbursedBy: string;
  reimbursedAt: string;
  reimbursementDate: string;
  paidAmount: string;
  paymentReference: string | null;
  remarks: string | null;
}

export interface ExpenseItem {
  id: string;
  employeeId: string;
  reportingManagerId: string | null;
  title: string;
  category: ExpenseCategory;
  description: string | null;
  amount: string;
  currency: string;
  expenseDate: string;
  receipt: ExpenseReceiptMeta | null;
  status: ExpenseStatus;
  managerApproval: ExpenseStageApproval | null;
  hrApproval: ExpenseStageApproval | null;
  rejection: ExpenseRejection | null;
  reimbursement: ExpenseReimbursement | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface ExpenseReceiptDownloadInfo {
  url: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
}

export interface ExpensePaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage?: boolean;
  hasPrevPage?: boolean;
}

export interface PaginatedExpensesResponse {
  data: ExpenseItem[];
  meta: ExpensePaginationMeta;
}

export interface ListMyExpensesQueryParams {
  page?: number;
  limit?: number;
  status?: ExpenseStatus;
  category?: ExpenseCategory;
  startDate?: string;
  endDate?: string;
  search?: string;
}
