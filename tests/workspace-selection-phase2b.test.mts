import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";
import type { WorkspaceId } from "../src/lib/workspace/workspaceState.ts";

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

const { PERMISSIONS } = await import("../src/lib/permissions/permissions.ts");
const {
  evaluateWorkspaceState,
  resolveWorkspaceLandingRoute,
  isValidWorkspaceId,
} = await import("../src/lib/workspace/workspaceState.ts");
const {
  readStoredWorkspace,
  writeStoredWorkspace,
  useUIStore,
} = await import("../src/stores/uiStore.ts");

function installMockSessionStorage() {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
  (
    globalThis as unknown as { window?: { sessionStorage: typeof mockStorage } }
  ).window = {
    sessionStorage: mockStorage,
  };
  return {
    store,
    cleanup: () => {
      useUIStore.getState().resetWorkspace();
      delete (globalThis as unknown as { window?: unknown }).window;
    },
  };
}

test("1. Employee with ESS only enters ESS directly and skips workspace selection", () => {
  const state = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "u-ess",
    isSuperAdmin: false,
    isHrAdmin: false,
    hasHrCapability: false,
    isManager: false,
    hasManagerCapability: false,
    isEmployee: true,
    hasEssCapability: true,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasCrmPermissions: false,
    isHrmsRestricted: false,
    canViewMyProfile: true,
    hasDirectReports: true,
    activeWorkspace: null,
  });

  assert.deepEqual(state.availableWorkspaces, ["ess"]);
  assert.equal(state.effectiveWorkspace, "ess");
  assert.equal(state.defaultWorkspace, "ess");
  assert.equal(state.canSwitchWorkspace, false);
  assert.equal(state.requiresWorkspaceSelection, false);
  assert.equal(state.isWorkspaceVisible, true);
});

test("2. HR + ESS user requires selection in fresh tab and switches cleanly", () => {
  const fresh = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "u-hr-ess",
    isSuperAdmin: false,
    isHrAdmin: true,
    hasHrCapability: true,
    hasManagerCapability: false,
    isEmployee: true,
    hasEssCapability: true,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasCrmPermissions: false,
    isHrmsRestricted: false,
    canViewMyProfile: true,
    hasDirectReports: true,
    activeWorkspace: null,
  });

  assert.deepEqual(fresh.availableWorkspaces, ["hr", "ess"]);
  assert.equal(fresh.canSwitchWorkspace, true);
  assert.equal(fresh.requiresWorkspaceSelection, true);

  const selectedEss = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "u-hr-ess",
    isSuperAdmin: false,
    isHrAdmin: true,
    hasHrCapability: true,
    hasManagerCapability: false,
    isEmployee: true,
    hasEssCapability: true,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasCrmPermissions: false,
    isHrmsRestricted: false,
    canViewMyProfile: true,
    activeWorkspace: "ess",
    workspaceUserId: "u-hr-ess",
  });

  assert.equal(selectedEss.effectiveWorkspace, "ess");
  assert.equal(selectedEss.requiresWorkspaceSelection, false);
});

test("3. Manager + ESS user sees Manager and ESS workspaces", () => {
  const fresh = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "u-mgr-ess",
    isSuperAdmin: false,
    isHrAdmin: false,
    hasHrCapability: false,
    isManager: true,
    hasManagerCapability: true,
    isEmployee: true,
    hasEssCapability: true,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasCrmPermissions: false,
    isHrmsRestricted: false,
    canViewMyProfile: true,
    hasDirectReports: true,
    activeWorkspace: null,
  });

  assert.deepEqual(fresh.availableWorkspaces, ["manager", "ess"]);
  assert.equal(fresh.canAccessManagerWorkspace, true);
  assert.equal(fresh.canAccessEssWorkspace, true);
  assert.equal(fresh.canSwitchWorkspace, true);
  assert.equal(fresh.requiresWorkspaceSelection, true);

  const pickedManager = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "u-mgr-ess",
    isSuperAdmin: false,
    isHrAdmin: false,
    hasHrCapability: false,
    isManager: true,
    hasManagerCapability: true,
    isEmployee: true,
    hasEssCapability: true,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasCrmPermissions: false,
    isHrmsRestricted: false,
    canViewMyProfile: true,
    hasDirectReports: true,
    activeWorkspace: "manager",
    workspaceUserId: "u-mgr-ess",
  });

  assert.equal(pickedManager.effectiveWorkspace, "manager");
  assert.equal(pickedManager.requiresWorkspaceSelection, false);
});

