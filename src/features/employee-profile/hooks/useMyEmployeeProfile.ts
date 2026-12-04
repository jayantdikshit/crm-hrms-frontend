"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { getErrorStatus } from "@/lib/error/apiError";
import { getMyEmployeeProfile } from "@/features/employee-profile/services/employeeProfileService";

export const MY_PROFILE_STALE_TIME_MS = 5 * 60 * 1000;

export const getMyEmployeeProfileQueryKey = (userId?: string | null) =>
  ["my-employee-profile", userId ?? null] as const;

export interface UseMyEmployeeProfileOptions {
  /**
   * When true, skips fetching unless the user has HRMS module access
   * (used by eligibility checks so CRM-only users do not trigger extra requests).
   */
  requireHrmsAccess?: boolean;
}

export function useMyEmployeeProfile(
  options: UseMyEmployeeProfileOptions = {},
) {
  const { requireHrmsAccess = false } = options;
  const { user, isAuthenticated, isLoading: isAuthLoading, hasHrmsAccess } =
    useAuth();

  const isEnabled = Boolean(
    isAuthenticated &&
      !isAuthLoading &&
      user?.id &&
      (!requireHrmsAccess || hasHrmsAccess),
  );

  return useQuery({
    queryKey: getMyEmployeeProfileQueryKey(user?.id),
    queryFn: ({ signal }) => getMyEmployeeProfile({ signal }),
    enabled: isEnabled,
    staleTime: MY_PROFILE_STALE_TIME_MS,
    refetchOnWindowFocus: false,
    retry: (failureCount, error: unknown) => {
      const status = getErrorStatus(error);
      if (status === 401 || status === 403 || status === 404) {
        return false;
      }
      return failureCount < 1;
    },
  });
}
