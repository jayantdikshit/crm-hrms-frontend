import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const readSrc = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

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

const {
  PENDING_WORKSPACE_NAV_TTL_MS,
  isPendingWorkspaceNavigationActive,
  resolveDeepLinkTargetWorkspace,
  resolveWorkspaceSwitchPlan,
} = await import("../src/lib/workspace/workspaceState.ts");
const { useUIStore } = await import("../src/stores/uiStore.ts");
const { apiClient, isAuthRefreshExcludedEndpoint } = await import(
  "../src/lib/api/apiClient.ts"
);
const { acceptInviteRequest, mapAcceptInviteError } = await import(
  "../src/lib/auth/acceptInvite.ts"
);
const { useAuthStore } = await import("../src/stores/authStore.ts");
const { ApiError } = await import("../src/lib/error/apiError.ts");

const HR_PREFIXES = [
  "/hr/employees",
  "/hr/onboarding",
  "/hr/documents",
  "/hr/attendance",
  "/hr/schedules",
  "/hr/holidays",
  "/hr/payroll",
  "/hr/departments",
  "/hr/designations",
  "/hr/branches",
  "/hr/teams",
] as const;

const ESS_PREFIXES = [
  "/attendance",
  "/leaves",
  "/profile",
  "/salary",
  "/onboarding",
  "/expenses",
  "/payslips",
] as const;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function withMockWindowLocation(
  initialPathname: string,
  initialSearch: string,
  fn: (state: { assignedHref: string | null }) => Promise<void>,
) {
  const previousWindow = (globalThis as { window?: unknown }).window;
  const state: { assignedHref: string | null } = { assignedHref: null };
  const locationMock = {
    pathname: initialPathname,
    search: initialSearch,
    get href() {
      return `http://localhost:3001${this.pathname}${this.search}`;
    },
    set href(val: string) {
      state.assignedHref = val;
    },
  };
  (globalThis as { window?: unknown }).window = {
    location: locationMock,
  };
  return fn(state).finally(() => {
    if (previousWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = previousWindow;
    }
  });
}