test("4. HR + Manager + ESS user supports all three HRMS workspaces", () => {
  const state = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "u-hr-mgr-ess",
    isSuperAdmin: false,
    isHrAdmin: true,
    hasHrCapability: true,
    isManager: true,
    hasManagerCapability: true,
    isEmployee: true,
    hasEssCapability: true,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasCrmPermissions: false,
    isHrmsRestricted: false,
    canViewMyProfile: true,
    hasDirectReports: true,
    activeWorkspace: "manager",
    workspaceUserId: "u-hr-mgr-ess",
  });

  assert.deepEqual(state.availableWorkspaces, ["hr", "manager", "ess"]);
  assert.equal(state.effectiveWorkspace, "manager");
  assert.equal(state.canSwitchWorkspace, true);
  assert.equal(state.requiresWorkspaceSelection, false);
});

test("5. HR + CRM user gets HR and CRM workspaces without losing either", () => {
  const fresh = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "u-hr-crm",
    isSuperAdmin: false,
    isHrAdmin: true,
    hasHrCapability: true,
    hasManagerCapability: false,
    isEmployee: false,
    hasEssCapability: false,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasCrmPermissions: true,
    isHrmsRestricted: false,
    canViewMyProfile: false,
    activeWorkspace: null,
  });

  assert.deepEqual(fresh.availableWorkspaces, ["hr", "crm"]);
  assert.equal(fresh.canAccessHrWorkspace, true);
  assert.equal(fresh.canAccessCrmWorkspace, true);
  assert.equal(fresh.canAccessEssWorkspace, false);
  assert.equal(fresh.canSwitchWorkspace, true);
  assert.equal(fresh.isWorkspaceVisible, true);
  assert.equal(fresh.requiresWorkspaceSelection, true);

  const selectedCrm = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "u-hr-crm",
    isSuperAdmin: false,
    isHrAdmin: true,
    hasHrCapability: true,
    hasManagerCapability: false,
    isEmployee: false,
    hasEssCapability: false,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasCrmPermissions: true,
    isHrmsRestricted: false,
    canViewMyProfile: false,
    activeWorkspace: "crm",
    workspaceUserId: "u-hr-crm",
  });

  assert.equal(selectedCrm.effectiveWorkspace, "crm");
  assert.equal(selectedCrm.requiresWorkspaceSelection, false);
});

test("6. CRM + ESS user gets ESS and CRM workspaces", () => {
  const fresh = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "u-crm-ess",
    isSuperAdmin: false,
    isHrAdmin: false,
    hasHrCapability: false,
    hasManagerCapability: false,
    isEmployee: true,
    hasEssCapability: true,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasCrmPermissions: true,
    isHrmsRestricted: false,
    canViewMyProfile: true,
    hasDirectReports: true,
    activeWorkspace: null,
  });

  assert.deepEqual(fresh.availableWorkspaces, ["ess", "crm"]);
  assert.equal(fresh.canSwitchWorkspace, true);
  assert.equal(fresh.isWorkspaceVisible, true);
  assert.equal(fresh.requiresWorkspaceSelection, true);

  const selectedCrm = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "u-crm-ess",
    isSuperAdmin: false,
    isHrAdmin: false,
    hasHrCapability: false,
    hasManagerCapability: false,
    isEmployee: true,
    hasEssCapability: true,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasCrmPermissions: true,
    isHrmsRestricted: false,
    canViewMyProfile: true,
    activeWorkspace: "crm",
    workspaceUserId: "u-crm-ess",
  });

  assert.equal(selectedCrm.effectiveWorkspace, "crm");
  assert.equal(selectedCrm.requiresWorkspaceSelection, false);
});

