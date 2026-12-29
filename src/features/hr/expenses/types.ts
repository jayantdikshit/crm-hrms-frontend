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
  employeeCode?: string | null;
  employeeName?: string | null;
  branchId?: string | null;
  branchName?: string | null;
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

export type ExpenseSortField =
  | "createdAt"
  | "expenseDate"
  | "amount"
  | "status"
  | "title"
  | "category";

export type ExpenseSortOrder = "asc" | "desc";

export interface ListMyExpensesQueryParams {
  page?: number;
  limit?: number;
  status?: ExpenseStatus;
  category?: ExpenseCategory;
  startDate?: string;
  endDate?: string;
  search?: string;
  sortBy?: ExpenseSortField;
  sortOrder?: ExpenseSortOrder;
}

export interface ListHrExpensesQueryParams extends ListMyExpensesQueryParams {
  employeeId?: string;
}

export type ListManagerPendingExpensesQueryParams = Omit<
  ListHrExpensesQueryParams,
  "status"
>;

export interface HrExpenseApprovalPayload {
  decision: "APPROVE" | "REJECT";
  reason?: string;
  remarks?: string;
}

export type ManagerExpenseApprovalPayload = HrExpenseApprovalPayload;

export interface ReimburseExpensePayload {
  paidAmount: number;
  reimbursementDate: string;
  paymentReference: string;
  remarks?: string;
}
