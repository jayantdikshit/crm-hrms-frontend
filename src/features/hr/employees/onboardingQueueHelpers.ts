import type { SortingState } from "@tanstack/react-table";
import type {
  EmployeeSortField,
  EmploymentStatus,
  OnboardingStatus,
  SortOrder,
} from "./types";

export const DEFAULT_QUEUE_ONBOARDING_FILTER: OnboardingStatus = "completed";
export const DEFAULT_QUEUE_EMPLOYMENT_FILTER: EmploymentStatus =
  "pending_approval";
export const DEFAULT_QUEUE_SORT_BY: EmployeeSortField = "createdAt";
export const DEFAULT_QUEUE_SORT_ORDER: SortOrder = "desc";

const SERVER_SORTABLE_COLUMNS = new Set<EmployeeSortField>([
  "firstName",
  "dateOfJoining",
]);

export function mapQueueSortingToApiSort(sorting: SortingState): {
  sortBy: EmployeeSortField;
  sortOrder: SortOrder;
} {
  const first = sorting[0];
  if (first && SERVER_SORTABLE_COLUMNS.has(first.id as EmployeeSortField)) {
    return {
      sortBy: first.id as EmployeeSortField,
      sortOrder: first.desc ? "desc" : "asc",
    };
  }
  return {
    sortBy: DEFAULT_QUEUE_SORT_BY,
    sortOrder: DEFAULT_QUEUE_SORT_ORDER,
  };
}

export function apiSortToQueueSorting(
  sortBy: EmployeeSortField,
  sortOrder: SortOrder,
): SortingState {
  if (!SERVER_SORTABLE_COLUMNS.has(sortBy)) {
    return [];
  }
  return [{ id: sortBy, desc: sortOrder === "desc" }];
}

export function isAwaitingHrApprovalPreset(
  onboardingFilter: OnboardingStatus | "",
  employmentFilter: EmploymentStatus | "",
): boolean {
  return (
    onboardingFilter === DEFAULT_QUEUE_ONBOARDING_FILTER &&
    employmentFilter === DEFAULT_QUEUE_EMPLOYMENT_FILTER
  );
}

export function getOnboardingQueueCountLabel(
  totalCount: number,
  isDefaultPreset: boolean,
  hasSearch: boolean,
): string {
  const safeCount = Math.max(0, totalCount);
  if (isDefaultPreset && !hasSearch) {
    return `${safeCount.toLocaleString()} Awaiting Approval`;
  }
  return `${safeCount.toLocaleString()} ${safeCount === 1 ? "Record" : "Records"}`;
}

export function getOnboardingQueueEmptyMessage(options: {
  isDefaultPreset: boolean;
  hasSearch: boolean;
}): string {
  if (options.isDefaultPreset && !options.hasSearch) {
    return "No employees are currently awaiting HR approval.";
  }
  return "No employees match the selected search or onboarding filters.";
}
