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

const {
  orderRolesForAssignment,
  isSuperAdminRoleKey,
  getRoleScopeHint,
} = await import("../src/features/dashboard/roleOptions.ts");
const {
  evaluateHasHrAdminPermissions,
  resolvePrimaryRoleName,
} = await import("../src/hooks/useAuth.ts");
const { evaluateWorkspaceState } = await import(
  "../src/lib/workspace/workspaceState.ts"
);
const { createSystemUser } = await import(
  "../src/features/dashboard/dashboardService.ts"
);

test("1. orderRolesForAssignment dynamically sorts backend roles without fabricating roles", () => {
  const backendRoles = [
    { id: "1", key: "employee", name: "Employee", isSystemRole: false, isActive: true, permissionIds: [] },
    { id: "2", key: "super-admin", name: "Super Admin", isSystemRole: true, isActive: true, permissionIds: [] },
    { id: "3", key: "sales-executive", name: "Sales Executive", isSystemRole: false, isActive: true, permissionIds: [] },
    { id: "4", key: "hr-manager", name: "HR Manager", isSystemRole: false, isActive: true, permissionIds: [] },
    { id: "5", key: "sales-head", name: "Sales Head", isSystemRole: false, isActive: true, permissionIds: [] },
    { id: "6", key: "business-head", name: "Business Head", isSystemRole: false, isActive: true, permissionIds: [] },
    { id: "7", key: "sales-manager", name: "Sales Manager", isSystemRole: false, isActive: true, permissionIds: [] },
  ];

  const ordered = orderRolesForAssignment(backendRoles);
  assert.deepEqual(
    ordered.map((r) => r.key),
    [
      "business-head",
      "sales-head",
      "sales-manager",
      "sales-executive",
      "hr-manager",
      "employee",
      "super-admin",
    ],
  );
  assert.equal(isSuperAdminRoleKey(backendRoles[1]), true);
  assert.equal(isSuperAdminRoleKey(backendRoles[5]), false);
  assert.equal(getRoleScopeHint("business-head"), "Sales Organization");
  assert.equal(getRoleScopeHint("sales-head"), "Sales Department");
  assert.equal(getRoleScopeHint("sales-manager"), "Team");
  assert.equal(getRoleScopeHint("sales-executive"), "Self");
});

test("2. Business Head holding employees.view + employees.transfer + Employee is NOT classified as HR Admin and lands directly on Business Head CRM Dashboard", () => {
  const bhPerms = new Set([
    "leads.view",
    "deals.view",
    "sales.reports.view",
    "employees.view",
    "employees.transfer",
    "attendance.create",
    "leave_requests.apply",
  ]);

  const isHrAdmin = evaluateHasHrAdminPermissions({
    isAuthenticated: true,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    roleKeys: ["employee", "business-head"],
    hasPermission: (p) => bhPerms.has(p),
    hasAnyPermission: (...ps) => ps.some((p) => bhPerms.has(p)),
  });

  assert.equal(isHrAdmin, false);

  const ws = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "u-bh",
    isSuperAdmin: false,
    isHrAdmin,
    isEmployee: true,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    isHrmsRestricted: false,
    canViewMyProfile: true,
    activeWorkspace: null,
  });

  assert.equal(ws.canAccessHrWorkspace, false);
  assert.equal(ws.canAccessCrmWorkspace, true);
  assert.equal(ws.canAccessEssWorkspace, true);
  assert.deepEqual(ws.availableWorkspaces, ["ess", "crm"]);
  assert.equal(ws.canSwitchWorkspace, true);
  assert.equal(ws.requiresWorkspaceSelection, true);

  const wsSelectedCrm = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "u-bh",
    isSuperAdmin: false,
    isHrAdmin,
    isEmployee: true,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    isHrmsRestricted: false,
    canViewMyProfile: true,
    activeWorkspace: "crm",
  });
  assert.equal(wsSelectedCrm.canAccessHrWorkspace, false);
  assert.equal(wsSelectedCrm.effectiveWorkspace, "crm");

  const wsBhOnly = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "u-bh-only",
    isSuperAdmin: false,
    isHrAdmin,
    isEmployee: false,
    hasHrmsAccess: false,
    hasCrmAccess: true,
    isHrmsRestricted: false,
    canViewMyProfile: false,
    activeWorkspace: null,
  });
  assert.equal(wsBhOnly.canAccessHrWorkspace, false);
  assert.equal(wsBhOnly.canSwitchWorkspace, false);
  assert.equal(wsBhOnly.requiresWorkspaceSelection, false);
  assert.equal(wsBhOnly.effectiveWorkspace, "crm");

  const hrPerms = new Set([
    "employees.view",
    "employees.create",
    "onboarding.approve",
    "payroll.view",
  ]);
  const realHrAdmin = evaluateHasHrAdminPermissions({
    isAuthenticated: true,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    roleKeys: ["employee", "hr-manager"],
    hasPermission: (p) => hrPerms.has(p),
    hasAnyPermission: (...ps) => ps.some((p) => hrPerms.has(p)),
  });
  assert.equal(realHrAdmin, true);
});

