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

const { evaluateWorkspaceState } = await import(
  "../src/lib/workspace/workspaceState.ts"
);
const {
  readStoredWorkspace,
  writeStoredWorkspace,
  useUIStore,
} = await import("../src/stores/uiStore.ts");

test("1. Dual HR + Employee requires post-login workspace selection and opens chosen workspace cleanly", () => {
  const initial = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "user-hr-emp",
    isSuperAdmin: false,
    isHrAdmin: true,
    isEmployee: true,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    isHrmsRestricted: false,
    canViewMyProfile: true,
    activeWorkspace: null,
  });

  assert.equal(initial.canAccessHrWorkspace, true);
  assert.equal(initial.canAccessEssWorkspace, true);
  assert.equal(initial.canSwitchWorkspace, true);
  assert.equal(initial.requiresWorkspaceSelection, true);
  assert.equal(initial.isWorkspaceVisible, true);

  const selectedHr = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "user-hr-emp",
    isSuperAdmin: false,
    isHrAdmin: true,
    isEmployee: true,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    isHrmsRestricted: false,
    canViewMyProfile: true,
    activeWorkspace: "hr",
    workspaceUserId: "user-hr-emp",
  });

  assert.equal(selectedHr.requiresWorkspaceSelection, false);
  assert.equal(selectedHr.effectiveWorkspace, "hr");

  const switchedToEss = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "user-hr-emp",
    isSuperAdmin: false,
    isHrAdmin: true,
    isEmployee: true,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    isHrmsRestricted: false,
    canViewMyProfile: true,
    activeWorkspace: "ess",
    workspaceUserId: "user-hr-emp",
  });

  assert.equal(switchedToEss.requiresWorkspaceSelection, false);
  assert.equal(switchedToEss.effectiveWorkspace, "ess");
  assert.equal(switchedToEss.canSwitchWorkspace, true);
});

test("2. HR-only user skips selection screen and sees HR only without ESS option", () => {
  const hrOnly = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "user-hr-only",
    isSuperAdmin: false,
    isHrAdmin: true,
    isEmployee: false,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    isHrmsRestricted: false,
    canViewMyProfile: false,
    activeWorkspace: null,
    workspaceUserId: null,
  });

  assert.equal(hrOnly.defaultWorkspace, "hr");
  assert.equal(hrOnly.effectiveWorkspace, "hr");
  assert.equal(hrOnly.canAccessHrWorkspace, true);
  assert.equal(hrOnly.canAccessEssWorkspace, false);
  assert.equal(hrOnly.canSwitchWorkspace, false);
  assert.equal(hrOnly.requiresWorkspaceSelection, false);
});

test("3. Ordinary Employee skips selection screen, is locked to ESS, and never sees HR Management", () => {
  const employee = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "user-emp",
    isSuperAdmin: false,
    isHrAdmin: false,
    isEmployee: true,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    isHrmsRestricted: false,
    canViewMyProfile: true,
    activeWorkspace: "hr",
    workspaceUserId: "user-emp",
  });

  assert.equal(employee.defaultWorkspace, "ess");
  assert.equal(employee.effectiveWorkspace, "ess");
  assert.equal(employee.canAccessHrWorkspace, false);
  assert.equal(employee.canAccessEssWorkspace, true);
  assert.equal(employee.canSwitchWorkspace, false);
  assert.equal(employee.requiresWorkspaceSelection, false);
});

test("4. Super Admin and CRM-only users skip switcher, and mismatched user resets selection", () => {
  const superAdmin = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "user-sa",
    isSuperAdmin: true,
    isHrAdmin: true,
    isEmployee: true,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    isHrmsRestricted: false,
    canViewMyProfile: true,
    activeWorkspace: "ess",
    workspaceUserId: "user-sa",
  });

  assert.equal(superAdmin.isWorkspaceVisible, false);
  assert.equal(superAdmin.canSwitchWorkspace, false);
  assert.equal(superAdmin.requiresWorkspaceSelection, false);

  const crmOnly = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "user-crm",
    isSuperAdmin: false,
    isHrAdmin: false,
    isEmployee: false,
    hasHrmsAccess: false,
    hasCrmAccess: true,
    isHrmsRestricted: false,
    canViewMyProfile: false,
    activeWorkspace: null,
  });

  assert.equal(crmOnly.isWorkspaceVisible, false);
  assert.equal(crmOnly.requiresWorkspaceSelection, false);

  const crossUser = evaluateWorkspaceState({
    isAuthenticated: true,
    userId: "user-hr-2",
    isSuperAdmin: false,
    isHrAdmin: true,
    isEmployee: true,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    isHrmsRestricted: false,
    canViewMyProfile: true,
    activeWorkspace: "ess",
    workspaceUserId: "user-hr-1",
  });

  assert.equal(crossUser.requiresWorkspaceSelection, true);
});

