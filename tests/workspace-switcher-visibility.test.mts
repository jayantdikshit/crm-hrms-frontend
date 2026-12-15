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
  hasAnyCrmCapabilityPermission,
} = await import("../src/lib/workspace/workspaceState.ts");
const { evaluateMyProfileVisibility } = await import(
  "../src/hooks/useHrmsEligibility.ts"
);
const {
  classifyPermissionCategory,
  grantsCrmWorkspaceAccess,
  groupPermissionsByCategory,
} = await import("../src/features/dashboard/rolePermissionGroups.ts");
const { readStoredWorkspace, useUIStore } = await import(
  "../src/stores/uiStore.ts"
);

const HR_WITH_LEAVE_APPROVAL_PERMS = [
  PERMISSIONS.EMPLOYEES_VIEW,
  PERMISSIONS.EMPLOYEES_CREATE,
  PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
  PERMISSIONS.LEAVE_REQUESTS_APPROVE,
  PERMISSIONS.LEAVE_REQUESTS_REJECT,
  PERMISSIONS.LEAVE_REQUESTS_VIEW_TEAM,
  PERMISSIONS.LEAVE_BALANCES_VIEW_TEAM,
  PERMISSIONS.LEAVE_CALENDAR_VIEW_TEAM,
  PERMISSIONS.COMP_OFF_VIEW_TEAM,
  PERMISSIONS.COMP_OFF_REVIEW,
];

const ESS_PERMS = [
  PERMISSIONS.ATTENDANCE_CREATE,
  PERMISSIONS.LEAVE_REQUESTS_APPLY,
  PERMISSIONS.LEAVE_REQUESTS_VIEW_OWN,
  PERMISSIONS.PAYSLIPS_VIEW_OWN,
];

function evaluateAll(params: {
  userId?: string;
  isSuperAdmin?: boolean;
  hasHrmsAccess?: boolean;
  hasCrmAccess?: boolean;
  isHrmsRestricted?: boolean;
  hasLinkedEmployeeProfile?: boolean;
  hasDirectReports?: boolean;
  isCheckingProfile?: boolean;
  isCheckingHrmsEligibility?: boolean;
  permissions?: readonly string[];
  activeWorkspace?: "hr" | "manager" | "ess" | "crm" | null;
}) {
  const isSuperAdmin = params.isSuperAdmin ?? false;
  const hasHrmsAccess = params.hasHrmsAccess ?? false;
  const hasCrmAccess = params.hasCrmAccess ?? false;
  const permissions = [...(params.permissions ?? [])];
  const userId = params.userId ?? "user-1";

  const caps = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin,
    hasHrmsAccess,
    hasCrmAccess,
    permissions,
  });

  const ws = evaluateWorkspaceState({
    isAuthenticated: true,
    userId,
    isSuperAdmin,
    isHrAdmin: isSuperAdmin || caps.hasHrAdminPermissions,
    hasHrCapability: caps.hasHrCapability,
    isManager: caps.hasManagerCapability,
    hasManagerCapability: caps.hasManagerCapability,
    isEmployee: caps.hasEssCapability,
    hasEssCapability: caps.hasEssCapability,
    hasHrmsAccess,
    hasCrmAccess,
    hasCrmPermissions: caps.hasCrmPermissions,
    isHrmsRestricted: params.isHrmsRestricted ?? false,
    isCheckingHrmsEligibility: params.isCheckingHrmsEligibility ?? false,
    canViewMyProfile: params.hasLinkedEmployeeProfile ?? false,
    hasDirectReports: params.hasDirectReports ?? false,
    isCheckingProfile: params.isCheckingProfile ?? false,
    activeWorkspace: params.activeWorkspace ?? null,
    workspaceUserId: params.activeWorkspace ? userId : null,
  });

  return { caps, ws };
}