test("7. User with all four workspaces supports selection and switching across all four", () => {
  const allWorkspaces: WorkspaceId[] = ["hr", "manager", "ess", "crm"];
  for (const chosen of allWorkspaces) {
    const state = evaluateWorkspaceState({
      isAuthenticated: true,
      userId: "u-all-4",
      isSuperAdmin: false,
      isHrAdmin: true,
      hasHrCapability: true,
      isManager: true,
      hasManagerCapability: true,
      isEmployee: true,
      hasEssCapability: true,
      hasHrmsAccess: true,
      hasCrmAccess: true,
      hasCrmPermissions: true,
      isHrmsRestricted: false,
      canViewMyProfile: true,
      hasDirectReports: true,
      activeWorkspace: chosen,
      workspaceUserId: "u-all-4",
    });

    assert.deepEqual(state.availableWorkspaces, ["hr", "manager", "ess", "crm"]);
    assert.equal(state.effectiveWorkspace, chosen);
    assert.equal(state.canSwitchWorkspace, true);
    assert.equal(state.requiresWorkspaceSelection, false);
  }
});

test("8. Same-tab refresh restores valid persisted workspace per user", () => {
  const mock = installMockSessionStorage();
  try {
    useUIStore.getState().setWorkspace("manager", "u-refresh");
    assert.equal(readStoredWorkspace("u-refresh"), "manager");

    // Simulate store reset on full page reload within same tab (sessionStorage remains)
    useUIStore.setState({ activeWorkspace: null, workspaceUserId: null });
    const restored = readStoredWorkspace("u-refresh");
    assert.equal(restored, "manager");

    useUIStore.getState().setWorkspace(restored!, "u-refresh");
    const state = evaluateWorkspaceState({
      isAuthenticated: true,
      userId: "u-refresh",
      isSuperAdmin: false,
      isHrAdmin: true,
      hasHrCapability: true,
      isManager: true,
      hasManagerCapability: true,
      isEmployee: true,
      hasEssCapability: true,
      hasHrmsAccess: true,
      hasCrmAccess: true,
      hasCrmPermissions: true,
      isHrmsRestricted: false,
      canViewMyProfile: true,
      hasDirectReports: true,
      activeWorkspace: useUIStore.getState().activeWorkspace,
      workspaceUserId: useUIStore.getState().workspaceUserId,
    });

    assert.equal(state.effectiveWorkspace, "manager");
    assert.equal(state.requiresWorkspaceSelection, false);
  } finally {
    mock.cleanup();
  }
});

test("9. New-tab behavior with empty sessionStorage sends multi-workspace user to /workspace", () => {
  const mock = installMockSessionStorage();
  try {
    assert.equal(readStoredWorkspace("u-newtab"), null);

    const multi = evaluateWorkspaceState({
      isAuthenticated: true,
      userId: "u-newtab",
      isSuperAdmin: false,
      isHrAdmin: true,
      hasHrCapability: true,
      isEmployee: false,
      hasEssCapability: false,
      hasHrmsAccess: true,
      hasCrmAccess: true,
      hasCrmPermissions: true,
      isHrmsRestricted: false,
      canViewMyProfile: false,
      activeWorkspace: null,
      workspaceUserId: null,
    });
    assert.equal(multi.requiresWorkspaceSelection, true);

    const single = evaluateWorkspaceState({
      isAuthenticated: true,
      userId: "u-newtab-single",
      isSuperAdmin: false,
      isHrAdmin: false,
      hasHrCapability: false,
      isEmployee: true,
      hasEssCapability: true,
      hasHrmsAccess: true,
      hasCrmAccess: false,
      hasCrmPermissions: false,
      isHrmsRestricted: false,
      canViewMyProfile: true,
      activeWorkspace: null,
      workspaceUserId: null,
    });
    assert.equal(single.requiresWorkspaceSelection, false);
    assert.equal(single.effectiveWorkspace, "ess");
  } finally {
    mock.cleanup();
  }
});

