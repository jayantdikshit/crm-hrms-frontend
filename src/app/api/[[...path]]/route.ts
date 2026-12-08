import { NextRequest, NextResponse } from "next/server";
import {
  FORWARDING_IP_HEADERS,
  resolveForwardedClientIp,
} from "@/lib/proxy/clientIp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_BACKEND_ORIGIN = "http://127.0.0.1:3000";

const STRIP_FORWARDING_HEADERS = new Set<string>(FORWARDING_IP_HEADERS);

const HOP_BY_HOP_REQUEST_HEADERS = new Set([
  "host",
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "content-length",
]);

const STRIP_RESPONSE_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "content-encoding",
  "content-length",
  "set-cookie",
]);

function resolveBackendOrigin(): string {
  const configured =
    process.env.BACKEND_INTERNAL_URL || process.env.NEXT_PUBLIC_BACKEND_ORIGIN;
  if (configured && configured.trim()) {
    return configured.trim().replace(/\/+$/, "");
  }
  return DEFAULT_BACKEND_ORIGIN;
}

function isConnectionRefusedError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const errObj = err as {
    code?: string;
    cause?: { code?: string; errors?: Array<{ code?: string }> };
    errors?: Array<{ code?: string }>;
  };
  if (errObj.code === "ECONNREFUSED") return true;
  if (errObj.cause?.code === "ECONNREFUSED") return true;
  if (errObj.errors?.some((e) => e?.code === "ECONNREFUSED")) return true;
  if (errObj.cause?.errors?.some((e) => e?.code === "ECONNREFUSED")) return true;
  return false;
}

function parsePositiveIntEnv(raw: string | undefined, fallback: number): number {
  if (!raw || !raw.trim()) return fallback;
  const parsed = Number(raw.trim());
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : fallback;
}

function copyRequestHeaders(
  req: NextRequest,
  targetUrl: string,
): Headers {
  const headers = new Headers();
  req.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (
      !HOP_BY_HOP_REQUEST_HEADERS.has(lower) &&
      !STRIP_FORWARDING_HEADERS.has(lower)
    ) {
      headers.set(key, value);
    }
  });

  // Resolve and normalize client IP cleanly without trusting arbitrary multi-hop
  // spoofed leftmost X-Forwarded-For values.
  const trustedUpstreamHops = parsePositiveIntEnv(
    process.env.PROXY_TRUSTED_UPSTREAM_HOPS,
    1,
  );
  const trustXRealIp =
    (process.env.PROXY_TRUST_X_REAL_IP ?? "").trim().toLowerCase() === "true";

  const clientIp = resolveForwardedClientIp(req.headers, {
    trustedUpstreamHops,
    trustXRealIp,
  });

  if (clientIp) {
    headers.set("x-forwarded-for", clientIp);
  }

  if (
    process.env.NODE_ENV === "development" &&
    req.nextUrl.pathname.startsWith("/api/v1/attendance")
  ) {
    const outgoingXff = headers.get("x-forwarded-for");
    console.info("[API Proxy][IP-Diag]", {
      path: req.nextUrl.pathname,
      incomingXForwardedFor: req.headers.get("x-forwarded-for"),
      incomingXRealIp: req.headers.get("x-real-ip"),
      remoteAddressAvailable: false,
      resolvedClientIp: clientIp,
      outgoingXForwardedFor: outgoingXff,
      forwardedHeaderOmitted: outgoingXff === null,
      proxyDestination: targetUrl,
    });
  }

  return headers;
}

function copyResponseHeaders(upstream: Response): Headers {
  const headers = new Headers();
  upstream.headers.forEach((value, key) => {
    if (!STRIP_RESPONSE_HEADERS.has(key.toLowerCase())) {
      headers.append(key, value);
    }
  });

  // Preserve multi-cookie Set-Cookie headers verbatim (access_token, refresh_token, csrf_token)
  const headersWithCookies = upstream.headers as Headers & {
    getSetCookie?: () => string[];
  };
  const setCookies =
    typeof headersWithCookies.getSetCookie === "function"
      ? headersWithCookies.getSetCookie()
      : [];

  if (setCookies.length > 0) {
    for (const cookie of setCookies) {
      headers.append("set-cookie", cookie);
    }
  } else {
    const rawSetCookie = upstream.headers.get("set-cookie");
    if (rawSetCookie) {
      headers.append("set-cookie", rawSetCookie);
    }
  }

  return headers;
}

async function fetchWithTransientRetry(
  url: string,
  init: RequestInit,
  allowRetry: boolean,
): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (err) {
    if (allowRetry && isConnectionRefusedError(err)) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      return await fetch(url, init);
    }
    throw err;
  }
}

async function proxyRequest(req: NextRequest): Promise<NextResponse> {
  const origin = resolveBackendOrigin();
  const targetUrl = `${origin}${req.nextUrl.pathname}${req.nextUrl.search}`;
  const method = req.method.toUpperCase();
  const headers = copyRequestHeaders(req, targetUrl);

  const hasBody = method !== "GET" && method !== "HEAD";
  const body = hasBody ? await req.arrayBuffer() : undefined;

  try {
    const upstream = await fetchWithTransientRetry(
      targetUrl,
      {
        method,
        headers,
        body: body && body.byteLength > 0 ? body : undefined,
        redirect: "manual",
        cache: "no-store",
      },
      !hasBody,
    );

    const resHeaders = copyResponseHeaders(upstream);

    if (upstream.status === 204 || upstream.status === 304 || method === "HEAD") {
      return new NextResponse(null, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: resHeaders,
      });
    }

    return new NextResponse(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: resHeaders,
    });
  } catch (err) {
    const refused = isConnectionRefusedError(err);
    console.warn(
      `[API Proxy] ${method} ${targetUrl} unavailable:`,
      refused ? "ECONNREFUSED (backend not ready yet)" : String(err),
    );
    return NextResponse.json(
      {
        success: false,
        error: {
          code: refused ? "BACKEND_UNAVAILABLE" : "PROXY_ERROR",
          message: refused
            ? "Backend API server on port 3000 is starting or unavailable. Please retry in a moment."
            : "Failed to reach backend API server.",
        },
      },
      { status: 503 },
    );
  }
}

export async function GET(req: NextRequest) {
  return proxyRequest(req);
}

export async function POST(req: NextRequest) {
  return proxyRequest(req);
}

export async function PUT(req: NextRequest) {
  return proxyRequest(req);
}

export async function PATCH(req: NextRequest) {
  return proxyRequest(req);
}

export async function DELETE(req: NextRequest) {
  return proxyRequest(req);
}

export async function OPTIONS(req: NextRequest) {
  return proxyRequest(req);
}

export async function HEAD(req: NextRequest) {
  return proxyRequest(req);
}