test("5. UI store workspace helpers persist per-user in sessionStorage and reset cleanly", () => {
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

  (globalThis as unknown as { window?: { sessionStorage: typeof mockStorage } }).window = {
    sessionStorage: mockStorage,
  };

  try {
    useUIStore.getState().setWorkspace("ess", "user-42");
    assert.equal(useUIStore.getState().activeWorkspace, "ess");
    assert.equal(readStoredWorkspace("user-42"), "ess");
    assert.equal(readStoredWorkspace("user-other"), null);

    useUIStore.getState().resetWorkspace();
    assert.equal(useUIStore.getState().activeWorkspace, null);
    assert.equal(readStoredWorkspace("user-42"), null);

    writeStoredWorkspace("hr", "user-42");
    assert.equal(readStoredWorkspace("user-42"), "hr");
  } finally {
    delete (globalThis as unknown as { window?: unknown }).window;
  }
});

test("6. Login redirects to /workspace by default (preserving deep links) and WorkspaceSelectionPage shows cards for dual-role users", () => {
  const loginSrc = readSrc("src/app/(auth)/login/page.tsx");
  const workspacePageSrc = readSrc("src/app/(protected)/workspace/page.tsx");
  const homePageSrc = readSrc("src/app/(protected)/page.tsx");

  assert.ok(loginSrc.includes('return "/workspace";'));
  assert.ok(loginSrc.includes("resetWorkspace();"));
  assert.ok(loginSrc.includes("rawRedirectTo !== \"/\""));

  assert.ok(workspacePageSrc.includes("Welcome, {userDisplayName}"));
  assert.ok(workspacePageSrc.includes("Choose where you want to work"));
  assert.ok(workspacePageSrc.includes("Open HR Management"));
  assert.ok(workspacePageSrc.includes("Open My ESS"));
  assert.ok(workspacePageSrc.includes('if (!canSwitchWorkspace) {\n      router.replace("/");'));

  assert.ok(homePageSrc.includes("requiresWorkspaceSelection"));
  assert.ok(homePageSrc.includes('router.replace("/workspace")'));
});

