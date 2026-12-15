import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const readSrc = (rel: string) =>
  fs.readFileSync(path.join(root, rel), "utf8").replace(/\r\n/g, "\n");

if (typeof module.registerHooks === "function") {
  module.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith("@/")) {
        const rel = specifier.slice(2);
        const candidates = [
          path.join(root, "src", `${rel}.ts`),
          path.join(root, "src", `${rel}.tsx`),
          path.join(root, "src", rel, "index.ts"),
        ];
        for (const candidate of candidates) {
          if (fs.existsSync(candidate)) {
            return nextResolve(pathToFileURL(candidate).href, context);
          }
        }
      }
      return nextResolve(specifier, context);
    },
  });
}

const { listCompOff, compOffKeys } = await import(
  "../src/features/hr/leaves/leavesService.ts"
);
const { normalizeCompOffQueryParams } = await import(
  "../src/schemas/comp-off.schema.ts"
);
const { evaluateManagerDashboardCapabilities } = await import(
  "../src/features/dashboard/managerDashboardUtils.ts"
);
const { evaluateLeavesPortalScope } = await import(
  "../src/lib/workspace/workspaceState.ts"
);
const { PERMISSIONS } = await import("../src/lib/permissions/permissions.ts");

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("M3.1 & M3.2: listCompOff sends ?scope=team for Manager, ?scope=org for HR, and omits scope when unspecified", async () => {
  const originalFetch = globalThis.fetch;
  const calledUrls: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    calledUrls.push(String(input));
    return jsonResponse({
      success: true,
      data: [],
      meta: { total: 0, page: 1, limit: 10, totalPages: 1 },
    });
  }) as typeof fetch;

  try {
    await listCompOff({ scope: "team", status: "PENDING", page: 1, limit: 10 });
    assert.ok(calledUrls[0].includes("/api/v1/leaves/comp-off?"));
    assert.ok(calledUrls[0].includes("scope=team"));
    assert.ok(calledUrls[0].includes("status=PENDING"));

    await listCompOff({ scope: "org", page: 1, limit: 20 });
    assert.ok(calledUrls[1].includes("scope=org"));

    await listCompOff({ page: 1, limit: 20 });
    assert.equal(calledUrls[2].includes("scope="), false);

    assert.deepEqual(normalizeCompOffQueryParams({ scope: "team" }), {
      scope: "team",
    });
    assert.deepEqual(normalizeCompOffQueryParams({ scope: "org" }), {
      scope: "org",
    });
    assert.notDeepEqual(
      compOffKeys.teamList({ scope: "team", page: 1, limit: 10 }, "u1", "team"),
      compOffKeys.teamList({ scope: "org", page: 1, limit: 10 }, "u1", "org"),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("M3.3 & M3.4: Dual HR + Manager uses scope=team in Manager Workspace and scope=org in HR Workspace", () => {
  const dualPerms: readonly string[] = [
    PERMISSIONS.EMPLOYEES_VIEW,
    PERMISSIONS.COMP_OFF_VIEW_TEAM,
    PERMISSIONS.COMP_OFF_VIEW,
    PERMISSIONS.COMP_OFF_REVIEW,
  ];
  const hasPermission = (p: string) => dualPerms.includes(p);
  const hasAnyPermission = (...ps: string[]) => ps.some((p) => dualPerms.includes(p));

  // Manager Dashboard capability allows scoped team Comp-Off fetch even for dual HR+Manager
  const mgrCaps = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    hasPermission,
    hasAnyPermission,
  });
  assert.equal(mgrCaps.hasOrgCompOffView, true);
  assert.equal(mgrCaps.canFetchScopedTeamCompOff, true);

  // Manager Workspace -> /hr/leaves?tab=compoff must resolve team scope
  const mgrPortal = evaluateLeavesPortalScope({
    isSuperAdmin: false,
    effectiveWorkspace: "manager",
    canAccessHrWorkspace: true,
    canAccessManagerWorkspace: true,
  });
  assert.equal(mgrPortal.hrAdminScoped, false);
  const compOffScopeInManager =
    mgrPortal.hrAdminScoped &&
    hasAnyPermission(PERMISSIONS.COMP_OFF_VIEW, PERMISSIONS.LEAVES_VIEW)
      ? "org"
      : "team";
  assert.equal(compOffScopeInManager, "team");

  // HR Workspace -> /hr/leaves?tab=compoff must resolve org scope
  const hrPortal = evaluateLeavesPortalScope({
    isSuperAdmin: false,
    effectiveWorkspace: "hr",
    canAccessHrWorkspace: true,
    canAccessManagerWorkspace: true,
  });
  assert.equal(hrPortal.hrAdminScoped, true);
  const compOffScopeInHr =
    hrPortal.hrAdminScoped &&
    hasAnyPermission(PERMISSIONS.COMP_OFF_VIEW, PERMISSIONS.LEAVES_VIEW)
      ? "org"
      : "team";
  assert.equal(compOffScopeInHr, "org");

  // Verify UI component wiring does not rely on client-side hiding or org fallback banner
  const shellSrc = readSrc(
    "src/features/dashboard/components/ManagerWorkspaceShell.tsx",
  );
  const leavesPageSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  const tabSrc = readSrc(
    "src/features/hr/leaves/components/CompOffTabSection.tsx",
  );
  assert.ok(shellSrc.includes('scope: "team" as const'));
  assert.equal(shellSrc.includes("caps.hasOrgCompOffView"), false);
  assert.ok(leavesPageSrc.includes("const compOffScope:"));
  assert.ok(leavesPageSrc.includes("scope={compOffScope}"));
  assert.ok(tabSrc.includes("scope: compOffScope"));
});
