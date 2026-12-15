"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCrmSearchParamsSync } from "@/features/crm/hooks/useCrmUrlSync";
import {
  ORG_SEARCH_DEBOUNCE_MS,
  normalizeSearchTerm,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import {
  Activity,
  ArrowUpDown,
  Building2,
  Columns3,
  Download,
  Edit2,
  Eye,
  FileUp,
  Plus,
  RefreshCw,
  Search,
  StickyNote,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { ConfirmActionModal } from "@/components/ui/confirm-modal";
import { usePermissions } from "@/hooks/usePermissions";
import { useWorkspace } from "@/hooks/useWorkspace";
import { isCrmWorkspaceActive } from "@/lib/workspace/workspaceState";
import { toast } from "sonner";
import {
  addCompanyNote,
  assignCompanyOwner,
  deleteCompany,
  exportCompaniesCsv,
  getCompaniesPaginated,
  getCompanyAssignableOwners,
  getCompanyContacts,
  logCompanyActivity,
  uploadCompanyDocument,
} from "@/features/crm/companies/companiesService";
import {
  COMPANY_INDUSTRIES,
  COMPANY_STATUSES,
  COMPANY_TIERS,
  COMPANY_TYPES,
  type AssignableOwner,
  type Company,
  type ListCompaniesParams,
  type PaginatedMeta,
} from "@/features/crm/companies/types";
import type { Contact } from "@/features/crm/contacts/types";
import { CompanyFormModal } from "@/features/crm/companies/CompanyFormModal";
import {
  AddNoteModal,
  AssignOwnerModal,
  LogActivityModal,
  UploadDocumentModal,
} from "@/features/crm/components/CrmActionModals";
import {
  CompanyTierBadge,
  CrmStatusBadge,
  formatCurrencyAmount,
  formatEnumLabel,
} from "@/features/crm/components/CrmStatusBadges";

type CompanyColumnKey =
  | "domain"
  | "industry"
  | "type"
  | "tier"
  | "status"
  | "primaryContact"
  | "revenue"
  | "employees"
  | "owner"
  | "updatedAt";

const DEFAULT_COLUMNS: Record<CompanyColumnKey, boolean> = {
  domain: true,
  industry: true,
  type: true,
  tier: true,
  status: true,
  primaryContact: true,
  revenue: true,
  employees: false,
  owner: true,
  updatedAt: false,
};

const COLUMN_LABELS: Record<CompanyColumnKey, string> = {
  domain: "Domain / Website",
  industry: "Industry",
  type: "Type",
  tier: "Tier",
  status: "Status",
  primaryContact: "Primary Contact",
  revenue: "Annual Revenue",
  employees: "Employees",
  owner: "Owner",
  updatedAt: "Last Updated",
};

function CompaniesPageContent() {
  const urlSearchParams = useSearchParams();
  const {
    companies: companyPerms,
    contacts: contactPerms,
    user,
    isSuperAdmin,
  } = usePermissions();
  const { effectiveWorkspace, canAccessCrmWorkspace, isResolvingWorkspace } =
    useWorkspace();
  const crmWorkspaceActive = isCrmWorkspaceActive({
    isSuperAdmin,
    canAccessCrmWorkspace,
    effectiveWorkspace,
  });
  const canQueryCompanies =
    Boolean(user?.id) &&
    crmWorkspaceActive &&
    (companyPerms.canView || isSuperAdmin);

  const [rows, setRows] = useState<Company[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta>({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [owners, setOwners] = useState<AssignableOwner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  // Filter & pagination state
  const [searchInput, setSearchInput] = useState(
    () => urlSearchParams.get("search") ?? "",
  );
  const [appliedSearch, setAppliedSearch] = useState(
    () => urlSearchParams.get("search") ?? "",
  );
  const [debouncedSearch] = useDebouncedValue(
    searchInput,
    ORG_SEARCH_DEBOUNCE_MS,
    {
      normalize: normalizeSearchTerm,
      onSettledChange: (settled) => {
        setAppliedSearch(settled);
        setPage(1);
      },
    },
  );
  const [industry, setIndustry] = useState(
    () => urlSearchParams.get("industry") ?? "",
  );
  const [type, setType] = useState(() => urlSearchParams.get("type") ?? "");
  const [tier, setTier] = useState(() => urlSearchParams.get("tier") ?? "");
  const [status, setStatus] = useState(
    () => urlSearchParams.get("status") ?? "",
  );
  const [ownerId, setOwnerId] = useState(
    () => urlSearchParams.get("ownerId") ?? "",
  );
  const [tag, setTag] = useState(() => urlSearchParams.get("tag") ?? "");
  const [unassignedOnly, setUnassignedOnly] = useState(
    () => urlSearchParams.get("unassigned") === "true",
  );
  const [sortBy, setSortBy] = useState<ListCompaniesParams["sortBy"]>(
    () => (urlSearchParams.get("sortBy") as ListCompaniesParams["sortBy"]) || "createdAt",
  );
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">(() =>
    urlSearchParams.get("sortOrder") === "asc" ? "asc" : "desc",
  );
  const [page, setPage] = useState(
    () => Math.max(1, Number(urlSearchParams.get("page")) || 1),
  );
  const [limit, setLimit] = useState(
    () => Math.max(1, Number(urlSearchParams.get("limit")) || 20),
  );

  useCrmSearchParamsSync({
    search: debouncedSearch || appliedSearch || undefined,
    industry: industry || undefined,
    type: type || undefined,
    tier: tier || undefined,
    status: status || undefined,
    ownerId: ownerId || undefined,
    tag: tag || undefined,
    unassigned: unassignedOnly || undefined,
    sortBy: sortBy && sortBy !== "createdAt" ? sortBy : undefined,
    sortOrder: sortOrder !== "desc" ? sortOrder : undefined,
    page: page > 1 ? page : undefined,
    limit: limit !== 20 ? limit : undefined,
  });

  // Column visibility
  const [showColumnMenu, setShowColumnMenu] = useState(false);
  const [visibleCols, setVisibleCols] = useState<Record<CompanyColumnKey, boolean>>(
    DEFAULT_COLUMNS,
  );

  // Action modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [assignTarget, setAssignTarget] = useState<Company | null>(null);
  const [noteTarget, setNoteTarget] = useState<Company | null>(null);
  const [activityTarget, setActivityTarget] = useState<Company | null>(null);
  const [docTarget, setDocTarget] = useState<Company | null>(null);
  const [contactsModalCompany, setContactsModalCompany] = useState<Company | null>(null);
  const [companyContacts, setCompanyContacts] = useState<Contact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [confirmDeleteCompany, setConfirmDeleteCompany] = useState<Company | null>(null);
  const [deletingCompany, setDeletingCompany] = useState(false);

  const ownerMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of owners) {
      const id = o.userId || o.id;
      if (id) map.set(id, o.name || o.email);
    }
    return map;
  }, [owners]);

  const queryParams = useMemo<ListCompaniesParams>(
    () => ({
      search: appliedSearch || undefined,
      industry: industry || undefined,
      type: type || undefined,
      tier: tier || undefined,
      status: status || undefined,
      ownerId: ownerId || undefined,
      tag: tag.trim() || undefined,
      unassignedOnly: unassignedOnly || undefined,
      sortBy,
      sortOrder,
      page,
      limit,
    }),
    [
      appliedSearch,
      industry,
      type,
      tier,
      status,
      ownerId,
      tag,
      unassignedOnly,
      sortBy,
      sortOrder,
      page,
      limit,
    ],
  );

  const loadCompanies = useCallback(async () => {
    if (!user?.id || !canQueryCompanies) {
      setRows([]);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await getCompaniesPaginated(queryParams);
      setRows(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load companies.");
    } finally {
      setLoading(false);
    }
  }, [canQueryCompanies, user?.id, queryParams]);

  useEffect(() => {
    setRows([]);
    setOwners([]);
    setError(null);
  }, [user?.id, crmWorkspaceActive]);

  useEffect(() => {
    let active = true;
    if (!canQueryCompanies) {
      setRows([]);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    getCompaniesPaginated(queryParams)
      .then((res) => {
        if (!active) return;
        setRows(res.data);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load companies.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canQueryCompanies, user?.id, queryParams]);

  useEffect(() => {
    if (!canQueryCompanies) {
      setOwners([]);
      return;
    }
    let active = true;
    const loadOwners = async () => {
      try {
        const data = await getCompanyAssignableOwners();
        if (active) setOwners(data);
      } catch {
        // Non-blocking
      }
    };
    void loadOwners();
    return () => {
      active = false;
    };
  }, [canQueryCompanies, user?.id]);

  const handleSort = (field: NonNullable<ListCompaniesParams["sortBy"]>) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortOrder("asc");
    }
    setPage(1);
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setAppliedSearch("");
    setIndustry("");
    setType("");
    setTier("");
    setStatus("");
    setOwnerId("");
    setTag("");
    setUnassignedOnly(false);
    setSortBy("createdAt");
    setSortOrder("desc");
    setPage(1);
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      await exportCompaniesCsv({
        search: appliedSearch || undefined,
        industry: industry || undefined,
        type: type || undefined,
        tier: tier || undefined,
        status: status || undefined,
        ownerId: ownerId || undefined,
        tag: tag.trim() || undefined,
      });
      toast.success("Companies CSV export downloaded.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to export companies.");
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = (company: Company) => {
    setConfirmDeleteCompany(company);
  };

  const executeDeleteCompany = async () => {
    if (!confirmDeleteCompany || deletingCompany) return;
    const company = confirmDeleteCompany;
    setDeletingCompany(true);
    try {
      await deleteCompany(company.id);
      toast.success(`"${company.name}" archived safely.`);
      setConfirmDeleteCompany(null);
      await loadCompanies();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete company.");
    } finally {
      setDeletingCompany(false);
    }
  };

  const openContactsPreview = async (company: Company) => {
    if (!canQueryCompanies || (!contactPerms.canView && !isSuperAdmin)) {
      toast.error("You do not have permission to view company contacts.");
      return;
    }
    setContactsModalCompany(company);
    setLoadingContacts(true);
    try {
      const list = await getCompanyContacts(company.id);
      setCompanyContacts(list);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load linked contacts.");
      setCompanyContacts([]);
    } finally {
      setLoadingContacts(false);
    }
  };

  const pageStats = useMemo(() => {
    const activeCount = rows.filter((r) => r.status === "ACTIVE").length;
    const customerCount = rows.filter((r) => r.type === "CUSTOMER").length;
    const prospectCount = rows.filter(
      (r) => r.type === "PROSPECT" || r.status === "PROSPECT",
    ).length;
    return { activeCount, customerCount, prospectCount };
  }, [rows]);

  if (!crmWorkspaceActive && (isResolvingWorkspace || canAccessCrmWorkspace)) {
    return (
      <Card className="p-6 text-xs text-muted-foreground">
        Preparing CRM Companies workspace…
      </Card>
    );
  }

  if (!crmWorkspaceActive || (!companyPerms.canView && !isSuperAdmin)) {
    return (
      <Card className="p-6">
        <CardTitle className="text-base">Access Restricted</CardTitle>
        <p className="text-xs text-muted-foreground mt-1">
          You require active CRM workspace access and <code>companies.view</code> permission to view companies.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Companies Directory
          </h1>
          <p className="text-sm text-muted-foreground">
            Scoped enterprise account portfolio with hierarchy, primary contacts, and CRM engagement.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadCompanies()}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          {companyPerms.canExport && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              disabled={exporting}
            >
              <Download className="w-4 h-4 mr-1.5" />
              {exporting ? "Exporting..." : "Export CSV"}
            </Button>
          )}
          {companyPerms.canCreate && (
            <Button
              size="sm"
              onClick={() => {
                setEditingCompany(null);
                setFormOpen(true);
              }}
            >
              <Plus className="w-4 h-4 mr-1.5" /> Add Company
            </Button>
          )}
        </div>
      </div>

      {/* Quick Scope KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Scoped Matching Companies</p>
            <p className="text-2xl font-bold mt-1">{meta.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Active (Current Page)</p>
            <p className="text-2xl font-bold mt-1 text-emerald-600">
              {pageStats.activeCount}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Customers (Current Page)</p>
            <p className="text-2xl font-bold mt-1 text-blue-600">
              {pageStats.customerCount}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Prospective (Current Page)</p>
            <p className="text-2xl font-bold mt-1 text-amber-600">
              {pageStats.prospectCount}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters & Column Config Bar */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col lg:flex-row gap-2.5">
            <form
              className="flex-1 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setAppliedSearch(searchInput.trim());
                setPage(1);
              }}
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
                <Input
                  placeholder="Search by company name, domain, email, or registration number..."
                  className="pl-9"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
              </div>
              <Button type="submit" variant="secondary">
                Search
              </Button>
            </form>

            <div className="flex items-center gap-2 relative">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowColumnMenu((prev) => !prev)}
              >
                <Columns3 className="w-4 h-4 mr-1.5" /> Columns
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={handleResetFilters}>
                Reset
              </Button>

              {showColumnMenu && (
                <div className="absolute right-0 top-10 z-30 w-56 rounded-xl border border-border bg-card p-3 shadow-lg space-y-1.5">
                  <p className="text-xs font-semibold text-muted-foreground pb-1 border-b border-border">
                    Toggle Visible Columns
                  </p>
                  {(Object.keys(COLUMN_LABELS) as CompanyColumnKey[]).map((key) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 text-xs py-0.5 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={visibleCols[key]}
                        onChange={(e) =>
                          setVisibleCols((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                        className="accent-primary"
                      />
                      <span>{COLUMN_LABELS[key]}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <Select
              value={industry}
              onChange={(e) => {
                setIndustry(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Industries</option>
              {COMPANY_INDUSTRIES.map((v) => (
                <option key={v} value={v}>
                  {formatEnumLabel(v)}
                </option>
              ))}
            </Select>

            <Select
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Types</option>
              {COMPANY_TYPES.map((v) => (
                <option key={v} value={v}>
                  {formatEnumLabel(v)}
                </option>
              ))}
            </Select>

            <Select
              value={tier}
              onChange={(e) => {
                setTier(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Tiers</option>
              {COMPANY_TIERS.map((v) => (
                <option key={v} value={v}>
                  {formatEnumLabel(v)}
                </option>
              ))}
            </Select>

            <Select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              {COMPANY_STATUSES.map((v) => (
                <option key={v} value={v}>
                  {formatEnumLabel(v)}
                </option>
              ))}
            </Select>

            <Select
              value={ownerId}
              onChange={(e) => {
                setOwnerId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Scoped Owners</option>
              {owners.map((o) => {
                const idVal = o.userId || o.id || "";
                return (
                  <option key={idVal} value={idVal}>
                    {o.name || o.email}
                  </option>
                );
              })}
            </Select>

            <Input
              placeholder="Filter by tag..."
              value={tag}
              onChange={(e) => {
                setTag(e.target.value);
                setPage(1);
              }}
            />
          </div>

          {companyPerms.canAssign && (
            <div className="flex items-center gap-4 pt-1">
              <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={unassignedOnly}
                  onChange={(e) => {
                    setUnassignedOnly(e.target.checked);
                    setPage(1);
                  }}
                  className="accent-primary"
                />
                Show Unassigned Companies Only
              </label>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Error Banner */}
      {error && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 flex items-center justify-between">
          <p className="text-sm text-destructive font-medium">{error}</p>
          <Button size="sm" variant="outline" onClick={() => void loadCompanies()}>
            Retry
          </Button>
        </div>
      )}

      {/* Enterprise Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/40 border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="py-3 px-4 font-semibold">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 hover:text-foreground"
                    onClick={() => handleSort("name")}
                  >
                    Company <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                {visibleCols.domain && <th className="py-3 px-4 font-semibold">Domain</th>}
                {visibleCols.industry && <th className="py-3 px-4 font-semibold">Industry</th>}
                {visibleCols.type && (
                  <th className="py-3 px-4 font-semibold">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-foreground"
                      onClick={() => handleSort("type")}
                    >
                      Type <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                )}
                {visibleCols.tier && (
                  <th className="py-3 px-4 font-semibold">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-foreground"
                      onClick={() => handleSort("tier")}
                    >
                      Tier <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                )}
                {visibleCols.status && (
                  <th className="py-3 px-4 font-semibold">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-foreground"
                      onClick={() => handleSort("status")}
                    >
                      Status <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                )}
                {visibleCols.primaryContact && (
                  <th className="py-3 px-4 font-semibold">Primary Contact</th>
                )}
                {visibleCols.revenue && (
                  <th className="py-3 px-4 font-semibold">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-foreground"
                      onClick={() => handleSort("annualRevenue")}
                    >
                      Revenue <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                )}
                {visibleCols.employees && (
                  <th className="py-3 px-4 font-semibold">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-foreground"
                      onClick={() => handleSort("employeeCount")}
                    >
                      Employees <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                )}
                {visibleCols.owner && <th className="py-3 px-4 font-semibold">Owner</th>}
                {visibleCols.updatedAt && (
                  <th className="py-3 px-4 font-semibold">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-foreground"
                      onClick={() => handleSort("updatedAt")}
                    >
                      Updated <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                )}
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td colSpan={12} className="py-4 px-4">
                      <div className="h-4 bg-muted rounded w-full" />
                    </td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-12 px-4 text-center">
                    <Building2 className="w-10 h-10 text-muted-foreground/50 mx-auto mb-2" />
                    <p className="text-sm font-medium text-foreground">
                      No companies match your current filters or scope
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Try clearing filters or create a new company account.
                    </p>
                    {companyPerms.canCreate && (
                      <Button
                        size="sm"
                        className="mt-3"
                        onClick={() => {
                          setEditingCompany(null);
                          setFormOpen(true);
                        }}
                      >
                        <Plus className="w-4 h-4 mr-1" /> Create Company
                      </Button>
                    )}
                  </td>
                </tr>
              ) : (
                rows.map((company) => {
                  const ownerLabel = company.ownerId
                    ? ownerMap.get(company.ownerId) ||
                    company.owner?.email ||
                    (company.ownerId === user?.id ? "Me" : "Assigned")
                    : "Unassigned";

                  return (
                    <tr
                      key={company.id}
                      className="hover:bg-muted/30 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <Link
                          href={`/crm/companies/${company.id}`}
                          className="font-semibold text-foreground hover:text-primary hover:underline block"
                        >
                          {company.name}
                        </Link>
                        {company.legalName && (
                          <span className="text-xs text-muted-foreground block truncate max-w-[220px]">
                            {company.legalName}
                          </span>
                        )}
                      </td>
                      {visibleCols.domain && (
                        <td className="py-3 px-4 text-muted-foreground">
                          {company.domain || company.website || "—"}
                        </td>
                      )}
                      {visibleCols.industry && (
                        <td className="py-3 px-4">
                          {formatEnumLabel(company.industry)}
                        </td>
                      )}
                      {visibleCols.type && (
                        <td className="py-3 px-4">
                          <Badge variant="outline">
                            {formatEnumLabel(company.type)}
                          </Badge>
                        </td>
                      )}
                      {visibleCols.tier && (
                        <td className="py-3 px-4">
                          <CompanyTierBadge tier={company.tier} />
                        </td>
                      )}
                      {visibleCols.status && (
                        <td className="py-3 px-4">
                          <CrmStatusBadge status={company.status} />
                        </td>
                      )}
                      {visibleCols.primaryContact && (
                        <td className="py-3 px-4">
                          {company.primaryContact ? (
                            <Link
                              href={`/crm/contacts/${company.primaryContact.id}`}
                              className="text-xs text-primary hover:underline block"
                            >
                              {company.primaryContact.firstName}{" "}
                              {company.primaryContact.lastName}
                            </Link>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              No Primary Contact
                            </span>
                          )}
                        </td>
                      )}
                      {visibleCols.revenue && (
                        <td className="py-3 px-4 font-medium">
                          {formatCurrencyAmount(
                            company.annualRevenue,
                            company.currency,
                          )}
                        </td>
                      )}
                      {visibleCols.employees && (
                        <td className="py-3 px-4 text-muted-foreground">
                          {company.employeeCount ??
                            company.employeeCountRange ??
                            company.size ??
                            "—"}
                        </td>
                      )}
                      {visibleCols.owner && (
                        <td className="py-3 px-4">
                          {company.ownerId ? (
                            <span className="text-xs font-medium text-foreground">
                              {ownerLabel}
                            </span>
                          ) : (
                            <Badge variant="warning">Unassigned</Badge>
                          )}
                        </td>
                      )}
                      {visibleCols.updatedAt && (
                        <td className="py-3 px-4 text-xs text-muted-foreground">
                          {company.updatedAt
                            ? new Date(company.updatedAt).toLocaleDateString()
                            : "—"}
                        </td>
                      )}
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            href={`/crm/companies/${company.id}`}
                            title="View Company 360"
                          >
                            <Button size="icon" variant="ghost" className="h-8 w-8">
                              <Eye className="w-4 h-4" />
                            </Button>
                          </Link>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            onClick={() => void openContactsPreview(company)}
                            title="View Linked Contacts"
                          >
                            <Users className="w-4 h-4" />
                          </Button>
                          {companyPerms.canEdit && (
                            <>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                onClick={() => {
                                  setEditingCompany(company);
                                  setFormOpen(true);
                                }}
                                title="Edit Company"
                              >
                                <Edit2 className="w-4 h-4" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                onClick={() => setNoteTarget(company)}
                                title="Add Note"
                              >
                                <StickyNote className="w-4 h-4" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                onClick={() => setActivityTarget(company)}
                                title="Log Activity"
                              >
                                <Activity className="w-4 h-4" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                onClick={() => setDocTarget(company)}
                                title="Upload Document"
                              >
                                <FileUp className="w-4 h-4" />
                              </Button>
                            </>
                          )}
                          {companyPerms.canAssign && (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8"
                              onClick={() => setAssignTarget(company)}
                              title="Assign Owner"
                            >
                              <UserCheck className="w-4 h-4" />
                            </Button>
                          )}
                          {companyPerms.canDelete && (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={() => void handleDelete(company)}
                              title="Soft Delete Company"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 border-t border-border text-xs text-muted-foreground">
          <div>
            Showing page <strong className="text-foreground">{meta.page}</strong> of{" "}
            <strong className="text-foreground">{meta.totalPages}</strong> ({meta.total}{" "}
            total scoped companies)
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={String(limit)}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
              className="w-28 h-8 text-xs"
            >
              <option value="10">10 / page</option>
              <option value="20">20 / page</option>
              <option value="50">50 / page</option>
            </Select>
            <Button
              size="sm"
              variant="outline"
              disabled={!meta.hasPreviousPage || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!meta.hasNextPage || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>

      {/* Modals */}
      <CompanyFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        initialData={editingCompany}
        companies={rows}
        owners={owners}
        canAssign={companyPerms.canAssign}
        onSaved={async () => {
          await loadCompanies();
        }}
      />

      {assignTarget && (
        <AssignOwnerModal
          isOpen={Boolean(assignTarget)}
          onClose={() => setAssignTarget(null)}
          entityLabel={assignTarget.name}
          currentOwnerId={assignTarget.ownerId}
          owners={owners}
          onSubmit={async (newOwnerId, reason) => {
            await assignCompanyOwner(assignTarget.id, newOwnerId, reason);
            await loadCompanies();
          }}
        />
      )}

      {noteTarget && (
        <AddNoteModal
          isOpen={Boolean(noteTarget)}
          onClose={() => setNoteTarget(null)}
          entityLabel={noteTarget.name}
          activeNotesCount={noteTarget.notesCount ?? noteTarget.notes?.length ?? 0}
          onSubmit={async (content) => {
            await addCompanyNote(noteTarget.id, content);
            await loadCompanies();
          }}
        />
      )}

      {activityTarget && (
        <LogActivityModal
          isOpen={Boolean(activityTarget)}
          onClose={() => setActivityTarget(null)}
          entityLabel={activityTarget.name}
          onSubmit={async (payload) => {
            await logCompanyActivity(activityTarget.id, payload);
            await loadCompanies();
          }}
        />
      )}

      {docTarget && (
        <UploadDocumentModal
          isOpen={Boolean(docTarget)}
          onClose={() => setDocTarget(null)}
          entityLabel={docTarget.name}
          activeDocsCount={docTarget.documentsCount ?? docTarget.documents?.length ?? 0}
          onSubmit={async (file, fileName) => {
            await uploadCompanyDocument(docTarget.id, file, fileName);
            await loadCompanies();
          }}
        />
      )}

      <Modal
        isOpen={Boolean(contactsModalCompany)}
        onClose={() => setContactsModalCompany(null)}
        title={`Linked Contacts — ${contactsModalCompany?.name || ""}`}
        description="Scoped contacts associated with this company account."
        className="max-w-xl"
      >
        {loadingContacts ? (
          <p className="text-sm text-muted-foreground py-6 text-center">
            Loading linked contacts...
          </p>
        ) : companyContacts.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">
            No accessible contacts linked to this company yet.
          </p>
        ) : (
          <div className="divide-y divide-border">
            {companyContacts.map((c) => (
              <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <Link
                    href={`/crm/contacts/${c.id}`}
                    className="text-sm font-semibold text-foreground hover:text-primary hover:underline"
                  >
                    {c.firstName} {c.lastName}
                  </Link>
                  {c.isPrimaryContact && (
                    <Badge variant="success" className="ml-2">
                      Primary Contact
                    </Badge>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {c.jobTitle || formatEnumLabel(c.decisionRole)} • {c.email}
                  </p>
                </div>
                <Link href={`/crm/contacts/${c.id}`}>
                  <Button size="sm" variant="outline">
                    Open 360
                  </Button>
                </Link>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmActionModal
        isOpen={Boolean(confirmDeleteCompany)}
        onClose={() => setConfirmDeleteCompany(null)}
        onConfirm={executeDeleteCompany}
        isPending={deletingCompany}
        title="Archive Company Account"
        description={
          confirmDeleteCompany
            ? `Soft-delete "${confirmDeleteCompany.name}"? Historical linked contacts will be preserved and active primary-contact flags cleared.`
            : ""
        }
        confirmLabel="Archive Company"
      />
    </div>
  );
}

export default function CompaniesPage() {
  return (
    <React.Suspense fallback={null}>
      <CompaniesPageContent />
    </React.Suspense>
  );
}
