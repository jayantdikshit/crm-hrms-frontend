import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";
import { QueryClient } from "@tanstack/react-query";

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

const { PERMISSIONS } = await import("../src/lib/permissions/permissions.ts");
const {
  resolveHrLeavesCalendarMode,
  resolveEmployeeLookupScope,
  resolveCrmCacheScopeKey,
  resolveProductPricingScopeKey,
} = await import("../src/lib/workspace/workspaceState.ts");
const {
  attachAuthCacheLifecycle,
  attachRootCrossTabAuthSync,
  buildAuthContextSignature,
  evaluateAuthTransition,
  getActiveAuthLifecycleSubscriberCount,
  getLastAuthenticatedAuthSignature,
} = await import("../src/lib/auth/authCacheLifecycle.ts");
const { useAuthStore, resolveSessionState } = await import(
  "../src/stores/authStore.ts"
);
const { useUIStore } = await import("../src/stores/uiStore.ts");
const {
  leaveKeys,
  compOffKeys,
  invalidateLeaveEssQueries,
  invalidateCompOffQueries,
} = await import("../src/features/hr/leaves/leavesService.ts");
const { workModeRequestKeys } = await import(
  "../src/features/hr/attendance/attendanceService.ts"
);
const {
  employeeKeys,
  invalidateOnboardingQueries,
  invalidateEmployeeDetailAndDirectory,
  invalidateEmployeeStatusQueries,
} = await import("../src/features/hr/employees/employeesService.ts");
const { crmKeys } = await import("../src/features/crm/crmQueryKeys.ts");

