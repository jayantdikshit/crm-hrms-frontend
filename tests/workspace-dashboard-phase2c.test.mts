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

const { PERMISSIONS } = await import("../src/lib/permissions/permissions.ts");
const {
  evaluateCapabilities,
  evaluateWorkspaceState,
  evaluateHomeDashboardDispatch,
  evaluateLeavesPortalScope,
  isCrmWorkspaceActive,
} = await import("../src/lib/workspace/workspaceState.ts");

function runDashboardScenario(params: {
  isAuthenticated?: boolean;
  isSuperAdmin?: boolean;
  hasHrmsAccess?: boolean;
  hasCrmAccess?: boolean;
  canViewMyProfile?: boolean;
  hasDirectReports?: boolean;
  isHrmsRestricted?: boolean;
  isCheckingHrmsEligibility?: boolean;
  isResolvingWorkspace?: boolean;
  permissions?: readonly string[];
  activeWorkspace?: "hr" | "manager" | "ess" | "crm" | null;
  userId?: string;
}) {
  const isAuthenticated = params.isAuthenticated ?? true;
  const isSuperAdmin = params.isSuperAdmin ?? false;
  const hasHrmsAccess = params.hasHrmsAccess ?? false;
  const hasCrmAccess = params.hasCrmAccess ?? false;
  const isHrmsRestricted = params.isHrmsRestricted ?? false;
  const isCheckingHrmsEligibility = params.isCheckingHrmsEligibility ?? false;
  const isResolvingWorkspace = params.isResolvingWorkspace ?? false;
  const permissions = [...(params.permissions ?? [])];
  const userId = params.userId ?? "user-1";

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
    isHrmsRestricted,
    canViewMyProfile: params.canViewMyProfile ?? false,
    hasDirectReports: params.hasDirectReports ?? false,
    activeWorkspace: params.activeWorkspace ?? null,
    workspaceUserId: params.activeWorkspace ? userId : null,
  });

  const dispatch = evaluateHomeDashboardDispatch({
    isAuthenticated,
    isSuperAdmin,
    isHrAdmin: isSuperAdmin || caps.hasHrAdminPermissions,
    isManager: caps.hasManagerCapability,
    isEmployee: caps.hasEssCapability,
    hasHrmsAccess,
    hasCrmAccess,
    isHrmsRestricted,
    isCheckingHrmsEligibility,
    isResolvingWorkspace,
    requiresWorkspaceSelection: ws.requiresWorkspaceSelection,
    effectiveWorkspace: ws.effectiveWorkspace,
    availableWorkspaces: ws.availableWorkspaces,
    canAccessHrWorkspace: ws.canAccessHrWorkspace,
    canAccessManagerWorkspace: ws.canAccessManagerWorkspace,
    canAccessEssWorkspace: ws.canAccessEssWorkspace,
    canAccessCrmWorkspace: ws.canAccessCrmWorkspace,
  });

  const leavesScope = evaluateLeavesPortalScope({
    isSuperAdmin,
    effectiveWorkspace: ws.effectiveWorkspace,
    canAccessHrWorkspace: ws.canAccessHrWorkspace,
    canAccessManagerWorkspace: ws.canAccessManagerWorkspace,
  });

  const hasPerm = (perm: string) =>
    isAuthenticated &&
    (isSuperAdmin || permissions.includes("*") || permissions.includes(perm));

  const crmActive = isCrmWorkspaceActive({
    isSuperAdmin,
    canAccessCrmWorkspace: ws.canAccessCrmWorkspace,
    effectiveWorkspace: ws.effectiveWorkspace,
  });

  return { caps, ws, dispatch, leavesScope, hasPerm, crmActive };
}

test("1. HR + CRM in CRM workspace dispatches strictly to CRM dashboard", () => {
  const res = runDashboardScenario({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    permissions: [
      PERMISSIONS.EMPLOYEES_VIEW,
      PERMISSIONS.EMPLOYEES_CREATE,
      PERMISSIONS.LEAVE_TYPES_VIEW,
      PERMISSIONS.DEALS_VIEW,
      PERMISSIONS.REPORTS_VIEW,
    ],
    activeWorkspace: "crm",
  });

  assert.equal(res.dispatch.mode, "CRM");
  assert.equal(res.dispatch.showCrmDashboard, true);
  assert.equal(res.dispatch.showHrDashboard, false);
  assert.equal(res.dispatch.showManagerDashboard, false);
  assert.equal(res.dispatch.showEssDashboard, false);
  assert.equal(res.dispatch.canFetchCrmDashboardData, true);
  assert.equal(res.dispatch.canFetchHrDashboardData, false);
  assert.equal(res.dispatch.roleTitleOverride, "CRM Workspace");
});

