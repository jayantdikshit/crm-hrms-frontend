import { ApiError } from "@/lib/error/apiError";

interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
  timeoutMs?: number;
}

const DEFAULT_TENANT_ID = process.env.NEXT_PUBLIC_TENANT_ID || "demo";

const REFRESH_LOCK_NAME = "crm_hrms_auth_refresh";

let refreshPromise: Promise<boolean> | null = null;

async function performRefreshFetch(): Promise<boolean> {
  try {
    const res = await fetch("/api/v1/auth/refresh", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Tenant-Id": DEFAULT_TENANT_ID,
      },
      credentials: "include",
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function runRefreshWithCrossTabLock(): Promise<boolean> {
  if (
    typeof navigator !== "undefined" &&
    navigator.locks &&
    typeof navigator.locks.request === "function"
  ) {
    return navigator.locks.request(REFRESH_LOCK_NAME, () => performRefreshFetch());
  }
  return performRefreshFetch();
}

/**
 * Single-flight refresh lock shared within the current tab via `refreshPromise`
 * and serialized across same-origin browser tabs via the Web Locks API (`crm_hrms_auth_refresh`)
 * when available, falling back to the in-tab lock in SSR or unsupported browsers.
 */
export async function executeRefresh(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = runRefreshWithCrossTabLock().finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

/**
 * Enterprise typed fetch wrapper compliant with v3.1.0 specifications:
 * - Credentials: "include" for HttpOnly cookies
 * - Tenant isolation header: X-Tenant-Id
 * - Automatic CSRF header derivation
 * - Silent 401 token refresh queue
 * - Timeout handling
 * - Normalized ApiError output
 */
export async function apiClient<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const {
    params,
    timeoutMs = 15000,
    headers,
    signal: externalSignal,
    ...customConfig
  } = options;

  let url: string;
  if (endpoint.startsWith("http")) {
    url = endpoint;
  } else {
    const cleanEndpoint = endpoint.replace(/^\//, "");
    // In NestJS backend, deals, tasks, activities, products, quotes use @Controller('...') without URI v1
    const isUnversioned = /^(deals|tasks|activities|products|quotes)(\/|$)/.test(cleanEndpoint);
    const prefix = isUnversioned ? "/api" : "/api/v1";
    url = `${prefix}/${cleanEndpoint}`;
  }

  if (params) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        searchParams.append(key, String(value));
      }
    });
    const queryString = searchParams.toString();
    if (queryString) {
      url += (url.includes("?") ? "&" : "?") + queryString;
    }
  }

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutId);
      const abortErr = new Error("Request aborted");
      abortErr.name = "AbortError";
      throw abortErr;
    }
    externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }

  const requestHeaders = new Headers(headers);
  if (!requestHeaders.has("Content-Type") && !(customConfig.body instanceof FormData)) {
    requestHeaders.set("Content-Type", "application/json");
  }
  requestHeaders.set("Accept", "application/json");
  requestHeaders.set("X-Tenant-Id", DEFAULT_TENANT_ID);

  // If in browser and csrf token cookie is accessible or needed:
  if (typeof document !== "undefined") {
    const csrfMatch = document.cookie.match(/csrf-token=([^;]+)/);
    if (csrfMatch) {
      requestHeaders.set("X-CSRF-Token", decodeURIComponent(csrfMatch[1]));
    }
  }

  try {
    const response = await fetch(url, {
      ...customConfig,
      headers: requestHeaders,
      credentials: "include",
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    // Handle no-content responses
    if (response.status === 204) {
      return {} as T;
    }

    // 401 Unauthorized interceptor: Attempt silent token refresh once
    let activeResponse = response;
    const isAuthEndpoint = /\/auth\/(login|refresh|logout)/.test(endpoint);
    if (response.status === 401 && !isAuthEndpoint) {
      const refreshed = await executeRefresh();
      if (refreshed) {
        if (typeof document !== "undefined") {
          const csrfMatch = document.cookie.match(/csrf-token=([^;]+)/);
          if (csrfMatch) {
            requestHeaders.set("X-CSRF-Token", decodeURIComponent(csrfMatch[1]));
          }
        }
        const retryRes = await fetch(url, {
          ...customConfig,
          headers: requestHeaders,
          credentials: "include",
          signal: controller.signal,
        });
        if (retryRes.status === 204) {
          return {} as T;
        }
        activeResponse = retryRes;
      } else {
        // Session expired and cannot be refreshed: Redirect to login if on browser
        if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
          const redirectPath = encodeURIComponent(window.location.pathname + window.location.search);
          window.location.href = `/login?redirectTo=${redirectPath}`;
        }
      }
    }

    const contentType = activeResponse.headers.get("content-type");
    const isJson = contentType && contentType.includes("application/json");
    const data = isJson ? await activeResponse.json() : await activeResponse.text();

    if (!activeResponse.ok) {
      let errorMsg: string | undefined;

      if (typeof data === "object" && data !== null) {
        if ("message" in data && data.message) {
          errorMsg = Array.isArray(data.message) ? data.message.join(", ") : String(data.message);
        } else if (data.error && typeof data.error === "object" && data.error.message) {
          errorMsg = Array.isArray(data.error.message) ? data.error.message.join(", ") : String(data.error.message);
        } else if (typeof data.error === "string") {
          errorMsg = data.error;
        }
      }

      if (!errorMsg) {
        errorMsg = activeResponse.statusText || "Request failed";
      }

      throw new ApiError({
        status: activeResponse.status,
        message: errorMsg,
        error: typeof data === "object" && data !== null ? data.error : undefined,
        details: data,
      });
    }

    return data as T;
  } catch (error: unknown) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (error instanceof Error && error.name === "AbortError") {
      if (externalSignal?.aborted && !timedOut) {
        throw error;
      }
      throw new ApiError({
        status: 408,
        message: `Request timed out after ${timeoutMs}ms`,
      });
    }

    throw new ApiError({
      status: 0,
      message: error instanceof Error ? error.message : "Network error occurred",
    });
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }
}
