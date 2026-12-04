export interface ApiErrorPayload {
  status: number;
  message: string;
  error?: string;
  details?: unknown;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly errorTitle?: string;
  public readonly details?: unknown;

  constructor(payload: ApiErrorPayload) {
    super(payload.message || "An unexpected API error occurred");
    this.name = "ApiError";
    this.status = payload.status;
    this.errorTitle = payload.error;
    this.details = payload.details;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export function getErrorStatus(error: unknown): number | undefined {
  if (error instanceof ApiError) {
    return error.status;
  }
  if (error && typeof error === "object" && "status" in error) {
    const status = (error as { status?: unknown }).status;
    return typeof status === "number" ? status : undefined;
  }
  return undefined;
}

export function getErrorMessage(
  error: unknown,
  fallback = "An unexpected error occurred",
): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (typeof error === "string" && error.trim()) {
    return error;
  }
  if (error && typeof error === "object") {
    const record = error as {
      message?: unknown;
      response?: { data?: { message?: unknown } };
    };
    const responseMsg = record.response?.data?.message;
    if (Array.isArray(responseMsg)) {
      return responseMsg.map(String).join(", ");
    }
    if (typeof responseMsg === "string" && responseMsg) {
      return responseMsg;
    }
    if (Array.isArray(record.message)) {
      return record.message.map(String).join(", ");
    }
    if (typeof record.message === "string" && record.message) {
      return record.message;
    }
  }
  return fallback;
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface MappedValidationErrors<TField extends string> {
  fieldErrors: Partial<Record<TField, string>>;
  hasFieldErrors: boolean;
  unmappedMessages: string[];
}

function normalizePath(rawPath: unknown): string {
  if (typeof rawPath === "string") {
    return rawPath.trim();
  }
  if (Array.isArray(rawPath)) {
    return rawPath
      .map((segment) => (typeof segment === "string" || typeof segment === "number" ? String(segment) : ""))
      .filter(Boolean)
      .join(".");
  }
  return "";
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function collectCandidateArrays(error: unknown): unknown[][] {
  const arrays: unknown[][] = [];
  if (!error || typeof error !== "object") {
    return arrays;
  }

  const root = error as Record<string, unknown>;

  if (Array.isArray(root.issues)) {
    arrays.push(root.issues);
  }

  const pushNested = (container: unknown) => {
    if (!container) return;
    if (Array.isArray(container)) {
      arrays.push(container);
      return;
    }
    if (!isObjectRecord(container)) return;
    if (Array.isArray(container.details)) arrays.push(container.details);
    if (Array.isArray(container.errors)) arrays.push(container.errors);
    if (Array.isArray(container.message)) arrays.push(container.message);
    if (isObjectRecord(container.error)) {
      if (Array.isArray(container.error.details)) arrays.push(container.error.details);
      if (Array.isArray(container.error.errors)) arrays.push(container.error.errors);
    }
  };

  pushNested(root.details);
  pushNested(root.error);
  if (isObjectRecord(root.response) && isObjectRecord(root.response.data)) {
    pushNested(root.response.data);
  }

  return arrays;
}

export function extractValidationIssues(error: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const candidateArrays = collectCandidateArrays(error);

  for (const list of candidateArrays) {
    for (const item of list) {
      if (!isObjectRecord(item)) continue;
      const path = normalizePath(item.path ?? item.field ?? item.property);
      const rawMessage = item.message;
      const message =
        typeof rawMessage === "string"
          ? rawMessage.trim()
          : Array.isArray(rawMessage)
            ? rawMessage.map(String).join(", ").trim()
            : "";

      if (message) {
        issues.push({ path, message });
      }
    }
  }

  return issues;
}

export function mapValidationIssuesToFields<TField extends string>(
  error: unknown,
  allowedFields: readonly TField[],
  formatMessage?: (field: TField, rawMessage: string) => string,
): MappedValidationErrors<TField> {
  const fieldSet = new Set<string>(allowedFields);
  const fieldErrors: Partial<Record<TField, string>> = {};
  const unmappedMessages: string[] = [];

  for (const issue of extractValidationIssues(error)) {
    const rootField = issue.path.split(".")[0]?.replace(/\[\d+\]$/, "") || "";
    if (rootField && fieldSet.has(rootField)) {
      const typedField = rootField as TField;
      if (!fieldErrors[typedField]) {
        fieldErrors[typedField] = formatMessage
          ? formatMessage(typedField, issue.message)
          : issue.message;
      }
    } else if (issue.message && !unmappedMessages.includes(issue.message)) {
      unmappedMessages.push(issue.message);
    }
  }

  return {
    fieldErrors,
    hasFieldErrors: Object.keys(fieldErrors).length > 0,
    unmappedMessages,
  };
}