test("2. HR + CRM in HR workspace dispatches strictly to HR dashboard without CRM widgets", () => {
  const res = runDashboardScenario({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    permissions: [
      PERMISSIONS.EMPLOYEES_VIEW,
      PERMISSIONS.EMPLOYEES_CREATE,
      PERMISSIONS.LEAVE_TYPES_VIEW,
      PERMISSIONS.DEALS_VIEW,
      PERMISSIONS.REPORTS_VIEW,
    ],
    activeWorkspace: "hr",
  });

  assert.equal(res.dispatch.mode, "HR");
  assert.equal(res.dispatch.showHrDashboard, true);
  assert.equal(res.dispatch.showCrmDashboard, false);
  assert.equal(res.dispatch.showManagerDashboard, false);
  assert.equal(res.dispatch.showEssDashboard, false);
  assert.equal(res.dispatch.canFetchHrDashboardData, true);
  assert.equal(res.dispatch.canFetchCrmDashboardData, false);
});

test("3 & 4. CRM + ESS user sees only CRM dashboard in CRM and only ESS dashboard in ESS", () => {
  const perms = [
    PERMISSIONS.DEALS_VIEW,
    PERMISSIONS.ATTENDANCE_CREATE,
    PERMISSIONS.LEAVE_REQUESTS_APPLY,
    PERMISSIONS.LEAVE_REQUESTS_VIEW_OWN,
    PERMISSIONS.LEAVE_BALANCES_VIEW_OWN,
  ];

  const inCrm = runDashboardScenario({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    canViewMyProfile: true,
    permissions: perms,
    activeWorkspace: "crm",
  });
  assert.equal(inCrm.dispatch.mode, "CRM");
  assert.equal(inCrm.dispatch.showCrmDashboard, true);
  assert.equal(inCrm.dispatch.showEssDashboard, false);
  assert.equal(inCrm.dispatch.showHrDashboard, false);
  assert.equal(inCrm.dispatch.showManagerDashboard, false);

  const inEss = runDashboardScenario({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    canViewMyProfile: true,
    permissions: perms,
    activeWorkspace: "ess",
  });
  assert.equal(inEss.dispatch.mode, "ESS");
  assert.equal(inEss.dispatch.showEssDashboard, true);
  assert.equal(inEss.dispatch.showCrmDashboard, false);
  assert.equal(inEss.dispatch.canFetchCrmDashboardData, false);
});

test("5 & 6. HR + Manager in Manager workspace shows Manager shell; in HR shows HR dashboard", () => {
  const perms = [
    PERMISSIONS.EMPLOYEES_VIEW,
    PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
    PERMISSIONS.LEAVE_REQUESTS_APPROVE,
    PERMISSIONS.LEAVE_REQUESTS_VIEW_TEAM,
  ];

  const inManager = runDashboardScenario({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    canViewMyProfile: true,
    hasDirectReports: true,
    permissions: perms,
    activeWorkspace: "manager",
  });
  assert.equal(inManager.dispatch.mode, "MANAGER");
  assert.equal(inManager.dispatch.showManagerDashboard, true);
  assert.equal(inManager.dispatch.showHrDashboard, false);
  assert.equal(inManager.dispatch.showEssDashboard, false);
  assert.equal(inManager.dispatch.canFetchHrDashboardData, false);
  assert.equal(inManager.dispatch.roleTitleOverride, "Team Manager");

  const inHr = runDashboardScenario({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    canViewMyProfile: true,
    hasDirectReports: true,
    permissions: perms,
    activeWorkspace: "hr",
  });
  assert.equal(inHr.dispatch.mode, "HR");
  assert.equal(inHr.dispatch.showHrDashboard, true);
  assert.equal(inHr.dispatch.showManagerDashboard, false);
  assert.equal(inHr.dispatch.showEssDashboard, false);
  assert.equal(inHr.dispatch.canFetchHrDashboardData, true);
});