function makeSession(params: {
  id: string;
  email?: string;
  roles: Array<{ id: string; key: string; name: string }>;
  permissions: string[];
  hasCrmAccess?: boolean;
  hasHrmsAccess?: boolean;
}) {
  return resolveSessionState({
    id: params.id,
    email: params.email ?? `${params.id}@company.com`,
    status: "ACTIVE",
    roles: params.roles,
    permissions: params.permissions,
    access: {
      hasCrmAccess: params.hasCrmAccess ?? false,
      hasHrmsAccess: params.hasHrmsAccess ?? true,
      defaultRoute: null,
    },
  });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test("1 & 2. User A -> User B and User A -> null synchronously clear QueryClient and reset workspace", () => {
  useAuthStore.getState().reset();
  useUIStore.getState().resetWorkspace();
  const qc = new QueryClient();
  let clearEvents = 0;

  const unsubscribe = attachAuthCacheLifecycle({
    store: useAuthStore,
    queryClient: qc,
    clearCache: () => {
      clearEvents++;
      qc.clear();
      useUIStore.getState().resetWorkspace();
    },
  });

  try {
    // Login User A
    useAuthStore.setState(
      makeSession({
        id: "user-a",
        roles: [{ id: "r1", key: "employee", name: "Employee" }],
        permissions: [PERMISSIONS.ATTENDANCE_CREATE, PERMISSIONS.LEADS_VIEW],
        hasCrmAccess: true,
      }),
    );
    useUIStore.getState().setWorkspace("ess", "user-a");

    // Initial unauth -> User A transition must not falsely trigger clear
    assert.equal(clearEvents, 0);

    qc.setQueryData(crmKeys.notifications("user-a"), { unreadCount: 3, items: [] });
    qc.setQueryData(employeeKeys.myOnboarding("user-a"), { employeeId: "emp-a" });
    assert.ok(qc.getQueryData(crmKeys.notifications("user-a")));

    // User A -> User B directly in store clears cached entries synchronously
    useAuthStore.setState(
      makeSession({
        id: "user-b",
        roles: [{ id: "r1", key: "employee", name: "Employee" }],
        permissions: [PERMISSIONS.ATTENDANCE_CREATE],
        hasCrmAccess: false,
      }),
    );
    assert.equal(clearEvents, 1);
    assert.equal(qc.getQueryData(crmKeys.notifications("user-a")), undefined);
    assert.equal(qc.getQueryData(employeeKeys.myOnboarding("user-a")), undefined);
    assert.equal(useUIStore.getState().activeWorkspace, null);

    // Populate User B cache, then transition User B -> null via reset() outside AppHeader
    qc.setQueryData(["pending-leave-approvals", "user-b", { page: 1 }], { data: [{ id: "lr-1" }] });
    useUIStore.getState().setWorkspace("manager", "user-b");
    useAuthStore.getState().reset();

    assert.equal(clearEvents, 2);
    assert.equal(
      qc.getQueryData(["pending-leave-approvals", "user-b", { page: 1 }]),
      undefined,
    );
    assert.equal(useUIStore.getState().activeWorkspace, null);
  } finally {
    unsubscribe();
    useAuthStore.getState().reset();
    useUIStore.getState().resetWorkspace();
    qc.clear();
  }
});

test("3 & 4. Same-user permission changes and CRM scope changes clear QueryClient and alter scope discriminators", () => {
  useAuthStore.getState().reset();
  const qc = new QueryClient();
  let clearCount = 0;

  const unsubscribe = attachAuthCacheLifecycle({
    store: useAuthStore,
    queryClient: qc,
    clearCache: () => {
      clearCount++;
      qc.clear();
    },
  });

  try {
    useAuthStore.setState(
      makeSession({
        id: "user-1",
        roles: [{ id: "r-exec", key: "sales-executive", name: "Sales Executive" }],
        permissions: [PERMISSIONS.DEALS_VIEW, PERMISSIONS.PRODUCTS_VIEW],
        hasCrmAccess: true,
      }),
    );

    const execScope = resolveCrmCacheScopeKey({
      isAuthenticated: true,
      isSuperAdmin: false,
      isAdmin: false,
      roleKeys: ["sales-executive"],
      permissions: [PERMISSIONS.DEALS_VIEW, PERMISSIONS.PRODUCTS_VIEW],
    });
    const execProdScope = resolveProductPricingScopeKey({
      isSuperAdmin: false,
      hasPermission: (p) =>
        new Set<string>([PERMISSIONS.DEALS_VIEW, PERMISSIONS.PRODUCTS_VIEW]).has(p),
    });
    qc.setQueryData(crmKeys.deals("user-1", execScope, { page: 1 }), { data: ["my-deal"] });

    // Same user gains CRM Manager role + cost visibility permission
    useAuthStore.setState(
      makeSession({
        id: "user-1",
        roles: [{ id: "r-mgr", key: "sales-manager", name: "Sales Manager" }],
        permissions: [
          PERMISSIONS.DEALS_VIEW,
          PERMISSIONS.PRODUCTS_VIEW,
          PERMISSIONS.PRODUCTS_COST_VIEW,
        ],
        hasCrmAccess: true,
      }),
    );
    assert.equal(clearCount, 1);
    assert.equal(qc.getQueryData(crmKeys.deals("user-1", execScope, { page: 1 })), undefined);

    const mgrScope = resolveCrmCacheScopeKey({
      isAuthenticated: true,
      isSuperAdmin: false,
      isAdmin: false,
      roleKeys: ["sales-manager"],
      permissions: [
        PERMISSIONS.DEALS_VIEW,
        PERMISSIONS.PRODUCTS_VIEW,
        PERMISSIONS.PRODUCTS_COST_VIEW,
      ],
    });
    const mgrProdScope = resolveProductPricingScopeKey({
      isSuperAdmin: false,
      hasPermission: (p) =>
        new Set<string>([
          PERMISSIONS.DEALS_VIEW,
          PERMISSIONS.PRODUCTS_VIEW,
          PERMISSIONS.PRODUCTS_COST_VIEW,
        ]).has(p),
    });

    assert.notEqual(execScope, mgrScope);
    assert.notEqual(execProdScope, mgrProdScope);
    assert.notDeepEqual(
      crmKeys.deals("user-1", execScope, { page: 1 }),
      crmKeys.deals("user-1", mgrScope, { page: 1 }),
    );
    assert.notDeepEqual(
      crmKeys.productsPaginated("user-1", execProdScope, { page: 1 }),
      crmKeys.productsPaginated("user-1", mgrProdScope, { page: 1 }),
    );
  } finally {
    unsubscribe();
    useAuthStore.getState().reset();
    qc.clear();
  }
});

test("5. Concurrent initial loadUser() and syncSessionFromCookie() never hide an authorization-context change", async () => {
  const originalFetch = globalThis.fetch;
  useAuthStore.getState().reset();
  const qc = new QueryClient();
  let clearCount = 0;

  const meGate1 = deferred<Response>();
  const meGate2 = deferred<Response>();
  let callIndex = 0;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith("/api/v1/auth/me")) {
      callIndex++;
      return callIndex === 1 ? meGate1.promise : meGate2.promise;
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  const unsubscribe = attachAuthCacheLifecycle({
    store: useAuthStore,
    queryClient: qc,
    clearCache: () => {
      clearCount++;
      qc.clear();
    },
  });

  try {
    // Seed prior authenticated session, then start loadUser() + concurrent syncSessionFromCookie()
    useAuthStore.setState(
      makeSession({
        id: "user-1",
        roles: [{ id: "r1", key: "employee", name: "Employee" }],
        permissions: [PERMISSIONS.ATTENDANCE_CREATE],
      }),
    );
    qc.setQueryData(leaveKeys.myBalances("user-1", 2026), [{ days: 10 }]);

    const loadP = useAuthStore.getState().loadUser();
    const syncP = useAuthStore.getState().syncSessionFromCookie();

    // First /auth/me resolves with newly added manager permissions during concurrent load
    meGate1.resolve(
      jsonResponse({
        id: "user-1",
        email: "user-1@company.com",
        status: "ACTIVE",
        roles: [
          { id: "r1", key: "employee", name: "Employee" },
          { id: "r2", key: "manager", name: "Manager" },
        ],
        permissions: [
          PERMISSIONS.ATTENDANCE_CREATE,
          PERMISSIONS.LEAVE_REQUESTS_APPROVE,
        ],
        access: { hasCrmAccess: false, hasHrmsAccess: true, defaultRoute: null },
      }),
    );

    const [, syncChanged] = await Promise.all([loadP, syncP]);
    assert.equal(syncChanged, true);
    assert.equal(clearCount, 1);
    assert.equal(qc.getQueryData(leaveKeys.myBalances("user-1", 2026)), undefined);
    assert.equal(callIndex, 1);

    // Case B: if loadUser() returns identical state while an update lands right after,
    // syncSessionFromCookie() proceeds to /auth/me and clears cache when the second response differs.
    const staleGate = deferred<Response>();
    const freshGate = deferred<Response>();
    let subCall = 0;
    globalThis.fetch = (async () => {
      subCall++;
      return subCall === 1 ? staleGate.promise : freshGate.promise;
    }) as typeof fetch;

    const loadP3 = useAuthStore.getState().loadUser();
    const syncP3 = useAuthStore.getState().syncSessionFromCookie();
    staleGate.resolve(
      jsonResponse({
        id: "user-1",
        email: "user-1@company.com",
        status: "ACTIVE",
        roles: [
          { id: "r1", key: "employee", name: "Employee" },
          { id: "r2", key: "manager", name: "Manager" },
        ],
        permissions: [
          PERMISSIONS.ATTENDANCE_CREATE,
          PERMISSIONS.LEAVE_REQUESTS_APPROVE,
        ],
        access: { hasCrmAccess: false, hasHrmsAccess: true, defaultRoute: null },
      }),
    );
    freshGate.resolve(
      jsonResponse({
        id: "user-1",
        email: "user-1@company.com",
        status: "ACTIVE",
        roles: [{ id: "r1", key: "employee", name: "Employee" }],
        permissions: [PERMISSIONS.ATTENDANCE_CREATE],
        access: { hasCrmAccess: false, hasHrmsAccess: true, defaultRoute: null },
      }),
    );

    const [, syncChanged3] = await Promise.all([loadP3, syncP3]);
    assert.equal(syncChanged3, true);
    assert.equal(clearCount, 2);
  } finally {
    unsubscribe();
    globalThis.fetch = originalFetch;
    useAuthStore.getState().reset();
    qc.clear();
  }
});

test("6 & 7. HR/Manager team calendar vs ESS personal calendar vs org calendar never collide in QueryClient", () => {
  const essMode = resolveHrLeavesCalendarMode({
    canViewOrgCal: false,
    teamReviewScoped: false,
    canViewTeamCal: true,
  });
  const mgrTeamMode = resolveHrLeavesCalendarMode({
    canViewOrgCal: false,
    teamReviewScoped: true,
    canViewTeamCal: true,
  });
  const hrOrgMode = resolveHrLeavesCalendarMode({
    canViewOrgCal: true,
    teamReviewScoped: true,
    canViewTeamCal: true,
  });

  assert.equal(essMode, "me");
  assert.equal(mgrTeamMode, "team");
  assert.equal(hrOrgMode, "org");

  const qc = new QueryClient();
  const meKey = ["leave-calendar", essMode, "u1", "2026-12-01", "2026-12-31", "", ""] as const;
  const teamKey = ["leave-calendar", mgrTeamMode, "u1", "2026-12-01", "2026-12-31", "", ""] as const;
  const orgKey = ["leave-calendar", hrOrgMode, "u1", "2026-12-01", "2026-12-31", "", ""] as const;

  qc.setQueryData(meKey, { leaves: ["own"] });
  qc.setQueryData(teamKey, { leaves: ["team-report"] });
  qc.setQueryData(orgKey, { leaves: ["all-org"] });

  assert.deepEqual(qc.getQueryData(meKey), { leaves: ["own"] });
  assert.deepEqual(qc.getQueryData(teamKey), { leaves: ["team-report"] });
  assert.deepEqual(qc.getQueryData(orgKey), { leaves: ["all-org"] });

  const leavesPageSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  assert.ok(leavesPageSrc.includes("resolveHrLeavesCalendarMode({"));
  assert.ok(leavesPageSrc.includes('"leave-calendar",\n      calendarMode,'));
  qc.clear();
});

test("8. Normal workspace switching preserves valid cached data without clearing QueryClient", () => {
  useAuthStore.getState().reset();
  useUIStore.getState().resetWorkspace();
  const qc = new QueryClient();
  let clearCount = 0;

  const unsubscribe = attachAuthCacheLifecycle({
    store: useAuthStore,
    queryClient: qc,
    clearCache: () => {
      clearCount++;
      qc.clear();
    },
  });

  try {
    useAuthStore.setState(
      makeSession({
        id: "multi-user",
        roles: [
          { id: "r1", key: "hr-manager", name: "HR Manager" },
          { id: "r2", key: "sales-head", name: "Sales Head" },
        ],
        permissions: [
          PERMISSIONS.EMPLOYEES_VIEW,
          PERMISSIONS.ATTENDANCE_CREATE,
          PERMISSIONS.DEALS_VIEW,
        ],
        hasCrmAccess: true,
        hasHrmsAccess: true,
      }),
    );

    const dealKey = crmKeys.deals("multi-user", "dept:1", { page: 1 });
    const calTeamKey = ["leave-calendar", "team", "multi-user", "2026-12-01", "2026-12-31", "", ""];
    qc.setQueryData(dealKey, { data: ["deal-1"] });
    qc.setQueryData(calTeamKey, { leaves: ["team-leave"] });

    useUIStore.getState().setWorkspace("hr", "multi-user");
    useUIStore.getState().setWorkspace("manager", "multi-user");
    useUIStore.getState().setWorkspace("ess", "multi-user");
    useUIStore.getState().setWorkspace("crm", "multi-user");

    assert.equal(clearCount, 0);
    assert.deepEqual(qc.getQueryData(dealKey), { data: ["deal-1"] });
    assert.deepEqual(qc.getQueryData(calTeamKey), { leaves: ["team-leave"] });
  } finally {
    unsubscribe();
    useAuthStore.getState().reset();
    useUIStore.getState().resetWorkspace();
    qc.clear();
  }
});

test("9. Employee lookup isolates organization vs manager scope and different user IDs", () => {
  const orgScope = resolveEmployeeLookupScope({
    purpose: "leaves",
    hasPermission: () => false,
    hasAnyPermission: (...ps) => ps.includes(PERMISSIONS.LEAVE_BALANCES_VIEW_TEAM),
  });
  const teamScope = resolveEmployeeLookupScope({
    purpose: "leaves",
    hasPermission: () => false,
    hasAnyPermission: (...ps) => ps.includes(PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM),
  });

  assert.equal(orgScope, "org");
  assert.equal(teamScope, "team");

  const kOrg = employeeKeys.lookup({ purpose: "leaves", page: 1 }, "u1", orgScope);
  const kTeam = employeeKeys.lookup({ purpose: "leaves", page: 1 }, "u1", teamScope);
  const kOtherUser = employeeKeys.lookup({ purpose: "leaves", page: 1 }, "u2", teamScope);

  assert.notDeepEqual(kOrg, kTeam);
  assert.notDeepEqual(kTeam, kOtherUser);
  assert.equal(kOrg[0], "employees");
  assert.equal(kOrg[1], "lookup");
});

test("10 & 11. Leave, Comp-Off, Onboarding, and CRM prefix invalidations remain compatible with user/scope-hardened keys", async () => {
  const qc = new QueryClient();

  const calKey = ["leave-calendar", "team", "u1", "2026-12-01", "2026-12-31", "", ""];
  const pendingKey = ["pending-leave-approvals", "u1", { page: 1 }];
  const orgReqKey = ["org-leave-requests", "team", "u1", { page: 1 }];
  const empBalKey = ["emp-leave-balances", "u1", "emp-9", 2026];
  const empTxKey = ["emp-leave-transactions", "u1", "emp-9", { page: 1 }];
  const reqDetailKey = leaveKeys.requestDetail("req-1", "u1");
  const compOffTeamKey = compOffKeys.teamList({ status: "PENDING", page: 1, limit: 10 }, "u1", "team");
  const myOnbKey = employeeKeys.myOnboarding("u1");

  qc.setQueryData(calKey, { leaves: [] });
  qc.setQueryData(pendingKey, { data: [] });
  qc.setQueryData(orgReqKey, { data: [] });
  qc.setQueryData(empBalKey, []);
  qc.setQueryData(empTxKey, { data: [] });
  qc.setQueryData(reqDetailKey, { id: "req-1" });
  qc.setQueryData(compOffTeamKey, { data: [] });
  qc.setQueryData(myOnbKey, { employeeId: "emp-1" });

  await invalidateLeaveEssQueries(qc, { requestId: "req-1", includeCompOff: true });
  await invalidateCompOffQueries(qc, { scope: "hr" });
  await invalidateOnboardingQueries(qc);

  for (const key of [
    calKey,
    pendingKey,
    orgReqKey,
    empBalKey,
    empTxKey,
    reqDetailKey,
    compOffTeamKey,
    myOnbKey,
  ]) {
    assert.equal(
      qc.getQueryState(key)?.isInvalidated,
      true,
      `Expected query key ${JSON.stringify(key)} to be invalidated by prefix`,
    );
  }

  // CRM prefix invalidations + cross-user CRM key separation
  const dealsUserA = crmKeys.deals("user-a", "self:1", { page: 1 });
  const dealsUserB = crmKeys.deals("user-b", "dept:2", { page: 1 });
  const notifUserA = crmKeys.notifications("user-a");
  const notifUserB = crmKeys.notifications("user-b");
  assert.notDeepEqual(dealsUserA, dealsUserB);
  assert.notDeepEqual(notifUserA, notifUserB);

  qc.setQueryData(dealsUserA, { data: [] });
  qc.setQueryData(notifUserA, { items: [] });
  await qc.invalidateQueries({ queryKey: ["deals"] });
  await qc.invalidateQueries({ queryKey: ["crm-activity-notifications"] });
  assert.equal(qc.getQueryState(dealsUserA)?.isInvalidated, true);
  assert.equal(qc.getQueryState(notifUserA)?.isInvalidated, true);
  qc.clear();
});

test("12. logout() clears authenticated cached data and transitions lifecycle state cleanly", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => jsonResponse({ success: true })) as typeof fetch;

  useAuthStore.getState().reset();
  useUIStore.getState().resetWorkspace();
  const qc = new QueryClient();
  let clearCount = 0;

  const unsubscribe = attachAuthCacheLifecycle({
    store: useAuthStore,
    queryClient: qc,
    clearCache: () => {
      clearCount++;
      qc.clear();
      useUIStore.getState().resetWorkspace();
    },
  });

  try {
    const session = makeSession({
      id: "user-logout",
      roles: [{ id: "r1", key: "employee", name: "Employee" }],
      permissions: [PERMISSIONS.ATTENDANCE_CREATE],
    });
    const sig = buildAuthContextSignature(session);
    assert.ok(sig);
    assert.equal(evaluateAuthTransition(sig, sig), "UNCHANGED");
    assert.equal(evaluateAuthTransition(sig, null), "CLEAR_LOGOUT");

    useAuthStore.setState(session);
    useUIStore.getState().setWorkspace("ess", "user-logout");
    qc.setQueryData(crmKeys.notifications("user-logout"), { unreadCount: 2 });

    await useAuthStore.getState().logout();

    assert.equal(clearCount, 1);
    assert.equal(qc.getQueryData(crmKeys.notifications("user-logout")), undefined);
    assert.equal(useUIStore.getState().activeWorkspace, null);
    assert.equal(useAuthStore.getState().isAuthenticated, false);
  } finally {
    unsubscribe();
    globalThis.fetch = originalFetch;
    useAuthStore.getState().reset();
    useUIStore.getState().resetWorkspace();
    qc.clear();
  }
});

