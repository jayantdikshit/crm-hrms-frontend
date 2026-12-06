"use client";

import * as React from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  FolderOpen,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ESS_VISIBLE_DOCUMENT_CATEGORIES,
  formatDocumentCategoryLabel,
  formatDocumentDisplayName,
  formatDocumentFileSize,
  formatDocumentFileType,
  formatProfileDate,
  getDocumentCategoryBadgeVariant,
  mapMyDocumentsError,
  MY_DOCUMENTS_DEFAULT_LIMIT,
} from "@/features/employee-profile/services/employeeProfileService";
import {
  useMyDocumentDownload,
  useMyEmployeeDocuments,
} from "@/features/employee-profile/hooks/useMyEmployeeDocuments";
import type { EssVisibleDocumentCategory } from "@/features/employee-profile/types/employeeProfile.types";

export interface MyDocumentsSectionProps {
  /**
   * Only fetch own documents once the user is confirmed to have a linked employee profile.
   */
  enabled?: boolean;
}

function DocumentsSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading your documents"
      className="space-y-3"
    >
      <span className="sr-only">Loading your documents…</span>
      {[0, 1, 2].map((idx) => (
        <div
          key={idx}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border/70 p-4"
        >
          <div className="space-y-2 flex-1">
            <div className="flex items-center gap-2">
              <div className="h-4 w-48 animate-pulse rounded bg-muted" />
              <div className="h-5 w-24 animate-pulse rounded-full bg-muted" />
            </div>
            <div className="h-3.5 w-56 animate-pulse rounded bg-muted" />
          </div>
          <div className="h-8 w-28 animate-pulse rounded-md bg-muted shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function MyDocumentsSection({
  enabled = true,
}: MyDocumentsSectionProps) {
  const [page, setPage] = React.useState(1);
  const [categoryFilter, setCategoryFilter] = React.useState<
    EssVisibleDocumentCategory | ""
  >("");

  const queryParams = React.useMemo(
    () => ({
      page,
      limit: MY_DOCUMENTS_DEFAULT_LIMIT,
      ...(categoryFilter ? { category: categoryFilter } : {}),
    }),
    [page, categoryFilter],
  );

  const {
    data,
    isLoading,
    isFetching,
    isPlaceholderData,
    isError,
    error,
    refetch,
  } = useMyEmployeeDocuments(queryParams, { enabled });

  const { downloadingDocId, downloadDocument } = useMyDocumentDownload();

  const documents = data?.data ?? [];
  const meta = data?.meta;
  const totalCount = meta?.total ?? 0;
  const totalPages = meta?.totalPages ?? 0;
  const currentPage = meta?.page ?? page;
  const hasPreviousPage = meta?.hasPreviousPage ?? currentPage > 1;
  const hasNextPage =
    meta?.hasNextPage ?? (totalPages > 0 && currentPage < totalPages);

  const mappedError = isError ? mapMyDocumentsError(error) : null;

  const handleCategoryChange = (value: string) => {
    setCategoryFilter(value as EssVisibleDocumentCategory | "");
    setPage(1);
  };

  return (
    <Card className="border-border" aria-labelledby="my-documents-heading">
      <CardHeader className="pb-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <CardTitle
              id="my-documents-heading"
              className="text-base font-semibold flex items-center gap-2"
            >
              <FileText
                className="h-4 w-4 text-primary shrink-0"
                aria-hidden="true"
              />
              <span>My Documents</span>
              {meta !== undefined && !mappedError && (
                <Badge variant="secondary" className="text-xs font-medium">
                  {totalCount}
                </Badge>
              )}
            </CardTitle>
            <CardDescription className="text-xs">
              Verified employment letters, contracts, certificates, tax forms,
              and onboarding documents available for secure download.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="ess-document-category-filter" className="sr-only">
              Filter by document category
            </label>
            <select
              id="ess-document-category-filter"
              value={categoryFilter}
              onChange={(e) => handleCategoryChange(e.target.value)}
              disabled={isLoading && !data}
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">All Categories</option>
              {ESS_VISIBLE_DOCUMENT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {formatDocumentCategoryLabel(category)}
                </option>
              ))}
            </select>

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isFetching}
              onClick={() => void refetch()}
              className="h-8 gap-1.5 text-xs"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Refresh
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {isLoading && !data ? (
          <DocumentsSkeleton />
        ) : mappedError ? (
          <div
            role="alert"
            aria-live="assertive"
            className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="h-4 w-4 text-destructive shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-destructive">
                  {mappedError.title}
                </p>
                <p className="text-xs text-foreground/80">
                  {mappedError.message}
                </p>
              </div>
            </div>
            {mappedError.canRetry && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isFetching}
                onClick={() => void refetch()}
                className="gap-1.5 shrink-0 self-start sm:self-center"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                Try Again
              </Button>
            )}
          </div>
        ) : documents.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-6 text-center space-y-2">
            <FolderOpen
              className="h-8 w-8 text-muted-foreground/70 mx-auto"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-foreground">
              {categoryFilter
                ? `No ${formatDocumentCategoryLabel(categoryFilter)} documents found`
                : "No documents available yet"}
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              {categoryFilter
                ? "Try selecting All Categories to view your other available employment and onboarding documents."
                : "Your approved onboarding uploads and HR-issued letters, contracts, or tax forms will appear here once added."}
            </p>
            {categoryFilter && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => handleCategoryChange("")}
                className="mt-1 text-xs"
              >
                Show All Categories
              </Button>
            )}
          </div>
        ) : (
          <>
            <ul className="divide-y divide-border rounded-lg border border-border overflow-hidden">
              {documents.map((doc) => {
                const isDownloadingThis = downloadingDocId === doc.id;
                const categoryLabel = formatDocumentCategoryLabel(doc.category);
                const categoryVariant = getDocumentCategoryBadgeVariant(
                  doc.category,
                );
                const displayName = formatDocumentDisplayName(
                  doc.originalFileName,
                  doc.category,
                );
                const fileTypeLabel = formatDocumentFileType(
                  doc.mimeType,
                  doc.originalFileName,
                );
                const fileSizeLabel = formatDocumentFileSize(doc.fileSize);
                const uploadedDateLabel = formatProfileDate(doc.createdAt);

                return (
                  <li
                    key={doc.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-card hover:bg-muted/30 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          title={doc.originalFileName}
                          className="text-sm font-medium text-foreground truncate max-w-full"
                        >
                          {displayName}
                        </span>
                        <Badge
                          variant={categoryVariant}
                          className="text-[11px] shrink-0"
                        >
                          {categoryLabel}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{fileTypeLabel}</span>
                        <span aria-hidden="true">&bull;</span>
                        <span>{fileSizeLabel}</span>
                        <span aria-hidden="true">&bull;</span>
                        <span>Added {uploadedDateLabel}</span>
                        {displayName !== doc.originalFileName && (
                          <>
                            <span aria-hidden="true">&bull;</span>
                            <span
                              title={doc.originalFileName}
                              className="font-mono text-[11px] text-muted-foreground/85 truncate max-w-[260px]"
                            >
                              {doc.originalFileName}
                            </span>
                          </>
                        )}
                      </p>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isDownloadingThis}
                      onClick={() => void downloadDocument(doc.id)}
                      title={`Download ${doc.originalFileName}`}
                      aria-label={`Download ${displayName} (${doc.originalFileName})`}
                      className="gap-1.5 text-xs shrink-0 self-start sm:self-center"
                    >
                      {isDownloadingThis ? (
                        <>
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                          />
                          <span>Preparing…</span>
                        </>
                      ) : (
                        <>
                          <Download
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Download</span>
                        </>
                      )}
                    </Button>
                  </li>
                );
              })}
            </ul>

            {totalPages > 1 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs text-muted-foreground">
                <span>
                  Page {currentPage} of {totalPages} &bull; {totalCount}{" "}
                  {totalCount === 1 ? "document" : "documents"}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!hasPreviousPage || isPlaceholderData}
                    onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                    className="h-8 gap-1 text-xs"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!hasNextPage || isPlaceholderData}
                    onClick={() => setPage((prev) => prev + 1)}
                    className="h-8 gap-1 text-xs"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
