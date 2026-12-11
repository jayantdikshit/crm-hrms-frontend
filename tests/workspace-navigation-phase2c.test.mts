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
  evaluateCapabilities,
  evaluateWorkspaceState,
  evaluateSidebarNavigationVisibility,
} = await import("../src/lib/workspace/workspaceState.ts");
const { evaluateHrmsEligibility, isOperationalHrmsRoute } = await import(
  "../src/hooks/useHrmsEligibility.ts"
);
const { getRoutePermissionRule } = await import(
  "../src/lib/permissions/routePermissions.ts"
);

const CRM_ITEMS = [
  { href: "/crm/leads", perm: PERMISSIONS.LEADS_VIEW },
  { href: "/crm/deals", perm: PERMISSIONS.DEALS_VIEW },
  { href: "/crm/reports", perm: [PERMISSIONS.REPORTS_VIEW, PERMISSIONS.SALES_REPORTS_VIEW] },
];

const HR_ITEMS = [
  { href: "/hr/employees", perm: PERMISSIONS.EMPLOYEES_VIEW },
  { href: "/hr/leaves", perm: [PERMISSIONS.LEAVE_REQUESTS_VIEW, PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS] },
  { href: "/hr/payroll", perm: PERMISSIONS.PAYROLL_VIEW },
  { href: "/expenses", perm: PERMISSIONS.EXPENSES_VIEW_OWN },
  { href: "/payslips", perm: PERMISSIONS.PAYSLIPS_VIEW_OWN },
];

const ESS_ITEMS = [
  { href: "/attendance", perm: [PERMISSIONS.ATTENDANCE_CREATE, PERMISSIONS.ATTENDANCE_VIEW] },
  { href: "/leaves", perm: [PERMISSIONS.LEAVE_REQUESTS_APPLY, PERMISSIONS.LEAVE_REQUESTS_VIEW_OWN] },
  { href: "/expenses", perm: PERMISSIONS.EXPENSES_VIEW_OWN },
  { href: "/payslips", perm: PERMISSIONS.PAYSLIPS_VIEW_OWN },
];

const MANAGER_ITEMS = [
  {
    href: "/hr/leaves",
    perm: [
      PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
      PERMISSIONS.LEAVE_REQUESTS_APPROVE,
      PERMISSIONS.LEAVE_REQUESTS_VIEW_TEAM,
      PERMISSIONS.COMP_OFF_VIEW_TEAM,
    ],
  },
];

const SYSTEM_ADMIN_ITEMS = [
  { href: "/admin/roles", perm: [PERMISSIONS.ROLES_VIEW, PERMISSIONS.ROLES_CREATE] },
];

const ESS_ONLY_HREFS = new Set(["/expenses", "/payslips"]);
const HR_MANAGEMENT_ONLY_HREFS = new Set(["/hr/employees", "/hr/leaves", "/hr/payroll"]);

