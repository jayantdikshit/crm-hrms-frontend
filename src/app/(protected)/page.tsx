"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  ShieldAlert,
  ArrowUpRight,
  Briefcase,
  Users,
  Contact,
  Building2,
  Kanban,
  CheckSquare,
  Activity,
  Package,
  FileSpreadsheet,
  Receipt,
  BarChart3,
  Loader2,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useHrmsEligibility } from "@/hooks/useHrmsEligibility";
import { useWorkspace } from "@/hooks/useWorkspace";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { getErrorMessage } from "@/lib/error/apiError";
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
  getHrDashboard,
  hrDashboardKeys,
} from "@/features/dashboard/dashboardService";
import { listEmployees } from "@/features/hr/employees/employeesService";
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
} from "@/features/dashboard/types";

export default function HomePage() {
  const router = useRouter();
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
  const {
    effectiveWorkspace,
    requiresWorkspaceSelection,
    isResolvingWorkspace,
  } = useWorkspace();

  const shouldWaitOrSelectWorkspace =
    isAuthenticated &&
    !isSuperAdmin &&
    (requiresWorkspaceSelection ||
      (isHrAdmin && isEmployee && isResolvingWorkspace));

  useEffect(() => {
    if (!isResolvingWorkspace && requiresWorkspaceSelection) {
      router.replace("/workspace");
    }
  }, [isResolvingWorkspace, requiresWorkspaceSelection, router]);

  const [isLoading, setIsLoading] = useState(false);
  const [kpis, setKpis] = useState<DashboardKpiData | null>(null);
  const [dailySummary, setDailySummary] = useState<DailySummaryData | null>(
    null,
  );
  const [funnel, setFunnel] = useState<FunnelData | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardData | null>(null);
  const [users, setUsers] = useState<UserItem[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [totalEmployeesFallback, setTotalEmployeesFallback] = useState(0);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [designations, setDesignations] = useState<DesignationItem[]>([]);
  const [branches, setBranches] = useState<BranchItem[]>([]);

  const [salesLeadsCount, setSalesLeadsCount] = useState(0);
  const [salesDealsCount, setSalesDealsCount] = useState(0);
  const [totalAuditLogsCount, setTotalAuditLogsCount] = useState(0);

  const canQueryOperationalHrms =
    !isHrmsRestricted && !isCheckingHrmsEligibility;
  const canFetchHrDashboard =
    isAuthenticated &&
    !shouldWaitOrSelectWorkspace &&
    canQueryOperationalHrms &&
    (isSuperAdmin || (isHrAdmin && effectiveWorkspace === "hr")) &&
    hasPermission(PERMISSIONS.EMPLOYEES_VIEW);

  const hrDashboardQuery = useQuery({
    queryKey: hrDashboardKeys.detail(user?.id),
    queryFn: ({ signal }) => getHrDashboard({ signal }),
    enabled: canFetchHrDashboard,
    staleTime: 60_000,
    retry: 1,
  });

  const hrDashboard = hrDashboardQuery.data;
  const totalEmployees =
    hrDashboard?.employeeOverview.totalEmployees ?? totalEmployeesFallback;

  const canViewReports = hasAnyPermission(
    "reports.view",
    "sales.reports.view",
    "sales.performance.view",
    "sales.targets.view",
  );

  const loadAllData = useCallback(
    async (showToast = false) => {
      setIsLoading(true);
      try {
        // 1. Core organizational master lists (+ lightweight employee count fallback only when HR dashboard query is disabled)
        if (
          isSuperAdmin ||
          (isHrAdmin && canQueryOperationalHrms && effectiveWorkspace === "hr") ||
          hasCrmAccess
        ) {
          const shouldFetchEmployeeCountFallback =
            !canFetchHrDashboard &&
            canQueryOperationalHrms &&
            hasPermission(PERMISSIONS.EMPLOYEES_VIEW);

          const [empRes, deptList, desigList, branchList] = await Promise.all([
            shouldFetchEmployeeCountFallback
              ? listEmployees({ limit: 1 }).catch(() => ({
                  meta: { total: 0 },
                }))
              : Promise.resolve({ meta: { total: 0 } }),
            hasPermission("departments.view")
              ? getDepartmentsList()
              : Promise.resolve([]),
            hasPermission("designations.view")
              ? getDesignationsList()
              : Promise.resolve([]),
            hasPermission("branches.view")
              ? getBranchesList()
              : Promise.resolve([]),
          ]);

          setTotalEmployeesFallback(empRes.meta.total ?? 0);
          setDepartments(deptList);
          setDesignations(desigList);
          setBranches(branchList);
        } else {
          setTotalEmployeesFallback(0);
          setDepartments([]);
          setDesignations([]);
          setBranches([]);
        }

        // 2. Fetch SuperAdmin governance data strictly when SuperAdmin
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

        // 4. Fetch CRM Analytics when SuperAdmin or CRM-capable user outside active HR workspace (or HR-restricted dual-role CRM users)
        const allowCrmAnalyticsFetch =
          isSuperAdmin ||
          (hasCrmAccess &&
            !isHR &&
            (!isHrAdmin || effectiveWorkspace !== "hr" || isHrmsRestricted));
        if (allowCrmAnalyticsFetch && canViewReports) {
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

          if (!isHR && !isHrAdmin && hasCrmAccess) {
            const [leadsRes, dealsRes] = await Promise.all([
              hasPermission("leads.view")
                ? getLeads({ limit: 1 }).catch(() => ({
                    data: [],
                    meta: undefined,
                  }))
                : Promise.resolve({ data: [], meta: undefined }),
              hasPermission("deals.view")
                ? getDeals({ limit: 100 }).catch(() => [])
                : Promise.resolve([]),
            ]);
            setSalesLeadsCount(
              leadsRes?.meta?.total ?? leadsRes?.data?.length ?? 0,
            );
            const openDealsList = dealsRes.filter(
              (d) => d.stage !== "CLOSED_WON" && d.stage !== "CLOSED_LOST",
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
    },
    [
      isSuperAdmin,
      isHR,
      isHrAdmin,
      isHrmsRestricted,
      effectiveWorkspace,
      hasCrmAccess,
      canQueryOperationalHrms,
      canFetchHrDashboard,
      canViewReports,
      hasPermission,
    ],
  );

  useEffect(() => {
    if (isAuthenticated && !shouldWaitOrSelectWorkspace) {
      loadAllData();
    }
  }, [isAuthenticated, shouldWaitOrSelectWorkspace, user?.id, loadAllData]);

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
      title: "Sales Orders",
      desc: "Fulfillment tracking & confirmed orders",
      href: "/crm/sales-orders",
      perm: "sales_orders.view",
      icon: Receipt,
    },
    {
      title: "Analytics & Reports",
      desc: "Revenue KPIs and sales forecasts",
      href: "/crm/reports",
      perm: "reports.view",
      anyPerms: [
        "reports.view",
        "sales.reports.view",
        "sales.performance.view",
        "sales.targets.view",
      ],
      icon: BarChart3,
    },
  ].filter((m) =>
    "anyPerms" in m && m.anyPerms
      ? hasAnyPermission(...m.anyPerms)
      : hasPermission(m.perm),
  );

  if (shouldWaitOrSelectWorkspace) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
          <p className="text-sm font-medium">Opening workspace selector…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-in fade-in-50 duration-500 pb-10">
      {/* 1. Header Banner with Role Pill */}
      <DashboardHeader
        userEmail={user?.email}
        isSuperAdmin={isSuperAdmin}
        isAdmin={isAdmin}
        roleTitle={
          !isSuperAdmin && isHrAdmin && effectiveWorkspace === "ess"
            ? "Employee Self-Service"
            : roleTitle
        }
        isLoading={isLoading || hrDashboardQuery.isFetching}
        onRefresh={() => {
          void loadAllData(true);
          if (canFetchHrDashboard) {
            void hrDashboardQuery.refetch();
          }
        }}
      />

      {/* 2. SUPER ADMIN COCKPIT: Full Governance + HRMS + CRM Unified Access */}
      {isSuperAdmin && (
        <>
          <SuperAdminGovernancePanel
            users={users}
            roles={roles}
            totalEmployees={totalEmployees}
            departments={departments}
            designations={designations}
            branches={branches}
            totalAuditLogs={totalAuditLogsCount}
            onRefresh={() => {
              void loadAllData(false);
              if (canFetchHrDashboard) {
                void hrDashboardQuery.refetch();
              }
            }}
          />
          <HrOperationsPanel
            totalEmployees={totalEmployees}
            totalDepartments={departments.length}
            totalDesignations={designations.length}
            totalBranches={branches.length}
          />
          <HrKpiGrid
            hrDashboard={hrDashboard}
            totalEmployees={totalEmployees}
            totalDepartments={departments.length}
            isLoading={canFetchHrDashboard && hrDashboardQuery.isLoading}
            isError={canFetchHrDashboard && hrDashboardQuery.isError}
            errorMessage={
              hrDashboardQuery.error
                ? getErrorMessage(hrDashboardQuery.error)
                : null
            }
            onRetry={() => void hrDashboardQuery.refetch()}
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
                    <Badge
                      variant={
                        restrictionReason === "OFFBOARDED"
                          ? "destructive"
                          : "warning"
                      }
                    >
                      {employmentStatus.replace("_", " ")}
                    </Badge>
                  )}
                  {onboardingStatus &&
                    restrictionReason === "PENDING_APPROVAL" && (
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
            {restrictionReason === "PENDING_APPROVAL" ? (
              <Button asChild size="sm" className="shrink-0 gap-1.5 text-xs">
                <Link href="/onboarding">
                  {onboardingStatus === "completed"
                    ? "View Onboarding Status"
                    : "Complete My Onboarding"}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            ) : (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button asChild size="sm" variant="outline" className="text-xs">
                  <Link href="/profile">My Profile</Link>
                </Button>
                <Button asChild size="sm" variant="outline" className="text-xs">
                  <Link href="/salary">My Salary</Link>
                </Button>
                {hasPermission(PERMISSIONS.EXPENSES_VIEW_OWN) && (
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="text-xs"
                  >
                    <Link href="/expenses">My Expenses</Link>
                  </Button>
                )}
                {hasPermission(PERMISSIONS.PAYSLIPS_VIEW_OWN) && (
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="text-xs"
                  >
                    <Link href="/payslips">My Payslips</Link>
                  </Button>
                )}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* 3. DEDICATED HR COCKPIT: Strictly HR & Workforce Scope */}
      {!isSuperAdmin &&
        isHrAdmin &&
        !isHrmsRestricted &&
        !isCheckingHrmsEligibility &&
        effectiveWorkspace === "hr" && (
          <>
            <HrOperationsPanel
              totalEmployees={totalEmployees}
              employeeOverview={hrDashboard?.employeeOverview}
              totalDepartments={departments.length}
              totalDesignations={designations.length}
              totalBranches={branches.length}
            />
            <HrKpiGrid
              hrDashboard={hrDashboard}
              totalEmployees={totalEmployees}
              totalDepartments={departments.length}
              isLoading={canFetchHrDashboard && hrDashboardQuery.isLoading}
              isError={canFetchHrDashboard && hrDashboardQuery.isError}
              errorMessage={
                hrDashboardQuery.error
                  ? getErrorMessage(hrDashboardQuery.error)
                  : null
              }
              onRetry={() => void hrDashboardQuery.refetch()}
            />
            <HrWorkforceOverview
              totalEmployees={totalEmployees}
              departments={departments}
              branches={branches}
            />
          </>
        )}

      {/* 4. DEDICATED CRM COMMERCIAL COCKPIT (Shown when not in active HR Management workspace, or when HRMS-restricted) */}
      {!isSuperAdmin &&
        hasCrmAccess &&
        !isHR &&
        (!isHrAdmin || effectiveWorkspace !== "hr" || isHrmsRestricted) && (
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
        (!isHrAdmin || effectiveWorkspace === "ess") &&
        (isEmployee || (!isHrAdmin && !hasCrmAccess)) && (
          <EmployeeSelfServiceCockpit />
        )}
    </div>
  );
}
