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
const { ROUTE_PERMISSIONS, getRoutePermissionRule } = await import(
  "../src/lib/permissions/routePermissions.ts"
);
const {
  evaluateCapabilities,
  resolveDeepLinkTargetWorkspace,
  resolveWorkspaceLandingRoute,
  isCrmWorkspaceActive,
} = await import("../src/lib/workspace/workspaceState.ts");

test("1. Deep-link workspace transition resolves target synchronously and blocks premature child mount", () => {
  const hrPrefixes = [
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
  ];
  const essPrefixes = [
    "/attendance",
    "/leaves",
    "/profile",
    "/salary",
    "/onboarding",
    "/expenses",
    "/payslips",
  ];

  // Dual HR+CRM user on "hr" opening /crm/deals must target "crm" before mounting children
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
      hrOnlyPrefixes: hrPrefixes,
      essOnlyPrefixes: essPrefixes,
    }),
    "crm",
  );

  // Already in CRM -> null (no switch / no loop)
  assert.equal(
    resolveDeepLinkTargetWorkspace({
      pathname: "/crm/deals",
      isResolvingWorkspace: false,
      canSwitchWorkspace: true,
      effectiveWorkspace: "crm",
      canAccessHrWorkspace: true,
      canAccessManagerWorkspace: false,
      canAccessEssWorkspace: true,
      canAccessCrmWorkspace: true,
      hrOnlyPrefixes: hrPrefixes,
      essOnlyPrefixes: essPrefixes,
    }),
    null,
  );

  // HR+Manager user in "ess" opening /hr/employees -> switches to "hr"
  assert.equal(
    resolveDeepLinkTargetWorkspace({
      pathname: "/hr/employees",
      isResolvingWorkspace: false,
      canSwitchWorkspace: true,
      effectiveWorkspace: "ess",
      canAccessHrWorkspace: true,
      canAccessManagerWorkspace: true,
      canAccessEssWorkspace: true,
      canAccessCrmWorkspace: false,
      hrOnlyPrefixes: hrPrefixes,
      essOnlyPrefixes: essPrefixes,
    }),
    "hr",
  );

  // Manager staying on /hr/leaves -> null (keeps manager workspace)
  assert.equal(
    resolveDeepLinkTargetWorkspace({
      pathname: "/hr/leaves",
      isResolvingWorkspace: false,
      canSwitchWorkspace: true,
      effectiveWorkspace: "manager",
      canAccessHrWorkspace: true,
      canAccessManagerWorkspace: true,
      canAccessEssWorkspace: true,
      canAccessCrmWorkspace: false,
      hrOnlyPrefixes: hrPrefixes,
      essOnlyPrefixes: essPrefixes,
    }),
    null,
  );

  // Super Admin / non-switchable -> null
  assert.equal(
    resolveDeepLinkTargetWorkspace({
      pathname: "/crm/leads",
      isResolvingWorkspace: false,
      canSwitchWorkspace: false,
      effectiveWorkspace: "hr",
      canAccessHrWorkspace: false,
      canAccessManagerWorkspace: false,
      canAccessEssWorkspace: false,
      canAccessCrmWorkspace: false,
      hrOnlyPrefixes: hrPrefixes,
      essOnlyPrefixes: essPrefixes,
    }),
    null,
  );

  const guardSrc = readSrc("src/components/auth/RoutePermissionGuard.tsx");
  assert.ok(guardSrc.includes("const pendingWorkspaceTarget = resolveDeepLinkTargetWorkspace("));
  assert.ok(guardSrc.includes("if (pendingWorkspaceTarget !== null)"));
  assert.ok(
    guardSrc.indexOf("if (pendingWorkspaceTarget !== null)") <
      guardSrc.indexOf("return <>{children}</>;"),
  );
});