test("Regression 1: HR without direct reports gets HR + ESS (if eligible), never Manager or CRM", () => {
  const linkedHr = evaluateAll({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasLinkedEmployeeProfile: true,
    hasDirectReports: false,
    permissions: [
      ...HR_WITH_LEAVE_APPROVAL_PERMS,
      ...ESS_PERMS,
      PERMISSIONS.REPORTS_VIEW,
      PERMISSIONS.REPORTS_EXPORT,
    ],
  });

  assert.deepEqual(linkedHr.ws.availableWorkspaces, ["hr", "ess"]);
  assert.equal(linkedHr.ws.canAccessHrWorkspace, true);
  assert.equal(linkedHr.ws.canAccessEssWorkspace, true);
  assert.equal(linkedHr.ws.canAccessManagerWorkspace, false);
  assert.equal(linkedHr.ws.canAccessCrmWorkspace, false);

  const unlinkedHr = evaluateAll({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasLinkedEmployeeProfile: false,
    hasDirectReports: false,
    permissions: [...HR_WITH_LEAVE_APPROVAL_PERMS, PERMISSIONS.REPORTS_VIEW],
  });
  assert.deepEqual(unlinkedHr.ws.availableWorkspaces, ["hr"]);
  assert.equal(unlinkedHr.ws.canAccessManagerWorkspace, false);
  assert.equal(unlinkedHr.ws.canAccessEssWorkspace, false);
  assert.equal(unlinkedHr.ws.canAccessCrmWorkspace, false);
});

test("Regression 2: HR with direct reports gets HR + Manager (+ ESS if eligible)", () => {
  const { ws } = evaluateAll({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasLinkedEmployeeProfile: true,
    hasDirectReports: true,
    permissions: [...HR_WITH_LEAVE_APPROVAL_PERMS, ...ESS_PERMS],
  });

  assert.deepEqual(ws.availableWorkspaces, ["hr", "manager", "ess"]);
  assert.equal(ws.canAccessHrWorkspace, true);
  assert.equal(ws.canAccessManagerWorkspace, true);
  assert.equal(ws.canAccessEssWorkspace, true);
  assert.equal(ws.canAccessCrmWorkspace, false);
});

test("Regression 3: Employee without direct reports gets ESS only even if team permissions are present", () => {
  const { ws } = evaluateAll({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasLinkedEmployeeProfile: true,
    hasDirectReports: false,
    permissions: [
      ...ESS_PERMS,
      PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
      PERMISSIONS.LEAVE_REQUESTS_APPROVE,
    ],
  });

  assert.deepEqual(ws.availableWorkspaces, ["ess"]);
  assert.equal(ws.canAccessManagerWorkspace, false);
  assert.equal(ws.canAccessEssWorkspace, true);
});

test("Regression 4: Employee with direct reports gets Manager + ESS", () => {
  const { ws } = evaluateAll({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasLinkedEmployeeProfile: true,
    hasDirectReports: true,
    permissions: [
      ...ESS_PERMS,
      PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
      PERMISSIONS.LEAVE_REQUESTS_APPROVE,
      PERMISSIONS.COMP_OFF_VIEW_TEAM,
    ],
  });

  assert.deepEqual(ws.availableWorkspaces, ["manager", "ess"]);
  assert.equal(ws.canAccessManagerWorkspace, true);
  assert.equal(ws.canAccessEssWorkspace, true);
  assert.equal(ws.canAccessHrWorkspace, false);
});

