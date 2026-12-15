"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Download,
  GitBranch,
  Plus,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { usePermissions } from "@/hooks/usePermissions";
import { useWorkspace } from "@/hooks/useWorkspace";
import { isCrmWorkspaceActive } from "@/lib/workspace/workspaceState";
import { toast } from "sonner";
import { getContactsCompaniesDashboard } from "./analyticsService";
import type { ContactsCompaniesDashboardData } from "./types";
import {
  assignCompanyOwner,
  exportCompaniesCsv,
  getCompanies,
  getCompanyAssignableOwners,
} from "../companies/companiesService";
import type { AssignableOwner, Company } from "../companies/types";
import {
  assignContactOwner,
  exportContactsCsv,
  getContactAssignableOwners,
} from "../contacts/contactsService";
import { CompanyFormModal } from "../companies/CompanyFormModal";
import { ContactFormModal } from "../contacts/ContactFormModal";
import { AssignOwnerModal } from "../components/CrmActionModals";
import {
  ActivityTypeBadge,
  CompanyTierBadge,
  CrmStatusBadge,
  DecisionRoleBadge,
  formatCurrencyAmount,
  formatEnumLabel,
} from "../components/CrmStatusBadges";

const CHART_COLORS = [
  "#2563eb",
  "#10b981",
  "#8b5cf6",
  "#f59e0b",
  "#ec4899",
  "#06b6d4",
  "#ef4444",
];

function getScopeHeaderMeta(scopeLevel: ContactsCompaniesDashboardData["scopeLevel"]) {
  switch (scopeLevel) {
    case "SELF":
      return {
        title: "My Contacts & Companies Workspace",
        badge: "Sales Executive • Self Scope",
        prefix: "My ",
      };
    case "TEAM":
      return {
        title: "Team Contacts & Companies Command",
        badge: "Sales Manager • Team Scope",
        prefix: "Team ",
      };
    case "SALES_DEPARTMENT":
      return {
        title: "Sales Department Contacts & Companies Intelligence",
        badge: "Sales Head • Subtree Scope",
        prefix: "Sales ",
      };
    case "SALES_ORGANIZATION":
      return {
        title: "Sales Organization Contacts & Companies Command",
        badge: "Business Head • Sales Organization",
        prefix: "Sales Org ",
      };
    default:
      return {
        title: "Enterprise Contacts & Companies Analytics",
        badge: "Organization Scope",
        prefix: "Total ",
      };
  }
}

function mergeMonthlySeries(
  contactsSeries: Array<{ month: string; count: number }>,
  companiesSeries: Array<{ month: string; count: number }>,
) {
  const byMonth = new Map<string, { month: string; contacts: number; companies: number }>();
  for (const item of contactsSeries) {
    byMonth.set(item.month, {
      month: item.month,
      contacts: item.count,
      companies: 0,
    });
  }
  for (const item of companiesSeries) {
    const existing = byMonth.get(item.month) ?? {
      month: item.month,
      contacts: 0,
      companies: 0,
    };
    existing.companies = item.count;
    byMonth.set(item.month, existing);
  }
  return Array.from(byMonth.values()).sort((a, b) => a.month.localeCompare(b.month));
}