test("13. Root lifecycle clears User A -> null -> User B (and post-logout re-login) across public-route unmount", () => {
  useAuthStore.getState().reset();
  useUIStore.getState().resetWorkspace();
  const qc = new QueryClient();
  let clearCount = 0;

  // Mounted once at root AppProviders level; never unmounted when navigating to /login or /accept-invitation.
  const unsubscribe = attachAuthCacheLifecycle({
    store: useAuthStore,
    queryClient: qc,
    clearCache: () => {
      clearCount++;
      qc.clear();
      useUIStore.getState().resetWorkspace();
    },
  });

  try {
    // 1. Cold start null -> User A: preserves initial cache cleanly
    const sessionA = makeSession({
      id: "user-a",
      roles: [{ id: "r1", key: "employee", name: "Employee" }],
      permissions: [PERMISSIONS.ATTENDANCE_CREATE, PERMISSIONS.EMPLOYEES_VIEW],
      hasHrmsAccess: true,
    });
    useAuthStore.setState(sessionA);
    useUIStore.getState().setWorkspace("hr", "user-a");
    assert.equal(clearCount, 0);

    // Seed un-userId-scoped QueryClient data (directory/detail) while User A is active
    qc.setQueryData(employeeKeys.detail("emp-101"), { id: "emp-101", name: "Secret Salary" });
    qc.setQueryData(["rbac-roles"], [{ id: "r1", name: "HR" }]);

    // 2. Navigate to public route (/login or /accept-invitation) where ProtectedLayout unmounts,
    // then auth becomes null while root lifecycle stays mounted -> must clear immediately.
    useAuthStore.getState().reset();
    assert.equal(clearCount, 1);
    assert.equal(qc.getQueryData(employeeKeys.detail("emp-101")), undefined);
    assert.equal(qc.getQueryData(["rbac-roles"]), undefined);
    assert.equal(useUIStore.getState().activeWorkspace, null);

    // Last authenticated signature remains tracked even though current state is null
    assert.equal(
      getLastAuthenticatedAuthSignature(qc),
      buildAuthContextSignature(sessionA),
    );

    // 3. Seed stale cache entry during nullable state and sign in as User B:
    // observed logout followed by login must NOT be treated as INITIAL_AUTH
    qc.setQueryData(["rbac-roles"], [{ id: "stale-role" }]);
    const sessionB = makeSession({
      id: "user-b",
      roles: [{ id: "r1", key: "employee", name: "Employee" }],
      permissions: [PERMISSIONS.ATTENDANCE_CREATE],
    });
    useAuthStore.setState(sessionB);

    assert.equal(clearCount, 2);
    assert.equal(qc.getQueryData(["rbac-roles"]), undefined);

    // 4. Logout User B and re-login as User B again: post-logout login STILL clears, never INITIAL_AUTH
    useAuthStore.getState().reset();
    assert.equal(clearCount, 3);
    qc.setQueryData(["rbac-roles"], [{ id: "stale-role-2" }]);
    useAuthStore.setState(sessionB);
    assert.equal(clearCount, 4);
    assert.equal(qc.getQueryData(["rbac-roles"]), undefined);
  } finally {
    unsubscribe();
    useAuthStore.getState().reset();
    useUIStore.getState().resetWorkspace();
    qc.clear();
  }
});