test("7. AppSidebar, ESS Cockpit, Breadcrumbs, and RoutePermissionGuard enforce HR vs ESS separation", () => {
  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");
  const cockpitSrc = readSrc("src/features/dashboard/components/EmployeeSelfServiceCockpit.tsx");
  const breadcrumbsSrc = readSrc("src/components/layout/Breadcrumbs.tsx");
  const pageSrc = readSrc("src/app/(protected)/page.tsx");
  const headerSrc = readSrc("src/components/layout/AppHeader.tsx");
  const switcherSrc = readSrc("src/components/layout/WorkspaceSwitcher.tsx");
  const guardSrc = readSrc("src/components/auth/RoutePermissionGuard.tsx");

  // AppSidebar: dedicated ESS nav + /hr/holidays excluded from ESS + ESS excluded from HR
  assert.ok(sidebarSrc.includes("useWorkspace()"));
  assert.ok(sidebarSrc.includes("const essNav: NavItem[] = ["));
  assert.ok(sidebarSrc.includes('href: "/attendance"'));
  assert.ok(sidebarSrc.includes('href: "/leaves"'));
  assert.ok(sidebarSrc.includes('"/hr/holidays"'));
  assert.ok(sidebarSrc.includes('const ESS_ONLY_HREFS = new Set<string>(["/expenses", "/payslips"])'));
  assert.ok(sidebarSrc.includes("const HR_MANAGEMENT_ONLY_HREFS = new Set<string>(["));
  assert.ok(sidebarSrc.includes("evaluateSidebarNavigationVisibility({"));
  assert.ok(sidebarSrc.includes("showPersonalEssSection,"));
  assert.ok(sidebarSrc.includes("isHrWorkspaceActive && ESS_ONLY_HREFS.has(item.href)"));
  assert.ok(sidebarSrc.includes("showEssSection && visibleEssNav.length > 0"));
  assert.ok(sidebarSrc.includes("showHrSection && visibleHrNav.length > 0"));

  // ESS Cockpit no longer links to HR Holidays or HR Attendance
  assert.equal(cockpitSrc.includes('href="/hr/holidays"'), false);
  assert.equal(cockpitSrc.includes('href="/hr/attendance"'), false);
  assert.ok(cockpitSrc.includes('href="/attendance"'));
  assert.ok(cockpitSrc.includes('href="/leaves"'));

  // Breadcrumbs map dedicated ESS routes cleanly
  assert.ok(breadcrumbsSrc.includes('attendance: "My Attendance"'));
  assert.ok(breadcrumbsSrc.includes('leaves: "My Leaves & Comp-Off"'));

  assert.ok(pageSrc.includes("evaluateHomeDashboardDispatch({"));
  assert.ok(pageSrc.includes("dispatch.showHrDashboard && ("));
  assert.ok(pageSrc.includes("dispatch.showManagerDashboard && <ManagerWorkspaceShell />"));
  assert.ok(pageSrc.includes("dispatch.showCrmDashboard && ("));
  assert.ok(pageSrc.includes("dispatch.showEssDashboard && <EmployeeSelfServiceCockpit />"));

  assert.ok(headerSrc.includes("<WorkspaceSwitcher />"));
  assert.ok(headerSrc.includes("resetWorkspace();"));
  assert.ok(switcherSrc.includes('aria-haspopup="menu"'));
  assert.ok(switcherSrc.includes('role="menuitemradio"'));

  assert.ok(guardSrc.includes("HR_ONLY_DEEP_LINK_PREFIXES"));
  assert.ok(guardSrc.includes("ESS_ONLY_DEEP_LINK_PREFIXES"));
  assert.ok(guardSrc.includes("isHrHolidaysRoute && !canAccessHrHolidays"));
  assert.ok(guardSrc.includes('router.replace("/attendance")'));
  assert.ok(guardSrc.includes('router.replace("/leaves")'));
});

test("8. Dedicated ESS /attendance and /leaves pages exist cleanly without HR admin imports, and /hr/* stays HR-isolated", () => {
  const essAttendanceSrc = readSrc("src/app/(protected)/attendance/page.tsx");
  const essLeavesSrc = readSrc("src/app/(protected)/leaves/page.tsx");
  const attendancePageSrc = readSrc("src/app/(protected)/hr/attendance/page.tsx");
  const attendanceReportsSrc = readSrc(
    "src/features/hr/attendance/components/AttendanceReportsSection.tsx",
  );
  const leavesPageSrc = readSrc("src/app/(protected)/hr/leaves/page.tsx");

  // Dedicated ESS Attendance uses personal hooks/components with zero HR admin modules
  assert.ok(essAttendanceSrc.includes("AttendancePunchClockCard"));
  assert.ok(essAttendanceSrc.includes("listMyWorkModeRequests"));
  assert.equal(essAttendanceSrc.includes("HrManualAttendanceCard"), false);
  assert.equal(essAttendanceSrc.includes("ShiftsTabSection"), false);
  assert.equal(essAttendanceSrc.includes("listAttendanceReports"), false);

  // Dedicated ESS Leaves uses personal hooks/components with zero HR admin modules
  assert.ok(essLeavesSrc.includes("ApplyLeaveModal"));
  assert.ok(essLeavesSrc.includes("EmployeeCompOffSection"));
  assert.ok(essLeavesSrc.includes("getMyLeaveCalendar"));
  assert.equal(essLeavesSrc.includes("ApproveLeaveModal"), false);
  assert.equal(essLeavesSrc.includes("CompOffTabSection"), false);
  assert.equal(essLeavesSrc.includes("BalanceOperationsSection"), false);
  assert.equal(essLeavesSrc.includes("getPendingLeaveApprovals"), false);

  // HR Attendance & Leaves isolation still holds
  assert.ok(attendancePageSrc.includes("useWorkspace()"));
  assert.ok(attendancePageSrc.includes("const canCreate = isHrWorkspace ? false : rawCanCreate;"));
  assert.ok(attendancePageSrc.includes("const scopedCanViewAttendance = isEssWorkspace ? false : canViewAttendance;"));
  assert.ok(attendancePageSrc.includes("allowMyCalendarToggle={!isHrWorkspace}"));
  assert.ok(attendanceReportsSrc.includes("canViewAttendance && allowMyCalendarToggle"));

  assert.ok(leavesPageSrc.includes("useWorkspace()"));
  assert.ok(leavesPageSrc.includes("const canApply =\n    essScoped && hasPermission(PERMISSIONS.LEAVE_REQUESTS_APPLY);"));
  assert.ok(leavesPageSrc.includes("{(canAllocateBal || canAdjustBal) && ("));
});

