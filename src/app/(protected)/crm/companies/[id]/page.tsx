"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  Building2,
  Edit2,
  FileUp,
  Globe,
  Mail,
  MapPin,
  Phone,
  Plus,
  StickyNote,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ConfirmActionModal } from "@/components/ui/confirm-modal";
import { usePermissions } from "@/hooks/usePermissions";
import { useWorkspace } from "@/hooks/useWorkspace";
import { isCrmWorkspaceActive } from "@/lib/workspace/workspaceState";
import { toast } from "sonner";
import {
  addCompanyNote,
  assignCompanyOwner,
  deleteCompany,
  deleteCompanyActivity,
  deleteCompanyDocument,
  deleteCompanyNote,
  getCompanies,
  getCompanyActivities,
  getCompanyAssignableOwners,
  getCompanyAuditHistory,
  getCompanyById,
  getCompanyDocumentDownloadUrl,
  getCompanyRelated,
  logCompanyActivity,
  uploadCompanyDocument,
} from "@/features/crm/companies/companiesService";
import type {
  AddressInfo,
  AssignableOwner,
  AuditHistoryEntry,
  Company,
  CompanyRelatedSummary,
  CrmActivity,
} from "@/features/crm/companies/types";
import { CompanyFormModal } from "@/features/crm/companies/CompanyFormModal";
import { ContactFormModal } from "@/features/crm/contacts/ContactFormModal";
import {
  AddNoteModal,
  AssignOwnerModal,
  LogActivityModal,
  UploadDocumentModal,
} from "@/features/crm/components/CrmActionModals";
import {
  ActivitiesTimelinePanel,
  AuditHistoryPanel,
  DocumentsPanel,
  NotesPanel,
} from "@/features/crm/components/EntityTimelinePanels";
import {
  CompanyTierBadge,
  CrmStatusBadge,
  DecisionRoleBadge,
  formatCurrencyAmount,
  formatEnumLabel,
} from "@/features/crm/components/CrmStatusBadges";

function AddressBlock({ label, addr }: { label: string; addr?: AddressInfo | null }) {
  const parts = [addr?.street, addr?.city, addr?.state, addr?.postalCode, addr?.country]
    .filter(Boolean)
    .join(", ");
  return (
    <div className="rounded-lg border border-border bg-muted/20 p-3">
      <p className="text-xs font-semibold text-muted-foreground mb-1 flex items-center gap-1">
        <MapPin className="w-3.5 h-3.5" /> {label}
      </p>
      <p className="text-sm text-foreground">{parts || "Not specified"}</p>
    </div>
  );
}

