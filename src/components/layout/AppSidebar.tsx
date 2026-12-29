"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUIStore } from "@/stores/uiStore";
import { useAuth } from "@/hooks/useAuth";
import {
  isOperationalHrmsRoute,
  useHrmsEligibility,
  useMyProfileEligibility,
} from "@/hooks/useHrmsEligibility";
import { useWorkspace } from "@/hooks/useWorkspace";
import { evaluateSidebarNavigationVisibility } from "@/lib/workspace/workspaceState";
import { cn } from "@/utils/cn";
import {
  LayoutDashboard,
  Users,
  Building2,
  Contact,
  Kanban,
  CheckSquare,
  Activity,
  Package,
  FileSpreadsheet,
  BarChart3,
  UserCheck,
  CalendarDays,
  CalendarCheck2,
  DollarSign,
  Network,
  UsersRound,
  Award,
  Palmtree,
  MapPin,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  FileArchive,
  Clock,
  User,
  KeyRound,
  History,
  ClipboardCheck,
  UserPlus,
  Briefcase,
  Receipt,
  Wallet,
  X,
} from "lucide-react";

interface NavItem {
  title: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string | string[];
}

const crmNav: NavItem[] = [
  { title: "Leads", href: "/crm/leads", icon: Users, permission: "leads.view" },
  {
    title: "Contacts",
    href: "/crm/contacts",
    icon: Contact,
    permission: "contacts.view",
  },
  {
    title: "Companies",
    href: "/crm/companies",
    icon: Building2,
    permission: "companies.view",
  },
  {
    title: "Deals & Pipelines",
    href: "/crm/deals",
    icon: Kanban,
    permission: "deals.view",
  },
  {
    title: "Tasks",
    href: "/crm/tasks",
    icon: CheckSquare,
    permission: "tasks.view",
  },
  {
    title: "Activities",
    href: "/crm/activities",
    icon: Activity,
    permission: "activities.view",
  },
  {
    title: "Products & CPQ",
    href: "/crm/products",
    icon: Package,
    permission: "products.view",
  },
  {
    title: "Quotations",
    href: "/crm/quotations",
    icon: FileSpreadsheet,
    permission: "quotations.view",
  },
  {
    title: "Sales Orders",
    href: "/crm/sales-orders",
    icon: Receipt,
    permission: "sales_orders.view",
  },
  {
    title: "Analytics & Reports",
    href: "/crm/reports",
    icon: BarChart3,
    permission: [
      "reports.view",
      "sales.reports.view",
      "sales.performance.view",
      "sales.targets.view",
    ],
  },
];