test("2, 3 & 4. All CRM pages gate queries on crmWorkspaceActive, permissions, and authenticated user", () => {
  // Active check behavior for authorized vs cross-workspace users
  assert.equal(
    isCrmWorkspaceActive({
      isSuperAdmin: false,
      canAccessCrmWorkspace: true,
      effectiveWorkspace: "crm",
    }),
    true,
  );
  assert.equal(
    isCrmWorkspaceActive({
      isSuperAdmin: false,
      canAccessCrmWorkspace: true,
      effectiveWorkspace: "hr",
    }),
    false,
  );
  assert.equal(
    isCrmWorkspaceActive({
      isSuperAdmin: true,
      canAccessCrmWorkspace: false,
      effectiveWorkspace: "hr",
    }),
    true,
  );

  const quotationsSrc = readSrc("src/app/(protected)/crm/quotations/page.tsx");
  assert.ok(quotationsSrc.includes("canQueryQuotations"));
  assert.ok(quotationsSrc.includes("enabled: canQueryQuotations,"));
  assert.ok(quotationsSrc.includes("enabled={canQueryQuotations && (contactPerms.canView || isSuperAdmin)}"));
  assert.ok(quotationsSrc.includes("enabled={canQueryQuotations && (dealPerms.canView || isSuperAdmin)}"));
  assert.ok(quotationsSrc.includes("enabled={canQueryQuotations && (productPerms.canView || isSuperAdmin)}"));

  const leadsSrc = readSrc("src/app/(protected)/crm/leads/page.tsx");
  assert.ok(leadsSrc.includes("canQueryLeads"));
  assert.ok(leadsSrc.includes("enabled: canQueryLeads,"));

  const productsSrc = readSrc(
    "src/features/crm/products/components/ProductsWorkspaceClient.tsx",
  );
  assert.ok(productsSrc.includes("canQueryProducts"));
  assert.ok(productsSrc.includes("enabled: canQueryProducts,"));
  assert.ok(productsSrc.includes("enabled={canQueryProducts}"));

  const approvalsSrc = readSrc(
    "src/features/crm/products/components/DiscountApprovalsPanel.tsx",
  );
  assert.ok(approvalsSrc.includes("canQueryApprovals"));
  assert.ok(approvalsSrc.includes("enabled: canQueryApprovals,"));

  for (const relPath of [
    "src/app/(protected)/crm/contacts/page.tsx",
    "src/app/(protected)/crm/contacts/[id]/page.tsx",
    "src/app/(protected)/crm/companies/page.tsx",
    "src/app/(protected)/crm/companies/[id]/page.tsx",
  ]) {
    const src = readSrc(relPath);
    assert.ok(src.includes("crmWorkspaceActive"), `${relPath} missing crmWorkspaceActive`);
    assert.ok(
      src.includes("let active = true;"),
      `${relPath} missing stale-effect cleanup`,
    );
  }
});

test("5 & 6. Onboarding and salary enforce HRMS access while keeping eligible employees unblocked", () => {
  const onboardingRule = getRoutePermissionRule("/onboarding");
  const salaryRule = getRoutePermissionRule("/salary");

  assert.ok(onboardingRule);
  assert.equal(onboardingRule.requireHrmsAccess, true);
  assert.deepEqual(onboardingRule.anyOf, []);

  assert.ok(salaryRule);
  assert.equal(salaryRule.requireHrmsAccess, true);
  assert.deepEqual(salaryRule.anyOf, []);

  const guardSrc = readSrc("src/components/auth/RoutePermissionGuard.tsx");
  assert.ok(guardSrc.includes('ruleEvaluation.reason === "MISSING_HRMS_ACCESS"'));
  assert.ok(guardSrc.includes("rule?.requireHrmsAccess"));
  assert.ok(guardSrc.includes("!hasHrmsAccess"));
  assert.ok(guardSrc.includes("evaluateRoutePermissionRule({"));

  const onboardingSrc = readSrc("src/app/(protected)/onboarding/page.tsx");
  assert.ok(onboardingSrc.includes("canQueryOnboarding"));
  assert.ok(onboardingSrc.includes("hasHrmsAccess"));
  assert.ok(onboardingSrc.includes("employeeProfile?.id"));
  assert.ok(onboardingSrc.includes("enabled: canQueryOnboarding,"));

  const salaryPageSrc = readSrc("src/app/(protected)/salary/page.tsx");
  assert.ok(salaryPageSrc.includes("!hasHrmsAccess"));
  const salarySecSrc = readSrc(
    "src/features/hr/salary/components/MySalarySection.tsx",
  );
  assert.ok(salarySecSrc.includes("enabled: Boolean(user?.id && hasHrmsAccess),"));
});

