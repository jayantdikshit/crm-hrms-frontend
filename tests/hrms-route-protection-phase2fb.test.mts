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
  ROUTE_PERMISSIONS,
  getRoutePermissionRule,
  evaluateRoutePermissionRule,
} = await import("../src/lib/permissions/routePermissions.ts");
const {
  OPERATIONAL_HRMS_ROUTE_PREFIXES,
  isOperationalHrmsRoute,
  evaluateHrmsEligibility,
} = await import("../src/hooks/useHrmsEligibility.ts");
const {
  evaluateCapabilities,
  resolveAvailableWorkspaces,
  evaluateSidebarNavigationVisibility,
} = await import("../src/lib/workspace/workspaceState.ts");

const ESS_BASE_PERMS = [
  "attendance.view",
  "attendance.create",
  "holidays.view",
  "leave_requests.apply",
  "leave_requests.view_own",
  "leave_balances.view_own",
  "expenses.view_own",
  "payslips.view_own",
  "payroll.history.view_own",
];

test("H4.1: ESS-only holidays.view cannot access /hr/holidays via direct route evaluation or page guard", () => {
  const rule = getRoutePermissionRule("/hr/holidays");
  assert.ok(rule);
  assert.equal(rule.requireHrmsAccess, true);

  const essEval = evaluateRoutePermissionRule({
    rule,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    canAccessHrWorkspace: false,
    permissions: ESS_BASE_PERMS,
  });
  assert.deepEqual(essEval, {
    allowed: false,
    reason: "MISSING_PERMISSION",
  });

  // Manager without HR workspace or holiday write perms is also denied /hr/holidays
  const managerEval = evaluateRoutePermissionRule({
    rule,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    canAccessHrWorkspace: false,
    permissions: [...ESS_BASE_PERMS, "leave_requests.approve", "leave_calendar.view_team"],
  });
  assert.deepEqual(managerEval, {
    allowed: false,
    reason: "MISSING_PERMISSION",
  });

  const guardSrc = readSrc("src/components/auth/RoutePermissionGuard.tsx");
  const holidaysPageSrc = readSrc("src/app/(protected)/hr/holidays/page.tsx");
  assert.ok(
    guardSrc.includes(
      'hasAnyPermission("holidays.create", "holidays.edit", "holidays.delete") ||\n        (canAccessHrWorkspace && hasAnyPermission("holidays.view"))',
    ),
  );
  assert.ok(
    holidaysPageSrc.includes(
      "(canCreate || canEdit || canDelete || (canAccessHrWorkspace && canView))",
    ),
  );
  assert.ok(holidaysPageSrc.includes("if (!canAccessHrHolidays)"));
});

test("H4.2 & H4.3: ESS-only attendance.view and attendance.create cannot access /hr/attendance and redirect to /attendance", () => {
  const rule = getRoutePermissionRule("/hr/attendance");
  assert.ok(rule);
  assert.equal(rule.requireHrmsAccess, true);

  // ESS user with attendance.view + attendance.create is denied HR attendance
  assert.deepEqual(
    evaluateRoutePermissionRule({
      rule,
      isSuperAdmin: false,
      hasHrmsAccess: true,
      canAccessHrWorkspace: false,
      permissions: ["attendance.view", "attendance.create"],
    }),
    { allowed: false, reason: "MISSING_PERMISSION" },
  );

  // ESS user with attendance.view alone (no HR workspace) is denied HR attendance
  assert.deepEqual(
    evaluateRoutePermissionRule({
      rule,
      isSuperAdmin: false,
      hasHrmsAccess: true,
      canAccessHrWorkspace: false,
      permissions: ["attendance.view"],
    }),
    { allowed: false, reason: "MISSING_PERMISSION" },
  );

  // Guard redirects ESS attendance.view / attendance.create users to /attendance when !canAccessHrAttendance
  const guardSrc = readSrc("src/components/auth/RoutePermissionGuard.tsx");
  const hrAttendanceSrc = readSrc("src/app/(protected)/hr/attendance/page.tsx");
  assert.ok(
    guardSrc.includes(
      'hasAnyPermission("attendance.edit", "attendance.approve") ||\n        (canAccessHrWorkspace && hasAnyPermission("attendance.view"))',
    ),
  );
  assert.ok(
    guardSrc.includes(
      '!canAccessHrAttendance &&\n    hasAnyPermission("attendance.create", "attendance.view")',
    ),
  );
  assert.ok(guardSrc.includes('router.replace("/attendance")'));
  assert.ok(hrAttendanceSrc.includes("if (!canAccessHrAttendancePage)"));
  assert.ok(
    hrAttendanceSrc.includes(
      "(canEdit ||\n        rawCanApprove ||\n        (canAccessHrWorkspace && canViewAttendance))",
    ),
  );
});

