import type { QueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient";
import {
  buildExpenseFormData,
  buildUpdateExpenseFormData,
  type ExpenseFormValues,
} from "@/schemas/expense.schema";
import type {
  ExpenseItem,
  ExpensePaginationMeta,
  ExpenseReceiptDownloadInfo,
  HrExpenseApprovalPayload,
  ListHrExpensesQueryParams,
  ListManagerPendingExpensesQueryParams,
  ListMyExpensesQueryParams,
  ManagerExpenseApprovalPayload,
  PaginatedExpensesResponse,
  ReimburseExpensePayload,
} from "./types";

const DEFAULT_META: ExpensePaginationMeta = {
  total: 0,
  page: 1,
  limit: 20,
  totalPages: 0,
};

export function normalizeMyExpensesQueryParams(
  params?: ListMyExpensesQueryParams,
): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (!params) return out;
  if (params.page && params.page >= 1) out.page = Math.trunc(params.page);
  if (params.limit && params.limit >= 1) {
    out.limit = Math.min(100, Math.trunc(params.limit));
  }
  if (params.status) out.status = params.status;
  if (params.category) out.category = params.category;
  if (params.startDate?.trim()) out.startDate = params.startDate.trim();
  if (params.endDate?.trim()) out.endDate = params.endDate.trim();
  if (params.search?.trim()) out.search = params.search.trim();
  if (params.sortBy) out.sortBy = params.sortBy;
  if (params.sortOrder) out.sortOrder = params.sortOrder;
  return out;
}

export function normalizeHrExpensesQueryParams(
  params?: ListHrExpensesQueryParams,
): Record<string, string | number> {
  const out = normalizeMyExpensesQueryParams(params);
  if (params?.employeeId?.trim()) {
    out.employeeId = params.employeeId.trim();
  }
  return out;
}

export function normalizeManagerPendingExpensesQueryParams(
  params?: ListManagerPendingExpensesQueryParams,
): Record<string, string | number> {
  return normalizeHrExpensesQueryParams({
    ...params,
    status: undefined,
  });
}

export const expenseKeys = {
  all: ["expenses"] as const,
  myLists: (userId?: string | null) =>
    ["expenses", "my", "list", userId ?? null] as const,
  myList: (
    userId: string | null | undefined,
    params: ListMyExpensesQueryParams = {},
  ) =>
    [
      "expenses",
      "my",
      "list",
      userId ?? null,
      normalizeMyExpensesQueryParams(params),
    ] as const,
  myDetails: () => ["expenses", "my", "detail"] as const,
  myDetail: (id: string, userId?: string | null) =>
    ["expenses", "my", "detail", id, userId ?? null] as const,
  hrLists: () => ["expenses", "hr", "list"] as const,
  hrList: (params: ListHrExpensesQueryParams = {}) =>
    [
      "expenses",
      "hr",
      "list",
      normalizeHrExpensesQueryParams(params),
    ] as const,
  hrPendingLists: () => ["expenses", "hr", "pending"] as const,
  hrPendingList: (params: Omit<ListHrExpensesQueryParams, "status"> = {}) =>
    [
      "expenses",
      "hr",
      "pending",
      normalizeHrExpensesQueryParams({ ...params, status: undefined }),
    ] as const,
  hrDetail: (id: string) => ["expenses", "hr", "detail", id] as const,
  managerPendingLists: (userId?: string | null) =>
    userId !== undefined
      ? (["expenses", "manager", "pending", userId ?? null] as const)
      : (["expenses", "manager", "pending"] as const),
  managerPendingList: (
    userId?: string | null,
    params: ListManagerPendingExpensesQueryParams = {},
  ) =>
    [
      "expenses",
      "manager",
      "pending",
      userId ?? null,
      normalizeManagerPendingExpensesQueryParams(params),
    ] as const,
  managerDetail: (id: string, userId?: string | null) =>
    ["expenses", "manager", "detail", id, userId ?? null] as const,
};

