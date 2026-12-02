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