test("14. Public-route cross-tab logout and login via attachRootCrossTabAuthSync + syncSessionFromCookie", async () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = (globalThis as Record<string, unknown>).window;
  const originalDocument = (globalThis as Record<string, unknown>).document;
  const originalBC = (globalThis as Record<string, unknown>).BroadcastChannel;

  const windowListeners = new Map<string, Set<() => void>>();
  const docListeners = new Map<string, Set<() => void>>();
  const bcInstances: Array<{ onmessage: ((ev: unknown) => void) | null; close: () => void }> = [];
  let bcClosed = false;

  (globalThis as Record<string, unknown>).window = {
    location: { pathname: "/login", search: "", href: "/login" },
    addEventListener: (ev: string, fn: () => void) => {
      if (!windowListeners.has(ev)) windowListeners.set(ev, new Set());
      windowListeners.get(ev)!.add(fn);
    },
    removeEventListener: (ev: string, fn: () => void) => {
      windowListeners.get(ev)?.delete(fn);
    },
  };
  (globalThis as Record<string, unknown>).document = {
    cookie: "",
    visibilityState: "visible",
    addEventListener: (ev: string, fn: () => void) => {
      if (!docListeners.has(ev)) docListeners.set(ev, new Set());
      docListeners.get(ev)!.add(fn);
    },
    removeEventListener: (ev: string, fn: () => void) => {
      docListeners.get(ev)?.delete(fn);
    },
  };
  (globalThis as Record<string, unknown>).BroadcastChannel = class FakeBC {
    onmessage: ((ev: unknown) => void) | null = null;
    close() {
      bcClosed = true;
    }
    constructor() {
      bcInstances.push(this);
    }
  };

  let authPhase: "A" | "NONE" | "B" = "A";
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith("/api/v1/auth/me")) {
      if (authPhase === "NONE") {
        return jsonResponse({ message: "Unauthorized" }, 401);
      }
      if (authPhase === "B") {
        return jsonResponse({
          id: "user-b",
          email: "b@company.com",
          status: "ACTIVE",
          roles: [{ id: "r1", key: "employee", name: "Employee" }],
          permissions: [PERMISSIONS.ATTENDANCE_CREATE],
          access: { hasCrmAccess: false, hasHrmsAccess: true, defaultRoute: null },
        });
      }
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  useAuthStore.getState().reset();
  useUIStore.getState().resetWorkspace();
  const qc = new QueryClient();
  let clearCount = 0;

  const detachLifecycle = attachAuthCacheLifecycle({
    store: useAuthStore,
    queryClient: qc,
    clearCache: () => {
      clearCount++;
      qc.clear();
      useUIStore.getState().resetWorkspace();
    },
  });
  let pendingSync: Promise<boolean> | null = null;
  const detachSync = attachRootCrossTabAuthSync({
    syncSessionFromCookie: () => {
      pendingSync = useAuthStore.getState().syncSessionFromCookie();
      return pendingSync;
    },
  });

  try {
    // Tab 1 authenticates as User A and caches data while sitting on public route
    useAuthStore.setState(
      makeSession({
        id: "user-a",
        roles: [{ id: "r1", key: "employee", name: "Employee" }],
        permissions: [PERMISSIONS.EMPLOYEES_VIEW],
      }),
    );
    useUIStore.getState().setWorkspace("hr", "user-a");
    qc.setQueryData(employeeKeys.detail("emp-a"), { id: "emp-a" });

    // Tab 2 logs out -> broadcasts on crm_hrms_auth_sync
    authPhase = "NONE";
    const activeBc = bcInstances.at(-1);
    assert.ok(activeBc);
    activeBc.onmessage?.({ data: { type: "LOGOUT" } });
    assert.ok(pendingSync);
    await pendingSync;

    assert.equal(useAuthStore.getState().isAuthenticated, false);
    assert.equal(clearCount, 1);
    assert.equal(qc.getQueryData(employeeKeys.detail("emp-a")), undefined);
    assert.equal(useUIStore.getState().activeWorkspace, null);

    // Tab 2 logs in as User B -> window focus / BroadcastChannel syncs Tab 1 on public route
    authPhase = "B";
    qc.setQueryData(["rbac-roles"], [{ id: "stale" }]);
    pendingSync = null;
    for (const fn of windowListeners.get("focus") ?? []) {
      fn();
    }
    assert.ok(pendingSync);
    await pendingSync;

    assert.equal(useAuthStore.getState().user?.id, "user-b");
    assert.equal(clearCount, 2);
    assert.equal(qc.getQueryData(["rbac-roles"]), undefined);
  } finally {
    detachSync();
    assert.equal(bcClosed, true);
    detachLifecycle();
    globalThis.fetch = originalFetch;
    (globalThis as Record<string, unknown>).window = originalWindow;
    (globalThis as Record<string, unknown>).document = originalDocument;
    (globalThis as Record<string, unknown>).BroadcastChannel = originalBC;
    useAuthStore.getState().reset();
    useUIStore.getState().resetWorkspace();
    qc.clear();
  }
});

