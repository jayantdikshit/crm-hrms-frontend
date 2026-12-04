"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ShieldAlert, ArrowUpRight, Briefcase, Users, Contact, Building2, Kanban, CheckSquare, Activity, Package, FileSpreadsheet, BarChart3 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useHrmsEligibility } from "@/hooks/useHrmsEligibility";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { DashboardHeader } from "@/features/dashboard/components/DashboardHeader";
import { SuperAdminGovernancePanel } from "@/features/dashboard/components/SuperAdminGovernancePanel";
import { AdminOperationsPanel } from "@/features/dashboard/components/AdminOperationsPanel";
import { ExecutiveKpiGrid } from "@/features/dashboard/components/ExecutiveKpiGrid";
import { DailyActionCockpit } from "@/features/dashboard/components/DailyActionCockpit";
import { FunnelAndPipelineView } from "@/features/dashboard/components/FunnelAndPipelineView";
import { SalesLeaderboardCard } from "@/features/dashboard/components/SalesLeaderboardCard";
import { HrOperationsPanel } from "@/features/dashboard/components/HrOperationsPanel";
import { HrKpiGrid } from "@/features/dashboard/components/HrKpiGrid";
import { HrWorkforceOverview } from "@/features/dashboard/components/HrWorkforceOverview";
import { EmployeeSelfServiceCockpit } from "@/features/dashboard/components/EmployeeSelfServiceCockpit";
import { ContactsCompaniesDashboard } from "@/features/crm/dashboard/ContactsCompaniesDashboard";
import { SalesDealsDashboard } from "@/features/crm/dashboard/SalesDealsDashboard";
import { ProductsAnalyticsDashboard } from "@/features/crm/dashboard/ProductsAnalyticsDashboard";
import { getLeads } from "@/features/crm/leads/leadsService";
import { getDeals } from "@/features/crm/deals/dealsService";
import {
  getDashboardKpis,
  getDailySummary,
  getFunnelData,
  getLeaderboard,
  getSystemUsers,
  getSystemRoles,
  getDepartmentsList,
  getDesignationsList,
  getBranchesList,
  getAuditLogsTotalCount,
} from "@/features/dashboard/dashboardService";
import { listEmployees } from "@/features/hr/employees/employeesService";
import {
  getPendingLeaveApprovals,
  listHolidays,
} from "@/features/hr/leaves/leavesService";
import {
  listAttendanceReports,
  listRegularizations,
} from "@/features/hr/attendance/attendanceService";
import { listWeeklyOffConfigs } from "@/features/hr/schedules/schedulesService";
import { listSalaryStructures } from "@/features/hr/salary/salaryService";
import type {
  DashboardKpiData,
  DailySummaryData,
  FunnelData,
  LeaderboardData,
  UserItem,
  RoleItem,
  DepartmentItem,
  DesignationItem,
  BranchItem,
  EmployeeItem,
} from "@/features/dashboard/types";

