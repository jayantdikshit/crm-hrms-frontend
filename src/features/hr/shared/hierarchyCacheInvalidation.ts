import type { QueryClient } from "@tanstack/react-query";

/**
 * Shared prefix tuple matching `compOffKeys.teamLists()`.
 * Placed in `features/hr/shared` so `employeesService` and `leavesService`
 * never introduce a circular dependency.
 */
export const COMP_OFF_TEAM_LISTS_QUERY_KEY = ["comp-off", "team"] as const;
export const WORK_MODE_REQUESTS_QUERY_KEY = ["attendance-work-mode-requests"] as const;

export const MANAGER_HIERARCHY_LEAVE_CACHE_PREFIXES = [
  ["leave-calendar"],
  ["pending-leave-approvals"],
  ["org-leave-requests"],
  ["manager-dashboard"],
  COMP_OFF_TEAM_LISTS_QUERY_KEY,
  WORK_MODE_REQUESTS_QUERY_KEY,
] as const;

/**
 * Targeted invalidation for manager/team leave and Comp-Off caches when HR
 * modifies employee reporting relationships or employment status.
 */
export async function invalidateManagerHierarchyLeaveCaches(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all(
    MANAGER_HIERARCHY_LEAVE_CACHE_PREFIXES.map((queryKey) =>
      queryClient.invalidateQueries({ queryKey }),
    ),
  );
}
