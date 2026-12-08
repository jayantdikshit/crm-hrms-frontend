import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  getEmployeeById,
  employeeKeys,
} from "@/features/hr/employees/employeesService";
import {
  getCurrentEmployeeSalary,
  getEmployeeSalaryHistory,
  getSalaryComponentById,
  getSalaryStructureById,
  listSalaryComponents,
  listSalaryStructures,
  salaryComponentKeys,
  salaryStructureKeys,
} from "@/features/hr/salary/salaryService";
import {
  ORG_LIST_STALE_TIME_MS,
  ORG_LOOKUP_STALE_TIME_MS,
} from "@/features/hr/shared/orgQueryParams";
import type {
  ListEmployeeSalaryHistoryQueryParams,
  ListSalaryComponentsQueryParams,
  ListSalaryStructuresQueryParams,
} from "@/features/hr/salary/types";

export function useSalaryComponentsQuery(
  params: ListSalaryComponentsQueryParams,
  enabled = true,
) {
  return useQuery({
    queryKey: salaryComponentKeys.list(params),
    queryFn: ({ signal }) => listSalaryComponents(params, { signal }),
    enabled,
    staleTime: ORG_LIST_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  });
}

export function useSalaryComponentDetailQuery(id: string, enabled = true) {
  return useQuery({
    queryKey: salaryComponentKeys.detail(id),
    queryFn: ({ signal }) => getSalaryComponentById(id, { signal }),
    enabled: Boolean(id) && enabled,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });
}

export function useAllSalaryComponentsLookupQuery(enabled = true) {
  const params: ListSalaryComponentsQueryParams = {
    page: 1,
    limit: 100,
    sortBy: "name",
    sortOrder: "asc",
  };
  return useQuery({
    queryKey: salaryComponentKeys.list(params),
    queryFn: ({ signal }) => listSalaryComponents(params, { signal }),
    enabled,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });
}

export function useSalaryStructuresQuery(
  params: ListSalaryStructuresQueryParams,
  enabled = true,
) {
  return useQuery({
    queryKey: salaryStructureKeys.list(params),
    queryFn: ({ signal }) => listSalaryStructures(params, { signal }),
    enabled,
    staleTime: ORG_LIST_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  });
}

export function useActiveSalaryStructuresLookupQuery(enabled = true) {
  const params: ListSalaryStructuresQueryParams = {
    page: 1,
    limit: 100,
    isActive: true,
    sortBy: "name",
    sortOrder: "asc",
  };
  return useQuery({
    queryKey: salaryStructureKeys.list(params),
    queryFn: ({ signal }) => listSalaryStructures(params, { signal }),
    enabled,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
  });
}

export function useSalaryStructureDetailQuery(
  id: string,
  enabled = true,
) {
  return useQuery({
    queryKey: salaryStructureKeys.detail(id),
    queryFn: ({ signal }) => getSalaryStructureById(id, { signal }),
    enabled: Boolean(id) && enabled,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });
}

export function useEmployeeCurrentSalaryQuery(
  employeeId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: employeeKeys.salaryCurrent(employeeId),
    queryFn: ({ signal }) =>
      getCurrentEmployeeSalary(employeeId, undefined, { signal }),
    enabled: Boolean(employeeId) && enabled,
    staleTime: ORG_LIST_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
}

export function useEmployeeSalaryHistoryQuery(
  employeeId: string,
  params: ListEmployeeSalaryHistoryQueryParams,
  enabled = true,
) {
  return useQuery({
    queryKey: employeeKeys.salaryHistory(employeeId, params),
    queryFn: ({ signal }) =>
      getEmployeeSalaryHistory(employeeId, params, { signal }),
    enabled: Boolean(employeeId) && enabled,
    staleTime: ORG_LIST_STALE_TIME_MS,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  });
}

export function useEmployeeMetadataForSalaryQuery(
  employeeId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: employeeKeys.detail(employeeId),
    queryFn: ({ signal }) => getEmployeeById(employeeId, { signal }),
    enabled: Boolean(employeeId) && enabled,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
    retry: false,
  });
}
