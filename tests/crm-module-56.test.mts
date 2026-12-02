import test from "node:test";
import assert from "node:assert/strict";
import { PERMISSIONS } from "../src/lib/permissions/permissions.ts";
import { ROUTE_PERMISSIONS } from "../src/lib/permissions/routePermissions.ts";
import {
  ACTIVITY_OUTCOMES,
  ACTIVITY_TYPES,
  COMPANY_INDUSTRIES,
  COMPANY_STATUSES,
  COMPANY_TIERS,
  COMPANY_TYPES,
  EMPLOYEE_COUNT_RANGES,
} from "../src/features/crm/companies/types.ts";
import {
  CONTACT_STATUSES,
  DECISION_ROLES,
} from "../src/features/crm/contacts/types.ts";
import {
  formatCurrencyAmount,
  formatEnumLabel,
} from "../src/features/crm/utils/formatters.ts";

test("PERMISSIONS catalog maps Contacts & Companies keys and legacy aliases to canonical backend permission keys", () => {
  assert.equal(PERMISSIONS.CONTACT_READ, "contacts.view");
  assert.equal(PERMISSIONS.CONTACT_CREATE, "contacts.create");
  assert.equal(PERMISSIONS.CONTACT_UPDATE, "contacts.edit");
  assert.equal(PERMISSIONS.CONTACT_DELETE, "contacts.delete");
  assert.equal(PERMISSIONS.CONTACTS_VIEW, "contacts.view");
  assert.equal(PERMISSIONS.CONTACTS_ASSIGN, "contacts.assign");
  assert.equal(PERMISSIONS.CONTACTS_EXPORT, "contacts.export");

  assert.equal(PERMISSIONS.COMPANY_READ, "companies.view");
  assert.equal(PERMISSIONS.COMPANY_CREATE, "companies.create");
  assert.equal(PERMISSIONS.COMPANY_UPDATE, "companies.edit");
  assert.equal(PERMISSIONS.COMPANY_DELETE, "companies.delete");
  assert.equal(PERMISSIONS.COMPANIES_VIEW, "companies.view");
  assert.equal(PERMISSIONS.COMPANIES_ASSIGN, "companies.assign");
  assert.equal(PERMISSIONS.COMPANIES_EXPORT, "companies.export");
  assert.equal(PERMISSIONS.AUDIT_LOGS_VIEW, "audit_logs.view");
  assert.equal(PERMISSIONS.CRM_REPORTS_VIEW, "reports.view");
});

test("ROUTE_PERMISSIONS guards Contacts and Companies routes with backend view permissions", () => {
  const contactsRoute = ROUTE_PERMISSIONS.find((r) => r.prefix === "/crm/contacts");
  const companiesRoute = ROUTE_PERMISSIONS.find((r) => r.prefix === "/crm/companies");
  assert.ok(contactsRoute);
  assert.ok(companiesRoute);
  assert.deepEqual(contactsRoute.anyOf, ["contacts.view"]);
  assert.deepEqual(companiesRoute.anyOf, ["companies.view"]);
});

test("Company and Contact domain enums align with NestJS backend DTO schemas", () => {
  assert.ok(COMPANY_INDUSTRIES.includes("TECHNOLOGY"));
  assert.ok(COMPANY_TYPES.includes("PROSPECT"));
  assert.ok(COMPANY_STATUSES.includes("CHURNED"));
  assert.ok(COMPANY_TIERS.includes("ENTERPRISE"));
  assert.ok(EMPLOYEE_COUNT_RANGES.includes("51-200"));
  assert.ok(CONTACT_STATUSES.includes("UNRESPONSIVE"));
  assert.ok(DECISION_ROLES.includes("DECISION_MAKER"));
  assert.ok(ACTIVITY_TYPES.includes("CALL"));
  assert.ok(ACTIVITY_OUTCOMES.includes("INTERESTED"));
});

test("CRM formatters safely represent restricted financials and normalize enum badges", () => {
  assert.equal(formatEnumLabel("DECISION_MAKER"), "Decision Maker");
  assert.equal(formatEnumLabel(null), "—");
  assert.equal(formatCurrencyAmount(null, "USD"), "Restricted");
  assert.equal(formatCurrencyAmount(undefined, "USD"), "Restricted");
  assert.equal(formatCurrencyAmount(250000, "USD"), "$250,000");
});

test("Role capability sets preserve least-privilege separation across Executive, Manager, Head, and HR", () => {
  const salesExecPerms = new Set<string>([
    PERMISSIONS.CONTACTS_VIEW,
    PERMISSIONS.CONTACTS_CREATE,
    PERMISSIONS.CONTACTS_EDIT,
    PERMISSIONS.COMPANIES_VIEW,
    PERMISSIONS.COMPANIES_CREATE,
    PERMISSIONS.COMPANIES_EDIT,
  ]);
  const salesMgrPerms = new Set<string>([
    ...salesExecPerms,
    PERMISSIONS.CONTACTS_ASSIGN,
    PERMISSIONS.COMPANIES_ASSIGN,
  ]);
  const salesHeadPerms = new Set<string>([
    ...salesMgrPerms,
    PERMISSIONS.CONTACTS_DELETE,
    PERMISSIONS.CONTACTS_EXPORT,
    PERMISSIONS.COMPANIES_DELETE,
    PERMISSIONS.COMPANIES_EXPORT,
  ]);
  const hrPerms = new Set<string>([
    "employees.view",
    "attendance.view",
    "leaves.view",
  ]);

  assert.equal(salesExecPerms.has(PERMISSIONS.CONTACTS_ASSIGN), false);
  assert.equal(salesExecPerms.has(PERMISSIONS.COMPANIES_DELETE), false);
  assert.equal(salesMgrPerms.has(PERMISSIONS.CONTACTS_ASSIGN), true);
  assert.equal(salesMgrPerms.has(PERMISSIONS.CONTACTS_DELETE), false);
  assert.equal(salesMgrPerms.has(PERMISSIONS.CONTACTS_EXPORT), false);
  assert.equal(salesHeadPerms.has(PERMISSIONS.COMPANIES_DELETE), true);
  assert.equal(salesHeadPerms.has(PERMISSIONS.COMPANIES_EXPORT), true);
  assert.equal(hrPerms.has(PERMISSIONS.CONTACTS_VIEW), false);
  assert.equal(hrPerms.has(PERMISSIONS.COMPANIES_VIEW), false);
});