test("15. Invitation acceptance after prior session resets workspace & clears stale cache without clearing on form errors", async () => {
  const originalFetch = globalThis.fetch;
  useAuthStore.getState().reset();
  useUIStore.getState().resetWorkspace();
  const qc = new QueryClient();
  let clearCount = 0;

  const unsubscribe = attachAuthCacheLifecycle({
    store: useAuthStore,
    queryClient: qc,
    clearCache: () => {
      clearCount++;
      qc.clear();
      useUIStore.getState().resetWorkspace();
    },
  });

  try {
    // Prior session User A cached CRM data and selected CRM workspace
    useAuthStore.setState(
      makeSession({
        id: "user-a",
        roles: [{ id: "r-crm", key: "sales-executive", name: "Sales Executive" }],
        permissions: [PERMISSIONS.DEALS_VIEW],
        hasCrmAccess: true,
        hasHrmsAccess: false,
      }),
    );
    useUIStore.getState().setWorkspace("crm", "user-a");
    qc.setQueryData(employeeKeys.detail("emp-prev"), { id: "emp-prev" });

    // Accept invitation succeeds as invited User B
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/accept-invite")) {
        return jsonResponse({ success: true });
      }
      if (url.endsWith("/api/v1/auth/me")) {
        return jsonResponse({
          id: "user-b",
          email: "new.hire@company.com",
          status: "ACTIVE",
          roles: [{ id: "r-emp", key: "employee", name: "Employee" }],
          permissions: [PERMISSIONS.ATTENDANCE_CREATE, PERMISSIONS.LEAVE_REQUESTS_APPLY],
          access: { hasCrmAccess: false, hasHrmsAccess: true, defaultRoute: null },
        });
      }
      return jsonResponse({}, 404);
    }) as typeof fetch;

    await useAuthStore.getState().acceptInvite({
      token: "valid-invitation-token-123456",
      password: "StrongPassword@123",
    });

    assert.equal(clearCount, 1);
    assert.equal(qc.getQueryData(employeeKeys.detail("emp-prev")), undefined);
    assert.equal(useUIStore.getState().activeWorkspace, null);

    // Verify AcceptInvitationContent source resets workspace only after acceptInvite succeeds
    const acceptSrc = readSrc("src/app/(auth)/accept-invitation/page.tsx");
    const acceptCallIdx = acceptSrc.indexOf("await acceptInvite(");
    const resetCallIdx = acceptSrc.indexOf("resetWorkspace();", acceptCallIdx);
    const clearCallIdx = acceptSrc.indexOf("queryClient.clear();", acceptCallIdx);
    assert.ok(acceptCallIdx > -1);
    assert.ok(resetCallIdx > acceptCallIdx);
    assert.ok(clearCallIdx > resetCallIdx);
    assert.equal(acceptSrc.slice(0, acceptCallIdx).includes("queryClient.clear()"), false);
  } finally {
    unsubscribe();
    globalThis.fetch = originalFetch;
    useAuthStore.getState().reset();
    useUIStore.getState().resetWorkspace();
    qc.clear();
  }
});

