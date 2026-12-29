"use client";

import * as React from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { FileArchive, RefreshCw, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import {
  ORG_SEARCH_DEBOUNCE_MS,
  normalizeSearchTerm,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import { ORG_LIST_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  deleteEmployeeDocument,
  employeeKeys,
  getEmployeeDocumentDownloadUrl,
  invalidateEmployeeDocumentQueries,
  listEmployeeDocuments,
  listEmployees,
  uploadEmployeeDocument,
} from "@/features/hr/employees/employeesService";
import { getEmployeeFullName } from "@/features/hr/employees/directoryHelpers";
import { validateEmployeeDocumentFile } from "@/features/hr/employees/documentVaultHelpers";
import { DocumentEmployeeDirectory } from "@/features/hr/employees/components/documents/DocumentEmployeeDirectory";
import { DocumentUploadZone } from "@/features/hr/employees/components/documents/DocumentUploadZone";
import { StoredDocumentsSection } from "@/features/hr/employees/components/documents/StoredDocumentsSection";
import type {
  Employee,
  EmployeeDocumentCategory,
  EmployeeDocumentItem,
} from "@/features/hr/employees/types";

const DIRECTORY_PAGE_SIZE = 15;
const DOCUMENTS_PAGE_SIZE = 50;

export default function EmployeeDocumentsPage() {
  const { user, hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canViewEmployees = hasPermission("employees.view");
  const canUploadOrDelete = hasPermission("employees.edit");

  const [empPage, setEmpPage] = React.useState(1);
  const [empSearch, setEmpSearch] = React.useState("");
  const handleEmpSearchSettled = React.useCallback(() => {
    setEmpPage(1);
  }, []);
  const [debouncedEmpSearch] = useDebouncedValue(
    empSearch,
    ORG_SEARCH_DEBOUNCE_MS,
    {
      normalize: normalizeSearchTerm,
      onSettledChange: handleEmpSearchSettled,
    },
  );

  const [selectedEmployeeId, setSelectedEmployeeId] =
    React.useState<string>("");
  const [selectedEmployeeSnapshot, setSelectedEmployeeSnapshot] =
    React.useState<Employee | null>(null);
  const [mobilePickerOpen, setMobilePickerOpen] = React.useState(true);

  const [category, setCategory] = React.useState<
    EmployeeDocumentCategory | ""
  >("");
  const [file, setFile] = React.useState<File | null>(null);

  const [docPage, setDocPage] = React.useState(1);
  const [categoryFilter, setCategoryFilter] = React.useState<
    EmployeeDocumentCategory | "ALL"
  >("ALL");
  const [downloadingDocId, setDownloadingDocId] = React.useState<string | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] =
    React.useState<EmployeeDocumentItem | null>(null);

  const {
    data: empRes,
    isLoading: loadingEmps,
    isFetching: fetchingEmps,
    isError: empError,
    error: empErrObj,
    refetch: refetchEmps,
  } = useQuery({
    queryKey: ["employees-for-docs", user?.id ?? null, debouncedEmpSearch, empPage],
    queryFn: ({ signal }) =>
      listEmployees(
        {
          search: debouncedEmpSearch || undefined,
          page: empPage,
          limit: DIRECTORY_PAGE_SIZE,
        },
        { signal },
      ),
    staleTime: ORG_LIST_STALE_TIME_MS,
    enabled: canViewEmployees,
    placeholderData: keepPreviousData,
  });

  const employees = React.useMemo(() => empRes?.data || [], [empRes?.data]);
  const totalEmployeesCount = empRes?.meta.total ?? employees.length;
  const totalEmpPages = empRes?.meta.totalPages ?? 1;
  const directoryHeaderLabel = `Staff (${totalEmployeesCount.toLocaleString()})`;

  const selectedEmployee = React.useMemo(() => {
    if (!selectedEmployeeId) return null;
    return (
      employees.find((emp) => emp.id === selectedEmployeeId) ||
      selectedEmployeeSnapshot
    );
  }, [employees, selectedEmployeeId, selectedEmployeeSnapshot]);

  const docQueryParams = React.useMemo(
    () => ({
      page: docPage,
      limit: DOCUMENTS_PAGE_SIZE,
      ...(categoryFilter !== "ALL" ? { category: categoryFilter } : {}),
    }),
    [docPage, categoryFilter],
  );

  const {
    data: docsRes,
    isLoading: loadingDocs,
    isError: docsError,
    error: docsErrObj,
    refetch: refetchDocs,
    isFetching: fetchingDocs,
  } = useQuery({
    queryKey: employeeKeys.documents(selectedEmployeeId, docQueryParams),
    queryFn: ({ signal }) =>
      listEmployeeDocuments(selectedEmployeeId, docQueryParams, { signal }),
    enabled: Boolean(selectedEmployeeId) && canViewEmployees,
    staleTime: ORG_LIST_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });

  const documents = docsRes?.data || [];
  const totalDocsCount = docsRes?.meta.total ?? documents.length;
  const totalDocPages = docsRes?.meta.totalPages ?? 1;

  React.useEffect(() => {
    if (
      !loadingDocs &&
      !docsError &&
      totalDocPages >= 1 &&
      docPage > totalDocPages
    ) {
      setDocPage(totalDocPages);
    }
  }, [loadingDocs, docsError, totalDocPages, docPage]);

  const handleCategoryFilterChange = React.useCallback(
    (next: EmployeeDocumentCategory | "ALL") => {
      setCategoryFilter(next);
      setDocPage(1);
    },
    [],
  );

  const handleSelectEmployee = React.useCallback(
    (emp: Employee) => {
      if (emp.id !== selectedEmployeeId) {
        setSelectedEmployeeId(emp.id);
        setFile(null);
        setCategory("");
        setCategoryFilter("ALL");
        setDocPage(1);
        setDeleteTarget(null);
      }
      setSelectedEmployeeSnapshot(emp);
      setMobilePickerOpen(false);
    },
    [selectedEmployeeId],
  );

  const handleClearSearch = React.useCallback(() => {
    setEmpSearch("");
    setEmpPage(1);
  }, []);

  const uploadMutation = useMutation({
    mutationFn: async (vars: {
      employeeId: string;
      uploadFile: File;
      uploadCategory: EmployeeDocumentCategory;
    }) => {
      const check = validateEmployeeDocumentFile(vars.uploadFile);
      if (!check.valid) {
        throw new Error(check.error || "Invalid document file.");
      }
      return uploadEmployeeDocument(
        vars.employeeId,
        vars.uploadFile,
        vars.uploadCategory,
      );
    },
    onSuccess: async (_uploaded, vars) => {
      toast.success("Document uploaded to encrypted storage");
      setFile(null);
      setCategory("");
      setDocPage(1);
      await invalidateEmployeeDocumentQueries(queryClient, vars.employeeId);
    },
    onError: (err: unknown) => {
      toast.error("Upload failed", { description: getErrorMessage(err) });
    },
  });

  const handleUploadSubmit = () => {
    if (!selectedEmployeeId || !file || !category || uploadMutation.isPending) {
      return;
    }
    uploadMutation.mutate({
      employeeId: selectedEmployeeId,
      uploadFile: file,
      uploadCategory: category,
    });
  };

  const handleDownload = async (doc: EmployeeDocumentItem) => {
    if (!selectedEmployeeId || downloadingDocId === doc.id) return;
    setDownloadingDocId(doc.id);
    try {
      const url = await getEmployeeDocumentDownloadUrl(
        selectedEmployeeId,
        doc.id,
      );
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err: unknown) {
      toast.error("Failed to generate download link", {
        description: getErrorMessage(err),
      });
    } finally {
      setDownloadingDocId((prev) => (prev === doc.id ? null : prev));
    }
  };

  const deleteMutation = useMutation({
    mutationFn: async (vars: { employeeId: string; documentId: string }) => {
      await deleteEmployeeDocument(vars.employeeId, vars.documentId);
    },
    onSuccess: async (_data, vars) => {
      toast.success("Document removed");
      setDeleteTarget(null);
      await invalidateEmployeeDocumentQueries(queryClient, vars.employeeId);
    },
    onError: (err: unknown) => {
      toast.error("Delete failed", { description: getErrorMessage(err) });
    },
  });

  const handleConfirmDelete = () => {
    if (!selectedEmployeeId || !deleteTarget || deleteMutation.isPending) {
      return;
    }
    deleteMutation.mutate({
      employeeId: selectedEmployeeId,
      documentId: deleteTarget.id,
    });
  };

  if (!canViewEmployees) {
    return (
      <Card className="p-8 text-center space-y-2 border-border bg-card">
        <ShieldAlert
          className="h-6 w-6 text-amber-600 mx-auto"
          aria-hidden="true"
        />
        <h1 className="text-base font-semibold text-foreground">
          Access Restricted
        </h1>
        <p className="text-xs text-muted-foreground">
          You need <code>employees.view</code> permission to access the Employee
          Documents Vault.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4 pb-10">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <FileArchive
              className="h-5 w-5 text-primary shrink-0"
              aria-hidden="true"
            />
            Employee Documents Vault
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage KYC records, employment contracts, tax forms, and payslips
            per employee.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void refetchDocs()}
          disabled={!selectedEmployeeId || fetchingDocs}
          className="h-9 text-xs gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${fetchingDocs ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh Vault
        </Button>
      </div>

      {/* Responsive Split Workspace: Compact Directory + Main Document Workspace */}
      <div className="grid grid-cols-1 md:grid-cols-[280px_minmax(0,1fr)] lg:grid-cols-[320px_minmax(0,1fr)] gap-4 items-start">
        <DocumentEmployeeDirectory
          employees={employees}
          totalEmployeesCount={totalEmployeesCount}
          headerLabel={directoryHeaderLabel}
          empPage={empPage}
          totalEmpPages={totalEmpPages}
          onPageChange={setEmpPage}
          searchValue={empSearch}
          onSearchChange={setEmpSearch}
          onClearSearch={handleClearSearch}
          isLoading={loadingEmps}
          isFetching={fetchingEmps}
          isError={empError}
          errorMessage={
            empError ? getErrorMessage(empErrObj, "Request failed") : undefined
          }
          onRetry={() => void refetchEmps()}
          selectedEmployeeId={selectedEmployeeId}
          selectedEmployee={selectedEmployee}
          onSelectEmployee={handleSelectEmployee}
          mobilePickerOpen={mobilePickerOpen}
          onMobilePickerOpenChange={setMobilePickerOpen}
        />

        <div className="min-w-0 space-y-4">
          {canUploadOrDelete && selectedEmployee && (
            <DocumentUploadZone
              employeeId={selectedEmployee.id}
              employeeName={getEmployeeFullName(
                selectedEmployee.firstName,
                selectedEmployee.lastName,
              )}
              file={file}
              category={category}
              isUploading={uploadMutation.isPending}
              onFileChange={setFile}
              onCategoryChange={setCategory}
              onSubmit={handleUploadSubmit}
            />
          )}

          <StoredDocumentsSection
            selectedEmployee={selectedEmployee}
            selectedEmployeeId={selectedEmployeeId}
            documents={documents}
            totalDocsCount={totalDocsCount}
            docPage={docPage}
            totalDocPages={totalDocPages}
            onDocPageChange={setDocPage}
            categoryFilter={categoryFilter}
            onCategoryFilterChange={handleCategoryFilterChange}
            isLoading={loadingDocs}
            isFetching={fetchingDocs}
            isError={docsError}
            errorMessage={
              docsError
                ? getErrorMessage(docsErrObj, "Unable to load employee documents.")
                : undefined
            }
            onRetry={() => void refetchDocs()}
            canUploadOrDelete={canUploadOrDelete}
            downloadingDocId={downloadingDocId}
            onDownload={handleDownload}
            deleteTarget={deleteTarget}
            isDeleting={deleteMutation.isPending}
            onRequestDelete={setDeleteTarget}
            onCancelDelete={() => setDeleteTarget(null)}
            onConfirmDelete={handleConfirmDelete}
            onMobileOpenDirectory={() => setMobilePickerOpen(true)}
          />
        </div>
      </div>
    </div>
  );
}