test("Regression 5: HR + CRM gets HR + CRM; Manager only when hierarchy and permissions qualify", () => {
  const hrCrmNoReports = evaluateAll({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasLinkedEmployeeProfile: true,
    hasDirectReports: false,
    permissions: [
      ...HR_WITH_LEAVE_APPROVAL_PERMS,
      PERMISSIONS.LEADS_VIEW,
      PERMISSIONS.DEALS_VIEW,
    ],
  });

  assert.deepEqual(hrCrmNoReports.ws.availableWorkspaces, ["hr", "crm"]);
  assert.equal(hrCrmNoReports.ws.canAccessManagerWorkspace, false);

  const hrCrmWithReports = evaluateAll({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasLinkedEmployeeProfile: true,
    hasDirectReports: true,
    permissions: [
      ...HR_WITH_LEAVE_APPROVAL_PERMS,
      ...ESS_PERMS,
      PERMISSIONS.LEADS_VIEW,
    ],
  });

  assert.deepEqual(hrCrmWithReports.ws.availableWorkspaces, [
    "hr",
    "manager",
    "ess",
    "crm",
  ]);
});

test("Regression 6 & 7: CRM-only -> CRM, Super Admin -> unified mode, generic reports alone never unlock CRM", () => {
  assert.equal(
    hasAnyCrmCapabilityPermission([
      PERMISSIONS.REPORTS_VIEW,
      PERMISSIONS.REPORTS_EXPORT,
    ]),
    false,
  );
  assert.equal(hasAnyCrmCapabilityPermission([PERMISSIONS.TASKS_VIEW]), true);
  assert.equal(
    hasAnyCrmCapabilityPermission([PERMISSIONS.ACTIVITIES_VIEW]),
    true,
  );

  const reportsOnly = evaluateAll({
    hasHrmsAccess: false,
    hasCrmAccess: false,
    permissions: [PERMISSIONS.REPORTS_VIEW, PERMISSIONS.REPORTS_EXPORT],
  });
  assert.deepEqual(reportsOnly.ws.availableWorkspaces, []);
  assert.equal(reportsOnly.ws.canAccessCrmWorkspace, false);

  const crmOnly = evaluateAll({
    hasHrmsAccess: false,
    hasCrmAccess: true,
    permissions: [PERMISSIONS.LEADS_VIEW, PERMISSIONS.REPORTS_VIEW],
  });
  assert.deepEqual(crmOnly.ws.availableWorkspaces, ["crm"]);
  assert.equal(crmOnly.ws.canAccessCrmWorkspace, true);

  const superAdmin = evaluateAll({
    isSuperAdmin: true,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasLinkedEmployeeProfile: true,
    hasDirectReports: true,
    permissions: ["*"],
  });
  assert.equal(superAdmin.ws.isUnifiedAdminMode, true);
  assert.deepEqual(superAdmin.ws.availableWorkspaces, []);
});

test("Refresh & direct-report / permission changes keep persisted workspace safe", () => {
  // While /employees/me is still loading on same-tab refresh, persisted manager selection holds cleanly
  const refreshingManager = evaluateAll({
    userId: "u-mgr",
    hasHrmsAccess: true,
    hasLinkedEmployeeProfile: false,
    hasDirectReports: false,
    isCheckingProfile: true,
    isCheckingHrmsEligibility: true,
    permissions: [...HR_WITH_LEAVE_APPROVAL_PERMS, ...ESS_PERMS],
    activeWorkspace: "manager",
  });
  assert.equal(refreshingManager.ws.effectiveWorkspace, "manager");
  assert.equal(refreshingManager.ws.requiresWorkspaceSelection, false);

  // Once /employees/me settles with hasDirectReports=false, stale manager selection is dropped
  const settledNoReports = evaluateAll({
    userId: "u-mgr",
    hasHrmsAccess: true,
    hasLinkedEmployeeProfile: true,
    hasDirectReports: false,
    isCheckingProfile: false,
    isCheckingHrmsEligibility: false,
    permissions: [...HR_WITH_LEAVE_APPROVAL_PERMS, ...ESS_PERMS],
    activeWorkspace: "manager",
  });
  assert.deepEqual(settledNoReports.ws.availableWorkspaces, ["hr", "ess"]);
  assert.equal(settledNoReports.ws.effectiveWorkspace, "hr");
  assert.equal(settledNoReports.ws.requiresWorkspaceSelection, true);

  // evaluateMyProfileVisibility surfaces hasDirectReports cleanly
  const visTrue = evaluateMyProfileVisibility({
    isAuthenticated: true,
    profile: {
      id: "e1",
      employeeCode: "EMP-1",
      firstName: "A",
      lastName: "B",
      workEmail: "a@b.com",
      dateOfJoining: "2024-01-01",
      department: null,
      departmentName: null,
      designation: null,
      designationName: null,
      branch: null,
      branchName: null,
      reportingManager: null,
      reportingManagerName: null,
      employmentType: "full_time",
      employmentStatus: "active",
      hasDirectReports: true,
    },
  });
  assert.equal(visTrue.hasDirectReports, true);

  const visLoading = evaluateMyProfileVisibility({
    isAuthenticated: true,
    isLoading: true,
    profile: undefined,
  });
  assert.equal(visLoading.hasDirectReports, false);

  // Clean store state check
  useUIStore.getState().resetWorkspace();
  assert.equal(readStoredWorkspace("u-mgr"), null);
});