test("H4.4: CRM-only users without hasHrmsAccess are denied all /hr/*, /attendance, /leaves, /expenses, /payslips, /onboarding, and /salary routes", () => {
  const hrmsRoutes = [
    "/hr/employees",
    "/hr/onboarding",
    "/hr/documents",
    "/hr/attendance",
    "/hr/schedules",
    "/hr/leaves",
    "/hr/holidays",
    "/hr/payroll",
    "/hr/departments",
    "/hr/designations",
    "/hr/branches",
    "/hr/teams",
    "/attendance",
    "/leaves",
    "/expenses",
    "/payslips",
    "/onboarding",
    "/salary",
  ];

  // Even if CRM user carries leaked permission strings, !hasHrmsAccess blocks every HRMS/ESS route
  const spoofedPerms = [
    "employees.view",
    "attendance.edit",
    "holidays.create",
    "expenses.view_own",
    "payslips.view_own",
    "departments.view",
    "work_schedules.view",
    "leave_requests.view",
    "leads.view",
  ];

  for (const route of hrmsRoutes) {
    const rule = getRoutePermissionRule(route);
    assert.ok(rule, `Missing route rule for ${route}`);
    assert.equal(
      rule.requireHrmsAccess,
      true,
      `Expected requireHrmsAccess=true on ${route}`,
    );

    const evalRes = evaluateRoutePermissionRule({
      rule,
      isSuperAdmin: false,
      hasHrmsAccess: false,
      canAccessHrWorkspace: false,
      permissions: spoofedPerms,
    });
    assert.deepEqual(
      evalRes,
      { allowed: false, reason: "MISSING_HRMS_ACCESS" },
      `Expected MISSING_HRMS_ACCESS for CRM-only user on ${route}`,
    );
  }

  // CRM routes remain unaffected by requireHrmsAccess
  const dealsRule = getRoutePermissionRule("/crm/deals");
  assert.ok(dealsRule);
  assert.notEqual(dealsRule.requireHrmsAccess, true);
  assert.deepEqual(
    evaluateRoutePermissionRule({
      rule: dealsRule,
      isSuperAdmin: false,
      hasHrmsAccess: false,
      canAccessHrWorkspace: false,
      permissions: ["deals.view"],
    }),
    { allowed: true, reason: null },
  );
});

test("H4.5: Historical /payslips & /expenses remain accessible to eligible offboarded employees while PENDING_APPROVAL stays blocked", () => {
  for (const status of ["resigned", "terminated"] as const) {
    const eligibility = evaluateHrmsEligibility(
      { employmentStatus: status, onboardingStatus: "completed" },
      true,
    );
    assert.equal(eligibility.isRestricted, true);
    assert.equal(eligibility.restrictionReason, "OFFBOARDED");

    // Not operational routes -> offboarded employees can still open historical /expenses and /payslips
    assert.equal(isOperationalHrmsRoute("/expenses"), false);
    assert.equal(isOperationalHrmsRoute("/payslips"), false);

    for (const historicalRoute of ["/expenses", "/payslips"]) {
      const rule = getRoutePermissionRule(historicalRoute);
      assert.ok(rule);
      assert.deepEqual(
        evaluateRoutePermissionRule({
          rule,
          isSuperAdmin: false,
          hasHrmsAccess: true,
          canAccessHrWorkspace: false,
          permissions: ESS_BASE_PERMS,
        }),
        { allowed: true, reason: null },
      );
    }

    // Operational HRMS routes stay blocked for offboarded users
    assert.equal(isOperationalHrmsRoute("/hr/holidays"), true);
    assert.equal(isOperationalHrmsRoute("/hr/attendance"), true);
    assert.equal(isOperationalHrmsRoute("/attendance"), true);
    assert.equal(isOperationalHrmsRoute("/leaves"), true);
  }

  // PENDING_APPROVAL remains restricted on operational routes and blocked on /expenses & /payslips pages
  const pendingElig = evaluateHrmsEligibility(
    { employmentStatus: "pending_approval", onboardingStatus: "in_progress" },
    true,
  );
  assert.equal(pendingElig.restrictionReason, "PENDING_APPROVAL");
  assert.ok(
    readSrc("src/app/(protected)/expenses/page.tsx").includes(
      'restrictionReason === "PENDING_APPROVAL"',
    ),
  );
  assert.ok(
    readSrc("src/app/(protected)/payslips/page.tsx").includes(
      'restrictionReason === "PENDING_APPROVAL"',
    ),
  );

  // Note: all 12 /hr/* routes + /attendance + /leaves stay covered by OPERATIONAL_HRMS_ROUTE_PREFIXES
  assert.equal(OPERATIONAL_HRMS_ROUTE_PREFIXES.includes("/hr/holidays"), true);
  assert.equal(OPERATIONAL_HRMS_ROUTE_PREFIXES.includes("/hr/attendance"), true);
});

