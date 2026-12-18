"use client";

import { useMemo } from "react";
import { useAuth } from "./useAuth";
import {
  PERMISSIONS,
  resolveDealApprovalAmountLimit,
} from "@/lib/permissions/permissions";
import {
  resolveCrmCacheScopeKey,
  resolveProductPricingScopeKey,
} from "@/lib/workspace/workspaceState";

export type CrmDashboardPersona =
  | "SUPER_ADMIN"
  | "BUSINESS_HEAD"
  | "SALES_HEAD"
  | "SALES_MANAGER"
  | "SALES_EXECUTIVE"
  | "HR"
  | "OTHER";

export function usePermissions() {
  const {
    user,
    permissions,
    access,
    hasCrmAccess,
    hasHrmsAccess,
    hasHrCapability,
    hasManagerCapability,
    hasEssCapability,
    hasCrmCapability,
    hasCrmPermissions,
    defaultRoute,
    isAuthenticated,
    isLoading,
    isSuperAdmin,
    isAdmin,
    isHR,
    isHrAdmin,
    isManager,
    isSales,
    isEmployee,
    roleTitle,
    hasPermission,
    hasAllPermissions,
    hasAnyPermission,
  } = useAuth();

  return useMemo(() => {
    const roleKeys = (user?.roles ?? [])
      .map((role) => role?.key?.toLowerCase?.() ?? "")
      .filter(Boolean);

    const isBusinessHead =
      roleKeys.includes("business-head") || roleKeys.includes("business_head");
    const isSalesHead =
      roleKeys.includes("sales-head") || roleKeys.includes("sales_head");
    const isSalesManager =
      roleKeys.includes("sales-manager") || roleKeys.includes("sales_manager");
    const isSalesExecutive =
      roleKeys.includes("sales-executive") ||
      roleKeys.includes("sales_executive");
    const isFinanceRole = roleKeys.includes("finance");

    const quotationApprovalTierCeiling =
      isSuperAdmin || isAdmin || isBusinessHead
        ? 3
        : isSalesHead || isFinanceRole
          ? 2
          : isSalesManager
            ? 1
            : 0;

    const dealApprovalAmountLimit = resolveDealApprovalAmountLimit(roleKeys);

    let persona: CrmDashboardPersona = "OTHER";
    if (isSuperAdmin || isAdmin) {
      persona = "SUPER_ADMIN";
    } else if (isBusinessHead) {
      persona = "BUSINESS_HEAD";
    } else if (isSalesHead) {
      persona = "SALES_HEAD";
    } else if (isSalesManager) {
      persona = "SALES_MANAGER";
    } else if (isSalesExecutive || isSales) {
      persona = "SALES_EXECUTIVE";
    } else if (isHR) {
      persona = "HR";
    }

    const canAccessContactsCompaniesAnalytics =
      hasCrmCapability &&
      (isSuperAdmin ||
        isAdmin ||
        hasAnyPermission(
          PERMISSIONS.CONTACTS_VIEW,
          PERMISSIONS.COMPANIES_VIEW,
          PERMISSIONS.SALES_REPORTS_VIEW,
          PERMISSIONS.CRM_REPORTS_VIEW,
          PERMISSIONS.REPORTS_VIEW,
        ));

    const canAccessSalesDealsAnalytics =
      hasCrmCapability &&
      (isSuperAdmin ||
        isAdmin ||
        hasAnyPermission(
          PERMISSIONS.DEALS_VIEW,
          PERMISSIONS.SALES_REPORTS_VIEW,
          PERMISSIONS.SALES_PERFORMANCE_VIEW,
          PERMISSIONS.CRM_REPORTS_VIEW,
          PERMISSIONS.REPORTS_VIEW,
        ));

    const canAccessProductsAnalytics =
      hasCrmCapability &&
      (isSuperAdmin || hasPermission(PERMISSIONS.PRODUCTS_ANALYTICS_VIEW));

    const crmScopeKey = resolveCrmCacheScopeKey({
      isAuthenticated,
      isSuperAdmin,
      isAdmin,
      roleKeys,
      permissions,
    });
    const productPricingScopeKey = resolveProductPricingScopeKey({
      isSuperAdmin,
      hasPermission,
    });

    return {
      user,
      permissions,
      access,
      crmScopeKey,
      productPricingScopeKey,
      hasCrmAccess,
      hasHrmsAccess,
      hasHrCapability,
      hasManagerCapability,
      hasEssCapability,
      hasCrmCapability,
      hasCrmPermissions,
      defaultRoute,
      isAuthenticated,
      isLoading,
      isSuperAdmin,
      isAdmin,
      isHR,
      isHrAdmin,
      isManager,
      isSales,
      isEmployee,
      isBusinessHead,
      isSalesHead,
      isSalesManager,
      isSalesExecutive,
      persona,
      roleTitle,
      hasPermission,
      hasAllPermissions,
      hasAnyPermission,
      canAccessContactsCompaniesAnalytics,
      canAccessSalesDealsAnalytics,
      canAccessProductsAnalytics,
      contacts: {
        canView: hasPermission(PERMISSIONS.CONTACTS_VIEW),
        canCreate: hasPermission(PERMISSIONS.CONTACTS_CREATE),
        canEdit: hasPermission(PERMISSIONS.CONTACTS_EDIT),
        canDelete: hasPermission(PERMISSIONS.CONTACTS_DELETE),
        canAssign: hasPermission(PERMISSIONS.CONTACTS_ASSIGN),
        canExport: hasPermission(PERMISSIONS.CONTACTS_EXPORT),
      },
      companies: {
        canView: hasPermission(PERMISSIONS.COMPANIES_VIEW),
        canCreate: hasPermission(PERMISSIONS.COMPANIES_CREATE),
        canEdit: hasPermission(PERMISSIONS.COMPANIES_EDIT),
        canDelete: hasPermission(PERMISSIONS.COMPANIES_DELETE),
        canAssign: hasPermission(PERMISSIONS.COMPANIES_ASSIGN),
        canExport: hasPermission(PERMISSIONS.COMPANIES_EXPORT),
      },
      deals: {
        canView: hasPermission(PERMISSIONS.DEALS_VIEW),
        canCreate: hasPermission(PERMISSIONS.DEALS_CREATE),
        canEdit: hasPermission(PERMISSIONS.DEALS_EDIT),
        canDelete: hasPermission(PERMISSIONS.DEALS_DELETE),
        canAssign: hasPermission(PERMISSIONS.DEALS_ASSIGN),
        canApprove: hasPermission(PERMISSIONS.DEALS_APPROVE),
        canExport: hasPermission(PERMISSIONS.DEALS_EXPORT),
        approvalAmountLimit: dealApprovalAmountLimit,
      },
      dealApprovalAmountLimit,
      leads: {
        canView: hasPermission(PERMISSIONS.LEADS_VIEW),
        canCreate: hasPermission(PERMISSIONS.LEADS_CREATE),
        canEdit: hasPermission(PERMISSIONS.LEADS_EDIT),
        canAssign: hasPermission(PERMISSIONS.LEADS_ASSIGN),
        canTransfer: hasPermission(PERMISSIONS.LEADS_TRANSFER),
      },
      quotations: {
        canView: hasPermission(PERMISSIONS.QUOTATIONS_VIEW),
        canCreate: hasPermission(PERMISSIONS.QUOTATIONS_CREATE),
        canEdit: hasPermission(PERMISSIONS.QUOTATIONS_EDIT),
        canDelete: hasPermission(PERMISSIONS.QUOTATIONS_DELETE),
        canApprove: hasPermission(PERMISSIONS.QUOTATIONS_APPROVE),
        canExport: hasPermission(PERMISSIONS.QUOTATIONS_EXPORT),
        approvalTierCeiling: quotationApprovalTierCeiling,
      },
      quotationApprovalTierCeiling,
      salesOrders: {
        canView: hasPermission(PERMISSIONS.SALES_ORDERS_VIEW),
        canEdit: hasPermission(PERMISSIONS.SALES_ORDERS_EDIT),
        canExport: hasPermission(PERMISSIONS.SALES_ORDERS_EXPORT),
      },
      employees: {
        canView: hasPermission(PERMISSIONS.EMPLOYEES_VIEW),
        canCreate: hasPermission(PERMISSIONS.EMPLOYEES_CREATE),
        canEdit: hasPermission(PERMISSIONS.EMPLOYEES_EDIT),
        canDelete: hasPermission(PERMISSIONS.EMPLOYEES_DELETE),
        canAssign: hasPermission(PERMISSIONS.EMPLOYEES_ASSIGN),
        canTransfer: hasPermission(PERMISSIONS.EMPLOYEES_TRANSFER),
        canExport: hasPermission(PERMISSIONS.EMPLOYEES_EXPORT),
      },
      products: {
        canView: hasPermission(PERMISSIONS.PRODUCTS_VIEW),
        canCreate: hasPermission(PERMISSIONS.PRODUCTS_CREATE),
        canEdit: hasPermission(PERMISSIONS.PRODUCTS_EDIT),
        canDelete: hasPermission(PERMISSIONS.PRODUCTS_DELETE),
        canExport: hasPermission(PERMISSIONS.PRODUCTS_EXPORT),
        canViewCost: hasPermission(PERMISSIONS.PRODUCTS_COST_VIEW),
        canViewMargin: hasPermission(PERMISSIONS.PRODUCTS_MARGIN_VIEW),
        canViewFloorPrice: hasPermission(PERMISSIONS.PRODUCTS_FLOOR_PRICE_VIEW),
        canManagePricing: hasPermission(PERMISSIONS.PRODUCTS_PRICING_MANAGE),
        canApproveDiscount: hasPermission(PERMISSIONS.PRODUCTS_DISCOUNT_APPROVE),
        canOverridePrice: hasPermission(PERMISSIONS.PRODUCTS_PRICE_OVERRIDE),
        canViewAnalytics: hasPermission(PERMISSIONS.PRODUCTS_ANALYTICS_VIEW),
      },
      activities: {
        canView: hasPermission(PERMISSIONS.ACTIVITIES_VIEW),
        canCreate: hasPermission(PERMISSIONS.ACTIVITIES_CREATE),
        canEdit: hasPermission(PERMISSIONS.ACTIVITIES_EDIT),
        canDelete: hasPermission(PERMISSIONS.ACTIVITIES_DELETE),
        canExport: hasPermission(PERMISSIONS.ACTIVITIES_EXPORT),
      },
      tasks: {
        canView: hasPermission(PERMISSIONS.TASKS_VIEW),
        canCreate: hasPermission(PERMISSIONS.TASKS_CREATE),
        canEdit: hasPermission(PERMISSIONS.TASKS_EDIT),
        canDelete: hasPermission(PERMISSIONS.TASKS_DELETE),
        canAssign: hasPermission(PERMISSIONS.TASKS_ASSIGN),
        canExport: hasPermission(PERMISSIONS.TASKS_EXPORT),
        canManage: hasPermission(PERMISSIONS.TASKS_MANAGE),
      },
      salesTargets: {
        canView: hasPermission(PERMISSIONS.SALES_TARGETS_VIEW),
        canManage: hasPermission(PERMISSIONS.SALES_TARGETS_MANAGE),
      },
      reports: {
        canView: hasAnyPermission(
          PERMISSIONS.CRM_REPORTS_VIEW,
          PERMISSIONS.REPORTS_VIEW,
          PERMISSIONS.SALES_REPORTS_VIEW,
          PERMISSIONS.SALES_PERFORMANCE_VIEW,
        ),
        canExport: hasPermission(PERMISSIONS.CRM_REPORTS_EXPORT),
      },
      canViewAuditHistory: hasPermission(PERMISSIONS.AUDIT_LOGS_VIEW),
      auditLogs: {
        canView: hasPermission(PERMISSIONS.AUDIT_LOGS_VIEW),
        canExport: hasPermission(PERMISSIONS.AUDIT_LOGS_EXPORT),
      },
      canViewLeads: hasPermission(PERMISSIONS.LEADS_VIEW),
      canViewDeals: hasPermission(PERMISSIONS.DEALS_VIEW),
      canViewQuotations: hasPermission(PERMISSIONS.QUOTATIONS_VIEW),
      canViewSalesOrders: hasPermission(PERMISSIONS.SALES_ORDERS_VIEW),
    };
  }, [
    user,
    permissions,
    access,
    hasCrmAccess,
    hasHrmsAccess,
    hasHrCapability,
    hasManagerCapability,
    hasEssCapability,
    hasCrmCapability,
    hasCrmPermissions,
    defaultRoute,
    isAuthenticated,
    isLoading,
    isSuperAdmin,
    isAdmin,
    isHR,
    isHrAdmin,
    isManager,
    isSales,
    isEmployee,
    roleTitle,
    hasPermission,
    hasAllPermissions,
    hasAnyPermission,
  ]);
}
