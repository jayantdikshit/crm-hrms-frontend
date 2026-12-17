"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRightLeft,
  Building,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FileText,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Sparkles,
  Trash2,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmActionModal } from "@/components/ui/confirm-modal";
import { useAuth } from "@/hooks/useAuth";
import { getErrorMessage } from "@/lib/error/apiError";
import { getCompaniesPaginated } from "@/features/crm/companies/companiesService";
import type { AuditHistoryEntry, CrmActivity } from "@/features/crm/companies/types";
import {
  deleteActivity,
  getUnifiedEntityTimeline,
} from "@/features/crm/activities/activitiesService";
import { LogEnterpriseActivityModal } from "@/features/crm/activities/components/LogEnterpriseActivityModal";
import {
  AddNoteModal,
  AssignOwnerModal,
} from "@/features/crm/components/CrmActionModals";
import { AsyncCrmLookupSelect } from "@/features/crm/components/AsyncCrmLookupSelect";
import {
  ActivitiesTimelinePanel,
  AuditHistoryPanel,
  NotesPanel,
} from "@/features/crm/components/EntityTimelinePanels";
import { formatEnumLabel } from "@/features/crm/components/CrmStatusBadges";
import {
  LEAD_SOURCE_OPTIONS,
  getLeadDisplayName,
  isSafeHttpUrl,
  addLeadFollowUp,
  addLeadNote,
  assignLeadOwner,
  attachLeadDocument,
  convertLead,
  deleteLead,
  deleteLeadDocument,
  deleteLeadNote,
  getAssignableOwners,
  getLeadById,
  getLeadTimeline,
  transferLeadOwner,
  updateLead,
  updateLeadFollowUp,
  updateLeadScore,
  updateLeadStatus,
} from "@/features/crm/leads/leadsService";
import type {
  AssignableOwner,
  CreateLeadInput,
  Lead,
  LeadAuditTimelineItem,
  LeadIndustry,
  LeadPriority,
  LeadSource,
  LeadStatus,
} from "@/features/crm/leads/types";

const LEAD_STATUSES: LeadStatus[] = [
  "new",
  "contacted",
  "qualified",
  "proposal",
  "negotiation",
  "won",
  "lost",
  "disqualified",
];

const LEAD_PRIORITIES: LeadPriority[] = ["low", "medium", "high", "urgent"];

