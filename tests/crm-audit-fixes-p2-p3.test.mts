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

const {
  PERMISSIONS,
  DEAL_APPROVAL_LIMITS,
  resolveDealApprovalAmountLimit,
  canApproveDealRecord,
} = await import("../src/lib/permissions/permissions.ts");
const {
  evaluateCapabilities,
  evaluateHomeDashboardDispatch,
  resolveEmployeeLookupScope,
} = await import("../src/lib/workspace/workspaceState.ts");
const { getRoutePermissionRule, evaluateRoutePermissionRule } = await import(
  "../src/lib/permissions/routePermissions.ts"
);
const { getCurrencyPrecision, formatCurrencyAmount } = await import(
  "../src/features/crm/utils/formatters.ts"
);

test("Scenarios 1 & 2: Business Head with CRM + employees.view + employees.transfer has zero HR access while HR/mixed users keep HR & SalesHierarchy stays CRM-scoped", () => {
  const bhCaps = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    roleKeys: ["business-head"],
    permissions: [
      PERMISSIONS.DEALS_VIEW,
      PERMISSIONS.LEADS_VIEW,
      PERMISSIONS.EMPLOYEES_VIEW,
      PERMISSIONS.EMPLOYEES_TRANSFER,
    ],
  });

  assert.equal(bhCaps.hasHrAdminPermissions, false);
  assert.equal(bhCaps.hasHrCapability, false);
  assert.equal(bhCaps.hasCrmCapability, true);

  const bhDispatch = evaluateHomeDashboardDispatch({
    isAuthenticated: true,
    isSuperAdmin: false,
    isHrAdmin: bhCaps.hasHrAdminPermissions,
    isManager: false,
    isEmployee: false,
    hasHrmsAccess: false,
    hasCrmAccess: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    isResolvingWorkspace: false,
    requiresWorkspaceSelection: false,
    effectiveWorkspace: "crm",
    availableWorkspaces: ["crm"],
    canAccessHrWorkspace: false,
    canAccessManagerWorkspace: false,
    canAccessEssWorkspace: false,
    canAccessCrmWorkspace: true,
  });

  assert.equal(bhDispatch.canFetchHrDashboardData, false);
  assert.equal(bhDispatch.canFetchHrOrgLists, false);
  assert.equal(bhDispatch.canFetchCrmDashboardData, true);

  for (const hrRoute of ["/hr/employees", "/hr/onboarding", "/hr/documents"]) {
    const rule = getRoutePermissionRule(hrRoute);
    assert.ok(rule?.requireHrAdmin, `${hrRoute} must require HR Admin`);
    assert.equal(
      evaluateRoutePermissionRule({
        rule,
        isSuperAdmin: false,
        hasHrmsAccess: false,
        canAccessHrWorkspace: false,
        hasHrAdminAccess: false,
        permissions: [
          PERMISSIONS.EMPLOYEES_VIEW,
          PERMISSIONS.EMPLOYEES_TRANSFER,
        ],
      }).allowed,
      false,
    );
    assert.equal(
      evaluateRoutePermissionRule({
        rule,
        isSuperAdmin: false,
        hasHrmsAccess: true,
        canAccessHrWorkspace: true,
        hasHrAdminAccess: true,
        permissions: [PERMISSIONS.EMPLOYEES_VIEW, PERMISSIONS.EMPLOYEES_CREATE],
      }).allowed,
      true,
    );
  }

  // Controls: pure HR, HR Manager, and mixed HR+Sales retain HR capability
  const pureHr = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    roleKeys: ["hr"],
    permissions: [PERMISSIONS.EMPLOYEES_VIEW, PERMISSIONS.EMPLOYEES_CREATE],
  });
  const hrManager = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: false,
    roleKeys: ["hr-manager"],
    permissions: [PERMISSIONS.EMPLOYEES_VIEW],
  });
  const mixedHrSales = evaluateCapabilities({
    isAuthenticated: true,
    isSuperAdmin: false,
    hasHrmsAccess: true,
    hasCrmAccess: true,
    roleKeys: ["sales-head"],
    permissions: [
      PERMISSIONS.DEALS_VIEW,
      PERMISSIONS.EMPLOYEES_VIEW,
      PERMISSIONS.EMPLOYEES_EDIT,
    ],
  });
  assert.equal(pureHr.hasHrCapability, true);
  assert.equal(hrManager.hasHrCapability, true);
  assert.equal(mixedHrSales.hasHrCapability, true);

  assert.equal(
    resolveEmployeeLookupScope({
      purpose: "sales_hierarchy",
      hasPermission: () => true,
      hasAnyPermission: () => true,
    }),
    "team",
  );

  const salesDashSrc = readSrc(
    "src/features/crm/dashboard/SalesDealsDashboard.tsx",
  );
  assert.match(salesDashSrc, /crmHierarchyOnly/);
  const transferModalSrc = readSrc(
    "src/features/hr/employees/components/TransferEmployeeModal.tsx",
  );
  assert.match(
    transferModalSrc,
    /purpose=\{crmHierarchyOnly \? "sales_hierarchy" : "directory"\}/,
  );
  assert.match(transferModalSrc, /canResolveById=\{!crmHierarchyOnly\}/);
});

