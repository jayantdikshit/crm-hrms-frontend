import { EMPLOYEE_DOCUMENT_CATEGORIES } from "@/schemas/employee.schema";
import type {
  EmployeeDocumentCategory,
  EmployeeDocumentItem,
  EmploymentStatus,
} from "@/features/hr/employees/types";

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
] as const;

export const ALLOWED_DOCUMENT_EXTENSIONS = [
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
] as const;

export const MAX_DOCUMENT_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const DOCUMENT_CATEGORY_LABELS: Record<
  EmployeeDocumentCategory,
  string
> = {
  ID_PROOF: "ID Proof",
  RESUME: "Resume / CV",
  ADDRESS_PROOF: "Address Proof",
  EDUCATION_CERTIFICATE: "Education Certificate",
  EXPERIENCE_LETTER: "Experience Letter",
  OFFER_LETTER: "Offer Letter",
  CERTIFICATE: "Certificate",
  CONTRACT: "Employment Contract",
  SALARY_SLIP: "Salary Slip",
  TAX_DOCUMENT: "Tax Document",
  OTHER: "Other Document",
};

/**
 * Formats a backend document category cleanly for display without ever
 * substituting a hardcoded default or overriding the server category.
 */
export function getDocumentCategoryLabel(category: string): string {
  if (category in DOCUMENT_CATEGORY_LABELS) {
    return DOCUMENT_CATEGORY_LABELS[category as EmployeeDocumentCategory];
  }
  const normalized = category.trim();
  if (!normalized) return "Uncategorized";
  return normalized
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export const DOCUMENT_CATEGORY_OPTIONS: ReadonlyArray<{
  value: EmployeeDocumentCategory;
  label: string;
}> = EMPLOYEE_DOCUMENT_CATEGORIES.map((category) => ({
  value: category,
  label: getDocumentCategoryLabel(category),
}));

export type DocumentFileKind = "pdf" | "image" | "file";

export function getDocumentFileKind(
  mimeType?: string | null,
  fileName?: string | null,
): DocumentFileKind {
  const mime = (mimeType || "").toLowerCase();
  if (mime === "application/pdf") return "pdf";
  if (mime.startsWith("image/")) return "image";

  const lowerName = (fileName || "").toLowerCase();
  if (lowerName.endsWith(".pdf")) return "pdf";
  if (
    lowerName.endsWith(".jpg") ||
    lowerName.endsWith(".jpeg") ||
    lowerName.endsWith(".png")
  ) {
    return "image";
  }
  return "file";
}

export function getMimeDisplayLabel(
  mimeType?: string | null,
  fileName?: string | null,
): string {
  const mime = (mimeType || "").toLowerCase();
  if (mime === "application/pdf") return "PDF";
  if (mime === "image/jpeg" || mime === "image/jpg") return "JPEG";
  if (mime === "image/png") return "PNG";
  const ext = (fileName || "").split(".").pop()?.trim().toUpperCase();
  return ext && ext.length <= 5 ? ext : "FILE";
}

export function formatDocumentFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${idx === 0 ? Math.round(value) : value.toFixed(1)} ${units[idx]}`;
}

const UPLOAD_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function formatDocumentUploadedDate(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return UPLOAD_DATE_FORMATTER.format(parsed);
}

export interface DocumentFileValidationResult {
  valid: boolean;
  error: string | null;
}

/**
 * Validates file type (PDF, JPEG, PNG) and max size (10 MB) prior to upload.
 */
export function validateEmployeeDocumentFile(
  file: Pick<File, "name" | "type" | "size"> | null | undefined,
): DocumentFileValidationResult {
  if (!file) {
    return { valid: false, error: "Select a PDF, JPEG, or PNG file to upload." };
  }

  const mime = (file.type || "").trim().toLowerCase();
  const lowerName = (file.name || "").trim().toLowerCase();
  const hasAllowedExtension = ALLOWED_DOCUMENT_EXTENSIONS.some((ext) =>
    lowerName.endsWith(ext),
  );
  const isAllowedMime = (ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(
    mime,
  );

  // When the browser reports a MIME type, enforce the allowlist strictly;
  // fall back to extension check only when MIME type is omitted by the OS.
  if (mime ? !isAllowedMime : !hasAllowedExtension) {
    return {
      valid: false,
      error: "Unsupported file format. Only PDF, JPEG, and PNG files are allowed.",
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      valid: false,
      error: "Selected file appears empty. Choose a valid non-empty file.",
    };
  }

  if (file.size > MAX_DOCUMENT_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: "File exceeds the 10 MB maximum size limit.",
    };
  }

  return { valid: true, error: null };
}

export function canSubmitDocumentUpload(params: {
  employeeId: string;
  file: Pick<File, "name" | "type" | "size"> | null;
  category: EmployeeDocumentCategory | "";
  isUploading: boolean;
}): boolean {
  if (params.isUploading || !params.employeeId || !params.category) {
    return false;
  }
  return validateEmployeeDocumentFile(params.file).valid;
}

export function filterDocumentsByCategory(
  documents: EmployeeDocumentItem[],
  categoryFilter: EmployeeDocumentCategory | "ALL",
): EmployeeDocumentItem[] {
  if (categoryFilter === "ALL") return documents;
  return documents.filter((doc) => doc.category === categoryFilter);
}

export function formatEmploymentStatusLabel(
  status?: EmploymentStatus | null,
): string {
  if (!status) return "";
  return status
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