test("H4.6 & H4.7: Valid HR & Super Admin access stays intact, and sidebar visibility agrees with direct-route authorization", () => {
  // 1. HR Manager with employees.view + holidays.view + attendance.view enters HR workspace and passes /hr/holidays & /hr/attendance
  const hrPerms = ["employees.view", "holidays.view", "attendance.view"];
  const hrCaps = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    permissions: hrPerms,
  });
  const hrWorkspaces = resolveAvailableWorkspaces({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    isHrmsRestricted: false,
    hasHrCapability: hrCaps.hasHrCapability,
    hasManagerCapability: hrCaps.hasManagerCapability,
    hasEssCapability: hrCaps.hasEssCapability,
    hasLinkedEmployeeProfile: false,
    hasCrmPermissions: false,
  });
  assert.equal(hrWorkspaces.canAccessHr, true);

  for (const hrRoute of ["/hr/holidays", "/hr/attendance", "/hr/employees"]) {
    assert.deepEqual(
      evaluateRoutePermissionRule({
        rule: getRoutePermissionRule(hrRoute),
        isSuperAdmin: false,
        hasHrmsAccess: true,
        canAccessHrWorkspace: hrWorkspaces.canAccessHr,
        permissions: hrPerms,
      }),
      { allowed: true, reason: null },
    );
  }

  // 2. Standalone Holiday Admin or Attendance Approver (without employees.view) retains access via write/approve perms
  assert.deepEqual(
    evaluateRoutePermissionRule({
      rule: getRoutePermissionRule("/hr/holidays"),
      isSuperAdmin: false,
      hasHrmsAccess: true,
      canAccessHrWorkspace: false,
      permissions: ["holidays.create"],
    }),
    { allowed: true, reason: null },
  );
  assert.deepEqual(
    evaluateRoutePermissionRule({
      rule: getRoutePermissionRule("/hr/attendance"),
      isSuperAdmin: false,
      hasHrmsAccess: true,
      canAccessHrWorkspace: false,
      permissions: ["attendance.approve"],
    }),
    { allowed: true, reason: null },
  );

  // 3. Super Admin passes every HRMS route unconditionally
  for (const rule of ROUTE_PERMISSIONS) {
    assert.deepEqual(
      evaluateRoutePermissionRule({
        rule,
        isSuperAdmin: true,
        hasHrmsAccess: true,
        canAccessHrWorkspace: false,
        permissions: [],
      }),
      { allowed: true, reason: null },
    );
  }

  // 4. Sidebar visibility & direct-route authorization agree for ESS-only employee
  const essCaps = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    permissions: ESS_BASE_PERMS,
  });
  const essWorkspaces = resolveAvailableWorkspaces({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    isHrmsRestricted: false,
    hasHrCapability: essCaps.hasHrCapability,
    hasManagerCapability: essCaps.hasManagerCapability,
    hasEssCapability: essCaps.hasEssCapability,
    hasLinkedEmployeeProfile: true,
    hasCrmPermissions: false,
  });
  const essSidebar = evaluateSidebarNavigationVisibility({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    isHrmsRestricted: false,
    effectiveWorkspace: "ess",
    canAccessHrWorkspace: essWorkspaces.canAccessHr,
    canAccessManagerWorkspace: essWorkspaces.canAccessManager,
    canAccessEssWorkspace: essWorkspaces.canAccessEss,
    canAccessCrmWorkspace: essWorkspaces.canAccessCrm,
  });
  assert.equal(essSidebar.showHrSection, false);
  assert.equal(essSidebar.showEssSection, true);

  // Both sidebar & direct route block /hr/holidays and /hr/attendance for ESS user, while allowing /attendance & /leaves & /expenses & /payslips
  for (const deniedHrRoute of ["/hr/holidays", "/hr/attendance"]) {
    assert.equal(
      evaluateRoutePermissionRule({
        rule: getRoutePermissionRule(deniedHrRoute),
        isSuperAdmin: false,
        hasHrmsAccess: true,
        canAccessHrWorkspace: essWorkspaces.canAccessHr,
        permissions: ESS_BASE_PERMS,
      }).allowed,
      false,
    );
  }
  for (const allowedEssRoute of ["/attendance", "/leaves", "/expenses", "/payslips"]) {
    assert.equal(
      evaluateRoutePermissionRule({
        rule: getRoutePermissionRule(allowedEssRoute),
        isSuperAdmin: false,
        hasHrmsAccess: true,
        canAccessHrWorkspace: essWorkspaces.canAccessHr,
        permissions: ESS_BASE_PERMS,
      }).allowed,
      true,
    );
  }
});