test("Scenarios 5 & 12 (UI): Quotations page enforces approval send blocking, self-approval parity, Cancel, Terms, Activities & SalesOrder metadata", () => {
  const quoteTypes = readSrc("src/features/crm/quotations/types.ts");
  assert.doesNotMatch(quoteTypes, /"DECLINED"/);
  assert.match(quoteTypes, /billingAddress\?: string/);
  assert.match(quoteTypes, /shippingAddress\?: string/);
  assert.match(quoteTypes, /customerName\?: string \| null/);
  assert.match(quoteTypes, /customerEmail\?: string \| null/);

  const quotePage = readSrc("src/app/(protected)/crm/quotations/page.tsx");
  assert.doesNotMatch(quotePage, /"DECLINED"/);
  assert.match(
    quotePage,
    /const canReviewCurrentTier =\s*canApprove &&\s*q\.approvalStatus === "PENDING_APPROVAL" &&\s*!isOwnQuote &&/,
  );
  assert.match(quotePage, /!isSendBlockedByApproval/);
  assert.match(quotePage, /getQuotationActivities/);
  assert.match(quotePage, /setCancelTargetQuote/);
  assert.match(quotePage, /termsAndConditions/);
  assert.match(quotePage, /min=\{0\.001\}/);
  assert.doesNotMatch(quotePage, /value="AUD"/);
  assert.doesNotMatch(quotePage, /value="CAD"/);

  const portalPage = readSrc("src/app/portal/quotes/[token]/page.tsx");
  assert.match(portalPage, /customerName\.trim\(\)/);
  assert.match(portalPage, /customerEmail\.trim\(\)/);
  assert.match(portalPage, /CGST/);
  assert.match(portalPage, /SGST/);
  assert.match(portalPage, /IGST/);

  const salesOrdersPage = readSrc("src/app/(protected)/crm/sales-orders/page.tsx");
  assert.match(salesOrdersPage, /search:\s*debouncedSearch/);
  assert.doesNotMatch(salesOrdersPage, /search:\s*searchInput/);
  assert.match(
    salesOrdersPage,
    /ordersRes\?\.meta\?\.totalItems \?\? ordersRes\?\.meta\?\.total \?\? orders\.length/,
  );
  assert.match(salesOrdersPage, /detailOrder\.expectedDeliveryDate/);
  assert.match(salesOrdersPage, /detailOrder\.billingAddress/);
  assert.match(salesOrdersPage, /detailOrder\.shippingAddress/);
});

