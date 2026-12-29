"use client";

import * as React from "react";
import {
  AlertCircle,
  Download,
  File,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Mail,
  RefreshCw,
  Trash2,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import {
  getEmployeeFullName,
  getEmployeeInitials,
} from "@/features/hr/employees/directoryHelpers";
import {
  DOCUMENT_CATEGORY_OPTIONS,
  filterDocumentsByCategory,
  formatDocumentFileSize,
  formatDocumentUploadedDate,
  formatEmploymentStatusLabel,
  getDocumentCategoryLabel,
  getDocumentFileKind,
  getMimeDisplayLabel,
} from "@/features/hr/employees/documentVaultHelpers";
import type {
  Employee,
  EmployeeDocumentCategory,
  EmployeeDocumentItem,
} from "@/features/hr/employees/types";

export interface StoredDocumentsSectionProps {
  selectedEmployee: Employee | null;
  selectedEmployeeId: string;
  documents: EmployeeDocumentItem[];
  totalDocsCount: number;
  docPage: number;
  totalDocPages: number;
  onDocPageChange: (page: number) => void;
  categoryFilter: EmployeeDocumentCategory | "ALL";
  onCategoryFilterChange: (category: EmployeeDocumentCategory | "ALL") => void;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  errorMessage?: string;
  onRetry: () => void;
  canUploadOrDelete: boolean;
  downloadingDocId: string | null;
  onDownload: (doc: EmployeeDocumentItem) => void;
  deleteTarget: EmployeeDocumentItem | null;
  isDeleting: boolean;
  onRequestDelete: (doc: EmployeeDocumentItem) => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onMobileOpenDirectory?: () => void;
}

function DocumentTypeIcon({
  mimeType,
  fileName,
}: {
  mimeType: string;
  fileName: string;
}) {
  const kind = getDocumentFileKind(mimeType, fileName);
  if (kind === "pdf") {
    return (
      <div className="h-8 w-8 rounded-md bg-rose-500/10 text-rose-600 flex items-center justify-center shrink-0">
        <FileText className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  }
  if (kind === "image") {
    return (
      <div className="h-8 w-8 rounded-md bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
        <ImageIcon className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  }
  return (
    <div className="h-8 w-8 rounded-md bg-muted text-muted-foreground flex items-center justify-center shrink-0">
      <File className="h-4 w-4" aria-hidden="true" />
    </div>
  );
}

type EmployeeWithOptionalLabels = Employee & {
  departmentName?: string | null;
  designationName?: string | null;
};

export function StoredDocumentsSection({
  selectedEmployee,
  selectedEmployeeId,
  documents,
  totalDocsCount,
  docPage,
  totalDocPages,
  onDocPageChange,
  categoryFilter,
  onCategoryFilterChange,
  isLoading,
  isFetching,
  isError,
  errorMessage,
  onRetry,
  canUploadOrDelete,
  downloadingDocId,
  onDownload,
  deleteTarget,
  isDeleting,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
  onMobileOpenDirectory,
}: StoredDocumentsSectionProps) {
  const filteredDocuments = React.useMemo(
    () => filterDocumentsByCategory(documents, categoryFilter),
    [documents, categoryFilter],
  );

  // Empty State #1: No employee selected
  if (!selectedEmployeeId || !selectedEmployee) {
    return (
      <Card className="border-border bg-card shadow-sm px-6 py-16 text-center">
        <div className="max-w-md mx-auto space-y-4">
          <div className="h-14 w-14 rounded-xl bg-primary/10 text-primary flex items-center justify-center mx-auto ring-8 ring-primary/5">
            <FolderOpen className="h-7 w-7" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-foreground">
              Select an employee
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Choose an employee from the list to view and manage their documents.
            </p>
            <p className="text-xs text-muted-foreground pt-1">
              Access employment documents, KYC records, tax forms, contracts, and payslips.
            </p>
          </div>
          {onMobileOpenDirectory && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onMobileOpenDirectory}
              className="md:hidden h-9 text-xs gap-1.5"
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              Browse Employees
            </Button>
          )}
        </div>
      </Card>
    );
  }

  const empWithLabels = selectedEmployee as EmployeeWithOptionalLabels;
  const fullName = getEmployeeFullName(
    selectedEmployee.firstName,
    selectedEmployee.lastName,
  );
  const statusLabel = formatEmploymentStatusLabel(
    selectedEmployee.employmentStatus,
  );

  return (
    <>
      {/* Selected Employee Context Summary */}
      <Card className="border-border bg-card shadow-sm px-5 py-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="h-11 w-11 rounded-full bg-primary/10 text-primary text-sm font-bold flex items-center justify-center shrink-0 ring-4 ring-primary/5">
              {getEmployeeInitials(
                selectedEmployee.firstName,
                selectedEmployee.lastName,
              )}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-foreground truncate">
                  {fullName}
                </h2>
                <span className="text-xs font-mono text-muted-foreground bg-muted/70 px-2 py-0.5 rounded">
                  {selectedEmployee.employeeCode}
                </span>
                {statusLabel && (
                  <Badge variant="outline" className="text-[11px] font-semibold">
                    {statusLabel}
                  </Badge>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Mail className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="font-medium">{selectedEmployee.workEmail}</span>
                </span>
                {empWithLabels.departmentName && (
                  <span className="font-medium">&middot; {empWithLabels.departmentName}</span>
                )}
                {empWithLabels.designationName && (
                  <span>&middot; {empWithLabels.designationName}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
            <span className="text-xs font-semibold text-muted-foreground bg-muted/60 px-3 py-1.5 rounded-md">
              {totalDocsCount.toLocaleString()}{" "}
              {totalDocsCount === 1 ? "Document" : "Documents"}
            </span>
          </div>
        </div>
      </Card>

      {/* Stored Documents List / Table */}
      <Card className="border-border bg-card shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-muted/10">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-foreground">
              Stored Documents
            </h3>
            {isFetching && !isLoading && (
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-muted-foreground"
                aria-hidden="true"
              />
            )}
          </div>

          <div className="w-full sm:w-56">
            <Select
              aria-label="Filter documents by category"
              value={categoryFilter}
              onChange={(e) =>
                onCategoryFilterChange(
                  e.target.value as EmployeeDocumentCategory | "ALL",
                )
              }
              className="h-9 text-xs"
            >
              <option value="ALL">All Categories</option>
              {DOCUMENT_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {isLoading ? (
          <div className="p-4 sm:p-5 space-y-3" aria-busy="true">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-4 py-2 animate-pulse"
              >
                <div className="flex items-center gap-3">
                  <div className="h-8 w-8 rounded-md bg-muted" />
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-44 rounded bg-muted" />
                    <div className="h-3 w-28 rounded bg-muted/70" />
                  </div>
                </div>
                <div className="h-8 w-24 rounded bg-muted" />
              </div>
            ))}
          </div>
        ) : isError ? (
          /* Empty/Error State #5: Document loading failure */
          <div className="px-6 py-12 text-center space-y-3">
            <AlertCircle
              className="h-6 w-6 text-destructive mx-auto"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">
                Unable to load documents
              </p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                {errorMessage ||
                  "We could not retrieve documents for this employee. Try again."}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onRetry}
              className="h-8 text-xs gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </Button>
          </div>
        ) : documents.length === 0 ? (
          categoryFilter !== "ALL" ? (
            /* Empty State #4 (server-side filtered): No documents match selected category */
            <div className="px-6 py-12 text-center space-y-2.5">
              <p className="text-sm font-semibold text-foreground">
                No documents match this category
              </p>
              <p className="text-xs text-muted-foreground">
                No stored files match category{" "}
                <span className="font-medium text-foreground">
                  {getDocumentCategoryLabel(categoryFilter)}
                </span>
                .
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onCategoryFilterChange("ALL")}
                className="h-8 text-xs"
              >
                Show all categories
              </Button>
            </div>
          ) : (
            /* Empty State #2: Selected employee has no documents */
            <div className="px-6 py-12 text-center space-y-2">
              <div className="h-10 w-10 rounded-full bg-muted/60 text-muted-foreground flex items-center justify-center mx-auto">
                <FolderOpen className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-foreground">
                No documents stored yet
              </p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                {canUploadOrDelete
                  ? `Use the upload area above to add ${fullName}'s ID proofs, contracts, tax forms, or salary slips.`
                  : `No documents have been uploaded for ${fullName} yet.`}
              </p>
            </div>
          )
        ) : filteredDocuments.length === 0 ? (
          /* Empty State #4: No documents match current filter */
          <div className="px-6 py-12 text-center space-y-2.5">
            <p className="text-sm font-semibold text-foreground">
              No documents match this category
            </p>
            <p className="text-xs text-muted-foreground">
              No stored files match category{" "}
              <span className="font-medium text-foreground">
                {getDocumentCategoryLabel(categoryFilter)}
              </span>
              .
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onCategoryFilterChange("ALL")}
              className="h-8 text-xs"
            >
              Show all categories
            </Button>
          </div>
        ) : (
          <>
            {/* Desktop / Tablet Compact Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border/60 bg-muted/20 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="py-3 pl-5 pr-3">Document</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3">Size</th>
                    <th className="py-3 px-3">Uploaded</th>
                    <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50 text-xs">
                  {filteredDocuments.map((doc) => {
                    const isDownloading = downloadingDocId === doc.id;
                    return (
                      <tr
                        key={doc.id}
                        className="hover:bg-muted/30 transition-colors"
                      >
                        <td className="py-3.5 pl-5 pr-3 max-w-[300px]">
                          <div className="flex items-center gap-3 min-w-0">
                            <DocumentTypeIcon
                              mimeType={doc.mimeType}
                              fileName={doc.originalFileName}
                            />
                            <div className="min-w-0">
                              <p
                                className="text-sm font-semibold text-foreground truncate"
                                title={doc.originalFileName}
                              >
                                {doc.originalFileName}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {getMimeDisplayLabel(
                                  doc.mimeType,
                                  doc.originalFileName,
                                )}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <Badge
                            variant="secondary"
                            className="text-[11px] font-semibold"
                          >
                            {getDocumentCategoryLabel(doc.category)}
                          </Badge>
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap text-muted-foreground tabular-nums font-medium">
                          {formatDocumentFileSize(doc.fileSize)}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap text-muted-foreground">
                          {formatDocumentUploadedDate(doc.createdAt)}
                        </td>
                        <td className="py-3.5 pl-3 pr-5 whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isDownloading}
                              onClick={() => onDownload(doc)}
                              className="h-8 px-3 text-xs gap-1.5"
                              aria-label={`Download ${doc.originalFileName}`}
                            >
                              {isDownloading ? (
                                <Loader2
                                  className="h-3.5 w-3.5 animate-spin"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Download
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              )}
                              Download
                            </Button>
                            {canUploadOrDelete && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => onRequestDelete(doc)}
                                className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                aria-label={`Delete ${doc.originalFileName}`}
                                title="Delete document"
                              >
                                <Trash2
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Single-Column Touch-Friendly Cards */}
            <div className="sm:hidden divide-y divide-border/50">
              {filteredDocuments.map((doc) => {
                const isDownloading = downloadingDocId === doc.id;
                return (
                  <div key={doc.id} className="p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      <DocumentTypeIcon
                        mimeType={doc.mimeType}
                        fileName={doc.originalFileName}
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs font-semibold text-foreground break-words">
                          {doc.originalFileName}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                          <Badge
                            variant="secondary"
                            className="text-[10px] font-medium"
                          >
                            {getDocumentCategoryLabel(doc.category)}
                          </Badge>
                          <span>
                            {getMimeDisplayLabel(
                              doc.mimeType,
                              doc.originalFileName,
                            )}
                          </span>
                          <span>&middot;</span>
                          <span>{formatDocumentFileSize(doc.fileSize)}</span>
                          <span>&middot;</span>
                          <span>{formatDocumentUploadedDate(doc.createdAt)}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isDownloading}
                        onClick={() => onDownload(doc)}
                        className="h-9 flex-1 text-xs gap-1.5"
                      >
                        {isDownloading ? (
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Download
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        )}
                        Download
                      </Button>
                      {canUploadOrDelete && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onRequestDelete(doc)}
                          className="h-9 px-3 text-xs text-destructive border-destructive/30 hover:bg-destructive/10 gap-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {totalDocPages > 1 && (
              <div className="px-5 py-3 border-t border-border/60 bg-muted/20 flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-medium">
                  Page {docPage} of {totalDocPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={docPage <= 1}
                    onClick={() => onDocPageChange(Math.max(1, docPage - 1))}
                    className="h-7 px-3 text-xs"
                  >
                    Prev
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={docPage >= totalDocPages}
                    onClick={() =>
                      onDocPageChange(Math.min(totalDocPages, docPage + 1))
                    }
                    className="h-7 px-3 text-xs"
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={onCancelDelete}
        disableClose={isDeleting}
        title="Delete Employee Document"
        description="This action permanently removes the file from the employee's document vault."
      >
        {deleteTarget && (
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-muted/20 p-3 flex items-center gap-3">
              <DocumentTypeIcon
                mimeType={deleteTarget.mimeType}
                fileName={deleteTarget.originalFileName}
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground truncate">
                  {deleteTarget.originalFileName}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {getDocumentCategoryLabel(deleteTarget.category)} &middot;{" "}
                  {formatDocumentFileSize(deleteTarget.fileSize)}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isDeleting}
                onClick={onCancelDelete}
                className="h-9 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={isDeleting}
                onClick={onConfirmDelete}
                className="h-9 text-xs gap-1.5"
              >
                {isDeleting ? (
                  <>
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete Document
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
