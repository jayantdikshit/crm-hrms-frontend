"use client";

import * as React from "react";
import { useQueries } from "@tanstack/react-query";
import {
  employeeKeys,
  getEmployeeById,
} from "@/features/hr/employees/employeesService";
import { formatEmployeeLookupLabel } from "@/features/hr/shared/components/asyncEmployeeSelectUtils";
import { ORG_LOOKUP_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";

/**
 * Resolves display labels (`First Last (CODE)`) for visible employee IDs
 * across paginated tables/lists without downloading the entire workforce directory.
 */
export function useEmployeeLabelMap(
  employeeIds: ReadonlyArray<string | null | undefined>,
  options?: { enabled?: boolean },
): Record<string, string> {
  const enabled = options?.enabled ?? true;

  const uniqueIds = React.useMemo(() => {
    if (!enabled) return [];
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const rawId of employeeIds) {
      const trimmed = typeof rawId === "string" ? rawId.trim() : "";
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        ids.push(trimmed);
      }
    }
    return ids;
  }, [enabled, employeeIds]);

  const results = useQueries({
    queries: uniqueIds.map((empId) => ({
      queryKey: employeeKeys.detail(empId),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        getEmployeeById(empId, { signal }),
      enabled,
      staleTime: ORG_LOOKUP_STALE_TIME_MS,
      retry: false,
    })),
  });

  return React.useMemo(() => {
    const map: Record<string, string> = {};
    results.forEach((res) => {
      if (res.data?.id) {
        map[res.data.id] = formatEmployeeLookupLabel(res.data);
      }
    });
    return map;
  }, [results]);
}