export default function HomePage() {
  const {
    user,
    isAuthenticated,
    isSuperAdmin,
    isAdmin,
    isHR,
    isHrAdmin,
    hasCrmAccess,
    isEmployee,
    roleTitle,
    hasPermission,
    hasAnyPermission,
  } = useAuth();
  const {
    isRestricted: isHrmsRestricted,
    restrictionReason,
    employmentStatus,
    onboardingStatus,
    isChecking: isCheckingHrmsEligibility,
  } = useHrmsEligibility();

  const [isLoading, setIsLoading] = useState(false);
  const [kpis, setKpis] = useState<DashboardKpiData | null>(null);
  const [dailySummary, setDailySummary] = useState<DailySummaryData | null>(null);
  const [funnel, setFunnel] = useState<FunnelData | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardData | null>(null);
  const [users, setUsers] = useState<UserItem[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [totalEmployees, setTotalEmployees] = useState(0);
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [designations, setDesignations] = useState<DesignationItem[]>([]);
  const [branches, setBranches] = useState<BranchItem[]>([]);

  // Live HR operational counters
  const [pendingLeavesCount, setPendingLeavesCount] = useState(0);
  const [pendingRegularizationsCount, setPendingRegularizationsCount] = useState(0);
  const [todayCheckInsCount, setTodayCheckInsCount] = useState(0);
  const [upcomingHolidaysCount, setUpcomingHolidaysCount] = useState(0);
  const [salaryStructuresCount, setSalaryStructuresCount] = useState(0);
  const [activeWeeklyOffsCount, setActiveWeeklyOffsCount] = useState(0);
  const [salesLeadsCount, setSalesLeadsCount] = useState(0);
  const [salesDealsCount, setSalesDealsCount] = useState(0);
  const [totalAuditLogsCount, setTotalAuditLogsCount] = useState(0);

  const canViewReports = hasAnyPermission(
    "reports.view",
    "sales.reports.view",
    "sales.performance.view",
    "sales.targets.view"
  );

  const loadAllData = useCallback(async (showToast = false) => {
    setIsLoading(true);
    try {
      const todayStr = new Date().toISOString().split("T")[0];
      const currentYear = new Date().getFullYear();

      // 1. Core organizational & workforce queries (only when role consumes org widgets)
      let loadedEmployees: EmployeeItem[] = [];
      const canQueryOperationalHrms = !isHrmsRestricted && !isCheckingHrmsEligibility;
      if (isSuperAdmin || (isHrAdmin && canQueryOperationalHrms) || hasCrmAccess) {
        const [
          empRes,
          deptList,
          desigList,
          branchList,
        ] = await Promise.all([
          hasPermission("employees.view") && canQueryOperationalHrms
            ? listEmployees({ limit: 100 }).catch(() => ({
                data: [] as EmployeeItem[],
                meta: { total: 0, page: 1, limit: 100, totalPages: 0 },
              }))
            : Promise.resolve({
                data: [] as EmployeeItem[],
                meta: { total: 0, page: 1, limit: 100, totalPages: 0 },
              }),
          hasPermission("departments.view") ? getDepartmentsList() : Promise.resolve([]),
          hasPermission("designations.view") ? getDesignationsList() : Promise.resolve([]),
          hasPermission("branches.view") ? getBranchesList() : Promise.resolve([]),
        ]);

        loadedEmployees = empRes.data;
        setTotalEmployees(empRes.meta.total ?? empRes.data.length);
        setEmployees(empRes.data);
        setDepartments(deptList);
        setDesignations(desigList);
        setBranches(branchList);
      } else {
        setTotalEmployees(0);
        setEmployees([]);
        setDepartments([]);
        setDesignations([]);
        setBranches([]);
      }

      // 2. Fetch live HR operational telemetry for SuperAdmin & eligible HR Admins
      if ((isSuperAdmin || isHrAdmin) && canQueryOperationalHrms) {
        const canQueryEmployeeScopedApprovals =
          !hasPermission("employees.view") ||
          loadedEmployees.length >= 100 ||
          loadedEmployees.some((e) => e.userId === user?.id);

        const [leavesRes, regRes, attTodayRes, holRes, structRes, schedRes] =
          await Promise.allSettled([
            hasPermission("leave_requests.view_pending_approvals") && canQueryEmployeeScopedApprovals
              ? getPendingLeaveApprovals({ limit: 50 })
              : Promise.resolve(null),
            hasPermission("attendance.view") && canQueryEmployeeScopedApprovals
              ? listRegularizations({ status: "PENDING", limit: 50 })
              : Promise.resolve(null),
            hasPermission("attendance.view")
              ? listAttendanceReports({ startDate: todayStr, endDate: todayStr, limit: 100 })
              : Promise.resolve(null),
            hasPermission("holidays.view")
              ? listHolidays({ year: currentYear, limit: 100 })
              : Promise.resolve(null),
            hasPermission("salary.structures.view")
              ? listSalaryStructures({ isActive: true, limit: 50 })
              : Promise.resolve(null),
            hasPermission("work_schedules.view")
              ? listWeeklyOffConfigs({ isActive: true, limit: 50 })
              : Promise.resolve(null),
          ]);

        if (leavesRes.status === "fulfilled" && leavesRes.value) {
          setPendingLeavesCount(leavesRes.value.meta?.total ?? leavesRes.value.data.length);
        }
        if (regRes.status === "fulfilled" && regRes.value) {
          setPendingRegularizationsCount(regRes.value.meta?.total ?? regRes.value.data.length);
        }
        if (attTodayRes.status === "fulfilled" && attTodayRes.value) {
          setTodayCheckInsCount(attTodayRes.value.meta?.total ?? attTodayRes.value.data.length);
        }
        if (holRes.status === "fulfilled" && holRes.value) {
          setUpcomingHolidaysCount(holRes.value.meta?.total ?? holRes.value.data.length);
        }
        if (structRes.status === "fulfilled" && structRes.value) {
          setSalaryStructuresCount(structRes.value.meta?.total ?? structRes.value.data.length);
        }
        if (schedRes.status === "fulfilled" && schedRes.value) {
          setActiveWeeklyOffsCount(schedRes.value.meta?.total ?? schedRes.value.data.length);
        }
      }

      // 3. Fetch SuperAdmin governance data strictly when SuperAdmin
      if (isSuperAdmin) {
        const [usersRes, rolesRes, auditCount] = await Promise.all([
          getSystemUsers(),
          getSystemRoles(),
          getAuditLogsTotalCount(),
        ]);
        if (usersRes?.users?.length) setUsers(usersRes.users);
        if (rolesRes?.roles?.length) setRoles(rolesRes.roles);
        setTotalAuditLogsCount(auditCount);
      } else {
        setUsers([]);
        setRoles([]);
        setTotalAuditLogsCount(0);
      }

      // 4. Fetch CRM Analytics strictly when reports.view is permitted; otherwise fetch direct Lead/Deal totals for CRM roles
      if ((isSuperAdmin || (!isHR && hasCrmAccess)) && canViewReports) {
        const [kpiRes, dailyRes, funnelRes, leadRes] = await Promise.all([
          getDashboardKpis(),
          getDailySummary(),
          getFunnelData(),
          getLeaderboard(),
        ]);
        if (kpiRes) setKpis(kpiRes);
        if (dailyRes) setDailySummary(dailyRes);
        if (funnelRes) setFunnel(funnelRes);
        if (leadRes) setLeaderboard(leadRes);
      } else {
        setKpis(null);
        setDailySummary(null);
        setFunnel(null);
        setLeaderboard(null);

        if (!isHR && hasCrmAccess) {
          const [leadsRes, dealsRes] = await Promise.all([
            hasPermission("leads.view")
              ? getLeads({ limit: 1 }).catch(() => ({ data: [], meta: undefined }))
              : Promise.resolve({ data: [], meta: undefined }),
            hasPermission("deals.view")
              ? getDeals({ limit: 100 }).catch(() => [])
              : Promise.resolve([]),
          ]);
          setSalesLeadsCount(leadsRes?.meta?.total ?? leadsRes?.data?.length ?? 0);
          const openDealsList = dealsRes.filter(
            (d) => d.stage !== "CLOSED_WON" && d.stage !== "CLOSED_LOST"
          );
          setSalesDealsCount(openDealsList.length);
        } else {
          setSalesLeadsCount(0);
          setSalesDealsCount(0);
        }
      }

      if (showToast) {
        toast.success("Dashboard Synchronized", {
          description: "Live records refreshed from backend and MongoDB.",
        });
      }
    } catch {
      // Handled cleanly
    } finally {
      setIsLoading(false);
    }
  }, [
    isSuperAdmin,
    isHR,
    isHrAdmin,
    hasCrmAccess,
    isHrmsRestricted,
    isCheckingHrmsEligibility,
    canViewReports,
    hasPermission,
    user?.id,
  ]);

  useEffect(() => {
    if (isAuthenticated) {
      loadAllData();
    }
  }, [isAuthenticated, user?.id, loadAllData]);

  const totalLeads = kpis?.leadMetrics?.totalLeads ?? salesLeadsCount;
  const openDeals = kpis?.dealMetrics?.openDeals ?? salesDealsCount;

  const salesModules = [
    {
      title: "Leads Pipeline",
      desc: "Capture, qualify, and convert prospects",
      href: "/crm/leads",
      perm: "leads.view",
      icon: Users,
    },
    {
      title: "Contacts",
      desc: "Manage customer decision-makers",
      href: "/crm/contacts",
      perm: "contacts.view",
      icon: Contact,
    },
    {
      title: "Companies",
      desc: "B2B account directory & hierarchies",
      href: "/crm/companies",
      perm: "companies.view",
      icon: Building2,
    },
    {
      title: "Deals & Kanban",
      desc: "Track stage progression & deal value",
      href: "/crm/deals",
      perm: "deals.view",
      icon: Kanban,
    },
    {
      title: "Sales Tasks",
      desc: "Follow-ups and assigned deliverables",
      href: "/crm/tasks",
      perm: "tasks.view",
      icon: CheckSquare,
    },
    {
      title: "Activities",
      desc: "Calls, meetings, and client touchpoints",
      href: "/crm/activities",
      perm: "activities.view",
      icon: Activity,
    },
    {
      title: "Products & CPQ",
      desc: "Catalog pricing and product bundles",
      href: "/crm/products",
      perm: "products.view",
      icon: Package,
    },
    {
      title: "Quotations",
      desc: "Generate & send customer proposals",
      href: "/crm/quotations",
      perm: "quotations.view",
      icon: FileSpreadsheet,
    },
    {
      title: "Analytics & Reports",
      desc: "Revenue KPIs and sales forecasts",
      href: "/crm/reports",
      perm: "reports.view",
      anyPerms: ["reports.view", "sales.reports.view", "sales.performance.view", "sales.targets.view"],
      icon: BarChart3,
    },
  ].filter((m) => ("anyPerms" in m && m.anyPerms ? hasAnyPermission(...m.anyPerms) : hasPermission(m.perm)));

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-500 pb-12">
      {/* 1. Header Banner with Role Pill */}
      <DashboardHeader
        userEmail={user?.email}
        isSuperAdmin={isSuperAdmin}
        isAdmin={isAdmin}
        roleTitle={roleTitle}
        isLoading={isLoading}
        onRefresh={() => loadAllData(true)}
      />

      {/* 2. SUPER ADMIN COCKPIT: Full Governance + HRMS + CRM Unified Access */}
      {isSuperAdmin && (
        <>
          <SuperAdminGovernancePanel
            users={users}
            roles={roles}
            employees={employees}
            departments={departments}
            designations={designations}
            branches={branches}
            totalAuditLogs={totalAuditLogsCount}
            onRefresh={() => loadAllData(false)}
          />
          <HrOperationsPanel
            totalEmployees={totalEmployees}
            totalDepartments={departments.length}
            totalDesignations={designations.length}
            totalBranches={branches.length}
          />
          <HrKpiGrid
            totalEmployees={totalEmployees}
            totalDepartments={departments.length}
            todayCheckInsCount={todayCheckInsCount}
            pendingRegularizationsCount={pendingRegularizationsCount}
            pendingLeavesCount={pendingLeavesCount}
            upcomingHolidaysCount={upcomingHolidaysCount}
            salaryStructuresCount={salaryStructuresCount}
            activeWeeklyOffsCount={activeWeeklyOffsCount}
          />
          <AdminOperationsPanel
            totalEmployees={totalEmployees}
            totalLeads={totalLeads}
            openDeals={openDeals}
            totalDepartments={departments.length}
            totalBranches={branches.length}
            hasReportsAccess={canViewReports}
          />
          <ExecutiveKpiGrid kpis={kpis} totalEmployees={totalEmployees} />
          <DailyActionCockpit summary={dailySummary} />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <FunnelAndPipelineView funnel={funnel} />
            <SalesLeaderboardCard leaderboard={leaderboard} />
          </div>
          <SalesDealsDashboard />
          <ProductsAnalyticsDashboard />
          <ContactsCompaniesDashboard />
        </>
      )}

      {/* HRMS Lifecycle Restriction Notice (preserves CRM workspace & opens ESS onboarding for pending approval) */}
      {isHrmsRestricted && (
        <Card className="p-4 border-amber-500/30 bg-amber-500/5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-amber-500/15 text-amber-600 shrink-0">
                <ShieldAlert className="h-4 w-4" />
              </div>
              <div className="space-y-1 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-foreground">
                    {restrictionReason === "OFFBOARDED"
                      ? "HRMS Access Restricted — Offboarded Employee"
                      : "Employee Onboarding & HR Approval Pending"}
                  </span>
                  {employmentStatus && (
                    <Badge variant={restrictionReason === "OFFBOARDED" ? "destructive" : "warning"}>
                      {employmentStatus.replace("_", " ")}
                    </Badge>
                  )}
                  {onboardingStatus && restrictionReason === "PENDING_APPROVAL" && (
                    <Badge variant="outline" className="capitalize">
                      Onboarding: {onboardingStatus.replace("_", " ")}
                    </Badge>
                  )}
                </div>
                <p className="text-muted-foreground">
                  {restrictionReason === "OFFBOARDED"
                    ? "Operational HRMS modules are disabled for your separated employee record. Permitted CRM workflows remain fully available."
                    : onboardingStatus === "completed"
                      ? "Your onboarding submission is complete and awaiting HR verification. Operational HRMS modules unlock once HR approves your profile."
                      : "Complete your personal profile, bank details, and ID proof document so HR can review and activate your HRMS access."}
                </p>
              </div>
            </div>
            {restrictionReason === "PENDING_APPROVAL" && (
              <Button asChild size="sm" className="shrink-0 gap-1.5 text-xs">
                <Link href="/onboarding">
                  {onboardingStatus === "completed"
                    ? "View Onboarding Status"
                    : "Complete My Onboarding"}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            )}
          </div>
        </Card>
      )}

      {/* 3. DEDICATED HR COCKPIT: Strictly HR & Workforce Scope */}
      {!isSuperAdmin && isHrAdmin && !isHrmsRestricted && !isCheckingHrmsEligibility && (
        <>
          <HrOperationsPanel
            totalEmployees={totalEmployees}
            totalDepartments={departments.length}
            totalDesignations={designations.length}
            totalBranches={branches.length}
          />
          <HrKpiGrid
            totalEmployees={totalEmployees}
            totalDepartments={departments.length}
            todayCheckInsCount={todayCheckInsCount}
            pendingRegularizationsCount={pendingRegularizationsCount}
            pendingLeavesCount={pendingLeavesCount}
            upcomingHolidaysCount={upcomingHolidaysCount}
            salaryStructuresCount={salaryStructuresCount}
            activeWeeklyOffsCount={activeWeeklyOffsCount}
          />
          <HrWorkforceOverview
            employees={employees}
            departments={departments}
          />
        </>
      )}

      {/* 4. DEDICATED CRM COMMERCIAL COCKPIT (Analytics gated by reports.view) */}
      {!isSuperAdmin && !isHR && hasCrmAccess && (
        <>
          <AdminOperationsPanel
            totalEmployees={totalEmployees}
            totalLeads={totalLeads}
            openDeals={openDeals}
            totalDepartments={departments.length}
            totalBranches={branches.length}
            hasReportsAccess={canViewReports}
          />

          <Card className="border-border shadow-xs">
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-primary" />
                CRM Commercial Modules
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {salesModules.map((mod) => {
                  const Icon = mod.icon;
                  return (
                    <Link
                      key={mod.href}
                      href={mod.href}
                      className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-border/70 bg-card/60 hover:border-primary/40 hover:bg-primary/5 transition-all group"
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="p-2 rounded-lg bg-primary/10 text-primary shrink-0">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-foreground">
                            {mod.title}
                          </div>
                          <div className="text-[11px] text-muted-foreground mt-0.5">
                            {mod.desc}
                          </div>
                        </div>
                      </div>
                      <ArrowUpRight className="h-4 w-4 text-muted-foreground group-hover:text-primary shrink-0" />
                    </Link>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {canViewReports && (
            <>
              <ExecutiveKpiGrid kpis={kpis} totalEmployees={totalEmployees} />
              <DailyActionCockpit summary={dailySummary} />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <FunnelAndPipelineView funnel={funnel} />
                <SalesLeaderboardCard leaderboard={leaderboard} />
              </div>
            </>
          )}
          <SalesDealsDashboard />
          <ProductsAnalyticsDashboard />
          <ContactsCompaniesDashboard />
        </>
      )}

      {/* 5. EMPLOYEE SELF-SERVICE / UNASSIGNED USER COCKPIT */}
      {!isSuperAdmin &&
        !isHrmsRestricted &&
        !isCheckingHrmsEligibility &&
        (isEmployee || (!isHrAdmin && !hasCrmAccess)) && (
          <EmployeeSelfServiceCockpit />
        )}
    </div>
  );
}