function simulateSidebar(params: {
  isAuthenticated?: boolean;
  isSuperAdmin?: boolean;
  hasHrmsAccess?: boolean;
  hasCrmAccess?: boolean;
  hasDirectReports?: boolean;
  permissions?: readonly string[];
  activeWorkspace?: WorkspaceId | null;
  profile?: { employmentStatus: any; onboardingStatus?: any } | null;
}) {
  const isAuthenticated = params.isAuthenticated ?? true;
  const isSuperAdmin = params.isSuperAdmin ?? false;
  const hasHrmsAccess = params.hasHrmsAccess ?? false;
  const hasCrmAccess = params.hasCrmAccess ?? false;
  const permissions = [...(params.permissions ?? [])];
  const userId = "u-nav-test";

  const caps = evaluateCapabilities({
    isAuthenticated,
    isSuperAdmin,
    hasHrmsAccess,
    hasCrmAccess,
    permissions,
  });

  const elig = evaluateHrmsEligibility(params.profile ?? null, hasHrmsAccess);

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
    isHrmsRestricted: elig.isRestricted,
    canViewMyProfile: Boolean(params.profile),
    hasDirectReports: params.hasDirectReports ?? false,
    activeWorkspace: params.activeWorkspace ?? null,
    workspaceUserId: params.activeWorkspace ? userId : null,
  });

  const vis = evaluateSidebarNavigationVisibility({
    isAuthenticated,
    isSuperAdmin,
    hasHrmsAccess,
    isHrmsRestricted: elig.isRestricted,
    effectiveWorkspace: ws.effectiveWorkspace,
    canAccessHrWorkspace: ws.canAccessHrWorkspace,
    canAccessManagerWorkspace: ws.canAccessManagerWorkspace,
    canAccessEssWorkspace: ws.canAccessEssWorkspace,
    canAccessCrmWorkspace: ws.canAccessCrmWorkspace,
  });

  const permSet = new Set(permissions);
  const matchesPerm = (req: string | string[]) => {
    if (isSuperAdmin || permSet.has("*")) return true;
    const arr = Array.isArray(req) ? req : [req];
    return arr.some((p) => permSet.has(p));
  };

  const hideOperationalHrms =
    elig.isRestricted || (!isSuperAdmin && !hasHrmsAccess);

  const crmLinks =
    vis.showCrmSection && (isSuperAdmin || hasCrmAccess)
      ? CRM_ITEMS.filter((i) => matchesPerm(i.perm)).map((i) => i.href)
      : [];

  const essLinks = vis.showEssSection
    ? ESS_ITEMS.filter((i) => matchesPerm(i.perm))
        .filter((i) => !(hideOperationalHrms && isOperationalHrmsRoute(i.href)))
        .filter(
          (i) =>
            !(
              (i.href === "/expenses" || i.href === "/payslips") &&
              elig.restrictionReason === "PENDING_APPROVAL"
            ),
        )
        .map((i) => i.href)
    : [];

  const managerLinks = vis.showManagerSection
    ? MANAGER_ITEMS.filter((i) => matchesPerm(i.perm))
        .filter((i) => !(hideOperationalHrms && isOperationalHrmsRoute(i.href)))
        .map((i) => i.href)
    : [];

  const hrLinks = vis.showHrSection
    ? HR_ITEMS.filter((i) => matchesPerm(i.perm))
        .filter((i) => !(hideOperationalHrms && isOperationalHrmsRoute(i.href)))
        .filter((i) => !(vis.isHrWorkspaceActive && ESS_ONLY_HREFS.has(i.href)))
        .filter(
          (i) =>
            !(
              !isSuperAdmin &&
              !vis.isHrWorkspaceActive &&
              HR_MANAGEMENT_ONLY_HREFS.has(i.href)
            ),
        )
        .map((i) => i.href)
    : [];

  const systemAdminLinks = vis.showSystemAdminSection
    ? SYSTEM_ADMIN_ITEMS.filter((i) => matchesPerm(i.perm)).map((i) => i.href)
    : [];

  return {
    ws,
    vis,
    crmLinks,
    essLinks,
    managerLinks,
    hrLinks,
    systemAdminLinks,
  };
}

test("1 & 2. HR + CRM isolates HR links in HR workspace and CRM links in CRM workspace", () => {
  const perms = [
    PERMISSIONS.EMPLOYEES_VIEW,
    PERMISSIONS.PAYROLL_VIEW,
    PERMISSIONS.LEADS_VIEW,
    PERMISSIONS.DEALS_VIEW,
    PERMISSIONS.ROLES_VIEW,
  ];

  const inHr = simulateSidebar({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    permissions: perms,
    activeWorkspace: "hr",
  });
  assert.deepEqual(inHr.ws.availableWorkspaces, ["hr", "crm"]);
  assert.equal(inHr.vis.showHrSection, true);
  assert.equal(inHr.vis.showCrmSection, false);
  assert.equal(inHr.vis.showPersonalEssSection, false);
  assert.equal(inHr.vis.showManagerSection, false);
  assert.equal(inHr.vis.showSystemAdminSection, false);
  assert.deepEqual(inHr.hrLinks, ["/hr/employees", "/hr/payroll"]);
  assert.deepEqual(inHr.crmLinks, []);
  assert.deepEqual(inHr.essLinks, []);
  assert.deepEqual(inHr.managerLinks, []);
  assert.deepEqual(inHr.systemAdminLinks, []);

  const inCrm = simulateSidebar({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    permissions: perms,
    activeWorkspace: "crm",
  });
  assert.equal(inCrm.vis.showCrmSection, true);
  assert.equal(inCrm.vis.showHrSection, false);
  assert.equal(inCrm.vis.showPersonalEssSection, false);
  assert.equal(inCrm.vis.showManagerSection, false);
  assert.equal(inCrm.vis.showSystemAdminSection, false);
  assert.deepEqual(inCrm.crmLinks, ["/crm/leads", "/crm/deals"]);
  assert.deepEqual(inCrm.hrLinks, []);
  assert.deepEqual(inCrm.essLinks, []);
  assert.deepEqual(inCrm.managerLinks, []);
  assert.deepEqual(inCrm.systemAdminLinks, []);
});