export default function LeadDetail360Page() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id || "";

  const { user, isSuperAdmin, hasPermission } = useAuth();
  const canView = isSuperAdmin || hasPermission("leads.view");
  const canEdit = isSuperAdmin || hasPermission("leads.edit");
  const canAssign = isSuperAdmin || hasPermission("leads.assign");
  const canTransfer = isSuperAdmin || hasPermission("leads.transfer");
  const canDelete = isSuperAdmin || hasPermission("leads.delete");
  const canCreateDeals = isSuperAdmin || hasPermission("deals.create");
  const canViewCompanies = isSuperAdmin || hasPermission("companies.view");
  const canViewActivities = isSuperAdmin || hasPermission("activities.view");
  const canCreateActivities = isSuperAdmin || hasPermission("activities.create");
  const canDeleteActivities = isSuperAdmin || hasPermission("activities.delete");
  const canViewAudit =
    isSuperAdmin ||
    (hasPermission("leads.view") && hasPermission("audit_logs.view"));

  const [lead, setLead] = useState<Lead | null>(null);
  const [owners, setOwners] = useState<AssignableOwner[]>([]);
  const [activities, setActivities] = useState<CrmActivity[]>([]);
  const [auditEntries, setAuditEntries] = useState<AuditHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const [scoreDraft, setScoreDraft] = useState("0");
  const [updatingScore, setUpdatingScore] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState<Partial<CreateLeadInput>>({});
  const [savingEdit, setSavingEdit] = useState(false);

  const [assignModalMode, setAssignModalMode] = useState<"assign" | "transfer" | null>(
    null,
  );
  const [addNoteOpen, setAddNoteOpen] = useState(false);
  const [logActivityOpen, setLogActivityOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingLead, setDeletingLead] = useState(false);

  // Follow-up modal state
  const [followUpModalOpen, setFollowUpModalOpen] = useState(false);
  const [followUpAt, setFollowUpAt] = useState("");
  const [followUpAssignee, setFollowUpAssignee] = useState("");
  const [followUpNotes, setFollowUpNotes] = useState("");
  const [submittingFollowUp, setSubmittingFollowUp] = useState(false);

  // Document attachment modal state
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [docFileName, setDocFileName] = useState("");
  const [docFileUrl, setDocFileUrl] = useState("");
  const [docFileType, setDocFileType] = useState("application/pdf");
  const [submittingDoc, setSubmittingDoc] = useState(false);

  // Convert modal state
  const [convertOpen, setConvertOpen] = useState(false);
  const [convCompanyMode, setConvCompanyMode] = useState<"CREATE" | "LINK" | "NONE">(
    "CREATE",
  );
  const [convCompanyId, setConvCompanyId] = useState("");
  const [convCompanyLabel, setConvCompanyLabel] = useState("");
  const [convCompanyName, setConvCompanyName] = useState("");
  const [convCreateContact, setConvCreateContact] = useState(true);
  const [convCreateDeal, setConvCreateDeal] = useState(false);
  const [convDealTitle, setConvDealTitle] = useState("");
  const [convDealAmount, setConvDealAmount] = useState("");
  const [convDealCurrency, setConvDealCurrency] = useState("INR");
  const [convSubmitting, setConvSubmitting] = useState(false);

  const loadAll = useCallback(async () => {
    if (!id || !canView) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [leadRes, ownerList, timelineActivities, auditTimeline] =
        await Promise.all([
          getLeadById(id),
          getAssignableOwners().catch(() => []),
          canViewActivities
            ? getUnifiedEntityTimeline("Lead", id, { limit: 30 }).catch(() => ({
                data: [],
              }))
            : Promise.resolve({ data: [] }),
          canViewAudit ? getLeadTimeline(id).catch(() => []) : Promise.resolve([]),
        ]);

      setLead(leadRes);
      setScoreDraft(String(leadRes.score ?? 0));
      setOwners(ownerList);
      setActivities(
        (timelineActivities.data || []).map((a) => ({
          id: a.id,
          entityType: a.entityType || "Lead",
          entityId: a.entityId || id,
          type: a.type as CrmActivity["type"],
          subject: a.subject,
          description: a.description,
          outcome: a.outcome as CrmActivity["outcome"],
          activityDate: a.activityDate,
          durationMinutes: a.durationMinutes,
          performedBy: a.performedBy,
        })),
      );
      setAuditEntries(
        (auditTimeline as LeadAuditTimelineItem[]).map((item) => ({
          id: item.id,
          action: item.action,
          targetId: item.targetId || id,
          targetModel: item.targetModel || "Lead",
          actorId: item.actorId ?? null,
          details: item.details ?? {},
          createdAt: item.createdAt || new Date().toISOString(),
        })),
      );
    } catch (err) {
      toast.error("Failed to load lead profile", {
        description: getErrorMessage(err),
      });
    } finally {
      setLoading(false);
    }
  }, [id, canView, canViewActivities, canViewAudit]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const ownerMap = React.useMemo(() => {
    const map = new Map<string, AssignableOwner>();
    for (const o of owners) {
      map.set(o.id, o);
      if (o.userId) map.set(o.userId, o);
    }
    return map;
  }, [owners]);

  const openEditModal = () => {
    if (!lead) return;
    setEditForm({
      firstName: lead.firstName || "",
      lastName: lead.lastName || "",
      email: lead.email || "",
      phone: lead.phone || "",
      alternatePhone: lead.alternatePhone || "",
      companyName: lead.companyName || "",
      jobTitle: lead.jobTitle || "",
      industry: (lead.industry as LeadIndustry) || "",
      source: (lead.source as LeadSource) || "other",
      websiteUrl: lead.websiteUrl || "",
      linkedinUrl: lead.linkedinUrl || "",
      priority: (lead.priority as LeadPriority) || "medium",
      estimatedValue:
        lead.estimatedValue !== null && lead.estimatedValue !== undefined
          ? lead.estimatedValue
          : "",
      description: lead.description || "",
    });
    setEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const websiteUrl = editForm.websiteUrl?.trim() || "";
    const linkedinUrl = editForm.linkedinUrl?.trim() || "";
    if (websiteUrl && !isSafeHttpUrl(websiteUrl)) {
      toast.error("Website URL must be a valid http:// or https:// URL.");
      return;
    }
    if (linkedinUrl && !isSafeHttpUrl(linkedinUrl)) {
      toast.error("LinkedIn URL must be a valid http:// or https:// URL.");
      return;
    }
    setSavingEdit(true);
    try {
      const updated = await updateLead(id, editForm);
      setLead(updated);
      toast.success("Lead profile updated.");
      setEditOpen(false);
    } catch (err) {
      toast.error("Failed to update lead", {
        description: getErrorMessage(err),
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleStatusChange = async (nextStatus: LeadStatus) => {
    try {
      const updated = await updateLeadStatus(id, nextStatus);
      setLead(updated);
      toast.success(`Status updated to ${formatEnumLabel(nextStatus)}`);
    } catch (err) {
      toast.error("Status change failed", { description: getErrorMessage(err) });
    }
  };

  const handleScoreSave = async () => {
    const parsed = Math.max(0, Math.min(100, Math.round(Number(scoreDraft) || 0)));
    setUpdatingScore(true);
    try {
      const updated = await updateLeadScore(id, parsed);
      setLead(updated);
      setScoreDraft(String(updated.score ?? parsed));
      toast.success(`Lead score updated to ${parsed}`);
    } catch (err) {
      toast.error("Failed to update score", { description: getErrorMessage(err) });
    } finally {
      setUpdatingScore(false);
    }
  };

  const openConvert = () => {
    if (!lead) return;
    const leadLabel = getLeadDisplayName(lead);
    setConvCompanyMode("CREATE");
    setConvCompanyId("");
    setConvCompanyLabel("");
    setConvCompanyName(lead.companyName || `${leadLabel} Company`);
    setConvCreateContact(true);
    setConvCreateDeal(false);
    setConvDealTitle(`${lead.companyName || leadLabel} Opportunity`);
    setConvDealAmount(
      lead.estimatedValue !== undefined && lead.estimatedValue !== null
        ? String(lead.estimatedValue)
        : "0",
    );
    setConvertOpen(true);
  };

  const handleConvertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (convCompanyMode === "LINK" && !convCompanyId) {
      toast.error("Please select an existing company.");
      return;
    }
    setConvSubmitting(true);
    try {
      await convertLead(id, {
        companyMode: convCompanyMode,
        ...(convCompanyMode === "LINK" && convCompanyId
          ? { existingCompanyId: convCompanyId }
          : {}),
        ...(convCompanyMode === "CREATE" && convCompanyName.trim()
          ? { companyName: convCompanyName.trim() }
          : {}),
        createContact: convCreateContact,
        createDeal: canCreateDeals ? convCreateDeal : false,
        ...(canCreateDeals && convCreateDeal && convDealTitle.trim()
          ? { dealTitle: convDealTitle.trim() }
          : {}),
        ...(canCreateDeals && convCreateDeal && convDealAmount !== ""
          ? { dealAmount: Number(convDealAmount) || 0 }
          : {}),
        ...(canCreateDeals && convCreateDeal ? { dealCurrency: convDealCurrency } : {}),
      });
      toast.success("Lead converted cleanly.");
      setConvertOpen(false);
      await loadAll();
    } catch (err) {
      toast.error("Lead conversion failed", { description: getErrorMessage(err) });
    } finally {
      setConvSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Loading 360 lead workspace...
      </div>
    );
  }

  if (!canView || !lead) {
    return (
      <div className="p-6 space-y-3">
        <Button asChild variant="outline" size="sm">
          <Link href="/crm/leads">
            <ArrowLeft className="w-4 h-4 mr-1" /> Back to Leads
          </Link>
        </Button>
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            {canView
              ? "Lead record was not found or lies outside your authorized scope."
              : "You lack leads.view permission to view this lead."}
          </CardContent>
        </Card>
      </div>
    );
  }

  const normalizedNotes = Array.isArray(lead.notes) ? lead.notes : [];
  const followUps = Array.isArray(lead.followUps) ? lead.followUps : [];
  const documents = (lead.documents || []).map((doc) => ({
    id: doc.id,
    fileName: doc.fileName,
    fileUrl: doc.fileUrl,
    fileType: doc.fileType || undefined,
    fileSize: doc.fileSize,
    uploadedBy: doc.uploadedBy || "",
    uploadedAt: doc.uploadedAt || lead.updatedAt,
  }));
  const currentOwner = lead.ownerId ? ownerMap.get(lead.ownerId) : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/crm/leads"
            className="inline-flex items-center text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back to Leads
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight">
              {getLeadDisplayName(lead)}
            </h1>
            <Badge variant="outline">{formatEnumLabel(lead.status)}</Badge>
            {lead.priority && (
              <Badge variant="secondary">
                {formatEnumLabel(lead.priority)} Priority
              </Badge>
            )}
            <Badge variant="outline" className="font-mono">
              Score: {lead.score ?? 0}/100
            </Badge>
            {lead.convertedAt && <Badge variant="default">Converted</Badge>}
          </div>
          <p className="text-xs text-muted-foreground">
            {lead.companyName || "Individual Prospect"}
            {lead.jobTitle ? ` • ${lead.jobTitle}` : ""} • Source:{" "}
            {formatEnumLabel(lead.source)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <Button size="sm" variant="outline" onClick={openEditModal}>
              <Pencil className="w-3.5 h-3.5 mr-1.5" /> Edit Lead
            </Button>
          )}
          {canAssign && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setAssignModalMode("assign")}
            >
              <UserCheck className="w-3.5 h-3.5 mr-1.5" /> Assign Owner
            </Button>
          )}
          {canTransfer && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setAssignModalMode("transfer")}
            >
              <ArrowRightLeft className="w-3.5 h-3.5 mr-1.5" /> Transfer
            </Button>
          )}
          {canEdit && !lead.convertedAt && (
            <Button size="sm" onClick={openConvert}>
              <Sparkles className="w-3.5 h-3.5 mr-1.5" /> Convert Lead
            </Button>
          )}
          {canDelete && (
            <Button
              size="sm"
              variant="outline"
              className="text-destructive border-destructive/30 hover:bg-destructive/10"
              onClick={() => setConfirmDeleteOpen(true)}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Delete
            </Button>
          )}
        </div>
      </div>

      {/* Stage & Score Bar */}
      {canEdit && (
        <Card>
          <CardContent className="pt-4 flex flex-wrap items-end gap-4">
            <div className="min-w-[190px]">
              <Select
                label="Funnel Stage"
                value={String(lead.status || "new").toLowerCase()}
                onChange={(e) => handleStatusChange(e.target.value as LeadStatus)}
              >
                {LEAD_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {formatEnumLabel(st)}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex items-end gap-2">
              <div className="w-28">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  label="Lead Score (0-100)"
                  value={scoreDraft}
                  onChange={(e) => setScoreDraft(e.target.value)}
                />
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={handleScoreSave}
                disabled={updatingScore}
              >
                {updatingScore ? "Saving..." : "Update Score"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Overview Card */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Prospect &amp; Qualification Overview</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground block">Email</span>
                <div className="flex items-center gap-1.5 font-medium">
                  <Mail className="w-3.5 h-3.5 text-muted-foreground" />
                  <span>{lead.email || "—"}</span>
                </div>
              </div>
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground block">Phone</span>
                <div className="flex items-center gap-1.5 font-medium">
                  <Phone className="w-3.5 h-3.5 text-muted-foreground" />
                  <span>
                    {lead.phone || "—"}
                    {lead.alternatePhone ? ` / ${lead.alternatePhone}` : ""}
                  </span>
                </div>
              </div>
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground block">Website URL</span>
                {lead.websiteUrl && isSafeHttpUrl(lead.websiteUrl) ? (
                  <a
                    href={lead.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-primary hover:underline break-all font-medium"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span>{lead.websiteUrl}</span>
                  </a>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </div>
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground block">LinkedIn URL</span>
                {lead.linkedinUrl && isSafeHttpUrl(lead.linkedinUrl) ? (
                  <a
                    href={lead.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-primary hover:underline break-all font-medium"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span>{lead.linkedinUrl}</span>
                  </a>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </div>
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground block">Company</span>
                <div className="flex items-center gap-1.5">
                  <Building className="w-3.5 h-3.5 text-muted-foreground" />
                  <span>
                    {lead.companyName || "—"}
                    {lead.industry ? ` (${formatEnumLabel(lead.industry)})` : ""}
                  </span>
                </div>
              </div>
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground block">Assigned Owner</span>
                <span className="font-medium">
                  {currentOwner
                    ? `${currentOwner.name} (${currentOwner.email})`
                    : lead.ownerId || "Unassigned"}
                </span>
              </div>
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground block">
                  Estimated Value
                </span>
                <span className="font-mono font-medium">
                  {lead.estimatedValue === null || lead.estimatedValue === undefined
                    ? "Restricted / N/A"
                    : Number(lead.estimatedValue).toLocaleString()}
                </span>
              </div>
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground block">Location</span>
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-muted-foreground" />
                  <span>
                    {[
                      lead.address?.street,
                      lead.address?.city,
                      lead.address?.state,
                      lead.address?.country,
                    ]
                      .filter(Boolean)
                      .join(", ") || "—"}
                  </span>
                </div>
              </div>
              {lead.description && (
                <div className="sm:col-span-2 space-y-1 pt-2 border-t">
                  <span className="text-xs text-muted-foreground block">
                    Requirements &amp; Context
                  </span>
                  <p className="text-sm whitespace-pre-wrap">{lead.description}</p>
                </div>
              )}
              {lead.convertedAt && (
                <div className="sm:col-span-2 p-3 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-xs space-y-1">
                  <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                    Converted on {new Date(lead.convertedAt).toLocaleString()}
                  </div>
                  <div className="flex flex-wrap gap-3 pt-1">
                    {lead.convertedCompanyId && (
                      <Link
                        href={`/crm/companies/${lead.convertedCompanyId}`}
                        className="text-primary underline"
                      >
                        View Company Record
                      </Link>
                    )}
                    {lead.convertedContactId && (
                      <Link
                        href={`/crm/contacts/${lead.convertedContactId}`}
                        className="text-primary underline"
                      >
                        View Contact Record
                      </Link>
                    )}
                    {lead.convertedDealId && (
                      <Link
                        href={`/crm/deals/${lead.convertedDealId}`}
                        className="text-primary underline"
                      >
                        View Opportunity / Deal
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Follow-ups Panel */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-primary" />
                Scheduled Follow-ups ({followUps.length})
              </CardTitle>
              {canEdit && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setFollowUpAt("");
                    setFollowUpAssignee(lead.ownerId || owners[0]?.id || "");
                    setFollowUpNotes("");
                    setFollowUpModalOpen(true);
                  }}
                >
                  <Plus className="w-3.5 h-3.5 mr-1" /> Schedule Follow-up
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {followUps.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No follow-ups scheduled for this lead.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {followUps.map((f) => (
                    <div
                      key={f.id}
                      className="rounded-lg border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              f.status === "completed" ? "default" : "outline"
                            }
                          >
                            {formatEnumLabel(f.status)}
                          </Badge>
                          <span className="font-medium">
                            {new Date(f.scheduledAt).toLocaleString()}
                          </span>
                        </div>
                        {f.notes && (
                          <p className="text-xs text-muted-foreground">{f.notes}</p>
                        )}
                      </div>
                      {canEdit && f.status !== "completed" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            try {
                              const updated = await updateLeadFollowUp(id, f.id, {
                                status: "completed",
                              });
                              setLead(updated);
                              toast.success("Follow-up marked completed.");
                            } catch (err) {
                              toast.error("Failed to update follow-up", {
                                description: getErrorMessage(err),
                              });
                            }
                          }}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Complete
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {canViewActivities && (
            <ActivitiesTimelinePanel
              activities={activities}
              canEdit={canCreateActivities}
              canDeleteActivity={canDeleteActivities}
              currentUserId={user?.id}
              isAdminUser={isSuperAdmin}
              allowScopedDelete
              onLogActivity={() => setLogActivityOpen(true)}
              onDeleteActivity={async (actId) => {
                try {
                  await deleteActivity(actId);
                  toast.success("Activity removed.");
                  await loadAll();
                } catch (err) {
                  toast.error("Failed to delete activity", {
                    description: getErrorMessage(err),
                  });
                }
              }}
            />
          )}
        </div>

        <div className="space-y-6">
          <NotesPanel
            notes={normalizedNotes.map((n) => ({
              id: n.id,
              content: n.content,
              createdBy: n.createdBy,
              createdAt: n.createdAt || lead.createdAt,
            }))}
            canEdit={canEdit}
            canDelete={canEdit}
            onAddNote={() => setAddNoteOpen(true)}
            onDeleteNote={async (noteId) => {
              try {
                const updated = await deleteLeadNote(id, noteId);
                setLead(updated);
                toast.success("Note removed.");
              } catch (err) {
                toast.error("Failed to delete note", {
                  description: getErrorMessage(err),
                });
              }
            }}
          />

          {/* Lead Documents Panel */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <FileText className="w-4 h-4 text-primary" />
                Documents ({documents.length})
              </CardTitle>
              {canEdit && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setDocFileName("");
                    setDocFileUrl("");
                    setDocModalOpen(true);
                  }}
                >
                  <Plus className="w-3.5 h-3.5 mr-1" /> Attach
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {documents.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No documents attached yet.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="py-2.5 flex items-center justify-between gap-2 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate">{doc.fileName}</div>
                        <div className="text-xs text-muted-foreground truncate">
                          {doc.fileType || "File"} •{" "}
                          {doc.uploadedAt
                            ? new Date(doc.uploadedAt).toLocaleDateString()
                            : "—"}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {isSafeHttpUrl(doc.fileUrl) && (
                          <Button asChild size="sm" variant="ghost">
                            <a
                              href={doc.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <ExternalLink className="w-3.5 h-3.5 mr-1" /> Open
                            </a>
                          </Button>
                        )}
                        {canEdit && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            onClick={async () => {
                              try {
                                const updated = await deleteLeadDocument(id, doc.id);
                                setLead(updated);
                                toast.success("Document removed.");
                              } catch (err) {
                                toast.error("Failed to remove document", {
                                  description: getErrorMessage(err),
                                });
                              }
                            }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {canViewAudit && <AuditHistoryPanel entries={auditEntries} />}
        </div>
      </div>

      {/* Edit Lead Modal */}
      <Modal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        title={`Edit Lead — ${getLeadDisplayName(lead)}`}
        className="max-w-2xl"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="First Name"
              value={editForm.firstName || ""}
              onChange={(e) =>
                setEditForm({ ...editForm, firstName: e.target.value })
              }
            />
            <Input
              label="Last Name"
              value={editForm.lastName || ""}
              onChange={(e) =>
                setEditForm({ ...editForm, lastName: e.target.value })
              }
            />
            <Input
              label="Email"
              type="email"
              value={editForm.email || ""}
              onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
            />
            <Input
              label="Phone"
              value={editForm.phone || ""}
              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
            />
            <Input
              label="Company Name"
              value={editForm.companyName || ""}
              onChange={(e) =>
                setEditForm({ ...editForm, companyName: e.target.value })
              }
            />
            <Input
              label="Job Title"
              value={editForm.jobTitle || ""}
              onChange={(e) =>
                setEditForm({ ...editForm, jobTitle: e.target.value })
              }
            />
            <Select
              label="Source"
              value={editForm.source || "other"}
              onChange={(e) =>
                setEditForm({ ...editForm, source: e.target.value as LeadSource })
              }
            >
              {LEAD_SOURCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
            <Select
              label="Priority"
              value={editForm.priority || "medium"}
              onChange={(e) =>
                setEditForm({
                  ...editForm,
                  priority: e.target.value as LeadPriority,
                })
              }
            >
              {LEAD_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {formatEnumLabel(p)}
                </option>
              ))}
            </Select>
            <Input
              label="Website URL"
              type="url"
              value={editForm.websiteUrl || ""}
              onChange={(e) =>
                setEditForm({ ...editForm, websiteUrl: e.target.value })
              }
              placeholder="https://example.com"
            />
            <Input
              label="LinkedIn URL"
              type="url"
              value={editForm.linkedinUrl || ""}
              onChange={(e) =>
                setEditForm({ ...editForm, linkedinUrl: e.target.value })
              }
              placeholder="https://www.linkedin.com/in/..."
            />
          </div>
          <Textarea
            label="Requirements / Notes"
            value={editForm.description || ""}
            onChange={(e) =>
              setEditForm({ ...editForm, description: e.target.value })
            }
            rows={3}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingEdit}>
              {savingEdit ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign or Transfer Owner Modal */}
      <AssignOwnerModal
        isOpen={Boolean(assignModalMode)}
        onClose={() => setAssignModalMode(null)}
        entityLabel={getLeadDisplayName(lead)}
        currentOwnerId={lead.ownerId}
        owners={owners}
        onSubmit={async (ownerId, reason) => {
          const updated =
            assignModalMode === "transfer"
              ? await transferLeadOwner(id, ownerId, reason)
              : await assignLeadOwner(id, ownerId);
          setLead(updated);
          await loadAll();
        }}
      />

      {/* Add Note Modal */}
      <AddNoteModal
        isOpen={addNoteOpen}
        onClose={() => setAddNoteOpen(false)}
        entityLabel={getLeadDisplayName(lead)}
        activeNotesCount={normalizedNotes.length}
        onSubmit={async (content) => {
          const updated = await addLeadNote(id, content);
          setLead(updated);
        }}
      />

      {/* Schedule Follow-up Modal */}
      <Modal
        isOpen={followUpModalOpen}
        onClose={() => setFollowUpModalOpen(false)}
        title="Schedule Lead Follow-up"
        className="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!followUpAt || !followUpAssignee) {
              toast.error("Select both a scheduled date/time and assignee.");
              return;
            }
            setSubmittingFollowUp(true);
            try {
              const updated = await addLeadFollowUp(id, {
                scheduledAt: new Date(followUpAt).toISOString(),
                assignedTo: followUpAssignee,
                notes: followUpNotes.trim() || undefined,
              });
              setLead(updated);
              toast.success("Follow-up scheduled.");
              setFollowUpModalOpen(false);
            } catch (err) {
              toast.error("Failed to schedule follow-up", {
                description: getErrorMessage(err),
              });
            } finally {
              setSubmittingFollowUp(false);
            }
          }}
          className="space-y-4"
        >
          <Input
            type="datetime-local"
            label="Follow-up Date & Time"
            required
            value={followUpAt}
            onChange={(e) => setFollowUpAt(e.target.value)}
          />
          <Select
            label="Assigned Representative"
            required
            value={followUpAssignee}
            onChange={(e) => setFollowUpAssignee(e.target.value)}
          >
            <option value="">Select owner...</option>
            {owners.map((o) => (
              <option key={o.userId || o.id} value={o.userId || o.id}>
                {o.name} ({o.email})
              </option>
            ))}
          </Select>
          <Textarea
            label="Agenda / Notes"
            value={followUpNotes}
            onChange={(e) => setFollowUpNotes(e.target.value)}
            rows={3}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setFollowUpModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submittingFollowUp}>
              {submittingFollowUp ? "Scheduling..." : "Schedule Follow-up"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Attach Document Metadata Modal */}
      <Modal
        isOpen={docModalOpen}
        onClose={() => setDocModalOpen(false)}
        title="Attach Lead Document Reference"
        className="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!docFileName.trim() || !isSafeHttpUrl(docFileUrl.trim())) {
              toast.error("Enter a valid document name and HTTPS/HTTP URL.");
              return;
            }
            setSubmittingDoc(true);
            try {
              const updated = await attachLeadDocument(id, {
                fileName: docFileName.trim(),
                fileUrl: docFileUrl.trim(),
                fileType: docFileType.trim() || undefined,
              });
              setLead(updated);
              toast.success("Document reference attached.");
              setDocModalOpen(false);
            } catch (err) {
              toast.error("Failed to attach document", {
                description: getErrorMessage(err),
              });
            } finally {
              setSubmittingDoc(false);
            }
          }}
          className="space-y-4"
        >
          <Input
            label="Document File Name"
            required
            placeholder="e.g. proposal_brief.pdf"
            value={docFileName}
            onChange={(e) => setDocFileName(e.target.value)}
          />
          <Input
            label="Document URL (HTTPS)"
            required
            placeholder="https://storage.example.com/..."
            value={docFileUrl}
            onChange={(e) => setDocFileUrl(e.target.value)}
          />
          <Input
            label="MIME Type"
            value={docFileType}
            onChange={(e) => setDocFileType(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDocModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submittingDoc}>
              {submittingDoc ? "Attaching..." : "Attach Document"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Lead Conversion Modal (with paginated Company lookup) */}
      <Modal
        isOpen={convertOpen}
        onClose={() => setConvertOpen(false)}
        title={`Convert Lead — ${getLeadDisplayName(lead)}`}
      >
        <form onSubmit={handleConvertSubmit} className="space-y-4">
          <Select
            label="Company Action"
            value={convCompanyMode}
            onChange={(e) =>
              setConvCompanyMode(e.target.value as "CREATE" | "LINK" | "NONE")
            }
          >
            <option value="CREATE">Create or Reuse Matching Company</option>
            <option value="LINK">Link to Existing Company</option>
            <option value="NONE">Do Not Link Company</option>
          </Select>

          {convCompanyMode === "CREATE" && (
            <Input
              label="Company Name"
              value={convCompanyName}
              onChange={(e) => setConvCompanyName(e.target.value)}
            />
          )}

          {convCompanyMode === "LINK" && (
            <AsyncCrmLookupSelect
              queryKeyPrefix="lead-360-convert-companies"
              label="Existing Company"
              required
              enabled={convertOpen && canViewCompanies}
              placeholder="Search existing company..."
              value={convCompanyId}
              selectedLabel={convCompanyLabel}
              fetchPage={async ({ page: p, limit: l, search: s }) => {
                const res = await getCompaniesPaginated({
                  page: p,
                  limit: l,
                  ...(s ? { search: s } : {}),
                });
                return {
                  items: res.data,
                  hasMore: res.meta.hasNextPage,
                };
              }}
              getOptionValue={(c) => c.id || c._id || ""}
              getOptionLabel={(c) => c.name}
              getOptionSubLabel={(c) => c.domain || undefined}
              onChange={(nextId, item) => {
                setConvCompanyId(nextId);
                setConvCompanyLabel(item?.name || "");
              }}
            />
          )}

          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={convCreateContact}
              onChange={(e) => setConvCreateContact(e.target.checked)}
            />
            Create or link primary Contact record
          </label>

          {canCreateDeals && (
            <div className="space-y-3 pt-2 border-t">
              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={convCreateDeal}
                  onChange={(e) => setConvCreateDeal(e.target.checked)}
                />
                Also create Opportunity / Deal
              </label>
              {convCreateDeal && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Input
                    label="Deal Title"
                    value={convDealTitle}
                    onChange={(e) => setConvDealTitle(e.target.value)}
                  />
                  <Input
                    label="Deal Amount"
                    type="number"
                    min={0}
                    value={convDealAmount}
                    onChange={(e) => setConvDealAmount(e.target.value)}
                  />
                  <Select
                    label="Currency"
                    value={convDealCurrency}
                    onChange={(e) => setConvDealCurrency(e.target.value)}
                  >
                    <option value="INR">INR</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                  </Select>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConvertOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={convSubmitting}>
              {convSubmitting ? "Converting..." : "Confirm Conversion"}
            </Button>
          </div>
        </form>
      </Modal>

      <LogEnterpriseActivityModal
        isOpen={logActivityOpen}
        onClose={() => setLogActivityOpen(false)}
        defaultEntityType="Lead"
        defaultEntityId={id}
        onSaved={loadAll}
      />

      <ConfirmActionModal
        isOpen={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        isPending={deletingLead}
        title="Delete Lead Record"
        description={`Soft-delete lead "${getLeadDisplayName(lead)}"?`}
        confirmLabel="Delete Lead"
        onConfirm={async () => {
          setDeletingLead(true);
          try {
            await deleteLead(id);
            toast.success("Lead moved to archive.");
            router.push("/crm/leads");
          } catch (err) {
            toast.error("Delete failed", { description: getErrorMessage(err) });
          } finally {
            setDeletingLead(false);
          }
        }}
      />
    </div>
  );
}
