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
  WORKSPACE_ORDER,
  HR_ADMIN_CAPABILITY_PERMISSIONS,
  MANAGER_CAPABILITY_PERMISSIONS,
  ESS_CAPABILITY_PERMISSIONS,
  evaluateCapabilities,
  resolveAvailableWorkspaces,
  evaluateWorkspaceState,
} = await import("../src/lib/workspace/workspaceState.ts");

function derive(params: {
  isAuthenticated?: boolean;
  isSuperAdmin?: boolean;
  hasHrmsAccess?: boolean;
  hasCrmAccess?: boolean;
  isHrmsRestricted?: boolean;
  hasLinkedEmployeeProfile?: boolean;
  hasDirectReports?: boolean;
  permissions?: readonly string[];
}) {
  const isAuthenticated = params.isAuthenticated ?? true;
  const isSuperAdmin = params.isSuperAdmin ?? false;
  const hasHrmsAccess = params.hasHrmsAccess ?? false;
  const hasCrmAccess = params.hasCrmAccess ?? false;
  const isHrmsRestricted = params.isHrmsRestricted ?? false;
  const hasLinkedEmployeeProfile = params.hasLinkedEmployeeProfile ?? false;
  const hasDirectReports = params.hasDirectReports ?? false;
  const permissions = [...(params.permissions ?? [])];

  const capabilities = evaluateCapabilities({
    isAuthenticated,
    isSuperAdmin,
    hasHrmsAccess,
    hasCrmAccess,
    permissions,
  });

  const workspaces = resolveAvailableWorkspaces({
    isAuthenticated,
    isSuperAdmin,
    hasHrmsAccess,
    hasCrmAccess,
    isHrmsRestricted,
    hasHrCapability: capabilities.hasHrCapability,
    hasManagerCapability: capabilities.hasManagerCapability,
    hasAttendanceApprovalCapability: capabilities.hasAttendanceApprovalCapability,
    hasEssCapability: capabilities.hasEssCapability,
    hasLinkedEmployeeProfile,
    hasDirectReports,
    hasCrmPermissions: capabilities.hasCrmPermissions,
  });

  return { capabilities, workspaces };
}

const SAMPLE_ESS_PERMS = [
  PERMISSIONS.ATTENDANCE_CREATE,
  PERMISSIONS.LEAVE_REQUESTS_APPLY,
  PERMISSIONS.LEAVE_REQUESTS_VIEW_OWN,
];

const SAMPLE_HR_PERMS = [
  PERMISSIONS.EMPLOYEES_VIEW,
  PERMISSIONS.EMPLOYEES_CREATE,
  PERMISSIONS.WORK_SCHEDULES_VIEW,
];

const SAMPLE_MANAGER_PERMS = [
  PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS,
  PERMISSIONS.LEAVE_REQUESTS_APPROVE,
  PERMISSIONS.LEAVE_REQUESTS_VIEW_TEAM,
  PERMISSIONS.EXPENSES_MANAGER_APPROVE,
];

const SAMPLE_CRM_PERM =
  Object.values(PERMISSIONS).find(
    (perm) =>
      perm.startsWith("leads.") ||
      perm.startsWith("deals.") ||
      perm.startsWith("contacts."),
  ) ?? "leads.view";

test("Phase 2A workspace order includes all four independent workspaces", () => {
  assert.deepEqual([...WORKSPACE_ORDER], ["hr", "manager", "ess", "crm"]);
});

test("Scenario 1: Employee only -> ESS workspace", () => {
  const { capabilities, workspaces } = derive({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasLinkedEmployeeProfile: true,
    permissions: SAMPLE_ESS_PERMS,
  });

  assert.equal(capabilities.hasEssCapability, true);
  assert.equal(capabilities.hasHrCapability, false);
  assert.equal(capabilities.hasManagerCapability, false);
  assert.equal(capabilities.hasCrmCapability, false);
  assert.deepEqual(workspaces.availableWorkspaces, ["ess"]);
  assert.equal(workspaces.canAccessEss, true);
  assert.equal(workspaces.canAccessHr, false);
  assert.equal(workspaces.canAccessManager, false);
  assert.equal(workspaces.canAccessCrm, false);
  assert.equal(workspaces.hasMultipleWorkspaces, false);
  assert.equal(workspaces.defaultWorkspace, "ess");
});