export function ContactsCompaniesDashboard() {
  const {
    persona,
    user,
    companies: companyPerms,
    contacts: contactPerms,
    canAccessContactsCompaniesAnalytics,
    isSuperAdmin,
  } = usePermissions();
  const { effectiveWorkspace, canAccessCrmWorkspace } = useWorkspace();
  const crmWorkspaceActive = isCrmWorkspaceActive({
    isSuperAdmin,
    canAccessCrmWorkspace,
    effectiveWorkspace,
  });
  const canRenderDashboard =
    Boolean(user?.id) && crmWorkspaceActive && canAccessContactsCompaniesAnalytics;

  const [data, setData] = useState<ContactsCompaniesDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ownerFilter, setOwnerFilter] = useState("");
  const [scopeMode, setScopeMode] = useState<"SELF" | "SUBTREE">("SUBTREE");
  const requestSeqRef = React.useRef(0);

  const [owners, setOwners] = useState<AssignableOwner[]>([]);
  const [companyOptions, setCompanyOptions] = useState<Company[]>([]);
  const [createCompanyOpen, setCreateCompanyOpen] = useState(false);
  const [createContactOpen, setCreateContactOpen] = useState(false);

  const [assignModal, setAssignModal] = useState<{
    kind: "contact" | "company";
    id: string;
    label: string;
  } | null>(null);

  const loadDashboard = useCallback(async () => {
    const reqId = ++requestSeqRef.current;
    if (!user?.id || !canRenderDashboard) {
      setData(null);
      setOwners([]);
      setCompanyOptions([]);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [dash, companyOwners, contactOwners, companiesList] = await Promise.all([
        getContactsCompaniesDashboard(
          ownerFilter ? { ownerId: ownerFilter, scopeMode } : undefined,
        ),
        companyPerms.canAssign ? getCompanyAssignableOwners() : Promise.resolve([]),
        contactPerms.canAssign ? getContactAssignableOwners() : Promise.resolve([]),
        contactPerms.canCreate
          ? getCompanies({ limit: 50 }).catch(() => [] as Company[])
          : Promise.resolve([] as Company[]),
      ]);
      if (requestSeqRef.current !== reqId) return;
      setData(dash);
      const mergedOwners = new Map<string, AssignableOwner>();
      for (const o of [...companyOwners, ...contactOwners]) {
        const key = o.userId || o.id;
        if (key) mergedOwners.set(key, o);
      }
      setOwners(Array.from(mergedOwners.values()));
      setCompanyOptions(companiesList);
    } catch (err) {
      if (requestSeqRef.current !== reqId) return;
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load Contacts & Companies analytics.",
      );
    } finally {
      if (requestSeqRef.current === reqId) {
        setLoading(false);
      }
    }
  }, [
    canRenderDashboard,
    user?.id,
    ownerFilter,
    scopeMode,
    companyPerms.canAssign,
    contactPerms.canAssign,
    contactPerms.canCreate,
  ]);

  useEffect(() => {
    setData(null);
    setOwners([]);
    setCompanyOptions([]);
    setError(null);
  }, [user?.id, crmWorkspaceActive]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  if (!canRenderDashboard) {
    return null;
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 space-y-4 animate-pulse">
          <div className="h-6 bg-muted rounded w-72" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 bg-muted rounded-xl" />
            ))}
          </div>
          <div className="h-64 bg-muted rounded-xl" />
        </CardContent>
      </Card>
    );
  }

  if (error || !data) {
    return (
      <Card>
        <CardContent className="p-6 flex items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">
            {error || "Contacts & Companies analytics could not be loaded."}
          </p>
          <Button size="sm" variant="outline" onClick={() => void loadDashboard()}>
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const scopeMeta = getScopeHeaderMeta(data.scopeLevel);
  const isTeamOrAbove = data.scopeLevel !== "SELF";
  const isDeptOrOrg =
    data.scopeLevel === "SALES_DEPARTMENT" ||
    data.scopeLevel === "SALES_ORGANIZATION" ||
    data.scopeLevel === "ORGANIZATION";
  const monthlySeries = mergeMonthlySeries(
    data.charts.monthlyContactCreation,
    data.charts.monthlyCompanyCreation,
  );

  return (
    <section className="space-y-6">
      {/* Banner & Quick Actions */}
      <Card>
        <CardHeader className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <Badge variant="info">{scopeMeta.badge}</Badge>
              {data.financialDataHidden && (
                <Badge variant="warning">Financial Fields Restricted</Badge>
              )}
            </div>
            <CardTitle className="text-xl">{scopeMeta.title}</CardTitle>
            <CardDescription>
              Real-time KPIs, portfolio coverage, follow-ups, and duplicate hygiene strictly scoped to your authorized hierarchy.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {owners.length > 0 && persona !== "SALES_EXECUTIVE" && (
              <div className="w-44">
                <Select
                  value={ownerFilter}
                  onChange={(e) => {
                    setOwnerFilter(e.target.value);
                    setScopeMode("SUBTREE");
                  }}
                  aria-label="Contacts Dashboard Owner Drill-Down"
                >
                  <option value="">All Scoped Reps</option>
                  {owners.map((o) => {
                    const val = o.userId || o.id || "";
                    return (
                      <option key={val} value={val}>
                        {o.name || o.email}
                      </option>
                    );
                  })}
                </Select>
              </div>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => void loadDashboard()}
            >
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
            </Button>
            {contactPerms.canCreate && (
              <Button size="sm" onClick={() => setCreateContactOpen(true)}>
                <UserPlus className="w-3.5 h-3.5 mr-1.5" /> Quick Contact
              </Button>
            )}
            {companyPerms.canCreate && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setCreateCompanyOpen(true)}
              >
                <Plus className="w-3.5 h-3.5 mr-1.5" /> Quick Company
              </Button>
            )}
            {companyPerms.canExport && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  void exportCompaniesCsv(
                    ownerFilter && scopeMode === "SELF"
                      ? { ownerId: ownerFilter }
                      : undefined,
                  ).catch((e) =>
                    toast.error(e instanceof Error ? e.message : "Export failed"),
                  );
                }}
              >
                <Download className="w-3.5 h-3.5 mr-1.5" /> Export Companies
              </Button>
            )}
            {contactPerms.canExport && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  void exportContactsCsv(
                    ownerFilter && scopeMode === "SELF"
                      ? { ownerId: ownerFilter }
                      : undefined,
                  ).catch((e) =>
                    toast.error(e instanceof Error ? e.message : "Export failed"),
                  );
                }}
              >
                <Download className="w-3.5 h-3.5 mr-1.5" /> Export Contacts
              </Button>
            )}
          </div>
        </CardHeader>
      </Card>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{scopeMeta.prefix}Total Contacts</p>
            <p className="text-2xl font-bold mt-1">{data.kpis.totalContacts}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {data.kpis.activeContacts} active • {data.kpis.inactiveContacts} inactive
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{scopeMeta.prefix}Total Companies</p>
            <p className="text-2xl font-bold mt-1">{data.kpis.totalCompanies}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {data.kpis.activeCustomers} customers • {data.kpis.prospectiveCompanies} prospects
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{scopeMeta.prefix}Decision Makers</p>
            <p className="text-2xl font-bold mt-1 text-purple-600">
              {data.kpis.totalDecisionMakers}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {isDeptOrOrg && data.kpis.totalStrategicAccounts !== undefined
                ? `${data.kpis.totalStrategicAccounts} strategic accounts`
                : "Primary & buyer roles"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Follow-Ups Status</p>
            <p className="text-2xl font-bold mt-1 text-blue-600">
              {data.kpis.upcomingFollowUpsCount}
            </p>
            <p className="text-xs text-destructive mt-1 font-medium">
              {data.kpis.overdueFollowUpsCount} overdue
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Coverage Gaps</p>
            <p className="text-2xl font-bold mt-1 text-amber-600">
              {data.kpis.companiesWithoutContactsCount + data.kpis.contactsWithoutCompanyCount}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {data.kpis.companiesWithoutPrimaryContactsCount} missing primary POC
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Team / Dept Unassigned & Hygiene Summary Strip */}
      {isTeamOrAbove && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Unassigned Contacts</p>
                <p className="text-xl font-bold mt-1">
                  {data.kpis.unassignedContactsCount ?? 0}
                </p>
              </div>
              <Users className="w-6 h-6 text-amber-500/70" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Unassigned Companies</p>
                <p className="text-xl font-bold mt-1">
                  {data.kpis.unassignedCompaniesCount ?? 0}
                </p>
              </div>
              <Building2 className="w-6 h-6 text-amber-500/70" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Duplicate Contact Alerts</p>
                <p className="text-xl font-bold mt-1 text-destructive">
                  {data.lists.duplicateContactAlerts?.length ?? 0}
                </p>
              </div>
              <AlertTriangle className="w-6 h-6 text-destructive/70" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Duplicate Company Alerts</p>
                <p className="text-xl font-bold mt-1 text-destructive">
                  {data.lists.duplicateCompanyAlerts?.length ?? 0}
                </p>
              </div>
              <ShieldAlert className="w-6 h-6 text-destructive/70" />
            </CardContent>
          </Card>
        </div>
      )}

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Monthly Contact & Company Creation
            </CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="month" fontSize={11} />
                <YAxis fontSize={11} allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="contacts"
                  name="Contacts"
                  stroke="#2563eb"
                  fill="#2563eb"
                  fillOpacity={0.2}
                />
                <Area
                  type="monotone"
                  dataKey="companies"
                  name="Companies"
                  stroke="#10b981"
                  fill="#10b981"
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Companies by Industry & Type
            </CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.charts.companiesByIndustry.slice(0, 8).map((b) => ({
                  label: formatEnumLabel(b.label),
                  count: b.count,
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="label" fontSize={11} />
                <YAxis fontSize={11} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" name="Companies" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Contacts by Status</CardTitle>
          </CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.charts.contactsByStatus.map((b) => ({
                    name: formatEnumLabel(b.label),
                    value: b.count,
                  }))}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={75}
                  label
                >
                  {data.charts.contactsByStatus.map((_, i) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Decision Role Distribution</CardTitle>
          </CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.charts.decisionRoleDistribution.map((b) => ({
                  label: formatEnumLabel(b.label),
                  count: b.count,
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="label" fontSize={10} />
                <YAxis fontSize={11} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" name="Contacts" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Team & Department Distribution Charts */}
      {isTeamOrAbove && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {data.charts.contactsByExecutive && data.charts.contactsByExecutive.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Contacts by Executive</CardTitle>
              </CardHeader>
              <CardContent className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.contactsByExecutive}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="name" fontSize={11} />
                    <YAxis fontSize={11} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" name="Contacts" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {data.charts.companiesByExecutive && data.charts.companiesByExecutive.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Companies by Executive</CardTitle>
              </CardHeader>
              <CardContent className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.companiesByExecutive}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="name" fontSize={11} />
                    <YAxis fontSize={11} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" name="Companies" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {isDeptOrOrg && data.charts.companiesByTier && data.charts.companiesByTier.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Company Tier Distribution</CardTitle>
              </CardHeader>
              <CardContent className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.charts.companiesByTier.map((b) => ({
                      label: formatEnumLabel(b.label),
                      count: b.count,
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="label" fontSize={11} />
                    <YAxis fontSize={11} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" name="Companies" fill="#ec4899" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {data.charts.activityDistribution && data.charts.activityDistribution.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Team Activity Distribution</CardTitle>
              </CardHeader>
              <CardContent className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.charts.activityDistribution.map((b) => ({
                      label: formatEnumLabel(b.label),
                      count: b.count,
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="label" fontSize={11} />
                    <YAxis fontSize={11} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" name="Activities" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Manager / Dept Operations: Unassigned Quick-Assign + Duplicate Alerts */}
      {isTeamOrAbove && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Unassigned Queue */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-primary" />
                Unassigned Queue ({(data.lists.unassignedContacts?.length ?? 0) + (data.lists.unassignedCompanies?.length ?? 0)})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {!(data.lists.unassignedContacts?.length || data.lists.unassignedCompanies?.length) ? (
                <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" /> All visible records have an owner assigned.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {data.lists.unassignedContacts?.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-lg border border-border p-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <Link
                          href={`/crm/contacts/${c.id}`}
                          className="font-semibold hover:underline"
                        >
                          {c.firstName} {c.lastName}
                        </Link>
                        <p className="text-muted-foreground">Contact • {c.email}</p>
                      </div>
                      {contactPerms.canAssign && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setAssignModal({
                              kind: "contact",
                              id: c.id,
                              label: `${c.firstName} ${c.lastName}`,
                            })
                          }
                        >
                          Assign
                        </Button>
                      )}
                    </div>
                  ))}
                  {data.lists.unassignedCompanies?.map((co) => (
                    <div
                      key={co.id}
                      className="rounded-lg border border-border p-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <Link
                          href={`/crm/companies/${co.id}`}
                          className="font-semibold hover:underline"
                        >
                          {co.name}
                        </Link>
                        <p className="text-muted-foreground">
                          Company • {formatEnumLabel(co.industry)}
                        </p>
                      </div>
                      {companyPerms.canAssign && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setAssignModal({
                              kind: "company",
                              id: co.id,
                              label: co.name,
                            })
                          }
                        >
                          Assign
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Duplicate Alerts */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Scoped Duplicate Alerts
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 max-h-64 overflow-y-auto">
              {!(
                data.lists.duplicateContactAlerts?.length ||
                data.lists.duplicateCompanyAlerts?.length
              ) ? (
                <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Zero scoped duplicates detected.
                </p>
              ) : (
                <>
                  {data.lists.duplicateContactAlerts?.map((alert, idx) => (
                    <div
                      key={`dc-${idx}`}
                      className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">
                          Contact {alert.matchType}: {alert.matchValue}
                        </span>
                        <Badge variant="warning">{alert.count} records</Badge>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {alert.recordIds.map((recId, rIdx) => (
                          <Link
                            key={recId}
                            href={`/crm/contacts/${recId}`}
                            className="text-primary hover:underline"
                          >
                            {alert.names[rIdx] || recId}
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                  {data.lists.duplicateCompanyAlerts?.map((alert, idx) => (
                    <div
                      key={`dco-${idx}`}
                      className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">
                          Company {alert.matchType}: {alert.matchValue}
                        </span>
                        <Badge variant="warning">{alert.count} records</Badge>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {alert.recordIds.map((recId, rIdx) => (
                          <Link
                            key={recId}
                            href={`/crm/companies/${recId}`}
                            className="text-primary hover:underline"
                          >
                            {alert.names[rIdx] || recId}
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Executive Performance & High-Value Companies for Team / Dept / Org */}
      {data.drillDownContext && (
        <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-indigo-600 text-white hover:bg-indigo-600 gap-1">
              <GitBranch className="h-3 w-3" />
              Management Drill-Down ({data.drillDownContext.effectiveOwnerIdsCount} users)
            </Badge>
            <span>
              Inspecting <strong>{data.drillDownContext.targetName}</strong> ({data.drillDownContext.targetEmail})
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={scopeMode === "SUBTREE" ? "default" : "outline"}
              className="h-7 px-2 text-xs"
              onClick={() => setScopeMode("SUBTREE")}
            >
              Subtree
            </Button>
            <Button
              type="button"
              size="sm"
              variant={scopeMode === "SELF" ? "default" : "outline"}
              className="h-7 px-2 text-xs"
              onClick={() => setScopeMode("SELF")}
            >
              User Only
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs text-destructive"
              onClick={() => {
                setOwnerFilter("");
                setScopeMode("SUBTREE");
              }}
            >
              <X className="h-3.5 w-3.5 mr-1" /> Reset
            </Button>
          </div>
        </div>
      )}

      {isTeamOrAbove && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {data.lists.executivePerformance && data.lists.executivePerformance.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  Executive Portfolio & Activity Performance
                </CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-border text-muted-foreground uppercase">
                    <tr>
                      <th className="py-2 pr-3">Representative</th>
                      <th className="py-2 px-2">Contacts</th>
                      <th className="py-2 px-2">Companies</th>
                      <th className="py-2 px-2">Customers</th>
                      <th className="py-2 pl-2">Activities</th>
                      {persona !== "SALES_EXECUTIVE" && <th className="py-2 pl-2 text-right">Inspect</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.lists.executivePerformance.map((rep) => (
                      <tr key={rep.userId}>
                        <td className="py-2 pr-3 font-medium">{rep.name || rep.email}</td>
                        <td className="py-2 px-2">{rep.contactsCount}</td>
                        <td className="py-2 px-2">{rep.companiesCount}</td>
                        <td className="py-2 px-2">{rep.activeCustomersCount}</td>
                        <td className="py-2 pl-2">{rep.activitiesCount}</td>
                        {persona !== "SALES_EXECUTIVE" && (
                          <td className="py-2 pl-2 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-6 px-2 text-[11px]"
                              onClick={() => {
                                setOwnerFilter(rep.userId);
                                setScopeMode("SELF");
                              }}
                            >
                              Inspect
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}

          {data.lists.highValueCompanies && data.lists.highValueCompanies.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">High-Value Companies</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 max-h-64 overflow-y-auto">
                {data.lists.highValueCompanies.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg border border-border p-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <Link
                        href={`/crm/companies/${c.id}`}
                        className="font-semibold hover:text-primary hover:underline"
                      >
                        {c.name}
                      </Link>
                      <p className="text-muted-foreground">{formatEnumLabel(c.industry)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <CompanyTierBadge tier={c.tier} />
                      <span className="font-semibold">
                        {formatCurrencyAmount(c.annualRevenue, c.currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Follow-ups, Coverage Gaps & Recent Items */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-primary" />
              Follow-Ups ({data.lists.overdueFollowUps.length} overdue,{" "}
              {data.lists.upcomingFollowUps.length} upcoming)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-64 overflow-y-auto text-xs">
            {data.lists.overdueFollowUps.length === 0 &&
            data.lists.upcomingFollowUps.length === 0 ? (
              <p className="text-muted-foreground">No upcoming or overdue follow-ups.</p>
            ) : (
              [...data.lists.overdueFollowUps, ...data.lists.upcomingFollowUps].map((f) => (
                <div
                  key={`${f.sourceType}-${f.id}`}
                  className="rounded-lg border border-border p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{f.title}</p>
                    <p className="text-muted-foreground">
                      Due {new Date(f.dueAt).toLocaleDateString()}
                    </p>
                  </div>
                  <Badge variant={f.isOverdue ? "destructive" : "info"}>
                    {f.isOverdue ? "Overdue" : "Upcoming"}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Recent Contacts & Companies</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-64 overflow-y-auto text-xs">
            {data.lists.recentContacts.slice(0, 4).map((c) => (
              <div
                key={c.id}
                className="rounded-lg border border-border p-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <Link
                    href={`/crm/contacts/${c.id}`}
                    className="font-semibold hover:text-primary hover:underline truncate block"
                  >
                    {c.firstName} {c.lastName}
                  </Link>
                  <span className="text-muted-foreground">{c.email}</span>
                </div>
                <DecisionRoleBadge role={c.decisionRole} />
              </div>
            ))}
            {data.lists.recentlyAddedCompanies.slice(0, 4).map((co) => (
              <div
                key={co.id}
                className="rounded-lg border border-border p-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <Link
                    href={`/crm/companies/${co.id}`}
                    className="font-semibold hover:text-primary hover:underline truncate block"
                  >
                    {co.name}
                  </Link>
                  <span className="text-muted-foreground">
                    {formatEnumLabel(co.industry)}
                  </span>
                </div>
                <CrmStatusBadge status={co.status} />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Activity className="w-4 h-4 text-primary" />
              Recent Activities & Data Hygiene
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-64 overflow-y-auto text-xs">
            {data.lists.recentActivities.slice(0, 5).map((a) => (
              <div key={a.id} className="rounded-lg border border-border p-2 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <ActivityTypeBadge type={a.type} />
                  <span className="text-muted-foreground">
                    {new Date(a.activityDate).toLocaleDateString()}
                  </span>
                </div>
                <p className="font-medium truncate">{a.subject}</p>
              </div>
            ))}
            {data.lists.companiesWithoutContacts.slice(0, 3).map((co) => (
              <div
                key={co.id}
                className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2 flex items-center justify-between"
              >
                <Link
                  href={`/crm/companies/${co.id}`}
                  className="font-medium hover:underline truncate"
                >
                  No Contacts: {co.name}
                </Link>
                <Badge variant="warning">Action</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Modals */}
      <CompanyFormModal
        isOpen={createCompanyOpen}
        onClose={() => setCreateCompanyOpen(false)}
        companies={companyOptions}
        owners={owners}
        canAssign={companyPerms.canAssign}
        onSaved={async () => {
          await loadDashboard();
        }}
      />

      <ContactFormModal
        isOpen={createContactOpen}
        onClose={() => setCreateContactOpen(false)}
        companies={companyOptions}
        owners={owners}
        canAssign={contactPerms.canAssign}
        onSaved={async () => {
          await loadDashboard();
        }}
      />

      {assignModal && (
        <AssignOwnerModal
          isOpen={Boolean(assignModal)}
          onClose={() => setAssignModal(null)}
          entityLabel={assignModal.label}
          owners={owners}
          onSubmit={async (newOwnerId, reason) => {
            if (assignModal.kind === "company") {
              await assignCompanyOwner(assignModal.id, newOwnerId, reason);
            } else {
              await assignContactOwner(assignModal.id, newOwnerId, reason);
            }
            await loadDashboard();
          }}
        />
      )}
    </section>
  );
}
