"use client";

import * as React from "react";
import {
  AlertCircle,
  FileText,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  DOCUMENT_CATEGORY_OPTIONS,
  canSubmitDocumentUpload,
  formatDocumentFileSize,
  getDocumentFileKind,
  validateEmployeeDocumentFile,
} from "@/features/hr/employees/documentVaultHelpers";
import type { EmployeeDocumentCategory } from "@/features/hr/employees/types";
import { cn } from "@/utils/cn";

export interface DocumentUploadZoneProps {
  employeeId: string;
  employeeName: string;
  file: File | null;
  category: EmployeeDocumentCategory | "";
  isUploading: boolean;
  onFileChange: (file: File | null) => void;
  onCategoryChange: (category: EmployeeDocumentCategory | "") => void;
  onSubmit: () => void;
}

export function DocumentUploadZone({
  employeeId,
  employeeName,
  file,
  category,
  isUploading,
  onFileChange,
  onCategoryChange,
  onSubmit,
}: DocumentUploadZoneProps) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [isDragActive, setIsDragActive] = React.useState(false);
  const [validationError, setValidationError] = React.useState<string | null>(
    null,
  );

  // Reset inline error when target employee changes or file is cleared externally
  React.useEffect(() => {
    setValidationError(null);
    if (!file && fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [employeeId, file]);

  const handleSelectedFile = (candidate: File | null | undefined) => {
    if (!candidate) return;
    const result = validateEmployeeDocumentFile(candidate);
    if (!result.valid) {
      setValidationError(result.error);
      onFileChange(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setValidationError(null);
    onFileChange(candidate);
  };

  const handleClearFile = () => {
    setValidationError(null);
    onFileChange(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    if (isUploading) return;
    const dropped = e.dataTransfer.files?.[0] || null;
    handleSelectedFile(dropped);
  };

  const isSubmitEnabled = canSubmitDocumentUpload({
    employeeId,
    file,
    category,
    isUploading,
  });

  const selectedKind = file
    ? getDocumentFileKind(file.type, file.name)
    : "file";

  return (
    <Card className="border-border bg-card shadow-sm p-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!isSubmitEnabled) return;
          onSubmit();
        }}
        className="space-y-4"
        aria-busy={isUploading}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Upload Document
            </h2>
            <p className="text-xs text-muted-foreground">
              Add a new file to{" "}
              <span className="font-semibold text-foreground">{employeeName}</span>
              &apos;s encrypted vault.
            </p>
          </div>
          <span className="text-xs text-muted-foreground font-medium">
            PDF, JPEG, PNG &middot; Max 10 MB
          </span>
        </div>

        {/* Drag-and-drop & Browse zone */}
        <input
          ref={fileInputRef}
          type="file"
          accept={ALLOWED_DOCUMENT_MIME_TYPES.join(",")}
          disabled={isUploading}
          onChange={(e) => handleSelectedFile(e.target.files?.[0])}
          className="sr-only"
          aria-label="Choose document file"
        />

        {!file ? (
          <div
            onDragEnter={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!isUploading) setIsDragActive(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!isUploading) setIsDragActive(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDragActive(false);
            }}
            onDrop={handleDrop}
            className={cn(
              "rounded-lg border border-dashed px-4 py-6 text-center transition-colors",
              isDragActive
                ? "border-primary bg-primary/5"
                : "border-border bg-muted/20 hover:border-muted-foreground/40",
            )}
          >
            <div className="flex flex-col items-center gap-2.5">
              <div className="h-10 w-10 rounded-full bg-background border border-border flex items-center justify-center text-muted-foreground">
                <Upload className="h-4.5 w-4.5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">
                  Drag and drop a file here, or browse from your computer
                </p>
                <p className="text-xs text-muted-foreground">
                  Supported formats: PDF, JPEG, PNG up to 10 MB
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="mt-1 h-9 text-xs"
              >
                Browse Files
              </Button>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-muted/20 px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-md bg-background border border-border flex items-center justify-center text-primary shrink-0">
                {selectedKind === "image" ? (
                  <ImageIcon className="h-4.5 w-4.5" aria-hidden="true" />
                ) : (
                  <FileText className="h-4.5 w-4.5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <p
                  className="text-sm font-bold text-foreground truncate"
                  title={file.name}
                >
                  {file.name}
                </p>
                <p className="text-xs text-muted-foreground font-medium">
                  {formatDocumentFileSize(file.size)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="h-8 px-3 text-xs gap-1.5"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Replace
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isUploading}
                onClick={handleClearFile}
                className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                aria-label="Remove selected file"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}

        {validationError && (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 flex items-center gap-2 text-xs text-destructive"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{validationError}</span>
          </div>
        )}

        {/* Aligned Category selector + Upload button */}
        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1 min-w-0">
            <Select
              label="Document Category"
              required
              disabled={isUploading}
              value={category}
              onChange={(e) =>
                onCategoryChange(e.target.value as EmployeeDocumentCategory | "")
              }
              className="h-9 text-xs"
            >
              <option value="">Select document category...</option>
              {DOCUMENT_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>

          <Button
            type="submit"
            disabled={!isSubmitEnabled}
            className="h-9 px-4 text-xs gap-1.5 shrink-0 w-full sm:w-auto"
          >
            {isUploading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Uploading...
              </>
            ) : (
              <>
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Upload Document
              </>
            )}
          </Button>
        </div>

        {isUploading && (
          <div className="space-y-1">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full w-2/3 rounded-full bg-primary animate-pulse" />
            </div>
            <p className="text-[11px] text-muted-foreground">
              Encrypting and uploading document to vault storage...
            </p>
          </div>
        )}
      </form>
    </Card>
  );
}