test("C1.1: Outgoing workspace switches (CRM->HR, HR->CRM, HR->ESS, Manager->HR) are not reverted by stale pathname renders", () => {
  const now = 1_700_000_000_000;
  useUIStore.getState().resetWorkspace();

  try {
    // 1. CRM (/crm/deals) -> HR (/)
    const crmToHrPlan = resolveWorkspaceSwitchPlan("hr", "/crm/deals", [
      "employees.view",
      "leads.view",
    ]);
    assert.deepEqual(crmToHrPlan, { targetRoute: "/", needsNavigation: true });

    useUIStore.getState().beginWorkspaceNavigation({
      targetWorkspace: "hr",
      sourcePathname: "/crm/deals",
      targetPathname: crmToHrPlan.targetRoute,
      startedAt: now,
    });
    useUIStore.getState().setWorkspace("hr", "user-1");

    assert.equal(useUIStore.getState().activeWorkspace, "hr");
    assert.equal(
      isPendingWorkspaceNavigationActive(
        useUIStore.getState().pendingWorkspaceNavigation,
        "/crm/deals",
        "hr",
        now + 20,
      ),
      true,
    );
    // Stale pathname `/crm/deals` must NOT revert `hr` back to `crm`
    assert.equal(
      resolveDeepLinkTargetWorkspace({
        pathname: "/crm/deals",
        isResolvingWorkspace: false,
        canSwitchWorkspace: true,
        effectiveWorkspace: "hr",
        canAccessHrWorkspace: true,
        canAccessManagerWorkspace: false,
        canAccessEssWorkspace: true,
        canAccessCrmWorkspace: true,
        hrOnlyPrefixes: HR_PREFIXES,
        essOnlyPrefixes: ESS_PREFIXES,
        pendingWorkspaceNavigation:
          useUIStore.getState().pendingWorkspaceNavigation,
        now: now + 20,
      }),
      null,
    );

    // Once `/` commits, pending navigation stops blocking and clears cleanly
    assert.equal(
      isPendingWorkspaceNavigationActive(
        useUIStore.getState().pendingWorkspaceNavigation,
        "/",
        "hr",
        now + 40,
      ),
      false,
    );
    useUIStore.getState().clearWorkspaceNavigation();
    assert.equal(useUIStore.getState().pendingWorkspaceNavigation, null);

    // 2. HR (/hr/employees) -> CRM (/crm/leads)
    const hrToCrmPlan = resolveWorkspaceSwitchPlan("crm", "/hr/employees", [
      "employees.view",
      "leads.view",
    ]);
    assert.deepEqual(hrToCrmPlan, {
      targetRoute: "/crm/leads",
      needsNavigation: true,
    });
    useUIStore.getState().beginWorkspaceNavigation({
      targetWorkspace: "crm",
      sourcePathname: "/hr/employees",
      targetPathname: hrToCrmPlan.targetRoute,
      startedAt: now,
    });
    useUIStore.getState().setWorkspace("crm", "user-1");
    assert.equal(
      resolveDeepLinkTargetWorkspace({
        pathname: "/hr/employees",
        isResolvingWorkspace: false,
        canSwitchWorkspace: true,
        effectiveWorkspace: "crm",
        canAccessHrWorkspace: true,
        canAccessManagerWorkspace: false,
        canAccessEssWorkspace: true,
        canAccessCrmWorkspace: true,
        hrOnlyPrefixes: HR_PREFIXES,
        essOnlyPrefixes: ESS_PREFIXES,
        pendingWorkspaceNavigation:
          useUIStore.getState().pendingWorkspaceNavigation,
        now: now + 10,
      }),
      null,
    );
    assert.equal(
      isPendingWorkspaceNavigationActive(
        useUIStore.getState().pendingWorkspaceNavigation,
        "/crm/leads",
        "crm",
        now + 20,
      ),
      false,
    );

    // 3. HR (/hr/employees) -> ESS (/)
    const hrToEssPlan = resolveWorkspaceSwitchPlan("ess", "/hr/employees", [
      "employees.view",
      "attendance.create",
    ]);
    assert.deepEqual(hrToEssPlan, { targetRoute: "/", needsNavigation: true });
    useUIStore.getState().beginWorkspaceNavigation({
      targetWorkspace: "ess",
      sourcePathname: "/hr/employees",
      targetPathname: hrToEssPlan.targetRoute,
      startedAt: now,
    });
    useUIStore.getState().setWorkspace("ess", "user-1");
    assert.equal(
      resolveDeepLinkTargetWorkspace({
        pathname: "/hr/employees",
        isResolvingWorkspace: false,
        canSwitchWorkspace: true,
        effectiveWorkspace: "ess",
        canAccessHrWorkspace: true,
        canAccessManagerWorkspace: false,
        canAccessEssWorkspace: true,
        canAccessCrmWorkspace: false,
        hrOnlyPrefixes: HR_PREFIXES,
        essOnlyPrefixes: ESS_PREFIXES,
        pendingWorkspaceNavigation:
          useUIStore.getState().pendingWorkspaceNavigation,
        now: now + 10,
      }),
      null,
    );

    // 4. Manager (/hr/leaves) -> HR (/) and Manager (/hr/leaves) -> ESS (/)
    const mgrToHrPlan = resolveWorkspaceSwitchPlan("hr", "/hr/leaves", [
      "employees.view",
      "leave_requests.view_pending_approvals",
    ]);
    assert.deepEqual(mgrToHrPlan, { targetRoute: "/", needsNavigation: true });
    useUIStore.getState().beginWorkspaceNavigation({
      targetWorkspace: "ess",
      sourcePathname: "/hr/leaves",
      targetPathname: "/",
      startedAt: now,
    });
    useUIStore.getState().setWorkspace("ess", "user-1");
    assert.equal(
      resolveDeepLinkTargetWorkspace({
        pathname: "/hr/leaves",
        isResolvingWorkspace: false,
        canSwitchWorkspace: true,
        effectiveWorkspace: "ess",
        canAccessHrWorkspace: true,
        canAccessManagerWorkspace: true,
        canAccessEssWorkspace: true,
        canAccessCrmWorkspace: false,
        hrOnlyPrefixes: HR_PREFIXES,
        essOnlyPrefixes: ESS_PREFIXES,
        pendingWorkspaceNavigation:
          useUIStore.getState().pendingWorkspaceNavigation,
        now: now + 10,
      }),
      null,
    );

    // Same-route CRM subpage switch needs no App Router navigation
    assert.deepEqual(
      resolveWorkspaceSwitchPlan("crm", "/crm/deals", ["leads.view"]),
      { targetRoute: "/crm/leads", needsNavigation: false },
    );
  } finally {
    useUIStore.getState().resetWorkspace();
  }
});