test("3 & 4. CRM + ESS shows only ESS in ESS workspace (no CRM leakage) and only CRM in CRM workspace", () => {
  const perms = [
    PERMISSIONS.ATTENDANCE_CREATE,
    PERMISSIONS.LEAVE_REQUESTS_APPLY,
    PERMISSIONS.EXPENSES_VIEW_OWN,
    PERMISSIONS.LEADS_VIEW,
    PERMISSIONS.DEALS_VIEW,
  ];
  const profile = { employmentStatus: "active", onboardingStatus: "completed" };

  const inEss = simulateSidebar({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    permissions: perms,
    profile,
    activeWorkspace: "ess",
  });
  assert.deepEqual(inEss.ws.availableWorkspaces, ["ess", "crm"]);
  assert.equal(inEss.vis.showEssSection, true);
  assert.equal(inEss.vis.showPersonalEssSection, true);
  assert.equal(inEss.vis.showCrmSection, false);
  assert.equal(inEss.vis.showHrSection, false);
  assert.equal(inEss.vis.showManagerSection, false);
  assert.deepEqual(inEss.essLinks, ["/attendance", "/leaves", "/expenses"]);
  assert.deepEqual(inEss.crmLinks, []);
  assert.deepEqual(inEss.hrLinks, []);

  const inCrm = simulateSidebar({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    permissions: perms,
    profile,
    activeWorkspace: "crm",
  });
  assert.equal(inCrm.vis.showCrmSection, true);
  assert.equal(inCrm.vis.showEssSection, false);
  assert.equal(inCrm.vis.showPersonalEssSection, false);
  assert.equal(inCrm.vis.showHrSection, false);
  assert.equal(inCrm.vis.showManagerSection, false);
  assert.deepEqual(inCrm.crmLinks, ["/crm/leads", "/crm/deals"]);
  assert.deepEqual(inCrm.essLinks, []);
});

test("5 & 6. HR + Manager separates Manager team navigation and HR administration cleanly", () => {
  const perms = [
    PERMISSIONS.EMPLOYEES_VIEW,
    PERMISSIONS.LEAVE_REQUESTS_VIEW,
    PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
    PERMISSIONS.LEAVE_REQUESTS_APPROVE,
    PERMISSIONS.ROLES_VIEW,
  ];

  const inManager = simulateSidebar({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    profile: { employmentStatus: "active" },
    hasDirectReports: true,
    permissions: perms,
    activeWorkspace: "manager",
  });
  assert.deepEqual(inManager.ws.availableWorkspaces, ["hr", "manager"]);
  assert.equal(inManager.vis.dashboardLabel, "Team Dashboard");
  assert.equal(inManager.vis.showManagerSection, true);
  assert.equal(inManager.vis.showHrSection, false);
  assert.equal(inManager.vis.showPersonalEssSection, false);
  assert.equal(inManager.vis.showEssSection, false);
  assert.equal(inManager.vis.showCrmSection, false);
  assert.equal(inManager.vis.showSystemAdminSection, false);
  assert.deepEqual(inManager.managerLinks, ["/hr/leaves"]);
  assert.deepEqual(inManager.hrLinks, []);
  assert.deepEqual(inManager.systemAdminLinks, []);

  const inHr = simulateSidebar({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    profile: { employmentStatus: "active" },
    hasDirectReports: true,
    permissions: perms,
    activeWorkspace: "hr",
  });
  assert.equal(inHr.vis.dashboardLabel, "Dashboard");
  assert.equal(inHr.vis.showHrSection, true);
  assert.equal(inHr.vis.showManagerSection, false);
  assert.equal(inHr.vis.showPersonalEssSection, false);
  assert.equal(inHr.vis.showCrmSection, false);
  assert.equal(inHr.vis.showSystemAdminSection, false);
  assert.deepEqual(inHr.hrLinks, ["/hr/employees", "/hr/leaves"]);
  assert.deepEqual(inHr.managerLinks, []);
});

test("7. Manager-only user in Manager workspace has zero HR/ESS/CRM/Admin leakage", () => {
  const res = simulateSidebar({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    profile: { employmentStatus: "active" },
    hasDirectReports: true,
    permissions: [
      PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
      PERMISSIONS.LEAVE_REQUESTS_APPROVE,
      PERMISSIONS.COMP_OFF_VIEW_TEAM,
    ],
    activeWorkspace: null,
  });

  assert.deepEqual(res.ws.availableWorkspaces, ["manager"]);
  assert.equal(res.ws.effectiveWorkspace, "manager");
  assert.equal(res.vis.showManagerSection, true);
  assert.equal(res.vis.showHrSection, false);
  assert.equal(res.vis.showPersonalEssSection, false);
  assert.equal(res.vis.showEssSection, false);
  assert.equal(res.vis.showCrmSection, false);
  assert.equal(res.vis.showSystemAdminSection, false);
  assert.deepEqual(res.managerLinks, ["/hr/leaves"]);
  assert.deepEqual(res.hrLinks, []);
  assert.deepEqual(res.essLinks, []);
  assert.deepEqual(res.crmLinks, []);
  assert.deepEqual(res.systemAdminLinks, []);
});