test("Scenario 2: HR + Employee -> HR + ESS workspaces", () => {
  const { workspaces } = derive({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasLinkedEmployeeProfile: true,
    permissions: [...SAMPLE_HR_PERMS, ...SAMPLE_ESS_PERMS],
  });

  assert.deepEqual(workspaces.availableWorkspaces, ["hr", "ess"]);
  assert.equal(workspaces.canAccessHr, true);
  assert.equal(workspaces.canAccessEss, true);
  assert.equal(workspaces.canAccessManager, false);
  assert.equal(workspaces.canAccessCrm, false);
  assert.equal(workspaces.hasMultipleWorkspaces, true);
});

test("Scenario 3: Manager + Employee -> Manager + ESS workspaces", () => {
  const { workspaces } = derive({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasLinkedEmployeeProfile: true,
    hasDirectReports: true,
    permissions: [...SAMPLE_MANAGER_PERMS, ...SAMPLE_ESS_PERMS],
  });

  assert.deepEqual(workspaces.availableWorkspaces, ["manager", "ess"]);
  assert.equal(workspaces.canAccessManager, true);
  assert.equal(workspaces.canAccessEss, true);
  assert.equal(workspaces.canAccessHr, false);
  assert.equal(workspaces.canAccessCrm, false);
  assert.equal(workspaces.hasMultipleWorkspaces, true);
});

test("Scenario 4: HR + Manager + Employee -> HR + Manager + ESS workspaces", () => {
  const { workspaces } = derive({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasLinkedEmployeeProfile: true,
    hasDirectReports: true,
    permissions: [
      ...SAMPLE_HR_PERMS,
      ...SAMPLE_MANAGER_PERMS,
      ...SAMPLE_ESS_PERMS,
    ],
  });

  assert.deepEqual(workspaces.availableWorkspaces, ["hr", "manager", "ess"]);
  assert.equal(workspaces.canAccessHr, true);
  assert.equal(workspaces.canAccessManager, true);
  assert.equal(workspaces.canAccessEss, true);
  assert.equal(workspaces.canAccessCrm, false);
});

test("Scenario 5: HR + CRM -> HR + CRM (+ ESS only when employee profile is eligible)", () => {
  const withoutEmployee = derive({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasLinkedEmployeeProfile: false,
    permissions: [...SAMPLE_HR_PERMS, SAMPLE_CRM_PERM],
  });

  assert.deepEqual(withoutEmployee.workspaces.availableWorkspaces, ["hr", "crm"]);
  assert.equal(withoutEmployee.workspaces.canAccessHr, true);
  assert.equal(withoutEmployee.workspaces.canAccessCrm, true);
  assert.equal(withoutEmployee.workspaces.canAccessEss, false);

  const withEmployee = derive({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasLinkedEmployeeProfile: true,
    permissions: [...SAMPLE_HR_PERMS, ...SAMPLE_ESS_PERMS, SAMPLE_CRM_PERM],
  });

  assert.deepEqual(withEmployee.workspaces.availableWorkspaces, [
    "hr",
    "ess",
    "crm",
  ]);
  assert.equal(withEmployee.workspaces.canAccessHr, true);
  assert.equal(withEmployee.workspaces.canAccessEss, true);
  assert.equal(withEmployee.workspaces.canAccessCrm, true);
});

test("Scenario 6: CRM + Employee -> ESS + CRM workspaces", () => {
  const { workspaces } = derive({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasLinkedEmployeeProfile: true,
    permissions: [...SAMPLE_ESS_PERMS, SAMPLE_CRM_PERM],
  });

  assert.deepEqual(workspaces.availableWorkspaces, ["ess", "crm"]);
  assert.equal(workspaces.canAccessEss, true);
  assert.equal(workspaces.canAccessCrm, true);
  assert.equal(workspaces.canAccessHr, false);
  assert.equal(workspaces.canAccessManager, false);
});