test("Scenario 6: Activities & Tasks workspaces enforce exact permissions without hardcoded role fallbacks", () => {
  const activitiesSrc = readSrc(
    "src/features/crm/activities/components/ActivitiesWorkspaceClient.tsx",
  );
  assert.match(
    activitiesSrc,
    /const canExport = actPerms\.canExport \|\| isSuperAdmin;/,
  );
  assert.doesNotMatch(activitiesSrc, /isSalesHead|isSalesManager/);

  const tasksSrc = readSrc(
    "src/features/crm/tasks/components/TasksWorkspaceClient.tsx",
  );
  assert.match(
    tasksSrc,
    /const canExport = taskPerms\.canExport \|\| isSuperAdmin;/,
  );
  assert.match(
    tasksSrc,
    /const canManageRules = taskPerms\.canManage \|\| isSuperAdmin;/,
  );
  assert.match(
    tasksSrc,
    /scope:\s*canManageRules \? "ORGANIZATION" : "PERSONAL"/,
  );
  assert.doesNotMatch(tasksSrc, /isSalesHead|isSalesManager/);
});

test("Scenario 7: Deal approval helper & Deals UI enforce ownership, approvalStatus, and role limits", () => {
  assert.equal(
    resolveDealApprovalAmountLimit(["sales-manager"]),
    DEAL_APPROVAL_LIMITS.TIER_1_MANAGER_MAX,
  );
  assert.equal(
    resolveDealApprovalAmountLimit(["sales-head"]),
    DEAL_APPROVAL_LIMITS.TIER_2_HEAD_FINANCE_MAX,
  );
  assert.equal(
    resolveDealApprovalAmountLimit(["finance"]),
    DEAL_APPROVAL_LIMITS.TIER_2_HEAD_FINANCE_MAX,
  );
  assert.equal(
    resolveDealApprovalAmountLimit(["business-head"]),
    Number.POSITIVE_INFINITY,
  );

  // Sales Manager boundary & self-approval
  assert.equal(
    canApproveDealRecord({
      canApprove: true,
      isSuperAdmin: false,
      userId: "mgr-1",
      dealOwnerId: "exec-1",
      dealAmount: 500_000,
      approvalStatus: "PENDING_APPROVAL",
      roleKeys: ["sales-manager"],
    }),
    true,
  );
  assert.equal(
    canApproveDealRecord({
      canApprove: true,
      isSuperAdmin: false,
      userId: "mgr-1",
      dealOwnerId: "exec-1",
      dealAmount: 500_001,
      approvalStatus: "PENDING_APPROVAL",
      roleKeys: ["sales-manager"],
    }),
    false,
  );
  assert.equal(
    canApproveDealRecord({
      canApprove: true,
      isSuperAdmin: false,
      userId: "mgr-1",
      dealOwnerId: "mgr-1",
      dealAmount: 100_000,
      approvalStatus: "PENDING_APPROVAL",
      roleKeys: ["sales-manager"],
    }),
    false,
  );

  // Sales Head boundary & Business Head unlimited
  assert.equal(
    canApproveDealRecord({
      canApprove: true,
      isSuperAdmin: false,
      userId: "head-1",
      dealOwnerId: "exec-1",
      dealAmount: 2_500_000,
      approvalStatus: "PENDING_APPROVAL",
      roleKeys: ["sales-head"],
    }),
    true,
  );
  assert.equal(
    canApproveDealRecord({
      canApprove: true,
      isSuperAdmin: false,
      userId: "head-1",
      dealOwnerId: "exec-1",
      dealAmount: 2_500_001,
      approvalStatus: "PENDING_APPROVAL",
      roleKeys: ["sales-head"],
    }),
    false,
  );
  assert.equal(
    canApproveDealRecord({
      canApprove: true,
      isSuperAdmin: false,
      userId: "bh-1",
      dealOwnerId: "exec-1",
      dealAmount: 25_000_000,
      approvalStatus: "PENDING_APPROVAL",
      roleKeys: ["business-head"],
    }),
    true,
  );

  // Super Admin own deal allowed only when PENDING_APPROVAL; non-pending always blocked
  assert.equal(
    canApproveDealRecord({
      canApprove: false,
      isSuperAdmin: true,
      userId: "sa-1",
      dealOwnerId: "sa-1",
      dealAmount: 99_000_000,
      approvalStatus: "PENDING_APPROVAL",
      roleKeys: ["super-admin"],
    }),
    true,
  );
  for (const terminal of ["APPROVED", "REJECTED", "NOT_REQUIRED"]) {
    assert.equal(
      canApproveDealRecord({
        canApprove: true,
        isSuperAdmin: true,
        userId: "sa-1",
        dealOwnerId: "exec-1",
        dealAmount: 1000,
        approvalStatus: terminal,
        roleKeys: ["super-admin"],
      }),
      false,
    );
  }

  assert.match(
    readSrc("src/app/(protected)/crm/deals/page.tsx"),
    /canApproveDealRecord\(/,
  );
  assert.match(
    readSrc("src/app/(protected)/crm/deals/[id]/page.tsx"),
    /canApproveDealRecord\(/,
  );
});

test("Scenarios 8, 9 & 10: Nested Activity controls, Leads Transfer UI & Audit Log tab gating", () => {
  const timelineSrc = readSrc(
    "src/features/crm/components/EntityTimelinePanels.tsx",
  );
  assert.match(
    timelineSrc,
    /const canRemove =\s*Boolean\(canDeleteActivity\) &&\s*\(Boolean\(isAdminUser\) \|\| isAuthor \|\| Boolean\(allowScopedDelete\)\)/,
  );

  const dealDetailSrc = readSrc("src/app/(protected)/crm/deals/[id]/page.tsx");
  assert.match(
    dealDetailSrc,
    /canDeleteActivity=\{isAdmin \|\| isSuperAdmin \|\| dealPerms\.canEdit\}/,
  );

  assert.equal(PERMISSIONS.LEADS_TRANSFER, "leads.transfer");
  const leadsListSrc = readSrc("src/app/(protected)/crm/leads/page.tsx");
  assert.match(leadsListSrc, /hasPermission\("leads\.transfer"\)/);
  assert.match(leadsListSrc, /transferLeadOwner/);
  assert.match(leadsListSrc, /mode="transfer"/);

  const prodModalSrc = readSrc(
    "src/features/crm/products/components/ProductDetailModal.tsx",
  );
  assert.match(prodModalSrc, /canViewAuditHistory/);
  assert.match(prodModalSrc, /tab === "audit" && canViewAuditHistory/);
});

test("Scenario 12 (Precision & CPQ): JPY/KWD formatting, supported currencies, CPQ defaults & Discount escalation UI", () => {
  assert.equal(getCurrencyPrecision("JPY"), 0);
  assert.equal(getCurrencyPrecision("KWD"), 3);
  assert.equal(getCurrencyPrecision("BHD"), 3);
  assert.equal(getCurrencyPrecision("OMR"), 3);
  assert.equal(getCurrencyPrecision("INR"), 2);

  assert.match(formatCurrencyAmount(12.345, "KWD"), /12\.345/);
  assert.match(formatCurrencyAmount(50000, "JPY"), /50,000/);
  assert.doesNotMatch(formatCurrencyAmount(50000, "JPY"), /\.00$/);

  const prodFormSrc = readSrc(
    "src/features/crm/products/components/ProductFormModal.tsx",
  );
  assert.doesNotMatch(prodFormSrc, /"AUD"/);
  assert.doesNotMatch(prodFormSrc, /"CAD"/);

  const cpqSrc = readSrc(
    "src/features/crm/products/components/CpqCalculatorPanel.tsx",
  );
  assert.match(cpqSrc, /useState\("DL"\)/);
  assert.match(cpqSrc, /min=\{0\.001\}/);

  const discountPanelSrc = readSrc(
    "src/features/crm/products/components/DiscountApprovalsPanel.tsx",
  );
  assert.match(discountPanelSrc, /req\.status === "ESCALATED"/);
  assert.match(discountPanelSrc, /listDiscountEscalationTargets/);
  assert.match(discountPanelSrc, /escalateToUserId/);
  assert.match(discountPanelSrc, /min=\{0\.001\}/);
});