const hrNav: NavItem[] = [
  {
    title: "Recruitment",
    href: "/hr/recruitment",
    icon: Briefcase,
    permission: [
      "recruitment.tasks.view",
      "recruitment.clients.view",
      "recruitment.jobs.view",
      "recruitment.candidates.view",
      "recruitment.assignments.view",
      "recruitment.calling.view",
      "recruitment.screening.view",
      "recruitment.interviews.view",
      "recruitment.followups.view",
      "recruitment.internal-followups.view",
      "recruitment.reports.view",
      "recruitment.audit.view",
      "recruitment.settings.manage",
    ],
  },
  {
    title: "Employees",
    href: "/hr/employees",
    icon: UserCheck,
    permission: "employees.view",
  },
  {
    title: "Onboarding Queue",
    href: "/hr/onboarding",
    icon: ClipboardCheck,
    permission: ["employees.view", "onboarding.approve"],
  },
  {
    title: "Documents Vault",
    href: "/hr/documents",
    icon: FileArchive,
    permission: "employees.view",
  },
  {
    title: "Attendance & Shifts",
    href: "/hr/attendance",
    icon: CalendarCheck2,
    permission: ["attendance.view", "attendance.edit", "attendance.approve"],
  },
  {
    title: "Work Schedules",
    href: "/hr/schedules",
    icon: Clock,
    permission: "work_schedules.view",
  },
  {
    title: "Leaves & Comp-Off",
    href: "/hr/leaves",
    icon: CalendarDays,
    permission: [
      "leave_requests.view",
      "leave_requests.view_team",
      "leave_requests.view_pending_approvals",
      "leave_requests.approve",
      "leave_requests.reject",
      "leave_calendar.view_team",
      "leave_calendar.view_organization",
      "leave_types.view",
      "comp_off.view",
      "comp_off.view_team",
      "comp_off.review",
      "comp_off.config.view",
      "comp_off.config.edit",
      "leaves.view",
      "leaves.approve",
      "leaves.edit",
      "leave_requests.edit",
      "leave_balances.view_team",
      "leave_balances.view_team_transactions",
      "leave_balances.allocate",
      "leave_balances.adjust",
      "leave_balances.carry_forward",
    ],
  },
  {
    title: "Holidays",
    href: "/hr/holidays",
    icon: Palmtree,
    permission: [
      "holidays.view",
      "holidays.create",
      "holidays.edit",
      "holidays.delete",
    ],
  },
  {
    title: "My Expenses",
    href: "/expenses",
    icon: Receipt,
    permission: [
      "expenses.view_own",
      "expenses.create",
      "expenses.edit",
      "expenses.delete",
    ],
  },
  {
    title: "HR Expenses",
    href: "/hr/expenses",
    icon: Receipt,
    permission: ["expenses.view", "expenses.hr_approve", "expenses.reimburse"],
  },
  {
    title: "My Payslips",
    href: "/payslips",
    icon: FileSpreadsheet,
    permission: ["payslips.view_own", "payroll.history.view_own"],
  },
  {
    title: "Salary & Payroll",
    href: "/hr/payroll",
    icon: DollarSign,
    permission: [
      "salary.components.view",
      "salary.structures.view",
      "employee.salaries.view",
      "employee.salaries.assign",
      "payroll.view",
      "payroll.create",
      "payroll.edit",
      "payroll.approve",
      "payroll.calculations.view",
      "payroll.calculations.create",
      "payroll.settings.view",
      "payroll.settings.edit",
      "payroll.reports.view",
      "payroll.reports.export",
      "payroll.history.view",
      "payslips.view",
      "payslips.create",
      "payslips.export",
    ],
  },
  {
    title: "Departments",
    href: "/hr/departments",
    icon: Network,
    permission: "departments.view",
  },
  {
    title: "Designations",
    href: "/hr/designations",
    icon: Award,
    permission: "designations.view",
  },
  {
    title: "Branches",
    href: "/hr/branches",
    icon: MapPin,
    permission: "branches.view",
  },
  {
    title: "Teams",
    href: "/hr/teams",
    icon: UsersRound,
    permission: "teams.view",
  },
];

const systemAdminNav: NavItem[] = [
  {
    title: "Roles & Permissions",
    href: "/admin/roles",
    icon: KeyRound,
    permission: ["roles.view", "roles.create", "roles.edit"],
  },
  {
    title: "Audit Logs",
    href: "/admin/audit-logs",
    icon: History,
    permission: ["audit_logs.view"],
  },
];

const essNav: NavItem[] = [
  {
    title: "My Attendance",
    href: "/attendance",
    icon: CalendarCheck2,
    permission: ["attendance.create", "attendance.view"],
  },
  {
    title: "My Leaves & Comp-Off",
    href: "/leaves",
    icon: CalendarDays,
    permission: [
      "leave_requests.apply",
      "leave_requests.view_own",
      "leave_requests.cancel_own",
      "leave_balances.view_own",
      "leave_balances.view_own_transactions",
      "leave_calendar.view_own",
      "comp_off.claim",
      "comp_off.view_own",
    ],
  },
  {
    title: "My Expenses",
    href: "/expenses",
    icon: Receipt,
    permission: [
      "expenses.view_own",
      "expenses.create",
      "expenses.edit",
      "expenses.delete",
    ],
  },
  {
    title: "My Payslips",
    href: "/payslips",
    icon: FileSpreadsheet,
    permission: ["payslips.view_own", "payroll.history.view_own"],
  },
];