test("Scenario 7: HR + Manager + CRM + Employee -> all four workspaces", () => {
  const { workspaces } = derive({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasLinkedEmployeeProfile: true,
    hasDirectReports: true,
    permissions: [
      ...SAMPLE_HR_PERMS,
      ...SAMPLE_MANAGER_PERMS,
      ...SAMPLE_ESS_PERMS,
      SAMPLE_CRM_PERM,
    ],
  });

  assert.deepEqual(workspaces.availableWorkspaces, [
    "hr",
    "manager",
    "ess",
    "crm",
  ]);
  assert.equal(workspaces.canAccessHr, true);
  assert.equal(workspaces.canAccessManager, true);
  assert.equal(workspaces.canAccessEss, true);
  assert.equal(workspaces.canAccessCrm, true);
  assert.equal(workspaces.hasMultipleWorkspaces, true);
});

test("Scenario 8: Sales Manager without HRMS manager permissions -> no Manager workspace", () => {
  const { capabilities, workspaces } = derive({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasLinkedEmployeeProfile: true,
    permissions: [...SAMPLE_ESS_PERMS, SAMPLE_CRM_PERM],
  });

  assert.equal(capabilities.hasManagerCapability, false);
  assert.equal(workspaces.canAccessManager, false);
  assert.equal(workspaces.availableWorkspaces.includes("manager"), false);
  assert.deepEqual(workspaces.availableWorkspaces, ["ess", "crm"]);
});

test("Negative check: standalone attendance.approve without direct reports does not grant Manager capability or workspace; with direct reports unlocks Manager workspace", () => {
  const { capabilities, workspaces } = derive({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasLinkedEmployeeProfile: true,
    hasDirectReports: false,
    permissions: [PERMISSIONS.ATTENDANCE_APPROVE, ...SAMPLE_ESS_PERMS],
  });

  assert.equal(capabilities.hasManagerPermissions, false);
  assert.equal(capabilities.hasManagerCapability, false);
  assert.equal(capabilities.hasAttendanceApprovalCapability, true);
  assert.equal(workspaces.canAccessManager, false);
  assert.deepEqual(workspaces.availableWorkspaces, ["ess"]);

  const mgrWithDirectReports = derive({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasLinkedEmployeeProfile: true,
    hasDirectReports: true,
    permissions: [PERMISSIONS.ATTENDANCE_APPROVE, ...SAMPLE_ESS_PERMS],
  });
  assert.equal(mgrWithDirectReports.workspaces.canAccessManager, true);
  assert.deepEqual(mgrWithDirectReports.workspaces.availableWorkspaces, [
    "manager",
    "ess",
  ]);
});

test("Negative check: HR admin permissions alone do not imply Manager workspace", () => {
  const { capabilities, workspaces } = derive({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasLinkedEmployeeProfile: true,
    permissions: [...HR_ADMIN_CAPABILITY_PERMISSIONS, ...ESS_CAPABILITY_PERMISSIONS],
  });

  assert.equal(capabilities.hasHrCapability, true);
  assert.equal(capabilities.hasManagerCapability, false);
  assert.deepEqual(workspaces.availableWorkspaces, ["hr", "ess"]);
});