test("10. Invalid, malformed, or outdated stored workspace is safely ignored", () => {
  const mock = installMockSessionStorage();
  try {
    assert.equal(isValidWorkspaceId("manager"), true);
    assert.equal(isValidWorkspaceId("admin"), false);
    assert.equal(isValidWorkspaceId(null), false);

    mock.store.set("hrms_active_workspace", "{malformed-json");
    assert.equal(readStoredWorkspace("u-1"), null);

    mock.store.set(
      "hrms_active_workspace",
      JSON.stringify({ userId: "u-1", workspace: "legacy-admin" }),
    );
    assert.equal(readStoredWorkspace("u-1"), null);

    mock.store.set(
      "hrms_active_workspace",
      JSON.stringify({ userId: "", workspace: "hr" }),
    );
    assert.equal(readStoredWorkspace(""), null);

    // Even if tampered value was passed into evaluateWorkspaceState directly
    const tampered = evaluateWorkspaceState({
      isAuthenticated: true,
      userId: "u-1",
      isSuperAdmin: false,
      isHrAdmin: true,
      hasHrCapability: true,
      isEmployee: true,
      hasEssCapability: true,
      hasHrmsAccess: true,
      hasCrmAccess: false,
      hasCrmPermissions: false,
      isHrmsRestricted: false,
      canViewMyProfile: true,
      activeWorkspace: "invalid" as WorkspaceId,
      workspaceUserId: "u-1",
    });
    assert.equal(tampered.requiresWorkspaceSelection, true);
    assert.equal(tampered.effectiveWorkspace, "hr");
  } finally {
    mock.cleanup();
  }
});

test("11. Revoked stored workspace sends multi-workspace user to selection or falls back to single remaining workspace", () => {
  // Case A: User had HR + Manager + ESS with active="manager", then Manager is revoked -> 2 remain -> require re-selection
  const revokedToMulti = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "u-revoked",
    isSuperAdmin: false,
    isHrAdmin: true,
    hasHrCapability: true,
    isManager: false,
    hasManagerCapability: false,
    isEmployee: true,
    hasEssCapability: true,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasCrmPermissions: false,
    isHrmsRestricted: false,
    canViewMyProfile: true,
    activeWorkspace: "manager",
    workspaceUserId: "u-revoked",
  });
  assert.deepEqual(revokedToMulti.availableWorkspaces, ["hr", "ess"]);
  assert.equal(revokedToMulti.requiresWorkspaceSelection, true);
  assert.equal(revokedToMulti.effectiveWorkspace, "hr");

  // Case B: User had HR + CRM with active="hr", then HRMS access is restricted -> only "crm" remains -> direct entry to "crm"
  const revokedToSingle = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "u-revoked",
    isSuperAdmin: false,
    isHrAdmin: true,
    hasHrCapability: true,
    isEmployee: true,
    hasEssCapability: true,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasCrmPermissions: true,
    isHrmsRestricted: true,
    canViewMyProfile: false,
    activeWorkspace: "hr",
    workspaceUserId: "u-revoked",
  });
  assert.deepEqual(revokedToSingle.availableWorkspaces, ["crm"]);
  assert.equal(revokedToSingle.canSwitchWorkspace, false);
  assert.equal(revokedToSingle.requiresWorkspaceSelection, false);
  assert.equal(revokedToSingle.effectiveWorkspace, "crm");
});

test("12. Logout and another user login never leaks previous user's workspace", () => {
  const mock = installMockSessionStorage();
  try {
    useUIStore.getState().setWorkspace("crm", "user-alice");
    assert.equal(readStoredWorkspace("user-alice"), "crm");
    assert.equal(readStoredWorkspace("user-bob"), null);

    // Even if user-bob evaluates before resetWorkspace completes, mismatched userId cannot reuse Alice's selection
    const crossUser = evaluateWorkspaceState({
      isAuthenticated: true,
      userId: "user-bob",
      isSuperAdmin: false,
      isHrAdmin: true,
      hasHrCapability: true,
      isEmployee: false,
      hasEssCapability: false,
      hasHrmsAccess: true,
      hasCrmAccess: true,
      hasCrmPermissions: true,
      isHrmsRestricted: false,
      canViewMyProfile: false,
      activeWorkspace: useUIStore.getState().activeWorkspace,
      workspaceUserId: useUIStore.getState().workspaceUserId,
    });
    assert.equal(crossUser.requiresWorkspaceSelection, true);

    useUIStore.getState().resetWorkspace();
    assert.equal(useUIStore.getState().activeWorkspace, null);
    assert.equal(useUIStore.getState().workspaceUserId, null);
    assert.equal(readStoredWorkspace("user-alice"), null);
    writeStoredWorkspace("crm", "user-alice");
    assert.equal(readStoredWorkspace("user-bob"), null);
  } finally {
    mock.cleanup();
  }
});

