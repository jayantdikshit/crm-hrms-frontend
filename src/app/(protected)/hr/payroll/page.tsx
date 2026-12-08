"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  BarChart3,
  Calculator,
  CalendarDays,
  DollarSign,
  Layers,
  Settings2,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmployeeSalaryAssignmentsTab } from "@/features/hr/salary/components/EmployeeSalaryAssignmentsTab";
import { SalaryStructuresTab } from "@/features/hr/salary/components/SalaryStructuresTab";
import { SalaryComponentsTab } from "@/features/hr/salary/components/SalaryComponentsTab";
import { PayrollPeriodsTab } from "@/features/hr/payroll/components/PayrollPeriodsTab";
import { PayrollReportsTab } from "@/features/hr/payroll/components/PayrollReportsTab";
import { PayrollSettingsTab } from "@/features/hr/payroll/components/PayrollSettingsTab";

type SalaryTabKey =
  | "assignments"
  | "structures"
  | "components"
  | "periods"
  | "reports"
  | "settings";

export default function SalaryManagementPage() {
  return (
    <React.Suspense
      fallback={
        <div className="p-8 text-center text-xs text-muted-foreground">
          Loading salary management...
        </div>
      }
    >
      <SalaryManagementContent />
    </React.Suspense>
  );
}

function SalaryManagementContent() {
  const { hasPermission, hasAnyPermission, isLoading: isAuthLoading } =
    useAuth();
  const searchParams = useSearchParams();

  const canViewComp =
    !isAuthLoading && hasPermission(PERMISSIONS.SALARY_COMPONENTS_VIEW);
  const canCreateComp =
    !isAuthLoading && hasPermission(PERMISSIONS.SALARY_COMPONENTS_CREATE);
  const canEditComp =
    !isAuthLoading && hasPermission(PERMISSIONS.SALARY_COMPONENTS_EDIT);
  const canDeleteComp =
    !isAuthLoading && hasPermission(PERMISSIONS.SALARY_COMPONENTS_DELETE);

  const canViewStruct =
    !isAuthLoading && hasPermission(PERMISSIONS.SALARY_STRUCTURES_VIEW);
  const canCreateStruct =
    !isAuthLoading && hasPermission(PERMISSIONS.SALARY_STRUCTURES_CREATE);
  const canEditStruct =
    !isAuthLoading && hasPermission(PERMISSIONS.SALARY_STRUCTURES_EDIT);

  const canViewEmpSal =
    !isAuthLoading && hasPermission(PERMISSIONS.EMPLOYEE_SALARIES_VIEW);
  const canAssignEmpSal =
    !isAuthLoading && hasPermission(PERMISSIONS.EMPLOYEE_SALARIES_ASSIGN);

  const canViewPeriods =
    !isAuthLoading && hasPermission(PERMISSIONS.PAYROLL_VIEW);
  const canCreatePeriod =
    !isAuthLoading && hasPermission(PERMISSIONS.PAYROLL_CREATE);
  const canEditPeriod =
    !isAuthLoading && hasPermission(PERMISSIONS.PAYROLL_EDIT);
  const canApprovePeriod =
    !isAuthLoading && hasPermission(PERMISSIONS.PAYROLL_APPROVE);
  const canViewCalculations =
    !isAuthLoading && hasPermission(PERMISSIONS.PAYROLL_CALCULATIONS_VIEW);
  const canCreateCalculations =
    !isAuthLoading && hasPermission(PERMISSIONS.PAYROLL_CALCULATIONS_CREATE);
  const canViewPayslips =
    !isAuthLoading && hasPermission(PERMISSIONS.PAYSLIPS_VIEW);
  const canCreatePayslips =
    !isAuthLoading && hasPermission(PERMISSIONS.PAYSLIPS_CREATE);
  const canExportPayslips =
    !isAuthLoading && hasPermission(PERMISSIONS.PAYSLIPS_EXPORT);
  const canViewSettings =
    !isAuthLoading && hasPermission(PERMISSIONS.PAYROLL_SETTINGS_VIEW);
  const canEditSettings =
    !isAuthLoading && hasPermission(PERMISSIONS.PAYROLL_SETTINGS_EDIT);
  const canViewReports =
    !isAuthLoading && hasPermission(PERMISSIONS.PAYROLL_REPORTS_VIEW);
  const canExportReports =
    !isAuthLoading && hasPermission(PERMISSIONS.PAYROLL_REPORTS_EXPORT);
  const canViewHistory =
    !isAuthLoading && hasPermission(PERMISSIONS.PAYROLL_HISTORY_VIEW);

  const canShowPeriodsTab =
    canViewPeriods ||
    canCreatePeriod ||
    canEditPeriod ||
    canApprovePeriod ||
    canViewCalculations ||
    canCreateCalculations ||
    canViewPayslips ||
    canCreatePayslips ||
    canExportPayslips;
  const canShowReportsTab =
    canViewReports || canExportReports || canViewHistory;
  const canShowSettingsTab = canViewSettings || canEditSettings;

  const canViewEmployees =
    !isAuthLoading && hasPermission(PERMISSIONS.EMPLOYEES_VIEW);
  const canLookupPayrollEmployees =
    !isAuthLoading &&
    hasAnyPermission(
      PERMISSIONS.EMPLOYEES_VIEW,
      PERMISSIONS.EMPLOYEE_SALARIES_VIEW,
      PERMISSIONS.EMPLOYEE_SALARIES_ASSIGN,
    );

  const canShowAssignmentsTab = canViewEmpSal || canAssignEmpSal;

  const initialQueryEmployeeId = React.useMemo(() => {
    if (!canShowAssignmentsTab) return "";
    const raw = searchParams.get("employeeId")?.trim() || "";
    return /^[0-9a-fA-F]{24}$/.test(raw) ? raw : "";
  }, [searchParams, canShowAssignmentsTab]);

  const requestedTab = searchParams.get("tab") as SalaryTabKey | null;

  const defaultTab = React.useMemo<SalaryTabKey>(() => {
    if (requestedTab === "periods" && canShowPeriodsTab) return "periods";
    if (requestedTab === "reports" && canShowReportsTab) return "reports";
    if (requestedTab === "settings" && canShowSettingsTab) return "settings";
    if (requestedTab === "components" && canViewComp) return "components";
    if (requestedTab === "structures" && canViewStruct) return "structures";
    if (requestedTab === "assignments" && canShowAssignmentsTab) {
      return "assignments";
    }
    if (canShowAssignmentsTab) return "assignments";
    if (canViewStruct) return "structures";
    if (canViewComp) return "components";
    if (canShowPeriodsTab) return "periods";
    if (canShowReportsTab) return "reports";
    return "settings";
  }, [
    requestedTab,
    canShowAssignmentsTab,
    canViewStruct,
    canViewComp,
    canShowPeriodsTab,
    canShowReportsTab,
    canShowSettingsTab,
  ]);

  const [tab, setTab] = React.useState<SalaryTabKey>(defaultTab);
  const syncedInitialAuthTabRef = React.useRef(false);

  React.useEffect(() => {
    if (!isAuthLoading && !syncedInitialAuthTabRef.current) {
      syncedInitialAuthTabRef.current = true;
      setTab(defaultTab);
      return;
    }
    if (tab === "assignments" && !canShowAssignmentsTab) {
      setTab(defaultTab);
    } else if (tab === "structures" && !canViewStruct) {
      setTab(defaultTab);
    } else if (tab === "components" && !canViewComp) {
      setTab(defaultTab);
    } else if (tab === "periods" && !canShowPeriodsTab) {
      setTab(defaultTab);
    } else if (tab === "reports" && !canShowReportsTab) {
      setTab(defaultTab);
    } else if (tab === "settings" && !canShowSettingsTab) {
      setTab(defaultTab);
    }
  }, [
    isAuthLoading,
    tab,
    canShowAssignmentsTab,
    canViewStruct,
    canViewComp,
    canShowPeriodsTab,
    canShowReportsTab,
    canShowSettingsTab,
    defaultTab,
  ]);

  const hasAnySalarySection =
    canShowAssignmentsTab ||
    canViewStruct ||
    canViewComp ||
    canShowPeriodsTab ||
    canShowReportsTab ||
    canShowSettingsTab;

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <DollarSign className="h-6 w-6 text-emerald-600" />
            Salary &amp; Payroll Management
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Configure salary components, build and preview CTC/Gross structures, assign employee salaries, and run payroll periods.
          </p>
        </div>
      </div>

      {!isAuthLoading && !hasAnySalarySection ? (
        <Card className="p-8 border-border text-center text-xs text-muted-foreground">
          You do not have permissions to view Salary Components, Salary Structures, Employee Salary Assignments, or Payroll Periods.
        </Card>
      ) : (
        <>
          <div
            role="tablist"
            aria-label="Salary Management sections"
            className="flex flex-wrap gap-2 border-b border-border pb-2"
          >
            {canShowAssignmentsTab && (
              <Button
                type="button"
                role="tab"
                aria-selected={tab === "assignments"}
                size="sm"
                variant={tab === "assignments" ? "default" : "outline"}
                onClick={() => setTab("assignments")}
                className="text-xs gap-1.5"
              >
                <UserCheck className="h-3.5 w-3.5" />
                Employee Salary Assignments
              </Button>
            )}
            {canViewStruct && (
              <Button
                type="button"
                role="tab"
                aria-selected={tab === "structures"}
                size="sm"
                variant={tab === "structures" ? "default" : "outline"}
                onClick={() => setTab("structures")}
                className="text-xs gap-1.5"
              >
                <Calculator className="h-3.5 w-3.5" />
                Salary Structures
              </Button>
            )}
            {canViewComp && (
              <Button
                type="button"
                role="tab"
                aria-selected={tab === "components"}
                size="sm"
                variant={tab === "components" ? "default" : "outline"}
                onClick={() => setTab("components")}
                className="text-xs gap-1.5"
              >
                <Layers className="h-3.5 w-3.5" />
                Salary Components
              </Button>
            )}
            {canShowPeriodsTab && (
              <Button
                type="button"
                role="tab"
                aria-selected={tab === "periods"}
                size="sm"
                variant={tab === "periods" ? "default" : "outline"}
                onClick={() => setTab("periods")}
                className="text-xs gap-1.5"
              >
                <CalendarDays className="h-3.5 w-3.5" />
                Payroll Periods
              </Button>
            )}
            {canShowReportsTab && (
              <Button
                type="button"
                role="tab"
                aria-selected={tab === "reports"}
                size="sm"
                variant={tab === "reports" ? "default" : "outline"}
                onClick={() => setTab("reports")}
                className="text-xs gap-1.5"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Payroll Reports
              </Button>
            )}
            {canShowSettingsTab && (
              <Button
                type="button"
                role="tab"
                aria-selected={tab === "settings"}
                size="sm"
                variant={tab === "settings" ? "default" : "outline"}
                onClick={() => setTab("settings")}
                className="text-xs gap-1.5"
              >
                <Settings2 className="h-3.5 w-3.5" />
                Payroll Settings
              </Button>
            )}
          </div>

          {tab === "assignments" && canShowAssignmentsTab && (
            <EmployeeSalaryAssignmentsTab
              initialEmployeeId={initialQueryEmployeeId}
              canViewSalary={canViewEmpSal}
              canAssignSalary={canAssignEmpSal}
              canViewEmployees={canViewEmployees}
              canLookupPayrollEmployees={canLookupPayrollEmployees}
              canViewPayrollPeriods={canViewPeriods}
              canViewPayrollHistory={canViewHistory}
              canExportPayslips={canExportPayslips}
            />
          )}

          {tab === "structures" && canViewStruct && (
            <SalaryStructuresTab
              canView={canViewStruct}
              canCreate={canCreateStruct}
              canEdit={canEditStruct}
            />
          )}

          {tab === "components" && canViewComp && (
            <SalaryComponentsTab
              canCreate={canCreateComp}
              canEdit={canEditComp}
              canDelete={canDeleteComp}
            />
          )}

          {tab === "periods" && canShowPeriodsTab && (
            <PayrollPeriodsTab
              canViewPeriods={canViewPeriods}
              canCreatePeriod={canCreatePeriod}
              canEditPeriod={canEditPeriod}
              canApprovePeriod={canApprovePeriod}
              canViewCalculations={canViewCalculations}
              canCreateCalculations={canCreateCalculations}
              canViewPayslips={canViewPayslips}
              canCreatePayslips={canCreatePayslips}
              canExportPayslips={canExportPayslips}
            />
          )}

          {tab === "reports" && canShowReportsTab && (
            <PayrollReportsTab
              canViewReports={canViewReports}
              canExportReports={canExportReports}
              canViewHistory={canViewHistory}
              canViewPeriods={canViewPeriods}
              canExportPayslips={canExportPayslips}
            />
          )}

          {tab === "settings" && canShowSettingsTab && (
            <PayrollSettingsTab
              canViewSettings={canViewSettings}
              canEditSettings={canEditSettings}
            />
          )}
        </>
      )}
    </div>
  );
}