test("C1.2: Direct deep links, browser back/forward, abandoned TTL fallback, and store resets behave safely", () => {
  const now = 1_700_000_000_000;
  useUIStore.getState().resetWorkspace();

  try {
    // Direct deep link / browser Back to `/crm/deals` when pendingWorkspaceNavigation is null still syncs to `crm`
    assert.equal(
      resolveDeepLinkTargetWorkspace({
        pathname: "/crm/deals",
        isResolvingWorkspace: false,
        canSwitchWorkspace: true,
        effectiveWorkspace: "hr",
        canAccessHrWorkspace: true,
        canAccessManagerWorkspace: false,
        canAccessEssWorkspace: true,
        canAccessCrmWorkspace: true,
        hrOnlyPrefixes: HR_PREFIXES,
        essOnlyPrefixes: ESS_PREFIXES,
        pendingWorkspaceNavigation: null,
      }),
      "crm",
    );

    // Browser Back to `/hr/employees` from `crm` syncs back to `hr`
    assert.equal(
      resolveDeepLinkTargetWorkspace({
        pathname: "/hr/employees",
        isResolvingWorkspace: false,
        canSwitchWorkspace: true,
        effectiveWorkspace: "crm",
        canAccessHrWorkspace: true,
        canAccessManagerWorkspace: false,
        canAccessEssWorkspace: true,
        canAccessCrmWorkspace: false,
        hrOnlyPrefixes: HR_PREFIXES,
        essOnlyPrefixes: ESS_PREFIXES,
        pendingWorkspaceNavigation: null,
      }),
      "hr",
    );

    // Abandoned / failed navigation past TTL expires cleanly so RoutePermissionGuard never stays stuck
    useUIStore.getState().beginWorkspaceNavigation({
      targetWorkspace: "hr",
      sourcePathname: "/crm/deals",
      targetPathname: "/",
      startedAt: now,
    });
    useUIStore.getState().setWorkspace("hr", "user-1");

    const expiredAt = now + PENDING_WORKSPACE_NAV_TTL_MS + 1;
    assert.equal(
      isPendingWorkspaceNavigationActive(
        useUIStore.getState().pendingWorkspaceNavigation,
        "/crm/deals",
        "hr",
        expiredAt,
      ),
      false,
    );
    assert.equal(
      resolveDeepLinkTargetWorkspace({
        pathname: "/crm/deals",
        isResolvingWorkspace: false,
        canSwitchWorkspace: true,
        effectiveWorkspace: "hr",
        canAccessHrWorkspace: true,
        canAccessManagerWorkspace: false,
        canAccessEssWorkspace: true,
        canAccessCrmWorkspace: true,
        hrOnlyPrefixes: HR_PREFIXES,
        essOnlyPrefixes: ESS_PREFIXES,
        pendingWorkspaceNavigation:
          useUIStore.getState().pendingWorkspaceNavigation,
        now: expiredAt,
      }),
      "crm",
    );

    // Setting workspace to a different target clears mismatched pending navigation
    useUIStore.getState().setWorkspace("ess", "user-1");
    assert.equal(useUIStore.getState().pendingWorkspaceNavigation, null);

    // Verify WorkspaceSwitcher & RoutePermissionGuard wiring
    const switcherSrc = readSrc("src/components/layout/WorkspaceSwitcher.tsx");
    const guardSrc = readSrc("src/components/auth/RoutePermissionGuard.tsx");
    assert.ok(switcherSrc.includes("resolveWorkspaceSwitchPlan("));
    assert.ok(switcherSrc.includes("beginWorkspaceNavigation("));
    assert.ok(switcherSrc.includes("clearWorkspaceNavigation()"));
    assert.ok(guardSrc.includes("isPendingWorkspaceNavigationActive("));
    assert.ok(guardSrc.includes('"popstate"'));
    assert.ok(guardSrc.includes("PENDING_WORKSPACE_NAV_TTL_MS"));
    assert.ok(guardSrc.includes("if (isAwaitingWorkspaceNavigation)"));
  } finally {
    useUIStore.getState().resetWorkspace();
  }
});

