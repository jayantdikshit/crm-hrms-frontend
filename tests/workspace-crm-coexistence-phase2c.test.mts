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

const { PERMISSIONS } = await import("../src/lib/permissions/permissions.ts");
const {
  evaluateCapabilities,
  evaluateWorkspaceState,
  isCrmWorkspaceActive,
} = await import("../src/lib/workspace/workspaceState.ts");
const { getRoutePermissionRule, ROUTE_PERMISSIONS } = await import(
  "../src/lib/permissions/routePermissions.ts"
);

function evaluateCrmScenario(params: {
  isAuthenticated?: boolean;
  isSuperAdmin?: boolean;
  hasHrmsAccess?: boolean;
  hasCrmAccess?: boolean;
  hasLinkedEmployeeProfile?: boolean;
  permissions?: readonly string[];
  activeWorkspace?: "hr" | "manager" | "ess" | "crm" | null;
  userId?: string;
}) {
  const isAuthenticated = params.isAuthenticated ?? true;
  const isSuperAdmin = params.isSuperAdmin ?? false;
  const hasHrmsAccess = params.hasHrmsAccess ?? false;
  const hasCrmAccess = params.hasCrmAccess ?? false;
  const permissions = [...(params.permissions ?? [])];
  const userId = params.userId ?? "u-test";

  const caps = evaluateCapabilities({
    isAuthenticated,
    isSuperAdmin,
    hasHrmsAccess,
    hasCrmAccess,
    permissions,
  });

  const ws = evaluateWorkspaceState({
    isAuthenticated,
    userId,
    isSuperAdmin,
    isHrAdmin: isSuperAdmin || caps.hasHrAdminPermissions,
    hasHrCapability: caps.hasHrCapability,
    hasManagerCapability: caps.hasManagerCapability,
    isEmployee: caps.hasEssCapability,
    hasEssCapability: caps.hasEssCapability,
    hasHrmsAccess,
    hasCrmAccess,
    hasCrmPermissions: caps.hasCrmPermissions,
    isHrmsRestricted: false,
    canViewMyProfile: params.hasLinkedEmployeeProfile ?? false,
    activeWorkspace: params.activeWorkspace ?? null,
    workspaceUserId: params.activeWorkspace ? userId : null,
  });

  const crmActive = isCrmWorkspaceActive({
    isSuperAdmin,
    canAccessCrmWorkspace: ws.canAccessCrmWorkspace,
    effectiveWorkspace: ws.effectiveWorkspace,
  });

  const hasPerm = (key: string) =>
    isAuthenticated && (isSuperAdmin || permissions.includes("*") || permissions.includes(key));

  return { caps, ws, crmActive, hasPerm };
}

test("1. HR + CRM user in CRM workspace with deals.view can access Deals", () => {
  const res = evaluateCrmScenario({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    permissions: [
      PERMISSIONS.EMPLOYEES_VIEW,
      PERMISSIONS.EMPLOYEES_CREATE,
      PERMISSIONS.DEALS_VIEW,
      PERMISSIONS.REPORTS_VIEW,
    ],
    activeWorkspace: "crm",
  });

  assert.equal(res.caps.hasHrCapability, true);
  assert.equal(res.caps.hasCrmCapability, true);
  assert.equal(res.ws.canAccessHrWorkspace, true);
  assert.equal(res.ws.canAccessCrmWorkspace, true);
  assert.equal(res.ws.effectiveWorkspace, "crm");
  assert.equal(res.crmActive, true);
  assert.equal(res.crmActive && res.hasPerm(PERMISSIONS.DEALS_VIEW), true);
});

test("2. HR + CRM user in HR workspace keeps CRM content hidden", () => {
  const res = evaluateCrmScenario({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    permissions: [
      PERMISSIONS.EMPLOYEES_VIEW,
      PERMISSIONS.EMPLOYEES_CREATE,
      PERMISSIONS.DEALS_VIEW,
      PERMISSIONS.TASKS_VIEW,
      PERMISSIONS.REPORTS_VIEW,
    ],
    activeWorkspace: "hr",
  });

  assert.equal(res.ws.effectiveWorkspace, "hr");
  assert.equal(res.ws.canAccessCrmWorkspace, true);
  assert.equal(res.crmActive, false);
  assert.equal(res.crmActive && res.hasPerm(PERMISSIONS.DEALS_VIEW), false);
  assert.equal(res.crmActive && res.hasPerm(PERMISSIONS.TASKS_VIEW), false);
});

test("3. HR + CRM user in CRM workspace without deals.view is denied Deals", () => {
  const res = evaluateCrmScenario({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    permissions: [PERMISSIONS.EMPLOYEES_VIEW, PERMISSIONS.LEADS_VIEW],
    activeWorkspace: "crm",
  });

  assert.equal(res.ws.canAccessCrmWorkspace, true);
  assert.equal(res.ws.effectiveWorkspace, "crm");
  assert.equal(res.crmActive, true);
  assert.equal(res.hasPerm(PERMISSIONS.LEADS_VIEW), true);
  assert.equal(res.crmActive && res.hasPerm(PERMISSIONS.DEALS_VIEW), false);
  assert.equal(res.crmActive && res.hasPerm(PERMISSIONS.PRODUCTS_VIEW), false);
});

