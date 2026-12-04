"use client";

import * as React from "react";
import {
  keepPreviousData,
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  FileArchive,
  Upload,
  Download,
  Trash2,
  RefreshCw,
  FileText,
  Search,
  Loader2,
  UserCheck,
} from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import {
  listEmployees,
  listEmployeeDocuments,
  uploadEmployeeDocument,
  getEmployeeDocumentDownloadUrl,
  deleteEmployeeDocument,
} from "@/features/hr/employees/employeesService";
import type { EmployeeDocumentCategory } from "@/features/hr/employees/types";
import { EMPLOYEE_DOCUMENT_CATEGORIES } from "@/schemas/employee.schema";

function formatBytes(bytes: number) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB"];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(1)} ${units[idx]}`;
}

export default function EmployeeDocumentsPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canUploadOrDelete = hasPermission("employees.edit");

  const [empPage, setEmpPage] = React.useState(1);
  const [empSearch, setEmpSearch] = React.useState("");
  const handleEmpSearchSettled = React.useCallback(() => {
    setEmpPage(1);
  }, []);
  const [debouncedEmpSearch] = useDebouncedValue(
    empSearch,
    ORG_SEARCH_DEBOUNCE_MS,
    { normalize: normalizeSearchTerm, onSettledChange: handleEmpSearchSettled },
  );
  const [selectedEmployeeId, setSelectedEmployeeId] =
    React.useState<string>("");
  const [category, setCategory] =
    React.useState<EmployeeDocumentCategory>("ID_PROOF");
  const [file, setFile] = React.useState<File | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const { data: empRes, isLoading: loadingEmps } = useQuery({
    queryKey: ["employees-for-docs", debouncedEmpSearch, empPage],
    queryFn: ({ signal }) =>
      listEmployees(
        {
          search: debouncedEmpSearch || undefined,
          page: empPage,
          limit: 50,
        },
        { signal },
      ),
    staleTime: ORG_LIST_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  });
  const employees = React.useMemo(() => empRes?.data || [], [empRes?.data]);
  const totalEmployeesCount = empRes?.meta.total ?? employees.length;
  const totalEmpPages = empRes?.meta.totalPages ?? 1;

  React.useEffect(() => {
    if (!selectedEmployeeId && employees.length > 0) {
      setSelectedEmployeeId(employees[0].id);
    }
  }, [employees, selectedEmployeeId]);

  const filteredEmployees = employees;

  const selectedEmployee =
    employees.find((e) => e.id === selectedEmployeeId) || null;

  const {
    data: docsRes,
    isLoading: loadingDocs,
    refetch: refetchDocs,
    isFetching,
  } = useQuery({
    queryKey: ["employee-documents", selectedEmployeeId],
    queryFn: () => listEmployeeDocuments(selectedEmployeeId, { limit: 50 }),
    enabled: Boolean(selectedEmployeeId),
  });
  const documents = docsRes?.data || [];

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!selectedEmployeeId || !file) {
        throw new Error(
          "Select an employee and a PDF, JPEG, or PNG file first.",
        );
      }
      if (file.size > 10 * 1024 * 1024) {
        throw new Error("File size exceeds 10 MB limit.");
      }
      return uploadEmployeeDocument(selectedEmployeeId, file, category);
    },
    onSuccess: () => {
      toast.success("Document uploaded to encrypted storage");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      queryClient.invalidateQueries({
        queryKey: ["employee-documents", selectedEmployeeId],
      });
    },
    onError: (err: unknown) => {
      toast.error("Upload failed", { description: getErrorMessage(err) });
    },
  });

  const handleDownload = async (docId: string) => {
    if (!selectedEmployeeId) return;
    try {
      const url = await getEmployeeDocumentDownloadUrl(
        selectedEmployeeId,
        docId,
      );
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err: unknown) {
      toast.error("Failed to generate download link", {
        description: getErrorMessage(err),
      });
    }
  };

  const handleDelete = async (docId: string, fileName: string) => {
    if (!selectedEmployeeId) return;
    if (!confirm(`Delete document "${fileName}"?`)) return;
    try {
      await deleteEmployeeDocument(selectedEmployeeId, docId);
      toast.success("Document removed");
      refetchDocs();
    } catch (err: unknown) {
      toast.error("Delete failed", { description: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <FileArchive className="h-6 w-6 text-indigo-600" />
            Employee Documents Vault
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Upload, verify, and retrieve employee KYC IDs, offer letters,
            contracts, tax forms, and payslips (PDF/JPEG/PNG up to 10MB).
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => refetchDocs()}
          disabled={!selectedEmployeeId || isFetching}
          className="gap-1.5"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
          />
          Refresh Vault
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left column: Employee selector */}
        <Card className="border-border">
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-indigo-600" />
              Staff ({totalEmployeesCount.toLocaleString()})
            </CardTitle>
            <div className="relative mt-2">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Filter staff by name or code..."
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
                className="pl-8 h-8 text-xs"
              />
            </div>
            {totalEmpPages > 1 && (
              <div className="flex items-center justify-between text-[11px] text-muted-foreground mt-2">
                <span>
                  Page {empPage} of {totalEmpPages}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={empPage <= 1}
                    onClick={() => setEmpPage((p) => Math.max(1, p - 1))}
                    className="h-6 px-2 text-[11px]"
                  >
                    Prev
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={empPage >= totalEmpPages}
                    onClick={() =>
                      setEmpPage((p) => Math.min(totalEmpPages, p + 1))
                    }
                    className="h-6 px-2 text-[11px]"
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </CardHeader>
          <CardContent className="pt-3 max-h-[520px] overflow-y-auto space-y-1.5">
            {loadingEmps ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin inline mr-1.5" />{" "}
                Loading staff...
              </div>
            ) : filteredEmployees.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                No staff matched.
              </div>
            ) : (
              filteredEmployees.map((emp) => {
                const active = emp.id === selectedEmployeeId;
                return (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => setSelectedEmployeeId(emp.id)}
                    className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                      active
                        ? "border-indigo-500 bg-indigo-500/10"
                        : "border-border/60 hover:bg-muted/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground truncate">
                        {emp.firstName} {emp.lastName}
                      </span>
                      <Badge
                        variant="outline"
                        className="text-[10px] font-mono shrink-0"
                      >
                        {emp.employeeCode}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                      {emp.workEmail}
                    </p>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Right column: Upload & Document List */}
        <div className="lg:col-span-2 space-y-5">
          {canUploadOrDelete && selectedEmployee && (
            <Card className="border-indigo-500/20 bg-indigo-500/5">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Upload className="h-4 w-4 text-indigo-600" />
                  Upload Document for {selectedEmployee.firstName}{" "}
                  {selectedEmployee.lastName}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    uploadMutation.mutate();
                  }}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
                >
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Document Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) =>
                        setCategory(e.target.value as EmployeeDocumentCategory)
                      }
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
                    >
                      {EMPLOYEE_DOCUMENT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c.replace(/_/g, " ")}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      File (PDF, PNG, JPG &le; 10MB)
                    </label>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/pdf,image/jpeg,image/png"
                      onChange={(e) => setFile(e.target.files?.[0] || null)}
                      className="block w-full text-xs text-muted-foreground file:mr-2 file:py-1.5 file:px-3 file:rounded-md file:border file:border-input file:text-xs file:font-medium file:bg-background hover:file:bg-accent"
                    />
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!file || uploadMutation.isPending}
                    className="gap-1.5"
                  >
                    {uploadMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    Upload File
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card className="border-border overflow-hidden">
            <CardHeader className="pb-3 border-b border-border/50">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <FileText className="h-4 w-4 text-indigo-600" />
                  Stored Documents
                  {selectedEmployee
                    ? ` — ${selectedEmployee.employeeCode}`
                    : ""}
                </CardTitle>
                <Badge variant="secondary">{documents.length} Files</Badge>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {loadingDocs ? (
                <div className="py-10 text-center text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin inline mr-1.5" />{" "}
                  Loading documents...
                </div>
              ) : documents.length === 0 ? (
                <div className="py-12 text-center text-xs text-muted-foreground">
                  No documents uploaded for this employee yet.
                </div>
              ) : (
                <div className="divide-y divide-border/60">
                  {documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-muted/20"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-foreground truncate">
                            {doc.originalFileName}
                          </span>
                          <Badge variant="info" className="text-[10px]">
                            {doc.category}
                          </Badge>
                        </div>
                        <div className="text-[11px] text-muted-foreground flex items-center gap-3">
                          <span>{doc.mimeType}</span>
                          <span>{formatBytes(doc.fileSize)}</span>
                          <span>
                            Uploaded{" "}
                            {new Date(doc.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDownload(doc.id)}
                          className="h-7 px-2.5 text-xs gap-1"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download
                        </Button>
                        {canUploadOrDelete && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              handleDelete(doc.id, doc.originalFileName)
                            }
                            className="h-7 px-2 text-rose-600"
                            title="Delete document"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