test("Each explicit MANAGER_CAPABILITY_PERMISSION grants Manager capability when hasHrmsAccess is true", () => {
  assert.equal(MANAGER_CAPABILITY_PERMISSIONS.length, 10);
  for (const perm of MANAGER_CAPABILITY_PERMISSIONS) {
    const withHrms = evaluateCapabilities({
      isAuthenticated: true,
      isSuperAdmin: false,
      hasHrmsAccess: true,
      hasCrmAccess: false,
      permissions: [perm],
    });
    assert.equal(
      withHrms.hasManagerCapability,
      true,
      `Expected ${perm} to enable hasManagerCapability`,
    );

    const withoutHrms = evaluateCapabilities({
      isAuthenticated: true,
      isSuperAdmin: false,
      hasHrmsAccess: false,
      hasCrmAccess: true,
      permissions: [perm],
    });
    assert.equal(
      withoutHrms.hasManagerCapability,
      false,
      `Expected ${perm} without hasHrmsAccess to keep hasManagerCapability false`,
    );
  }
});

test("Scenario 9: User with CRM access and HR admin permissions retains both CRM and HR, while Business Head with CRM + employees.view stays CRM-only", () => {
  const { capabilities, workspaces } = derive({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasLinkedEmployeeProfile: false,
    permissions: [
      PERMISSIONS.EMPLOYEES_VIEW,
      PERMISSIONS.EMPLOYEES_CREATE,
      SAMPLE_CRM_PERM,
    ],
  });

  assert.equal(capabilities.hasHrCapability, true);
  assert.equal(capabilities.hasCrmCapability, true);
  assert.deepEqual(workspaces.availableWorkspaces, ["hr", "crm"]);

  const bhCaps = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    permissions: [
      PERMISSIONS.EMPLOYEES_VIEW,
      PERMISSIONS.EMPLOYEES_TRANSFER,
      SAMPLE_CRM_PERM,
    ],
    roleKeys: ["business-head"],
  });
  assert.equal(bhCaps.hasHrAdminPermissions, false);
  assert.equal(bhCaps.hasHrCapability, false);
  assert.equal(bhCaps.hasCrmCapability, true);
});

test("Scenario 10: User without linked employee eligibility or with HRMS restriction -> no ESS workspace", () => {
  const unlinked = derive({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasLinkedEmployeeProfile: false,
    permissions: [...SAMPLE_HR_PERMS, ...SAMPLE_ESS_PERMS, SAMPLE_CRM_PERM],
  });
  assert.equal(unlinked.workspaces.canAccessEss, false);
  assert.equal(unlinked.workspaces.availableWorkspaces.includes("ess"), false);

  const restricted = derive({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    isHrmsRestricted: true,
    hasLinkedEmployeeProfile: true,
    permissions: [
      ...SAMPLE_HR_PERMS,
      ...SAMPLE_MANAGER_PERMS,
      ...SAMPLE_ESS_PERMS,
      SAMPLE_CRM_PERM,
    ],
  });
  assert.equal(restricted.workspaces.canAccessEss, false);
  assert.equal(restricted.workspaces.canAccessHr, false);
  assert.equal(restricted.workspaces.canAccessManager, false);
  assert.equal(restricted.workspaces.canAccessCrm, true);
  assert.deepEqual(restricted.workspaces.availableWorkspaces, ["crm"]);
});

test("Scenario 11: User with HR access but no CRM access -> no CRM workspace", () => {
  const { capabilities, workspaces } = derive({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    hasLinkedEmployeeProfile: true,
    permissions: [...SAMPLE_HR_PERMS, ...SAMPLE_ESS_PERMS, SAMPLE_CRM_PERM],
  });

  assert.equal(capabilities.hasCrmCapability, false);
  assert.equal(workspaces.canAccessCrm, false);
  assert.deepEqual(workspaces.availableWorkspaces, ["hr", "ess"]);

  const crmFlagOnlyNoCrmPerms = derive({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasLinkedEmployeeProfile: false,
    permissions: [...SAMPLE_HR_PERMS],
  });
  assert.equal(crmFlagOnlyNoCrmPerms.capabilities.hasCrmCapability, false);
  assert.equal(crmFlagOnlyNoCrmPerms.workspaces.canAccessCrm, false);
});