test("7 & 8. Sidebar, route rules, guard, HR pages align and /hr/leaves honors ?tab=compoff", () => {
  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");
  const guardSrc = readSrc("src/components/auth/RoutePermissionGuard.tsx");
  const holidaysSrc = readSrc("src/app/(protected)/hr/holidays/page.tsx");
  const employeesSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  const leavesSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");

  // ROUTE_PERMISSIONS alignments
  assert.deepEqual(
    ROUTE_PERMISSIONS.find((r) => r.prefix === "/hr/documents")?.anyOf,
    ["employees.view"],
  );
  assert.deepEqual(
    ROUTE_PERMISSIONS.find((r) => r.prefix === "/hr/schedules")?.anyOf,
    ["work_schedules.view"],
  );
  const holidaysRule = ROUTE_PERMISSIONS.find((r) => r.prefix === "/hr/holidays");
  assert.equal(holidaysRule?.requireHrmsAccess, true);
  assert.deepEqual(holidaysRule?.anyOf, [
    "holidays.create",
    "holidays.edit",
    "holidays.delete",
  ]);
  assert.deepEqual(holidaysRule?.hrWorkspaceAnyOf, ["holidays.view"]);
  const payrollRule = ROUTE_PERMISSIONS.find((r) => r.prefix === "/hr/payroll");
  assert.ok(payrollRule?.anyOf.includes("employee.salaries.assign"));
  assert.ok(payrollRule?.anyOf.includes("payslips.export"));
  assert.equal(payrollRule?.anyOf.includes("salary.view"), false);

  // Guard delegates HR-scoped holidays.view via evaluateRoutePermissionRule and keeps own-transaction/own-calendar redirect
  assert.ok(guardSrc.includes("evaluateRoutePermissionRule({"));
  assert.ok(guardSrc.includes("rule: holidaysRule,"));
  assert.ok(guardSrc.includes("canAccessHrWorkspace,"));
  assert.ok(guardSrc.includes('"leave_balances.view_own_transactions"'));
  assert.ok(guardSrc.includes('"leave_calendar.view_own"'));

  // AppSidebar aligns hrNav permissions & avoids relabeling HR attendance as "My Attendance"
  assert.equal(sidebarSrc.includes('"salary.view"'), false);
  assert.ok(sidebarSrc.includes('"Attendance Approvals"'));

  // HR holidays allows edit/delete holders cleanly
  assert.ok(holidaysSrc.includes("if (!canView && !canCreate && !canEdit && !canDelete)"));

  // HR employees onboarding review buttons require ONBOARDING_APPROVE
  assert.ok(
    employeesSrc.includes(
      "const canReviewOnboarding =\n            canApproveOnboarding && shouldShowDirectoryOnboardingReview(emp);",
    ),
  );

  // /hr/leaves honors ?tab= via useSearchParams inside Suspense
  assert.ok(leavesSrc.includes("useSearchParams"));
  assert.ok(leavesSrc.includes('searchParams.get("tab")'));
  assert.ok(leavesSrc.includes("React.Suspense"));
  assert.ok(leavesSrc.includes("isTabAllowed(requestedTab)"));
});

test("9. CRM workspace capability & landing routes reject unsupported uppercase aliases and enforce canonical keys", () => {
  const unsupportedAliasCaps = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: false,
    hasCrmAccess: true,
    permissions: [
      PERMISSIONS.DEAL_READ,
      PERMISSIONS.TASK_READ,
      PERMISSIONS.PRODUCT_READ,
      PERMISSIONS.QUOTES_READ,
    ],
  });
  assert.equal(unsupportedAliasCaps.hasCrmPermissions, false);
  assert.equal(unsupportedAliasCaps.hasCrmCapability, false);

  const canonicalCaps = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: false,
    hasCrmAccess: true,
    permissions: [
      PERMISSIONS.DEALS_VIEW,
      PERMISSIONS.TASKS_VIEW,
      PERMISSIONS.PRODUCTS_VIEW,
      PERMISSIONS.QUOTATIONS_VIEW,
    ],
  });
  assert.equal(canonicalCaps.hasCrmPermissions, true);
  assert.equal(canonicalCaps.hasCrmCapability, true);

  // Landing route matches canonical keys cleanly and rejects dead uppercase keys
  assert.equal(
    resolveWorkspaceLandingRoute("crm", [PERMISSIONS.TASK_READ]),
    "/",
  );
  assert.equal(
    resolveWorkspaceLandingRoute("crm", [PERMISSIONS.TASKS_VIEW]),
    "/crm/tasks",
  );
  assert.equal(
    resolveWorkspaceLandingRoute("crm", [PERMISSIONS.PRODUCTS_VIEW]),
    "/crm/products",
  );
  assert.equal(
    resolveWorkspaceLandingRoute("crm", [PERMISSIONS.QUOTATIONS_VIEW]),
    "/crm/quotations",
  );
});