const managerNav: NavItem[] = [
  {
    title: "Team Leaves & Approvals",
    href: "/hr/leaves",
    icon: CalendarDays,
    permission: [
      "leave_requests.view_pending_approvals",
      "leave_requests.approve",
      "leave_requests.reject",
      "leave_requests.view_team",
      "leave_balances.view_team",
      "leave_balances.view_team_transactions",
      "leave_calendar.view_team",
      "comp_off.view_team",
      "comp_off.review",
    ],
  },
];

const ESS_ONLY_HREFS = new Set<string>(["/expenses", "/payslips"]);

const HR_MANAGEMENT_ONLY_HREFS = new Set<string>([
  "/hr/recruitment",
  "/hr/employees",
  "/hr/onboarding",
  "/hr/documents",
  "/hr/attendance",
  "/hr/schedules",
  "/hr/leaves",
  "/hr/holidays",
  "/hr/expenses",
  "/hr/payroll",
  "/hr/departments",
  "/hr/designations",
  "/hr/branches",
  "/hr/teams",
]);

export function AppSidebar() {
  const pathname = usePathname();
  const {
    isAuthenticated,
    isSuperAdmin,
    hasCrmAccess,
    hasHrmsAccess,
    hasPermission,
    hasAnyPermission,
  } = useAuth();
  const {
    isRestricted: isHrmsRestricted,
    restrictionReason,
    employeeProfile,
    isChecking: isCheckingHrmsEligibility,
  } = useHrmsEligibility();
  const { canViewMyProfile } = useMyProfileEligibility();
  const {
    effectiveWorkspace,
    canAccessHrWorkspace,
    canAccessManagerWorkspace,
    canAccessEssWorkspace,
    canAccessCrmWorkspace,
  } = useWorkspace();
  const {
    sidebarCollapsed,
    toggleSidebar,
    mobileSidebarOpen,
    setMobileSidebarOpen,
  } = useUIStore();

  const filterItems = (items: NavItem[]) => {
    if (isSuperAdmin) return items;
    return items.filter((item) => {
      if (!item.permission) return true;
      if (Array.isArray(item.permission)) {
        return hasAnyPermission(...item.permission);
      }
      return hasPermission(item.permission);
    });
  };

  const hideOperationalHrms =
    isCheckingHrmsEligibility ||
    isHrmsRestricted ||
    (!isSuperAdmin && !hasHrmsAccess);

  const showMyProfile = canViewMyProfile;
  const showMyOnboarding =
    !isSuperAdmin &&
    (restrictionReason === "PENDING_APPROVAL" ||
      employeeProfile?.employmentStatus === "pending_approval");
  const showMySalary =
    showMyProfile && !showMyOnboarding && !isSuperAdmin;

  const canManageAttendanceAdmin =
    isSuperAdmin ||
    hasAnyPermission("attendance.view", "attendance.edit");

  const {
    isHrWorkspaceActive,
    showPersonalEssSection,
    showEssSection,
    showManagerSection,
    showHrSection,
    showCrmSection,
    showSystemAdminSection,
    dashboardLabel,
  } = evaluateSidebarNavigationVisibility({
    isAuthenticated,
    isSuperAdmin,
    hasHrmsAccess,
    isHrmsRestricted,
    effectiveWorkspace,
    canAccessHrWorkspace,
    canAccessManagerWorkspace,
    canAccessEssWorkspace,
    canAccessCrmWorkspace,
  });

  const visibleCrmNav = filterItems(crmNav);
  const showCrmGroup =
    visibleCrmNav.length > 0 &&
    showCrmSection &&
    (isSuperAdmin || hasCrmAccess);
  const visibleSystemAdminNav = showSystemAdminSection
    ? filterItems(systemAdminNav)
    : [];
  const visibleManagerNav = showManagerSection
    ? filterItems(managerNav).filter(
        (item) => !(hideOperationalHrms && isOperationalHrmsRoute(item.href)),
      )
    : [];
  const visibleEssNav = filterItems(essNav).filter((item) => {
    if (hideOperationalHrms && isOperationalHrmsRoute(item.href)) {
      return false;
    }
    if (
      (item.href === "/expenses" || item.href === "/payslips") &&
      (isCheckingHrmsEligibility || restrictionReason === "PENDING_APPROVAL")
    ) {
      return false;
    }
    return true;
  });
  const visibleHrNav = filterItems(hrNav)
    .filter((item) => {
      if (hideOperationalHrms && isOperationalHrmsRoute(item.href)) {
        return false;
      }
      if (
        (item.href === "/expenses" || item.href === "/payslips") &&
        (isCheckingHrmsEligibility || restrictionReason === "PENDING_APPROVAL")
      ) {
        return false;
      }
      if (isHrWorkspaceActive && ESS_ONLY_HREFS.has(item.href)) {
        return false;
      }
      if (!isSuperAdmin && !isHrWorkspaceActive && HR_MANAGEMENT_ONLY_HREFS.has(item.href)) {
        return false;
      }
      return true;
    })
    .map((item) =>
      item.href === "/hr/attendance" && !canManageAttendanceAdmin
        ? { ...item, title: "Attendance Approvals" }
        : item,
    );

  const renderNavGroup = (title: string, items: NavItem[]) => {
    if (items.length === 0) return null;

    return (
      <div className="py-2">
        {!sidebarCollapsed && (
          <h3 className="px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground/80 mb-1">
            {title}
          </h3>
        )}
        <ul className="space-y-0.5">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href || pathname.startsWith(item.href + "/");

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setMobileSidebarOpen(false)}
                  title={sidebarCollapsed ? item.title : undefined}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-all group",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0 transition-transform group-hover:scale-105",
                      isActive
                        ? "text-primary-foreground"
                        : "text-muted-foreground",
                    )}
                  />
                  {!sidebarCollapsed && (
                    <span className="truncate">{item.title}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden backdrop-blur-sm"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={cn(
          "fixed top-0 bottom-0 left-0 z-40 flex flex-col bg-card border-r border-border transition-all duration-300 md:translate-x-0",
          sidebarCollapsed ? "w-16" : "w-64",
          mobileSidebarOpen
            ? "translate-x-0 w-64"
            : "-translate-x-full md:translate-x-0",
        )}
      >
        {/* Sidebar Header / Logo */}
        <div className="h-16 flex items-center justify-between px-3 border-b border-border">
          <Link href="/" className="flex items-center gap-2 overflow-hidden">
            <div className="h-9 w-9 rounded-lg bg-primary flex items-center justify-center text-primary-foreground font-bold shrink-0 shadow">
              <ShieldCheck className="h-5 w-5" />
            </div>
            {!sidebarCollapsed && (
              <div className="flex flex-col">
                <span className="font-bold text-sm tracking-tight text-foreground leading-none">
                  CRM + HRMS
                </span>
                <span className="text-[10px] text-muted-foreground font-medium mt-0.5">
                  Enterprise Suite v3.1
                </span>
              </div>
            )}
          </Link>

          {/* Mobile close button */}
          <button
            className="md:hidden p-1.5 rounded-md hover:bg-accent text-muted-foreground"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Close Sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Navigation */}
        <div className="flex-1 overflow-y-auto px-2 py-3 space-y-1">
          {/* Main Cockpit Link: Dashboard (Universal) */}
          <div className="pb-1">
            <Link
              href="/"
              onClick={() => setMobileSidebarOpen(false)}
              title={sidebarCollapsed ? "Dashboard" : undefined}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-all group",
                pathname === "/"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
              )}
            >
              <LayoutDashboard
                className={cn(
                  "h-4 w-4 shrink-0 transition-transform group-hover:scale-105",
                  pathname === "/"
                    ? "text-primary-foreground"
                    : "text-muted-foreground",
                )}
              />
              {!sidebarCollapsed && (
                <span className="truncate font-semibold">
                  {dashboardLabel}
                </span>
              )}
            </Link>
            {showPersonalEssSection && showMyProfile && (
              <Link
                href="/profile"
                onClick={() => setMobileSidebarOpen(false)}
                title={sidebarCollapsed ? "My Profile" : undefined}
                className={cn(
                  "mt-1 flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-all group",
                  pathname === "/profile" || pathname.startsWith("/profile/")
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                )}
              >
                <User
                  className={cn(
                    "h-4 w-4 shrink-0 transition-transform group-hover:scale-105",
                    pathname === "/profile" || pathname.startsWith("/profile/")
                      ? "text-primary-foreground"
                      : "text-muted-foreground",
                  )}
                />
                {!sidebarCollapsed && (
                  <span className="truncate font-semibold">My Profile</span>
                )}
              </Link>
            )}
            {showPersonalEssSection && showMySalary && (
              <Link
                href="/salary"
                onClick={() => setMobileSidebarOpen(false)}
                title={sidebarCollapsed ? "My Salary" : undefined}
                className={cn(
                  "mt-1 flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-all group",
                  pathname === "/salary" || pathname.startsWith("/salary/")
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                )}
              >
                <Wallet
                  className={cn(
                    "h-4 w-4 shrink-0 transition-transform group-hover:scale-105",
                    pathname === "/salary" || pathname.startsWith("/salary/")
                      ? "text-primary-foreground"
                      : "text-muted-foreground",
                  )}
                />
                {!sidebarCollapsed && (
                  <span className="truncate font-semibold">My Salary</span>
                )}
              </Link>
            )}
            {showPersonalEssSection && showMyOnboarding && (
                <Link
                  href="/onboarding"
                  onClick={() => setMobileSidebarOpen(false)}
                  title={sidebarCollapsed ? "My Onboarding" : undefined}
                  className={cn(
                    "mt-1 flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-all group",
                    pathname === "/onboarding" || pathname.startsWith("/onboarding/")
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-amber-700 dark:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20",
                  )}
                >
                  <UserPlus className="h-4 w-4 shrink-0" />
                  {!sidebarCollapsed && (
                    <span className="truncate font-semibold">My Onboarding</span>
                  )}
                </Link>
              )}
          </div>

          {/* CRM Engine Group (Active strictly in CRM workspace or Super Admin unified mode) */}
          {showCrmGroup && (
            <>
              <div className="border-t border-border/60 my-1.5" />
              {renderNavGroup("CRM Engine", visibleCrmNav)}
            </>
          )}

          {/* My ESS Group (Strictly personal self-service modules) */}
          {showEssSection && visibleEssNav.length > 0 && (
            <>
              <div className="border-t border-border/60 my-1.5" />
              {renderNavGroup("Self Service", visibleEssNav)}
            </>
          )}

          {/* Manager Group (Team management & approvals only) */}
          {showManagerSection && visibleManagerNav.length > 0 && (
            <>
              <div className="border-t border-border/60 my-1.5" />
              {renderNavGroup("Team Management", visibleManagerNav)}
            </>
          )}

          {/* HR Management Group (HR operations & administration only) */}
          {showHrSection && visibleHrNav.length > 0 && (
            <>
              <div className="border-t border-border/60 my-1.5" />
              {renderNavGroup(
                isHrWorkspaceActive ? "HR Management" : "HR & People",
                visibleHrNav,
              )}
            </>
          )}

          {/* System Administration Group (Restricted to authorized system administrators) */}
          {visibleSystemAdminNav.length > 0 && (
            <>
              <div className="border-t border-border/60 my-1.5" />
              {renderNavGroup("System Administration", visibleSystemAdminNav)}
            </>
          )}
        </div>

        {/* Collapse toggle (Desktop only) */}
        <div className="hidden md:flex p-2 border-t border-border justify-end">
          <button
            onClick={toggleSidebar}
            aria-label={
              sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
            }
            className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
