"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  ArrowUpDown,
  Building2,
  Columns3,
  Download,
  Edit2,
  Eye,
  FileUp,
  Link2,
  Link2Off,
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
import { ConfirmActionModal } from "@/components/ui/confirm-modal";
import { usePermissions } from "@/hooks/usePermissions";
import { useWorkspace } from "@/hooks/useWorkspace";
import { isCrmWorkspaceActive } from "@/lib/workspace/workspaceState";
import { toast } from "sonner";
import { getCompaniesPaginated } from "@/features/crm/companies/companiesService";
import type { AssignableOwner, PaginatedMeta } from "@/features/crm/companies/types";
import { AsyncCrmLookupSelect } from "@/features/crm/components/AsyncCrmLookupSelect";
import { useCrmSearchParamsSync } from "@/features/crm/hooks/useCrmUrlSync";
import {
  ORG_SEARCH_DEBOUNCE_MS,
  normalizeSearchTerm,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import {
  addContactNote,
  assignContactOwner,
  deleteContact,
  exportContactsCsv,
  getContactAssignableOwners,
  getContactsPaginated,
  linkContactCompany,
  logContactActivity,
  unlinkContactCompany,
  uploadContactDocument,
} from "@/features/crm/contacts/contactsService";
import {
  CONTACT_STATUSES,
  DECISION_ROLES,
  type Contact,
  type ListContactsParams,
} from "@/features/crm/contacts/types";
import { ContactFormModal } from "@/features/crm/contacts/ContactFormModal";
import {
  AddNoteModal,
  AssignOwnerModal,
  LinkCompanyModal,
  LogActivityModal,
  UploadDocumentModal,
} from "@/features/crm/components/CrmActionModals";
import {
  CrmStatusBadge,
  DecisionRoleBadge,
  formatEnumLabel,
} from "@/features/crm/components/CrmStatusBadges";

type ContactColumnKey =
  | "company"
  | "jobTitle"
  | "decisionRole"
  | "emailPhone"
  | "status"
  | "owner"
  | "updatedAt";

const DEFAULT_COLUMNS: Record<ContactColumnKey, boolean> = {
  company: true,
  jobTitle: true,
  decisionRole: true,
  emailPhone: true,
  status: true,
  owner: true,
  updatedAt: false,
};

const COLUMN_LABELS: Record<ContactColumnKey, string> = {
  company: "Company & Primary Role",
  jobTitle: "Job Title",
  decisionRole: "Decision Role",
  emailPhone: "Email & Phone",
  status: "Status",
  owner: "Owner",
  updatedAt: "Last Updated",
};

function ContactsPageContent() {
  const urlSearchParams = useSearchParams();
  const {
    contacts: contactPerms,
    companies: companyPerms,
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
  const canQueryContacts =
    Boolean(user?.id) &&
    crmWorkspaceActive &&
    (contactPerms.canView || isSuperAdmin);

  const [rows, setRows] = useState<Contact[]>([]);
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

  // Filters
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
  const [companyId, setCompanyId] = useState(
    () => urlSearchParams.get("companyId") ?? "",
  );
  const [ownerId, setOwnerId] = useState(
    () => urlSearchParams.get("ownerId") ?? "",
  );
  const [status, setStatus] = useState(
    () => urlSearchParams.get("status") ?? "",
  );
  const [decisionRole, setDecisionRole] = useState(
    () => urlSearchParams.get("decisionRole") ?? "",
  );
  const [tag, setTag] = useState(() => urlSearchParams.get("tag") ?? "");
  const [primaryOnly, setPrimaryOnly] = useState(
    () => urlSearchParams.get("primary") === "true",
  );
  const [unlinkedOnly, setUnlinkedOnly] = useState(
    () => urlSearchParams.get("unlinked") === "true",
  );
  const [unassignedOnly, setUnassignedOnly] = useState(
    () => urlSearchParams.get("unassigned") === "true",
  );
  const [sortBy, setSortBy] = useState<ListContactsParams["sortBy"]>(
    () => (urlSearchParams.get("sortBy") as ListContactsParams["sortBy"]) || "createdAt",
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
    companyId: companyId || undefined,
    ownerId: ownerId || undefined,
    status: status || undefined,
    decisionRole: decisionRole || undefined,
    tag: tag || undefined,
    primary: primaryOnly || undefined,
    unlinked: unlinkedOnly || undefined,
    unassigned: unassignedOnly || undefined,
    sortBy: sortBy && sortBy !== "createdAt" ? sortBy : undefined,
    sortOrder: sortOrder !== "desc" ? sortOrder : undefined,
    page: page > 1 ? page : undefined,
    limit: limit !== 20 ? limit : undefined,
  });

  const [showColumnMenu, setShowColumnMenu] = useState(false);
  const [visibleCols, setVisibleCols] = useState<Record<ContactColumnKey, boolean>>(
    DEFAULT_COLUMNS,
  );

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [linkTarget, setLinkTarget] = useState<Contact | null>(null);
  const [assignTarget, setAssignTarget] = useState<Contact | null>(null);
  const [noteTarget, setNoteTarget] = useState<Contact | null>(null);
  const [activityTarget, setActivityTarget] = useState<Contact | null>(null);
  const [docTarget, setDocTarget] = useState<Contact | null>(null);
  const [confirmDeleteContact, setConfirmDeleteContact] = useState<Contact | null>(null);
  const [deletingContact, setDeletingContact] = useState(false);

  const ownerMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of owners) {
      const id = o.userId || o.id;
      if (id) map.set(id, o.name || o.email);
    }
    return map;
  }, [owners]);

  const queryParams = useMemo<ListContactsParams>(
    () => ({
      search: appliedSearch || undefined,
      companyId: companyId || undefined,
      ownerId: ownerId || undefined,
      status: status || undefined,
      decisionRole: decisionRole || undefined,
      tag: tag.trim() || undefined,
      isPrimaryContact: primaryOnly || undefined,
      unlinkedOnly: unlinkedOnly || undefined,
      unassignedOnly: unassignedOnly || undefined,
      sortBy,
      sortOrder,
      page,
      limit,
    }),
    [
      appliedSearch,
      companyId,
      ownerId,
      status,
      decisionRole,
      tag,
      primaryOnly,
      unlinkedOnly,
      unassignedOnly,
      sortBy,
      sortOrder,
      page,
      limit,
    ],
  );

  const loadContacts = useCallback(async () => {
    if (!user?.id || !canQueryContacts) {
      setRows([]);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await getContactsPaginated(queryParams);
      setRows(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load contacts.");
    } finally {
      setLoading(false);
    }
  }, [canQueryContacts, user?.id, queryParams]);

  useEffect(() => {
    setRows([]);
    setOwners([]);
    setError(null);
  }, [user?.id, crmWorkspaceActive]);

  useEffect(() => {
    let active = true;
    if (!canQueryContacts) {
      setRows([]);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    getContactsPaginated(queryParams)
      .then((res) => {
        if (!active) return;
        setRows(res.data);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load contacts.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canQueryContacts, user?.id, queryParams]);

  useEffect(() => {
    if (!canQueryContacts) {
      setOwners([]);
      return;
    }
    let active = true;
    const loadDropdowns = async () => {
      try {
        const ownersRes = await getContactAssignableOwners();
        if (active) {
          setOwners(ownersRes);
        }
      } catch {
        // Non-blocking
      }
    };
    void loadDropdowns();
    return () => {
      active = false;
    };
  }, [canQueryContacts, user?.id, companyPerms.canView, isSuperAdmin]);

  const handleSort = (field: NonNullable<ListContactsParams["sortBy"]>) => {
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
    setCompanyId("");
    setOwnerId("");
    setStatus("");
    setDecisionRole("");
    setTag("");
    setPrimaryOnly(false);
    setUnlinkedOnly(false);
    setUnassignedOnly(false);
    setSortBy("createdAt");
    setSortOrder("desc");
    setPage(1);
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      await exportContactsCsv({
        search: appliedSearch || undefined,
        companyId: companyId || undefined,
        ownerId: ownerId || undefined,
        status: status || undefined,
        decisionRole: decisionRole || undefined,
        tag: tag.trim() || undefined,
      });
      toast.success("Contacts CSV export downloaded.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to export contacts.");
    } finally {
      setExporting(false);
    }
  };

  const handleUnlink = async (contact: Contact) => {
    try {
      await unlinkContactCompany(contact.id);
      toast.success("Contact unlinked from company.");
      await loadContacts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to unlink company.");
    }
  };

  const handleDelete = (contact: Contact) => {
    setConfirmDeleteContact(contact);
  };

  const executeDeleteContact = async () => {
    if (!confirmDeleteContact || deletingContact) return;
    const contact = confirmDeleteContact;
    setDeletingContact(true);
    try {
      await deleteContact(contact.id);
      toast.success("Contact deleted cleanly.");
      setConfirmDeleteContact(null);
      await loadContacts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete contact.");
    } finally {
      setDeletingContact(false);
    }
  };

  const pageStats = useMemo(() => {
    const activeCount = rows.filter((r) => r.status === "ACTIVE").length;
    const primaryCount = rows.filter((r) => r.isPrimaryContact).length;
    const decisionMakers = rows.filter(
      (r) => r.decisionRole === "DECISION_MAKER",
    ).length;
    return { activeCount, primaryCount, decisionMakers };
  }, [rows]);

  if (!crmWorkspaceActive && (isResolvingWorkspace || canAccessCrmWorkspace)) {
    return (
      <Card className="p-6 text-xs text-muted-foreground">
        Preparing CRM Contacts workspace…
      </Card>
    );
  }

  if (!crmWorkspaceActive || (!contactPerms.canView && !isSuperAdmin)) {
    return (
      <Card className="p-6">
        <CardTitle className="text-base">Access Restricted</CardTitle>
        <p className="text-xs text-muted-foreground mt-1">
          You require active CRM workspace access and <code>contacts.view</code> permission to view contacts.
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
            Contacts Directory
          </h1>
          <p className="text-sm text-muted-foreground">
            DataScope-enforced enterprise people directory with buying roles and company links.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadContacts()}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          {contactPerms.canExport && (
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
          {contactPerms.canCreate && (
            <Button
              size="sm"
              onClick={() => {
                setEditingContact(null);
                setFormOpen(true);
              }}
            >
              <Plus className="w-4 h-4 mr-1.5" /> Add Contact
            </Button>
          )}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Scoped Matching Contacts</p>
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
            <p className="text-xs text-muted-foreground">Primary Contacts</p>
            <p className="text-2xl font-bold mt-1 text-blue-600">
              {pageStats.primaryCount}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Decision Makers</p>
            <p className="text-2xl font-bold mt-1 text-purple-600">
              {pageStats.decisionMakers}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Search & Filter Panel */}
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
                  placeholder="Search full name, email, phone, or job title..."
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
                  {(Object.keys(COLUMN_LABELS) as ContactColumnKey[]).map((key) => (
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

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
            <AsyncCrmLookupSelect
              queryKeyPrefix="contacts-filter-companies"
              ariaLabel="Filter by company"
              placeholder="All Companies"
              searchPlaceholder="Search company..."
              value={companyId}
              fetchPage={async ({ page: p, limit: l, search: s }) => {
                const res = await getCompaniesPaginated({
                  page: p,
                  limit: l,
                  ...(s ? { search: s } : {}),
                });
                return {
                  items: res.data,
                  hasMore: Boolean(res.meta?.hasNextPage),
                };
              }}
              getOptionValue={(c) => c.id}
              getOptionLabel={(c) => c.name}
              onChange={(nextId) => {
                setCompanyId(nextId);
                if (nextId) setUnlinkedOnly(false);
                setPage(1);
              }}
            />

            <Select
              value={decisionRole}
              onChange={(e) => {
                setDecisionRole(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Decision Roles</option>
              {DECISION_ROLES.map((r) => (
                <option key={r} value={r}>
                  {formatEnumLabel(r)}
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
              {CONTACT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {formatEnumLabel(s)}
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

          <div className="flex flex-wrap items-center gap-5 pt-1">
            <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={primaryOnly}
                onChange={(e) => {
                  setPrimaryOnly(e.target.checked);
                  setPage(1);
                }}
                className="accent-primary"
              />
              Primary Contacts Only
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={unlinkedOnly}
                onChange={(e) => {
                  setUnlinkedOnly(e.target.checked);
                  if (e.target.checked) setCompanyId("");
                  setPage(1);
                }}
                className="accent-primary"
              />
              Contacts Without Company Only
            </label>
            {contactPerms.canAssign && (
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
                Unassigned Contacts Only
              </label>
            )}
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 flex items-center justify-between">
          <p className="text-sm text-destructive font-medium">{error}</p>
          <Button size="sm" variant="outline" onClick={() => void loadContacts()}>
            Retry
          </Button>
        </div>
      )}

      {/* Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/40 border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="py-3 px-4 font-semibold">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 hover:text-foreground"
                    onClick={() => handleSort("firstName")}
                  >
                    Contact Name <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                {visibleCols.company && <th className="py-3 px-4 font-semibold">Company</th>}
                {visibleCols.jobTitle && (
                  <th className="py-3 px-4 font-semibold">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-foreground"
                      onClick={() => handleSort("jobTitle")}
                    >
                      Job Title <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                )}
                {visibleCols.decisionRole && (
                  <th className="py-3 px-4 font-semibold">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-foreground"
                      onClick={() => handleSort("decisionRole")}
                    >
                      Buying Role <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                )}
                {visibleCols.emailPhone && (
                  <th className="py-3 px-4 font-semibold">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-foreground"
                      onClick={() => handleSort("email")}
                    >
                      Email / Phone <ArrowUpDown className="w-3 h-3" />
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
                    <td colSpan={10} className="py-4 px-4">
                      <div className="h-4 bg-muted rounded w-full" />
                    </td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 px-4 text-center">
                    <Users className="w-10 h-10 text-muted-foreground/50 mx-auto mb-2" />
                    <p className="text-sm font-medium text-foreground">
                      No contacts match your current filters or scope
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Try resetting filters or add a new contact record.
                    </p>
                    {contactPerms.canCreate && (
                      <Button
                        size="sm"
                        className="mt-3"
                        onClick={() => {
                          setEditingContact(null);
                          setFormOpen(true);
                        }}
                      >
                        <Plus className="w-4 h-4 mr-1" /> Create Contact
                      </Button>
                    )}
                  </td>
                </tr>
              ) : (
                rows.map((contact) => {
                  const fullName =
                    contact.fullName || `${contact.firstName} ${contact.lastName}`;
                  const ownerLabel = contact.ownerId
                    ? ownerMap.get(contact.ownerId) ||
                    contact.owner?.email ||
                    (contact.ownerId === user?.id ? "Me" : "Assigned")
                    : "Unassigned";

                  return (
                    <tr
                      key={contact.id}
                      className="hover:bg-muted/30 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/crm/contacts/${contact.id}`}
                            className="font-semibold text-foreground hover:text-primary hover:underline"
                          >
                            {fullName}
                          </Link>
                          {contact.isPrimaryContact && (
                            <Badge variant="success">Primary</Badge>
                          )}
                        </div>
                        {contact.department && (
                          <span className="text-xs text-muted-foreground block">
                            {contact.department}
                          </span>
                        )}
                      </td>
                      {visibleCols.company && (
                        <td className="py-3 px-4">
                          {contact.company ? (
                            contact.company.isDeleted ? (
                              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                                <Building2 className="w-3.5 h-3.5" />
                                {contact.company.name}
                                <Badge variant="secondary">Archived Co.</Badge>
                              </span>
                            ) : (
                              <Link
                                href={`/crm/companies/${contact.company.id}`}
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                              >
                                <Building2 className="w-3.5 h-3.5" />
                                {contact.company.name}
                              </Link>
                            )
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Independent
                            </span>
                          )}
                        </td>
                      )}
                      {visibleCols.jobTitle && (
                        <td className="py-3 px-4 text-muted-foreground">
                          {contact.jobTitle || "—"}
                        </td>
                      )}
                      {visibleCols.decisionRole && (
                        <td className="py-3 px-4">
                          <DecisionRoleBadge role={contact.decisionRole} />
                        </td>
                      )}
                      {visibleCols.emailPhone && (
                        <td className="py-3 px-4">
                          <div className="text-xs space-y-0.5">
                            <p className="text-foreground">{contact.email}</p>
                            <p className="text-muted-foreground">{contact.phone}</p>
                          </div>
                        </td>
                      )}
                      {visibleCols.status && (
                        <td className="py-3 px-4">
                          <CrmStatusBadge status={contact.status} />
                        </td>
                      )}
                      {visibleCols.owner && (
                        <td className="py-3 px-4">
                          {contact.ownerId ? (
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
                          {contact.updatedAt
                            ? new Date(contact.updatedAt).toLocaleDateString()
                            : "—"}
                        </td>
                      )}
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            href={`/crm/contacts/${contact.id}`}
                            title="View Contact 360"
                          >
                            <Button size="icon" variant="ghost" className="h-8 w-8">
                              <Eye className="w-4 h-4" />
                            </Button>
                          </Link>
                          {contactPerms.canEdit && (
                            <>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                onClick={() => {
                                  setEditingContact(contact);
                                  setFormOpen(true);
                                }}
                                title="Edit Contact"
                              >
                                <Edit2 className="w-4 h-4" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                onClick={() => setLinkTarget(contact)}
                                title="Link / Transfer Company"
                              >
                                <Link2 className="w-4 h-4" />
                              </Button>
                              {contact.companyId && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8"
                                  onClick={() => void handleUnlink(contact)}
                                  title="Unlink Company"
                                >
                                  <Link2Off className="w-4 h-4" />
                                </Button>
                              )}
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                onClick={() => setNoteTarget(contact)}
                                title="Add Note"
                              >
                                <StickyNote className="w-4 h-4" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                onClick={() => setActivityTarget(contact)}
                                title="Log Activity"
                              >
                                <Activity className="w-4 h-4" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                onClick={() => setDocTarget(contact)}
                                title="Upload Document"
                              >
                                <FileUp className="w-4 h-4" />
                              </Button>
                            </>
                          )}
                          {contactPerms.canAssign && (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8"
                              onClick={() => setAssignTarget(contact)}
                              title="Assign Owner"
                            >
                              <UserCheck className="w-4 h-4" />
                            </Button>
                          )}
                          {contactPerms.canDelete && (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={() => void handleDelete(contact)}
                              title="Soft Delete Contact"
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
            total scoped contacts)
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
      <ContactFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        initialData={editingContact}
        owners={owners}
        canAssign={contactPerms.canAssign}
        onSaved={async () => {
          await loadContacts();
        }}
      />

      {linkTarget && (
        <LinkCompanyModal
          isOpen={Boolean(linkTarget)}
          onClose={() => setLinkTarget(null)}
          contactName={`${linkTarget.firstName} ${linkTarget.lastName}`}
          currentCompanyId={linkTarget.companyId}
          currentIsPrimary={linkTarget.isPrimaryContact}
          currentJobTitle={linkTarget.jobTitle}
          currentDepartment={linkTarget.department}
          onSubmit={async (payload) => {
            await linkContactCompany(linkTarget.id, payload);
            await loadContacts();
          }}
        />
      )}

      {assignTarget && (
        <AssignOwnerModal
          isOpen={Boolean(assignTarget)}
          onClose={() => setAssignTarget(null)}
          entityLabel={`${assignTarget.firstName} ${assignTarget.lastName}`}
          currentOwnerId={assignTarget.ownerId}
          owners={owners}
          onSubmit={async (newOwnerId, reason) => {
            await assignContactOwner(assignTarget.id, newOwnerId, reason);
            await loadContacts();
          }}
        />
      )}

      {noteTarget && (
        <AddNoteModal
          isOpen={Boolean(noteTarget)}
          onClose={() => setNoteTarget(null)}
          entityLabel={`${noteTarget.firstName} ${noteTarget.lastName}`}
          activeNotesCount={noteTarget.notesCount ?? noteTarget.notes?.length ?? 0}
          onSubmit={async (content) => {
            await addContactNote(noteTarget.id, content);
            await loadContacts();
          }}
        />
      )}

      {activityTarget && (
        <LogActivityModal
          isOpen={Boolean(activityTarget)}
          onClose={() => setActivityTarget(null)}
          entityLabel={`${activityTarget.firstName} ${activityTarget.lastName}`}
          onSubmit={async (payload) => {
            await logContactActivity(activityTarget.id, payload);
            await loadContacts();
          }}
        />
      )}

      {docTarget && (
        <UploadDocumentModal
          isOpen={Boolean(docTarget)}
          onClose={() => setDocTarget(null)}
          entityLabel={`${docTarget.firstName} ${docTarget.lastName}`}
          activeDocsCount={docTarget.documentsCount ?? docTarget.documents?.length ?? 0}
          onSubmit={async (file, fileName) => {
            await uploadContactDocument(docTarget.id, file, fileName);
            await loadContacts();
          }}
        />
      )}

      <ConfirmActionModal
        isOpen={Boolean(confirmDeleteContact)}
        onClose={() => setConfirmDeleteContact(null)}
        onConfirm={executeDeleteContact}
        isPending={deletingContact}
        title="Delete Contact Record"
        description={
          confirmDeleteContact
            ? `Soft-delete contact "${confirmDeleteContact.firstName} ${confirmDeleteContact.lastName}"?`
            : ""
        }
        confirmLabel="Delete Contact"
      />
    </div>
  );
}

export default function ContactsPage() {
  return (
    <React.Suspense fallback={null}>
      <ContactsPageContent />
    </React.Suspense>
  );
}
