import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const readSrc = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

const {
  FORWARDING_IP_HEADERS,
  isIpAllowedByAllowlist,
  isLoopbackOrPrivateIp,
  normalizeIpAddress,
  resolveForwardedClientIp,
} = await import("../src/lib/proxy/clientIp.ts");

test("1. Approved office IP (IPv4 and IPv4-mapped IPv6) is allowed", () => {
  const officeAllowlist = ["122.161.64.85"];

  assert.equal(
    isIpAllowedByAllowlist(
      resolveForwardedClientIp(new Headers({ "x-forwarded-for": "122.161.64.85" })),
      officeAllowlist,
    ),
    true,
  );

  assert.equal(
    isIpAllowedByAllowlist(
      resolveForwardedClientIp(
        new Headers({ "x-forwarded-for": "::ffff:122.161.64.85" }),
      ),
      officeAllowlist,
    ),
    true,
  );

  assert.equal(
    isIpAllowedByAllowlist("122.161.64.85", ["122.161.64.0/24"]),
    true,
  );
});

test("2. Unapproved public IP is blocked", () => {
  const officeAllowlist = ["122.161.64.85", "122.161.65.0/24"];

  const unapprovedIp = resolveForwardedClientIp(
    new Headers({ "x-forwarded-for": "203.0.113.50" }),
  );
  assert.equal(unapprovedIp, "203.0.113.50");
  assert.equal(isIpAllowedByAllowlist(unapprovedIp, officeAllowlist), false);
});

test("3. Localhost/proxy IP (::ffff:127.0.0.1, 127.0.0.1, ::1) is identified as loopback and blocked against office IP allowlist", () => {
  const officeAllowlist = ["122.161.64.85"];

  for (const proxyIp of ["::ffff:127.0.0.1", "127.0.0.1", "::1"]) {
    const normalized = normalizeIpAddress(proxyIp);
    assert.ok(normalized);
    assert.equal(isLoopbackOrPrivateIp(normalized), true);
    assert.equal(isIpAllowedByAllowlist(normalized, officeAllowlist), false);
  }
});

test("4. Spoofed forwarding headers (leftmost X-Forwarded-For, X-Real-IP, Forwarded, CF-Connecting-IP, injection) are rejected", () => {
  const officeAllowlist = ["122.161.64.85"];

  // Client outside office spoofs leftmost X-Forwarded-For: 122.161.64.85,
  // while upstream Nginx appends real client IP 203.0.113.77 on the right.
  const spoofedXffHeaders = new Headers({
    "x-forwarded-for": "122.161.64.85, 203.0.113.77",
  });
  const resolvedFromXff = resolveForwardedClientIp(spoofedXffHeaders, {
    trustedUpstreamHops: 1,
  });
  assert.equal(resolvedFromXff, "203.0.113.77");
  assert.equal(isIpAllowedByAllowlist(resolvedFromXff, officeAllowlist), false);

  // Spoofed CF-Connecting-IP / True-Client-IP / Forwarded / X-Real-IP ignored when untrusted
  const spoofedAltHeaders = new Headers({
    "cf-connecting-ip": "122.161.64.85",
    "true-client-ip": "122.161.64.85",
    "x-real-ip": "122.161.64.85",
    forwarded: "for=122.161.64.85",
  });
  assert.equal(resolveForwardedClientIp(spoofedAltHeaders), null);

  // When an upstream proxy (e.g. Nginx) explicitly overwrites X-Real-IP and trustXRealIp=true,
  // X-Real-IP overrides spoofed X-Forwarded-For chains cleanly.
  const nginxHeaders = new Headers({
    "x-forwarded-for": "122.161.64.85, 198.51.100.44",
    "x-real-ip": "198.51.100.44",
  });
  assert.equal(
    resolveForwardedClientIp(nginxHeaders, { trustXRealIp: true }),
    "198.51.100.44",
  );

  // Malformed or invalid IP values fail closed
  assert.equal(normalizeIpAddress("122.161.64.85 evil"), null);
  assert.equal(normalizeIpAddress("not-an-ip"), null);
});

test("5. IPv4 and IPv4-mapped IPv6 addresses normalize consistently and proxy route strips forwarding headers", () => {
  assert.equal(normalizeIpAddress("122.161.64.85"), "122.161.64.85");
  assert.equal(normalizeIpAddress("::ffff:122.161.64.85"), "122.161.64.85");
  assert.equal(normalizeIpAddress("::FFFF:122.161.64.85"), "122.161.64.85");
  assert.equal(normalizeIpAddress("[::ffff:122.161.64.85]:8443"), "122.161.64.85");
  assert.equal(normalizeIpAddress("122.161.64.85:54321"), "122.161.64.85");
  assert.equal(normalizeIpAddress("::ffff:127.0.0.1"), "127.0.0.1");
  assert.equal(normalizeIpAddress("2001:db8::1"), "2001:db8::1");

  const routeSrc = readSrc("src/app/api/[[...path]]/route.ts");
  assert.ok(routeSrc.includes("FORWARDING_IP_HEADERS"));
  assert.ok(routeSrc.includes("STRIP_FORWARDING_HEADERS.has(lower)"));
  assert.ok(routeSrc.includes("resolveForwardedClientIp("));
  assert.ok(FORWARDING_IP_HEADERS.includes("x-forwarded-for"));
  assert.ok(FORWARDING_IP_HEADERS.includes("x-real-ip"));
  assert.ok(FORWARDING_IP_HEADERS.includes("forwarded"));
});