test("Batch 3: Leave RBAC matrix covers Employee, Manager, HR, Multi-Role, View-Only, Action-Only & Unauthorized", () => {
  const essOnlyCaps = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    permissions: ["leave_balances.view_own_transactions"],
  });
  assert.equal(essOnlyCaps.hasEssCapability, true);
  assert.equal(essOnlyCaps.hasHrCapability, false);

  const hrConfigOnlyCaps = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    permissions: ["comp_off.config.edit", "leave_balances.carry_forward"],
  });
  assert.equal(hrConfigOnlyCaps.hasHrCapability, true);
  assert.equal(hrConfigOnlyCaps.hasEssCapability, false);

  // Employee with leave_types.view + holidays.view MUST NOT accidentally unlock HR admin capability
  const empViewCaps = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    permissions: [...ESS_BASE_PERMS, "leave_types.view"],
  });
  assert.equal(empViewCaps.hasHrCapability, false);
  assert.equal(empViewCaps.hasEssCapability, true);

  // Multi-role (Employee + Manager + HR) retains all 3 capabilities simultaneously
  const multiRolePerms = [
    ...ESS_BASE_PERMS,
    "leave_requests.view_pending_approvals",
    "leave_requests.approve",
    "leave_requests.view_team",
    "leave_balances.allocate",
  ];
  const multiCaps = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    permissions: multiRolePerms,
  });
  const multiWs = resolveAvailableWorkspaces({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    isHrmsRestricted: false,
    hasHrCapability: multiCaps.hasHrCapability,
    hasManagerCapability: multiCaps.hasManagerCapability,
    hasEssCapability: multiCaps.hasEssCapability,
    hasLinkedEmployeeProfile: true,
    hasDirectReports: true,
    hasCrmPermissions: false,
  });
  assert.equal(multiWs.canAccessEss, true);
  assert.equal(multiWs.canAccessManager, true);
  assert.equal(multiWs.canAccessHr, true);

  // Action-only user with leave_requests.apply (no view_own) is handled cleanly without blank page on /leaves and /hr/leaves
  const essPageSrc = readSrc("src/app/(protected)/leaves/page.tsx");
  const hrLeavesPageSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  const guardSrc = readSrc("src/components/auth/RoutePermissionGuard.tsx");
  const compOffDetailSrc = readSrc(
    "src/features/hr/leaves/components/CompOffDetailModal.tsx",
  );
  assert.ok(essPageSrc.includes("Submit a Leave Request"));
  assert.ok(hrLeavesPageSrc.includes("Submit a Leave Request"));
  assert.ok(hrLeavesPageSrc.includes("canLoadLeaveTypes"));
  assert.ok(guardSrc.includes("comp_off.config.view"));
  assert.ok(compOffDetailSrc.includes('effectiveWorkspace === "ess" ? "/leaves" : "/hr/leaves"'));
});
