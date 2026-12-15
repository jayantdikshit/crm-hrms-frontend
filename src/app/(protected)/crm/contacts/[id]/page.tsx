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
  Link2,
  Link2Off,
  Mail,
  MapPin,
  Phone,
  StickyNote,
  Trash2,
  User,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ConfirmActionModal } from "@/components/ui/confirm-modal";
import { usePermissions } from "@/hooks/usePermissions";
import { useWorkspace } from "@/hooks/useWorkspace";
import { isCrmWorkspaceActive } from "@/lib/workspace/workspaceState";
import { toast } from "sonner";
import { getCompanies } from "@/features/crm/companies/companiesService";
import type {
  AssignableOwner,
  AuditHistoryEntry,
  Company,
  CrmActivity,
} from "@/features/crm/companies/types";
import {
  addContactNote,
  assignContactOwner,
  deleteContact,
  deleteContactActivity,
  deleteContactDocument,
  deleteContactNote,
  getContactActivities,
  getContactAssignableOwners,
  getContactAuditHistory,
  getContactById,
  getContactDocumentDownloadUrl,
  getContactRelated,
  linkContactCompany,
  logContactActivity,
  unlinkContactCompany,
  uploadContactDocument,
} from "@/features/crm/contacts/contactsService";
import type { Contact, ContactRelatedSummary } from "@/features/crm/contacts/types";
import { ContactFormModal } from "@/features/crm/contacts/ContactFormModal";
import {
  AddNoteModal,
  AssignOwnerModal,
  LinkCompanyModal,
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
  CrmStatusBadge,
  DecisionRoleBadge,
  formatCurrencyAmount,
  formatEnumLabel,
} from "@/features/crm/components/CrmStatusBadges";