export default function CompanyDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id || "";

  const {
    user,
    isAdmin,
    isSuperAdmin,
    companies: companyPerms,
    contacts: contactPerms,
    activities: activityPerms,
    canViewAuditHistory,
    canViewLeads,
    canViewDeals,
    canViewQuotations,
  } = usePermissions();
  const { effectiveWorkspace, canAccessCrmWorkspace, isResolvingWorkspace } =
    useWorkspace();
  const crmWorkspaceActive = isCrmWorkspaceActive({
    isSuperAdmin,
    canAccessCrmWorkspace,
    effectiveWorkspace,
  });
  const canQueryDetail =
    Boolean(user?.id) &&
    Boolean(id) &&
    crmWorkspaceActive &&
    (companyPerms.canView || isSuperAdmin);

  const [company, setCompany] = useState<Company | null>(null);
  const [related, setRelated] = useState<CompanyRelatedSummary | null>(null);
  const [activities, setActivities] = useState<CrmActivity[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditHistoryEntry[]>([]);
  const [owners, setOwners] = useState<AssignableOwner[]>([]);
  const [parentOptions, setParentOptions] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [addContactOpen, setAddContactOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [docOpen, setDocOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingCompany, setDeletingCompany] = useState(false);

  const loadAll = useCallback(async () => {
    if (!user?.id || !canQueryDetail) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const canLoadActs = isSuperAdmin || activityPerms.canView;
      const [compData, relData, actData, ownersData, companiesList] =
        await Promise.all([
          getCompanyById(id),
          getCompanyRelated(id).catch(() => null),
          canLoadActs
            ? getCompanyActivities(id, 1, 50).catch(() => ({
                data: [] as CrmActivity[],
              }))
            : Promise.resolve({ data: [] as CrmActivity[] }),
          getCompanyAssignableOwners(),
          getCompanies({ limit: 100 }).catch(() => [] as Company[]),
        ]);
      setCompany(compData);
      setRelated(relData);
      setActivities(actData.data);
      setOwners(ownersData);
      setParentOptions(companiesList);

      if (canViewAuditHistory) {
        const logs = await getCompanyAuditHistory(id).catch(() => [] as AuditHistoryEntry[]);
        setAuditLogs(logs);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load Company 360 record or access restricted by DataScope.",
      );
    } finally {
      setLoading(false);
    }
  }, [
    id,
    canQueryDetail,
    user?.id,
    isSuperAdmin,
    activityPerms.canView,
    canViewAuditHistory,
  ]);

  useEffect(() => {
    setCompany(null);
    setRelated(null);
    setActivities([]);
    setAuditLogs([]);
    setOwners([]);
    setParentOptions([]);
    setError(null);
  }, [user?.id, id, crmWorkspaceActive]);

  useEffect(() => {
    let active = true;
    if (!canQueryDetail) {
      setCompany(null);
      setRelated(null);
      setActivities([]);
      setAuditLogs([]);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const canLoadActs = isSuperAdmin || activityPerms.canView;
    Promise.all([
      getCompanyById(id),
      getCompanyRelated(id).catch(() => null),
      canLoadActs
        ? getCompanyActivities(id, 1, 50).catch(() => ({
            data: [] as CrmActivity[],
          }))
        : Promise.resolve({ data: [] as CrmActivity[] }),
      getCompanyAssignableOwners(),
      getCompanies({ limit: 100 }).catch(() => [] as Company[]),
    ])
      .then(async ([compData, relData, actData, ownersData, companiesList]) => {
        if (!active) return;
        setCompany(compData);
        setRelated(relData);
        setActivities(actData.data);
        setOwners(ownersData);
        setParentOptions(companiesList);
        if (canViewAuditHistory) {
          const logs = await getCompanyAuditHistory(id).catch(
            () => [] as AuditHistoryEntry[],
          );
          if (active) setAuditLogs(logs);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load Company 360 record or access restricted by DataScope.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    id,
    canQueryDetail,
    user?.id,
    isSuperAdmin,
    activityPerms.canView,
    canViewAuditHistory,
  ]);

  const handleDownloadDoc = async (docId: string) => {
    try {
      const url = await getCompanyDocumentDownloadUrl(id, docId);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate download link.");
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    try {
      await deleteCompanyNote(id, noteId);
      setCompany((prev) =>
        prev
          ? {
              ...prev,
              notes: (prev.notes || []).filter((n) => n.id !== noteId),
            }
          : prev,
      );
      toast.success("Note removed.");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete note.");
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    try {
      await deleteCompanyDocument(id, docId);
      setCompany((prev) =>
        prev
          ? {
              ...prev,
              documents: (prev.documents || []).filter((d) => d.id !== docId),
            }
          : prev,
      );
      toast.success("Document removed.");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete document.");
    }
  };

  const handleDeleteActivity = async (activityId: string) => {
    try {
      await deleteCompanyActivity(id, activityId);
      toast.success("Activity deleted.");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete activity.");
    }
  };

  const handleDeleteCompany = () => {
    if (!company) return;
    setConfirmDeleteOpen(true);
  };

  const executeDeleteCompany = async () => {
    if (!company || deletingCompany) return;
    setDeletingCompany(true);
    try {
      await deleteCompany(company.id);
      toast.success("Company archived.");
      setConfirmDeleteOpen(false);
      router.push("/crm/companies");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete company.");
    } finally {
      setDeletingCompany(false);
    }
  };

  if (!crmWorkspaceActive && (isResolvingWorkspace || canAccessCrmWorkspace)) {
    return (
      <Card className="p-6 text-xs text-muted-foreground">
        Preparing CRM Company 360 workspace…
      </Card>
    );
  }

  if (!crmWorkspaceActive || (!companyPerms.canView && !isSuperAdmin)) {
    return (
      <Card className="p-6">
        <CardTitle className="text-base">Access Restricted</CardTitle>
        <p className="text-xs text-muted-foreground mt-1">
          You require active CRM workspace access and <code>companies.view</code> permission to view this company.
        </p>
      </Card>
    );
  }

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-10 bg-muted rounded w-64" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="h-48 bg-muted rounded-xl" />
          <div className="h-48 bg-muted rounded-xl lg:col-span-2" />
        </div>
      </div>
    );
  }

  if (error || !company) {
    return (
      <Card>
        <CardContent className="p-8 text-center space-y-3">
          <Building2 className="w-10 h-10 text-destructive/70 mx-auto" />
          <h2 className="text-lg font-semibold">Company 360 Unavailable</h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            {error || "This company does not exist or is outside your DataScope."}
          </p>
          <div className="flex justify-center gap-2">
            <Link href="/crm/companies">
              <Button variant="outline">
                <ArrowLeft className="w-4 h-4 mr-1.5" /> Back to Companies
              </Button>
            </Link>
            <Button onClick={() => void loadAll()}>Retry</Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const ownerDisplay = company.ownerId
    ? owners.find((o) => (o.userId || o.id) === company.ownerId)?.name ||
      company.owner?.email ||
      company.ownerId
    : "Unassigned";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            href="/crm/companies"
            className="inline-flex items-center text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back to Companies Directory
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-foreground">{company.name}</h1>
            <CrmStatusBadge status={company.status} />
            <CompanyTierBadge tier={company.tier} />
            <Badge variant="outline">{formatEnumLabel(company.type)}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {company.legalName ? `${company.legalName} • ` : ""}
            {formatEnumLabel(company.industry)} • Owner: {ownerDisplay}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {companyPerms.canEdit && (
            <>
              <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
                <Edit2 className="w-4 h-4 mr-1.5" /> Edit
              </Button>
              <Button size="sm" variant="outline" onClick={() => setNoteOpen(true)}>
                <StickyNote className="w-4 h-4 mr-1.5" /> Note
              </Button>
              <Button size="sm" variant="outline" onClick={() => setActivityOpen(true)}>
                <Activity className="w-4 h-4 mr-1.5" /> Log Activity
              </Button>
              <Button size="sm" variant="outline" onClick={() => setDocOpen(true)}>
                <FileUp className="w-4 h-4 mr-1.5" /> Document
              </Button>
            </>
          )}
          {companyPerms.canAssign && (
            <Button size="sm" variant="outline" onClick={() => setAssignOpen(true)}>
              <UserCheck className="w-4 h-4 mr-1.5" /> Assign Owner
            </Button>
          )}
          {companyPerms.canDelete && (
            <Button size="sm" variant="destructive" onClick={() => void handleDeleteCompany()}>
              <Trash2 className="w-4 h-4 mr-1.5" /> Delete
            </Button>
          )}
        </div>
      </div>

      {/* Overview Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Account Profile & Financials</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Annual Revenue</span>
              <span className="font-semibold">
                {formatCurrencyAmount(company.annualRevenue, company.currency)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Headcount / Size</span>
              <span className="font-medium">
                {company.employeeCount ?? "—"}
                {company.employeeCountRange || company.size
                  ? ` (${company.employeeCountRange || company.size})`
                  : ""}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Registration #</span>
              <span className="font-mono text-xs">{company.registrationNumber || "—"}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Tax ID</span>
              <span className="font-mono text-xs">{company.taxId || "—"}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Parent Company</span>
              {company.parentCompany ? (
                <Link
                  href={`/crm/companies/${company.parentCompany.id}`}
                  className="text-primary hover:underline font-medium"
                >
                  {company.parentCompany.name}
                </Link>
              ) : (
                <span>Standalone / HQ</span>
              )}
            </div>
            {company.tags && company.tags.length > 0 && (
              <div className="pt-2 border-t border-border flex flex-wrap gap-1.5">
                {company.tags.map((t) => (
                  <Badge key={t} variant="secondary">
                    #{t}
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Contact Channels & Socials</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-muted-foreground" />
              {company.website ? (
                <a
                  href={company.website}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary hover:underline truncate"
                >
                  {company.website}
                </a>
              ) : (
                <span>{company.domain || "No domain listed"}</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-muted-foreground" />
              <span>{company.email || "No email"}</span>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-muted-foreground" />
              <span>{company.phone || "No phone"}</span>
            </div>

            {company.additionalPhones && company.additionalPhones.length > 0 && (
              <div className="pt-2 border-t border-border space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">Additional Phones</p>
                {company.additionalPhones.map((p, i) => (
                  <p key={i} className="text-xs">
                    <span className="font-medium">{p.label}:</span> {p.value}
                  </p>
                ))}
              </div>
            )}

            {company.additionalEmails && company.additionalEmails.length > 0 && (
              <div className="pt-2 border-t border-border space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">Additional Emails</p>
                {company.additionalEmails.map((em, i) => (
                  <p key={i} className="text-xs">
                    <span className="font-medium">{em.label}:</span> {em.value}
                  </p>
                ))}
              </div>
            )}

            {company.socialLinks &&
              Object.values(company.socialLinks).some((v) => Boolean(v)) && (
                <div className="pt-2 border-t border-border flex flex-wrap gap-2">
                  {Object.entries(company.socialLinks).map(([k, val]) =>
                    typeof val === "string" && val ? (
                      <a
                        key={k}
                        href={val}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs px-2 py-1 rounded bg-muted hover:bg-muted/80 font-medium capitalize"
                      >
                        {k}
                      </a>
                    ) : null,
                  )}
                </div>
              )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Addresses</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <AddressBlock label="HQ Address" addr={company.address} />
            <AddressBlock label="Billing Address" addr={company.billingAddress} />
            <AddressBlock label="Shipping Address" addr={company.shippingAddress} />
          </CardContent>
        </Card>
      </div>

      {/* Primary Contact Highlight + Linked Contacts */}
      {(isSuperAdmin || contactPerms.canView) && (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="w-4 h-4 text-primary" />
            Company Contacts ({related?.contacts.length ?? 0})
          </CardTitle>
          {contactPerms.canCreate && (
            <Button size="sm" variant="outline" onClick={() => setAddContactOpen(true)}>
              <Plus className="w-3.5 h-3.5 mr-1" /> Add Contact to Company
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {(related?.primaryContact || company.primaryContact) && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant="success">Primary Point of Contact</Badge>
                  <Link
                    href={`/crm/contacts/${(related?.primaryContact || company.primaryContact)!.id}`}
                    className="font-semibold text-sm text-foreground hover:text-primary hover:underline"
                  >
                    {(related?.primaryContact || company.primaryContact)!.firstName}{" "}
                    {(related?.primaryContact || company.primaryContact)!.lastName}
                  </Link>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {(related?.primaryContact || company.primaryContact)!.jobTitle || "Key POC"} •{" "}
                  {(related?.primaryContact || company.primaryContact)!.email} •{" "}
                  {(related?.primaryContact || company.primaryContact)!.phone}
                </p>
              </div>
              <Link href={`/crm/contacts/${(related?.primaryContact || company.primaryContact)!.id}`}>
                <Button size="sm" variant="outline">
                  View Contact 360
                </Button>
              </Link>
            </div>
          )}

          {!related?.contacts?.length ? (
            <p className="text-sm text-muted-foreground py-3 text-center">
              No scoped contacts linked to this company.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase text-muted-foreground border-b border-border">
                  <tr>
                    <th className="py-2 px-3">Name</th>
                    <th className="py-2 px-3">Title</th>
                    <th className="py-2 px-3">Buying Role</th>
                    <th className="py-2 px-3">Email & Phone</th>
                    <th className="py-2 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {related.contacts.map((c) => (
                    <tr key={c.id} className="hover:bg-muted/20">
                      <td className="py-2.5 px-3">
                        <Link
                          href={`/crm/contacts/${c.id}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {c.fullName || `${c.firstName} ${c.lastName}`}
                        </Link>
                        {c.isPrimaryContact && (
                          <Badge variant="success" className="ml-2">
                            Primary
                          </Badge>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground">
                        {c.jobTitle || "—"}
                      </td>
                      <td className="py-2.5 px-3">
                        <DecisionRoleBadge role={c.decisionRole} />
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        <div>{c.email}</div>
                        <div className="text-muted-foreground">{c.phone}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <CrmStatusBadge status={c.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
      )}

      {/* Related Pipeline: Leads, Deals, Quotations (RBAC & Financial Scope Enforced) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {canViewLeads && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                Related Leads ({related?.leads.length ?? 0})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {!related?.leads.length ? (
                <p className="text-xs text-muted-foreground">No scoped leads linked.</p>
              ) : (
                related.leads.map((l) => (
                  <div key={l.id} className="rounded-lg border border-border p-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        {[l.firstName, l.lastName].filter(Boolean).join(" ") ||
                          l.companyName ||
                          l.email ||
                          l.phone ||
                          "Untitled Lead"}
                      </span>
                      <CrmStatusBadge status={l.status} />
                    </div>
                    <p className="text-muted-foreground">
                      {l.email || l.phone || "No contact info"}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}

        {canViewDeals && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                Related Deals ({related?.deals.length ?? 0})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {!related?.deals.length ? (
                <p className="text-xs text-muted-foreground">No scoped deals found.</p>
              ) : (
                related.deals.map((d) => (
                  <Link
                    key={d.id}
                    href={`/crm/deals/${d.id}`}
                    className="block rounded-lg border border-border p-2.5 text-xs space-y-1 hover:border-primary/40 hover:bg-muted/20 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate text-primary hover:underline">{d.title}</span>
                      <CrmStatusBadge status={d.status} />
                    </div>
                    <p className="text-muted-foreground">
                      {formatEnumLabel(d.stage)} •{" "}
                      {related.financialDataHidden
                        ? "Restricted"
                        : formatCurrencyAmount(d.amount, d.currency)}
                    </p>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        )}

        {canViewQuotations && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                Related Quotations ({related?.quotations.length ?? 0})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {!related?.quotations.length ? (
                <p className="text-xs text-muted-foreground">No scoped quotations found.</p>
              ) : (
                related.quotations.map((q) => (
                  <div key={q.id} className="rounded-lg border border-border p-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">
                        {q.quoteNumber} — {q.title}
                      </span>
                      <CrmStatusBadge status={q.status} />
                    </div>
                    <p className="text-muted-foreground">
                      {related.financialDataHidden
                        ? "Restricted"
                        : formatCurrencyAmount(q.grandTotal, q.currency)}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Notes, Documents, Activity Timeline & Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <NotesPanel
          notes={company.notes}
          canEdit={companyPerms.canEdit}
          canDelete={companyPerms.canDelete}
          onAddNote={() => setNoteOpen(true)}
          onDeleteNote={(noteId) => void handleDeleteNote(noteId)}
        />
        <DocumentsPanel
          documents={company.documents}
          canEdit={companyPerms.canEdit}
          canDelete={companyPerms.canDelete}
          onUpload={() => setDocOpen(true)}
          onDownload={(docId) => void handleDownloadDoc(docId)}
          onDelete={(docId) => void handleDeleteDoc(docId)}
        />
      </div>

      <ActivitiesTimelinePanel
        activities={activities}
        canEdit={companyPerms.canEdit}
        canDeleteActivity={companyPerms.canDelete}
        currentUserId={user?.id}
        isAdminUser={isAdmin || isSuperAdmin}
        onLogActivity={() => setActivityOpen(true)}
        onDeleteActivity={(actId) => void handleDeleteActivity(actId)}
      />

      {canViewAuditHistory && <AuditHistoryPanel entries={auditLogs} />}

      {/* Action Modals */}
      <CompanyFormModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        initialData={company}
        companies={parentOptions}
        owners={owners}
        canAssign={companyPerms.canAssign}
        onSaved={async () => {
          await loadAll();
        }}
      />

      <ContactFormModal
        isOpen={addContactOpen}
        onClose={() => setAddContactOpen(false)}
        defaultCompanyId={company.id}
        companies={parentOptions}
        owners={owners}
        canAssign={contactPerms.canAssign}
        onSaved={async () => {
          await loadAll();
        }}
      />

      <AssignOwnerModal
        isOpen={assignOpen}
        onClose={() => setAssignOpen(false)}
        entityLabel={company.name}
        currentOwnerId={company.ownerId}
        owners={owners}
        onSubmit={async (newOwnerId, reason) => {
          await assignCompanyOwner(company.id, newOwnerId, reason);
          await loadAll();
        }}
      />

      <AddNoteModal
        isOpen={noteOpen}
        onClose={() => setNoteOpen(false)}
        entityLabel={company.name}
        activeNotesCount={company.notes?.length ?? company.notesCount ?? 0}
        onSubmit={async (content) => {
          await addCompanyNote(company.id, content);
          await loadAll();
        }}
      />

      <LogActivityModal
        isOpen={activityOpen}
        onClose={() => setActivityOpen(false)}
        entityLabel={company.name}
        onSubmit={async (payload) => {
          await logCompanyActivity(company.id, payload);
          await loadAll();
        }}
      />

      <UploadDocumentModal
        isOpen={docOpen}
        onClose={() => setDocOpen(false)}
        entityLabel={company.name}
        activeDocsCount={company.documents?.length ?? company.documentsCount ?? 0}
        onSubmit={async (file, fileName) => {
          await uploadCompanyDocument(company.id, file, fileName);
          await loadAll();
        }}
      />

      <ConfirmActionModal
        isOpen={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={executeDeleteCompany}
        isPending={deletingCompany}
        title="Archive Company Account"
        description={`Soft-delete "${company.name}"? Linked historical contacts will be retained and primary contact flags cleared.`}
        confirmLabel="Archive Company"
      />
    </div>
  );
}
