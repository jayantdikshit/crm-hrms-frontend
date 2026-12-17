import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

test("apiClient sends cookie credentials and attaches CSRF header on both authorized and refresh fetches", () => {
  const apiClientSource = fs.readFileSync(
    path.join(ROOT, "src/lib/api/apiClient.ts"),
    "utf8",
  );

  assert.match(
    apiClientSource,
    /async function performRefreshFetch[\s\S]*?attachCsrfHeader\(requestHeaders\)[\s\S]*?credentials:\s*"include"/,
  );
  assert.match(
    apiClientSource,
    /async function executeAuthorizedFetch[\s\S]*?attachCsrfHeader\(requestHeaders\)[\s\S]*?credentials:\s*"include"/,
  );
});

test("Next.js /api proxy does not strip origin, referer, cookie, or x-csrf-token and preserves Set-Cookie headers", () => {
  const proxySource = fs.readFileSync(
    path.join(ROOT, "src/app/api/[[...path]]/route.ts"),
    "utf8",
  );

  const hopByHopMatch = proxySource.match(
    /HOP_BY_HOP_REQUEST_HEADERS\s*=\s*new Set\(\[([\s\S]*?)\]\)/,
  );
  assert.ok(hopByHopMatch, "Expected HOP_BY_HOP_REQUEST_HEADERS in route.ts");

  for (const preservedHeader of [
    '"cookie"',
    '"origin"',
    '"referer"',
    '"x-csrf-token"',
  ]) {
    assert.ok(
      !hopByHopMatch[1].includes(preservedHeader),
      `Expected ${preservedHeader} not to be stripped by HOP_BY_HOP_REQUEST_HEADERS`,
    );
  }

  assert.match(proxySource, /function copyRequestHeaders[\s\S]*?headers\.set\(key,\s*value\)/);
  assert.match(proxySource, /function copyResponseHeaders[\s\S]*?getSetCookie\(\)/);
});