test("16. ProtectedLayout remount after public navigation has zero duplicate subscribers and AppProviders hosts root lifecycle", () => {
  const providersSrc = readSrc("src/components/providers/AppProviders.tsx");
  const protectedLayoutSrc = readSrc("src/app/(protected)/layout.tsx");

  assert.ok(providersSrc.includes("attachAuthCacheLifecycle("));
  assert.ok(providersSrc.includes("attachRootCrossTabAuthSync("));
  assert.equal(protectedLayoutSrc.includes("attachAuthCacheLifecycle"), false);
  assert.equal(protectedLayoutSrc.includes("BroadcastChannel"), false);
  assert.equal(protectedLayoutSrc.includes("queryClient.clear"), false);

  // Calling attachAuthCacheLifecycle twice on the same QueryClient (e.g. StrictMode remount)
  // unsubscribes the prior listener so active subscriber count never exceeds 1.
  useAuthStore.getState().reset();
  const qc = new QueryClient();
  let subscribeCalls = 0;
  let activeStoreListeners = 0;
  const wrappedStore = {
    getState: () => useAuthStore.getState(),
    subscribe: (listener: Parameters<typeof useAuthStore.subscribe>[0]) => {
      subscribeCalls++;
      activeStoreListeners++;
      const realUnsub = useAuthStore.subscribe(listener);
      return () => {
        activeStoreListeners--;
        realUnsub();
      };
    },
  };

  let clearCount = 0;
  const unsub1 = attachAuthCacheLifecycle({
    store: wrappedStore,
    queryClient: qc,
    clearCache: () => {
      clearCount++;
      qc.clear();
    },
  });
  assert.equal(subscribeCalls, 1);
  assert.equal(activeStoreListeners, 1);
  assert.equal(getActiveAuthLifecycleSubscriberCount(qc), 1);

  // Simulate remount / second attach before cleanup
  const unsub2 = attachAuthCacheLifecycle({
    store: wrappedStore,
    queryClient: qc,
    clearCache: () => {
      clearCount++;
      qc.clear();
    },
  });
  assert.equal(subscribeCalls, 2);
  assert.equal(activeStoreListeners, 1);
  assert.equal(getActiveAuthLifecycleSubscriberCount(qc), 1);

  // Auth transition triggers clearCount ONCE (no duplicate subscriber double-firing)
  useAuthStore.setState(
    makeSession({
      id: "user-1",
      roles: [{ id: "r1", key: "employee", name: "Employee" }],
      permissions: [PERMISSIONS.ATTENDANCE_CREATE],
    }),
  );
  useAuthStore.getState().reset();
  assert.equal(clearCount, 1);

  // Old unsub1 is a safe no-op; unsub2 cleans up the active listener completely
  unsub1();
  assert.equal(activeStoreListeners, 1);
  unsub2();
  assert.equal(activeStoreListeners, 0);
  assert.equal(getActiveAuthLifecycleSubscriberCount(qc), 0);
  qc.clear();
});

