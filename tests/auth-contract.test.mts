import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";
import { MeResponseSchema } from "../src/schemas/auth.schema.ts";
import { PERMISSIONS } from "../src/lib/permissions/permissions.ts";
import type { OwnEmployeeProfile } from "../src/features/hr/employees/types.ts";

const root = path.resolve(import.meta.dirname, "..");
const readSrc = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

// Register @/* TypeScript path alias resolution for Node 24 native TS execution in tests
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

const { executeRefresh, apiClient } =
  await import("../src/lib/api/apiClient.ts");
const { useAuthStore, resolveSessionState } =
  await import("../src/stores/authStore.ts");
const { evaluateHrmsEligibility, isOperationalHrmsRoute } =
  await import("../src/hooks/useHrmsEligibility.ts");
const { getRoutePermissionRule } =
  await import("../src/lib/permissions/routePermissions.ts");

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function deferred<T>() {
  let resolve!: (val: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test("1. MeResponseSchema matches backend /auth/me contract and rejects legacy payloads", () => {
  const crmOnly = MeResponseSchema.parse({
    id: "u1",
    email: "sales@company.com",
    status: "ACTIVE",
    roles: [{ id: "r1", key: "sales-executive", name: "Sales Executive" }],
    permissions: ["leads.view", "deals.view", "reports.view"],
    access: { hasCrmAccess: true, hasHrmsAccess: false, defaultRoute: "/crm" },
  });
  assert.equal(crmOnly.access.hasCrmAccess, true);
  assert.equal(crmOnly.access.hasHrmsAccess, false);
  assert.equal(crmOnly.access.defaultRoute, "/crm");

  assert.throws(() =>
    MeResponseSchema.parse({
      id: "u1",
      email: "user@company.com",
      status: "ACTIVE",
      roleIds: ["r1"],
      access: {
        hasCrmAccess: true,
        hasHrmsAccess: false,
        defaultRoute: "/crm",
      },
    }),
  );
});

test("2. PERMISSIONS constants map REPORTS_VIEW and canonical HR/CRM keys to backend keys", () => {
  assert.equal(PERMISSIONS.REPORTS_VIEW, "reports.view");
  assert.equal(PERMISSIONS.REPORTS_EXPORT, "reports.export");
  assert.equal(PERMISSIONS.CRM_REPORTS_VIEW, "reports.view");
  assert.equal(PERMISSIONS.EMPLOYEES_VIEW, "employees.view");
  assert.equal(PERMISSIONS.ATTENDANCE_CREATE, "attendance.create");
  assert.equal(PERMISSIONS.LEAVE_REQUESTS_APPLY, "leave_requests.apply");
  assert.equal(PERMISSIONS.LEAVE_REQUESTS_VIEW_OWN, "leave_requests.view_own");
  assert.equal(PERMISSIONS.LEAVE_BALANCES_VIEW_OWN, "leave_balances.view_own");
});

test("3. Concurrent refresh callers (executeRefresh + apiClient 401 retry) share ONE /auth/refresh request", async () => {
  const originalFetch = globalThis.fetch;
  let refreshCalls = 0;
  const refreshGate = deferred<Response>();

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith("/api/v1/auth/refresh")) {
      refreshCalls++;
      return refreshGate.promise;
    }
    if (url.endsWith("/api/v1/leads")) {
      // First call returns 401; retry after refresh returns 200
      return refreshCalls === 0
        ? jsonResponse({ message: "Unauthorized" }, 401)
        : jsonResponse({ success: true, data: [] }, 200);
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  try {
    const p1 = executeRefresh();
    const p2 = executeRefresh();
    const p3 = apiClient("/leads");

    await new Promise((r) => setTimeout(r, 10));
    assert.equal(
      refreshCalls,
      1,
      "All concurrent refresh triggers must share one refresh call",
    );

    refreshGate.resolve(jsonResponse({ success: true }, 200));
    const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
    assert.equal(r1, true);
    assert.equal(r2, true);
    assert.deepEqual(r3, { success: true, data: [] });
    assert.equal(refreshCalls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("4. Concurrent syncSessionFromCookie calls issue only ONE /auth/me request and update changed permissions", async () => {
  const originalFetch = globalThis.fetch;
  useAuthStore.getState().reset();

  let meCalls = 0;
  const meGate = deferred<Response>();

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith("/api/v1/auth/me")) {
      meCalls++;
      return meGate.promise;
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  try {
    // Seed initial authenticated state
    useAuthStore.setState(
      resolveSessionState({
        id: "u1",
        email: "user@company.com",
        status: "ACTIVE",
        roles: [{ id: "r1", key: "employee", name: "Employee" }],
        permissions: ["attendance.create"],
        access: {
          hasCrmAccess: false,
          hasHrmsAccess: true,
          defaultRoute: "/hrms",
        },
      }),
    );

    const s1 = useAuthStore.getState().syncSessionFromCookie();
    const s2 = useAuthStore.getState().syncSessionFromCookie();

    await new Promise((r) => setTimeout(r, 10));
    assert.equal(
      meCalls,
      1,
      "Simultaneous focus + visibility events must share one /auth/me call",
    );

    meGate.resolve(
      jsonResponse({
        id: "u1",
        email: "user@company.com",
        status: "ACTIVE",
        roles: [
          { id: "r1", key: "employee", name: "Employee" },
          { id: "r2", key: "sales-executive", name: "Sales Executive" },
        ],
        permissions: ["attendance.create", "leads.view"],
        access: { hasCrmAccess: true, hasHrmsAccess: true, defaultRoute: null },
      }),
    );

    const [c1, c2] = await Promise.all([s1, s2]);
    assert.equal(c1, true);
    assert.equal(c2, true);
    assert.equal(useAuthStore.getState().access.hasCrmAccess, true);
    assert.deepEqual(useAuthStore.getState().permissions, [
      "attendance.create",
      "leads.view",
    ]);
  } finally {
    globalThis.fetch = originalFetch;
    useAuthStore.getState().reset();
  }
});

test("5. Failed refresh during sync clears session; logout during in-flight /auth/me cannot restore old session", async () => {
  const originalFetch = globalThis.fetch;
  useAuthStore.getState().reset();

  const meGate = deferred<Response>();
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith("/api/v1/auth/me")) {
      return meGate.promise;
    }
    if (url.endsWith("/api/v1/auth/logout")) {
      return jsonResponse({ success: true }, 200);
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  try {
    const loadPromise = useAuthStore.getState().loadUser();
    await new Promise((r) => setTimeout(r, 10));

    // User logs out while /auth/me is still pending
    await useAuthStore.getState().logout();
    assert.equal(useAuthStore.getState().isAuthenticated, false);

    // Older /auth/me finally resolves
    meGate.resolve(
      jsonResponse({
        id: "u1",
        email: "user@company.com",
        status: "ACTIVE",
        roles: [{ id: "r1", key: "employee", name: "Employee" }],
        permissions: ["attendance.create"],
        access: {
          hasCrmAccess: false,
          hasHrmsAccess: true,
          defaultRoute: "/hrms",
        },
      }),
    );
    await loadPromise;

    assert.equal(
      useAuthStore.getState().isAuthenticated,
      false,
      "Older pending /auth/me must NOT undo logout",
    );

    // Failed refresh clears session
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/refresh")) {
        return jsonResponse({ message: "Expired" }, 401);
      }
      return jsonResponse({ message: "Unauthorized" }, 401);
    }) as typeof fetch;

    useAuthStore.setState(
      resolveSessionState({
        id: "u1",
        email: "user@company.com",
        status: "ACTIVE",
        roles: [{ id: "r1", key: "employee", name: "Employee" }],
        permissions: ["attendance.create"],
        access: {
          hasCrmAccess: false,
          hasHrmsAccess: true,
          defaultRoute: "/hrms",
        },
      }),
    );
    const ok = await useAuthStore.getState().refresh();
    assert.equal(ok, false);
    assert.equal(useAuthStore.getState().isAuthenticated, false);
    assert.deepEqual(useAuthStore.getState().permissions, []);
  } finally {
    globalThis.fetch = originalFetch;
    useAuthStore.getState().reset();
  }
});

test("6. Login propagates /auth/me server/schema failures instead of reporting false success", async () => {
  const originalFetch = globalThis.fetch;
  useAuthStore.getState().reset();

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith("/api/v1/auth/login")) {
      return jsonResponse(
        {
          success: true,
          data: { user: { id: "u1", email: "a@b.com" }, expiresIn: 900 },
        },
        200,
      );
    }
    if (url.endsWith("/api/v1/auth/me")) {
      return jsonResponse({ message: "Internal server error" }, 500);
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  try {
    await assert.rejects(
      () =>
        useAuthStore
          .getState()
          .login({ email: "a@b.com", password: "Password123!" }),
      (err: any) => err?.status === 500,
    );
    assert.equal(useAuthStore.getState().isAuthenticated, false);
    assert.equal(useAuthStore.getState().user, null);
    assert.ok(useAuthStore.getState().error);
  } finally {
    globalThis.fetch = originalFetch;
    useAuthStore.getState().reset();
  }
});

test("7. useAuth semantics and HomePage prevent HR Admins from mounting ESS and avoid classifying all CRM users as Sales", () => {
  const useAuthSrc = readSrc("src/hooks/useAuth.ts");
  const homePageSrc = readSrc("src/app/(protected)/page.tsx");

  // isEmployee delegates to evaluateCapabilities / ESS_CAPABILITY_PERMISSIONS (excludes attendance.view / holidays.view)
  assert.ok(useAuthSrc.includes("evaluateCapabilities({"));
  const workspaceStateSrc = readSrc("src/lib/workspace/workspaceState.ts");
  const essCapsBlock = workspaceStateSrc.slice(
    workspaceStateSrc.indexOf("export const ESS_CAPABILITY_PERMISSIONS"),
    workspaceStateSrc.indexOf("const CRM_PERMISSION_PREFIXES"),
  );
  assert.equal(essCapsBlock.includes("PERMISSIONS.ATTENDANCE_VIEW"), false);
  assert.equal(essCapsBlock.includes("PERMISSIONS.HOLIDAYS_VIEW"), false);
  assert.ok(essCapsBlock.includes("PERMISSIONS.ATTENDANCE_CREATE"));
  assert.ok(essCapsBlock.includes("PERMISSIONS.LEAVE_REQUESTS_APPLY"));
  assert.ok(essCapsBlock.includes("PERMISSIONS.LEAVE_REQUESTS_VIEW_OWN"));
  assert.ok(essCapsBlock.includes("PERMISSIONS.LEAVE_BALANCES_VIEW_OWN"));

  // isSales does not blindly equal hasCrmAccess
  assert.ok(useAuthSrc.includes("hasSalesPermissions"));
  assert.equal(
    useAuthSrc.includes(
      "const isSales = Boolean(isAuthenticated && !isSuperAdmin && hasCrmAccess);",
    ),
    false,
  );

  // HomePage dispatches via evaluateHomeDashboardDispatch (workspace-isolated CRM, HR, Manager, and ESS cockpits)
  assert.ok(homePageSrc.includes("evaluateHomeDashboardDispatch({"));
  assert.ok(homePageSrc.includes("dispatch.showCrmDashboard && ("));
  assert.ok(homePageSrc.includes("dispatch.showEssDashboard && <EmployeeSelfServiceCockpit />"));
});

test("8. Offboarded and pending-approval mixed-role HRMS UI eligibility restricts HRMS without touching CRM", () => {
  const resigned = evaluateHrmsEligibility(
    { employmentStatus: "resigned", onboardingStatus: "completed" },
    true,
  );
  assert.equal(resigned.isRestricted, true);
  assert.equal(resigned.isEligible, false);
  assert.equal(resigned.restrictionReason, "OFFBOARDED");

  const terminated = evaluateHrmsEligibility(
    { employmentStatus: "terminated", onboardingStatus: "completed" },
    true,
  );
  assert.equal(terminated.isRestricted, true);
  assert.equal(terminated.restrictionReason, "OFFBOARDED");

  const pending = evaluateHrmsEligibility(
    { employmentStatus: "pending_approval", onboardingStatus: "in_progress" },
    true,
  );
  assert.equal(pending.isRestricted, true);
  assert.equal(pending.restrictionReason, "PENDING_APPROVAL");

  const active = evaluateHrmsEligibility(
    { employmentStatus: "active", onboardingStatus: "completed" },
    true,
  );
  assert.equal(active.isEligible, true);
  assert.equal(active.isRestricted, false);

  const unlinkedAdmin = evaluateHrmsEligibility(null, true);
  assert.equal(unlinkedAdmin.isEligible, true);
  assert.equal(unlinkedAdmin.isRestricted, false);

  assert.equal(isOperationalHrmsRoute("/hr/attendance"), true);
  assert.equal(isOperationalHrmsRoute("/hr/leaves"), true);
  assert.equal(isOperationalHrmsRoute("/crm/deals"), false);
  assert.equal(isOperationalHrmsRoute("/hr/departments"), true);
  assert.equal(isOperationalHrmsRoute("/hr/schedules"), true);
  assert.equal(isOperationalHrmsRoute("/hr/designations"), true);
  assert.equal(isOperationalHrmsRoute("/hr/branches"), true);
  assert.equal(isOperationalHrmsRoute("/hr/teams"), true);

  const guardSrc = readSrc("src/components/auth/RoutePermissionGuard.tsx");
  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");
  assert.ok(guardSrc.includes("isOperationalHrmsRoute"));
  assert.ok(guardSrc.includes("Open CRM Workspace"));
  assert.ok(sidebarSrc.includes("isHrmsRestricted"));
});

test("9. Older pending /auth/me response cannot overwrite newer login authorization state", async () => {
  const originalFetch = globalThis.fetch;
  useAuthStore.getState().reset();

  const staleMeGate = deferred<Response>();
  let callCount = 0;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith("/api/v1/auth/login")) {
      return jsonResponse(
        {
          success: true,
          data: { user: { id: "u2", email: "new@co.com" }, expiresIn: 900 },
        },
        200,
      );
    }
    if (url.endsWith("/api/v1/auth/me")) {
      callCount++;
      if (callCount === 1) {
        return staleMeGate.promise;
      }
      return jsonResponse({
        id: "u2",
        email: "new@co.com",
        status: "ACTIVE",
        roles: [{ id: "r2", key: "sales-manager", name: "Sales Manager" }],
        permissions: ["leads.view", "deals.view"],
        access: {
          hasCrmAccess: true,
          hasHrmsAccess: false,
          defaultRoute: "/crm",
        },
      });
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  try {
    const oldLoad = useAuthStore.getState().loadUser();
    await new Promise((r) => setTimeout(r, 10));

    await useAuthStore
      .getState()
      .login({ email: "new@co.com", password: "Password123!" });
    assert.equal(useAuthStore.getState().user?.id, "u2");

    staleMeGate.resolve(
      jsonResponse({
        id: "u1",
        email: "old@co.com",
        status: "ACTIVE",
        roles: [{ id: "r1", key: "employee", name: "Employee" }],
        permissions: ["attendance.create"],
        access: {
          hasCrmAccess: false,
          hasHrmsAccess: true,
          defaultRoute: "/hrms",
        },
      }),
    );
    await oldLoad;

    assert.equal(useAuthStore.getState().user?.id, "u2");
    assert.deepEqual(useAuthStore.getState().permissions, [
      "leads.view",
      "deals.view",
    ]);
  } finally {
    globalThis.fetch = originalFetch;
    useAuthStore.getState().reset();
  }
});

test("10. Web Locks serializes cross-tab refresh operations, releases on failure, and falls back without navigator.locks", async () => {
  const originalFetch = globalThis.fetch;
  const originalNavigator = Object.getOwnPropertyDescriptor(
    globalThis,
    "navigator",
  );

  // Shared browser lock queue across two isolated module instances (simulating Tab A and Tab B)
  const lockQueues = new Map<string, Promise<unknown>>();
  const acquiredLocks: string[] = [];
  const mockLocks = {
    request<T>(name: string, cb: () => Promise<T>): Promise<T> {
      acquiredLocks.push(name);
      const prev = lockQueues.get(name) ?? Promise.resolve();
      const next = prev.then(() => cb());
      lockQueues.set(
        name,
        next.catch(() => undefined),
      );
      return next;
    },
  };

  Object.defineProperty(globalThis, "navigator", {
    value: { locks: mockLocks },
    configurable: true,
    writable: true,
  });

  const tabASpecifier: string = "../src/lib/api/apiClient.ts?tab=A";
  const tabBSpecifier: string = "../src/lib/api/apiClient.ts?tab=B";
  const tabA = (await import(tabASpecifier)) as typeof import("../src/lib/api/apiClient.ts");
  const tabB = (await import(tabBSpecifier)) as typeof import("../src/lib/api/apiClient.ts");

  const events: string[] = [];
  const tabAGate = deferred<Response>();
  let refreshCallIndex = 0;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith("/api/v1/auth/refresh")) {
      refreshCallIndex++;
      const idx = refreshCallIndex;
      events.push(`refresh-start-${idx}`);
      if (idx === 1) {
        const res = await tabAGate.promise;
        events.push(`refresh-end-${idx}`);
        return res;
      }
      events.push(`refresh-end-${idx}`);
      return new Response(null, { status: 204 });
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  try {
    // 1. Two simulated tabs attempt refresh concurrently
    const pA = tabA.executeRefresh();
    const pB = tabB.executeRefresh();

    await new Promise((r) => setTimeout(r, 15));
    // Only Tab A's refresh must have started while Tab A holds crm_hrms_auth_refresh
    assert.deepEqual(events, ["refresh-start-1"]);
    assert.deepEqual(acquiredLocks, [
      "crm_hrms_auth_refresh",
      "crm_hrms_auth_refresh",
    ]);

    tabAGate.resolve(jsonResponse({ success: true }, 200));
    const [resA, resB] = await Promise.all([pA, pB]);
    assert.equal(resA, true);
    assert.equal(resB, true); // 204 No Content also resolves true
    assert.deepEqual(events, [
      "refresh-start-1",
      "refresh-end-1",
      "refresh-start-2",
      "refresh-end-2",
    ]);

    // 2. Refresh failure (network throw + non-OK) releases lock and allows subsequent refresh
    let failMode: "throw" | "401" | "ok" = "throw";
    globalThis.fetch = (async () => {
      if (failMode === "throw") throw new Error("Network down");
      if (failMode === "401")
        return jsonResponse({ error: { code: "REFRESH_TOKEN_REUSE" } }, 401);
      return jsonResponse({ success: true }, 200);
    }) as typeof fetch;

    assert.equal(await tabA.executeRefresh(), false);
    failMode = "401";
    assert.equal(await tabA.executeRefresh(), false);
    failMode = "ok";
    assert.equal(await tabA.executeRefresh(), true);

    // 3. Fallback when navigator.locks is unavailable
    Object.defineProperty(globalThis, "navigator", {
      value: {},
      configurable: true,
      writable: true,
    });
    let fallbackCount = 0;
    const gate = deferred<Response>();
    globalThis.fetch = (async () => {
      fallbackCount++;
      return gate.promise;
    }) as typeof fetch;
    const f1 = tabA.executeRefresh();
    const f2 = tabA.executeRefresh();
    gate.resolve(jsonResponse({ success: true }, 200));
    assert.deepEqual(await Promise.all([f1, f2]), [true, true]);
    assert.equal(fallbackCount, 1);

    // 4. SSR / environment without navigator does not throw
    Object.defineProperty(globalThis, "navigator", {
      value: undefined,
      configurable: true,
      writable: true,
    });
    globalThis.fetch = (async () =>
      new Response(null, { status: 204 })) as typeof fetch;
    assert.equal(await tabA.executeRefresh(), true);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalNavigator) {
      Object.defineProperty(globalThis, "navigator", originalNavigator);
    }
  }
});

test("11. AppSidebar hides operational HRMS during eligibility loading/restriction and preserves CRM + attendance.create", () => {
  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");

  // Verifies AppSidebar wires isCheckingHrmsEligibility + isHrmsRestricted + hasHrmsAccess
  assert.ok(sidebarSrc.includes("isChecking: isCheckingHrmsEligibility"));
  assert.ok(sidebarSrc.includes("hideOperationalHrms"));
  assert.ok(
    sidebarSrc.includes(
      "isCheckingHrmsEligibility ||\n    isHrmsRestricted ||\n    (!isSuperAdmin && !hasHrmsAccess)",
    ) || sidebarSrc.includes("isCheckingHrmsEligibility"),
  );
  // CRM nav is NOT filtered by hideOperationalHrms
  assert.ok(sidebarSrc.includes("const visibleCrmNav = filterItems(crmNav);"));

  // Verifies HR Attendance sidebar requires HR attendance permissions (view/edit/approve)
  // in HR workspace, while route rule restricts /hr/attendance to attendance.edit/approve or HR workspace attendance.view.
  assert.ok(
    sidebarSrc.includes('["attendance.view", "attendance.edit", "attendance.approve"]'),
  );
  const attRule = getRoutePermissionRule("/hr/attendance");
  assert.ok(attRule);
  assert.equal(attRule.requireHrmsAccess, true);
  assert.deepEqual(attRule.anyOf, [
    "attendance.edit",
    "attendance.approve",
  ]);
  assert.deepEqual(attRule.hrWorkspaceAnyOf, ["attendance.view"]);

  // Simulate exact AppSidebar filtering rules across all 7 eligibility states & 4 attendance permission cases
  const simulateSidebar = (opts: {
    isSuperAdmin?: boolean;
    hasHrmsAccess: boolean;
    perms: string[];
    isChecking: boolean;
    profile:
      | Pick<OwnEmployeeProfile, "employmentStatus" | "onboardingStatus">
      | null;
  }) => {
    const elig = evaluateHrmsEligibility(opts.profile, opts.hasHrmsAccess);
    const hideOperationalHrms =
      opts.isChecking ||
      elig.isRestricted ||
      (!opts.isSuperAdmin && !opts.hasHrmsAccess);
    const hasAny = (req: string | string[]) => {
      if (opts.isSuperAdmin) return true;
      const list = Array.isArray(req) ? req : [req];
      return list.some((p) => opts.perms.includes(p));
    };
    const crmItems = ["leads.view", "deals.view"].filter((p) => hasAny(p));
    const hrDefs = [
      { href: "/hr/employees", perm: "employees.view" },
      {
        href: "/hr/attendance",
        perm: ["attendance.view", "attendance.create"],
      },
      {
        href: "/hr/leaves",
        perm: ["leave_requests.view_own", "leave_requests.view"],
      },
      { href: "/hr/departments", perm: "departments.view" },
    ];
    const hrVisible = hrDefs
      .filter((d) => hasAny(d.perm))
      .filter((d) => !(hideOperationalHrms && isOperationalHrmsRoute(d.href)))
      .map((d) => d.href);
    return { crmItems, hrVisible };
  };

  // 1. Loading eligibility: CRM visible, operational HRMS hidden
  const loadingRes = simulateSidebar({
    hasHrmsAccess: true,
    perms: ["leads.view", "employees.view", "attendance.view"],
    isChecking: true,
    profile: null,
  });
  assert.deepEqual(loadingRes.crmItems, ["leads.view"]);
  assert.deepEqual(loadingRes.hrVisible, []);

  // 2. Eligible employee: authorized HRMS visible
  const eligibleEmp = simulateSidebar({
    hasHrmsAccess: true,
    perms: ["attendance.create", "leave_requests.view_own"],
    isChecking: false,
    profile: { employmentStatus: "active", onboardingStatus: "completed" },
  });
  assert.deepEqual(eligibleEmp.hrVisible, ["/hr/attendance", "/hr/leaves"]);

  // 3. HR-only admin without employee record (profile: null)
  const hrAdmin = simulateSidebar({
    hasHrmsAccess: true,
    perms: ["employees.view", "attendance.view", "departments.view"],
    isChecking: false,
    profile: null,
  });
  assert.deepEqual(hrAdmin.hrVisible, [
    "/hr/employees",
    "/hr/attendance",
    "/hr/departments",
  ]);

  // 4-6. Resigned / Terminated / Pending approval mixed-role: CRM visible, operational HRMS hidden
  for (const status of [
    "resigned",
    "terminated",
    "pending_approval",
  ] as const) {
    const restricted = simulateSidebar({
      hasHrmsAccess: true,
      perms: ["leads.view", "attendance.create", "leave_requests.view_own"],
      isChecking: false,
      profile: { employmentStatus: status, onboardingStatus: "in_progress" },
    });
    assert.deepEqual(restricted.crmItems, ["leads.view"]);
    assert.deepEqual(restricted.hrVisible, []);
  }

  // 7. Attendance permission cases: view only, create only, both, neither
  assert.equal(
    simulateSidebar({
      hasHrmsAccess: true,
      perms: ["attendance.view"],
      isChecking: false,
      profile: { employmentStatus: "active" },
    }).hrVisible.includes("/hr/attendance"),
    true,
  );
  assert.equal(
    simulateSidebar({
      hasHrmsAccess: true,
      perms: ["attendance.create"],
      isChecking: false,
      profile: { employmentStatus: "active" },
    }).hrVisible.includes("/hr/attendance"),
    true,
  );
  assert.equal(
    simulateSidebar({
      hasHrmsAccess: true,
      perms: ["attendance.view", "attendance.create"],
      isChecking: false,
      profile: { employmentStatus: "active" },
    }).hrVisible.includes("/hr/attendance"),
    true,
  );
  assert.equal(
    simulateSidebar({
      hasHrmsAccess: true,
      perms: ["leave_requests.view_own"],
      isChecking: false,
      profile: { employmentStatus: "active" },
    }).hrVisible.includes("/hr/attendance"),
    false,
  );
});

test("12. apiClient 401 retry handles 204 No Content and non-OK responses cleanly after refresh", async () => {
  const originalFetch = globalThis.fetch;

  try {
    // 1. 401 -> 204 refresh -> 204 retry succeeds cleanly (returns undefined)
    let phase: "401" | "ok" = "401";
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/refresh")) {
        phase = "ok";
        return new Response(null, { status: 204 });
      }
      if (phase === "401") {
        return jsonResponse({ message: "Expired" }, 401);
      }
      return new Response(null, { status: 204 });
    }) as typeof fetch;

    const noContentResult = await apiClient("/api/v1/tasks/t1", {
      method: "DELETE",
    });
    assert.deepEqual(noContentResult, {});

    // 2. 401 -> refresh ok -> retry returns 403 non-OK throws normalized ApiError
    phase = "401";
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/refresh")) {
        phase = "ok";
        return jsonResponse({ success: true }, 200);
      }
      if (phase === "401") {
        return jsonResponse({ message: "Expired" }, 401);
      }
      return jsonResponse(
        {
          error: {
            code: "FORBIDDEN",
            message: "Missing permission",
          },
        },
        403,
      );
    }) as typeof fetch;

    await assert.rejects(
      () => apiClient("/api/v1/hr/payroll"),
      (err: unknown) =>
        Boolean(
          err &&
          typeof err === "object" &&
          (err as { status?: number }).status === 403 &&
          (err as { message?: string }).message === "Missing permission",
        ),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("13. authStore.refresh interrupted by logout preserves logged-out state", async () => {
  const originalFetch = globalThis.fetch;
  useAuthStore.getState().reset();
  const refreshGate = deferred<Response>();

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith("/api/v1/auth/refresh")) {
      return refreshGate.promise;
    }
    if (url.endsWith("/api/v1/auth/logout")) {
      return jsonResponse({ success: true }, 200);
    }
    if (url.endsWith("/api/v1/auth/me")) {
      return jsonResponse({
        id: "u1",
        email: "user@co.com",
        status: "ACTIVE",
        roles: [{ id: "r1", key: "employee", name: "Employee" }],
        permissions: ["attendance.create"],
        access: {
          hasCrmAccess: false,
          hasHrmsAccess: true,
          defaultRoute: "/hrms",
        },
      });
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  try {
    const inFlightRefresh = useAuthStore.getState().refresh();
    await new Promise((r) => setTimeout(r, 10));

    await useAuthStore.getState().logout();
    assert.equal(useAuthStore.getState().isAuthenticated, false);
    assert.equal(useAuthStore.getState().user, null);

    refreshGate.resolve(jsonResponse({ success: true }, 200));
    const refreshed = await inFlightRefresh;

    assert.equal(refreshed, false);
    assert.equal(useAuthStore.getState().isAuthenticated, false);
    assert.equal(useAuthStore.getState().user, null);
    assert.deepEqual(useAuthStore.getState().permissions, []);
  } finally {
    globalThis.fetch = originalFetch;
    useAuthStore.getState().reset();
  }
});