export default function ContactDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id || "";

  const {
    user,
    isAdmin,
    isSuperAdmin,
    contacts: contactPerms,
    companies: companyPerms,
    activities: activityPerms,
    canViewAuditHistory,
    canViewLeads,
    canViewDeals,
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
    (contactPerms.canView || isSuperAdmin);

  const [contact, setContact] = useState<Contact | null>(null);
  const [related, setRelated] = useState<ContactRelatedSummary | null>(null);
  const [activities, setActivities] = useState<CrmActivity[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditHistoryEntry[]>([]);
  const [owners, setOwners] = useState<AssignableOwner[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [docOpen, setDocOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingContact, setDeletingContact] = useState(false);

  const loadAll = useCallback(async () => {
    if (!user?.id || !canQueryDetail) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const canLoadActs = isSuperAdmin || activityPerms.canView;
      const canLoadCompanies = isSuperAdmin || companyPerms.canView;
      const [contactData, relData, actData, ownersData, companiesData] =
        await Promise.all([
          getContactById(id),
          getContactRelated(id).catch(() => null),
          canLoadActs
            ? getContactActivities(id, 1, 50).catch(() => ({
                data: [] as CrmActivity[],
              }))
            : Promise.resolve({ data: [] as CrmActivity[] }),
          getContactAssignableOwners(),
          canLoadCompanies
            ? getCompanies({ limit: 100 }).catch(() => [] as Company[])
            : Promise.resolve([] as Company[]),
        ]);
      setContact(contactData);
      setRelated(relData);
      setActivities(actData.data);
      setOwners(ownersData);
      setCompanies(companiesData);

      if (canViewAuditHistory) {
        const logs = await getContactAuditHistory(id).catch(() => [] as AuditHistoryEntry[]);
        setAuditLogs(logs);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load Contact 360 record or access restricted by DataScope.",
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
    companyPerms.canView,
    canViewAuditHistory,
  ]);

  useEffect(() => {
    setContact(null);
    setRelated(null);
    setActivities([]);
    setAuditLogs([]);
    setOwners([]);
    setCompanies([]);
    setError(null);
  }, [user?.id, id, crmWorkspaceActive]);

  useEffect(() => {
    let active = true;
    if (!canQueryDetail) {
      setContact(null);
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
    const canLoadCompanies = isSuperAdmin || companyPerms.canView;
    Promise.all([
      getContactById(id),
      getContactRelated(id).catch(() => null),
      canLoadActs
        ? getContactActivities(id, 1, 50).catch(() => ({
            data: [] as CrmActivity[],
          }))
        : Promise.resolve({ data: [] as CrmActivity[] }),
      getContactAssignableOwners(),
      canLoadCompanies
        ? getCompanies({ limit: 100 }).catch(() => [] as Company[])
        : Promise.resolve([] as Company[]),
    ])
      .then(async ([contactData, relData, actData, ownersData, companiesData]) => {
        if (!active) return;
        setContact(contactData);
        setRelated(relData);
        setActivities(actData.data);
        setOwners(ownersData);
        setCompanies(companiesData);
        if (canViewAuditHistory) {
          const logs = await getContactAuditHistory(id).catch(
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
            : "Unable to load Contact 360 record or access restricted by DataScope.",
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
    companyPerms.canView,
    canViewAuditHistory,
  ]);

  const handleUnlink = async () => {
    if (!contact) return;
    try {
      await unlinkContactCompany(contact.id);
      toast.success("Contact unlinked from company.");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to unlink company.");
    }
  };

  const handleDownloadDoc = async (docId: string) => {
    try {
      const url = await getContactDocumentDownloadUrl(id, docId);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to get download URL.");
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    try {
      await deleteContactNote(id, noteId);
      setContact((prev) =>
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
      await deleteContactDocument(id, docId);
      setContact((prev) =>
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
      await deleteContactActivity(id, activityId);
      toast.success("Activity deleted.");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete activity.");
    }
  };

  const handleDeleteContact = () => {
    if (!contact) return;
    setConfirmDeleteOpen(true);
  };

  const executeDeleteContact = async () => {
    if (!contact || deletingContact) return;
    setDeletingContact(true);
    try {
      await deleteContact(contact.id);
      toast.success("Contact deleted.");
      setConfirmDeleteOpen(false);
      router.push("/crm/contacts");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete contact.");
    } finally {
      setDeletingContact(false);
    }
  };

  if (!crmWorkspaceActive && (isResolvingWorkspace || canAccessCrmWorkspace)) {
    return (
      <Card className="p-6 text-xs text-muted-foreground">
        Preparing CRM Contact 360 workspace…
      </Card>
    );
  }

  if (!crmWorkspaceActive || (!contactPerms.canView && !isSuperAdmin)) {
    return (
      <Card className="p-6">
        <CardTitle className="text-base">Access Restricted</CardTitle>
        <p className="text-xs text-muted-foreground mt-1">
          You require active CRM workspace access and <code>contacts.view</code> permission to view this contact.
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

  if (error || !contact) {
    return (
      <Card>
        <CardContent className="p-8 text-center space-y-3">
          <User className="w-10 h-10 text-destructive/70 mx-auto" />
          <h2 className="text-lg font-semibold">Contact 360 Unavailable</h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            {error || "This contact does not exist or is outside your DataScope."}
          </p>
          <div className="flex justify-center gap-2">
            <Link href="/crm/contacts">
              <Button variant="outline">
                <ArrowLeft className="w-4 h-4 mr-1.5" /> Back to Contacts
              </Button>
            </Link>
            <Button onClick={() => void loadAll()}>Retry</Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const fullName = contact.fullName || `${contact.firstName} ${contact.lastName}`;
  const ownerDisplay = contact.ownerId
    ? owners.find((o) => (o.userId || o.id) === contact.ownerId)?.name ||
      contact.owner?.email ||
      contact.ownerId
    : "Unassigned";

  const addressParts = [
    contact.address?.street,
    contact.address?.city,
    contact.address?.state,
    contact.address?.postalCode,
    contact.address?.country,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            href="/crm/contacts"
            className="inline-flex items-center text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back to Contacts Directory
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-foreground">{fullName}</h1>
            <CrmStatusBadge status={contact.status} />
            <DecisionRoleBadge role={contact.decisionRole} />
            {contact.isPrimaryContact && (
              <Badge variant="success">Primary Contact</Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {contact.jobTitle || "No title"}
            {contact.department ? ` • ${contact.department}` : ""} • Owner:{" "}
            {ownerDisplay}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {contactPerms.canEdit && (
            <>
              <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
                <Edit2 className="w-4 h-4 mr-1.5" /> Edit
              </Button>
              <Button size="sm" variant="outline" onClick={() => setLinkOpen(true)}>
                <Link2 className="w-4 h-4 mr-1.5" />{" "}
                {contact.companyId ? "Change Company" : "Link Company"}
              </Button>
              {contact.companyId && (
                <Button size="sm" variant="outline" onClick={() => void handleUnlink()}>
                  <Link2Off className="w-4 h-4 mr-1.5" /> Unlink
                </Button>
              )}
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
          {contactPerms.canAssign && (
            <Button size="sm" variant="outline" onClick={() => setAssignOpen(true)}>
              <UserCheck className="w-4 h-4 mr-1.5" /> Assign Owner
            </Button>
          )}
          {contactPerms.canDelete && (
            <Button size="sm" variant="destructive" onClick={() => void handleDeleteContact()}>
              <Trash2 className="w-4 h-4 mr-1.5" /> Delete
            </Button>
          )}
        </div>
      </div>

      {/* Top 3-column Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Contact Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-muted-foreground" />
              <span>{contact.email}</span>
            </div>
            {contact.alternateEmail && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Mail className="w-3.5 h-3.5" /> Alt: {contact.alternateEmail}
              </div>
            )}
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-muted-foreground" />
              <span>{contact.phone}</span>
            </div>
            {contact.mobilePhone && (
              <p className="text-xs text-muted-foreground">Mobile: {contact.mobilePhone}</p>
            )}
            {contact.workPhone && (
              <p className="text-xs text-muted-foreground">Work: {contact.workPhone}</p>
            )}

            {contact.additionalPhones && contact.additionalPhones.length > 0 && (
              <div className="pt-2 border-t border-border space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">Additional Phones</p>
                {contact.additionalPhones.map((p, i) => (
                  <p key={i} className="text-xs">
                    <span className="font-medium">{p.label}:</span> {p.value}
                  </p>
                ))}
              </div>
            )}

            {contact.additionalEmails && contact.additionalEmails.length > 0 && (
              <div className="pt-2 border-t border-border space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">Additional Emails</p>
                {contact.additionalEmails.map((em, i) => (
                  <p key={i} className="text-xs">
                    <span className="font-medium">{em.label}:</span> {em.value}
                  </p>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Company Association & Lineage</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {contact.company ? (
              <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Building2 className="w-4 h-4 text-primary" />
                    {contact.company.isDeleted ? (
                      <span>{contact.company.name}</span>
                    ) : (
                      <Link
                        href={`/crm/companies/${contact.company.id}`}
                        className="text-primary hover:underline"
                      >
                        {contact.company.name}
                      </Link>
                    )}
                  </span>
                  {contact.company.isDeleted && (
                    <Badge variant="secondary">Archived</Badge>
                  )}
                </div>
                {contact.company.domain && (
                  <p className="text-xs text-muted-foreground">{contact.company.domain}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  {contact.isPrimaryContact
                    ? "Designated as Primary Contact for this company."
                    : "Standard committee stakeholder."}
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-border p-4 text-center space-y-2">
                <p className="text-xs text-muted-foreground">
                  This contact is not currently linked to any company.
                </p>
                {contactPerms.canEdit && (
                  <Button size="sm" variant="outline" onClick={() => setLinkOpen(true)}>
                    <Link2 className="w-3.5 h-3.5 mr-1" /> Link to Company
                  </Button>
                )}
              </div>
            )}

            <div className="flex justify-between gap-2 text-xs pt-1">
              <span className="text-muted-foreground">Converted Lead ID</span>
              <span className="font-mono">{contact.leadId || "Direct Entry"}</span>
            </div>

            {contact.tags && contact.tags.length > 0 && (
              <div className="pt-2 border-t border-border flex flex-wrap gap-1.5">
                {contact.tags.map((t) => (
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
            <CardTitle className="text-base">Address & Social Profiles</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="rounded-lg border border-border bg-muted/20 p-3">
              <p className="text-xs font-semibold text-muted-foreground mb-1 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" /> Mailing Address
              </p>
              <p className="text-sm">{addressParts || "No mailing address recorded"}</p>
            </div>

            {contact.socialLinks &&
            Object.values(contact.socialLinks).some((v) => Boolean(v)) ? (
              <div className="flex flex-wrap gap-2">
                {Object.entries(contact.socialLinks).map(([k, val]) =>
                  typeof val === "string" && val ? (
                    <a
                      key={k}
                      href={val}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs px-2.5 py-1 rounded bg-muted hover:bg-muted/80 font-medium capitalize"
                    >
                      {k}
                    </a>
                  ) : null,
                )}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No social profiles attached.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Related Leads & Deals */}
      {(canViewLeads || canViewDeals) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {canViewLeads && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  Related Leads ({related?.leads.length ?? 0})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {!related?.leads.length ? (
                  <p className="text-xs text-muted-foreground">
                    No matching scoped leads found.
                  </p>
                ) : (
                  related.leads.map((l) => (
                    <div
                      key={l.id}
                      className="rounded-lg border border-border p-2.5 text-xs flex items-center justify-between"
                    >
                      <div>
                        <p className="font-semibold">
                          {l.firstName} {l.lastName}
                        </p>
                        <p className="text-muted-foreground">
                          Source: {formatEnumLabel(l.source)} • {l.email}
                        </p>
                      </div>
                      <CrmStatusBadge status={l.status} />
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
                  <p className="text-xs text-muted-foreground">
                    No matching scoped deals found.
                  </p>
                ) : (
                  related.deals.map((d) => (
                    <Link
                      key={d.id}
                      href={`/crm/deals/${d.id}`}
                      className="rounded-lg border border-border p-2.5 text-xs flex items-center justify-between gap-2 hover:border-primary/40 hover:bg-muted/20 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold truncate text-primary hover:underline">{d.title}</p>
                        <p className="text-muted-foreground">
                          {formatEnumLabel(d.stage)} •{" "}
                          {related.financialDataHidden
                            ? "Restricted"
                            : formatCurrencyAmount(d.amount, d.currency)}
                        </p>
                      </div>
                      <CrmStatusBadge status={d.status} />
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Notes, Documents, Activity Timeline, Audit History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <NotesPanel
          notes={contact.notes}
          canEdit={contactPerms.canEdit}
          canDelete={contactPerms.canDelete}
          onAddNote={() => setNoteOpen(true)}
          onDeleteNote={(noteId) => void handleDeleteNote(noteId)}
        />
        <DocumentsPanel
          documents={contact.documents}
          canEdit={contactPerms.canEdit}
          canDelete={contactPerms.canDelete}
          onUpload={() => setDocOpen(true)}
          onDownload={(docId) => void handleDownloadDoc(docId)}
          onDelete={(docId) => void handleDeleteDoc(docId)}
        />
      </div>

      <ActivitiesTimelinePanel
        activities={activities}
        canEdit={contactPerms.canEdit}
        canDeleteActivity={contactPerms.canDelete}
        currentUserId={user?.id}
        isAdminUser={isAdmin || isSuperAdmin}
        onLogActivity={() => setActivityOpen(true)}
        onDeleteActivity={(actId) => void handleDeleteActivity(actId)}
      />

      {canViewAuditHistory && <AuditHistoryPanel entries={auditLogs} />}

      {/* Modals */}
      <ContactFormModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        initialData={contact}
        companies={companies}
        owners={owners}
        canAssign={contactPerms.canAssign}
        onSaved={async () => {
          await loadAll();
        }}
      />

      <LinkCompanyModal
        isOpen={linkOpen}
        onClose={() => setLinkOpen(false)}
        contactName={fullName}
        currentCompanyId={contact.companyId}
        currentIsPrimary={contact.isPrimaryContact}
        currentJobTitle={contact.jobTitle}
        currentDepartment={contact.department}
        companies={companies}
        onSubmit={async (payload) => {
          await linkContactCompany(contact.id, payload);
          await loadAll();
        }}
      />

      <AssignOwnerModal
        isOpen={assignOpen}
        onClose={() => setAssignOpen(false)}
        entityLabel={fullName}
        currentOwnerId={contact.ownerId}
        owners={owners}
        onSubmit={async (newOwnerId, reason) => {
          await assignContactOwner(contact.id, newOwnerId, reason);
          await loadAll();
        }}
      />

      <AddNoteModal
        isOpen={noteOpen}
        onClose={() => setNoteOpen(false)}
        entityLabel={fullName}
        activeNotesCount={contact.notes?.length ?? contact.notesCount ?? 0}
        onSubmit={async (content) => {
          await addContactNote(contact.id, content);
          await loadAll();
        }}
      />

      <LogActivityModal
        isOpen={activityOpen}
        onClose={() => setActivityOpen(false)}
        entityLabel={fullName}
        onSubmit={async (payload) => {
          await logContactActivity(contact.id, payload);
          await loadAll();
        }}
      />

      <UploadDocumentModal
        isOpen={docOpen}
        onClose={() => setDocOpen(false)}
        entityLabel={fullName}
        activeDocsCount={contact.documents?.length ?? contact.documentsCount ?? 0}
        onSubmit={async (file, fileName) => {
          await uploadContactDocument(contact.id, file, fileName);
          await loadAll();
        }}
      />

      <ConfirmActionModal
        isOpen={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={executeDeleteContact}
        isPending={deletingContact}
        title="Delete Contact Record"
        description={`Soft-delete contact "${contact.firstName} ${contact.lastName}"?`}
        confirmLabel="Delete Contact"
      />
    </div>
  );
}