test("7. Manager-only user dispatches to Manager shell and never falls through to ESS; zero-role fallback preserved", () => {
  const managerOnly = runDashboardScenario({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    canViewMyProfile: true,
    hasDirectReports: true,
    permissions: [
      PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
      PERMISSIONS.LEAVE_REQUESTS_APPROVE,
      PERMISSIONS.LEAVE_REQUESTS_VIEW_TEAM,
    ],
    activeWorkspace: null,
  });

  assert.deepEqual(managerOnly.ws.availableWorkspaces, ["manager"]);
  assert.equal(managerOnly.ws.effectiveWorkspace, "manager");
  assert.equal(managerOnly.dispatch.mode, "MANAGER");
  assert.equal(managerOnly.dispatch.showManagerDashboard, true);
  assert.equal(managerOnly.dispatch.showEssDashboard, false);

  // Zero-role unassigned account preserves ESS unassigned fallback
  const unassigned = runDashboardScenario({
    hasHrmsAccess: false,
    hasCrmAccess: false,
    canViewMyProfile: false,
    permissions: [],
    activeWorkspace: null,
  });
  assert.deepEqual(unassigned.ws.availableWorkspaces, []);
  assert.equal(unassigned.dispatch.mode, "ESS");
  assert.equal(unassigned.dispatch.showEssDashboard, true);
  assert.equal(unassigned.dispatch.showManagerDashboard, false);

  // Pending-approval / offboarded CRM user retains CRM dashboard + HRMS restriction banner
  const restrictedCrm = runDashboardScenario({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    isHrmsRestricted: true,
    permissions: [PERMISSIONS.DEALS_VIEW, PERMISSIONS.ATTENDANCE_CREATE],
    activeWorkspace: "crm",
  });
  assert.equal(restrictedCrm.dispatch.mode, "CRM");
  assert.equal(restrictedCrm.dispatch.showCrmDashboard, true);
  assert.equal(restrictedCrm.dispatch.showEssDashboard, false);
  assert.equal(restrictedCrm.dispatch.showHrmsRestrictionBanner, true);
});

test("8. EmployeeSelfServiceCockpit does not render Team Leave Approvals even with approval permissions", () => {
  const cockpitSrc = readSrc(
    "src/features/dashboard/components/EmployeeSelfServiceCockpit.tsx",
  );
  assert.equal(cockpitSrc.includes("getPendingLeaveApprovals"), false);
  assert.equal(cockpitSrc.includes("ApproveLeaveModal"), false);
  assert.equal(cockpitSrc.includes("RejectLeaveModal"), false);
  assert.equal(cockpitSrc.includes("Team Pending Leave Approvals"), false);
  assert.ok(cockpitSrc.includes('href="/leaves"'));
});

test("9 & 10. HR leave configuration stays HR-only while Manager team approvals stay available in Manager workspace and excluded from ESS", () => {
  const leavesPageSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  assert.ok(leavesPageSrc.includes("evaluateLeavesPortalScope({"));

  const perms = [
    PERMISSIONS.EMPLOYEES_VIEW,
    PERMISSIONS.LEAVE_TYPES_VIEW,
    PERMISSIONS.LEAVE_BALANCES_ALLOCATE,
    PERMISSIONS.COMP_OFF_CONFIG_VIEW,
    PERMISSIONS.COMP_OFF_CONFIG_EDIT,
    PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM,
    PERMISSIONS.LEAVE_CALENDAR_VIEW_ORGANIZATION,
    PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
    PERMISSIONS.LEAVE_REQUESTS_APPROVE,
    PERMISSIONS.LEAVE_REQUESTS_VIEW_TEAM,
    PERMISSIONS.LEAVE_REQUESTS_APPLY,
    PERMISSIONS.LEAVE_REQUESTS_VIEW_OWN,
    PERMISSIONS.LEAVE_BALANCES_VIEW_OWN,
  ];

  const managerView = runDashboardScenario({
    hasHrmsAccess: true,
    canViewMyProfile: true,
    hasDirectReports: true,
    permissions: perms,
    activeWorkspace: "manager",
  });
  assert.equal(managerView.leavesScope.isManagerWorkspace, true);
  assert.equal(managerView.leavesScope.isHrWorkspace, false);
  assert.equal(managerView.leavesScope.isEssWorkspace, false);
  assert.equal(managerView.leavesScope.hrAdminScoped, false);
  assert.equal(managerView.leavesScope.teamReviewScoped, true);
  assert.equal(managerView.leavesScope.essScoped, false);

  const hrView = runDashboardScenario({
    hasHrmsAccess: true,
    canViewMyProfile: true,
    permissions: perms,
    activeWorkspace: "hr",
  });
  assert.equal(hrView.leavesScope.isHrWorkspace, true);
  assert.equal(hrView.leavesScope.isManagerWorkspace, false);
  assert.equal(hrView.leavesScope.hrAdminScoped, true);
  assert.equal(hrView.leavesScope.teamReviewScoped, true);
  assert.equal(hrView.leavesScope.essScoped, false);

  const essView = runDashboardScenario({
    hasHrmsAccess: true,
    canViewMyProfile: true,
    permissions: perms,
    activeWorkspace: "ess",
  });
  assert.equal(essView.leavesScope.isEssWorkspace, true);
  assert.equal(essView.leavesScope.hrAdminScoped, false);
  assert.equal(essView.leavesScope.teamReviewScoped, false);
  assert.equal(essView.leavesScope.essScoped, true);

  // Verify HR-only leave admin controls and team-only Manager calendar gating in source
  assert.ok(
    leavesPageSrc.includes(
      "const canViewTypes =\n    hrAdminScoped && hasPermission(PERMISSIONS.LEAVE_TYPES_VIEW);",
    ),
  );
  assert.ok(
    leavesPageSrc.includes(
      "const canAllocateBal =\n    hrAdminScoped && hasPermission(PERMISSIONS.LEAVE_BALANCES_ALLOCATE);",
    ),
  );
  assert.ok(
    leavesPageSrc.includes(
      "const canEditCompOffConfig =\n    hrAdminScoped && hasPermission(PERMISSIONS.COMP_OFF_CONFIG_EDIT);",
    ),
  );
  assert.ok(
    leavesPageSrc.includes(
      "const canReconcile =\n    hrAdminScoped && hasPermission(PERMISSIONS.LEAVE_REQUESTS_APPROVE);",
    ),
  );
  assert.ok(
    leavesPageSrc.includes(
      "const canViewOrgCal =\n    hrAdminScoped &&\n    hasPermission(PERMISSIONS.LEAVE_CALENDAR_VIEW_ORGANIZATION);",
    ),
  );
  assert.ok(
    leavesPageSrc.includes(
      "isManagerWorkspace\n      ? hasPermission(PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM)",
    ),
  );
});