test("Role Manager grouping classifies CRM, HRMS, Core, Admin and highlights CRM-unlocking keys", () => {
  const catalog = [
    { _id: "1", module: "leads", action: "view", key: "leads.view", isActive: true },
    { _id: "2", module: "tasks", action: "view", key: "tasks.view", isActive: true },
    { _id: "3", module: "activities", action: "view", key: "activities.view", isActive: true },
    { _id: "4", module: "sales.reports", action: "view", key: "sales.reports.view", isActive: true },
    { _id: "5", module: "employees", action: "view", key: "employees.view", isActive: true },
    { _id: "6", module: "leave_requests", action: "approve", key: "leave_requests.approve", isActive: true },
    { _id: "7", module: "reports", action: "view", key: "reports.view", isActive: true },
    { _id: "8", module: "notifications", action: "view", key: "notifications.view", isActive: true },
    { _id: "9", module: "roles", action: "view", key: "roles.view", isActive: true },
    { _id: "10", module: "audit_logs", action: "view", key: "audit_logs.view", isActive: true },
  ];

  assert.equal(classifyPermissionCategory(catalog[0]), "CRM");
  assert.equal(classifyPermissionCategory(catalog[1]), "CRM");
  assert.equal(classifyPermissionCategory(catalog[4]), "HRMS");
  assert.equal(classifyPermissionCategory(catalog[6]), "Core");
  assert.equal(classifyPermissionCategory(catalog[8]), "Admin");

  assert.equal(grantsCrmWorkspaceAccess("leads.view"), true);
  assert.equal(grantsCrmWorkspaceAccess("tasks.view"), true);
  assert.equal(grantsCrmWorkspaceAccess("activities.view"), true);
  assert.equal(grantsCrmWorkspaceAccess("sales.reports.view"), true);
  assert.equal(grantsCrmWorkspaceAccess("reports.view"), false);
  assert.equal(grantsCrmWorkspaceAccess("reports.export"), false);
  assert.equal(grantsCrmWorkspaceAccess("employees.view"), false);
  assert.equal(grantsCrmWorkspaceAccess("leave_requests.approve"), false);

  const grouped = groupPermissionsByCategory(catalog);
  assert.deepEqual(
    grouped.map((g) => g.category),
    ["CRM", "HRMS", "Core", "Admin"],
  );
  assert.equal(grouped[0].permissions.length, 4);
  assert.equal(grouped[1].permissions.length, 2);
  assert.equal(grouped[2].permissions.length, 2);
  assert.equal(grouped[3].permissions.length, 2);

  const panelSrc = readSrc("src/features/dashboard/components/RoleManagerPanel.tsx");
  assert.ok(panelSrc.includes("groupPermissionsByCategory"));
  assert.ok(panelSrc.includes("grantsCrmWorkspaceAccess"));
  assert.ok(panelSrc.includes("Grants CRM Access"));
});