test("17. Employee reportingManager reassignment and termination/status changes invalidate manager leave & Comp-Off caches", async () => {
  const qc = new QueryClient();

  const managerCalKey = ["leave-calendar", "team", "mgr-1", "2026-12-01", "2026-12-31"] as const;
  const pendingKey = ["pending-leave-approvals", "mgr-1", { page: 1 }] as const;
  const orgReqKey = ["org-leave-requests", "team", "mgr-1", { page: 1 }] as const;
  const compOffKey = compOffKeys.teamList({ status: "PENDING", page: 1 }, "mgr-1", "team");
  const wmrPendingKey = workModeRequestKeys.pending("mgr-1", {
    scope: "team",
    page: 1,
    limit: 10,
  });

  const seed = () => {
    qc.setQueryData(managerCalKey, { leaves: [], teamMembers: [{ id: "emp-1" }] });
    qc.setQueryData(pendingKey, { data: [] });
    qc.setQueryData(orgReqKey, { data: [] });
    qc.setQueryData(compOffKey, { data: [] });
    qc.setQueryData(wmrPendingKey, { data: [] });
  };

  // A. Manager reassignment / employee edit
  seed();
  await invalidateEmployeeDetailAndDirectory(qc, "emp-1");
  for (const key of [managerCalKey, pendingKey, orgReqKey, compOffKey, wmrPendingKey]) {
    assert.equal(qc.getQueryState(key)?.isInvalidated, true);
  }

  // B. Employee termination / status change
  seed();
  await invalidateEmployeeStatusQueries(qc, "emp-1");
  for (const key of [managerCalKey, pendingKey, orgReqKey, compOffKey, wmrPendingKey]) {
    assert.equal(qc.getQueryState(key)?.isInvalidated, true);
  }

  // Verify manager-scoped queries configure refetchOnWindowFocus without polling
  const shellSrc = readSrc("src/features/dashboard/components/ManagerWorkspaceShell.tsx");
  const leavesPageSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  const compOffTabSrc = readSrc("src/features/hr/leaves/components/CompOffTabSection.tsx");
  const selectSrc = readSrc("src/features/hr/shared/components/AsyncEmployeeSelect.tsx");
  const providersSrc = readSrc("src/components/providers/AppProviders.tsx");

  assert.ok(shellSrc.includes("refetchOnWindowFocus: true"));
  assert.ok(leavesPageSrc.includes("refetchOnWindowFocus: isManagerWorkspace"));
  assert.ok(leavesPageSrc.includes('refetchOnWindowFocus: calendarMode === "team"'));
  assert.ok(compOffTabSrc.includes('refetchOnWindowFocus: compOffScope === "team"'));
  assert.ok(selectSrc.includes('refetchOnWindowFocus: lookupScope === "team"'));
  assert.equal(shellSrc.includes("refetchInterval"), false);
  // Global QueryClient defaults remain intact
  assert.ok(providersSrc.includes("refetchOnWindowFocus: false"));
  qc.clear();
});