test("8. Super Admin preserves unified navigation without operational workspace restrictions", () => {
  const res = simulateSidebar({
    isSuperAdmin: true,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    permissions: ["*"],
    activeWorkspace: null,
  });

  assert.equal(res.ws.isUnifiedAdminMode, true);
  assert.equal(res.vis.showHrSection, true);
  assert.equal(res.vis.showCrmSection, true);
  assert.equal(res.vis.showSystemAdminSection, true);
  assert.equal(res.vis.showManagerSection, false);
  assert.equal(res.vis.showEssSection, false);
  assert.ok(res.hrLinks.includes("/hr/employees"));
  assert.ok(res.crmLinks.includes("/crm/deals"));
  assert.deepEqual(res.systemAdminLinks, ["/admin/roles"]);
});

test("9. Unauthorized navigation items remain hidden inside an eligible workspace", () => {
  const partialHr = simulateSidebar({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    permissions: [PERMISSIONS.EMPLOYEES_VIEW],
    activeWorkspace: "hr",
  });
  assert.deepEqual(partialHr.hrLinks, ["/hr/employees"]);
  assert.equal(partialHr.hrLinks.includes("/hr/payroll"), false);

  const partialCrm = simulateSidebar({
    hasHrmsAccess: false,
    hasCrmAccess: true,
    permissions: [PERMISSIONS.LEADS_VIEW],
    activeWorkspace: "crm",
  });
  assert.deepEqual(partialCrm.crmLinks, ["/crm/leads"]);
  assert.equal(partialCrm.crmLinks.includes("/crm/deals"), false);
  assert.equal(partialCrm.crmLinks.includes("/crm/reports"), false);
});

test("10. Restricted HRMS fallback and Admin-only session behave safely", () => {
  // Pending approval employee without CRM still gets personal onboarding/profile access (no operational routes)
  const pendingEmp = simulateSidebar({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    permissions: [
      PERMISSIONS.ATTENDANCE_CREATE,
      PERMISSIONS.EXPENSES_VIEW_OWN,
    ],
    profile: { employmentStatus: "pending_approval", onboardingStatus: "in_progress" },
  });
  assert.equal(pendingEmp.vis.showPersonalEssSection, true);
  assert.equal(pendingEmp.vis.showEssSection, true);
  assert.deepEqual(pendingEmp.essLinks, []);

  // Offboarded employee with CRM gets CRM only (no operational HRMS)
  const offboardedCrm = simulateSidebar({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    permissions: [PERMISSIONS.ATTENDANCE_CREATE, PERMISSIONS.LEADS_VIEW],
    profile: { employmentStatus: "resigned", onboardingStatus: "completed" },
  });
  assert.deepEqual(offboardedCrm.ws.availableWorkspaces, ["crm"]);
  assert.equal(offboardedCrm.vis.showCrmSection, true);
  assert.equal(offboardedCrm.vis.showEssSection, false);
  assert.deepEqual(offboardedCrm.crmLinks, ["/crm/leads"]);

  // Dedicated Admin-only user (roles.view without operational workspace) retains System Administration
  const adminOnly = simulateSidebar({
    hasHrmsAccess: false,
    hasCrmAccess: false,
    permissions: [PERMISSIONS.ROLES_VIEW],
  });
  assert.equal(adminOnly.vis.showSystemAdminSection, true);
  assert.deepEqual(adminOnly.systemAdminLinks, ["/admin/roles"]);
});

test("11. RoutePermissionGuard preserves permission enforcement and Manager /hr/leaves stability", () => {
  const guardSrc = readSrc("src/components/auth/RoutePermissionGuard.tsx");
  assert.ok(guardSrc.includes("canAccessManagerWorkspace"));
  assert.ok(guardSrc.includes('matchesPrefix(pathname, ["/hr/leaves"])'));
  assert.ok(guardSrc.includes('matchesPrefix(pathname, ["/crm"])'));
  assert.ok(guardSrc.includes("getRoutePermissionRule(pathname)"));

  // Manager without employees.view is still blocked from /hr/employees by route rule
  const empRule = getRoutePermissionRule("/hr/employees");
  assert.deepEqual(empRule?.anyOf, ["employees.view"]);
  const payrollRule = getRoutePermissionRule("/hr/payroll");
  assert.ok(payrollRule?.anyOf.includes("payroll.view"));
  assert.equal(payrollRule?.anyOf.includes("leave_requests.view_team"), false);

  // Switcher options remain dynamically driven by availableWorkspaces
  const switcherSrc = readSrc("src/components/layout/WorkspaceSwitcher.tsx");
  assert.ok(switcherSrc.includes("availableWorkspaces.includes(option.id)"));
});