test("13. Super Admin unified mode ignores stored workspace and hides switcher", () => {
  const sa = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "u-super",
    isSuperAdmin: true,
    isHrAdmin: true,
    hasHrCapability: false,
    isManager: false,
    hasManagerCapability: false,
    isEmployee: false,
    hasEssCapability: false,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasCrmPermissions: true,
    isHrmsRestricted: false,
    canViewMyProfile: true,
    activeWorkspace: "crm",
    workspaceUserId: "u-super",
  });

  assert.equal(sa.isUnifiedAdminMode, true);
  assert.deepEqual(sa.availableWorkspaces, []);
  assert.equal(sa.canSwitchWorkspace, false);
  assert.equal(sa.requiresWorkspaceSelection, false);
  assert.equal(sa.isWorkspaceVisible, false);
});

test("14. Workspace switching, landing routes, /workspace cards, WorkspaceSwitcher, and RoutePermissionGuard stay aligned", () => {
  assert.equal(
    resolveWorkspaceLandingRoute("ess", [PERMISSIONS.ATTENDANCE_CREATE]),
    "/",
  );
  assert.equal(
    resolveWorkspaceLandingRoute("manager", [PERMISSIONS.LEAVE_REQUESTS_APPROVE]),
    "/",
  );
  assert.equal(
    resolveWorkspaceLandingRoute("hr", [PERMISSIONS.EMPLOYEES_VIEW]),
    "/",
  );
  assert.equal(
    resolveWorkspaceLandingRoute("crm", [PERMISSIONS.DEALS_VIEW]),
    "/crm/deals",
  );
  assert.equal(
    resolveWorkspaceLandingRoute("crm", [PERMISSIONS.LEADS_VIEW]),
    "/crm/leads",
  );
  assert.equal(resolveWorkspaceLandingRoute("crm", []), "/");

  const workspacePageSrc = readSrc("src/app/(protected)/workspace/page.tsx");
  assert.ok(workspacePageSrc.includes("ESS — My Self Service"));
  assert.ok(workspacePageSrc.includes("Manager — My Team"));
  assert.ok(workspacePageSrc.includes("HR — HR Management"));
  assert.ok(workspacePageSrc.includes("CRM — CRM Workspace"));
  assert.ok(workspacePageSrc.includes("availableWorkspaces.map"));

  const switcherSrc = readSrc("src/components/layout/WorkspaceSwitcher.tsx");
  assert.ok(switcherSrc.includes('id: "hr"'));
  assert.ok(switcherSrc.includes('id: "manager"'));
  assert.ok(switcherSrc.includes('id: "ess"'));
  assert.ok(switcherSrc.includes('id: "crm"'));
  assert.ok(switcherSrc.includes("availableWorkspaces.includes(workspace)"));
  assert.ok(switcherSrc.includes("isUnifiedAdminMode || !isWorkspaceVisible"));

  const guardSrc = readSrc("src/components/auth/RoutePermissionGuard.tsx");
  const workspaceStateSrc = readSrc("src/lib/workspace/workspaceState.ts");
  assert.ok(guardSrc.includes("canAccessCrmWorkspace"));
  assert.ok(guardSrc.includes("resolveDeepLinkTargetWorkspace("));
  assert.ok(guardSrc.includes("switchWorkspace(pendingWorkspaceTarget)"));
  assert.ok(workspaceStateSrc.includes('return "crm";'));
});
