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
  assignUserRoles,
  computeRolePermissionDiff,
  createRole,
  getAllPermissionsCatalog,
  getSystemRoles,
  RoleUpdatePartialError,
  updateRoleDetails,
  updateRolePermissions,
} = await import("../src/features/dashboard/dashboardService.ts");

const { ROUTE_PERMISSIONS } = await import(
  "../src/lib/permissions/routePermissions.ts"
);
const { PERMISSIONS } = await import("../src/lib/permissions/permissions.ts");

const ROLE_ID = "65b1c9e8d4a3e2f1a8b9c401";
const USER_ID = "65b1c9e8d4a3e2f1a8b9c402";
const PERM_A = "65b1c9e8d4a3e2f1a8b9c501";
const PERM_B = "65b1c9e8d4a3e2f1a8b9c502";
const PERM_C = "65b1c9e8d4a3e2f1a8b9c503";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("1. Creating a custom role sends POST /roles with permissionIds", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body: unknown }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = init?.method || "GET";
    const body =
      typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    calls.push({ url, method, body });

    return jsonResponse(
      {
        success: true,
        data: {
          id: ROLE_ID,
          name: "QA Auditor",
          key: "qa-auditor",
          description: "Read-only audit access",
          isSystemRole: false,
          isActive: true,
          permissionIds: [PERM_A, PERM_B],
        },
      },
      201,
    );
  }) as typeof fetch;

  try {
    const role = await createRole({
      name: "QA Auditor",
      key: "qa-auditor",
      description: "Read-only audit access",
      permissionIds: [PERM_A, PERM_B],
    });

    assert.equal(role.id, ROLE_ID);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, "POST");
    assert.ok(calls[0].url.endsWith("/roles"));
    assert.deepEqual(calls[0].body, {
      name: "QA Auditor",
      key: "qa-auditor",
      description: "Read-only audit access",
      permissionIds: [PERM_A, PERM_B],
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("2. Updating role metadata without changing permissions sends only PATCH /roles/:id without permissionIds", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body: unknown }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = init?.method || "GET";
    const body =
      typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    calls.push({ url, method, body });

    return jsonResponse({
      success: true,
      data: {
        id: ROLE_ID,
        name: "Updated Title",
        key: "qa-auditor",
        description: "Updated desc",
        isDefault: true,
        permissionIds: [PERM_A],
      },
    });
  }) as typeof fetch;

  try {
    const updated = await updateRoleDetails(ROLE_ID, {
      name: "Updated Title",
      description: "Updated desc",
      isDefault: true,
      permissionIds: [PERM_A],
      originalPermissionIds: [PERM_A],
    });

    assert.equal(updated?.name, "Updated Title");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, "PATCH");
    assert.ok(calls[0].url.endsWith(`/roles/${ROLE_ID}`));
    assert.deepEqual(calls[0].body, {
      name: "Updated Title",
      description: "Updated desc",
      isDefault: true,
    });
    assert.equal("permissionIds" in (calls[0].body as object), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("3 & 4. updateRolePermissions sends addPermissionIds and removePermissionIds separately to PATCH /roles/:id/permissions", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body: unknown }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = init?.method || "GET";
    const body =
      typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    calls.push({ url, method, body });

    return jsonResponse({
      success: true,
      data: {
        id: ROLE_ID,
        key: "qa-auditor",
        name: "QA Auditor",
        permissionIds: [PERM_A, PERM_B],
      },
    });
  }) as typeof fetch;

  try {
    await updateRolePermissions(ROLE_ID, { addPermissionIds: [PERM_B, PERM_B] });
    await updateRolePermissions(ROLE_ID, { removePermissionIds: [PERM_A] });

    assert.equal(calls.length, 2);
    assert.equal(calls[0].method, "PATCH");
    assert.ok(calls[0].url.endsWith(`/roles/${ROLE_ID}/permissions`));
    assert.deepEqual(calls[0].body, { addPermissionIds: [PERM_B] });

    assert.equal(calls[1].method, "PATCH");
    assert.ok(calls[1].url.endsWith(`/roles/${ROLE_ID}/permissions`));
    assert.deepEqual(calls[1].body, { removePermissionIds: [PERM_A] });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("5. Updating metadata plus simultaneous additions and removals sends sequential contract-aligned requests", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body: unknown }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = init?.method || "GET";
    const body =
      typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    calls.push({ url, method, body });

    return jsonResponse({
      success: true,
      data: {
        id: ROLE_ID,
        key: "qa-auditor",
        name: "QA Lead",
        permissionIds: [PERM_B, PERM_C],
      },
    });
  }) as typeof fetch;

  try {
    const res = await updateRoleDetails(ROLE_ID, {
      name: "QA Lead",
      permissionIds: [PERM_B, PERM_C],
      originalPermissionIds: [PERM_A, PERM_B],
    });

    assert.equal(res?.name, "QA Lead");
    assert.equal(calls.length, 3);
    assert.ok(calls[0].url.endsWith(`/roles/${ROLE_ID}`));
    assert.deepEqual(calls[0].body, { name: "QA Lead" });

    assert.ok(calls[1].url.endsWith(`/roles/${ROLE_ID}/permissions`));
    assert.deepEqual(calls[1].body, { addPermissionIds: [PERM_C] });

    assert.ok(calls[2].url.endsWith(`/roles/${ROLE_ID}/permissions`));
    assert.deepEqual(calls[2].body, { removePermissionIds: [PERM_A] });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("6. No-op permission or metadata updates send zero HTTP requests", async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalled = 0;

  globalThis.fetch = (async () => {
    fetchCalled += 1;
    return jsonResponse({ success: true, data: {} });
  }) as typeof fetch;

  try {
    const diff = computeRolePermissionDiff([PERM_A, PERM_B], [PERM_B, PERM_A]);
    assert.deepEqual(diff, {
      addPermissionIds: [],
      removePermissionIds: [],
      hasChanges: false,
    });

    const pRes = await updateRolePermissions(ROLE_ID, {});
    const dRes = await updateRoleDetails(ROLE_ID, {
      permissionIds: [PERM_A, PERM_B],
      originalPermissionIds: [PERM_B, PERM_A],
    });

    assert.equal(pRes, null);
    assert.equal(dRes, null);
    assert.equal(fetchCalled, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("7 & 8. EmployeePermissionMatrix uses PATCH /roles/:id/permissions, locks toggles, and handles errors safely", async () => {
  const matrixSrc = readSrc(
    "src/features/dashboard/components/EmployeePermissionMatrix.tsx",
  );
  // Uses addPermissionIds / removePermissionIds and never calls updateRoleDetails
  assert.ok(matrixSrc.includes("addPermissionIds: [permId]"));
  assert.ok(matrixSrc.includes("removePermissionIds: [permId]"));
  assert.equal(matrixSrc.includes("updateRoleDetails"), false);
  // Locks duplicate/concurrent toggle clicks and only commits localRoles after API resolve
  assert.ok(matrixSrc.includes("toggleLockRef"));
  assert.ok(matrixSrc.includes("togglingPermId !== null"));
  const awaitIdx = matrixSrc.indexOf("await updateRolePermissions(");
  const setLocalIdx = matrixSrc.indexOf("setLocalRoles(");
  // Find setLocalRoles call inside handleTogglePermission (after awaitIdx)
  const commitIdx = matrixSrc.indexOf("setLocalRoles(", awaitIdx);
  assert.ok(awaitIdx > 0 && setLocalIdx > 0 && commitIdx > awaitIdx);

  // Runtime check: API failure rejects without mutating local state
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    jsonResponse({ message: "Forbidden: system role cannot be edited" }, 403)) as typeof fetch;

  try {
    await assert.rejects(() =>
      updateRolePermissions(ROLE_ID, { addPermissionIds: [PERM_A] }),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("9. Partial failure when metadata succeeds and permission update fails throws RoleUpdatePartialError and RoleManagerPanel refreshes", async () => {
  const originalFetch = globalThis.fetch;
  let callIndex = 0;

  globalThis.fetch = (async () => {
    callIndex += 1;
    if (callIndex === 1) {
      return jsonResponse({
        success: true,
        data: {
          id: ROLE_ID,
          key: "qa-auditor",
          name: "QA Updated",
          permissionIds: [PERM_A],
        },
      });
    }
    return jsonResponse({ message: "Permission ID invalid" }, 400);
  }) as typeof fetch;

  try {
    await assert.rejects(
      () =>
        updateRoleDetails(ROLE_ID, {
          name: "QA Updated",
          permissionIds: [PERM_A, PERM_B],
          originalPermissionIds: [PERM_A],
        }),
      (err: unknown) => {
        assert.ok(err instanceof RoleUpdatePartialError);
        assert.equal(err.metadataUpdated, true);
        assert.equal(err.permissionsPartiallyUpdated, false);
        assert.equal(err.latestRole?.name, "QA Updated");
        return true;
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  const panelSrc = readSrc(
    "src/features/dashboard/components/RoleManagerPanel.tsx",
  );
  assert.ok(panelSrc.includes("RoleUpdatePartialError"));
  assert.ok(panelSrc.includes("Partial update"));
  assert.ok(panelSrc.includes("submitLockRef"));
  assert.ok(panelSrc.includes("computeRolePermissionDiff"));
});

test("10 & 11. System roles stay protected and user-role assignment remains intact", async () => {
  const panelSrc = readSrc(
    "src/features/dashboard/components/RoleManagerPanel.tsx",
  );
  const matrixSrc = readSrc(
    "src/features/dashboard/components/EmployeePermissionMatrix.tsx",
  );
  const assignSrc = readSrc(
    "src/features/dashboard/components/AssignRoleModal.tsx",
  );

  assert.ok(panelSrc.includes("r.isSystemRole || r.key === \"super-admin\""));
  assert.ok(
    panelSrc.includes("role.isSystemRole || role.key === \"super-admin\""),
  );
  assert.ok(
    matrixSrc.includes("activeRole.isSystemRole") &&
      matrixSrc.includes('(activeRole.key ?? "").trim().toLowerCase() === "super-admin"'),
  );
  assert.ok(assignSrc.includes("assignUserRoles(selectedUserId, selectedRoleIds)"));

  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body: unknown }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = init?.method || "GET";
    const body =
      typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    calls.push({ url, method, body });
    return jsonResponse({ success: true, message: "Roles assigned" });
  }) as typeof fetch;

  try {
    const res = await assignUserRoles(USER_ID, [ROLE_ID]);
    assert.equal(res.success, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, "PUT");
    assert.ok(calls[0].url.endsWith(`/users/${USER_ID}/roles`));
    assert.deepEqual(calls[0].body, { roleIds: [ROLE_ID] });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("12. /admin/roles System Administration isolation, HR navigation separation, and dashboard deduplication", () => {
  // HR-prefixed role route and rule are removed
  assert.equal(
    fs.existsSync(path.join(root, "src/app/(protected)/hr/roles/page.tsx")),
    false,
  );
  assert.equal(
    ROUTE_PERMISSIONS.some((r) => r.prefix === "/hr/roles"),
    false,
  );

  // System Administration route /admin/roles enforces RBAC permissions
  const rolesRule = ROUTE_PERMISSIONS.find((r) => r.prefix === "/admin/roles");
  assert.ok(rolesRule);
  assert.equal(rolesRule.anyOf.includes(PERMISSIONS.ROLES_VIEW), true);
  assert.equal(rolesRule.anyOf.includes(PERMISSIONS.ROLES_CREATE), true);
  assert.equal(rolesRule.anyOf.includes(PERMISSIONS.ROLES_EDIT), true);

  // Sidebar removes Roles & Permissions / Permission Matrix from HR & People and isolates it in System Administration
  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");
  assert.equal(sidebarSrc.includes('href: "/hr/roles"'), false);
  const hrNavMatch = sidebarSrc.match(
    /const hrNav:\s*NavItem\[\]\s*=\s*\[([\s\S]*?)\];/,
  );
  assert.ok(hrNavMatch);
  assert.equal(hrNavMatch[1].includes("/admin/roles"), false);
  assert.equal(hrNavMatch[1].includes("Roles & Permissions"), false);
  assert.equal(hrNavMatch[1].includes("Permission Matrix"), false);
  assert.ok(sidebarSrc.includes("systemAdminNav"));
  assert.ok(sidebarSrc.includes('href: "/admin/roles"'));
  assert.ok(sidebarSrc.includes('"System Administration"'));

  const rolesPageSrc = readSrc("src/app/(protected)/admin/roles/page.tsx");
  assert.ok(rolesPageSrc.includes("PERMISSIONS.ROLES_VIEW"));
  assert.ok(rolesPageSrc.includes("PERMISSIONS.ROLES_CREATE"));
  assert.ok(rolesPageSrc.includes("PERMISSIONS.ROLES_EDIT"));
  assert.ok(rolesPageSrc.includes("PERMISSIONS.ROLES_DELETE"));
  assert.ok(rolesPageSrc.includes("if (!canViewRoles)"));
  assert.ok(rolesPageSrc.includes("<RoleManagerPanel"));
  assert.ok(rolesPageSrc.includes("<EmployeePermissionMatrix"));

  // HR dashboard panels do not link to global role management
  const hrOpsSrc = readSrc(
    "src/features/dashboard/components/HrOperationsPanel.tsx",
  );
  const hrOverviewSrc = readSrc(
    "src/features/dashboard/components/HrWorkforceOverview.tsx",
  );
  for (const hrSrc of [hrOpsSrc, hrOverviewSrc]) {
    assert.equal(hrSrc.includes("/hr/roles"), false);
    assert.equal(hrSrc.includes("/admin/roles"), false);
    assert.equal(hrSrc.includes("<RoleManagerPanel"), false);
    assert.equal(hrSrc.includes("<EmployeePermissionMatrix"), false);
  }

  // Home Super Admin governance links cleanly to /admin/roles rather than /hr/roles or duplicating components
  const govSrc = readSrc(
    "src/features/dashboard/components/SuperAdminGovernancePanel.tsx",
  );
  assert.equal(govSrc.includes("/hr/roles"), false);
  assert.ok(govSrc.includes('href="/admin/roles"'));
  assert.equal(govSrc.includes("<RoleManagerPanel"), false);
  assert.equal(govSrc.includes("<EmployeePermissionMatrix"), false);

  // Legacy /hr/users route & nav item remain removed
  assert.equal(
    fs.existsSync(path.join(root, "src/app/(protected)/hr/users/page.tsx")),
    false,
  );
  assert.equal(sidebarSrc.includes('href: "/hr/users"'), false);
  assert.equal(rolesPageSrc.includes('href="/hr/users"'), false);
});

test("13. getAllPermissionsCatalog and getSystemRoles aggregate paginated backend endpoints cleanly", async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    calls.push(url);

    if (url.includes("/permissions") && url.includes("page=1")) {
      return jsonResponse({
        success: true,
        data: [{ _id: PERM_A, key: "employees.view", module: "employees", action: "view", isActive: true }],
        meta: { total: 2, page: 1, limit: 100, totalPages: 2 },
      });
    }
    if (url.includes("/permissions") && url.includes("page=2")) {
      return jsonResponse({
        success: true,
        data: [{ _id: PERM_B, key: "leaves.view", module: "leaves", action: "view", isActive: true }],
        meta: { total: 2, page: 2, limit: 100, totalPages: 2 },
      });
    }
    if (url.includes("/roles") && url.includes("page=1")) {
      return jsonResponse({
        data: [{ id: ROLE_ID, key: "hr-staff", name: "HR Staff", permissionIds: [PERM_A] }],
        meta: { total: 1, page: 1, limit: 100, totalPages: 1 },
      });
    }
    return jsonResponse({ message: "Unexpected URL" }, 500);
  }) as typeof fetch;

  try {
    const perms = await getAllPermissionsCatalog();
    assert.equal(perms.length, 2);
    assert.deepEqual(
      perms.map((p) => p.key),
      ["employees.view", "leaves.view"],
    );

    const rolesRes = await getSystemRoles();
    assert.equal(rolesRes.roles.length, 1);
    assert.equal(rolesRes.total, 1);
    assert.ok(calls.some((u) => u.includes("/permissions") && u.includes("page=1")));
    assert.ok(calls.some((u) => u.includes("/permissions") && u.includes("page=2")));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
