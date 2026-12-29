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
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useHrmsEligibility } from "@/hooks/useHrmsEligibility";
import { useWorkspace } from "@/hooks/useWorkspace";
import { evaluateHomeDashboardDispatch } from "@/lib/workspace/workspaceState";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { getErrorMessage, getErrorStatus } from "@/lib/error/apiError";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import dynamic from "next/dynamic";
import { DashboardHeader } from "@/features/dashboard/components/DashboardHeader";

const SuperAdminGovernancePanel = dynamic(() =>
  import("@/features/dashboard/components/SuperAdminGovernancePanel").then(
    (m) => m.SuperAdminGovernancePanel,
  ),
);
const AdminOperationsPanel = dynamic(() =>
  import("@/features/dashboard/components/AdminOperationsPanel").then(
    (m) => m.AdminOperationsPanel,
  ),
);
const ExecutiveKpiGrid = dynamic(() =>
  import("@/features/dashboard/components/ExecutiveKpiGrid").then(
    (m) => m.ExecutiveKpiGrid,
  ),
);
const DailyActionCockpit = dynamic(() =>
  import("@/features/dashboard/components/DailyActionCockpit").then(
    (m) => m.DailyActionCockpit,
  ),
);
const FunnelAndPipelineView = dynamic(() =>
  import("@/features/dashboard/components/FunnelAndPipelineView").then(
    (m) => m.FunnelAndPipelineView,
  ),
);
const SalesLeaderboardCard = dynamic(() =>
  import("@/features/dashboard/components/SalesLeaderboardCard").then(
    (m) => m.SalesLeaderboardCard,
  ),
);
const HrOperationsPanel = dynamic(() =>
  import("@/features/dashboard/components/HrOperationsPanel").then(
    (m) => m.HrOperationsPanel,
  ),
);
const RecruitmentSummaryCard = dynamic(() =>
  import("@/features/hr/recruitment/components/RecruitmentSummaryCard").then(
    (m) => m.RecruitmentSummaryCard,
  ),
);
const HrKpiGrid = dynamic(() =>
  import("@/features/dashboard/components/HrKpiGrid").then((m) => m.HrKpiGrid),
);
const HrWorkforceOverview = dynamic(() =>
  import("@/features/dashboard/components/HrWorkforceOverview").then(
    (m) => m.HrWorkforceOverview,
  ),
);
const EmployeeSelfServiceCockpit = dynamic(() =>
  import("@/features/dashboard/components/EmployeeSelfServiceCockpit").then(
    (m) => m.EmployeeSelfServiceCockpit,
  ),
);
const ManagerWorkspaceShell = dynamic(() =>
  import("@/features/dashboard/components/ManagerWorkspaceShell").then(
    (m) => m.ManagerWorkspaceShell,
  ),
);
const ContactsCompaniesDashboard = dynamic(() =>
  import("@/features/crm/dashboard/ContactsCompaniesDashboard").then(
    (m) => m.ContactsCompaniesDashboard,
  ),
);
const SalesDealsDashboard = dynamic(() =>
  import("@/features/crm/dashboard/SalesDealsDashboard").then(
    (m) => m.SalesDealsDashboard,
  ),
);
const ProductsAnalyticsDashboard = dynamic(() =>
  import("@/features/crm/dashboard/ProductsAnalyticsDashboard").then(
    (m) => m.ProductsAnalyticsDashboard,
  ),
);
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
    isHrAdmin,
    isManager,
    hasCrmAccess,
    hasHrmsAccess,
    isEmployee,
    roleTitle,
    hasPermission,
    hasAnyPermission,
  } = useAuth();
  const {
    isRestricted: isHrmsRestricted,
    isVerificationError: isHrmsVerificationError,
    restrictionReason,
    employmentStatus,
    onboardingStatus,
    isChecking: isCheckingHrmsEligibility,
    error: hrmsEligibilityError,
    retryEligibility,
  } = useHrmsEligibility();
  const {
    effectiveWorkspace,
    availableWorkspaces,
    canAccessHrWorkspace,
    canAccessManagerWorkspace,
    canAccessEssWorkspace,
    canAccessCrmWorkspace,
    requiresWorkspaceSelection,
    isResolvingWorkspace,
  } = useWorkspace();

  const dispatch = evaluateHomeDashboardDispatch({
    isAuthenticated,
    isSuperAdmin,
    isHrAdmin,
    isManager,
    isEmployee,
    hasHrmsAccess,
    hasCrmAccess,
    isHrmsRestricted,
    isCheckingHrmsEligibility,
    isResolvingWorkspace,
    requiresWorkspaceSelection,
    effectiveWorkspace,
    availableWorkspaces,
    canAccessHrWorkspace,
    canAccessManagerWorkspace,
    canAccessEssWorkspace,
    canAccessCrmWorkspace,
  });

  const shouldWaitOrSelectWorkspace =
    isAuthenticated && dispatch.shouldWaitForWorkspaceResolution;

  useEffect(() => {
    if (!isResolvingWorkspace && requiresWorkspaceSelection) {
      router.replace("/workspace");
    }
  }, [isResolvingWorkspace, requiresWorkspaceSelection, router]);

  const [isLoading, setIsLoading] = useState(false);
  const loadSeqRef = React.useRef(0);
  const [orgListsError, setOrgListsError] = useState<string | null>(null);
  const [governanceError, setGovernanceError] = useState<string | null>(null);
  const [kpiError, setKpiError] = useState<string | null>(null);
  const [dailySummaryError, setDailySummaryError] = useState<string | null>(null);
  const [funnelError, setFunnelError] = useState<string | null>(null);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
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
    dispatch.canFetchHrDashboardData &&
    hasPermission(PERMISSIONS.EMPLOYEES_VIEW);

  const hrDashboardQuery = useQuery({
    queryKey: hrDashboardKeys.detail(user?.id),
    queryFn: ({ signal }) => getHrDashboard({ signal }),
    enabled: canFetchHrDashboard,
    staleTime: 60_000,
    retry: (failureCount, err) => {
      const status = getErrorStatus(err);
      if (status === 401 || status === 403 || status === 404) return false;
      return failureCount < 1;
    },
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
      const reqId = ++loadSeqRef.current;

      if (!isAuthenticated || !user?.id || shouldWaitOrSelectWorkspace) {
        setIsLoading(false);
        setOrgListsError(null);
        setGovernanceError(null);
        setKpiError(null);
        setDailySummaryError(null);
        setFunnelError(null);
        setLeaderboardError(null);
        setTotalEmployeesFallback(0);
        setDepartments([]);
        setDesignations([]);
        setBranches([]);
        setUsers([]);
        setRoles([]);
        setTotalAuditLogsCount(0);
        setKpis(null);
        setDailySummary(null);
        setFunnel(null);
        setLeaderboard(null);
        setSalesLeadsCount(0);
        setSalesDealsCount(0);
        return;
      }

      setIsLoading(true);
      try {
        // 1. Core organizational master lists (Super Admin & HR dashboards only; never fetched in CRM workspace)
        if (dispatch.canFetchHrOrgLists) {
          const shouldFetchEmployeeCountFallback =
            !canFetchHrDashboard &&
            canQueryOperationalHrms &&
            hasPermission(PERMISSIONS.EMPLOYEES_VIEW);

          const [empRes, deptRes, desigRes, branchRes] =
            await Promise.allSettled([
              shouldFetchEmployeeCountFallback
                ? listEmployees({ limit: 1 })
                : Promise.resolve(null),
              hasPermission("departments.view")
                ? getDepartmentsList()
                : Promise.resolve(null),
              hasPermission("designations.view")
                ? getDesignationsList()
                : Promise.resolve(null),
              hasPermission("branches.view")
                ? getBranchesList()
                : Promise.resolve(null),
            ]);

          if (loadSeqRef.current !== reqId) return;

          const failedOrgErrors: string[] = [];
          if (empRes.status === "fulfilled") {
            if (empRes.value) {
              setTotalEmployeesFallback(empRes.value.meta.total ?? 0);
            } else {
              setTotalEmployeesFallback(0);
            }
          } else {
            failedOrgErrors.push(getErrorMessage(empRes.reason));
          }

          if (deptRes.status === "fulfilled") {
            setDepartments(deptRes.value ?? []);
          } else {
            failedOrgErrors.push(getErrorMessage(deptRes.reason));
          }

          if (desigRes.status === "fulfilled") {
            setDesignations(desigRes.value ?? []);
          } else {
            failedOrgErrors.push(getErrorMessage(desigRes.reason));
          }

          if (branchRes.status === "fulfilled") {
            setBranches(branchRes.value ?? []);
          } else {
            failedOrgErrors.push(getErrorMessage(branchRes.reason));
          }

          setOrgListsError(
            failedOrgErrors.length > 0 ? failedOrgErrors[0] : null,
          );
        } else {
          setOrgListsError(null);
          setTotalEmployeesFallback(0);
          setDepartments([]);
          setDesignations([]);
          setBranches([]);
        }

        // 2. Fetch SuperAdmin governance data strictly when SuperAdmin
        if (dispatch.showSuperAdminDashboard) {
          const [usersRes, rolesRes, auditRes] = await Promise.allSettled([
            getSystemUsers(),
            getSystemRoles(),
            getAuditLogsTotalCount(),
          ]);
          if (loadSeqRef.current !== reqId) return;
          const failedGovErrors: string[] = [];
          if (usersRes.status === "fulfilled") {
            setUsers(usersRes.value.users);
          } else {
            failedGovErrors.push(getErrorMessage(usersRes.reason));
          }
          if (rolesRes.status === "fulfilled") {
            setRoles(rolesRes.value.roles);
          } else {
            failedGovErrors.push(getErrorMessage(rolesRes.reason));
          }
          if (auditRes.status === "fulfilled") {
            setTotalAuditLogsCount(auditRes.value);
          } else {
            failedGovErrors.push(getErrorMessage(auditRes.reason));
          }
          setGovernanceError(
            failedGovErrors.length > 0 ? failedGovErrors[0] : null,
          );
        } else {
          setGovernanceError(null);
          setUsers([]);
          setRoles([]);
          setTotalAuditLogsCount(0);
        }

        // 4. Fetch CRM Analytics strictly for Super Admin or active CRM workspace
        if (
          (dispatch.showSuperAdminDashboard || dispatch.canFetchCrmDashboardData) &&
          canViewReports
        ) {
          const [kpiRes, dailyRes, funnelRes, leadRes] =
            await Promise.allSettled([
              getDashboardKpis(),
              getDailySummary(),
              getFunnelData(),
              getLeaderboard(),
            ]);
          if (loadSeqRef.current !== reqId) return;

          if (kpiRes.status === "fulfilled") {
            setKpiError(null);
            if (kpiRes.value) setKpis(kpiRes.value);
          } else {
            setKpiError(getErrorMessage(kpiRes.reason, "Unable to load CRM KPIs."));
          }

          if (dailyRes.status === "fulfilled") {
            setDailySummaryError(null);
            if (dailyRes.value) setDailySummary(dailyRes.value);
          } else {
            setDailySummaryError(
              getErrorMessage(dailyRes.reason, "Unable to load daily summary."),
            );
          }

          if (funnelRes.status === "fulfilled") {
            setFunnelError(null);
            if (funnelRes.value) setFunnel(funnelRes.value);
          } else {
            setFunnelError(
              getErrorMessage(funnelRes.reason, "Unable to load pipeline funnel."),
            );
          }

          if (leadRes.status === "fulfilled") {
            setLeaderboardError(null);
            if (leadRes.value) setLeaderboard(leadRes.value);
          } else {
            setLeaderboardError(
              getErrorMessage(leadRes.reason, "Unable to load sales leaderboard."),
            );
          }
        } else {
          setDailySummaryError(null);
          setFunnelError(null);
          setLeaderboardError(null);
          setKpis(null);
          setDailySummary(null);
          setFunnel(null);
          setLeaderboard(null);

          if (!dispatch.showSuperAdminDashboard && dispatch.canFetchCrmDashboardData) {
            const [leadsRes, dealsRes] = await Promise.allSettled([
              hasPermission("leads.view")
                ? getLeads({ limit: 1 })
                : Promise.resolve(null),
              hasPermission("deals.view")
                ? getDeals({ limit: 100 })
                : Promise.resolve(null),
            ]);
            if (loadSeqRef.current !== reqId) return;

            const fallbackErrors: string[] = [];
            if (leadsRes.status === "fulfilled") {
              if (leadsRes.value) {
                setSalesLeadsCount(
                  leadsRes.value.meta?.total ?? leadsRes.value.data?.length ?? 0,
                );
              } else {
                setSalesLeadsCount(0);
              }
            } else {
              fallbackErrors.push(getErrorMessage(leadsRes.reason));
            }

            if (dealsRes.status === "fulfilled") {
              if (dealsRes.value) {
                const openDealsList = dealsRes.value.filter(
                  (d) => d.stage !== "CLOSED_WON" && d.stage !== "CLOSED_LOST",
                );
                setSalesDealsCount(openDealsList.length);
              } else {
                setSalesDealsCount(0);
              }
            } else {
              fallbackErrors.push(getErrorMessage(dealsRes.reason));
            }

            setKpiError(fallbackErrors.length > 0 ? fallbackErrors[0] : null);
          } else {
            setKpiError(null);
            setSalesLeadsCount(0);
            setSalesDealsCount(0);
          }
        }

        if (showToast && loadSeqRef.current === reqId) {
          toast.success("Dashboard Synchronized", {
            description: "Live records refreshed from backend and MongoDB.",
          });
        }
      } catch (err) {
        if (loadSeqRef.current !== reqId) return;
        const message = getErrorMessage(err, "Unable to refresh dashboard data.");
        setOrgListsError(message);
      } finally {
        if (loadSeqRef.current === reqId) {
          setIsLoading(false);
        }
      }
    },
    [
      isAuthenticated,
      shouldWaitOrSelectWorkspace,
      user?.id,
      dispatch.showSuperAdminDashboard,
      dispatch.canFetchHrOrgLists,
      dispatch.canFetchCrmDashboardData,
      canQueryOperationalHrms,
      canFetchHrDashboard,
      canViewReports,
      hasPermission,
    ],
  );

  useEffect(() => {
    setOrgListsError(null);
    setGovernanceError(null);
    setKpiError(null);
    setDailySummaryError(null);
    setFunnelError(null);
    setLeaderboardError(null);
  }, [user?.id, effectiveWorkspace]);

  useEffect(() => {
    void loadAllData();
  }, [loadAllData]);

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
        roleTitle={dispatch.roleTitleOverride ?? roleTitle}
        isLoading={isLoading || hrDashboardQuery.isFetching}
        onRefresh={() => {
          void loadAllData(true);
          if (canFetchHrDashboard) {
            void hrDashboardQuery.refetch();
          }
        }}
      />

      {/* 2. SUPER ADMIN COCKPIT: Full Governance + HRMS + CRM Unified Access */}
      {dispatch.showSuperAdminDashboard && (
        <>
          {(governanceError || orgListsError) && (
            <Card className="p-3 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-3 text-xs">
              <span className="text-destructive">
                Some governance or organization summaries could not be loaded:{" "}
                {governanceError || orgListsError}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void loadAllData(false)}
                className="h-7 px-2.5 text-xs shrink-0"
              >
                Retry
              </Button>
            </Card>
          )}
          <SuperAdminGovernancePanel
            users={users}
            roles={roles}
            totalEmployees={totalEmployees}
            departments={departments}
            designations={designations}
            branches={branches}
            totalAuditLogs={totalAuditLogsCount}
            skipAuxFetch={dispatch.canFetchHrOrgLists}
            onRefresh={() => {
              void loadAllData(false);
              if (canFetchHrDashboard) {
                void hrDashboardQuery.refetch();
              }
            }}
          />
          <HrOperationsPanel
            totalEmployees={totalEmployees}
            employeeOverview={hrDashboard?.employeeOverview}
            totalDepartments={departments.length}
            totalDesignations={designations.length}
            totalBranches={branches.length}
          />
          <RecruitmentSummaryCard />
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
          <ExecutiveKpiGrid
            kpis={kpis}
            totalEmployees={totalEmployees}
            isLoading={isLoading}
            errorMessage={kpiError}
            onRetry={() => void loadAllData(false)}
          />
          <DailyActionCockpit
            summary={dailySummary}
            isLoading={isLoading}
            errorMessage={dailySummaryError}
            onRetry={() => void loadAllData(false)}
          />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <FunnelAndPipelineView
              funnel={funnel}
              isLoading={isLoading}
              errorMessage={funnelError}
              onRetry={() => void loadAllData(false)}
            />
            <SalesLeaderboardCard
              leaderboard={leaderboard}
              isLoading={isLoading}
              errorMessage={leaderboardError}
              onRetry={() => void loadAllData(false)}
            />
          </div>
          <SalesDealsDashboard />
          <ProductsAnalyticsDashboard />
          <ContactsCompaniesDashboard />
        </>
      )}

      {/* HRMS Lifecycle Restriction Notice (preserves CRM workspace & opens ESS onboarding for pending approval) */}
      {dispatch.showHrmsRestrictionBanner && (
        <Card className="p-4 border-amber-500/30 bg-amber-500/5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-amber-500/15 text-amber-600 shrink-0">
                <ShieldAlert className="h-4 w-4" />
              </div>
              <div className="space-y-1 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-foreground">
                    {isHrmsVerificationError
                      ? "Unable to Verify HRMS Eligibility"
                      : restrictionReason === "OFFBOARDED"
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
                  {isHrmsVerificationError
                    ? getErrorMessage(
                      hrmsEligibilityError,
                      "We could not verify your employee status right now. Operational HRMS features remain locked until verification succeeds; any permitted CRM workflows remain available.",
                    )
                    : restrictionReason === "OFFBOARDED"
                      ? "Operational HRMS modules are disabled for your separated employee record. Permitted CRM workflows remain fully available."
                      : onboardingStatus === "completed"
                        ? "Your onboarding submission is complete and awaiting HR verification. Operational HRMS modules unlock once HR approves your profile."
                        : "Complete your personal profile, bank details, and ID proof document so HR can review and activate your HRMS access."}
                </p>
              </div>
            </div>
            {isHrmsVerificationError ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void retryEligibility()}
                className="shrink-0 gap-1.5 text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Verification
              </Button>
            ) : restrictionReason === "PENDING_APPROVAL" ? (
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
                {hasAnyPermission(
                  PERMISSIONS.PAYSLIPS_VIEW_OWN,
                  PERMISSIONS.PAYROLL_HISTORY_VIEW_OWN,
                ) && (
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
      {dispatch.showHrDashboard && (
        <>
          {orgListsError && (
            <Card className="p-3 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-3 text-xs">
              <span className="text-destructive">
                Some HR directory / organization summaries could not be loaded: {orgListsError}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void loadAllData(false)}
                className="h-7 px-2.5 text-xs shrink-0"
              >
                Retry
              </Button>
            </Card>
          )}
          <HrOperationsPanel
            totalEmployees={totalEmployees}
            employeeOverview={hrDashboard?.employeeOverview}
            totalDepartments={departments.length}
            totalDesignations={designations.length}
            totalBranches={branches.length}
          />
          <RecruitmentSummaryCard />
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

      {/* 3b. MANAGER WORKSPACE SHELL: Team Scope Only */}
      {dispatch.showManagerDashboard && <ManagerWorkspaceShell />}

      {/* 4. DEDICATED CRM COMMERCIAL COCKPIT (Active CRM workspace only) */}
      {dispatch.showCrmDashboard && (
          <>
            <AdminOperationsPanel
              totalEmployees={0}
              totalLeads={totalLeads}
              openDeals={openDeals}
              hasReportsAccess={canViewReports}
              includeHrmsMetrics={false}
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
                <ExecutiveKpiGrid
                  kpis={kpis}
                  totalEmployees={0}
                  showDirectoryCard={false}
                  isLoading={isLoading}
                  errorMessage={kpiError}
                  onRetry={() => void loadAllData(false)}
                />
                <DailyActionCockpit
                  summary={dailySummary}
                  isLoading={isLoading}
                  errorMessage={dailySummaryError}
                  onRetry={() => void loadAllData(false)}
                />
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <FunnelAndPipelineView
                    funnel={funnel}
                    isLoading={isLoading}
                    errorMessage={funnelError}
                    onRetry={() => void loadAllData(false)}
                  />
                  <SalesLeaderboardCard
                    leaderboard={leaderboard}
                    isLoading={isLoading}
                    errorMessage={leaderboardError}
                    onRetry={() => void loadAllData(false)}
                  />
                </div>
              </>
            )}
            {!canViewReports && kpiError && (
              <Card className="p-3 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-3 text-xs">
                <span className="text-destructive">
                  Unable to load CRM summary metrics: {kpiError}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void loadAllData(false)}
                  className="h-7 px-2.5 text-xs shrink-0"
                >
                  Retry
                </Button>
              </Card>
            )}
            <SalesDealsDashboard />
            <ProductsAnalyticsDashboard />
            <ContactsCompaniesDashboard />
          </>
        )}

      {/* 5. EMPLOYEE SELF-SERVICE / UNASSIGNED USER COCKPIT */}
      {dispatch.showEssDashboard && <EmployeeSelfServiceCockpit />}
    </div>
  );
}