test("3. resolvePrimaryRoleName prioritizes CRM Sales & Leadership roles over default Employee role", () => {
  assert.equal(
    resolvePrimaryRoleName([
      { key: "employee", name: "Employee" },
      { key: "business-head", name: "Business Head" },
    ]),
    "Business Head",
  );
  assert.equal(
    resolvePrimaryRoleName([
      { key: "employee", name: "Employee" },
      { key: "sales-head", name: "Sales Head" },
    ]),
    "Sales Head",
  );
  assert.equal(
    resolvePrimaryRoleName([
      { key: "employee", name: "Employee" },
      { key: "sales-manager", name: "Sales Manager" },
    ]),
    "Sales Manager",
  );
  assert.equal(
    resolvePrimaryRoleName([
      { key: "employee", name: "Employee" },
      { key: "sales-executive", name: "Sales Executive" },
    ]),
    "Sales Executive",
  );
  assert.equal(
    resolvePrimaryRoleName([
      { key: "employee", name: "Employee" },
      { key: "hr-manager", name: "HR Manager" },
    ]),
    "HR Manager",
  );
});

test("4. CreateUserModal, AssignRoleModal, TransferEmployeeModal, and createSystemUser preserve dynamic role assignment contracts", async () => {
  const assignSrc = readSrc("src/features/dashboard/components/AssignRoleModal.tsx");
  const createSrc = readSrc("src/features/dashboard/components/CreateUserModal.tsx");
  const govSrc = readSrc("src/features/dashboard/components/SuperAdminGovernancePanel.tsx");
  const transferSrc = readSrc("src/features/hr/employees/components/TransferEmployeeModal.tsx");
  const adminOpsSrc = readSrc("src/features/dashboard/components/AdminOperationsPanel.tsx");

  assert.ok(assignSrc.includes("orderRolesForAssignment(roles)"));
  assert.ok(assignSrc.includes("isSuperAdminRoleKey(r)"));
  assert.ok(assignSrc.includes("assignUserRoles(selectedUserId, selectedRoleIds)"));
  assert.ok(!assignSrc.includes("[initialUserId, selectedUserId, users]"));

  assert.ok(createSrc.includes("orderRolesForAssignment("));
  assert.ok(createSrc.includes("roleIds: selectedRoleIds"));
  assert.ok(govSrc.includes("<CreateUserModal"));
  assert.ok(govSrc.includes("roles={roles}"));
  assert.ok(transferSrc.includes("!isSuperAdminRoleKey(r)"));
  assert.ok(adminOpsSrc.includes('hasPermission("employees.create")'));
  assert.ok(adminOpsSrc.includes('hasPermission("employees.transfer")'));

  const originalFetch = globalThis.fetch;
  let capturedBody: unknown = null;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    capturedBody = typeof init?.body === "string" ? JSON.parse(init.body) : null;
    return new Response(
      JSON.stringify({
        success: true,
        data: { id: "u1", email: "sales@company.com", status: "active", roleIds: ["r1"] },
      }),
      { status: 201, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    await createSystemUser({
      email: "sales@company.com",
      password: "StrongPassword123!",
      roleIds: ["r1"],
    });
    assert.deepEqual(capturedBody, {
      email: "sales@company.com",
      password: "StrongPassword123!",
      roleIds: ["r1"],
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