test("H3.1: isAuthRefreshExcludedEndpoint matches /auth/accept-invite without matching protected routes", () => {
  assert.equal(isAuthRefreshExcludedEndpoint("/auth/accept-invite"), true);
  assert.equal(
    isAuthRefreshExcludedEndpoint("/api/v1/auth/accept-invite"),
    true,
  );
  assert.equal(
    isAuthRefreshExcludedEndpoint("https://app.example.com/api/v1/auth/accept-invite?foo=1"),
    true,
  );
  assert.equal(isAuthRefreshExcludedEndpoint("/auth/login"), true);
  assert.equal(isAuthRefreshExcludedEndpoint("/auth/refresh"), true);
  assert.equal(isAuthRefreshExcludedEndpoint("/auth/logout"), true);

  assert.equal(isAuthRefreshExcludedEndpoint("/auth/me"), false);
  assert.equal(isAuthRefreshExcludedEndpoint("/employees/me"), false);
  assert.equal(isAuthRefreshExcludedEndpoint("/deals"), false);
});

test("H3.2: /auth/accept-invite 401/expired/invalid errors skip refresh and /login redirect and map to inline UI errors", async () => {
  const originalFetch = globalThis.fetch;
  useAuthStore.getState().reset();

  try {
    // 1. Invalid credentials (401) -> no /auth/refresh, no /login redirect, Password Verification Failed
    await withMockWindowLocation(
      "/accept-invitation",
      "?token=abcdef1234567890abcdef",
      async (winState) => {
        const calledUrls: string[] = [];
        globalThis.fetch = (async (input: RequestInfo | URL) => {
          const url = String(input);
          calledUrls.push(url);
          if (url.endsWith("/api/v1/auth/refresh")) {
            return jsonResponse({ success: true }, 200);
          }
          return jsonResponse(
            {
              error: {
                code: "UNAUTHORIZED",
                message: "Invalid password for existing user account.",
              },
            },
            401,
          );
        }) as typeof fetch;

        let caught: unknown = null;
        try {
          await useAuthStore.getState().acceptInvite({
            token: "abcdef1234567890abcdef",
            password: "WrongPassword1!",
          });
        } catch (err) {
          caught = err;
        }

        assert.ok(caught instanceof ApiError);
        assert.equal(caught.status, 401);
        assert.deepEqual(calledUrls, ["/api/v1/auth/accept-invite"]);
        assert.equal(winState.assignedHref, null);
        assert.deepEqual(mapAcceptInviteError(caught), {
          title: "Password Verification Failed",
          description:
            "An active account already exists for your work email. Please enter your existing account password to link your employee profile.",
        });
      },
    );

    // 2. Expired invitation (400 / 401 with expired message) -> inline Invitation Expired
    await withMockWindowLocation(
      "/accept-invitation",
      "?token=expiredtoken12345678",
      async (winState) => {
        const calledUrls: string[] = [];
        globalThis.fetch = (async (input: RequestInfo | URL) => {
          const url = String(input);
          calledUrls.push(url);
          return jsonResponse(
            { message: "Invitation link has expired." },
            401,
          );
        }) as typeof fetch;

        let caught: unknown = null;
        try {
          await acceptInviteRequest({
            token: "expiredtoken12345678",
            password: "StrongPassword1!",
          });
        } catch (err) {
          caught = err;
        }

        assert.ok(caught instanceof ApiError);
        assert.deepEqual(calledUrls, ["/api/v1/auth/accept-invite"]);
        assert.equal(winState.assignedHref, null);
        assert.deepEqual(mapAcceptInviteError(caught), {
          title: "Invitation Expired",
          description:
            "This onboarding invitation link has expired. Please contact HR to issue a new invitation.",
        });
      },
    );

    // 3. Invalid / malformed invitation (400 & 404) -> inline error, no refresh, no redirect
    await withMockWindowLocation(
      "/accept-invitation",
      "?token=invalidtoken12345678",
      async (winState) => {
        const calledUrls: string[] = [];
        globalThis.fetch = (async (input: RequestInfo | URL) => {
          const url = String(input);
          calledUrls.push(url);
          return jsonResponse({ message: "Invalid invitation token." }, 400);
        }) as typeof fetch;

        let caught400: unknown = null;
        try {
          await acceptInviteRequest({
            token: "invalidtoken12345678",
            password: "StrongPassword1!",
          });
        } catch (err) {
          caught400 = err;
        }

        assert.ok(caught400 instanceof ApiError);
        assert.equal(caught400.status, 400);
        assert.deepEqual(calledUrls, ["/api/v1/auth/accept-invite"]);
        assert.equal(winState.assignedHref, null);
        assert.deepEqual(mapAcceptInviteError(caught400), {
          title: "Invalid Invitation or Password",
          description: "Invalid invitation token.",
        });
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
    useAuthStore.getState().reset();
  }
});

test("H3.3: Normal protected API 401 still refreshes token or redirects to /login when refresh fails", async () => {
  const originalFetch = globalThis.fetch;

  try {
    // 1. Refresh succeeds -> retries protected endpoint transparently
    await withMockWindowLocation("/hr/employees", "", async (winState) => {
      let attempt = 0;
      const calledUrls: string[] = [];
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = String(input);
        calledUrls.push(url);
        if (url.endsWith("/api/v1/auth/refresh")) {
          return jsonResponse({ success: true }, 200);
        }
        attempt += 1;
        if (attempt === 1) {
          return jsonResponse({ message: "Access token expired" }, 401);
        }
        return jsonResponse({ success: true, data: { id: "e1" } }, 200);
      }) as typeof fetch;

      const res = await apiClient<{ success: boolean; data: { id: string } }>(
        "/employees/me",
      );
      assert.equal(res.data.id, "e1");
      assert.deepEqual(calledUrls, [
        "/api/v1/employees/me",
        "/api/v1/auth/refresh",
        "/api/v1/employees/me",
      ]);
      assert.equal(winState.assignedHref, null);
    });

    // 2. Refresh fails on protected route -> redirects to /login?redirectTo=...
    await withMockWindowLocation(
      "/hr/employees",
      "?page=2",
      async (winState) => {
        const calledUrls: string[] = [];
        globalThis.fetch = (async (input: RequestInfo | URL) => {
          const url = String(input);
          calledUrls.push(url);
          if (url.endsWith("/api/v1/auth/refresh")) {
            return jsonResponse({ message: "Refresh expired" }, 401);
          }
          return jsonResponse({ message: "Unauthorized" }, 401);
        }) as typeof fetch;

        await assert.rejects(
          () => apiClient("/employees/me"),
          (err: unknown) => err instanceof ApiError && err.status === 401,
        );
        assert.deepEqual(calledUrls, [
          "/api/v1/employees/me",
          "/api/v1/auth/refresh",
        ]);
        assert.equal(
          winState.assignedHref,
          "/login?redirectTo=%2Fhr%2Femployees%3Fpage%3D2",
        );
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
