import * as net from "node:net";

/**
 * Headers that carry client/proxy IP metadata and must never be blindly
 * copied from untrusted incoming requests.
 */
export const FORWARDING_IP_HEADERS = [
  "x-forwarded-for",
  "x-real-ip",
  "forwarded",
  "cf-connecting-ip",
  "true-client-ip",
  "x-client-ip",
  "x-cluster-client-ip",
] as const;

export interface ProxyIpResolutionOptions {
  /**
   * Number of trusted reverse-proxy hops in front of Next.js (e.g. 1 when Nginx
   * sits in front of Next.js). Default 1 reads only the rightmost proxy-appended hop,
   * ignoring any client-spoofed leftmost entries in X-Forwarded-For.
   */
  trustedUpstreamHops?: number;
  /**
   * Whether an upstream reverse proxy (Nginx/ALB) overwrites `x-real-ip`.
   * Never enable unless an upstream proxy strips/overwrites `x-real-ip`.
   */
  trustXRealIp?: boolean;
}

const LOOPBACK_AND_PRIVATE_LIST = (() => {
  const list = new net.BlockList();
  list.addSubnet("127.0.0.0", 8, "ipv4");
  list.addSubnet("10.0.0.0", 8, "ipv4");
  list.addSubnet("172.16.0.0", 12, "ipv4");
  list.addSubnet("192.168.0.0", 16, "ipv4");
  list.addSubnet("169.254.0.0", 16, "ipv4");
  list.addAddress("::1", "ipv6");
  list.addSubnet("fc00::", 7, "ipv6");
  list.addSubnet("fe80::", 10, "ipv6");
  return list;
})();

/**
 * Normalizes an IPv4, IPv6, or IPv4-mapped IPv6 (`::ffff:x.x.x.x`) string,
 * stripping optional `[...]` brackets or IPv4 `:port` suffixes.
 * Returns `null` for malformed or non-IP values.
 */
export function normalizeIpAddress(rawIp: string | null | undefined): string | null {
  if (typeof rawIp !== "string") return null;
  let candidate = rawIp.trim();
  if (!candidate) return null;

  // Reject whitespace or control chars to prevent header-injection artifacts
  if (/[\r\n\s]/.test(candidate)) {
    return null;
  }

  // Strip bracketed IPv6 host notation (e.g. "[::ffff:122.161.64.85]:1234" or "[::1]")
  if (candidate.startsWith("[")) {
    const closeIdx = candidate.indexOf("]");
    if (closeIdx === -1) return null;
    candidate = candidate.slice(1, closeIdx);
  } else {
    // Strip trailing port on single IPv4 host:port strings (e.g. "122.161.64.85:44321")
    const firstColon = candidate.indexOf(":");
    const lastColon = candidate.lastIndexOf(":");
    if (firstColon !== -1 && firstColon === lastColon) {
      const maybeHost = candidate.slice(0, firstColon);
      const maybePort = candidate.slice(firstColon + 1);
      if (/^\d+$/.test(maybePort) && net.isIPv4(maybeHost)) {
        candidate = maybeHost;
      }
    }
  }

  // Normalize IPv4-mapped IPv6 prefix case-insensitively (`::ffff:x.x.x.x`)
  if (/^::ffff:/i.test(candidate)) {
    const mapped = candidate.slice(7);
    if (net.isIPv4(mapped)) {
      return mapped;
    }
  }

  // Strip IPv6 zone ID if present (e.g. fe80::1%eth0)
  const zoneIdx = candidate.indexOf("%");
  if (zoneIdx !== -1) {
    candidate = candidate.slice(0, zoneIdx);
  }

  return net.isIP(candidate) !== 0 ? candidate : null;
}

export function isLoopbackOrPrivateIp(ip: string | null | undefined): boolean {
  const normalized = normalizeIpAddress(ip);
  if (!normalized) return false;
  const family = net.isIPv6(normalized) ? "ipv6" : "ipv4";
  return LOOPBACK_AND_PRIVATE_LIST.check(normalized, family);
}

/**
 * Extracts the client IP safely from incoming Next.js request headers:
 * - Reads from the right end of `x-forwarded-for` based on `trustedUpstreamHops`
 *   so client-supplied leftmost spoofed IPs (`X-Forwarded-For: 122.161.64.85`) are ignored
 *   whenever an upstream proxy appends the real peer IP on the right.
 * - Optionally prefers `x-real-ip` ONLY when `trustXRealIp` is explicitly enabled.
 * - Normalizes IPv4-mapped IPv6 addresses (`::ffff:x.x.x.x` -> `x.x.x.x`).
 */
export function resolveForwardedClientIp(
  headers: Pick<Headers, "get">,
  options: ProxyIpResolutionOptions = {},
): string | null {
  const trustXRealIp = options.trustXRealIp ?? false;
  const rawHops = options.trustedUpstreamHops ?? 1;
  const trustedHops =
    Number.isInteger(rawHops) && rawHops >= 1 ? rawHops : 1;

  if (trustXRealIp) {
    const realIp = normalizeIpAddress(headers.get("x-real-ip"));
    if (realIp) {
      return realIp;
    }
  }

  const rawXff = headers.get("x-forwarded-for");
  if (!rawXff) {
    return null;
  }

  const parts = rawXff
    .split(",")
    .map((part) => normalizeIpAddress(part))
    .filter((ip): ip is string => Boolean(ip));

  if (parts.length === 0) {
    return null;
  }

  // Right-to-left hop selection: never pick arbitrary leftmost spoofed entries.
  const targetIndex = Math.max(0, parts.length - trustedHops);
  return parts[targetIndex] ?? null;
}

/**
 * Mirrors backend CIDR / exact IP allowlist check for normalized client IPs.
 */
export function isIpAllowedByAllowlist(
  clientIp: string | null | undefined,
  allowedIps: string[] = [],
): boolean {
  const cleanIp = normalizeIpAddress(clientIp);
  if (!cleanIp || !Array.isArray(allowedIps) || allowedIps.length === 0) {
    return false;
  }

  const blockList = new net.BlockList();
  let hasValidRule = false;

  for (const rawEntry of allowedIps) {
    if (typeof rawEntry !== "string") continue;
    const trimmed = rawEntry.trim();
    if (!trimmed) continue;

    if (trimmed.includes("/")) {
      const slashParts = trimmed.split("/");
      if (slashParts.length !== 2) continue;
      const subnet = normalizeIpAddress(slashParts[0]);
      const prefixStr = slashParts[1].trim();
      if (!subnet || !/^\d+$/.test(prefixStr)) continue;
      const prefix = Number(prefixStr);

      if (net.isIPv4(subnet) && prefix >= 0 && prefix <= 32) {
        blockList.addSubnet(subnet, prefix, "ipv4");
        hasValidRule = true;
      } else if (net.isIPv6(subnet) && prefix >= 0 && prefix <= 128) {
        blockList.addSubnet(subnet, prefix, "ipv6");
        hasValidRule = true;
      }
    } else {
      const normalizedEntry = normalizeIpAddress(trimmed);
      if (!normalizedEntry) continue;
      if (net.isIPv4(normalizedEntry)) {
        blockList.addAddress(normalizedEntry, "ipv4");
        hasValidRule = true;
      } else if (net.isIPv6(normalizedEntry)) {
        blockList.addAddress(normalizedEntry, "ipv6");
        hasValidRule = true;
      }
    }
  }

  if (!hasValidRule) {
    return false;
  }

  const family = net.isIPv6(cleanIp) ? "ipv6" : "ipv4";
  return blockList.check(cleanIp, family);
}
