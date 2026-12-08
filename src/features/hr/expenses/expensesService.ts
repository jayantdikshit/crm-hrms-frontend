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
  ListMyExpensesQueryParams,
  PaginatedExpensesResponse,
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
  if (params.limit && params.limit >= 1) out.limit = Math.trunc(params.limit);
  if (params.status) out.status = params.status;
  if (params.category) out.category = params.category;
  if (params.startDate?.trim()) out.startDate = params.startDate.trim();
  if (params.endDate?.trim()) out.endDate = params.endDate.trim();
  if (params.search?.trim()) out.search = params.search.trim();
  return out;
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
};

export async function invalidateMyExpenseQueries(
  queryClient: QueryClient,
  options?: { id?: string },
): Promise<void> {
  const tasks: Promise<unknown>[] = [
    queryClient.invalidateQueries({ queryKey: ["expenses", "my", "list"] }),
    queryClient.invalidateQueries({ queryKey: ["employee-dashboard"] }),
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
