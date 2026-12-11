"use client";

import * as React from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { getErrorStatus } from "@/lib/error/apiError";
import {
  getMyDocumentDownloadUrl,
  listMyDocuments,
  mapDocumentDownloadError,
  normalizeListMyDocumentsParams,
} from "@/features/employee-profile/services/employeeProfileService";
import type { ListMyDocumentsQueryParams } from "@/features/employee-profile/types/employeeProfile.types";

export const MY_DOCUMENTS_STALE_TIME_MS = 2 * 60 * 1000;

export const getMyEmployeeDocumentsQueryKey = (
  userId?: string | null,
  params: ListMyDocumentsQueryParams = {},
) =>
  [
    "my-employee-documents",
    userId ?? null,
    normalizeListMyDocumentsParams(params),
  ] as const;

export interface UseMyEmployeeDocumentsOptions {
  enabled?: boolean;
}

export function useMyEmployeeDocuments(
  params: ListMyDocumentsQueryParams = {},
  options: UseMyEmployeeDocumentsOptions = {},
) {
  const { enabled = true } = options;
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const normalized = normalizeListMyDocumentsParams(params);

  const isEnabled = Boolean(
    isAuthenticated && !isAuthLoading && user?.id && enabled,
  );

  return useQuery({
    queryKey: getMyEmployeeDocumentsQueryKey(user?.id, normalized),
    queryFn: ({ signal }) => listMyDocuments(normalized, { signal }),
    enabled: isEnabled,
    placeholderData: keepPreviousData,
    staleTime: MY_DOCUMENTS_STALE_TIME_MS,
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

/**
 * Coordinates fresh on-demand signed download URL retrieval without caching
 * short-lived URLs in React Query or browser storage, while preventing
 * duplicate concurrent requests for the same document.
 */
export async function executeDocumentDownload(
  documentId: string,
  inFlightSet: Set<string>,
  fetchUrl: (id: string) => Promise<string> = getMyDocumentDownloadUrl,
  openUrl: (url: string) => void = (url) => {
    window.open(url, "_blank", "noopener,noreferrer");
  },
): Promise<{ started: boolean; error?: unknown }> {
  if (!documentId || inFlightSet.has(documentId)) {
    return { started: false };
  }

  inFlightSet.add(documentId);
  try {
    const signedUrl = await fetchUrl(documentId);
    openUrl(signedUrl);
    return { started: true };
  } catch (err: unknown) {
    return { started: true, error: err };
  } finally {
    inFlightSet.delete(documentId);
  }
}

export function useMyDocumentDownload() {
  const inFlightRef = React.useRef<Set<string>>(new Set());
  const [downloadingDocId, setDownloadingDocId] = React.useState<string | null>(
    null,
  );

  const downloadDocument = React.useCallback(async (documentId: string) => {
    if (!documentId || inFlightRef.current.has(documentId)) {
      return;
    }

    setDownloadingDocId(documentId);
    try {
      const result = await executeDocumentDownload(
        documentId,
        inFlightRef.current,
      );
      if (result.error) {
        const mapped = mapDocumentDownloadError(result.error);
        toast.error(mapped.title, { description: mapped.message });
      }
    } finally {
      setDownloadingDocId((current) =>
        current === documentId ? null : current,
      );
    }
  }, []);

  return {
    downloadingDocId,
    downloadDocument,
  };
}