test("11. Super Admin preserves unified home dashboard and leaves scope", () => {
  const sa = runDashboardScenario({
    isSuperAdmin: true,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    canViewMyProfile: true,
    permissions: ["*"],
    activeWorkspace: null,
  });

  assert.equal(sa.dispatch.mode, "SUPER_ADMIN");
  assert.equal(sa.dispatch.showSuperAdminDashboard, true);
  assert.equal(sa.dispatch.showHrDashboard, false);
  assert.equal(sa.dispatch.showManagerDashboard, false);
  assert.equal(sa.dispatch.showEssDashboard, false);
  assert.equal(sa.dispatch.showCrmDashboard, false);
  assert.equal(sa.dispatch.canFetchHrDashboardData, true);
  assert.equal(sa.dispatch.canFetchCrmDashboardData, true);

  assert.equal(sa.leavesScope.hrAdminScoped, true);
  assert.equal(sa.leavesScope.teamReviewScoped, true);
  assert.equal(sa.leavesScope.essScoped, true);
});

test("12. CRM dashboard widgets and analytics remain gated by CRM feature permissions alongside active CRM workspace", () => {
  const permsSrc = readSrc("src/hooks/usePermissions.ts");
  const pageSrc = readSrc("src/app/(protected)/page.tsx");
  const dealsDashSrc = readSrc("src/features/crm/dashboard/SalesDealsDashboard.tsx");
  const productsDashSrc = readSrc("src/features/crm/dashboard/ProductsAnalyticsDashboard.tsx");
  const contactsDashSrc = readSrc("src/features/crm/dashboard/ContactsCompaniesDashboard.tsx");

  // HR + CRM user with deals.view but WITHOUT analytics/reports permissions still cannot view Executive KPIs / Products Analytics
  const limitedCrm = runDashboardScenario({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    permissions: [PERMISSIONS.EMPLOYEES_VIEW, PERMISSIONS.DEALS_VIEW],
    activeWorkspace: "crm",
  });
  assert.equal(limitedCrm.crmActive, true);
  assert.equal(limitedCrm.hasPerm(PERMISSIONS.DEALS_VIEW), true);
  assert.equal(limitedCrm.hasPerm(PERMISSIONS.REPORTS_VIEW), false);
  assert.equal(limitedCrm.hasPerm(PERMISSIONS.PRODUCTS_ANALYTICS_VIEW), false);

  // Page & CRM dashboard components retain feature-specific permission checks without !isHR exclusions
  assert.equal(/\bisHR\b/.test(pageSrc), false);
  assert.ok(pageSrc.includes("{canViewReports && ("));
  assert.ok(permsSrc.includes("hasCrmCapability &&"));
  assert.ok(dealsDashSrc.includes("canAccessSalesDealsAnalytics"));
  assert.ok(productsDashSrc.includes("canAccessProductsAnalytics"));
  assert.ok(contactsDashSrc.includes("canAccessContactsCompaniesAnalytics"));
});