test("4 & 5. CRM + ESS user gets CRM in CRM workspace and hides CRM in ESS workspace", () => {
  const crmMode = evaluateCrmScenario({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasLinkedEmployeeProfile: true,
    permissions: [
      PERMISSIONS.ATTENDANCE_CREATE,
      PERMISSIONS.DEALS_VIEW,
      PERMISSIONS.ACTIVITIES_VIEW,
      PERMISSIONS.TASKS_VIEW,
    ],
    activeWorkspace: "crm",
  });

  assert.deepEqual(crmMode.ws.availableWorkspaces, ["ess", "crm"]);
  assert.equal(crmMode.ws.effectiveWorkspace, "crm");
  assert.equal(crmMode.crmActive, true);
  assert.equal(
    crmMode.crmActive && crmMode.hasPerm(PERMISSIONS.ACTIVITIES_VIEW),
    true,
  );

  const essMode = evaluateCrmScenario({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasLinkedEmployeeProfile: true,
    permissions: [
      PERMISSIONS.ATTENDANCE_CREATE,
      PERMISSIONS.DEALS_VIEW,
      PERMISSIONS.ACTIVITIES_VIEW,
      PERMISSIONS.TASKS_VIEW,
    ],
    activeWorkspace: "ess",
  });

  assert.equal(essMode.ws.effectiveWorkspace, "ess");
  assert.equal(essMode.crmActive, false);
  assert.equal(essMode.crmActive && essMode.hasPerm(PERMISSIONS.DEALS_VIEW), false);
  assert.equal(essMode.crmActive && essMode.hasPerm(PERMISSIONS.TASKS_VIEW), false);
});

test("6. HR-only user is denied CRM even if a CRM workspace or direct URL is attempted", () => {
  const res = evaluateCrmScenario({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    permissions: [PERMISSIONS.EMPLOYEES_VIEW, PERMISSIONS.DEALS_VIEW],
    activeWorkspace: "crm",
  });

  assert.equal(res.ws.canAccessCrmWorkspace, false);
  assert.equal(res.ws.effectiveWorkspace, "hr");
  assert.equal(res.crmActive, false);
});

test("7. CRM-only user preserves existing CRM access", () => {
  const res = evaluateCrmScenario({
    hasHrmsAccess: false,
    hasCrmAccess: true,
    permissions: [
      PERMISSIONS.DEALS_VIEW,
      PERMISSIONS.CONTACTS_VIEW,
      PERMISSIONS.PRODUCTS_VIEW,
      PERMISSIONS.TASKS_VIEW,
    ],
    activeWorkspace: null,
  });

  assert.deepEqual(res.ws.availableWorkspaces, ["crm"]);
  assert.equal(res.ws.effectiveWorkspace, "crm");
  assert.equal(res.crmActive, true);
  assert.equal(res.crmActive && res.hasPerm(PERMISSIONS.DEALS_VIEW), true);
  assert.equal(res.crmActive && res.hasPerm(PERMISSIONS.PRODUCTS_VIEW), true);
});

test("8. Super Admin preserves unified CRM behavior across all CRM checks", () => {
  const res = evaluateCrmScenario({
    isSuperAdmin: true,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    permissions: ["*"],
    activeWorkspace: null,
  });

  assert.equal(res.ws.isUnifiedAdminMode, true);
  assert.equal(res.crmActive, true);
  assert.equal(res.crmActive && res.hasPerm(PERMISSIONS.DEALS_VIEW), true);
  assert.equal(res.crmActive && res.hasPerm(PERMISSIONS.TASKS_VIEW), true);
});

test("9 & 10. All modified CRM components + NotificationsBell drop !isHR exclusion and keep feature/route guards", () => {
  const modifiedCrmFiles = [
    "src/app/(protected)/crm/deals/page.tsx",
    "src/app/(protected)/crm/deals/[id]/page.tsx",
    "src/app/(protected)/crm/reports/page.tsx",
    "src/features/crm/activities/components/ActivitiesWorkspaceClient.tsx",
    "src/features/crm/tasks/components/TasksWorkspaceClient.tsx",
    "src/features/crm/products/components/ProductsWorkspaceClient.tsx",
    "src/features/crm/dashboard/ContactsCompaniesDashboard.tsx",
    "src/features/crm/dashboard/SalesDealsDashboard.tsx",
    "src/features/crm/dashboard/ProductsAnalyticsDashboard.tsx",
    "src/components/layout/NotificationsBell.tsx",
  ];

  for (const rel of modifiedCrmFiles) {
    const src = readSrc(rel);
    assert.equal(
      /\bisHR\b/.test(src),
      false,
      `Expected no isHR exclusion in ${rel}`,
    );
    assert.ok(
      src.includes("isCrmWorkspaceActive"),
      `Expected isCrmWorkspaceActive usage in ${rel}`,
    );
  }

  // NotificationsBell preserves authentication and tasks.view checks
  const bellSrc = readSrc("src/components/layout/NotificationsBell.tsx");
  assert.ok(bellSrc.includes("isAuthenticated"));
  assert.ok(bellSrc.includes("taskPerms.canView"));

  // CRM route rules stay intact
  assert.deepEqual(getRoutePermissionRule("/crm/deals")?.anyOf, ["deals.view"]);
  assert.deepEqual(getRoutePermissionRule("/crm/activities")?.anyOf, [
    "activities.view",
  ]);
  assert.deepEqual(getRoutePermissionRule("/crm/tasks")?.anyOf, ["tasks.view"]);
  assert.deepEqual(getRoutePermissionRule("/crm/products")?.anyOf, [
    "products.view",
  ]);
  assert.ok(
    ROUTE_PERMISSIONS.find((r) => r.prefix === "/crm/reports")?.anyOf.includes(
      "reports.view",
    ),
  );

  // RoutePermissionGuard still gates /crm/* with !hasCrmAccess || !canAccessCrmWorkspace
  const guardSrc = readSrc("src/components/auth/RoutePermissionGuard.tsx");
  assert.ok(guardSrc.includes('matchesPrefix(pathname, ["/crm"])'));
  assert.ok(guardSrc.includes("!hasCrmAccess || !canAccessCrmWorkspace"));
});