test("9. CRM Engine and Analytics & Reports are excluded from HR Management and My ESS while CRM & HR operational metrics remain intact", () => {
  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");
  const guardSrc = readSrc("src/components/auth/RoutePermissionGuard.tsx");
  const pageSrc = readSrc("src/app/(protected)/page.tsx");
  const essAttendanceSrc = readSrc("src/app/(protected)/attendance/page.tsx");
  const essLeavesSrc = readSrc("src/app/(protected)/leaves/page.tsx");

  // AppSidebar shows CRM Engine strictly in CRM workspace or Super Admin unified mode
  assert.ok(sidebarSrc.includes("const showCrmGroup ="));
  assert.ok(sidebarSrc.includes("showCrmSection &&"));
  assert.ok(sidebarSrc.includes("{showCrmGroup && ("));

  // RoutePermissionGuard enforces CRM module ownership & capability on /crm/*
  assert.ok(guardSrc.includes('matchesPrefix(pathname, ["/crm"])'));
  assert.ok(guardSrc.includes("!hasCrmAccess || !canAccessCrmWorkspace"));

  // HomePage preserves HR operational summaries and prevents Executive/Sales analytics in HR & ESS
  assert.ok(
    pageSrc.includes(
      "const allowCrmAnalyticsFetch =\n          isSuperAdmin ||\n          (hasCrmAccess &&\n            !isHR &&\n            (!isHrAdmin || effectiveWorkspace !== \"hr\" || isHrmsRestricted));",
    ),
  );
  assert.ok(
    pageSrc.includes(
      "!isSuperAdmin &&\n        hasCrmAccess &&\n        !isHR &&\n        (!isHrAdmin || effectiveWorkspace !== \"hr\" || isHrmsRestricted)",
    ),
  );
  assert.ok(pageSrc.includes("<HrOperationsPanel"));
  assert.ok(pageSrc.includes("<HrKpiGrid"));
  assert.ok(pageSrc.includes("<HrWorkforceOverview"));

  // ESS attendance and leaves never import CRM/HR analytics or org reporting
  assert.equal(essAttendanceSrc.includes("/crm/reports"), false);
  assert.equal(essLeavesSrc.includes("/crm/reports"), false);
});

test("10. Roles & Permissions / System Administration is removed from HR Management sidebar while preserved in Admin area", () => {
  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");
  const breadcrumbsSrc = readSrc("src/components/layout/Breadcrumbs.tsx");
  const adminRolesSrc = readSrc("src/app/(protected)/admin/roles/page.tsx");
  const pageSrc = readSrc("src/app/(protected)/page.tsx");

  assert.ok(sidebarSrc.includes("const visibleSystemAdminNav = showSystemAdminSection"));
  assert.ok(sidebarSrc.includes(": [];"));
  assert.ok(breadcrumbsSrc.includes('admin: "System Administration"'));
  assert.ok(breadcrumbsSrc.includes('roles: "Roles & Permissions"'));
  assert.ok(adminRolesSrc.includes("PERMISSIONS.ROLES_VIEW"));
  assert.ok(pageSrc.includes("{dispatch.showSuperAdminDashboard && ("));
  assert.ok(pageSrc.includes("<SuperAdminGovernancePanel"));
});
