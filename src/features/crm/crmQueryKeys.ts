/**
 * Shared user- and CRM-scope-aware TanStack Query key helpers.
 * Preserves root key prefixes so existing `invalidateQueries({ queryKey: ["deals"] })`
 * and similar prefix invalidations stay intact while isolating caches per user and data scope.
 */
export const crmKeys = {
  notifications: (userId?: string | null) =>
    ["crm-activity-notifications", userId ?? null] as const,
  notificationPreferences: (userId?: string | null) =>
    ["crm-notification-preferences", userId ?? null] as const,
  deals: (
    userId: string | null | undefined,
    scope: string,
    queryParams: unknown,
  ) => ["deals", userId ?? null, scope, queryParams] as const,
  dealsForecast: (userId: string | null | undefined, scope: string) =>
    ["deals-forecast", userId ?? null, scope] as const,
  dealsOwners: (userId: string | null | undefined, scope: string) =>
    ["deals-assignable-owners", userId ?? null, scope] as const,
  dealsCompanies: (userId: string | null | undefined, scope: string) =>
    ["deals-companies-options", userId ?? null, scope] as const,
  dealsContacts: (userId: string | null | undefined, scope: string) =>
    ["deals-contacts-options", userId ?? null, scope] as const,
  dealsProducts: (userId: string | null | undefined, productScope: string) =>
    ["deals-products-options", userId ?? null, productScope] as const,
  leads: (
    userId: string | null | undefined,
    scope: string,
    statusFilter: string,
    priorityFilter: string,
    sourceFilter: string = "ALL",
  ) => ["leads", userId ?? null, scope, statusFilter, priorityFilter, sourceFilter] as const,
  leadTimeline: (
    userId: string | null | undefined,
    scope: string,
    leadId: string,
  ) => ["lead-timeline", userId ?? null, scope, leadId] as const,
  leadOwners: (userId: string | null | undefined, scope: string) =>
    ["lead-assignable-owners", userId ?? null, scope] as const,
  leadsConvertCompanies: (userId: string | null | undefined, scope: string) =>
    ["leads-convert-companies", userId ?? null, scope] as const,
  quotations: (userId: string | null | undefined, scope: string) =>
    ["quotations", userId ?? null, scope] as const,
  quotationsProducts: (userId: string | null | undefined, productScope: string) =>
    ["quotations-active-products", userId ?? null, productScope] as const,
  quotationsContacts: (userId: string | null | undefined, scope: string) =>
    ["quotations-contacts", userId ?? null, scope] as const,
  quotationsDeals: (userId: string | null | undefined, scope: string) =>
    ["quotations-deals", userId ?? null, scope] as const,
  report: (
    key:
      | "reports-sales-dashboard"
      | "reports-forecast"
      | "reports-funnel"
      | "reports-leaderboard"
      | "reports-tasks-productivity",
    userId: string | null | undefined,
    scope: string,
  ) => [key, userId ?? null, scope] as const,
  activitiesList: (
    userId: string | null | undefined,
    scope: string,
    listParams: unknown,
  ) => ["crm-activities-list", userId ?? null, scope, listParams] as const,
  activitiesSummary: (userId: string | null | undefined, scope: string) =>
    ["crm-activities-summary", userId ?? null, scope] as const,
  activitiesFollowUps: (userId: string | null | undefined, scope: string) =>
    ["crm-activities-follow-ups", userId ?? null, scope] as const,
  activitiesCalendar: (
    userId: string | null | undefined,
    scope: string,
    startIso: string,
  ) => ["crm-activities-calendar", userId ?? null, scope, startIso] as const,
  unifiedTimeline: (
    userId: string | null | undefined,
    scope: string,
    entityType: string,
    entityId: string,
  ) => ["crm-unified-timeline", userId ?? null, scope, entityType, entityId] as const,
  tasksList: (
    userId: string | null | undefined,
    scope: string,
    queue: string,
    listParams: unknown,
  ) => ["crm-tasks-list", userId ?? null, scope, queue, listParams] as const,
  tasksSummary: (userId: string | null | undefined, scope: string) =>
    ["crm-tasks-summary", userId ?? null, scope] as const,
  tasksAssignableUsers: (userId: string | null | undefined, scope: string) =>
    ["crm-tasks-assignable-users", userId ?? null, scope] as const,
  taskTemplates: (userId: string | null | undefined, scope: string) =>
    ["crm-task-templates", userId ?? null, scope] as const,
  tasksCalendar: (
    userId: string | null | undefined,
    scope: string,
    startIso: string,
    priorityFilter: string,
    statusFilter: string,
    taskTypeFilter: string,
  ) =>
    [
      "crm-tasks-calendar",
      userId ?? null,
      scope,
      startIso,
      priorityFilter,
      statusFilter,
      taskTypeFilter,
    ] as const,
  tasksProductivity: (userId: string | null | undefined, scope: string) =>
    ["crm-tasks-productivity", userId ?? null, scope] as const,
  workflowRules: (userId: string | null | undefined, scope: string) =>
    ["crm-workflow-rules", userId ?? null, scope] as const,
  productsPaginated: (
    userId: string | null | undefined,
    productScope: string,
    queryParams: unknown,
  ) => ["products-paginated", userId ?? null, productScope, queryParams] as const,
  productsActiveCatalog: (
    userId: string | null | undefined,
    productScope: string,
  ) => ["products-active-catalog", userId ?? null, productScope] as const,
  productsSummary: (userId: string | null | undefined, productScope: string) =>
    ["products-summary", userId ?? null, productScope] as const,
  productCategoriesFlat: (userId: string | null | undefined) =>
    ["product-categories-flat", userId ?? null] as const,
  productCategoriesTree: (userId: string | null | undefined) =>
    ["product-categories-tree", userId ?? null] as const,
  discountApprovals: (
    userId: string | null | undefined,
    scope: string,
    statusFilter: string,
  ) => ["discount-approvals", userId ?? null, scope, statusFilter] as const,
  productPriceHistory: (
    userId: string | null | undefined,
    productScope: string,
    productId: string,
  ) => ["product-price-history", userId ?? null, productScope, productId] as const,
  productUsage: (
    userId: string | null | undefined,
    scope: string,
    productId: string,
  ) => ["product-usage", userId ?? null, scope, productId] as const,
  productAudit: (
    userId: string | null | undefined,
    scope: string,
    productId: string,
  ) => ["product-audit", userId ?? null, scope, productId] as const,
};