export async function invalidateManagerExpenseQueries(
  queryClient: QueryClient,
  options?: { id?: string; userId?: string | null },
): Promise<void> {
  const tasks: Promise<unknown>[] = [
    queryClient.invalidateQueries({
      queryKey: ["expenses", "manager", "pending"],
    }),
    queryClient.invalidateQueries({ queryKey: ["manager-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: expenseKeys.hrLists() }),
    queryClient.invalidateQueries({ queryKey: expenseKeys.hrPendingLists() }),
    queryClient.invalidateQueries({ queryKey: ["hr-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["expenses", "my", "list"] }),
    queryClient.invalidateQueries({ queryKey: ["employee-dashboard"] }),
  ];
  if (options?.id) {
    tasks.push(
      queryClient.invalidateQueries({
        queryKey: ["expenses", "manager", "detail", options.id],
      }),
    );
  }
  await Promise.all(tasks);
}

export async function invalidateHrExpenseQueries(
  queryClient: QueryClient,
  options?: { id?: string },
): Promise<void> {
  const tasks: Promise<unknown>[] = [
    queryClient.invalidateQueries({ queryKey: expenseKeys.hrLists() }),
    queryClient.invalidateQueries({ queryKey: expenseKeys.hrPendingLists() }),
    queryClient.invalidateQueries({ queryKey: ["hr-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["manager-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["expenses", "my", "list"] }),
    queryClient.invalidateQueries({ queryKey: ["employee-dashboard"] }),
  ];
  if (options?.id) {
    tasks.push(
      queryClient.invalidateQueries({
        queryKey: expenseKeys.hrDetail(options.id),
      }),
      queryClient.invalidateQueries({
        queryKey: ["expenses", "my", "detail", options.id],
      }),
    );
  }
  await Promise.all(tasks);
}

export async function invalidateMyExpenseQueries(
  queryClient: QueryClient,
  options?: { id?: string },
): Promise<void> {
  const tasks: Promise<unknown>[] = [
    queryClient.invalidateQueries({ queryKey: ["expenses", "my", "list"] }),
    queryClient.invalidateQueries({ queryKey: ["employee-dashboard"] }),
    queryClient.invalidateQueries({
      queryKey: ["expenses", "manager", "pending"],
    }),
    queryClient.invalidateQueries({ queryKey: ["manager-dashboard"] }),
    queryClient.invalidateQueries({ queryKey: expenseKeys.hrLists() }),
    queryClient.invalidateQueries({ queryKey: expenseKeys.hrPendingLists() }),
    queryClient.invalidateQueries({ queryKey: ["hr-dashboard"] }),
  ];
  if (options?.id) {
    tasks.push(
      queryClient.invalidateQueries({
        queryKey: ["expenses", "my", "detail", options.id],
      }),
    );
  }
  await Promise.all(tasks);
}

export async function listMyExpenses(
  params?: ListMyExpensesQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedExpensesResponse> {
  const normalized = normalizeMyExpensesQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: ExpenseItem[];
    meta?: ExpensePaginationMeta;
  }>("/expenses/my", { params: normalized, signal: options?.signal });
  const data = res.data || [];
  return {
    data,
    meta: res.meta ?? {
      ...DEFAULT_META,
      total: data.length,
      page: Number(normalized.page) || 1,
      limit: Number(normalized.limit) || 20,
      totalPages: data.length > 0 ? 1 : 0,
    },
  };
}

export async function getMyExpenseById(
  id: string,
  options?: { signal?: AbortSignal },
): Promise<ExpenseItem> {
  const res = await apiClient<{ success: boolean; data: ExpenseItem }>(
    `/expenses/my/${id}`,
    { signal: options?.signal },
  );
  return res.data;
}

export async function createMyExpense(
  values: ExpenseFormValues,
  receiptFile?: File | Blob | null,
): Promise<ExpenseItem> {
  const formData = buildExpenseFormData(values, receiptFile);
  const res = await apiClient<{ success: boolean; data: ExpenseItem }>(
    "/expenses",
    {
      method: "POST",
      body: formData,
    },
  );
  return res.data;
}

export async function updateMyExpense(
  id: string,
  values: Partial<ExpenseFormValues>,
  receiptFile?: File | Blob | null,
): Promise<ExpenseItem> {
  const formData = buildUpdateExpenseFormData(values, receiptFile);
  const res = await apiClient<{ success: boolean; data: ExpenseItem }>(
    `/expenses/my/${id}`,
    {
      method: "PATCH",
      body: formData,
    },
  );
  return res.data;
}

export async function cancelMyExpense(id: string): Promise<{ message: string }> {
  const res = await apiClient<{ success: boolean; message?: string }>(
    `/expenses/my/${id}`,
    {
      method: "DELETE",
    },
  );
  return { message: res.message || "Expense claim cancelled successfully." };
}

/**
 * Fetches a short-lived (300s) S3 presigned receipt URL directly on demand.
 * Never store this URL in React Query cache, localStorage, or sessionStorage.
 */
export async function fetchExpenseReceiptDownloadUrl(
  id: string,
  options?: { signal?: AbortSignal },
): Promise<ExpenseReceiptDownloadInfo> {
  const res = await apiClient<{
    success: boolean;
    data: ExpenseReceiptDownloadInfo;
  }>(`/expenses/${id}/receipt`, { signal: options?.signal });
  return res.data;
}

export async function listHrExpenses(
  params?: ListHrExpensesQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedExpensesResponse> {
  const normalized = normalizeHrExpensesQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: ExpenseItem[];
    meta?: ExpensePaginationMeta;
  }>("/expenses", { params: normalized, signal: options?.signal });
  const data = res.data || [];
  return {
    data,
    meta: res.meta || {
      ...DEFAULT_META,
      total: data.length,
      page: Number(normalized.page) || 1,
      limit: Number(normalized.limit) || 20,
      totalPages: data.length > 0 ? 1 : 0,
    },
  };
}

export async function listHrPendingExpenses(
  params?: Omit<ListHrExpensesQueryParams, "status">,
  options?: { signal?: AbortSignal },
): Promise<PaginatedExpensesResponse> {
  const normalized = normalizeHrExpensesQueryParams({
    ...params,
    status: undefined,
  });
  const res = await apiClient<{
    success: boolean;
    data: ExpenseItem[];
    meta?: ExpensePaginationMeta;
  }>("/expenses/hr/pending", { params: normalized, signal: options?.signal });
  const data = res.data || [];
  return {
    data,
    meta: res.meta || {
      ...DEFAULT_META,
      total: data.length,
      page: Number(normalized.page) || 1,
      limit: Number(normalized.limit) || 20,
      totalPages: data.length > 0 ? 1 : 0,
    },
  };
}

export async function getExpenseById(
  id: string,
  options?: { signal?: AbortSignal },
): Promise<ExpenseItem> {
  const res = await apiClient<{ success: boolean; data: ExpenseItem }>(
    `/expenses/${id}`,
    { signal: options?.signal },
  );
  return res.data;
}

export async function processHrExpenseApproval(
  id: string,
  payload: HrExpenseApprovalPayload,
): Promise<ExpenseItem> {
  const res = await apiClient<{ success: boolean; data: ExpenseItem }>(
    `/expenses/${id}/hr-approval`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function markExpenseReimbursed(
  id: string,
  payload: ReimburseExpensePayload,
): Promise<ExpenseItem> {
  const res = await apiClient<{ success: boolean; data: ExpenseItem }>(
    `/expenses/${id}/reimbursement`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function listManagerPendingExpenses(
  params?: ListManagerPendingExpensesQueryParams,
  options?: { signal?: AbortSignal },
): Promise<PaginatedExpensesResponse> {
  const normalized = normalizeManagerPendingExpensesQueryParams(params);
  const res = await apiClient<{
    success: boolean;
    data: ExpenseItem[];
    meta?: ExpensePaginationMeta;
  }>("/expenses/manager/pending", {
    params: normalized,
    signal: options?.signal,
  });
  const data = res.data || [];
  return {
    data,
    meta: res.meta || {
      ...DEFAULT_META,
      total: data.length,
      page: Number(normalized.page) || 1,
      limit: Number(normalized.limit) || 20,
      totalPages: data.length > 0 ? 1 : 0,
    },
  };
}

export async function processManagerExpenseApproval(
  id: string,
  payload: ManagerExpenseApprovalPayload,
): Promise<ExpenseItem> {
  const res = await apiClient<{ success: boolean; data: ExpenseItem }>(
    `/expenses/${id}/manager-approval`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}