test("Scenario 12: Super Admin preserves unified behavior and skips workspace selection", () => {
  const { capabilities, workspaces } = derive({
    isSuperAdmin: true,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasLinkedEmployeeProfile: false,
    permissions: ["*"],
  });

  assert.equal(capabilities.hasHrAdminPermissions, true);
  assert.equal(capabilities.hasCrmPermissions, true);
  assert.equal(capabilities.hasHrCapability, false);
  assert.equal(capabilities.hasManagerCapability, false);
  assert.equal(capabilities.hasEssCapability, false);
  assert.equal(capabilities.hasCrmCapability, true);

  assert.equal(workspaces.isUnifiedAdminMode, true);
  assert.deepEqual(workspaces.availableWorkspaces, []);
  assert.equal(workspaces.hasMultipleWorkspaces, false);
  assert.equal(workspaces.defaultWorkspace, null);

  const legacyState = evaluateWorkspaceState({
    isAuthenticated: true,
    isSuperAdmin: true,
    isHrAdmin: false,
    hasHrCapability: false,
    isManager: false,
    hasManagerCapability: false,
    isEmployee: false,
    hasEssCapability: false,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasCrmPermissions: true,
    isHrmsRestricted: false,
    canViewMyProfile: false,
    activeWorkspace: "ess",
  });
  assert.equal(legacyState.effectiveWorkspace, "hr");
  assert.equal(legacyState.canSwitchWorkspace, false);
  assert.equal(legacyState.requiresWorkspaceSelection, false);
  assert.equal(legacyState.isUnifiedAdminMode, true);
});

test("evaluateWorkspaceState exposes 4-workspace availability for multi-role HR+Manager+CRM+Employee", () => {
  const state = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "user-1",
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
    activeWorkspace: null,
    workspaceUserId: null,
  });

  assert.deepEqual(state.availableWorkspaces, ["hr", "manager", "ess", "crm"]);
  assert.equal(state.canAccessHrWorkspace, true);
  assert.equal(state.canAccessManagerWorkspace, true);
  assert.equal(state.canAccessEssWorkspace, true);
  assert.equal(state.canAccessCrmWorkspace, true);
  assert.equal(state.isUnifiedAdminMode, false);
});

test("Unauthenticated user has no capabilities and no workspaces", () => {
  const { capabilities, workspaces } = derive({
    isAuthenticated: false,
    isSuperAdmin: true,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    hasLinkedEmployeeProfile: true,
    permissions: [
      ...SAMPLE_HR_PERMS,
      ...SAMPLE_MANAGER_PERMS,
      ...SAMPLE_ESS_PERMS,
      SAMPLE_CRM_PERM,
    ],
  });

  assert.equal(capabilities.hasHrCapability, false);
  assert.equal(capabilities.hasManagerCapability, false);
  assert.equal(capabilities.hasEssCapability, false);
  assert.equal(capabilities.hasCrmCapability, false);
  assert.deepEqual(workspaces.availableWorkspaces, []);
  assert.equal(workspaces.defaultWorkspace, null);
});

test("Auth and permission hooks decouple HR, Manager, ESS, and CRM cleanly", () => {
  const useAuthSrc = readSrc("src/hooks/useAuth.ts");
  const usePermissionsSrc = readSrc("src/hooks/usePermissions.ts");

  assert.ok(useAuthSrc.includes("evaluateCapabilities"));
  assert.ok(useAuthSrc.includes("const isHR = capabilities.hasHrCapability;"));
  assert.ok(
    useAuthSrc.includes("const isManager = capabilities.hasManagerCapability;"),
  );
  assert.equal(useAuthSrc.includes("isHrAdminCandidate && !hasCrmAccess"), false);
  assert.equal(useAuthSrc.includes("isHrAdminCandidate"), false);

  assert.ok(usePermissionsSrc.includes("hasCrmCapability"));
  assert.equal(
    usePermissionsSrc.includes("!isHR && canReadContactsCompanies"),
    false,
  );
  assert.equal(usePermissionsSrc.includes("!isHR && canReadDeals"), false);
  assert.equal(usePermissionsSrc.includes("!isHR && canReadProducts"), false);
});
